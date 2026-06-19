'use client';

import { useCallback, useEffect, useState } from 'react';
import { useDashboard } from '../DashboardContext';
import { canManagePermission } from '@/components/dashboard/formStyles';
import {
  getPaymentGateways,
  getConfiguredGateways,
  configureGateway,
  toggleGateway,
  getCommerceSettings,
  updateCommerceSettings,
  getCurrencySettings,
  updateCurrencySettings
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

  const [availableGateways, setAvailableGateways] = useState([]);
  const [configuredGateways, setConfiguredGateways] = useState([]);
  const [loading, setLoading] = useState(true);

  // Commerce capability toggle (Decision 1)
  const canManageSettings = canManagePermission(currentLms, 'manage_settings');
  const canManagePayments = canManagePermission(currentLms, 'manage_payments');
  const [commerceEnabled, setCommerceEnabled] = useState(true);
  const [commerceBusy, setCommerceBusy] = useState(false);

  // Base currency (Decision 39)
  const [currency, setCurrency] = useState('USD');
  const [supportedCurrencies, setSupportedCurrencies] = useState([]);
  const [currencyBusy, setCurrencyBusy] = useState(false);
  const [currencyNotice, setCurrencyNotice] = useState('');

  // Gateway activation error (Decision 38 — validate-before-activate)
  const [gatewayError, setGatewayError] = useState('');

  // --- Tenant View State ---
  const [expandedGateway, setExpandedGateway] = useState(null);
  const [credentials, setCredentials] = useState({});
  const [savingGateway, setSavingGateway] = useState(false);
  const [configError, setConfigError] = useState('');
  const [configSuccess, setConfigSuccess] = useState('');

  const loadData = useCallback(async () => {
    if (!lmsId) return;
    try {
      setLoading(true);
      const [gateways, configured, commerce, currencyData] = await Promise.all([
        getPaymentGateways(),
        getConfiguredGateways(lmsId),
        getCommerceSettings(lmsId).catch(() => ({ enabled: true })),
        getCurrencySettings(lmsId).catch(() => ({ currency: 'USD', supported: [] }))
      ]);
      setAvailableGateways(gateways);
      setConfiguredGateways(configured);
      setCommerceEnabled(commerce.enabled !== false);
      setCurrency(currencyData.currency || 'USD');
      setSupportedCurrencies(currencyData.supported || []);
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

  const handleToggleCommerce = async () => {
    const next = !commerceEnabled;
    setCommerceBusy(true);
    try {
      const result = await updateCommerceSettings(lmsId, next);
      setCommerceEnabled(result.enabled !== false);
    } catch (err) {
      alert(err.message || 'Failed to update commerce setting');
    } finally {
      setCommerceBusy(false);
    }
  };

  const handleSaveCurrency = async (nextCurrency) => {
    setCurrency(nextCurrency);
    setCurrencyBusy(true);
    setCurrencyNotice('');
    try {
      const result = await updateCurrencySettings(lmsId, nextCurrency);
      setCurrency(result.currency);
      setCurrencyNotice('Base currency saved.');
    } catch (err) {
      setCurrencyNotice(err.message || 'Failed to update currency');
      await loadData();
    } finally {
      setCurrencyBusy(false);
    }
  };

  const handleToggleActive = async (existingId, isActive) => {
    setGatewayError('');
    try {
      await toggleGateway(existingId, lmsId, isActive);
      await loadData();
    } catch (err) {
      // Decision 38: activation re-validates credentials — surface the reason.
      setGatewayError(err.message || 'Failed to update gateway status.');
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
            Payment Gateways
          </h1>
          <p className="text-gray-400 text-sm">
            Configure payment gateways for{' '}
            <span className="text-brand-gold font-medium">{currentLms.name}</span>
          </p>
        </div>
      </div>

      {/* Commerce capability (Decision 1) */}
      <div className="glass-panel rounded-xl p-5 flex items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-lg font-bold text-white">Storefront commerce</h2>
          <p className="text-sm text-gray-400">
            {commerceEnabled
              ? 'Your storefront shows prices, cart, and buy buttons.'
              : 'Private mode — no prices, cart, or buy buttons. Students arrive via manual enrollment.'}
          </p>
        </div>
        <button
          type="button"
          disabled={!canManageSettings || commerceBusy}
          onClick={handleToggleCommerce}
          className={`px-4 py-2 text-sm rounded-lg font-medium transition disabled:opacity-50 ${
            commerceEnabled ? 'bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-500/30' : 'btn-secondary'
          }`}
        >
          {commerceBusy ? 'Saving…' : commerceEnabled ? 'Enabled — disable' : 'Disabled — enable'}
        </button>
      </div>

      {/* Base currency (Decision 39) */}
      <div className="glass-panel rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-lg font-bold text-white">Base currency</h2>
          <p className="text-sm text-gray-400">
            All prices are charged in this currency. Changing it relabels prices — amounts aren&apos;t converted.
          </p>
          {currencyNotice ? <p className="mt-1 text-xs text-brand-gold">{currencyNotice}</p> : null}
        </div>
        <select
          value={currency}
          disabled={!canManagePayments || currencyBusy}
          onChange={(e) => handleSaveCurrency(e.target.value)}
          className="rounded-lg border border-brand-blue-lighter/60 bg-brand-blue/80 px-4 py-2.5 text-white outline-none focus:border-brand-gold/60 disabled:opacity-50"
        >
          {(supportedCurrencies.length
            ? supportedCurrencies
            : [{ code: currency, label: currency }]
          ).map((c) => (
            <option key={c.code} value={c.code} className="bg-brand-blue">
              {c.code} — {c.label}
            </option>
          ))}
        </select>
      </div>

      {gatewayError ? (
        <p className="rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-300">
          {gatewayError}
        </p>
      ) : null}

      {loading ? (
        <div className="glass-panel rounded-xl p-8 text-center text-brand-gold animate-pulse">
          Loading gateways…
        </div>
      ) : (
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
      )}
    </div>
  );
}