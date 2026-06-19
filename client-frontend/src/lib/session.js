/**
 * Student session storage for the storefront (browser only).
 *
 * A student's session is scoped to the tenant's origin automatically: each LMS
 * is served on its own subdomain/custom domain, which is a distinct browser
 * origin, so localStorage is already isolated per tenant. The JWT issued by
 * `POST /api/lms/:domain/register|login` carries `{ sub, lmsId }`.
 */

import { jwtDecode } from 'jwt-decode';

const SESSION_KEY = 'sebayt_student_session';
const SESSION_EVENT = 'sebayt:student-session';

const notifySessionChange = () => {
  window.dispatchEvent(new Event(SESSION_EVENT));
};

export const saveStudentSession = (token, student) => {
  if (typeof window === 'undefined') {
    return;
  }
  window.localStorage.setItem(SESSION_KEY, JSON.stringify({ token, student }));
  notifySessionChange();
};

export const readStudentSession = () => {
  if (typeof window === 'undefined') {
    return null;
  }
  const raw = window.localStorage.getItem(SESSION_KEY);
  if (!raw) {
    return null;
  }
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
};

export const clearStudentSession = () => {
  if (typeof window === 'undefined') {
    return;
  }
  window.localStorage.removeItem(SESSION_KEY);
  notifySessionChange();
};

// True only when a token exists and has not expired.
export const isStudentSessionValid = () => {
  const session = readStudentSession();
  if (!session || !session.token) {
    return false;
  }
  try {
    const { exp } = jwtDecode(session.token);
    return typeof exp === 'number' && exp * 1000 > Date.now();
  } catch {
    return false;
  }
};

export const STUDENT_SESSION_EVENT = SESSION_EVENT;
