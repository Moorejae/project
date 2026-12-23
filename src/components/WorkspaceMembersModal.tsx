import { FormEvent, useEffect, useState } from 'react';
import {
  AlertCircle,
  Crown,
  MailPlus,
  Trash2,
  UserCheck,
  UserPlus,
  X,
} from 'lucide-react';
import { User, Workspace } from '../types/document';
import { getDisplayUser } from '../services/documentService';
import { validateShareEmail } from '../utils/markdown';
import { AvatarBadge } from './AvatarBadge';

interface WorkspaceMembersModalProps {
  isOpen: boolean;
  workspace: Workspace;
  activeUser: User;
  allUsers: User[];
  onClose: () => void;
  onAddMember: (email: string) => Promise<void>;
  onRemoveMember: (email: string) => Promise<void>;
  onRequestDeleteWorkspace?: () => void;
}

export function WorkspaceMembersModal({
  isOpen,
  workspace,
  activeUser,
  allUsers,
  onClose,
  onAddMember,
  onRemoveMember,
  onRequestDeleteWorkspace,
}: WorkspaceMembersModalProps) {
  const [emailInput, setEmailInput] = useState('');
  const [emailError, setEmailError] = useState<string | null>(null);
  const [busyEmail, setBusyEmail] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) {
      setEmailInput('');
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

  const isOwner = workspace.ownerEmail.toLowerCase() === activeUser.email.toLowerCase();
  const ownerUser = getDisplayUser(workspace.ownerEmail);
  const memberEmailsLower = workspace.memberEmails.map((m) => m.toLowerCase());
  const pendingEmailsLower = (workspace.pendingMemberEmails ?? []).map((m) => m.toLowerCase());
  const invitableSeeded = allUsers.filter(
    (u) => u.email.toLowerCase() !== workspace.ownerEmail.toLowerCase()
  );
  const memberCount = 1 + workspace.memberEmails.length;

  const handleAdd = async (email: string) => {
    setEmailError(null);
    setBusyEmail(email.toLowerCase());
    try {
      await onAddMember(email);
    } catch (err) {
      setEmailError(err instanceof Error ? err.message : 'Unable to invite teammate.');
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
    await handleAdd(validation.normalized);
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
              Manage workspace members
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

          {invitableSeeded.length > 0 && (
            <div>
              <h3 className="text-xs font-medium text-slate-500 mb-2">Team directory</h3>
              <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200 bg-white">
                {invitableSeeded.map((user) => {
                  const lowerEmail = user.email.toLowerCase();
                  const isMember = memberEmailsLower.includes(lowerEmail);
                  const isPending = pendingEmailsLower.includes(lowerEmail);
                  const isBusy = busyEmail === lowerEmail;
                  return (
                    <li
                      key={user.email}
                      className="flex items-center justify-between gap-3 px-3.5 py-2.5"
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
                      {isMember ? (
                        isOwner ? (
                          <button
                            key="ws-remove"
                            type="button"
                            onClick={() => void handleRemove(user.email)}
                            disabled={isBusy}
                            aria-label={`Remove ${user.name} from workspace`}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:border-red-200 hover:bg-red-50 hover:text-red-700 transition-colors disabled:opacity-60 whitespace-nowrap shrink-0"
                          >
                            <UserCheck className="w-3.5 h-3.5 text-emerald-600" aria-hidden="true" />
                            {isBusy ? 'Removing...' : 'Remove'}
                          </button>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded-md border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-700 whitespace-nowrap shrink-0">
                            <UserCheck className="w-3.5 h-3.5" aria-hidden="true" />
                            Member
                          </span>
                        )
                      ) : isPending ? (
                        isOwner ? (
                          <button
                            key="ws-cancel-invite"
                            type="button"
                            onClick={() => void handleRemove(user.email)}
                            disabled={isBusy}
                            aria-label={`Cancel invite for ${user.name}`}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs font-medium text-amber-800 hover:border-red-200 hover:bg-red-50 hover:text-red-700 transition-colors disabled:opacity-60 whitespace-nowrap shrink-0"
                          >
                            {isBusy ? 'Canceling...' : 'Pending · Cancel'}
                          </button>
                        ) : (
                          <span className="inline-flex items-center rounded-md border border-amber-200 bg-amber-50 px-2.5 py-1 text-xs font-medium text-amber-700 whitespace-nowrap shrink-0">
                            Pending
                          </span>
                        )
                      ) : (
                        <button
                          key="ws-invite"
                          type="button"
                          onClick={() => void handleAdd(user.email)}
                          disabled={isBusy}
                          aria-label={`Invite ${user.name} to workspace`}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-xs font-medium text-indigo-700 hover:bg-indigo-100 transition-colors disabled:opacity-60 whitespace-nowrap shrink-0"
                        >
                          <UserPlus className="w-3.5 h-3.5" aria-hidden="true" />
                          {isBusy ? 'Inviting...' : 'Invite'}
                        </button>
                      )}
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
                  No other members yet. Invite teammates so they can view, edit, and import files here.
                </li>
              ) : (
                workspace.memberEmails.map((email) => {
                  const member = getDisplayUser(email);
                  const isBusy = busyEmail === email.toLowerCase();
                  return (
                    <li
                      key={email}
                      className="flex items-center justify-between gap-3 px-3.5 py-2.5"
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
                      {isOwner ? (
                        <button
                          type="button"
                          onClick={() => void handleRemove(email)}
                          disabled={isBusy}
                          aria-label={`Remove ${member.name} from ${workspace.name}`}
                          className="rounded-md px-2 py-1 text-xs font-medium text-slate-500 hover:bg-red-50 hover:text-red-700 transition-colors disabled:opacity-60 whitespace-nowrap shrink-0"
                        >
                          Remove
                        </button>
                      ) : (
                        <span className="text-xs font-medium text-slate-500 whitespace-nowrap shrink-0">
                          Contributor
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
                  const isBusy = busyEmail === email.toLowerCase();
                  return (
                    <li
                      key={email}
                      className="flex items-center justify-between gap-3 px-3.5 py-2.5"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <AvatarBadge user={invitee} size="md" />
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <p className="text-sm font-medium text-slate-900 truncate">
                              {invitee.name}
                            </p>
                            <span className="rounded border border-amber-200 bg-amber-50 px-1.5 py-0.5 text-[10px] font-semibold text-amber-700 whitespace-nowrap">
                              Pending
                            </span>
                          </div>
                          <p className="text-xs text-slate-500 truncate">{invitee.email}</p>
                        </div>
                      </div>
                      {isOwner && (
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
            <span className="text-xs text-slate-500">
              Owned by {ownerUser.name}
            </span>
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
