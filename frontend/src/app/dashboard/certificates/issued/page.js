'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useDashboard } from '../../DashboardContext';
import { canManagePermission } from '@/components/dashboard/formStyles';
import {
  getIssuedCertificates,
  issueCertificate,
  reissueCertificate,
  revokeCertificate,
  retryCertificate,
  getStudents,
  getCourses,
  getUploadUrl
} from '@/lib/api';

const formatDate = (value) => {
  if (!value) return '—';
  return new Date(value).toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric'
  });
};

const STATUS_BADGE = {
  issued: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300',
  pending: 'border-amber-500/30 bg-amber-500/10 text-amber-300',
  failed: 'border-red-500/30 bg-red-500/10 text-red-300',
  revoked: 'border-gray-500/30 bg-gray-500/10 text-gray-300',
  superseded: 'border-gray-500/30 bg-gray-500/10 text-gray-400'
};

const STATUS_LABEL = {
  issued: 'Issued',
  pending: 'Generating',
  failed: 'Failed',
  revoked: 'Revoked',
  superseded: 'Superseded'
};

export default function IssuedCertificatesPage() {
  const { currentLms } = useDashboard();
  const lmsId = currentLms ? currentLms.id : null;
  const canManage = canManagePermission(currentLms, 'manage_certificates');

  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState(null);

  const [issueOpen, setIssueOpen] = useState(false);
  const [students, setStudents] = useState([]);
  const [courses, setCourses] = useState([]);
  const [issueStudent, setIssueStudent] = useState('');
  const [issueCourse, setIssueCourse] = useState('');
  const [issuing, setIssuing] = useState(false);

  const loadItems = useCallback(async () => {
    if (!lmsId) return;
    setLoading(true);
    setError('');
    try {
      const data = await getIssuedCertificates(lmsId);
      setItems(data);
    } catch (loadError) {
      setError(loadError.message || 'Failed to load issued certificates');
    } finally {
      setLoading(false);
    }
  }, [lmsId]);

  useEffect(() => {
    loadItems();
  }, [loadItems]);

  const openIssue = async () => {
    setIssueOpen(true);
    setIssueStudent('');
    setIssueCourse('');
    setError('');
    try {
      const [studentList, courseList] = await Promise.all([
        getStudents(lmsId),
        getCourses(lmsId)
      ]);
      setStudents(studentList || []);
      setCourses(courseList || []);
    } catch (loadError) {
      setError(loadError.message || 'Failed to load students/courses');
    }
  };

  const submitIssue = async () => {
    if (!issueStudent || !issueCourse) return;
    setIssuing(true);
    setError('');
    try {
      await issueCertificate({ lmsId, studentId: issueStudent, courseId: issueCourse });
      setIssueOpen(false);
      await loadItems();
    } catch (issueError) {
      setError(issueError.message || 'Failed to issue certificate');
    } finally {
      setIssuing(false);
    }
  };

  const runAction = async (id, fn) => {
    setBusyId(id);
    setError('');
    try {
      await fn();
      await loadItems();
    } catch (actionError) {
      setError(actionError.message || 'Action failed');
    } finally {
      setBusyId(null);
    }
  };

  const handleRevoke = (item) => {
    const reason = window.prompt('Reason for revoking this certificate (optional):', '');
    if (reason === null) return;
    runAction(item.id, () => revokeCertificate(lmsId, item.id, reason));
  };

  const handleReissue = (item) => {
    if (!window.confirm('Re-issue this certificate? The current one will be superseded.')) return;
    runAction(item.id, () => reissueCertificate(lmsId, item.id));
  };

  const handleRetry = (item) => runAction(item.id, () => retryCertificate(lmsId, item.id));

  const studentLabel = (s) => s.name || s.email || s.phone_number || s.id;
  const courseLabel = (c) => c.title || c.Title || c.name || c.id;

  const sortedCourses = useMemo(
    () => [...courses].sort((a, b) => courseLabel(a).localeCompare(courseLabel(b))),
    [courses]
  );

  if (!currentLms) {
    return <p className="text-gray-400">Select an LMS to manage issued certificates.</p>;
  }

  if (!canManage) {
    return (
      <div className="glass-panel rounded-2xl p-8 text-center">
        <h2 className="font-display text-2xl font-bold text-white">Issued certificates</h2>
        <p className="mt-2 text-gray-400">
          You need the <span className="text-brand-gold">Manage certificates</span> permission.
        </p>
      </div>
    );
  }

  return (
    <>
      <header className="flex flex-wrap items-end justify-between gap-4 border-b border-brand-blue-lighter/60 pb-6">
        <div>
          <h1 className="font-display text-3xl font-extrabold text-white md:text-4xl">Issued certificates</h1>
          <p className="mt-2 text-gray-400">
            Manage certificates earned by students of {currentLms.name}.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Link
            href="/dashboard/certificates"
            className="rounded-lg border border-brand-blue-lighter px-4 py-2.5 text-sm font-medium text-gray-200 transition hover:border-brand-gold/50 hover:text-white"
          >
            Templates
          </Link>
          <button type="button" onClick={openIssue} className="btn-primary px-5 py-2.5 text-sm">
            Issue certificate
          </button>
        </div>
      </header>

      {error ? (
        <p className="mt-6 rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-300">
          {error}
        </p>
      ) : null}

      <div className="mt-8 glass-panel overflow-hidden rounded-2xl">
        {loading ? (
          <p className="p-8 text-sm text-gray-400">Loading…</p>
        ) : items.length === 0 ? (
          <p className="p-8 text-sm text-gray-400">No certificates issued yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full text-left text-sm">
              <thead className="border-b border-brand-blue-lighter/60 bg-brand-blue/40 text-gray-400">
                <tr>
                  <th className="px-5 py-3 font-medium">Holder</th>
                  <th className="px-5 py-3 font-medium">Course</th>
                  <th className="px-5 py-3 font-medium">Serial</th>
                  <th className="px-5 py-3 font-medium">Issued</th>
                  <th className="px-5 py-3 font-medium">Status</th>
                  <th className="px-5 py-3 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {items.map((item) => (
                  <tr
                    key={item.id}
                    className="border-b border-brand-blue-lighter/40 last:border-b-0 hover:bg-brand-blue/30"
                  >
                    <td className="px-5 py-4 text-gray-200">{item.holderName || '—'}</td>
                    <td className="px-5 py-4 text-gray-300">{item.courseTitle || '—'}</td>
                    <td className="px-5 py-4 font-mono text-xs text-gray-400">{item.serial || '—'}</td>
                    <td className="px-5 py-4 text-gray-300">{formatDate(item.issuedAt)}</td>
                    <td className="px-5 py-4">
                      <span
                        className={`rounded-full border px-2.5 py-1 text-xs font-medium ${
                          STATUS_BADGE[item.status] || STATUS_BADGE.issued
                        }`}
                        title={item.status === 'failed' ? item.errorMessage : item.revokeReason || ''}
                      >
                        {STATUS_LABEL[item.status] || item.status}
                      </span>
                    </td>
                    <td className="px-5 py-4">
                      <div className="flex flex-wrap items-center justify-end gap-2">
                        {item.fileUrl && item.status === 'issued' ? (
                          <a
                            href={getUploadUrl(item.fileUrl)}
                            target="_blank"
                            rel="noreferrer"
                            className="rounded-lg border border-brand-blue-lighter px-3 py-1.5 text-xs font-medium text-gray-200 transition hover:border-brand-gold/50 hover:text-white"
                          >
                            PDF
                          </a>
                        ) : null}
                        {item.verifyUrl && item.status !== 'superseded' ? (
                          <a
                            href={item.verifyUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="rounded-lg border border-brand-blue-lighter px-3 py-1.5 text-xs font-medium text-gray-200 transition hover:border-brand-gold/50 hover:text-white"
                          >
                            Verify
                          </a>
                        ) : null}
                        {item.status === 'failed' ? (
                          <button
                            type="button"
                            disabled={busyId === item.id}
                            onClick={() => handleRetry(item)}
                            className="rounded-lg border border-amber-500/40 px-3 py-1.5 text-xs font-medium text-amber-300 transition hover:bg-amber-500/10 disabled:opacity-60"
                          >
                            Retry
                          </button>
                        ) : null}
                        {item.status === 'issued' ? (
                          <>
                            <button
                              type="button"
                              disabled={busyId === item.id}
                              onClick={() => handleReissue(item)}
                              className="rounded-lg border border-brand-blue-lighter px-3 py-1.5 text-xs font-medium text-gray-200 transition hover:border-brand-gold/50 hover:text-white disabled:opacity-60"
                            >
                              Re-issue
                            </button>
                            <button
                              type="button"
                              disabled={busyId === item.id}
                              onClick={() => handleRevoke(item)}
                              className="rounded-lg border border-red-500/30 px-3 py-1.5 text-xs font-medium text-red-300 transition hover:bg-red-500/10 disabled:opacity-60"
                            >
                              Revoke
                            </button>
                          </>
                        ) : null}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {issueOpen ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="glass-panel w-full max-w-lg rounded-2xl p-6">
            <div className="flex items-start justify-between gap-4">
              <h2 className="font-display text-xl font-bold text-white">Issue a certificate</h2>
              <button
                type="button"
                onClick={() => setIssueOpen(false)}
                className="btn-secondary px-4 py-2 text-sm"
              >
                Close
              </button>
            </div>
            <p className="mt-2 text-sm text-gray-400">
              Manually issue for a student and course (eligibility is overridden). The course must
              have a certificate template assigned.
            </p>

            <div className="mt-5 space-y-4">
              <div>
                <label className="mb-1 block text-xs text-gray-400">Student</label>
                <select
                  value={issueStudent}
                  onChange={(event) => setIssueStudent(event.target.value)}
                  className="w-full rounded-lg border border-brand-blue-lighter bg-brand-blue/60 px-3 py-2 text-sm text-white outline-none focus:border-brand-gold/60"
                >
                  <option value="">Select a student…</option>
                  {students.map((s) => (
                    <option key={s.id} value={s.id}>
                      {studentLabel(s)}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs text-gray-400">Course</label>
                <select
                  value={issueCourse}
                  onChange={(event) => setIssueCourse(event.target.value)}
                  className="w-full rounded-lg border border-brand-blue-lighter bg-brand-blue/60 px-3 py-2 text-sm text-white outline-none focus:border-brand-gold/60"
                >
                  <option value="">Select a course…</option>
                  {sortedCourses.map((c) => (
                    <option key={c.id} value={c.id}>
                      {courseLabel(c)}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="mt-6 flex justify-end gap-2">
              <button
                type="button"
                disabled={!issueStudent || !issueCourse || issuing}
                onClick={submitIssue}
                className="btn-primary px-5 py-2.5 text-sm disabled:opacity-60"
              >
                {issuing ? 'Issuing…' : 'Issue certificate'}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
