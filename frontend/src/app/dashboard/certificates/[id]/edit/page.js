'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { useDashboard } from '../../../DashboardContext';
import CertificateTemplateForm from '@/components/dashboard/CertificateTemplateForm';
import { canManagePermission } from '@/components/dashboard/formStyles';
import { getCertificateTemplate, updateCertificateTemplate } from '@/lib/api';

export default function EditCertificatePage() {
  const router = useRouter();
  const params = useParams();
  const templateId = params.id;
  const { currentLms } = useDashboard();
  const lmsId = currentLms ? currentLms.id : null;
  const canManage = canManagePermission(currentLms, 'manage_certificates');

  const [template, setTemplate] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadTemplate = useCallback(async () => {
    if (!lmsId || !templateId) {
      return;
    }

    setLoading(true);
    setError('');

    try {
      const data = await getCertificateTemplate(lmsId, templateId);
      setTemplate(data);
    } catch (loadError) {
      setError(loadError.message || 'Failed to load certificate template');
    } finally {
      setLoading(false);
    }
  }, [lmsId, templateId]);

  useEffect(() => {
    loadTemplate();
  }, [loadTemplate]);

  const initialValues = useMemo(() => {
    if (!template) {
      return null;
    }

    return {
      name: template.name,
      backgroundUrl: template.backgroundUrl,
      dimensions: template.dimensions,
      certificateFields: template.certificateFields
    };
  }, [template]);

  const handleUpdate = async (payload) => {
    await updateCertificateTemplate(templateId, payload);
    router.push('/dashboard/certificates');
  };

  if (!currentLms) {
    return <p className="text-gray-400">Select an LMS to edit a certificate template.</p>;
  }

  if (!canManage) {
    return (
      <div className="glass-panel rounded-2xl p-8 text-center">
        <h2 className="font-display text-2xl font-bold text-white">Edit certificate template</h2>
        <p className="mt-2 text-gray-400">
          You need the <span className="text-brand-gold">Manage certificates</span> permission.
        </p>
      </div>
    );
  }

  return (
    <div className="min-w-0">
      <header className="border-b border-brand-blue-lighter/60 pb-6">
        <h1 className="font-display text-3xl font-extrabold text-white md:text-4xl">Edit certificate template</h1>
        <p className="mt-2 text-gray-400">Update the design for {currentLms.name}.</p>
      </header>

      {error ? (
        <p className="mt-6 rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-300">
          {error}
        </p>
      ) : null}

      <div className="mt-8 min-w-0">
        {loading ? (
          <p className="text-sm text-gray-400">Loading template…</p>
        ) : template ? (
          <CertificateTemplateForm
            lmsId={lmsId}
            initialValues={initialValues}
            onSubmit={handleUpdate}
            submitLabel="Save changes"
            cancelHref="/dashboard/certificates"
          />
        ) : (
          <p className="text-sm text-gray-400">Template not found.</p>
        )}
      </div>
    </div>
  );
}
