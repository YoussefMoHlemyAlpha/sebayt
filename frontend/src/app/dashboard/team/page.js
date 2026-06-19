'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useDashboard } from '../DashboardContext';
import {
  getPermissionCatalog,
  getRoles,
  createRole,
  updateRole,
  deleteRole,
  getTeamMembers,
  changeMemberRole,
  removeMember,
  transferOwnership,
  cancelTransfer,
  sendInvitation,
  getSentInvitations,
  revokeInvitation,
  resendInvitation
} from '@/lib/api';

const statusStyles = {
  pending: 'bg-brand-gold/15 text-brand-gold',
  accepted: 'bg-green-500/15 text-green-300',
  declined: 'bg-red-500/15 text-red-300',
  revoked: 'bg-gray-500/15 text-gray-300',
  expired: 'bg-gray-500/15 text-gray-400'
};

export default function TeamPage() {
  const { currentLms } = useDashboard();
  const lmsId = currentLms ? currentLms.id : null;
  const isOwner = currentLms && currentLms.accountType === 'owner';
  const canManage =
    currentLms &&
    (currentLms.accountType === 'owner' || (currentLms.permissions || []).includes('manage_roles'));

  const [catalog, setCatalog] = useState([]);
  const [roles, setRoles] = useState([]);
  const [invitations, setInvitations] = useState([]);
  const [members, setMembers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [actionError, setActionError] = useState('');
  const [busyId, setBusyId] = useState(null);

  // role create form
  const [roleName, setRoleName] = useState('');
  const [selectedPermissions, setSelectedPermissions] = useState([]);
  const [roleError, setRoleError] = useState('');
  const [creatingRole, setCreatingRole] = useState(false);

  // role edit
  const [editingRole, setEditingRole] = useState(null); // { id, name, permissions }
  const [savingRole, setSavingRole] = useState(false);
  const [editError, setEditError] = useState('');

  // invite form
  const [inviteChannel, setInviteChannel] = useState('email');
  const [inviteEmail, setInviteEmail] = useState('');
  const [invitePhone, setInvitePhone] = useState('');
  const [inviteRoleId, setInviteRoleId] = useState('');
  const [inviteError, setInviteError] = useState('');
  const [inviteSuccess, setInviteSuccess] = useState('');
  const [inviting, setInviting] = useState(false);

  // transfer
  const [transferTarget, setTransferTarget] = useState(null); // member object

  const load = useCallback(async () => {
    if (!lmsId) {
      return;
    }
    setLoading(true);
    try {
      const [cat, roleList, inviteList, memberList] = await Promise.all([
        getPermissionCatalog(),
        getRoles(lmsId),
        canManage ? getSentInvitations(lmsId) : Promise.resolve([]),
        canManage ? getTeamMembers(lmsId) : Promise.resolve([])
      ]);
      setCatalog(cat);
      setRoles(roleList);
      setInvitations(inviteList);
      setMembers(memberList);
    } catch {
      // surfaced inline by individual actions
    } finally {
      setLoading(false);
    }
  }, [lmsId, canManage]);

  useEffect(() => {
    load();
  }, [load]);

  const pendingTransfer = useMemo(
    () => invitations.find((i) => i.type === 'ownership_transfer' && i.status === 'pending'),
    [invitations]
  );

  const togglePermission = (key, setter) => {
    setter((previous) =>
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

  const startEditRole = (role) => {
    setEditError('');
    setEditingRole({ id: role.id, name: role.name, permissions: [...(role.permissions || [])] });
  };

  const saveEditRole = async () => {
    if (!editingRole) return;
    setSavingRole(true);
    setEditError('');
    try {
      await updateRole(editingRole.id, {
        lmsId,
        name: editingRole.name,
        permissions: editingRole.permissions
      });
      setEditingRole(null);
      await load();
    } catch (error) {
      setEditError(error.message || 'Could not update role');
    } finally {
      setSavingRole(false);
    }
  };

  const runAction = async (id, fn) => {
    setBusyId(id);
    setActionError('');
    try {
      await fn();
      await load();
    } catch (error) {
      setActionError(error.message || 'Action failed');
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteRole = (role) => {
    if (role.assignedCount > 0 || role.pendingInviteCount > 0) return;
    if (!window.confirm(`Delete the "${role.name}" role?`)) return;
    runAction(`role-${role.id}`, () => deleteRole(lmsId, role.id));
  };

  const handleChangeMemberRole = (member, roleId) =>
    runAction(`member-${member.adminId}`, () => changeMemberRole(lmsId, member.adminId, roleId));

  const handleRemoveMember = (member) => {
    if (!window.confirm(`Remove ${member.name} from this LMS?`)) return;
    runAction(`member-${member.adminId}`, () => removeMember(lmsId, member.adminId));
  };

  const confirmTransfer = () => {
    if (!transferTarget) return;
    const target = transferTarget;
    setTransferTarget(null);
    runAction(`member-${target.adminId}`, () => transferOwnership(lmsId, target.adminId));
  };

  const handleCancelTransfer = () => runAction('transfer', () => cancelTransfer(lmsId));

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
      setInviteSuccess(`Invitation saved for ${contact}.`);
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

  const roleNameById = (id) => {
    const role = roles.find((r) => String(r.id) === String(id));
    return role ? role.name : null;
  };

  return (
    <>
      <header className="border-b border-brand-blue-lighter/60 pb-6">
        <h1 className="font-display text-3xl font-extrabold text-white md:text-4xl">Team &amp; Roles</h1>
        <p className="mt-2 text-gray-400">Manage members, roles, and invitations for {currentLms.name}.</p>
      </header>

      {actionError ? (
        <p className="mt-6 rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-300">
          {actionError}
        </p>
      ) : null}

      {pendingTransfer ? (
        <div className="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-brand-gold/40 bg-brand-gold/10 px-5 py-4">
          <p className="text-sm text-brand-gold">
            Ownership transfer to {pendingTransfer.contact} is pending their acceptance.
          </p>
          {isOwner ? (
            <button
              type="button"
              disabled={busyId === 'transfer'}
              onClick={handleCancelTransfer}
              className="rounded-lg border border-brand-gold/50 px-3 py-1.5 text-xs font-medium text-brand-gold transition hover:bg-brand-gold/15 disabled:opacity-60"
            >
              Cancel transfer
            </button>
          ) : null}
        </div>
      ) : null}

      {/* Members roster */}
      <div className="mt-8 glass-panel overflow-hidden rounded-2xl">
        <div className="flex items-center justify-between border-b border-brand-blue-lighter/60 px-6 py-4">
          <h2 className="font-display text-xl font-bold text-white">Members</h2>
          <span className="text-xs text-gray-400">{members.length} member(s)</span>
        </div>
        {loading ? (
          <p className="p-6 text-sm text-gray-500">Loading…</p>
        ) : members.length === 0 ? (
          <p className="p-6 text-sm text-gray-500">No members yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full text-left text-sm">
              <thead className="bg-brand-blue/40 text-gray-400">
                <tr>
                  <th className="px-6 py-3 font-medium">Name</th>
                  <th className="px-6 py-3 font-medium">Role</th>
                  <th className="px-6 py-3 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {members.map((member) => (
                  <tr
                    key={member.adminId}
                    className="border-t border-brand-blue-lighter/40 hover:bg-brand-blue/30"
                  >
                    <td className="px-6 py-4">
                      <div className="font-medium text-white">
                        {member.name}
                        {member.isSelf ? <span className="ml-2 text-xs text-gray-500">(you)</span> : null}
                      </div>
                      <div className="text-xs text-gray-400">{member.email}</div>
                    </td>
                    <td className="px-6 py-4">
                      {member.isOwner ? (
                        <span className="rounded-full bg-brand-gold/15 px-2.5 py-1 text-xs font-medium text-brand-gold">
                          Owner
                        </span>
                      ) : (
                        <select
                          value={member.roleId || ''}
                          disabled={busyId === `member-${member.adminId}`}
                          onChange={(event) => handleChangeMemberRole(member, event.target.value)}
                          className="rounded-lg border border-brand-blue-lighter bg-brand-blue/60 px-3 py-1.5 text-sm text-white outline-none focus:border-brand-gold/60 disabled:opacity-60"
                        >
                          <option value="" className="bg-brand-blue">No role</option>
                          {roles.map((role) => (
                            <option key={role.id} value={role.id} className="bg-brand-blue">
                              {role.name}
                            </option>
                          ))}
                        </select>
                      )}
                    </td>
                    <td className="px-6 py-4">
                      <div className="flex flex-wrap items-center justify-end gap-2">
                        {isOwner && !member.isOwner ? (
                          <button
                            type="button"
                            disabled={busyId === `member-${member.adminId}` || Boolean(pendingTransfer)}
                            onClick={() => setTransferTarget(member)}
                            className="rounded-lg border border-brand-blue-lighter px-3 py-1.5 text-xs font-medium text-gray-200 transition hover:border-brand-gold/50 hover:text-white disabled:opacity-50"
                            title={pendingTransfer ? 'A transfer is already pending' : 'Make this member the owner'}
                          >
                            Transfer ownership
                          </button>
                        ) : null}
                        {!member.isOwner ? (
                          <button
                            type="button"
                            disabled={busyId === `member-${member.adminId}`}
                            onClick={() => handleRemoveMember(member)}
                            className="rounded-lg border border-red-500/30 px-3 py-1.5 text-xs font-medium text-red-300 transition hover:bg-red-500/10 disabled:opacity-60"
                          >
                            Remove
                          </button>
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

      <div className="mt-8 grid gap-6 lg:grid-cols-2">
        {/* Roles */}
        <div className="glass-panel rounded-2xl p-6">
          <h2 className="font-display text-xl font-bold text-white">Roles</h2>
          <p className="mt-1 text-sm text-gray-400">Edits apply immediately to everyone who holds the role.</p>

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
                      onChange={() => togglePermission(permission.key, setSelectedPermissions)}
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

          <div className="mt-6">
            <p className="mb-2 text-sm font-medium text-gray-300">Existing roles</p>
            {loading ? (
              <p className="text-sm text-gray-500">Loading…</p>
            ) : roles.length === 0 ? (
              <p className="text-sm text-gray-500">No custom roles yet.</p>
            ) : (
              <ul className="space-y-2">
                {roles.map((role) => {
                  const inUse = (role.assignedCount || 0) + (role.pendingInviteCount || 0) > 0;
                  return (
                    <li
                      key={role.id}
                      className="flex items-center justify-between rounded-lg border border-brand-blue-lighter/70 bg-brand-blue/40 px-4 py-2.5"
                    >
                      <div>
                        <span className="font-medium text-white">{role.name}</span>
                        <span className="ml-2 text-xs text-gray-400">
                          {role.permissions.length} permissions
                          {role.assignedCount ? ` · ${role.assignedCount} member(s)` : ''}
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => startEditRole(role)}
                          className="rounded-lg border border-brand-blue-lighter px-3 py-1.5 text-xs font-medium text-gray-200 transition hover:border-brand-gold/50 hover:text-white"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          disabled={inUse || busyId === `role-${role.id}`}
                          onClick={() => handleDeleteRole(role)}
                          title={inUse ? 'In use — reassign members first' : 'Delete role'}
                          className="rounded-lg border border-red-500/30 px-3 py-1.5 text-xs font-medium text-red-300 transition hover:bg-red-500/10 disabled:cursor-not-allowed disabled:opacity-40"
                        >
                          Delete
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>

        {/* Invite member */}
        <div className="glass-panel rounded-2xl p-6">
          <h2 className="font-display text-xl font-bold text-white">Invite a member</h2>
          <p className="mt-1 text-sm text-gray-400">
            Invite anyone by email or phone. If they don&apos;t have a SEBAYT account yet, they&apos;ll get the
            invitation the moment they sign up.
          </p>

          <form onSubmit={submitInvite} className="mt-5 space-y-4">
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
                    className="flex items-center justify-between gap-2 rounded-lg border border-brand-blue-lighter/70 bg-brand-blue/40 px-4 py-2.5"
                  >
                    <div className="min-w-0">
                      <span className="block truncate text-sm text-white">{invite.contact}</span>
                      <span className="text-xs text-gray-500">
                        {invite.type === 'ownership_transfer' ? 'Ownership transfer' : roleNameById(invite.roleId) || 'Member'}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className={`rounded-full px-2.5 py-0.5 text-xs capitalize ${statusStyles[invite.status] || 'bg-brand-blue-lighter text-gray-300'}`}>
                        {invite.status}
                      </span>
                      {invite.type !== 'ownership_transfer' && (invite.status === 'pending' || invite.status === 'expired') ? (
                        <>
                          <button
                            type="button"
                            disabled={busyId === `invite-${invite.id}`}
                            onClick={() => runAction(`invite-${invite.id}`, () => resendInvitation(lmsId, invite.id))}
                            className="rounded-md border border-brand-blue-lighter px-2.5 py-1 text-xs text-gray-200 transition hover:border-brand-gold/50 hover:text-white disabled:opacity-60"
                          >
                            Resend
                          </button>
                          {invite.status === 'pending' ? (
                            <button
                              type="button"
                              disabled={busyId === `invite-${invite.id}`}
                              onClick={() => runAction(`invite-${invite.id}`, () => revokeInvitation(lmsId, invite.id))}
                              className="rounded-md border border-red-500/30 px-2.5 py-1 text-xs text-red-300 transition hover:bg-red-500/10 disabled:opacity-60"
                            >
                              Revoke
                            </button>
                          ) : null}
                        </>
                      ) : null}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </div>

      {/* Edit role modal */}
      {editingRole ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="glass-panel max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl p-6">
            <div className="flex items-start justify-between gap-4">
              <h2 className="font-display text-xl font-bold text-white">Edit role</h2>
              <button type="button" onClick={() => setEditingRole(null)} className="btn-secondary px-4 py-2 text-sm">
                Close
              </button>
            </div>
            <p className="mt-2 text-xs text-brand-gold">Changes apply immediately to every member who holds this role.</p>

            <input
              value={editingRole.name}
              onChange={(event) => setEditingRole({ ...editingRole, name: event.target.value })}
              className="mt-4 w-full rounded-lg border border-brand-blue-lighter bg-brand-blue/60 px-4 py-2.5 text-white outline-none focus:border-brand-gold/60"
            />

            <div className="mt-4 grid gap-2 sm:grid-cols-2">
              {catalog.map((permission) => {
                const checked = editingRole.permissions.includes(permission.key);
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
                      onChange={() =>
                        setEditingRole((prev) => ({
                          ...prev,
                          permissions: prev.permissions.includes(permission.key)
                            ? prev.permissions.filter((k) => k !== permission.key)
                            : [...prev.permissions, permission.key]
                        }))
                      }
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

            {editError ? (
              <p className="mt-3 rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-red-300">
                {editError}
              </p>
            ) : null}

            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                disabled={savingRole}
                onClick={saveEditRole}
                className="btn-primary px-5 py-2.5 text-sm disabled:opacity-60"
              >
                {savingRole ? 'Saving…' : 'Save changes'}
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {/* Transfer confirm modal */}
      {transferTarget ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="glass-panel w-full max-w-md rounded-2xl p-6">
            <h2 className="font-display text-xl font-bold text-white">Transfer ownership</h2>
            <p className="mt-2 text-sm text-gray-400">
              Make <span className="text-white">{transferTarget.name}</span> the owner of {currentLms.name}? They must
              accept. Once they do, <span className="text-white">you become a regular member with no role</span> until
              the new owner assigns you one.
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button type="button" onClick={() => setTransferTarget(null)} className="btn-secondary px-4 py-2 text-sm">
                Cancel
              </button>
              <button type="button" onClick={confirmTransfer} className="btn-primary px-5 py-2.5 text-sm">
                Offer transfer
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
