import { FormEvent, useEffect, useState } from 'react';
import {
  AlertCircle,
  ChevronDown,
  Crown,
  MailPlus,
  Shield,
  Trash2,
  UserPlus,
  X,
} from 'lucide-react';
import { User, Workspace, WorkspaceRole } from '../types/document';
import {
  canManageWorkspace,
  getDisplayUser,
  getUserWorkspaceRole,
} from '../services/documentService';
import { validateShareEmail } from '../utils/markdown';
import { AvatarBadge } from './AvatarBadge';

interface WorkspaceMembersModalProps {
  isOpen: boolean;
  workspace: Workspace;
  activeUser: User;
  allUsers: User[];
  onClose: () => void;
  onAddMember: (email: string, role: WorkspaceRole) => Promise<void>;
  onUpdateMemberRole: (email: string, role: WorkspaceRole) => Promise<void>;
  onRemoveMember: (email: string) => Promise<void>;
  onRequestDeleteWorkspace?: () => void;
}

const ROLE_LABELS: Record<WorkspaceRole, string> = {
  admin: 'Admin',
  editor: 'Editor',
  viewer: 'Viewer',
};

const ROLE_BADGE_CLASS: Record<WorkspaceRole, string> = {
  admin: 'border-indigo-200 bg-indigo-50 text-indigo-700',
  editor: 'border-emerald-200 bg-emerald-50 text-emerald-700',
  viewer: 'border-slate-200 bg-slate-100 text-slate-600',
};

export function WorkspaceMembersModal({
  isOpen,
  workspace,
  activeUser,
  allUsers,
  onClose,
  onAddMember,
  onUpdateMemberRole,
  onRemoveMember,
  onRequestDeleteWorkspace,
}: WorkspaceMembersModalProps) {
  const [emailInput, setEmailInput] = useState('');
  const [inviteRole, setInviteRole] = useState<WorkspaceRole>('editor');
  const [directoryRoles, setDirectoryRoles] = useState<Record<string, WorkspaceRole>>({});
  const [emailError, setEmailError] = useState<string | null>(null);
  const [busyEmail, setBusyEmail] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) {
      setEmailInput('');
      setInviteRole('editor');
      setDirectoryRoles({});
      setEmailError(null);
      setBusyEmail(null);
      return;
    }

    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.document.addEventListener('keydown', handleKey);
    return () => window.document.removeEventListener('keydown', handleKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const actorRole = getUserWorkspaceRole(workspace, activeUser.email);
  const isOwner = actorRole === 'owner';
  const canManage = canManageWorkspace(workspace, activeUser.email);
  const ownerUser = getDisplayUser(workspace.ownerEmail);
  const memberEmailsLower = workspace.memberEmails.map((m) => m.toLowerCase());
  const pendingEmailsLower = (workspace.pendingMemberEmails ?? []).map((m) => m.toLowerCase());
  const invitableSeeded = allUsers.filter(
    (u) => u.email.toLowerCase() !== workspace.ownerEmail.toLowerCase()
  );
  const memberCount = 1 + workspace.memberEmails.length;

  const getPendingRole = (email: string): WorkspaceRole => {
    const lower = email.toLowerCase();
    const map = workspace.pendingMemberRoles ?? {};
    const matchedKey = Object.keys(map).find((k) => k.toLowerCase() === lower);
    return (matchedKey ? map[matchedKey] : undefined) ?? 'editor';
  };

  const getMemberRole = (email: string): WorkspaceRole => {
    const role = getUserWorkspaceRole(workspace, email);
    return role === 'admin' || role === 'viewer' ? role : 'editor';
  };

  const handleAdd = async (email: string, role: WorkspaceRole) => {
    setEmailError(null);
    setBusyEmail(email.toLowerCase());
    try {
      await onAddMember(email, role);
    } catch (err) {
      setEmailError(err instanceof Error ? err.message : 'Unable to invite teammate.');
    } finally {
      setBusyEmail(null);
    }
  };

  const handleRoleChange = async (email: string, role: WorkspaceRole) => {
    setEmailError(null);
    setBusyEmail(email.toLowerCase());
    try {
      await onUpdateMemberRole(email, role);
    } catch (err) {
      setEmailError(err instanceof Error ? err.message : 'Unable to update member role.');
    } finally {
      setBusyEmail(null);
    }
  };

  const handleRemove = async (email: string) => {
    setEmailError(null);
    setBusyEmail(email.toLowerCase());
    try {
      await onRemoveMember(email);
    } catch (err) {
      setEmailError(err instanceof Error ? err.message : 'Unable to remove member.');
    } finally {
      setBusyEmail(null);
    }
  };

  const handleInviteSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const validation = validateShareEmail(emailInput, workspace.ownerEmail, [
      ...memberEmailsLower,
      ...pendingEmailsLower,
    ]);
    if (!validation.valid) {
      setEmailError(validation.error || 'Invalid email address.');
      return;
    }
    await handleAdd(validation.normalized, inviteRole);
    setEmailInput('');
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/35 backdrop-blur-[2px] p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="workspace-members-title"
        className="animate-modal-in w-full max-w-xl rounded-xl border border-slate-200 bg-white shadow-xl shadow-slate-900/10"
      >
        <div className="flex items-start justify-between gap-4 px-6 pt-5 pb-4 border-b border-slate-100">
          <div className="min-w-0">
            <h2 id="workspace-members-title" className="text-base font-semibold text-slate-900">
              {canManage ? 'Manage workspace members' : 'Workspace members'}
            </h2>
            <p className="mt-1 text-xs text-slate-500 truncate">
              {workspace.name} · {memberCount} {memberCount === 1 ? 'member' : 'members'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close workspace members dialog"
            className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-6 py-5 space-y-5 max-h-[70vh] overflow-y-auto">
          {/* Role permissions summary */}
          <p className="rounded-lg border border-slate-200/80 bg-slate-50 px-3 py-2 text-[11px] text-slate-600">
            <strong className="font-semibold text-slate-800">Owner:</strong> full ·{' '}
            <strong className="font-semibold text-slate-800">Admin:</strong> members &amp; rename ·{' '}
            <strong className="font-semibold text-slate-800">Editor:</strong> edit &amp; add docs ·{' '}
            <strong className="font-semibold text-slate-800">Viewer:</strong> read-only
          </p>

          {canManage && (
            <form onSubmit={(e) => void handleInviteSubmit(e)} noValidate>
              <label
                htmlFor="ws-invite-email-input"
                className="block text-xs font-medium text-slate-700 mb-1.5"
              >
                Invite teammate by email
              </label>
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  id="ws-invite-email-input"
                  type="email"
                  value={emailInput}
                  onChange={(e) => {
                    setEmailInput(e.target.value);
                    if (emailError) setEmailError(null);
                  }}
                  placeholder="teammate@ajaia.test"
                  className="flex-1 min-w-0 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                />
                <div className="relative flex items-center shrink-0">
                  <select
                    aria-label="Invited teammate role"
                    value={inviteRole}
                    onChange={(e) => setInviteRole(e.target.value as WorkspaceRole)}
                    className="h-10 appearance-none rounded-lg border border-slate-200 bg-white pl-3 pr-8 text-sm font-medium text-slate-700 hover:border-slate-300 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                  >
                    {isOwner && <option value="admin">Admin</option>}
                    <option value="editor">Editor</option>
                    <option value="viewer">Viewer</option>
                  </select>
                  <ChevronDown
                    className="pointer-events-none absolute right-2.5 w-3.5 h-3.5 text-slate-400"
                    aria-hidden="true"
                  />
                </div>
                <button
                  type="submit"
                  disabled={busyEmail !== null}
                  className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 transition-colors disabled:opacity-60 whitespace-nowrap shrink-0"
                >
                  <MailPlus className="w-4 h-4" aria-hidden="true" />
                  Invite
                </button>
              </div>
              {emailError && (
                <p role="alert" className="mt-2 flex items-center gap-1.5 text-xs text-red-600">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>{emailError}</span>
                </p>
              )}
            </form>
          )}

          {canManage && invitableSeeded.some((u) => {
            const lower = u.email.toLowerCase();
            return !memberEmailsLower.includes(lower) && !pendingEmailsLower.includes(lower);
          }) && (
            <div>
              <h3 className="text-xs font-medium text-slate-500 mb-2">Team directory</h3>
              <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200 bg-white">
                {invitableSeeded
                  .filter((u) => {
                    const lower = u.email.toLowerCase();
                    return !memberEmailsLower.includes(lower) && !pendingEmailsLower.includes(lower);
                  })
                  .map((user) => {
                    const lowerEmail = user.email.toLowerCase();
                    const isBusy = busyEmail === lowerEmail;
                    const selectedRole: WorkspaceRole = directoryRoles[lowerEmail] ?? 'editor';
                    return (
                      <li
                        key={user.email}
                        className="flex flex-wrap sm:flex-nowrap items-center justify-between gap-2.5 px-3.5 py-2.5"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <AvatarBadge user={user} size="md" />
                          <div className="min-w-0">
                            <p className="text-sm font-medium text-slate-900 truncate">
                              {user.name}
                            </p>
                            <p className="text-xs text-slate-500 truncate">{user.email}</p>
                          </div>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <div className="relative flex items-center shrink-0">
                            <select
                              aria-label={`Select role for ${user.name}`}
                              value={selectedRole}
                              onChange={(e) =>
                                setDirectoryRoles((prev) => ({
                                  ...prev,
                                  [lowerEmail]: e.target.value as WorkspaceRole,
                                }))
                              }
                              className="h-8 appearance-none rounded-md border border-slate-200 bg-white pl-2.5 pr-7 text-xs font-medium text-slate-700 hover:border-slate-300 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                            >
                              {isOwner && <option value="admin">Admin</option>}
                              <option value="editor">Editor</option>
                              <option value="viewer">Viewer</option>
                            </select>
                            <ChevronDown
                              className="pointer-events-none absolute right-2 w-3 h-3 text-slate-400"
                              aria-hidden="true"
                            />
                          </div>
                          <button
                            type="button"
                            onClick={() => void handleAdd(user.email, selectedRole)}
                            disabled={isBusy}
                            aria-label={`Invite ${user.name} to workspace`}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-xs font-medium text-indigo-700 hover:bg-indigo-100 transition-colors disabled:opacity-60 whitespace-nowrap shrink-0"
                          >
                            <UserPlus className="w-3.5 h-3.5" aria-hidden="true" />
                            {isBusy ? 'Inviting...' : 'Invite'}
                          </button>
                        </div>
                      </li>
                    );
                  })}
              </ul>
            </div>
          )}

          <div>
            <h3 className="text-xs font-medium text-slate-500 mb-2">Current members</h3>
            <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200 bg-white">
              <li className="flex items-center justify-between gap-3 px-3.5 py-2.5">
                <div className="flex items-center gap-2.5 min-w-0">
                  <AvatarBadge user={ownerUser} size="md" />
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-900 truncate">
                      {ownerUser.name}
                      {ownerUser.email.toLowerCase() === activeUser.email.toLowerCase() && (
                        <span className="ml-1.5 text-xs font-normal text-slate-500">(you)</span>
                      )}
                    </p>
                    <p className="text-xs text-slate-500 truncate">{ownerUser.email}</p>
                  </div>
                </div>
                <span className="inline-flex items-center gap-1 rounded-md border border-indigo-200 bg-indigo-50 px-2 py-0.5 text-xs font-medium text-indigo-700 whitespace-nowrap shrink-0">
                  <Crown className="w-3 h-3" aria-hidden="true" />
                  Owner
                </span>
              </li>

              {workspace.memberEmails.length === 0 ? (
                <li className="px-3.5 py-3 text-xs text-slate-500">
                  No other members yet. Invite teammates and assign Admin, Editor, or Viewer roles.
                </li>
              ) : (
                workspace.memberEmails.map((email) => {
                  const member = getDisplayUser(email);
                  const role = getMemberRole(email);
                  const isBusy = busyEmail === email.toLowerCase();
                  const canModifyTarget = isOwner || (canManage && role !== 'admin');
                  return (
                    <li
                      key={email}
                      className="flex flex-wrap sm:flex-nowrap items-center justify-between gap-2.5 px-3.5 py-2.5"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <AvatarBadge user={member} size="md" />
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-slate-900 truncate">
                            {member.name}
                            {member.email.toLowerCase() === activeUser.email.toLowerCase() && (
                              <span className="ml-1.5 text-xs font-normal text-slate-500">(you)</span>
                            )}
                          </p>
                          <p className="text-xs text-slate-500 truncate">{member.email}</p>
                        </div>
                      </div>
                      {canModifyTarget ? (
                        <div className="flex items-center gap-2 shrink-0">
                          <div className="relative flex items-center shrink-0">
                            <select
                              aria-label={`Change role for ${member.name}`}
                              value={role}
                              disabled={isBusy}
                              onChange={(e) =>
                                void handleRoleChange(email, e.target.value as WorkspaceRole)
                              }
                              className="h-8 appearance-none rounded-md border border-slate-200 bg-white pl-2.5 pr-7 text-xs font-medium text-slate-700 hover:border-slate-300 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 disabled:opacity-60"
                            >
                              {isOwner && <option value="admin">Admin</option>}
                              <option value="editor">Editor</option>
                              <option value="viewer">Viewer</option>
                            </select>
                            <ChevronDown
                              className="pointer-events-none absolute right-2 w-3 h-3 text-slate-400"
                              aria-hidden="true"
                            />
                          </div>
                          <button
                            type="button"
                            onClick={() => void handleRemove(email)}
                            disabled={isBusy}
                            aria-label={`Remove ${member.name} from ${workspace.name}`}
                            className="rounded-md px-2 py-1 text-xs font-medium text-slate-500 hover:bg-red-50 hover:text-red-700 transition-colors disabled:opacity-60 whitespace-nowrap shrink-0"
                          >
                            Remove
                          </button>
                        </div>
                      ) : (
                        <span
                          className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-xs font-medium whitespace-nowrap shrink-0 ${ROLE_BADGE_CLASS[role]}`}
                        >
                          {role === 'admin' && <Shield className="w-3 h-3" aria-hidden="true" />}
                          {ROLE_LABELS[role]}
                        </span>
                      )}
                    </li>
                  );
                })
              )}
            </ul>
          </div>

          {(workspace.pendingMemberEmails?.length ?? 0) > 0 && (
            <div>
              <h3 className="text-xs font-medium text-slate-500 mb-2">Pending invitations</h3>
              <ul className="divide-y divide-slate-100 rounded-lg border border-amber-200/80 bg-amber-50/30">
                {(workspace.pendingMemberEmails ?? []).map((email) => {
                  const invitee = getDisplayUser(email);
                  const pendingRole = getPendingRole(email);
                  const isBusy = busyEmail === email.toLowerCase();
                  return (
                    <li
                      key={email}
                      className="flex items-center justify-between gap-3 px-3.5 py-2.5"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <AvatarBadge user={invitee} size="md" />
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <p className="text-sm font-medium text-slate-900 truncate">
                              {invitee.name}
                            </p>
                            <span className="rounded border border-amber-200 bg-amber-50 px-1.5 py-0.5 text-[10px] font-semibold text-amber-700 whitespace-nowrap">
                              Pending
                            </span>
                            <span
                              className={`rounded border px-1.5 py-0.5 text-[10px] font-semibold whitespace-nowrap ${ROLE_BADGE_CLASS[pendingRole]}`}
                            >
                              {ROLE_LABELS[pendingRole]}
                            </span>
                          </div>
                          <p className="text-xs text-slate-500 truncate">{invitee.email}</p>
                        </div>
                      </div>
                      {canManage && (
                        <button
                          type="button"
                          onClick={() => void handleRemove(email)}
                          disabled={isBusy}
                          aria-label={`Cancel invite for ${invitee.name}`}
                          className="rounded-md px-2 py-1 text-xs font-medium text-slate-500 hover:bg-red-50 hover:text-red-700 transition-colors disabled:opacity-60 whitespace-nowrap shrink-0"
                        >
                          Cancel
                        </button>
                      )}
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
        </div>

        <div className="flex items-center justify-between gap-3 border-t border-slate-100 bg-slate-50/70 px-6 py-3.5 rounded-b-xl">
          {isOwner && onRequestDeleteWorkspace ? (
            <button
              type="button"
              onClick={() => {
                onClose();
                onRequestDeleteWorkspace();
              }}
              className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium text-red-600 hover:bg-red-50 transition-colors whitespace-nowrap"
            >
              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
              Delete workspace
            </button>
          ) : (
            <span className="text-xs text-slate-500">Owned by {ownerUser.name}</span>
          )}
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 transition-colors whitespace-nowrap"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
