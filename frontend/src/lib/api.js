import { jwtDecode } from 'jwt-decode';

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3000/api';

const request = async (path, options = {}) => {
  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers || {})
    }
  });
  const body = await response.json();

  if (!response.ok || !body.success) {
    throw new Error(body.message || 'Request failed');
  }

  return body.data;
};

export const signupAdmin = async (payload) => {
  return request('/admins/signup', {
    method: 'POST',
    body: JSON.stringify(payload)
  });
};

export const signinAdmin = async (payload) => {
  return request('/admins/signin', {
    method: 'POST',
    body: JSON.stringify(payload)
  });
};

export const saveSession = (session) => {
  window.localStorage.setItem('sebayt_admin_session', JSON.stringify(session));
};

export const readSession = () => {
  const rawSession = window.localStorage.getItem('sebayt_admin_session');

  if (!rawSession) {
    return null;
  }

  return JSON.parse(rawSession);
};

export const clearSession = () => {
  window.localStorage.removeItem('sebayt_admin_session');
};

// Decode the stored JWT and confirm it has not expired.
export const isSessionValid = () => {
  const session = readSession();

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

// ----- Authenticated requests -----

const authedRequest = async (path, options = {}) => {
  const session = readSession();
  const token = session && session.token;

  return request(path, {
    ...options,
    headers: {
      ...(options.headers || {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {})
    }
  });
};

// ----- Current LMS selection (persisted locally) -----

const CURRENT_LMS_KEY = 'sebayt_current_lms';

export const readCurrentLmsId = () => {
  return window.localStorage.getItem(CURRENT_LMS_KEY);
};

export const saveCurrentLmsId = (lmsId) => {
  if (lmsId) {
    window.localStorage.setItem(CURRENT_LMS_KEY, String(lmsId));
  }
};

export const clearCurrentLmsId = () => {
  window.localStorage.removeItem(CURRENT_LMS_KEY);
};

// ----- Session / LMS -----

export const refreshSession = async () => {
  return authedRequest('/admins/me');
};

export const getMyLms = async () => {
  return authedRequest('/lms-configurations');
};

export const createLms = async (payload) => {
  return authedRequest('/lms-configurations', {
    method: 'POST',
    body: JSON.stringify(payload)
  });
};

// ----- Roles -----

export const getPermissionCatalog = async () => {
  return authedRequest('/lms-roles/catalog');
};

export const getRoles = async (lmsId) => {
  return authedRequest(`/lms-roles?lmsId=${encodeURIComponent(lmsId)}`);
};

export const createRole = async (payload) => {
  return authedRequest('/lms-roles', {
    method: 'POST',
    body: JSON.stringify(payload)
  });
};

// ----- Invitations -----

export const sendInvitation = async (payload) => {
  return authedRequest('/invitations', {
    method: 'POST',
    body: JSON.stringify(payload)
  });
};

export const getSentInvitations = async (lmsId) => {
  return authedRequest(`/invitations?lmsId=${encodeURIComponent(lmsId)}`);
};

export const respondInvitation = async (invitationId, action) => {
  return authedRequest(`/invitations/${invitationId}/respond`, {
    method: 'POST',
    body: JSON.stringify({ action })
  });
};

// ----- Notifications -----

export const getNotifications = async () => {
  return authedRequest('/notifications');
};

export const markNotificationRead = async (notificationId) => {
  return authedRequest(`/notifications/${notificationId}/read`, {
    method: 'POST'
  });
};
