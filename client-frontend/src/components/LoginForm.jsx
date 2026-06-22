'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { loginStudent } from '@/lib/api';
import { saveStudentSession } from '@/lib/session';

export default function LoginForm({ tenant, redirectTo = '/' }) {
  const router = useRouter();
  const [form, setForm] = useState({ identifier: '', password: '' });
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError('');
    if (!form.identifier.trim() || !form.password) {
      setError('Enter your email or phone and password.');
      window.setTimeout(
        () => document.getElementById(!form.identifier.trim() ? 'li-id' : 'li-password')?.focus(),
        0
      );
      return;
    }
    setSubmitting(true);

    try {
      const data = await loginStudent(tenant, {
        email: form.identifier,
        password: form.password
      });
      saveStudentSession(data.token, data.student);
      // Decision 35: a newly-required field added since signup must be filled first.
      if (data.profileComplete === false) {
        router.replace(`/complete-profile?next=${encodeURIComponent(redirectTo)}`);
      } else {
        router.replace(redirectTo);
      }
      router.refresh();
    } catch (loginError) {
      setError(loginError.message || 'Could not sign you in');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form className="site-form" onSubmit={handleSubmit} noValidate>
      {error ? <p className="site-form-error" role="alert" aria-live="assertive">{error}</p> : null}

      <div className="site-field">
        <label className="site-label" htmlFor="li-id">Email or phone</label>
        <input
          id="li-id"
          className="site-input"
          value={form.identifier}
          onChange={(event) => setForm((prev) => ({ ...prev, identifier: event.target.value }))}
          autoComplete="username"
        />
      </div>

      <div className="site-field">
        <label className="site-label" htmlFor="li-password">Password</label>
        <div className="site-password-control">
          <input
            id="li-password"
            type={showPassword ? 'text' : 'password'}
            className="site-input"
            value={form.password}
            onChange={(event) => setForm((prev) => ({ ...prev, password: event.target.value }))}
            autoComplete="current-password"
          />
          <button type="button" onClick={() => setShowPassword((value) => !value)}>
            {showPassword ? 'Hide' : 'Show'}
          </button>
        </div>
      </div>

      <button
        type="submit"
        className="site-button site-button-primary site-button-block"
        disabled={submitting}
      >
        {submitting ? 'Signing in…' : 'Sign in'}
      </button>
    </form>
  );
}
