'use client';

/**
 * Student "Request extension" affordance (Feature 2, Decision 14).
 *
 * Shows the current request status when one exists (pending/approved/
 * disapproved); otherwise a button that opens an inline reason form and submits
 * to POST /enrollments/:id/request-extension. Eligibility-window enforcement and
 * plan-disallow live on the backend — a rejection surfaces here as an error.
 */

import { useState } from 'react';
import { requestExtension } from '@/lib/api';

const STATUS_LABEL = {
  PENDING: 'Extension requested — pending review',
  APPROVED: 'Extension approved',
  DISAPPROVED: 'Extension request declined'
};

export default function ExtensionRequest({ tenant, token, enrollmentId, status }) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [submitted, setSubmitted] = useState(false);

  if (!enrollmentId) return null;

  if (submitted || status) {
    const label = submitted ? STATUS_LABEL.PENDING : STATUS_LABEL[status] || null;
    return label ? <p className="site-ext-status" data-status={submitted ? 'PENDING' : status}>{label}</p> : null;
  }

  const submit = async (e) => {
    e.preventDefault();
    if (!reason.trim()) {
      setError('Please give a brief reason.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      await requestExtension(tenant, token, enrollmentId, reason.trim());
      setSubmitted(true);
    } catch (err) {
      setError(err.message || 'Could not submit request');
      setBusy(false);
    }
  };

  if (!open) {
    return (
      <button type="button" className="site-link-button" onClick={() => setOpen(true)}>
        Request extension
      </button>
    );
  }

  return (
    <form className="site-ext-form" onSubmit={submit}>
      <textarea
        className="site-input"
        rows={2}
        placeholder="Why do you need more time?"
        value={reason}
        onChange={(ev) => setReason(ev.target.value)}
      />
      {error ? <p className="site-buybox-error">{error}</p> : null}
      <div className="site-buybox-actions">
        <button type="submit" className="site-button site-button-secondary" disabled={busy}>
          {busy ? 'Sending…' : 'Send request'}
        </button>
        <button type="button" className="site-link-button" onClick={() => setOpen(false)}>Cancel</button>
      </div>
    </form>
  );
}
