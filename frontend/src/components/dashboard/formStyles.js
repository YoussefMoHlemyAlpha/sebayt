export const inputClassName =
  'w-full rounded-lg border border-brand-blue-lighter bg-brand-blue/60 px-4 py-2.5 text-white placeholder-gray-500 outline-none focus:border-brand-gold/60';

export const canManagePermission = (currentLms, permissionKey) => {
  if (!currentLms) {
    return false;
  }

  return (
    currentLms.accountType === 'owner' ||
    (currentLms.permissions || []).includes(permissionKey)
  );
};
