'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { registerStudent, uploadRegistrationFile } from '@/lib/api';
import { saveStudentSession } from '@/lib/session';
import { validateFieldValue } from '@/lib/fieldValidation';

const acceptFor = (field) => {
  const types = field.validation?.AllowedFileTypes;
  if (!Array.isArray(types) || types.length === 0) {
    return undefined;
  }
  return types
    .map((type) => (type === 'pdf' ? 'application/pdf' : type === 'image' ? 'image/*' : `.${type}`))
    .join(',');
};

export default function SignupForm({ tenant, fields, redirectTo = '/' }) {
  const router = useRouter();

  const [core, setCore] = useState({
    name: '',
    email: '',
    phone_number: '',
    password: '',
    confirm: ''
  });
  const [values, setValues] = useState({});
  const [errors, setErrors] = useState({});
  const [uploading, setUploading] = useState({});
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  const fieldIdForError = (key) => {
    if (key === 'email') return 'su-email';
    if (key === 'password') return 'su-password';
    if (key === 'confirm') return 'su-confirm';
    return `su-${key}`;
  };

  const focusFirstError = (errorMap) => {
    const firstKey = Object.keys(errorMap)[0];
    if (!firstKey) return;
    window.setTimeout(() => document.getElementById(fieldIdForError(firstKey))?.focus(), 0);
  };

  const setValue = (key, value) => {
    setValues((prev) => ({ ...prev, [key]: value }));
    setErrors((prev) => ({ ...prev, [key]: undefined }));
  };

  const toggleOption = (key, option) => {
    setValues((prev) => {
      const current = Array.isArray(prev[key]) ? prev[key] : [];
      const next = current.includes(option)
        ? current.filter((value) => value !== option)
        : [...current, option];
      return { ...prev, [key]: next };
    });
    setErrors((prev) => ({ ...prev, [key]: undefined }));
  };

  const handleFiles = async (field, fileList) => {
    const files = Array.from(fileList || []);
    if (files.length === 0) {
      return;
    }

    setUploading((prev) => ({ ...prev, [field.uniqueKey]: true }));
    setErrors((prev) => ({ ...prev, [field.uniqueKey]: undefined }));

    try {
      const uploaded = [];
      for (const file of files) {
        const meta = await uploadRegistrationFile(tenant, file);
        uploaded.push(meta);
      }
      setValue(field.uniqueKey, uploaded);
    } catch (uploadError) {
      setErrors((prev) => ({
        ...prev,
        [field.uniqueKey]: uploadError.message || 'Upload failed'
      }));
    } finally {
      setUploading((prev) => ({ ...prev, [field.uniqueKey]: false }));
    }
  };

  const validateAll = () => {
    const next = {};

    if (!core.email.trim()) {
      next.email = 'Email is required';
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(core.email.trim())) {
      next.email = 'Enter a valid email address';
    }
    if (!core.password || core.password.length < 8) {
      next.password = 'Password must be at least 8 characters';
    }
    if (core.confirm !== core.password) {
      next.confirm = 'Passwords do not match';
    }

    fields.forEach((field) => {
      const messages = validateFieldValue(values[field.uniqueKey], field);
      if (messages.length > 0) {
        next[field.uniqueKey] = messages.join(' ');
      }
    });

    setErrors(next);
    focusFirstError(next);
    return Object.keys(next).length === 0;
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setFormError('');

    if (!validateAll()) {
      setFormError('Please fix the highlighted fields.');
      return;
    }

    setSubmitting(true);

    try {
      const additional_fields = fields
        .map((field) => ({
          unique_key: field.uniqueKey,
          Value: values[field.uniqueKey],
          field_type: field.fieldType
        }))
        .filter(
          (entry) =>
            entry.Value !== undefined &&
            entry.Value !== '' &&
            !(Array.isArray(entry.Value) && entry.Value.length === 0)
        );

      const data = await registerStudent(tenant, {
        name: core.name,
        email: core.email,
        phone_number: core.phone_number,
        password: core.password,
        additional_fields
      });

      saveStudentSession(data.token, data.student);
      router.replace(redirectTo);
      router.refresh();
    } catch (submitError) {
      if (submitError.validationErrors) {
        const mapped = {};
        submitError.validationErrors.forEach((entry) => {
          mapped[entry.field] = Array.isArray(entry.messages)
            ? entry.messages.join(' ')
            : String(entry.messages || '');
        });
        setErrors((prev) => ({ ...prev, ...mapped }));
        setFormError('Please fix the highlighted fields.');
        focusFirstError(mapped);
      } else {
        setFormError(submitError.message || 'Could not create your account');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form className="site-form" onSubmit={handleSubmit} noValidate>
      {formError ? (
        <div className="site-form-error" role="alert" aria-live="assertive">
          <strong>{formError}</strong>
          {Object.keys(errors).length > 0 ? (
            <ul>
              {Object.entries(errors).filter(([, message]) => message).map(([key, message]) => (
                <li key={key}>
                  <a href={`#${fieldIdForError(key)}`}>{message}</a>
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      ) : null}

      <div className="site-field">
        <label className="site-label" htmlFor="su-name">Full name</label>
        <input
          id="su-name"
          className="site-input"
          value={core.name}
          onChange={(event) => setCore((prev) => ({ ...prev, name: event.target.value }))}
          placeholder="Your name"
          autoComplete="name"
        />
      </div>

      <div className="site-field">
        <label className="site-label" htmlFor="su-email">
          Email<span className="site-required">*</span>
        </label>
        <input
          id="su-email"
          type="email"
          className="site-input"
          value={core.email}
          onChange={(event) => {
            setCore((prev) => ({ ...prev, email: event.target.value }));
            setErrors((prev) => ({ ...prev, email: undefined }));
          }}
          aria-invalid={Boolean(errors.email)}
          aria-describedby={errors.email ? 'su-email-error' : undefined}
          placeholder="you@example.com"
          autoComplete="email"
        />
        {errors.email ? <p id="su-email-error" className="site-field-error">{errors.email}</p> : null}
      </div>

      <div className="site-field">
        <label className="site-label" htmlFor="su-phone">Phone</label>
        <input
          id="su-phone"
          className="site-input"
          value={core.phone_number}
          onChange={(event) => setCore((prev) => ({ ...prev, phone_number: event.target.value }))}
          placeholder="+20 100 123 4567"
          autoComplete="tel"
        />
      </div>

      <div className="site-field">
        <label className="site-label" htmlFor="su-password">
          Password<span className="site-required">*</span>
        </label>
        <div className="site-password-control">
          <input
            id="su-password"
            type={showPassword ? 'text' : 'password'}
            className="site-input"
            value={core.password}
            onChange={(event) => {
              setCore((prev) => ({ ...prev, password: event.target.value }));
              setErrors((prev) => ({ ...prev, password: undefined }));
            }}
            aria-invalid={Boolean(errors.password)}
            aria-describedby={errors.password ? 'su-password-error' : 'su-password-help'}
            placeholder="At least 8 characters"
            autoComplete="new-password"
          />
          <button type="button" onClick={() => setShowPassword((value) => !value)}>
            {showPassword ? 'Hide' : 'Show'}
          </button>
        </div>
        <p id="su-password-help" className="site-help">Use at least 8 characters.</p>
        {errors.password ? <p id="su-password-error" className="site-field-error">{errors.password}</p> : null}
      </div>

      <div className="site-field">
        <label className="site-label" htmlFor="su-confirm">
          Confirm password<span className="site-required">*</span>
        </label>
        <input
          id="su-confirm"
          type={showPassword ? 'text' : 'password'}
          className="site-input"
          value={core.confirm}
          onChange={(event) => {
            setCore((prev) => ({ ...prev, confirm: event.target.value }));
            setErrors((prev) => ({ ...prev, confirm: undefined }));
          }}
          aria-invalid={Boolean(errors.confirm)}
          aria-describedby={errors.confirm ? 'su-confirm-error' : undefined}
          autoComplete="new-password"
        />
        {errors.confirm ? <p id="su-confirm-error" className="site-field-error">{errors.confirm}</p> : null}
      </div>

      {fields.length > 0 ? (
        <p className="site-form-section-label">Additional information</p>
      ) : null}

      {fields.map((field) => {
        const error = errors[field.uniqueKey];
        const value = values[field.uniqueKey];

        return (
          <div className="site-field" key={field.uniqueKey}>
            <label className="site-label" htmlFor={`su-${field.uniqueKey}`}>
              {field.fieldName}
              {field.required ? <span className="site-required">*</span> : null}
            </label>

            {field.fieldType === 'checkbox' ? (
              <fieldset
                id={`su-${field.uniqueKey}`}
                className="site-checkbox-fieldset"
                aria-describedby={[
                  field.description ? `su-${field.uniqueKey}-help` : '',
                  error ? `su-${field.uniqueKey}-error` : ''
                ].filter(Boolean).join(' ') || undefined}
              >
                <legend className="site-sr-only">{field.fieldName}</legend>
                <div className="site-checkbox-group">
                {(field.multiFields || []).map((option) => (
                  <label className="site-checkbox" key={option}>
                    <input
                      type="checkbox"
                      checked={Array.isArray(value) ? value.includes(option) : false}
                      onChange={() => toggleOption(field.uniqueKey, option)}
                    />
                    {option}
                  </label>
                ))}
                </div>
              </fieldset>
            ) : field.fieldType === 'fileupload' ? (
              <div className="site-file">
                <input
                  id={`su-${field.uniqueKey}`}
                  type="file"
                  multiple={(field.validation?.maxFiles || 1) > 1}
                  accept={acceptFor(field)}
                  onChange={(event) => handleFiles(field, event.target.files)}
                />
                {uploading[field.uniqueKey] ? (
                  <p className="site-help">Uploading…</p>
                ) : Array.isArray(value) && value.length > 0 ? (
                  <div className="site-file-list">
                    {value.map((file) => (
                      <span key={file.url}>✓ {file.name}</span>
                    ))}
                  </div>
                ) : null}
              </div>
            ) : (
              <input
                id={`su-${field.uniqueKey}`}
                type={field.fieldType === 'number' ? 'number' : 'text'}
                className="site-input"
                value={value ?? ''}
                onChange={(event) =>
                  setValue(
                    field.uniqueKey,
                    field.fieldType === 'number'
                      ? event.target.value === ''
                        ? ''
                        : Number(event.target.value)
                      : event.target.value
                  )
                }
                aria-invalid={Boolean(error)}
                aria-describedby={[
                  field.description ? `su-${field.uniqueKey}-help` : '',
                  error ? `su-${field.uniqueKey}-error` : ''
                ].filter(Boolean).join(' ') || undefined}
              />
            )}

            {field.description ? (
              <p id={`su-${field.uniqueKey}-help`} className="site-help">{field.description}</p>
            ) : null}
            {field.fieldType === 'fileupload' ? (
              <p className="site-help">
                Accepted: {(field.validation?.AllowedFileTypes || ['PDF', 'image']).join(', ')}.
                Up to {field.validation?.maxFiles || 1} file{(field.validation?.maxFiles || 1) === 1 ? '' : 's'}.
              </p>
            ) : null}
            {error ? <p id={`su-${field.uniqueKey}-error`} className="site-field-error">{error}</p> : null}
          </div>
        );
      })}

      <button
        type="submit"
        className="site-button site-button-primary site-button-block"
        disabled={submitting}
      >
        {submitting ? 'Creating account…' : 'Create account'}
      </button>
    </form>
  );
}
