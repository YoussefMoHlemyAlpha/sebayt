'use client';

import { useCallback, useEffect, useState } from 'react';
import { useDashboard } from '../DashboardContext';
import { canManagePermission, inputClassName } from '@/components/dashboard/formStyles';
import { getRegistrationSettings, updateRegistrationSettings } from '@/lib/api';

const FIELD_TYPES = [
  { value: 'text', label: 'Text' },
  { value: 'number', label: 'Number' },
  { value: 'checkbox', label: 'Checkbox' },
  { value: 'fileupload', label: 'File upload' }
];
const FILE_TYPES = ['pdf', 'image'];
const FILE_SIZES = ['1MB', '10MB', '100MB', '1GB', '10GB'];
const MAX_FILES = [1, 5, 10];

const slugify = (value) =>
  String(value || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');

const emptyField = (type = 'text') => ({
  field_name: '',
  unique_key: '',
  field_type: type,
  Required: false,
  Active: true,
  Description: '',
  multi_fields: type === 'checkbox' ? [''] : [],
  validation: {}
});

// Strip empty / unset entries so we never persist a rule that is "active but blank".
const num = (value) => (value === '' || value === null || value === undefined ? undefined : Number(value));

const cleanValidation = (type, raw) => {
  const v = raw || {};
  const out = {};

  if (type === 'number') {
    ['GreaterThan', 'GreaterThanOrEqual', 'LessThan', 'LessThanOrEqual', 'EqualTo', 'notEqualTo'].forEach((key) => {
      const n = num(v[key]);
      if (n !== undefined && !Number.isNaN(n)) out[key] = n;
    });
    ['Between', 'notBetween'].forEach((key) => {
      const min = num(v[key]?.min);
      const max = num(v[key]?.max);
      if (min !== undefined || max !== undefined) {
        out[key] = {};
        if (min !== undefined) out[key].min = min;
        if (max !== undefined) out[key].max = max;
      }
    });
    if (v.isNumber) out.isNumber = true;
    if (v.wholeNumber) out.wholeNumber = true;
  }

  if (type === 'text') {
    ['Contains', 'DoesntContain'].forEach((key) => {
      if (v[key]) out[key] = String(v[key]);
    });
    if (v.Email) out.Email = true;
    if (v.IsUrl) out.IsUrl = true;
    const min = num(v.MinCharacterCount);
    const max = num(v.MaxCharacterCount);
    if (min !== undefined && !Number.isNaN(min)) out.MinCharacterCount = min;
    if (max !== undefined && !Number.isNaN(max)) out.MaxCharacterCount = max;
    const re = {};
    ['Matches', 'DoesntMatch', 'Contains', 'DoesntContain'].forEach((key) => {
      if (v.RegularExpression?.[key]) re[key] = String(v.RegularExpression[key]);
    });
    if (Object.keys(re).length > 0) out.RegularExpression = re;
  }

  if (type === 'checkbox') {
    ['selectAtLeast', 'selectAtMost', 'selectExactly'].forEach((key) => {
      const n = num(v[key]);
      if (n !== undefined && !Number.isNaN(n)) out[key] = n;
    });
  }

  if (type === 'fileupload') {
    if (Array.isArray(v.AllowedFileTypes) && v.AllowedFileTypes.length > 0) {
      out.AllowedFileTypes = v.AllowedFileTypes;
    }
    if (v.maxFiles) out.maxFiles = Number(v.maxFiles);
    if (v.maxFileSize) out.maxFileSize = v.maxFileSize;
  }

  return out;
};

export default function RegistrationSettingsPage() {
  const { currentLms } = useDashboard();
  const lmsId = currentLms ? currentLms.id : null;
  const canManage = canManagePermission(currentLms, 'manage_settings');

  const [fields, setFields] = useState([]);
  const [systemFields, setSystemFields] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const load = useCallback(async () => {
    if (!lmsId) {
      return;
    }
    setLoading(true);
    setError('');
    try {
      const data = await getRegistrationSettings(lmsId);
      setSystemFields(data.systemFields || []);
      setFields(
        (data.fields || []).map((field) => ({
          field_name: field.field_name || '',
          unique_key: field.unique_key || '',
          field_type: field.field_type || 'text',
          Required: Boolean(field.Required),
          Active: field.Active !== false,
          Description: field.Description || '',
          multi_fields: Array.isArray(field.multi_fields) ? field.multi_fields : [],
          validation: field.validation || {}
        }))
      );
    } catch (loadError) {
      setError(loadError.message || 'Failed to load registration settings');
    } finally {
      setLoading(false);
    }
  }, [lmsId]);

  useEffect(() => {
    load();
  }, [load]);

  const patchField = (index, patch) => {
    setFields((prev) => prev.map((field, i) => (i === index ? { ...field, ...patch } : field)));
  };

  const patchValidation = (index, patch) => {
    setFields((prev) =>
      prev.map((field, i) =>
        i === index ? { ...field, validation: { ...field.validation, ...patch } } : field
      )
    );
  };

  const onNameChange = (index, value) => {
    setFields((prev) =>
      prev.map((field, i) => {
        if (i !== index) return field;
        const autoKey = !field.unique_key || field.unique_key === slugify(field.field_name);
        return {
          ...field,
          field_name: value,
          unique_key: autoKey ? slugify(value) : field.unique_key
        };
      })
    );
  };

  const onTypeChange = (index, type) => {
    setFields((prev) =>
      prev.map((field, i) =>
        i === index
          ? {
              ...field,
              field_type: type,
              validation: {},
              multi_fields: type === 'checkbox' && field.multi_fields.length === 0 ? [''] : field.multi_fields
            }
          : field
      )
    );
  };

  const addField = () => setFields((prev) => [...prev, emptyField()]);
  const removeField = (index) => setFields((prev) => prev.filter((_, i) => i !== index));
  const move = (index, delta) => {
    setFields((prev) => {
      const next = [...prev];
      const target = index + delta;
      if (target < 0 || target >= next.length) return prev;
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });
  };

  const handleSave = async () => {
    setSaving(true);
    setError('');
    setNotice('');
    try {
      const payload = fields.map((field) => ({
        field_name: field.field_name,
        unique_key: slugify(field.unique_key || field.field_name),
        field_type: field.field_type,
        Required: field.Required,
        Active: field.Active,
        Description: field.Description,
        multi_fields:
          field.field_type === 'checkbox'
            ? field.multi_fields.map((option) => option.trim()).filter(Boolean)
            : [],
        validation: cleanValidation(field.field_type, field.validation)
      }));
      const data = await updateRegistrationSettings(lmsId, payload);
      setFields(
        (data.fields || []).map((field) => ({
          field_name: field.field_name || '',
          unique_key: field.unique_key || '',
          field_type: field.field_type || 'text',
          Required: Boolean(field.Required),
          Active: field.Active !== false,
          Description: field.Description || '',
          multi_fields: Array.isArray(field.multi_fields) ? field.multi_fields : [],
          validation: field.validation || {}
        }))
      );
      setNotice('Registration form saved.');
    } catch (saveError) {
      setError(saveError.message || 'Failed to save registration settings');
    } finally {
      setSaving(false);
    }
  };

  if (!currentLms) {
    return <p className="text-gray-400">Select an LMS to configure its registration form.</p>;
  }

  if (!canManage) {
    return (
      <div className="glass-panel rounded-2xl p-8 text-center">
        <h2 className="font-display text-2xl font-bold text-white">Registration</h2>
        <p className="mt-2 text-gray-400">
          You need the <span className="text-brand-gold">Manage settings</span> permission.
        </p>
      </div>
    );
  }

  return (
    <>
      <header className="flex flex-wrap items-end justify-between gap-4 border-b border-brand-blue-lighter/60 pb-6">
        <div>
          <h1 className="font-display text-3xl font-extrabold text-white md:text-4xl">Registration form</h1>
          <p className="mt-2 text-gray-400">
            Define the fields and validation rules students see when they sign up to {currentLms.name}.
          </p>
        </div>
        <div className="flex gap-3">
          <button type="button" onClick={addField} className="btn-secondary px-5 py-2.5 text-sm">
            Add field
          </button>
          <button type="button" onClick={handleSave} disabled={saving} className="btn-primary px-5 py-2.5 text-sm disabled:opacity-60">
            {saving ? 'Saving…' : 'Save form'}
          </button>
        </div>
      </header>

      {notice ? (
        <p className="mt-6 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-300">
          {notice}
        </p>
      ) : null}
      {error ? (
        <p className="mt-6 rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-300">
          {error}
        </p>
      ) : null}

      {!loading && systemFields.length > 0 ? (
        <div className="mt-8 glass-panel rounded-2xl p-6">
          <div className="flex items-center gap-2">
            <h2 className="font-display text-lg font-bold text-white">System fields</h2>
            <span className="rounded-full bg-brand-blue-lighter/60 px-2.5 py-0.5 text-xs text-gray-300">
              Always collected · can&apos;t be edited
            </span>
          </div>
          <p className="mt-1 text-sm text-gray-400">
            Every signup always collects these identity fields so login and account recovery keep working.
          </p>
          <div className="mt-4 grid gap-2 sm:grid-cols-2">
            {systemFields.map((field) => (
              <div
                key={field.unique_key}
                className="flex items-center justify-between rounded-lg border border-brand-blue-lighter/50 bg-brand-blue/30 px-4 py-2.5 opacity-90"
              >
                <span className="text-sm font-medium text-gray-200">{field.field_name}</span>
                <span className="text-xs text-gray-500">{field.Required ? 'Required' : 'Optional'}</span>
              </div>
            ))}
          </div>
        </div>
      ) : null}

      {!loading ? (
        <p className="mt-8 text-sm font-medium text-gray-300">Custom fields</p>
      ) : null}

      {loading ? (
        <p className="mt-8 text-sm text-gray-400">Loading…</p>
      ) : fields.length === 0 ? (
        <div className="mt-8 glass-panel rounded-2xl p-8 text-center">
          <p className="text-gray-400">
            No custom fields yet. Students currently sign up with just name, email, phone, and password.
          </p>
          <button type="button" onClick={addField} className="btn-primary mt-4 px-5 py-2.5 text-sm">
            Add your first field
          </button>
        </div>
      ) : (
        <div className="mt-8 space-y-5">
          {fields.map((field, index) => (
            <FieldEditor
              key={index}
              field={field}
              index={index}
              total={fields.length}
              onName={onNameChange}
              onType={onTypeChange}
              patchField={patchField}
              patchValidation={patchValidation}
              move={move}
              remove={removeField}
            />
          ))}
        </div>
      )}
    </>
  );
}

const Labeled = ({ label, children }) => (
  <label className="block">
    <span className="mb-1.5 block text-xs text-gray-400">{label}</span>
    {children}
  </label>
);

const NumberRule = ({ label, value, onChange }) => (
  <Labeled label={label}>
    <input
      type="number"
      value={value ?? ''}
      onChange={(event) => onChange(event.target.value)}
      className={inputClassName}
    />
  </Labeled>
);

const TextRule = ({ label, value, onChange, placeholder }) => (
  <Labeled label={label}>
    <input
      value={value ?? ''}
      onChange={(event) => onChange(event.target.value)}
      placeholder={placeholder}
      className={inputClassName}
    />
  </Labeled>
);

const Check = ({ label, checked, onChange }) => (
  <label className="flex items-center gap-2 text-sm text-gray-200">
    <input type="checkbox" checked={Boolean(checked)} onChange={(event) => onChange(event.target.checked)} className="h-4 w-4" />
    {label}
  </label>
);

function FieldEditor({ field, index, total, onName, onType, patchField, patchValidation, move, remove }) {
  const v = field.validation || {};

  const setMulti = (next) => patchField(index, { multi_fields: next });

  return (
    <div className={`glass-panel rounded-2xl p-5 ${field.Active ? '' : 'opacity-70'}`}>
      <div className="flex flex-wrap items-start gap-4">
        <div className="grid flex-1 gap-4 md:grid-cols-2">
          <Labeled label="Field label">
            <input
              value={field.field_name}
              onChange={(event) => onName(index, event.target.value)}
              placeholder="e.g. Age"
              className={inputClassName}
            />
          </Labeled>
          <Labeled label="Field key (unique)">
            <input
              value={field.unique_key}
              onChange={(event) => patchField(index, { unique_key: event.target.value })}
              placeholder="age"
              className={`${inputClassName} font-mono`}
            />
          </Labeled>
          <Labeled label="Type">
            <select
              value={field.field_type}
              onChange={(event) => onType(index, event.target.value)}
              className={inputClassName}
            >
              {FIELD_TYPES.map((type) => (
                <option key={type.value} value={type.value} className="bg-brand-blue">
                  {type.label}
                </option>
              ))}
            </select>
          </Labeled>
          <Labeled label="Help text (optional)">
            <input
              value={field.Description}
              onChange={(event) => patchField(index, { Description: event.target.value })}
              className={inputClassName}
            />
          </Labeled>
        </div>
        <div className="flex flex-col items-end gap-2">
          <div className="flex gap-1">
            <button
              type="button"
              onClick={() => move(index, -1)}
              disabled={index === 0}
              className="rounded-md border border-brand-blue-lighter px-2 py-1 text-xs text-gray-300 disabled:opacity-40"
              aria-label="Move up"
            >
              ↑
            </button>
            <button
              type="button"
              onClick={() => move(index, 1)}
              disabled={index === total - 1}
              className="rounded-md border border-brand-blue-lighter px-2 py-1 text-xs text-gray-300 disabled:opacity-40"
              aria-label="Move down"
            >
              ↓
            </button>
            <button
              type="button"
              onClick={() => remove(index)}
              className="rounded-md border border-red-500/30 px-2 py-1 text-xs text-red-300 hover:bg-red-500/10"
            >
              Remove
            </button>
          </div>
          <Check label="Required" checked={field.Required} onChange={(checked) => patchField(index, { Required: checked })} />
          <Check label="Active" checked={field.Active} onChange={(checked) => patchField(index, { Active: checked })} />
        </div>
      </div>

      {/* Type-specific validation */}
      <div className="mt-5 border-t border-brand-blue-lighter/50 pt-4">
        <p className="mb-3 text-xs font-medium uppercase tracking-wide text-gray-500">Validation rules</p>

        {field.field_type === 'number' ? (
          <div className="space-y-4">
            <div className="grid gap-3 md:grid-cols-3">
              <NumberRule label="Greater than" value={v.GreaterThan} onChange={(x) => patchValidation(index, { GreaterThan: x })} />
              <NumberRule label="Greater than or equal" value={v.GreaterThanOrEqual} onChange={(x) => patchValidation(index, { GreaterThanOrEqual: x })} />
              <NumberRule label="Less than" value={v.LessThan} onChange={(x) => patchValidation(index, { LessThan: x })} />
              <NumberRule label="Less than or equal" value={v.LessThanOrEqual} onChange={(x) => patchValidation(index, { LessThanOrEqual: x })} />
              <NumberRule label="Equal to" value={v.EqualTo} onChange={(x) => patchValidation(index, { EqualTo: x })} />
              <NumberRule label="Not equal to" value={v.notEqualTo} onChange={(x) => patchValidation(index, { notEqualTo: x })} />
            </div>
            <div className="grid gap-3 md:grid-cols-4">
              <NumberRule label="Between (min)" value={v.Between?.min} onChange={(x) => patchValidation(index, { Between: { ...v.Between, min: x } })} />
              <NumberRule label="Between (max)" value={v.Between?.max} onChange={(x) => patchValidation(index, { Between: { ...v.Between, max: x } })} />
              <NumberRule label="Not between (min)" value={v.notBetween?.min} onChange={(x) => patchValidation(index, { notBetween: { ...v.notBetween, min: x } })} />
              <NumberRule label="Not between (max)" value={v.notBetween?.max} onChange={(x) => patchValidation(index, { notBetween: { ...v.notBetween, max: x } })} />
            </div>
            <div className="flex gap-6">
              <Check label="Must be a number" checked={v.isNumber} onChange={(x) => patchValidation(index, { isNumber: x })} />
              <Check label="Must be a whole number" checked={v.wholeNumber} onChange={(x) => patchValidation(index, { wholeNumber: x })} />
            </div>
          </div>
        ) : null}

        {field.field_type === 'text' ? (
          <div className="space-y-4">
            <div className="grid gap-3 md:grid-cols-2">
              <TextRule label="Must contain" value={v.Contains} onChange={(x) => patchValidation(index, { Contains: x })} />
              <TextRule label="Must not contain" value={v.DoesntContain} onChange={(x) => patchValidation(index, { DoesntContain: x })} />
              <NumberRule label="Min characters" value={v.MinCharacterCount} onChange={(x) => patchValidation(index, { MinCharacterCount: x })} />
              <NumberRule label="Max characters" value={v.MaxCharacterCount} onChange={(x) => patchValidation(index, { MaxCharacterCount: x })} />
            </div>
            <div className="flex gap-6">
              <Check label="Must be an email" checked={v.Email} onChange={(x) => patchValidation(index, { Email: x })} />
              <Check label="Must be a URL" checked={v.IsUrl} onChange={(x) => patchValidation(index, { IsUrl: x })} />
            </div>
            <div className="grid gap-3 md:grid-cols-2">
              <TextRule label="Regex — matches" value={v.RegularExpression?.Matches} onChange={(x) => patchValidation(index, { RegularExpression: { ...v.RegularExpression, Matches: x } })} placeholder="^[A-Z].*" />
              <TextRule label="Regex — doesn't match" value={v.RegularExpression?.DoesntMatch} onChange={(x) => patchValidation(index, { RegularExpression: { ...v.RegularExpression, DoesntMatch: x } })} />
              <TextRule label="Regex — contains" value={v.RegularExpression?.Contains} onChange={(x) => patchValidation(index, { RegularExpression: { ...v.RegularExpression, Contains: x } })} />
              <TextRule label="Regex — doesn't contain" value={v.RegularExpression?.DoesntContain} onChange={(x) => patchValidation(index, { RegularExpression: { ...v.RegularExpression, DoesntContain: x } })} />
            </div>
          </div>
        ) : null}

        {field.field_type === 'checkbox' ? (
          <div className="space-y-4">
            <div>
              <span className="mb-1.5 block text-xs text-gray-400">Options</span>
              <div className="space-y-2">
                {field.multi_fields.map((option, optionIndex) => (
                  <div key={optionIndex} className="flex gap-2">
                    <input
                      value={option}
                      onChange={(event) =>
                        setMulti(field.multi_fields.map((o, i) => (i === optionIndex ? event.target.value : o)))
                      }
                      placeholder={`Option ${optionIndex + 1}`}
                      className={inputClassName}
                    />
                    <button
                      type="button"
                      onClick={() => setMulti(field.multi_fields.filter((_, i) => i !== optionIndex))}
                      className="rounded-md border border-red-500/30 px-3 text-xs text-red-300 hover:bg-red-500/10"
                    >
                      ✕
                    </button>
                  </div>
                ))}
              </div>
              <button
                type="button"
                onClick={() => setMulti([...field.multi_fields, ''])}
                className="mt-2 text-xs font-medium text-brand-gold hover:underline"
              >
                + Add option
              </button>
            </div>
            <div className="grid gap-3 md:grid-cols-3">
              <NumberRule label="Select at least" value={v.selectAtLeast} onChange={(x) => patchValidation(index, { selectAtLeast: x })} />
              <NumberRule label="Select at most" value={v.selectAtMost} onChange={(x) => patchValidation(index, { selectAtMost: x })} />
              <NumberRule label="Select exactly" value={v.selectExactly} onChange={(x) => patchValidation(index, { selectExactly: x })} />
            </div>
          </div>
        ) : null}

        {field.field_type === 'fileupload' ? (
          <div className="space-y-4">
            <div>
              <span className="mb-1.5 block text-xs text-gray-400">Allowed file types</span>
              <div className="flex gap-6">
                {FILE_TYPES.map((type) => {
                  const selected = Array.isArray(v.AllowedFileTypes) && v.AllowedFileTypes.includes(type);
                  return (
                    <Check
                      key={type}
                      label={type.toUpperCase()}
                      checked={selected}
                      onChange={(checked) => {
                        const current = Array.isArray(v.AllowedFileTypes) ? v.AllowedFileTypes : [];
                        patchValidation(index, {
                          AllowedFileTypes: checked
                            ? [...current, type]
                            : current.filter((t) => t !== type)
                        });
                      }}
                    />
                  );
                })}
              </div>
            </div>
            <div className="grid gap-3 md:grid-cols-2">
              <Labeled label="Max number of files">
                <select
                  value={v.maxFiles || ''}
                  onChange={(event) => patchValidation(index, { maxFiles: event.target.value ? Number(event.target.value) : undefined })}
                  className={inputClassName}
                >
                  <option value="" className="bg-brand-blue">No limit</option>
                  {MAX_FILES.map((n) => (
                    <option key={n} value={n} className="bg-brand-blue">{n}</option>
                  ))}
                </select>
              </Labeled>
              <Labeled label="Max file size">
                <select
                  value={v.maxFileSize || ''}
                  onChange={(event) => patchValidation(index, { maxFileSize: event.target.value || undefined })}
                  className={inputClassName}
                >
                  <option value="" className="bg-brand-blue">No limit</option>
                  {FILE_SIZES.map((size) => (
                    <option key={size} value={size} className="bg-brand-blue">{size}</option>
                  ))}
                </select>
              </Labeled>
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}
