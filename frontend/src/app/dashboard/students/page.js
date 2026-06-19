'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useDashboard } from '../DashboardContext';
import { canManagePermission, inputClassName } from '@/components/dashboard/formStyles';
import {
  createStudent,
  deleteStudent,
  getRegistrationSettings,
  getStudents,
  setStudentStatus,
  updateStudent
} from '@/lib/api';

const emptyForm = () => ({
  name: '',
  email: '',
  phone_number: '',
  password: '',
  additionalValues: {}
});

const formatDate = (value) => {
  if (!value) {
    return '—';
  }
  try {
    return new Date(value).toLocaleDateString(undefined, {
      year: 'numeric',
      month: 'short',
      day: 'numeric'
    });
  } catch {
    return '—';
  }
};

// Build the additional_fields payload from the active registration fields
// and the values entered in the modal.
const buildAdditionalFields = (fields, values) =>
  fields
    .filter((field) => field.field_type !== 'fileupload')
    .map((field) => ({
      unique_key: field.unique_key,
      Value: values[field.unique_key],
      field_type: field.field_type
    }))
    .filter((entry) => entry.Value !== undefined && entry.Value !== '' &&
      !(Array.isArray(entry.Value) && entry.Value.length === 0));

export default function StudentsPage() {
  const { currentLms } = useDashboard();
  const lmsId = currentLms ? currentLms.id : null;
  const canManage = canManagePermission(currentLms, 'manage_students');

  const [items, setItems] = useState([]);
  const [regFields, setRegFields] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [search, setSearch] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState(null);
  const [form, setForm] = useState(emptyForm());
  const [fieldErrors, setFieldErrors] = useState({});
  const [saving, setSaving] = useState(false);

  const [viewing, setViewing] = useState(null);
  const [confirmDelete, setConfirmDelete] = useState(null);
  const [busyId, setBusyId] = useState(null);

  const activeRegFields = useMemo(
    () => regFields.filter((field) => field.Active),
    [regFields]
  );

  const loadItems = useCallback(async () => {
    if (!lmsId) {
      return;
    }

    setLoading(true);
    setError('');

    try {
      const [students, settings] = await Promise.all([
        getStudents(lmsId, { search: search.trim() || undefined }),
        getRegistrationSettings(lmsId).catch(() => ({ fields: [] }))
      ]);
      setItems(students);
      setRegFields(settings.fields || []);
    } catch (loadError) {
      setError(loadError.message || 'Failed to load students');
    } finally {
      setLoading(false);
    }
  }, [lmsId, search]);

  useEffect(() => {
    loadItems();
  }, [loadItems]);

  const openCreate = () => {
    setEditingItem(null);
    setForm(emptyForm());
    setFieldErrors({});
    setModalOpen(true);
  };

  const openEdit = (item) => {
    const additionalValues = {};
    (item.additionalFields || []).forEach((field) => {
      additionalValues[field.uniqueKey] = field.value;
    });
    setEditingItem(item);
    setForm({
      name: item.name || '',
      email: item.email || '',
      phone_number: item.phoneNumber || '',
      password: '',
      additionalValues
    });
    setFieldErrors({});
    setModalOpen(true);
  };

  const closeModal = () => {
    setModalOpen(false);
    setEditingItem(null);
    setForm(emptyForm());
    setFieldErrors({});
  };

  const setAdditionalValue = (key, value) => {
    setForm((prev) => ({
      ...prev,
      additionalValues: { ...prev.additionalValues, [key]: value }
    }));
  };

  const toggleCheckboxOption = (key, option) => {
    setForm((prev) => {
      const current = Array.isArray(prev.additionalValues[key])
        ? prev.additionalValues[key]
        : [];
      const next = current.includes(option)
        ? current.filter((value) => value !== option)
        : [...current, option];
      return {
        ...prev,
        additionalValues: { ...prev.additionalValues, [key]: next }
      };
    });
  };

  const applyValidationErrors = (validationErrors) => {
    const mapped = {};
    (validationErrors || []).forEach((entry) => {
      mapped[entry.field] = Array.isArray(entry.messages)
        ? entry.messages.join(' ')
        : String(entry.messages || '');
    });
    setFieldErrors(mapped);
  };

  const handleSave = async (event) => {
    event.preventDefault();
    setSaving(true);
    setError('');
    setFieldErrors({});

    try {
      const payload = {
        lmsId,
        name: form.name,
        email: form.email,
        phone_number: form.phone_number,
        additional_fields: buildAdditionalFields(activeRegFields, form.additionalValues)
      };

      if (form.password) {
        payload.password = form.password;
      }

      if (editingItem) {
        await updateStudent(editingItem.id, payload);
        setNotice('Student updated.');
      } else {
        await createStudent(payload);
        setNotice('Student added.');
      }

      closeModal();
      await loadItems();
    } catch (saveError) {
      if (saveError.validationErrors) {
        applyValidationErrors(saveError.validationErrors);
        setError('Please fix the highlighted fields.');
      } else {
        setError(saveError.message || 'Failed to save student');
      }
    } finally {
      setSaving(false);
    }
  };

  const handleToggleStatus = async (item) => {
    const next = item.status === 'suspended' ? 'active' : 'suspended';
    setBusyId(item.id);
    setError('');

    try {
      await setStudentStatus(item.id, lmsId, next);
      setNotice(next === 'suspended' ? 'Student suspended.' : 'Student reactivated.');
      await loadItems();
    } catch (statusError) {
      setError(statusError.message || 'Failed to update status');
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async () => {
    if (!confirmDelete) {
      return;
    }

    setBusyId(confirmDelete.id);
    setError('');

    try {
      await deleteStudent(lmsId, confirmDelete.id);
      setNotice('Student erased.');
      setConfirmDelete(null);
      await loadItems();
    } catch (deleteError) {
      setError(deleteError.message || 'Failed to delete student');
    } finally {
      setBusyId(null);
    }
  };

  if (!currentLms) {
    return <p className="text-gray-400">Select an LMS to manage students.</p>;
  }

  if (!canManage) {
    return (
      <div className="glass-panel rounded-2xl p-8 text-center">
        <h2 className="font-display text-2xl font-bold text-white">Students</h2>
        <p className="mt-2 text-gray-400">
          You need the <span className="text-brand-gold">Manage students</span> permission.
        </p>
      </div>
    );
  }

  return (
    <>
      <header className="flex flex-wrap items-end justify-between gap-4 border-b border-brand-blue-lighter/60 pb-6">
        <div>
          <h1 className="font-display text-3xl font-extrabold text-white md:text-4xl">Students</h1>
          <p className="mt-2 text-gray-400">
            Manage the students of {currentLms.name}.
          </p>
        </div>
        <button type="button" onClick={openCreate} className="btn-primary px-5 py-2.5 text-sm">
          Add student
        </button>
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

      <div className="mt-6 flex items-center gap-3">
        <input
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="Search by name, email, or phone…"
          className={`${inputClassName} max-w-md`}
        />
        {search ? (
          <button
            type="button"
            onClick={() => setSearch('')}
            className="text-sm text-gray-400 transition hover:text-white"
          >
            Clear
          </button>
        ) : null}
      </div>

      <div className="mt-6 glass-panel overflow-hidden rounded-2xl">
        {loading ? (
          <p className="p-8 text-sm text-gray-400">Loading students…</p>
        ) : items.length === 0 ? (
          <div className="p-8 text-center">
            <p className="text-gray-400">
              {search ? 'No students match your search.' : 'No students yet.'}
            </p>
            {!search ? (
              <button type="button" onClick={openCreate} className="btn-primary mt-4 px-5 py-2.5 text-sm">
                Add your first student
              </button>
            ) : null}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full text-left text-sm">
              <thead className="border-b border-brand-blue-lighter/60 bg-brand-blue/40 text-gray-400">
                <tr>
                  <th className="px-5 py-3 font-medium">Student</th>
                  <th className="px-5 py-3 font-medium">Phone</th>
                  <th className="px-5 py-3 font-medium">Status</th>
                  <th className="px-5 py-3 font-medium">Joined</th>
                  <th className="px-5 py-3 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {items.map((item) => (
                  <tr
                    key={item.id}
                    className="border-b border-brand-blue-lighter/40 last:border-b-0 hover:bg-brand-blue/30"
                  >
                    <td className="px-5 py-4">
                      <div className="flex items-center gap-3">
                        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-brand-blue-lighter/60 text-sm font-bold text-brand-gold">
                          {(item.name || item.email || '?').slice(0, 1).toUpperCase()}
                        </div>
                        <div className="min-w-0">
                          <p className="truncate font-medium text-white">{item.name || '—'}</p>
                          <p className="truncate text-xs text-gray-400">{item.email}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-5 py-4 text-gray-300">{item.phoneNumber || '—'}</td>
                    <td className="px-5 py-4">
                      <span
                        className={
                          item.status === 'suspended'
                            ? 'rounded-full border border-amber-500/30 bg-amber-500/10 px-2.5 py-1 text-xs font-medium text-amber-300'
                            : 'rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 text-xs font-medium text-emerald-300'
                        }
                      >
                        {item.status === 'suspended' ? 'Suspended' : 'Active'}
                      </span>
                    </td>
                    <td className="px-5 py-4 text-gray-400">{formatDate(item.createdAt)}</td>
                    <td className="px-5 py-4">
                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setViewing(item)}
                          className="rounded-lg border border-brand-blue-lighter px-3 py-1.5 text-xs font-medium text-gray-200 transition hover:border-brand-gold/50 hover:text-white"
                        >
                          View
                        </button>
                        <button
                          type="button"
                          onClick={() => openEdit(item)}
                          className="rounded-lg border border-brand-blue-lighter px-3 py-1.5 text-xs font-medium text-gray-200 transition hover:border-brand-gold/50 hover:text-white"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          disabled={busyId === item.id}
                          onClick={() => handleToggleStatus(item)}
                          className="rounded-lg border border-amber-500/30 px-3 py-1.5 text-xs font-medium text-amber-300 transition hover:bg-amber-500/10 disabled:opacity-60"
                        >
                          {item.status === 'suspended' ? 'Activate' : 'Suspend'}
                        </button>
                        <button
                          type="button"
                          disabled={busyId === item.id}
                          onClick={() => setConfirmDelete(item)}
                          className="rounded-lg border border-red-500/30 px-3 py-1.5 text-xs font-medium text-red-300 transition hover:bg-red-500/10 disabled:opacity-60"
                        >
                          Delete
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {modalOpen ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="glass-panel max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl p-6">
            <h2 className="font-display text-xl font-bold text-white">
              {editingItem ? 'Edit student' : 'Add student'}
            </h2>
            <form onSubmit={handleSave} className="mt-5 space-y-4">
              <div>
                <label className="mb-1.5 block text-sm text-gray-300">Full name</label>
                <input
                  value={form.name}
                  onChange={(event) => setForm((prev) => ({ ...prev, name: event.target.value }))}
                  className={inputClassName}
                  placeholder="Jane Doe"
                />
              </div>
              <div>
                <label className="mb-1.5 block text-sm text-gray-300">Email</label>
                <input
                  required
                  type="email"
                  value={form.email}
                  onChange={(event) => setForm((prev) => ({ ...prev, email: event.target.value }))}
                  className={inputClassName}
                  placeholder="student@example.com"
                />
                {fieldErrors.email ? (
                  <p className="mt-1 text-xs text-red-300">{fieldErrors.email}</p>
                ) : null}
              </div>
              <div>
                <label className="mb-1.5 block text-sm text-gray-300">Phone</label>
                <input
                  value={form.phone_number}
                  onChange={(event) =>
                    setForm((prev) => ({ ...prev, phone_number: event.target.value }))
                  }
                  className={inputClassName}
                  placeholder="+20 100 123 4567"
                />
              </div>
              <div>
                <label className="mb-1.5 block text-sm text-gray-300">
                  {editingItem ? 'New password' : 'Password'}
                  {editingItem ? (
                    <span className="ml-1 text-xs text-gray-500">(leave blank to keep current)</span>
                  ) : null}
                </label>
                <input
                  type="password"
                  required={!editingItem}
                  value={form.password}
                  onChange={(event) => setForm((prev) => ({ ...prev, password: event.target.value }))}
                  className={inputClassName}
                  placeholder="At least 8 characters"
                />
              </div>

              {activeRegFields.length > 0 ? (
                <div className="space-y-4 border-t border-brand-blue-lighter/50 pt-4">
                  <p className="text-xs font-medium uppercase tracking-wide text-gray-500">
                    Registration fields
                  </p>
                  {activeRegFields.map((field) => (
                    <div key={field.unique_key}>
                      <label className="mb-1.5 block text-sm text-gray-300">
                        {field.field_name}
                        {field.Required ? <span className="ml-1 text-brand-gold">*</span> : null}
                      </label>

                      {field.field_type === 'fileupload' ? (
                        <p className="rounded-lg border border-brand-blue-lighter/60 bg-brand-blue/40 px-3 py-2 text-xs text-gray-400">
                          File fields are collected when the student registers.
                        </p>
                      ) : field.field_type === 'checkbox' ? (
                        <div className="space-y-1.5">
                          {(field.multi_fields || []).map((option) => {
                            const selected = Array.isArray(form.additionalValues[field.unique_key])
                              ? form.additionalValues[field.unique_key].includes(option)
                              : false;
                            return (
                              <label key={option} className="flex items-center gap-2 text-sm text-gray-200">
                                <input
                                  type="checkbox"
                                  checked={selected}
                                  onChange={() => toggleCheckboxOption(field.unique_key, option)}
                                  className="h-4 w-4 rounded border-brand-blue-lighter"
                                />
                                {option}
                              </label>
                            );
                          })}
                        </div>
                      ) : (
                        <input
                          type={field.field_type === 'number' ? 'number' : 'text'}
                          value={form.additionalValues[field.unique_key] ?? ''}
                          onChange={(event) =>
                            setAdditionalValue(
                              field.unique_key,
                              field.field_type === 'number'
                                ? event.target.value === ''
                                  ? ''
                                  : Number(event.target.value)
                                : event.target.value
                            )
                          }
                          className={inputClassName}
                        />
                      )}

                      {field.Description ? (
                        <p className="mt-1 text-xs text-gray-500">{field.Description}</p>
                      ) : null}
                      {fieldErrors[field.unique_key] ? (
                        <p className="mt-1 text-xs text-red-300">{fieldErrors[field.unique_key]}</p>
                      ) : null}
                    </div>
                  ))}
                </div>
              ) : null}

              <div className="flex gap-3 pt-2">
                <button type="submit" disabled={saving} className="btn-primary px-5 py-2.5 text-sm disabled:opacity-60">
                  {saving ? 'Saving…' : editingItem ? 'Save changes' : 'Add student'}
                </button>
                <button type="button" onClick={closeModal} className="btn-secondary px-5 py-2.5 text-sm">
                  Cancel
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}

      {viewing ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="glass-panel max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl p-6">
            <div className="flex items-start justify-between">
              <h2 className="font-display text-xl font-bold text-white">Student details</h2>
              <button
                type="button"
                onClick={() => setViewing(null)}
                className="text-gray-400 transition hover:text-white"
              >
                ✕
              </button>
            </div>
            <dl className="mt-5 space-y-3 text-sm">
              {[
                ['Name', viewing.name || '—'],
                ['Email', viewing.email],
                ['Phone', viewing.phoneNumber || '—'],
                ['Status', viewing.status === 'suspended' ? 'Suspended' : 'Active'],
                ['Joined', formatDate(viewing.createdAt)]
              ].map(([label, value]) => (
                <div key={label} className="flex justify-between gap-4 border-b border-brand-blue-lighter/40 pb-2">
                  <dt className="text-gray-400">{label}</dt>
                  <dd className="text-right font-medium text-white">{value}</dd>
                </div>
              ))}
            </dl>
            {viewing.additionalFields && viewing.additionalFields.length > 0 ? (
              <div className="mt-5">
                <p className="text-xs font-medium uppercase tracking-wide text-gray-500">
                  Registration fields
                </p>
                <dl className="mt-2 space-y-2 text-sm">
                  {viewing.additionalFields.map((field) => (
                    <div key={field.uniqueKey} className="flex justify-between gap-4">
                      <dt className="text-gray-400">{field.uniqueKey}</dt>
                      <dd className="text-right text-white">
                        {Array.isArray(field.value) ? field.value.join(', ') : String(field.value ?? '—')}
                      </dd>
                    </div>
                  ))}
                </dl>
              </div>
            ) : null}
            <div className="mt-6">
              <button type="button" onClick={() => setViewing(null)} className="btn-secondary px-5 py-2.5 text-sm">
                Close
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {confirmDelete ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="glass-panel w-full max-w-md rounded-2xl p-6">
            <h2 className="font-display text-xl font-bold text-white">Erase student?</h2>
            <p className="mt-3 text-sm text-gray-300">
              This erases{' '}
              <span className="font-medium text-white">{confirmDelete.name || confirmDelete.email}</span>{': '}
              their personal info and uploaded files are removed and their access stops. Their{' '}
              <span className="text-white">earned certificates and financial records are kept</span>. This cannot be undone.
            </p>
            <p className="mt-2 text-xs text-gray-500">
              Tip: use <span className="text-amber-300">Suspend</span> instead to block access while keeping their data.
            </p>
            <div className="mt-6 flex gap-3">
              <button
                type="button"
                disabled={busyId === confirmDelete.id}
                onClick={handleDelete}
                className="rounded-lg border border-red-500/40 bg-red-500/10 px-5 py-2.5 text-sm font-medium text-red-200 transition hover:bg-red-500/20 disabled:opacity-60"
              >
                {busyId === confirmDelete.id ? 'Erasing…' : 'Erase student'}
              </button>
              <button
                type="button"
                onClick={() => setConfirmDelete(null)}
                className="btn-secondary px-5 py-2.5 text-sm"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
