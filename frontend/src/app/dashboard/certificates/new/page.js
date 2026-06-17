'use client';

import { useRouter } from 'next/navigation';
import { useDashboard } from '../../DashboardContext';
import CertificateTemplateForm from '@/components/dashboard/CertificateTemplateForm';
import { canManagePermission } from '@/components/dashboard/formStyles';
import { createCertificateTemplate } from '@/lib/api';

export default function NewCertificatePage() {
  const router = useRouter();
  const { currentLms } = useDashboard();
  const lmsId = currentLms ? currentLms.id : null;
  const canManage = canManagePermission(currentLms, 'manage_certificates');

  const handleCreate = async (payload) => {
    await createCertificateTemplate(payload);
    router.push('/dashboard/certificates');
  };

  if (!currentLms) {
    return <p className="text-gray-400">Select an LMS to create a certificate template.</p>;
  }

  if (!canManage) {
    return (
      <div className="glass-panel rounded-2xl p-8 text-center">
        <h2 className="font-display text-2xl font-bold text-white">New certificate template</h2>
        <p className="mt-2 text-gray-400">
          You need the <span className="text-brand-gold">Manage certificates</span> permission.
        </p>
      </div>
    );
  }

  return (
    <>
      <header className="border-b border-brand-blue-lighter/60 pb-6">
        <h1 className="font-display text-3xl font-extrabold text-white md:text-4xl">New certificate template</h1>
        <p className="mt-2 text-gray-400">Design a certificate for {currentLms.name}.</p>
      </header>

      <div className="mt-8">
        <CertificateTemplateForm
          lmsId={lmsId}
          onSubmit={handleCreate}
          submitLabel="Create template"
          cancelHref="/dashboard/certificates"
        />
      </div>
    </>
  );
}
