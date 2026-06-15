'use client';

import { useCallback, useEffect, useState, useRef } from 'react';
import { useDashboard } from '../DashboardContext';
import {
  getPaymentGateways,
  getConfiguredGateways,
  configureGateway,
  createSystemGateway,
  updateSystemGateway,
  deleteSystemGateway,
  toggleGateway
} from '@/lib/api';

const VIEWS = {
  TENANT: 'tenant',
  SYSTEM: 'system'
};

const isSecretField = (fieldType) => {
  const t = (fieldType || '').toLowerCase();
  return t === 'password' || t === 'secret';
};

const fieldTypeToInput = (fieldType) => {
  switch ((fieldType || '').toLowerCase()) {
    case 'password':
    case 'secret':
      return 'password';
    case 'number':
      return 'number';
    default:
      return 'text';
  }
};

export default function PaymentsPage() {
  const { currentLms } = useDashboard();
  const lmsId = currentLms?.id;

  const [view, setView] = useState(VIEWS.TENANT);

  const [availableGateways, setAvailableGateways] = useState([]);
  const [configuredGateways, setConfiguredGateways] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  // --- Tenant View State ---
  const [expandedGateway, setExpandedGateway] = useState(null);
  const [credentials, setCredentials] = useState({});
  const [savingGateway, setSavingGateway] = useState(false);
  const [configError, setConfigError] = useState('');
  const [configSuccess, setConfigSuccess] = useState(null); // { gatewayName, message } | null
  const [togglePendingId, setTogglePendingId] = useState(null);
  const [toggleError, setToggleError] = useState(null); // { gatewayName, message } | null
  const [confirmDialog, setConfirmDialog] = useState(null); // { title, message, onConfirm } | null

  // --- System View State ---
  const [systemModalOpen, setSystemModalOpen] = useState(false);
  const [editingSystemId, setEditingSystemId] = useState(null);
  const [systemName, setSystemName] = useState('');
  const [systemLogo, setSystemLogo] = useState('');
  const [systemFields, setSystemFields] = useState([]);
  const [savingSystem, setSavingSystem] = useState(false);
  const [systemError, setSystemError] = useState('');
  
  // Increments on every loadData call. The response handler checks the
  // captured token against the current one to avoid overwriting state
  // with a stale response after a fast LMS switch.
  const loadTokenRef = useRef(0);

  const loadData = useCallback(async () => {
    if (!lmsId) return;
    const token = ++loadTokenRef.current;
    setLoadError('');
    try {
      setLoading(true);
      const [gateways, configured] = await Promise.all([
        getPaymentGateways(),
        getConfiguredGateways(lmsId)
      ]);
      if (token !== loadTokenRef.current) return; // a newer call has superseded us
      setAvailableGateways(gateways);
      setConfiguredGateways(configured);
    } catch (err) {
      if (token !== loadTokenRef.current) return;
      console.error('Failed to load gateways', err);
      setLoadError(err.message || 'Failed to load payment gateways.');
    } finally {
      if (token === loadTokenRef.current) {
        setLoading(false);
      }
    }
  }, [lmsId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Reset per-tenant UI state when the user switches LMSes. Without this,
  // the previously expanded gateway, draft credentials, and success/error
  // messages leak into the new tenant's view.
  useEffect(() => {
    setExpandedGateway(null);
    setCredentials({});
    setConfigError('');
    setConfigSuccess(null);
    setTogglePendingId(null);
    setToggleError(null);
    setConfirmDialog(null);
    setLoadError('');
  }, [lmsId]);

  // --- Tenant Gateway Functions ---
  const handleExpand = (gateway) => {
    if (expandedGateway === gateway.name) {
      setExpandedGateway(null);
      setConfigSuccess(null);
      return;
    }
    setExpandedGateway(gateway.name);
    setCredentials({});
    setConfigError('');
    setConfigSuccess(null);
  };

  const handleFieldChange = (fieldName, value) => {
    setCredentials((prev) => ({ ...prev, [fieldName]: value }));
  };

  const handleConfigure = async (e, gatewayName) => {
    e.preventDefault();
    if (!lmsId || !gatewayName) return;

    const existing = configuredGateways.find((g) => g.gatewayType === gatewayName);
    const existingCreds = existing?.credentials || {};

    // Only send fields the user actually filled in. Merge with existing so
    // a partial update doesn't wipe previously saved credentials.
    const mergedCredentials = { ...existingCreds };
    for (const [key, value] of Object.entries(credentials)) {
      if (value !== '' && value != null) {
        mergedCredentials[key] = value;
      }
    }

    setSavingGateway(true);
    setConfigError('');
    setConfigSuccess(null);

    try {
      await configureGateway({
        lmsId,
        gatewayType: gatewayName,
        credentials: mergedCredentials
      });
      setConfigSuccess({ gatewayName, message: `${gatewayName} configured successfully!` });
      setCredentials({});
      await loadData();

      // Close the configuration panel so it doesn't "stick" open.
      // The success message is also rendered in the card header so it
      // remains visible after the form unmounts.
      setExpandedGateway(null);
    } catch (err) {
      setConfigError(err.message || 'Failed to configure gateway');
    } finally {
      setSavingGateway(false);
    }
  };

  const handleToggleActive = async (existingId, gatewayName, isActive) => {
    setTogglePendingId(existingId);
    setToggleError(null);
    try {
      await toggleGateway(existingId, lmsId, isActive);
      await loadData();
    } catch (err) {
      console.error('Failed to toggle gateway status', err);
      setToggleError({
        gatewayName,
        message: err.message || 'Failed to update gateway status.'
      });
    } finally {
      setTogglePendingId(null);
    }
  };

  // --- System Gateway Functions ---
  const openSystemModal = (gateway = null) => {
    setSystemError('');
    if (gateway) {
      setEditingSystemId(gateway.id);
      setSystemName(gateway.name);
      setSystemLogo(gateway.logo || '');
      // Deep copy to avoid mutating state directly
      setSystemFields(structuredClone(gateway.requiredFields || []));
    } else {
      setEditingSystemId(null);
      setSystemName('');
      setSystemLogo('');
      setSystemFields([]);
    }
    setSystemModalOpen(true);
  };

  const closeSystemModal = () => {
    setSystemModalOpen(false);
  };

  const handleImageUpload = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const MAX_BYTES = 1 * 1024 * 1024; // 1 MB
    if (file.size > MAX_BYTES) {
      setSystemError(`Image is too large (${Math.round(file.size / 1024)} KB). Max 1 MB.`);
      e.target.value = '';
      return;
    }
    if (!file.type.startsWith('image/')) {
      setSystemError('Selected file is not an image.');
      e.target.value = '';
      return;
    }

    setSystemError('');
    const reader = new FileReader();
    reader.onloadend = () => {
      setSystemLogo(reader.result); // Base64 string
    };
    reader.onerror = () => {
      setSystemError('Failed to read image file.');
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const addFieldRow = () => {
    setSystemFields([...systemFields, { field_name: '', field_type: 'text' }]);
  };

  const updateFieldRow = (index, key, value) => {
    const updated = [...systemFields];
    updated[index][key] = value;
    setSystemFields(updated);
  };

  const removeFieldRow = (index) => {
    setSystemFields(systemFields.filter((_, i) => i !== index));
  };

  const handleSaveSystemGateway = async (e) => {
    e.preventDefault();
    setSavingSystem(true);
    setSystemError('');

    // Duplicate field_name check. The tenant form keys inputs by
    // field_name, so duplicates would silently collide.
    const names = systemFields.map((f) => (f.field_name || '').trim()).filter(Boolean);
    const duplicates = names.filter((n, i) => names.indexOf(n) !== i);
    if (duplicates.length > 0) {
      setSystemError(`Duplicate field name: "${duplicates[0]}". Each field must be unique.`);
      setSavingSystem(false);
      return;
    }

    const payload = {
      Name: systemName,
      Logo: systemLogo,
      Required_Fields: systemFields
    };

    try {
      if (editingSystemId) {
        await updateSystemGateway(editingSystemId, payload);
      } else {
        await createSystemGateway(payload);
      }
      closeSystemModal();
      await loadData();
    } catch (err) {
      setSystemError(err.message || 'Failed to save system gateway');
    } finally {
      setSavingSystem(false);
    }
  };

  const handleDeleteSystemGateway = (gateway) => {
    setConfirmDialog({
      title: `Delete "${gateway.name}"?`,
      message:
        'This will completely remove this global gateway. Existing tenant configurations that depend on it may break.',
      confirmLabel: 'Delete',
      confirmTone: 'danger',
      onConfirm: async () => {
        setConfirmDialog(null);
        try {
          await deleteSystemGateway(gateway.id);
          await loadData();
        } catch (err) {
          console.error(err);
          setSystemError(err.message || 'Failed to delete gateway');
        }
      }
    });
  };

  if (!currentLms) {
    return (
      <div className="text-center py-20 text-gray-400">
        Select an LMS to manage payments.
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto space-y-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-brand-blue-lighter/40 pb-5">
        <div>
          <h1 className="font-display text-2xl font-bold text-white mb-1">
            {view === VIEWS.TENANT ? 'Payment Gateways' : 'Manage System Gateways'}
          </h1>
          <p className="text-gray-400 text-sm">
            {view === VIEWS.TENANT 
              ? `Configure payment gateways for ` 
              : 'Add or modify the available payment gateways for all tenants.'}
            {view === VIEWS.TENANT && <span className="text-brand-gold font-medium">{currentLms.name}</span>}
          </p>
        </div>
        <div>
          <button
            onClick={() => setView(view === VIEWS.TENANT ? VIEWS.SYSTEM : VIEWS.TENANT)}
            className="btn-secondary whitespace-nowrap px-4 py-2 text-sm text-brand-gold border border-brand-gold/50 hover:bg-brand-gold/10"
          >
            {view === VIEWS.TENANT ? 'Manage System Gateways' : 'Back to Workspace Gateways'}
          </button>
        </div>
      </div>

      {loading ? (
        <div className="glass-panel rounded-xl p-8 text-center text-brand-gold animate-pulse">
          Loading gateways…
        </div>
      ) : loadError ? (
        <div className="glass-panel rounded-xl p-6 flex items-center justify-between gap-4 border border-red-500/30">
          <p className="text-sm text-red-300">{loadError}</p>
          <button
            type="button"
            onClick={loadData}
            className="btn-secondary px-4 py-2 text-sm whitespace-nowrap"
          >
            Retry
          </button>
        </div>
      ) : view === VIEWS.TENANT ? (
        /* ================= TENANT VIEW ================= */
        <div className="grid gap-6 md:grid-cols-2 items-start">
          {availableGateways.map((gateway) => {
            const existing = configuredGateways.find((g) => g.gatewayType === gateway.name);
            const isExpanded = expandedGateway === gateway.name;

            return (
              <div
                key={gateway.name}
                className="glass-panel flex flex-col rounded-xl overflow-hidden border border-brand-blue-lighter/40 transition hover:border-brand-gold/30"
              >
                {/* Card Header */}
                <div className="p-5 flex items-center justify-between">
                  <div className="flex items-center gap-4">
                    {gateway.logo ? (
                      <img
                        src={gateway.logo}
                        alt={gateway.name}
                        className="h-10 w-10 rounded-lg object-contain bg-white/10 p-1.5"
                      />
                    ) : (
                      <div className="h-10 w-10 rounded-lg bg-white/10 flex items-center justify-center text-xl font-bold text-gray-300">
                        {gateway.name.charAt(0)}
                      </div>
                    )}
                    <div>
                      <h3 className="font-display font-bold text-white text-lg leading-tight">
                        {gateway.name}
                      </h3>

                      {/* Status & Toggle */}
                      <div className="mt-1 flex items-center gap-2">
                        <span
                          className={`inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-xs font-medium ${
                            existing?.isActive
                              ? 'bg-emerald-500/15 text-emerald-400 ring-1 ring-emerald-500/20'
                              : 'bg-gray-500/15 text-gray-400 ring-1 ring-gray-500/20'
                          }`}
                        >
                          <span
                            className={`h-1.5 w-1.5 rounded-full ${
                              existing?.isActive ? 'bg-emerald-400' : 'bg-gray-400'
                            }`}
                          />
                          {existing ? (existing.isActive ? 'Active' : 'Inactive') : 'Not Configured'}
                        </span>

                        {existing && (
                          <button
                            onClick={() => handleToggleActive(existing.id, gateway.name, !existing.isActive)}
                            disabled={togglePendingId === existing.id}
                            className="text-xs text-brand-gold hover:underline disabled:opacity-50 disabled:cursor-not-allowed"
                            aria-label={`${existing.isActive ? 'Disable' : 'Enable'} ${gateway.name}`}
                          >
                            {togglePendingId === existing.id
                              ? 'Updating…'
                              : existing.isActive
                              ? 'Disable'
                              : 'Enable'}
                          </button>
                        )}
                      </div>

                      {/* Card-level success message. Survives the form panel
                          closing so the user actually sees the confirmation. */}
                      {configSuccess && configSuccess.gatewayName === gateway.name && !isExpanded && (
                        <p className="mt-2 text-xs text-emerald-400">
                          {configSuccess.message}
                        </p>
                      )}

                      {/* Card-level toggle error. Replaces the previous alert(). */}
                      {toggleError && toggleError.gatewayName === gateway.name && (
                        <p className="mt-2 text-xs text-red-400">
                          {toggleError.message}
                        </p>
                      )}
                    </div>
                  </div>
                  <button
                    onClick={() => handleExpand(gateway)}
                    className="btn-secondary px-4 py-2 text-sm"
                  >
                    {isExpanded ? 'Close' : 'Configure'}
                  </button>
                </div>

                {/* Configuration Dropdown Area */}
                {isExpanded && (
                  <div className="border-t border-brand-blue-lighter/40 bg-brand-blue-light/30 p-5 mt-auto">
                    <form onSubmit={(e) => handleConfigure(e, gateway.name)} className="space-y-4">
                      {/* Dynamic Fields */}
                      {(gateway.requiredFields || []).map((field) => {
                        const inputType = fieldTypeToInput(field.field_type);
                        const hasExistingValue = Boolean(existing?.credentials?.[field.field_name]);
                        const placeholder = hasExistingValue
                          ? isSecretField(field.field_type)
                            ? '•••••••• (saved — leave blank to keep)'
                            : `${existing.credentials[field.field_name]} (saved)`
                          : `Enter ${field.field_name}`;
                        return (
                          <div key={field.field_name}>
                            <label htmlFor={`field-${field.field_name}`} className="block text-sm font-medium text-gray-300 mb-1.5">
                              {field.field_name}
                            </label>
                            <input
                              id={`field-${field.field_name}`}
                              type={inputType}
                              value={credentials[field.field_name] || ''}
                              onChange={(e) => handleFieldChange(field.field_name, e.target.value)}
                              placeholder={placeholder}
                              className="w-full rounded-lg border border-brand-blue-lighter/60 bg-brand-blue/80 px-4 py-2.5 text-white placeholder-gray-500 outline-none transition focus:border-brand-gold/60 focus:ring-1 focus:ring-brand-gold/30"
                            />
                          </div>
                        );
                      })}

                      {/* Feedback Messages */}
                      {configError && (
                        <p className="rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-2.5 text-sm text-red-300">
                          {configError}
                        </p>
                      )}
                      {configSuccess && configSuccess.gatewayName === gateway.name && (
                        <p className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-4 py-2.5 text-sm text-emerald-300">
                          {configSuccess.message}
                        </p>
                      )}

                      <button
                        type="submit"
                        disabled={savingGateway}
                        className="btn-primary w-full disabled:opacity-50 mt-2"
                      >
                        {savingGateway
                          ? 'Saving…'
                          : existing
                          ? 'Update Credentials'
                          : 'Save & Activate'}
                      </button>
                    </form>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      ) : (
        /* ================= SYSTEM VIEW ================= */
        <div className="space-y-6">
          <div className="flex justify-end">
            <button
              onClick={() => openSystemModal()}
              className="btn-primary px-4 py-2"
            >
              + Create New Gateway
            </button>
          </div>

          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {availableGateways.map((gateway) => (
              <div key={gateway.id} className="glass-panel p-5 rounded-xl border border-brand-blue-lighter/40 flex flex-col items-center text-center">
                {gateway.logo ? (
                  <img
                    src={gateway.logo}
                    alt={gateway.name}
                    className="h-16 w-16 mb-4 rounded-lg object-contain bg-white/10 p-2"
                  />
                ) : (
                  <div className="h-16 w-16 mb-4 rounded-lg bg-white/10 flex items-center justify-center text-2xl font-bold text-gray-300">
                    {gateway.name.charAt(0)}
                  </div>
                )}
                <h3 className="font-bold text-white text-lg mb-1">{gateway.name}</h3>
                <p className="text-sm text-gray-400 mb-6">
                  {gateway.requiredFields?.length || 0} Required Fields
                </p>
                <div className="w-full flex gap-2 mt-auto">
                  <button 
                    onClick={() => openSystemModal(gateway)}
                    className="flex-1 btn-secondary py-1.5 text-sm"
                  >
                    Edit
                  </button>
                  <button
                    onClick={() => handleDeleteSystemGateway(gateway)}
                    className="flex-1 bg-red-500/10 text-red-400 border border-red-500/20 rounded-lg hover:bg-red-500/20 py-1.5 text-sm transition"
                  >
                    Delete
                  </button>
                </div>
              </div>
            ))}
            {availableGateways.length === 0 && (
              <div className="col-span-full text-center py-12 text-gray-400 border border-dashed border-gray-700 rounded-xl">
                No system gateways defined. Click "Create New Gateway" to add one.
              </div>
            )}
          </div>
        </div>
      )}

      {/* System Gateway Modal (Create / Edit) */}
      {systemModalOpen && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
          <div className="glass-panel w-full max-w-xl rounded-2xl p-6 shadow-2xl relative max-h-[90vh] overflow-y-auto">
            <button
              onClick={closeSystemModal}
              className="absolute top-4 right-4 text-gray-400 hover:text-white"
              aria-label="Close modal"
            >
              <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
            <h2 className="font-display text-xl font-bold text-white mb-2">
              {editingSystemId ? 'Edit Global Gateway' : 'Create Global Gateway'}
            </h2>
            <p className="text-sm text-gray-400 mb-6">
              Define the name, logo, and the exact credential fields tenants need to provide.
            </p>

            <form onSubmit={handleSaveSystemGateway} className="space-y-5">
              <div>
                <label htmlFor="systemName" className="block text-sm font-medium text-gray-300 mb-1">Gateway Name</label>
                <input
                  id="systemName"
                  type="text"
                  required
                  value={systemName}
                  onChange={(e) => setSystemName(e.target.value)}
                  placeholder="e.g. Paymob"
                  className="w-full rounded-lg border border-brand-blue-lighter/60 bg-brand-blue-light/80 px-4 py-2.5 text-white"
                />
              </div>

              <div>
                <label htmlFor="systemLogoUrl" className="block text-sm font-medium text-gray-300 mb-1">Gateway Logo</label>
                <div className="flex items-center gap-4">
                  {systemLogo && (
                    <div className="relative group">
                      <img src={systemLogo} alt="Preview" className="h-10 w-10 rounded bg-white/10 object-contain p-1" />
                      <button
                        type="button"
                        onClick={() => setSystemLogo('')}
                        aria-label="Remove logo"
                        className="absolute -top-2 -right-2 bg-red-500 text-white rounded-full p-0.5 opacity-0 group-hover:opacity-100 transition-opacity shadow-sm"
                      >
                        <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12" /></svg>
                      </button>
                    </div>
                  )}
                  <div className="flex-1 flex flex-col gap-2">
                    <input
                      id="systemLogoUrl"
                      type="url"
                      value={systemLogo.startsWith('data:') ? '' : systemLogo}
                      onChange={(e) => setSystemLogo(e.target.value)}
                      placeholder="Paste Image URL..."
                      className="w-full rounded-lg border border-brand-blue-lighter/60 bg-brand-blue-light/80 px-3 py-2 text-sm text-white"
                    />
                    <div className="flex items-center gap-3">
                      <span className="text-xs text-gray-500">OR</span>
                      <input 
                        type="file" 
                        accept="image/*"
                        onChange={handleImageUpload}
                        className="text-sm text-gray-400 file:mr-3 file:py-1 file:px-3 file:rounded-full file:border-0 file:text-xs file:bg-brand-blue-lighter file:text-white hover:file:bg-brand-blue-light"
                      />
                    </div>
                  </div>
                </div>
              </div>

              <div className="pt-2">
                <div className="flex items-center justify-between mb-2">
                  <label className="block text-sm font-medium text-gray-300">Required Credentials Fields</label>
                  <button
                    type="button"
                    onClick={addFieldRow}
                    className="text-brand-gold text-sm hover:underline flex items-center gap-1"
                  >
                    <span>+</span> Add Field
                  </button>
                </div>
                
                <div className="space-y-2">
                  {systemFields.map((field, idx) => (
                    <div key={idx} className="flex gap-2 items-start bg-brand-blue/30 p-2 rounded-lg border border-brand-blue-lighter/20">
                      <input
                        type="text"
                        placeholder="Field Name (e.g. secret_key)"
                        required
                        aria-label={`Field name ${idx + 1}`}
                        value={field.field_name}
                        onChange={(e) => updateFieldRow(idx, 'field_name', e.target.value)}
                        className="flex-1 rounded border border-brand-blue-lighter/60 bg-brand-blue-light/80 px-3 py-1.5 text-sm text-white"
                      />
                      <select
                        value={field.field_type}
                        aria-label={`Field type ${idx + 1}`}
                        onChange={(e) => updateFieldRow(idx, 'field_type', e.target.value)}
                        className="w-28 rounded border border-brand-blue-lighter/60 bg-brand-blue-light/80 px-2 py-1.5 text-sm text-white"
                      >
                        <option value="text">Text</option>
                        <option value="secret">Secret</option>
                        <option value="number">Number</option>
                      </select>
                      <button
                        type="button"
                        onClick={() => removeFieldRow(idx)}
                        aria-label="Remove field"
                        className="p-1.5 text-red-400 hover:text-red-300 hover:bg-red-500/10 rounded"
                      >
                        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                        </svg>
                      </button>
                    </div>
                  ))}
                </div>
                {systemFields.length === 0 && (
                  <p className="text-xs text-gray-500 italic text-center py-4 bg-brand-blue/20 rounded-lg border border-dashed border-gray-700 mt-2">
                    No fields added. Tenants won't need to enter anything.
                  </p>
                )}
              </div>

              {systemError && (
                <p className="rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-2.5 text-sm text-red-300 mt-4">
                  {systemError}
                </p>
              )}

              <button
                type="submit"
                disabled={savingSystem}
                className="btn-primary w-full mt-6"
              >
                {savingSystem ? 'Saving...' : editingSystemId ? 'Save Changes' : 'Create Global Gateway'}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Confirm dialog (replaces window.confirm / window.alert) */}
      {confirmDialog && (
        <div className="fixed inset-0 z-[110] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
          <div className="glass-panel w-full max-w-md rounded-2xl p-6 shadow-2xl">
            <h3 className="font-display text-lg font-bold text-white mb-2">
              {confirmDialog.title}
            </h3>
            <p className="text-sm text-gray-300 mb-6">{confirmDialog.message}</p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmDialog(null)}
                className="btn-secondary px-4 py-2 text-sm"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => confirmDialog.onConfirm()}
                className={
                  confirmDialog.confirmTone === 'danger'
                    ? 'px-4 py-2 text-sm rounded-lg bg-red-500/15 text-red-300 border border-red-500/30 hover:bg-red-500/25'
                    : 'btn-primary px-4 py-2 text-sm'
                }
              >
                {confirmDialog.confirmLabel || 'Confirm'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}