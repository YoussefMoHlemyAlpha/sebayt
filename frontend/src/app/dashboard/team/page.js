'use client';

import { useCallback, useEffect, useState } from 'react';
import { useDashboard } from '../DashboardContext';
import {
  getPermissionCatalog,
  getRoles,
  createRole,
  sendInvitation,
  getSentInvitations
} from '@/lib/api';

const statusStyles = {
  pending: 'bg-brand-gold/15 text-brand-gold',
  accepted: 'bg-green-500/15 text-green-300',
  declined: 'bg-red-500/15 text-red-300'
};

export default function TeamPage() {
  const { currentLms } = useDashboard();
  const lmsId = currentLms ? currentLms.id : null;
  const canManage =
    currentLms &&
    (currentLms.accountType === 'owner' || (currentLms.permissions || []).includes('manage_roles'));

  const [catalog, setCatalog] = useState([]);
  const [roles, setRoles] = useState([]);
  const [invitations, setInvitations] = useState([]);
  const [loading, setLoading] = useState(true);

  // role form
  const [roleName, setRoleName] = useState('');
  const [selectedPermissions, setSelectedPermissions] = useState([]);
  const [roleError, setRoleError] = useState('');
  const [creatingRole, setCreatingRole] = useState(false);

  // invite form
  const [inviteChannel, setInviteChannel] = useState('email');
  const [inviteEmail, setInviteEmail] = useState('');
  const [invitePhone, setInvitePhone] = useState('');
  const [inviteRoleId, setInviteRoleId] = useState('');
  const [inviteError, setInviteError] = useState('');
  const [inviteSuccess, setInviteSuccess] = useState('');
  const [inviting, setInviting] = useState(false);

  const load = useCallback(async () => {
    if (!lmsId) {
      return;
    }
    setLoading(true);
    try {
      const [cat, roleList, inviteList] = await Promise.all([
        getPermissionCatalog(),
        getRoles(lmsId),
        canManage ? getSentInvitations(lmsId) : Promise.resolve([])
      ]);
      setCatalog(cat);
      setRoles(roleList);
      setInvitations(inviteList);
    } catch {
      // surfaced inline by individual actions
    } finally {
      setLoading(false);
    }
  }, [lmsId, canManage]);

  useEffect(() => {
    load();
  }, [load]);

  const togglePermission = (key) => {
    setSelectedPermissions((previous) =>
      previous.includes(key) ? previous.filter((item) => item !== key) : [...previous, key]
    );
  };

  const submitRole = async (event) => {
    event.preventDefault();
    setCreatingRole(true);
    setRoleError('');
    try {
      await createRole({ lmsId, name: roleName, permissions: selectedPermissions });
      setRoleName('');
      setSelectedPermissions([]);
      await load();
    } catch (error) {
      setRoleError(error.message || 'Could not create role');
    } finally {
      setCreatingRole(false);
    }
  };

  const submitInvite = async (event) => {
    event.preventDefault();
    setInviting(true);
    setInviteError('');
    setInviteSuccess('');

    const contact = inviteChannel === 'email' ? inviteEmail : invitePhone;

    try {
      await sendInvitation({
        lmsId,
        email: inviteChannel === 'email' ? inviteEmail : undefined,
        phone: inviteChannel === 'phone' ? invitePhone : undefined,
        roleId: inviteRoleId || undefined
      });
      setInviteSuccess(`Invitation sent to ${contact}.`);
      setInviteEmail('');
      setInvitePhone('');
      setInviteRoleId('');
      await load();
    } catch (error) {
      setInviteError(error.message || 'Could not send invitation');
    } finally {
      setInviting(false);
    }
  };

  if (!currentLms) {
    return <p className="text-gray-400">Select an LMS to manage its team.</p>;
  }

  if (!canManage) {
    return (
      <div className="glass-panel rounded-2xl p-8 text-center">
        <h2 className="font-display text-2xl font-bold text-white">Team &amp; Roles</h2>
        <p className="mt-2 text-gray-400">
          You need the <span className="text-brand-gold">Manage team &amp; roles</span> permission to access this area.
        </p>
      </div>
    );
  }

  return (
    <>
      <header className="border-b border-brand-blue-lighter/60 pb-6">
        <h1 className="font-display text-3xl font-extrabold text-white md:text-4xl">Team &amp; Roles</h1>
        <p className="mt-2 text-gray-400">Create roles and invite people to {currentLms.name}.</p>
      </header>

      <div className="mt-8 grid gap-6 lg:grid-cols-2">
        {/* Create role */}
        <div className="glass-panel rounded-2xl p-6">
          <h2 className="font-display text-xl font-bold text-white">Create a role</h2>
          <p className="mt-1 text-sm text-gray-400">Pick the permissions this role grants.</p>

          <form onSubmit={submitRole} className="mt-5 space-y-4">
            <input
              required
              value={roleName}
              onChange={(event) => setRoleName(event.target.value)}
              placeholder="Role name (e.g. Instructor)"
              className="w-full rounded-lg border border-brand-blue-lighter bg-brand-blue/60 px-4 py-2.5 text-white placeholder-gray-500 outline-none focus:border-brand-gold/60"
            />

            <div className="grid gap-2 sm:grid-cols-2">
              {catalog.map((permission) => {
                const checked = selectedPermissions.includes(permission.key);
                return (
                  <label
                    key={permission.key}
                    className={`flex cursor-pointer items-start gap-2.5 rounded-lg border p-3 transition ${
                      checked
                        ? 'border-brand-gold/50 bg-brand-gold/10'
                        : 'border-brand-blue-lighter/70 bg-brand-blue/40 hover:border-brand-gold/30'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => togglePermission(permission.key)}
                      className="mt-0.5 accent-[#FFD700]"
                    />
                    <span>
                      <span className="block text-sm font-medium text-white">{permission.label}</span>
                      <span className="block text-xs text-gray-400">{permission.description}</span>
                    </span>
                  </label>
                );
              })}
            </div>

            {roleError ? (
              <p className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-red-300">
                {roleError}
              </p>
            ) : null}

            <button type="submit" disabled={creatingRole} className="btn-primary w-full py-2.5 disabled:opacity-60">
              {creatingRole ? 'Creating…' : 'Create role'}
            </button>
          </form>

          {/* Existing roles */}
          <div className="mt-6">
            <p className="mb-2 text-sm font-medium text-gray-300">Existing roles</p>
            {loading ? (
              <p className="text-sm text-gray-500">Loading…</p>
            ) : roles.length === 0 ? (
              <p className="text-sm text-gray-500">No custom roles yet.</p>
            ) : (
              <ul className="space-y-2">
                {roles.map((role) => (
                  <li
                    key={role.id}
                    className="flex items-center justify-between rounded-lg border border-brand-blue-lighter/70 bg-brand-blue/40 px-4 py-2.5"
                  >
                    <span className="font-medium text-white">{role.name}</span>
                    <span className="text-xs text-gray-400">{role.permissions.length} permissions</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>

        {/* Invite member */}
        <div className="glass-panel rounded-2xl p-6">
          <h2 className="font-display text-xl font-bold text-white">Invite a member</h2>
          <p className="mt-1 text-sm text-gray-400">
            Invite an existing SEBAYT account by email or phone. They&apos;ll get an in-app invitation to accept or refuse.
          </p>

          <form onSubmit={submitInvite} className="mt-5 space-y-4">
            {/* Channel toggle */}
            <div className="inline-flex rounded-lg border border-brand-blue-lighter bg-brand-blue/40 p-1">
              {['email', 'phone'].map((channel) => (
                <button
                  key={channel}
                  type="button"
                  onClick={() => {
                    setInviteChannel(channel);
                    setInviteError('');
                  }}
                  className={`rounded-md px-4 py-1.5 text-sm font-medium capitalize transition ${
                    inviteChannel === channel
                      ? 'bg-brand-gold text-brand-blue'
                      : 'text-gray-300 hover:text-white'
                  }`}
                >
                  {channel}
                </button>
              ))}
            </div>

            {inviteChannel === 'email' ? (
              <input
                required
                type="email"
                value={inviteEmail}
                onChange={(event) => setInviteEmail(event.target.value)}
                placeholder="person@example.com"
                className="w-full rounded-lg border border-brand-blue-lighter bg-brand-blue/60 px-4 py-2.5 text-white placeholder-gray-500 outline-none focus:border-brand-gold/60"
              />
            ) : (
              <div className="space-y-1.5">
                <input
                  required
                  type="tel"
                  value={invitePhone}
                  onChange={(event) => setInvitePhone(event.target.value)}
                  placeholder="+20 100 123 4567"
                  className="w-full rounded-lg border border-brand-blue-lighter bg-brand-blue/60 px-4 py-2.5 text-white placeholder-gray-500 outline-none focus:border-brand-gold/60"
                />
                <p className="text-xs text-gray-500">Use full international format, including country code.</p>
              </div>
            )}

            <select
              value={inviteRoleId}
              onChange={(event) => setInviteRoleId(event.target.value)}
              className="w-full rounded-lg border border-brand-blue-lighter bg-brand-blue/60 px-4 py-2.5 text-white outline-none focus:border-brand-gold/60"
            >
              <option value="" className="bg-brand-blue">No role (member only)</option>
              {roles.map((role) => (
                <option key={role.id} value={role.id} className="bg-brand-blue">
                  {role.name}
                </option>
              ))}
            </select>

            {inviteError ? (
              <p className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-red-300">
                {inviteError}
              </p>
            ) : null}
            {inviteSuccess ? (
              <p className="rounded-lg border border-green-500/30 bg-green-500/10 px-3 py-2 text-sm text-green-300">
                {inviteSuccess}
              </p>
            ) : null}

            <button type="submit" disabled={inviting} className="btn-primary w-full py-2.5 disabled:opacity-60">
              {inviting ? 'Sending…' : 'Send invitation'}
            </button>
          </form>

          {/* Sent invitations */}
          <div className="mt-6">
            <p className="mb-2 text-sm font-medium text-gray-300">Sent invitations</p>
            {loading ? (
              <p className="text-sm text-gray-500">Loading…</p>
            ) : invitations.length === 0 ? (
              <p className="text-sm text-gray-500">No invitations sent yet.</p>
            ) : (
              <ul className="space-y-2">
                {invitations.map((invite) => (
                  <li
                    key={invite.id}
                    className="flex items-center justify-between rounded-lg border border-brand-blue-lighter/70 bg-brand-blue/40 px-4 py-2.5"
                  >
                    <span className="truncate text-sm text-white">{invite.contact || invite.invitedEmail || invite.invitedPhone}</span>
                    <span className={`rounded-full px-2.5 py-0.5 text-xs capitalize ${statusStyles[invite.status] || 'bg-brand-blue-lighter text-gray-300'}`}>
                      {invite.status}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </div>
    </>
  );
}
