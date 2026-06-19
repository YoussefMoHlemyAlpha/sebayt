'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  getProfileStatus,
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

/**
 * Decision 35 — the "complete your profile" interstitial. Renders only the
 * required fields a grandfathered student still needs to fill, then returns
 * them to where they were headed.
 */
export default function CompleteProfileForm({ tenant, fields, next = '/' }) {
  const router = useRouter();
  const [token, setToken] = useState(null);
  const [pending, setPending] = useState(null); // field defs still required + empty
  const [values, setValues] = useState({});
  const [errors, setErrors] = useState({});
  const [uploading, setUploading] = useState({});
  const [formError, setFormError] = useState('');
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    let active = true;

    const init = async () => {
      const stored = readStudentSession();
      if (!stored || !isStudentSessionValid()) {
        clearStudentSession();
        router.replace(`/login?next=${encodeURIComponent(`/complete-profile?next=${next}`)}`);
        return;
      }
      setToken(stored.token);

      try {
        const [status, profile] = await Promise.all([
          getProfileStatus(tenant, stored.token),
          getStudentProfile(tenant, stored.token)
        ]);
        if (!active) {
          return;
        }
        if (status.complete) {
          router.replace(next);
          return;
        }
        const missingKeys = new Set((status.missingRequiredFields || []).map((f) => f.uniqueKey));
        setPending(fields.filter((field) => missingKeys.has(field.uniqueKey)));
        setValues(valuesFromStudent(profile));
      } catch (statusError) {
        if ([401, 403, 404].includes(statusError.status)) {
          clearStudentSession();
          router.replace('/login?next=/complete-profile');
          return;
        }
        setFormError(statusError.message || 'Could not load your profile');
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    };

    init();
    return () => {
      active = false;
    };
  }, [router, tenant, fields, next]);

  const setValue = (key, value) => {
    setValues((previous) => ({ ...previous, [key]: value }));
    setErrors((previous) => ({ ...previous, [key]: undefined }));
  };

  const toggleOption = (key, option) => {
    const current = Array.isArray(values[key]) ? values[key] : [];
    setValue(
      key,
      current.includes(option) ? current.filter((v) => v !== option) : [...current, option]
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

  const handleSubmit = async (event) => {
    event.preventDefault();
    setFormError('');

    const nextErrors = {};
    (pending || []).forEach((field) => {
      const messages = validateFieldValue(values[field.uniqueKey], field);
      if (messages.length > 0) {
        nextErrors[field.uniqueKey] = messages.join(' ');
      }
    });
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) {
      setFormError('Please fix the highlighted fields.');
      return;
    }

    setSubmitting(true);
    try {
      const additional_fields = (pending || []).map((field) => ({
        unique_key: field.uniqueKey,
        Value: values[field.uniqueKey],
        field_type: field.fieldType
      }));
      const updated = await updateStudentProfile(tenant, token, { additional_fields });
      saveStudentSession(token, updated);
      router.replace(next);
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
      } else {
        setFormError(submitError.message || 'Could not save your profile');
      }
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return <p className="site-progress-label">Loading…</p>;
  }

  return (
    <form className="site-form" onSubmit={handleSubmit} noValidate>
      {formError ? <p className="site-form-error">{formError}</p> : null}

      {(pending || []).map((field) => {
        const error = errors[field.uniqueKey];
        const value = values[field.uniqueKey];
        const type = String(field.fieldType || '').toLowerCase();

        return (
          <div className="site-field" key={field.uniqueKey}>
            <label className="site-label" htmlFor={`cp-${field.uniqueKey}`}>
              {field.fieldName}
              <span className="site-required">*</span>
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
                  id={`cp-${field.uniqueKey}`}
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
                id={`cp-${field.uniqueKey}`}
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

      <button
        type="submit"
        className="site-button site-button-primary site-button-block"
        disabled={submitting}
      >
        {submitting ? 'Saving…' : 'Save and continue'}
      </button>
    </form>
  );
}
