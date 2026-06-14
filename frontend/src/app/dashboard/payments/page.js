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

const fieldTypeToInput = (fieldType) => {
  switch ((fieldType || '').toLowerCase()) {
    case 'password':
    case 'secret':
      return 'password';
    case 'number':
      return 'number';
    case 'select':
      return 'select';
    default:
      return 'text';
  }
};

export default function PaymentsPage() {
  const { currentLms } = useDashboard();
  const lmsId = currentLms?.id;

  const [view, setView] = useState('tenant'); // 'tenant' or 'system'

  const [availableGateways, setAvailableGateways] = useState([]);
  const [configuredGateways, setConfiguredGateways] = useState([]);
  const [loading, setLoading] = useState(true);

  // --- Tenant View State ---
  const [expandedGateway, setExpandedGateway] = useState(null);
  const [credentials, setCredentials] = useState({});
  const [savingGateway, setSavingGateway] = useState(false);
  const [configError, setConfigError] = useState('');
  const [configSuccess, setConfigSuccess] = useState('');

  // --- System View State ---
  const [systemModalOpen, setSystemModalOpen] = useState(false);
  const [editingSystemId, setEditingSystemId] = useState(null);
  const [systemName, setSystemName] = useState('');
  const [systemLogo, setSystemLogo] = useState('');
  const [systemFields, setSystemFields] = useState([]);
  const [savingSystem, setSavingSystem] = useState(false);
  const [systemError, setSystemError] = useState('');
  
  const fileInputRef = useRef(null);

  const loadData = useCallback(async () => {
    if (!lmsId) return;
    try {
      setLoading(true);
      const [gateways, configured] = await Promise.all([
        getPaymentGateways(),
        getConfiguredGateways(lmsId)
      ]);
      setAvailableGateways(gateways);
      setConfiguredGateways(configured);
    } catch (err) {
      console.error('Failed to load gateways', err);
    } finally {
      setLoading(false);
    }
  }, [lmsId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // --- Tenant Gateway Functions ---
  const handleExpand = (gateway) => {
    if (expandedGateway === gateway.name) {
      setExpandedGateway(null);
      return;
    }
    setExpandedGateway(gateway.name);
    setCredentials({});
    setConfigError('');
    setConfigSuccess('');
  };

  const handleFieldChange = (fieldName, value) => {
    setCredentials((prev) => ({ ...prev, [fieldName]: value }));
  };

  const handleConfigure = async (e, gatewayName) => {
    e.preventDefault();
    if (!lmsId || !gatewayName) return;

    setSavingGateway(true);
    setConfigError('');
    setConfigSuccess('');

    try {
      await configureGateway({
        lmsId,
        gatewayType: gatewayName,
        credentials
      });
      setConfigSuccess(`${gatewayName} configured successfully!`);
      setCredentials({});
      await loadData();
      
      // Close the configuration panel so it doesn't "stick" open
      setExpandedGateway(null);
    } catch (err) {
      setConfigError(err.message || 'Failed to configure gateway');
    } finally {
      setSavingGateway(false);
    }
  };

  const handleToggleActive = async (existingId, isActive) => {
    try {
      await toggleGateway(existingId, lmsId, isActive);
      await loadData();
    } catch (err) {
      console.error('Failed to toggle gateway status', err);
      alert('Failed to update gateway status.');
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
      setSystemFields(JSON.parse(JSON.stringify(gateway.requiredFields || [])));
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
    if (file) {
      const reader = new FileReader();
      reader.onloadend = () => {
        setSystemLogo(reader.result); // Base64 string
      };
      reader.readAsDataURL(file);
    }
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

  const handleDeleteSystemGateway = async (gatewayId) => {
    if (!window.confirm('Are you sure you want to completely delete this global gateway? This may break existing tenant configurations.')) {
      return;
    }
    try {
      await deleteSystemGateway(gatewayId);
      await loadData();
    } catch (err) {
      console.error(err);
      alert('Failed to delete gateway');
    }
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
            {view === 'tenant' ? 'Payment Gateways' : 'Manage System Gateways'}
          </h1>
          <p className="text-gray-400 text-sm">
            {view === 'tenant' 
              ? `Configure payment gateways for ` 
              : 'Add or modify the available payment gateways for all tenants.'}
            {view === 'tenant' && <span className="text-brand-gold font-medium">{currentLms.name}</span>}
          </p>
        </div>
        <div>
          <button
            onClick={() => setView(view === 'tenant' ? 'system' : 'tenant')}
            className="btn-secondary whitespace-nowrap px-4 py-2 text-sm text-brand-gold border border-brand-gold/50 hover:bg-brand-gold/10"
          >
            {view === 'tenant' ? 'Manage System Gateways' : 'Back to Workspace Gateways'}
          </button>
        </div>
      </div>

      {loading ? (
        <div className="glass-panel rounded-xl p-8 text-center text-brand-gold animate-pulse">
          Loading gateways…
        </div>
      ) : view === 'tenant' ? (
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
                            onClick={() => handleToggleActive(existing.id, !existing.isActive)}
                            className="text-xs text-brand-gold hover:underline"
                          >
                            {existing.isActive ? 'Disable' : 'Enable'}
                          </button>
                        )}
                      </div>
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
                        return (
                          <div key={field.field_name}>
                            <label className="block text-sm font-medium text-gray-300 mb-1.5">
                              {field.field_name}
                            </label>
                            <input
                              type={inputType}
                              value={credentials[field.field_name] || ''}
                              onChange={(e) => handleFieldChange(field.field_name, e.target.value)}
                              placeholder={
                                existing?.credentials?.[field.field_name]
                                  ? existing.credentials[field.field_name]
                                  : `Enter ${field.field_name}`
                              }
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
                      {configSuccess && (
                        <p className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-4 py-2.5 text-sm text-emerald-300">
                          {configSuccess}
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
                    onClick={() => handleDeleteSystemGateway(gateway.id)}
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
                <label className="block text-sm font-medium text-gray-300 mb-1">Gateway Name</label>
                <input
                  type="text"
                  required
                  value={systemName}
                  onChange={(e) => setSystemName(e.target.value)}
                  placeholder="e.g. Paymob"
                  className="w-full rounded-lg border border-brand-blue-lighter/60 bg-brand-blue-light/80 px-4 py-2.5 text-white"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-300 mb-1">Gateway Logo</label>
                <div className="flex items-center gap-4">
                  {systemLogo && (
                    <img src={systemLogo} alt="Preview" className="h-10 w-10 rounded bg-white/10 object-contain p-1" />
                  )}
                  <div className="flex-1 flex flex-col gap-2">
                    <input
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
                        ref={fileInputRef}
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
                        value={field.field_name}
                        onChange={(e) => updateFieldRow(idx, 'field_name', e.target.value)}
                        className="flex-1 rounded border border-brand-blue-lighter/60 bg-brand-blue-light/80 px-3 py-1.5 text-sm text-white"
                      />
                      <select
                        value={field.field_type}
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
    </div>
  );
}
