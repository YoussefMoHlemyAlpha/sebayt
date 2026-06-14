// Central catalog of LMS permissions.
// An admin's effective permissions for an LMS come from their membership:
//   - Account_type === 'owner'  -> full access (every permission)
//   - otherwise                 -> the Permissions[] of their assigned role

const PERMISSIONS = [
  { key: 'manage_settings', label: 'Manage settings', description: 'Edit LMS branding, domain, and registration fields.' },
  { key: 'manage_courses', label: 'Manage courses', description: 'Create and edit courses, sections, and bundles.' },
  { key: 'manage_students', label: 'Manage students', description: 'View and manage enrolled students.' },
  { key: 'manage_instructors', label: 'Manage instructors', description: 'Add and manage instructor profiles.' },
  { key: 'manage_assessments', label: 'Manage assessments', description: 'Create quizzes, questions, and grading.' },
  { key: 'manage_payments', label: 'Manage payments', description: 'Configure payment gateways and monetization plans.' },
  { key: 'manage_certificates', label: 'Manage certificates', description: 'Design certificate templates and issue credentials.' },
  { key: 'manage_roles', label: 'Manage team & roles', description: 'Create roles and invite team members.' },
  { key: 'view_analytics', label: 'View analytics', description: 'Access reports and platform analytics.' },
  { key: 'manage_enrollments', label: 'Manage enrollments', description: 'Enroll students, review extension requests.' },
  { key: 'view_transactions', label: 'View transactions', description: 'View transaction logs and financial analytics.' }
];

const PERMISSION_KEYS = PERMISSIONS.map((permission) => permission.key);

const OWNER_ACCOUNT_TYPE = 'owner';

// Returns the list of permission keys an admin has for a given LMS membership.
const resolvePermissions = (membership, role) => {
  if (!membership) {
    return [];
  }

  if (membership.Account_type === OWNER_ACCOUNT_TYPE) {
    return [...PERMISSION_KEYS];
  }

  return Array.isArray(role && role.Permissions) ? role.Permissions : [];
};

const hasPermission = (membership, role, permissionKey) => {
  if (membership && membership.Account_type === OWNER_ACCOUNT_TYPE) {
    return true;
  }

  return resolvePermissions(membership, role).includes(permissionKey);
};

const isValidPermissionKey = (permissionKey) => PERMISSION_KEYS.includes(permissionKey);

module.exports = {
  PERMISSIONS,
  PERMISSION_KEYS,
  OWNER_ACCOUNT_TYPE,
  resolvePermissions,
  hasPermission,
  isValidPermissionKey
};
