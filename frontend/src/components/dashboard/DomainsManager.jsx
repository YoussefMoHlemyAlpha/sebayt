'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  getDomains,
  changeSubdomain,
  checkSubdomainAvailable,
  addCustomDomain,
  verifyCustomDomain,
  removeCustomDomain
} from '@/lib/api';

const STATUS_BADGE = {
  verified: 'border-green-500/30 bg-green-500/10 text-green-300',
  pending: 'border-amber-500/30 bg-amber-500/10 text-amber-300',
  failed: 'border-red-500/30 bg-red-500/10 text-red-300'
};

// DNS records the tenant must publish to prove ownership of a custom domain.
function DnsRecords({ records }) {
  if (!records || records.length === 0) {
    return null;
  }
  return (
    <div className="mt-3 space-y-2">
      <p className="text-xs text-gray-400">Add these DNS records, then verify:</p>
      {records.map((r) => (
        <div key={`${r.type}-${r.name}`} className="rounded-lg border border-brand-blue-lighter/60 bg-brand-blue/40 p-2.5 text-xs">
          <div className="flex gap-2">
            <span className="w-14 shrink-0 font-semibold text-brand-gold">{r.type}</span>
            <span className="break-all font-mono text-gray-300">{r.name}</span>
          </div>
          <div className="mt-1 flex gap-2">
            <span className="w-14 shrink-0 text-gray-500">value</span>
            <span className="break-all font-mono text-gray-400">{r.value}</span>
          </div>
        </div>
      ))}
    </div>
  );
}

export default function DomainsManager({ lmsId, canManage }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  // Change-subdomain state
  const [editingSub, setEditingSub] = useState(false);
  const [newSub, setNewSub] = useState('');
  const [subAvail, setSubAvail] = useState({ status: 'idle' });
  const [busy, setBusy] = useState(false);

  // Add-custom-domain state
  const [newDomain, setNewDomain] = useState('');

  const load = useCallback(async () => {
    if (!lmsId) return;
    try {
      setData(await getDomains(lmsId));
      setError('');
    } catch (e) {
      setError(e.message || 'Failed to load domains');
    }
  }, [lmsId]);

  useEffect(() => {
    load();
  }, [load]);

  // Debounced availability check for the new subdomain.
  useEffect(() => {
    if (!editingSub) return undefined;
    const label = newSub.trim();
    if (label.length < 3) {
      setSubAvail({ status: label.length === 0 ? 'idle' : 'invalid' });
      return undefined;
    }
    setSubAvail({ status: 'checking' });
    const handle = setTimeout(async () => {
      try {
        const res = await checkSubdomainAvailable(label);
        setSubAvail({ status: res.available ? 'available' : res.reason || 'taken' });
      } catch {
        setSubAvail({ status: 'idle' });
      }
    }, 400);
    return () => clearTimeout(handle);
  }, [newSub, editingSub]);

  const run = async (fn, okMsg) => {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await fn();
      await load();
      if (okMsg) setNotice(okMsg);
    } catch (e) {
      setError(e.message || 'Something went wrong');
    } finally {
      setBusy(false);
    }
  };

  const saveSubdomain = () =>
    run(async () => {
      await changeSubdomain(lmsId, newSub.trim());
      setEditingSub(false);
      setNewSub('');
    }, 'Subdomain updated. The old address redirects here for 30 days.');

  if (!data) {
    return (
      <section className="glass-panel rounded-2xl p-6">
        <h2 className="font-display text-xl font-bold text-white">Domains</h2>
        <p className="mt-3 text-sm text-gray-400">{error || 'Loading domains…'}</p>
      </section>
    );
  }

  const availMsg = {
    checking: ['Checking…', 'text-gray-400'],
    available: ['✓ Available', 'text-green-400'],
    taken: ['Already taken', 'text-red-300'],
    reserved: ['Reserved', 'text-red-300'],
    invalid: ['3–63 letters, numbers, hyphens', 'text-red-300']
  }[subAvail.status];

  return (
    <section className="glass-panel rounded-2xl p-6">
      <h2 className="font-display text-xl font-bold text-white">Domains</h2>
      <p className="mt-1 text-sm text-gray-400">Your canonical subdomain plus any verified custom domains.</p>

      {error ? <p className="mt-4 rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-red-300">{error}</p> : null}
      {notice ? <p className="mt-4 rounded-lg border border-green-500/30 bg-green-500/10 px-3 py-2 text-sm text-green-300">{notice}</p> : null}

      {/* Subdomain */}
      <div className="mt-5 rounded-xl border border-brand-blue-lighter/70 bg-brand-blue/40 p-4">
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs uppercase tracking-wide text-gray-500">Platform subdomain</p>
            <p className="truncate font-mono text-white">{data.canonicalHost}</p>
          </div>
          {canManage && !editingSub ? (
            <button onClick={() => { setEditingSub(true); setNewSub(''); setSubAvail({ status: 'idle' }); }} className="btn-secondary shrink-0 px-4 py-2 text-xs">
              Change
            </button>
          ) : null}
        </div>

        {editingSub ? (
          <div className="mt-4 space-y-2">
            <div className="flex items-stretch overflow-hidden rounded-lg border border-brand-blue-lighter bg-brand-blue/60 focus-within:border-brand-gold/60">
              <input
                autoFocus
                value={newSub}
                onChange={(e) => setNewSub(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ''))}
                placeholder="new-subdomain"
                className="min-w-0 flex-1 bg-transparent px-3 py-2 text-white placeholder-gray-500 outline-none"
              />
              <span className="flex shrink-0 items-center border-l border-brand-blue-lighter bg-brand-blue-light/60 px-3 font-mono text-sm text-brand-gold">.{data.base}</span>
            </div>
            {availMsg ? <p className={`text-xs ${availMsg[1]}`}>{availMsg[0]}</p> : null}
            <p className="text-xs text-amber-300/80">Changing this changes your URL; the old one redirects here for 30 days.</p>
            <div className="flex gap-2">
              <button onClick={saveSubdomain} disabled={busy || subAvail.status !== 'available'} className="btn-primary px-4 py-2 text-xs disabled:opacity-50">
                {busy ? 'Saving…' : 'Save subdomain'}
              </button>
              <button onClick={() => setEditingSub(false)} className="btn-secondary px-4 py-2 text-xs">Cancel</button>
            </div>
          </div>
        ) : null}

        {data.previousSubdomains?.length ? (
          <p className="mt-3 text-xs text-gray-500">
            Redirecting (grace): {data.previousSubdomains.map((p) => `${p.subdomain}.${data.base}`).join(', ')}
          </p>
        ) : null}
      </div>

      {/* Custom domains */}
      <div className="mt-6">
        <p className="text-sm font-semibold text-white">Custom domains</p>
        <div className="mt-3 space-y-3">
          {data.customDomains.length === 0 ? (
            <p className="text-sm text-gray-500">No custom domains yet.</p>
          ) : (
            data.customDomains.map((d) => (
              <div key={d.domain} className="rounded-xl border border-brand-blue-lighter/70 bg-brand-blue/40 p-4">
                <div className="flex items-center justify-between gap-3">
                  <span className="min-w-0 truncate font-mono text-white">{d.domain}</span>
                  <div className="flex shrink-0 items-center gap-2">
                    <span className={`rounded-full border px-2 py-0.5 text-xs ${STATUS_BADGE[d.status] || ''}`}>{d.status}</span>
                    {canManage ? (
                      <>
                        {d.status !== 'verified' ? (
                          <button disabled={busy} onClick={() => run(() => verifyCustomDomain(lmsId, d.domain))} className="btn-secondary px-3 py-1.5 text-xs disabled:opacity-50">Verify</button>
                        ) : null}
                        <button disabled={busy} onClick={() => run(() => removeCustomDomain(lmsId, d.domain), 'Custom domain removed')} className="rounded-lg border border-red-500/30 px-3 py-1.5 text-xs text-red-300 transition hover:bg-red-500/10 disabled:opacity-50">Remove</button>
                      </>
                    ) : null}
                  </div>
                </div>
                {d.status !== 'verified' ? <DnsRecords records={d.dnsRecords} /> : null}
              </div>
            ))
          )}
        </div>

        {canManage ? (
          <div className="mt-4 flex gap-2">
            <input
              value={newDomain}
              onChange={(e) => setNewDomain(e.target.value)}
              placeholder="learn.yourbrand.com"
              className="min-w-0 flex-1 rounded-lg border border-brand-blue-lighter bg-brand-blue/60 px-3 py-2 text-sm text-white placeholder-gray-500 outline-none focus:border-brand-gold/60"
            />
            <button
              disabled={busy || newDomain.trim().length < 3}
              onClick={() => run(async () => { await addCustomDomain(lmsId, newDomain.trim()); setNewDomain(''); }, 'Domain added — set the DNS records, then verify.')}
              className="btn-primary px-4 py-2 text-sm disabled:opacity-50"
            >
              Add domain
            </button>
          </div>
        ) : null}
      </div>
    </section>
  );
}
