'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  getStudentProfile,
  updateStudentProfile,
  uploadRegistrationFile
} from '@/lib/api';
import { validateFieldValue } from '@/lib/fieldValidation';
import {
  clearStudentSession,
  isStudentSessionValid,
  readStudentSession,
  saveStudentSession
} from '@/lib/session';

const fieldType = (field) => String(field.fieldType || '').toLowerCase();

const acceptFor = (field) => {
  const types = field.validation?.AllowedFileTypes;
  if (!Array.isArray(types) || types.length === 0) {
    return undefined;
  }

  return types
    .map((type) => (type === 'pdf' ? 'application/pdf' : type === 'image' ? 'image/*' : `.${type}`))
    .join(',');
};

const valuesFromStudent = (student) =>
  Object.fromEntries(
    (student.additionalFields || []).map((entry) => [entry.uniqueKey, entry.value])
  );

export default function ProfileForm({ tenant, fields }) {
  const router = useRouter();
  const [session, setSession] = useState(null);
  const [student, setStudent] = useState(null);
  const [core, setCore] = useState({ name: '', email: '', phone_number: '' });
  const [values, setValues] = useState({});
  const [errors, setErrors] = useState({});
  const [uploading, setUploading] = useState({});
  const [formError, setFormError] = useState('');
  const [success, setSuccess] = useState('');
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    const loadProfile = async () => {
      const stored = readStudentSession();
      if (!stored || !isStudentSessionValid()) {
        clearStudentSession();
        router.replace('/login?next=/profile');
        return;
      }

      setSession(stored);

      try {
        const current = await getStudentProfile(tenant, stored.token);
        setStudent(current);
        setCore({
          name: current.name || '',
          email: current.email || '',
          phone_number: current.phoneNumber || ''
        });
        setValues(valuesFromStudent(current));
        saveStudentSession(stored.token, current);
      } catch (profileError) {
        if (profileError.status === 401 || profileError.status === 403 || profileError.status === 404) {
          clearStudentSession();
          router.replace('/login?next=/profile');
          return;
        }
        setFormError(profileError.message || 'Could not load your profile');
      } finally {
        setLoading(false);
      }
    };

    loadProfile();
  }, [router, tenant]);

  const setValue = (key, value) => {
    setValues((previous) => ({ ...previous, [key]: value }));
    setErrors((previous) => ({ ...previous, [key]: undefined }));
    setSuccess('');
  };

  const toggleOption = (key, option) => {
    const current = Array.isArray(values[key]) ? values[key] : [];
    setValue(
      key,
      current.includes(option)
        ? current.filter((value) => value !== option)
        : [...current, option]
    );
  };

  const handleFiles = async (field, fileList) => {
    const files = Array.from(fileList || []);
    if (files.length === 0) {
      return;
    }

    setUploading((previous) => ({ ...previous, [field.uniqueKey]: true }));
    setErrors((previous) => ({ ...previous, [field.uniqueKey]: undefined }));

    try {
      const uploaded = [];
      for (const file of files) {
        uploaded.push(await uploadRegistrationFile(tenant, file));
      }
      setValue(field.uniqueKey, uploaded);
    } catch (uploadError) {
      setErrors((previous) => ({
        ...previous,
        [field.uniqueKey]: uploadError.message || 'Upload failed'
      }));
    } finally {
      setUploading((previous) => ({ ...previous, [field.uniqueKey]: false }));
    }
  };

  const validateAll = () => {
    const nextErrors = {};

    if (!core.email.trim()) {
      nextErrors.email = 'Email is required';
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(core.email.trim())) {
      nextErrors.email = 'Enter a valid email address';
    }

    fields.forEach((field) => {
      const messages = validateFieldValue(values[field.uniqueKey], field);
      if (messages.length > 0) {
        nextErrors[field.uniqueKey] = messages.join(' ');
      }
    });

    setErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setFormError('');
    setSuccess('');

    if (!validateAll()) {
      setFormError('Please fix the highlighted fields.');
      return;
    }

    setSubmitting(true);

    try {
      const additional_fields = fields.map((field) => ({
        unique_key: field.uniqueKey,
        Value: values[field.uniqueKey],
        field_type: field.fieldType
      }));

      const updated = await updateStudentProfile(tenant, session.token, {
        name: core.name,
        email: core.email,
        phone_number: core.phone_number,
        additional_fields
      });

      setStudent(updated);
      setCore({
        name: updated.name || '',
        email: updated.email || '',
        phone_number: updated.phoneNumber || ''
      });
      setValues(valuesFromStudent(updated));
      saveStudentSession(session.token, updated);
      setSuccess('Your profile has been updated.');
    } catch (updateError) {
      if (updateError.status === 401 || updateError.status === 403) {
        clearStudentSession();
        router.replace('/login?next=/profile');
        return;
      }

      if (updateError.validationErrors) {
        const mapped = {};
        updateError.validationErrors.forEach((entry) => {
          mapped[entry.field] = Array.isArray(entry.messages)
            ? entry.messages.join(' ')
            : String(entry.messages || '');
        });
        setErrors((previous) => ({ ...previous, ...mapped }));
        setFormError('Please fix the highlighted fields.');
      } else {
        setFormError(updateError.message || 'Could not update your profile');
      }
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return <p className="site-profile-status">Loading your profile…</p>;
  }

  if (!student) {
    return formError ? <p className="site-form-error">{formError}</p> : null;
  }

  return (
    <div className="site-profile-layout">
      <aside className="site-profile-summary">
        <div className="site-profile-avatar">
          {(student.name || student.email || '?').slice(0, 1).toUpperCase()}
        </div>
        <h2>{student.name || 'Student'}</h2>
        <p>{student.email}</p>
        <span className="site-profile-note">Manage your identity and academy registration information.</span>
      </aside>

      <form className="site-form site-profile-form" onSubmit={handleSubmit} noValidate>
        {formError ? <p className="site-form-error" role="alert">{formError}</p> : null}
        {success ? <p className="site-form-success" role="status">{success}</p> : null}

        <div className="site-profile-grid">
          <div className="site-field">
            <label className="site-label" htmlFor="profile-name">Full name</label>
            <input
              id="profile-name"
              className="site-input"
              value={core.name}
              onChange={(event) => {
                setCore((previous) => ({ ...previous, name: event.target.value }));
                setSuccess('');
              }}
              autoComplete="name"
            />
          </div>

          <div className="site-field">
            <label className="site-label" htmlFor="profile-email">
              Email<span className="site-required">*</span>
            </label>
            <input
              id="profile-email"
              type="email"
              className="site-input"
              value={core.email}
              onChange={(event) => {
                setCore((previous) => ({ ...previous, email: event.target.value }));
                setErrors((previous) => ({ ...previous, email: undefined }));
                setSuccess('');
              }}
              aria-invalid={Boolean(errors.email)}
              autoComplete="email"
            />
            {errors.email ? <p className="site-field-error">{errors.email}</p> : null}
          </div>

          <div className="site-field">
            <label className="site-label" htmlFor="profile-phone">Phone</label>
            <input
              id="profile-phone"
              className="site-input"
              value={core.phone_number}
              onChange={(event) => {
                setCore((previous) => ({ ...previous, phone_number: event.target.value }));
                setSuccess('');
              }}
              autoComplete="tel"
            />
          </div>
        </div>

        {fields.length > 0 ? (
          <p className="site-form-section-label">Additional information</p>
        ) : null}

        <div className="site-profile-grid">
          {fields.map((field) => {
            const type = fieldType(field);
            const error = errors[field.uniqueKey];
            const value = values[field.uniqueKey];

            return (
              <div className="site-field" key={field.uniqueKey}>
                <label className="site-label" htmlFor={`profile-${field.uniqueKey}`}>
                  {field.fieldName}
                  {field.required ? <span className="site-required">*</span> : null}
                </label>

                {type === 'checkbox' ? (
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
                ) : type === 'fileupload' || type === 'file' ? (
                  <div className="site-file">
                    <input
                      id={`profile-${field.uniqueKey}`}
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
                    id={`profile-${field.uniqueKey}`}
                    type={type === 'number' ? 'number' : 'text'}
                    className="site-input"
                    value={value ?? ''}
                    onChange={(event) =>
                      setValue(
                        field.uniqueKey,
                        type === 'number'
                          ? event.target.value === ''
                            ? ''
                            : Number(event.target.value)
                          : event.target.value
                      )
                    }
                    aria-invalid={Boolean(error)}
                  />
                )}

                {field.description ? <p className="site-help">{field.description}</p> : null}
                {error ? <p className="site-field-error">{error}</p> : null}
              </div>
            );
          })}
        </div>

        <div className="site-profile-actions">
          <button
            type="submit"
            className="site-button site-button-primary"
            disabled={submitting}
          >
            {submitting ? 'Saving…' : 'Save changes'}
          </button>
        </div>
      </form>
    </div>
  );
}
