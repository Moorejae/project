import { FormEvent, useEffect, useState } from 'react';
import {
  AlertCircle,
  ChevronDown,
  Crown,
  Eye,
  FolderKanban,
  Globe,
  Lock,
  MailPlus,
  Trash2,
  UserCheck,
  UserPlus,
  X,
} from 'lucide-react';
import { Document, SharePermission, User, Workspace } from '../types/document';
import { getDisplayUser, getUserDocumentPermission } from '../services/documentService';
import { formatRelativeTimestamp, validateShareEmail } from '../utils/markdown';
import { AvatarBadge } from './AvatarBadge';

interface ShareModalProps {
  isOpen: boolean;
  document: Document;
  workspace?: Workspace;
  activeUser: User;
  allUsers: User[];
  onClose: () => void;
  onGrantShare: (targetEmail: string, permission: SharePermission) => Promise<void>;
  onUpdateSharePermission: (targetEmail: string, permission: SharePermission) => Promise<void>;
  onRevokeShare: (targetEmail: string) => Promise<void>;
  onRequestDelete?: () => void;
}

export function ShareModal({
  isOpen,
  document: doc,
  workspace,
  activeUser,
  allUsers,
  onClose,
  onGrantShare,
  onUpdateSharePermission,
  onRevokeShare,
  onRequestDelete,
}: ShareModalProps) {
  const [emailInput, setEmailInput] = useState('');
  const [invitePermission, setInvitePermission] = useState<SharePermission>('edit');
  const [memberPermissions, setMemberPermissions] = useState<Record<string, SharePermission>>({});
  const [emailError, setEmailError] = useState<string | null>(null);
  const [busyEmail, setBusyEmail] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) {
      setEmailInput('');
      setInvitePermission('edit');
      setMemberPermissions({});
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

  const isOwner = doc.ownerEmail.toLowerCase() === activeUser.email.toLowerCase();
  const activeUserPermission = getUserDocumentPermission(doc, activeUser.email, workspace);
  const ownerUser = getDisplayUser(doc.ownerEmail);
  const sharedEmails = doc.shares.map((s) => s.email.toLowerCase());
  const shareableSeededUsers = allUsers.filter(
    (u) => u.email.toLowerCase() !== doc.ownerEmail.toLowerCase()
  );

  const handleGrant = async (email: string, permission: SharePermission) => {
    setEmailError(null);
    setBusyEmail(email.toLowerCase());
    try {
      await onGrantShare(email, permission);
    } catch (err) {
      setEmailError(err instanceof Error ? err.message : 'Unable to share document.');
    } finally {
      setBusyEmail(null);
    }
  };

  const handlePermissionChange = async (email: string, permission: SharePermission) => {
    setEmailError(null);
    setBusyEmail(email.toLowerCase());
    try {
      await onUpdateSharePermission(email, permission);
    } catch (err) {
      setEmailError(err instanceof Error ? err.message : 'Unable to update access level.');
    } finally {
      setBusyEmail(null);
    }
  };

  const handleRevoke = async (email: string) => {
    setEmailError(null);
    setBusyEmail(email.toLowerCase());
    try {
      await onRevokeShare(email);
    } catch (err) {
      setEmailError(err instanceof Error ? err.message : 'Unable to revoke access.');
    } finally {
      setBusyEmail(null);
    }
  };

  const handleInviteSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (!isOwner) return;

    const validation = validateShareEmail(emailInput, doc.ownerEmail, sharedEmails);
    if (!validation.valid) {
      setEmailError(validation.error || 'Invalid email address.');
      return;
    }

    await handleGrant(validation.normalized, invitePermission);
    setEmailInput('');
  };

  const activeShares = doc.shares.filter((s) => (s.status ?? 'accepted') === 'accepted');
  const participantCount = 1 + activeShares.length;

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
        aria-labelledby="share-modal-title"
        className="animate-modal-in w-full max-w-xl rounded-xl border border-slate-200 bg-white shadow-xl shadow-slate-900/10"
      >
        <div className="flex items-start justify-between gap-4 px-6 pt-5 pb-4 border-b border-slate-100">
          <div className="min-w-0">
            <h2 id="share-modal-title" className="text-base font-semibold text-slate-900">
              Share document
            </h2>
            <p className="mt-1 text-xs text-slate-500 truncate">
              {doc.title} · {participantCount} {participantCount === 1 ? 'person' : 'people'} with access
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close share dialog"
            className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-6 py-5 space-y-5 max-h-[70vh] overflow-y-auto">
          {!isOwner && (
            <div className="flex items-start gap-2.5 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-600">
              {activeUserPermission === 'view' ? (
                <Eye className="w-4 h-4 shrink-0 text-slate-500 mt-0.5" aria-hidden="true" />
              ) : (
                <Lock className="w-4 h-4 shrink-0 text-slate-500 mt-0.5" aria-hidden="true" />
              )}
              <p className="leading-relaxed">
                {activeUserPermission === 'view'
                  ? 'You have view-only access to this document.'
                  : workspace
                    ? `You can edit as a member of ${workspace.name}.`
                    : 'You are editing as a shared collaborator.'}{' '}
                Only <span className="font-medium text-slate-900">{ownerUser.name}</span> can
                change permissions or delete this document.
              </p>
            </div>
          )}

          {workspace && (
            <div className="flex items-start gap-2.5 rounded-lg border border-indigo-200 bg-indigo-50/60 px-3.5 py-2.5 text-xs text-indigo-800">
              <FolderKanban className="w-4 h-4 shrink-0 text-indigo-600 mt-0.5" aria-hidden="true" />
              <p className="leading-relaxed">
                Inside <span className="font-semibold">{workspace.name}</span> — access follows each
                member&apos;s workspace role (Owner, Admin, Editor, or Viewer).
              </p>
            </div>
          )}

          {doc.visibility === 'public' && (
            <div className="flex items-start gap-2.5 rounded-lg border border-emerald-200 bg-emerald-50/60 px-3.5 py-2.5 text-xs text-emerald-800">
              <Globe className="w-4 h-4 shrink-0 text-emerald-600 mt-0.5" aria-hidden="true" />
              <p className="leading-relaxed">
                This document is <span className="font-semibold">Public</span> — anyone in Ajaia Docs
                can view it. Change visibility from the document menu on the dashboard.
              </p>
            </div>
          )}

          {isOwner && (
            <form onSubmit={handleInviteSubmit} noValidate>
              <label
                htmlFor="share-email-input"
                className="block text-xs font-medium text-slate-700 mb-1.5"
              >
                Invite by email
              </label>
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  id="share-email-input"
                  type="email"
                  value={emailInput}
                  onChange={(e) => {
                    setEmailInput(e.target.value);
                    if (emailError) setEmailError(null);
                  }}
                  placeholder="colleague@ajaia.test"
                  className="flex-1 min-w-0 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                />
                <div className="flex gap-2 shrink-0">
                  <div className="relative flex items-center">
                    <label htmlFor="invite-permission-select" className="sr-only">
                      Access permission for invited user
                    </label>
                    <select
                      id="invite-permission-select"
                      value={invitePermission}
                      onChange={(e) => setInvitePermission(e.target.value as SharePermission)}
                      className="h-full appearance-none rounded-lg border border-slate-200 bg-white pl-3 pr-7 py-2 text-xs font-medium text-slate-700 hover:border-slate-300 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                    >
                      <option value="edit">Can edit</option>
                      <option value="view">View only</option>
                    </select>
                    <ChevronDown
                      className="pointer-events-none absolute right-2 w-3.5 h-3.5 text-slate-400"
                      aria-hidden="true"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={busyEmail !== null}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 transition-colors disabled:opacity-60 whitespace-nowrap shrink-0"
                  >
                    <MailPlus className="w-4 h-4" aria-hidden="true" />
                    Invite
                  </button>
                </div>
              </div>
              {emailError && (
                <p
                  role="alert"
                  className="mt-2 flex items-center gap-1.5 text-xs text-red-600"
                >
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>{emailError}</span>
                </p>
              )}
            </form>
          )}

          {/* Quick toggle for workspace members (owner only) */}
          {isOwner && shareableSeededUsers.length > 0 && (
            <div>
              <h3 className="text-xs font-medium text-slate-500 mb-2">
                Workspace members
              </h3>
              <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200 bg-white">
                {shareableSeededUsers.map((user) => {
                  const existingShare = doc.shares.find(
                    (s) => s.email.toLowerCase() === user.email.toLowerCase()
                  );
                  const shareStatus = existingShare?.status ?? 'accepted';
                  const hasActiveOrPending =
                    Boolean(existingShare) && shareStatus !== 'declined';
                  const isBusy = busyEmail === user.email.toLowerCase();
                  const selectedPermission: SharePermission =
                    memberPermissions[user.email.toLowerCase()] ?? 'edit';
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
                      {hasActiveOrPending ? (
                        <button
                          key="revoke"
                          type="button"
                          onClick={() => handleRevoke(user.email)}
                          disabled={isBusy}
                          aria-label={
                            shareStatus === 'pending'
                              ? `Cancel invite for ${user.name}`
                              : `Remove access for ${user.name}`
                          }
                          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:border-red-200 hover:bg-red-50 hover:text-red-700 transition-colors disabled:opacity-60 whitespace-nowrap shrink-0"
                        >
                          <UserCheck
                            className={`w-3.5 h-3.5 ${
                              shareStatus === 'pending' ? 'text-amber-500' : 'text-emerald-600'
                            }`}
                            aria-hidden="true"
                          />
                          {isBusy
                            ? 'Removing...'
                            : shareStatus === 'pending'
                              ? 'Pending · Cancel'
                              : 'Remove Access'}
                        </button>
                      ) : (
                        <div className="flex items-center gap-2 shrink-0">
                          <div className="relative flex items-center">
                            <select
                              aria-label={`Permission for ${user.name}`}
                              value={selectedPermission}
                              onChange={(e) =>
                                setMemberPermissions((prev) => ({
                                  ...prev,
                                  [user.email.toLowerCase()]: e.target.value as SharePermission,
                                }))
                              }
                              disabled={isBusy}
                              className="h-8 appearance-none rounded-lg border border-slate-200 bg-white pl-2.5 pr-6 text-xs font-medium text-slate-700 hover:border-slate-300 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                            >
                              <option value="edit">Can edit</option>
                              <option value="view">View only</option>
                            </select>
                            <ChevronDown
                              className="pointer-events-none absolute right-1.5 w-3.5 h-3.5 text-slate-400"
                              aria-hidden="true"
                            />
                          </div>
                          <button
                            key="grant"
                            type="button"
                            onClick={() => handleGrant(user.email, selectedPermission)}
                            disabled={isBusy}
                            aria-label={`Grant access to ${user.name}`}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-xs font-medium text-indigo-700 hover:bg-indigo-100 transition-colors disabled:opacity-60 whitespace-nowrap shrink-0"
                          >
                            <UserPlus className="w-3.5 h-3.5" aria-hidden="true" />
                            {isBusy ? 'Granting...' : 'Grant Access'}
                          </button>
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
            </div>
          )}

          {/* People with current access */}
          <div>
            <h3 className="text-xs font-medium text-slate-500 mb-2">
              People with access
            </h3>
            <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200 bg-white">
              {/* Document Owner */}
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

              {/* Collaborators */}
              {doc.shares.length === 0 ? (
                <li className="px-3.5 py-3 text-xs text-slate-500">
                  Only the owner currently has access to this document.
                </li>
              ) : (
                doc.shares.map((share) => {
                  const collaborator = getDisplayUser(share.email);
                  const isBusy = busyEmail === share.email.toLowerCase();
                  const sharePerm: SharePermission = share.permission === 'view' ? 'view' : 'edit';
                  const shareStatus = share.status ?? 'accepted';
                  return (
                    <li
                      key={share.email}
                      className="flex flex-wrap sm:flex-nowrap items-center justify-between gap-2.5 px-3.5 py-2.5"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <AvatarBadge user={collaborator} size="md" />
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <p className="text-sm font-medium text-slate-900 truncate">
                              {collaborator.name}
                              {collaborator.email.toLowerCase() === activeUser.email.toLowerCase() && (
                                <span className="ml-1.5 text-xs font-normal text-slate-500">(you)</span>
                              )}
                            </p>
                            {shareStatus === 'pending' && (
                              <span className="rounded border border-amber-200 bg-amber-50 px-1.5 py-0.5 text-[10px] font-semibold text-amber-700 whitespace-nowrap">
                                Pending
                              </span>
                            )}
                            {shareStatus === 'declined' && (
                              <span className="rounded border border-slate-200 bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600 whitespace-nowrap">
                                Declined
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-slate-500 truncate">
                            {collaborator.email} ·{' '}
                            {shareStatus === 'pending'
                              ? `Invited ${formatRelativeTimestamp(share.grantedAt)}`
                              : shareStatus === 'declined'
                                ? 'Declined invite'
                                : `Shared ${formatRelativeTimestamp(share.grantedAt)}`}
                          </p>
                        </div>
                      </div>
                      {isOwner ? (
                        <div className="flex items-center gap-2 shrink-0">
                          {shareStatus === 'declined' ? (
                            <button
                              type="button"
                              onClick={() => void handleGrant(share.email, sharePerm)}
                              disabled={isBusy}
                              className="rounded-md border border-indigo-200 bg-indigo-50 px-2.5 py-1 text-xs font-medium text-indigo-700 hover:bg-indigo-100 transition-colors disabled:opacity-60 whitespace-nowrap shrink-0"
                            >
                              Resend
                            </button>
                          ) : (
                            <div className="relative flex items-center">
                              <select
                                aria-label={`Access level for ${collaborator.name}`}
                                value={sharePerm}
                                onChange={(e) =>
                                  void handlePermissionChange(
                                    share.email,
                                    e.target.value as SharePermission
                                  )
                                }
                                disabled={isBusy}
                                className="h-7 appearance-none rounded-md border border-slate-200 bg-white pl-2 pr-6 text-xs font-medium text-slate-700 hover:border-slate-300 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 disabled:opacity-60"
                              >
                                <option value="edit">Can edit</option>
                                <option value="view">View only</option>
                              </select>
                              <ChevronDown
                                className="pointer-events-none absolute right-1.5 w-3 h-3 text-slate-400"
                                aria-hidden="true"
                              />
                            </div>
                          )}
                          <button
                            type="button"
                            onClick={() => handleRevoke(share.email)}
                            disabled={isBusy}
                            aria-label={`Revoke access for ${collaborator.name}`}
                            className="rounded-md px-2 py-1 text-xs font-medium text-slate-500 hover:bg-red-50 hover:text-red-700 transition-colors disabled:opacity-60 whitespace-nowrap shrink-0"
                          >
                            Remove
                          </button>
                        </div>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 whitespace-nowrap shrink-0">
                          {sharePerm === 'view' ? 'View only' : 'Can edit'}
                        </span>
                      )}
                    </li>
                  );
                })
              )}
            </ul>
          </div>
        </div>

        <div className="flex items-center justify-between gap-3 border-t border-slate-100 bg-slate-50/70 px-6 py-3.5 rounded-b-xl">
          {isOwner && onRequestDelete ? (
            <button
              type="button"
              onClick={() => {
                onClose();
                onRequestDelete();
              }}
              className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium text-red-600 hover:bg-red-50 transition-colors whitespace-nowrap"
            >
              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
              Delete document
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
