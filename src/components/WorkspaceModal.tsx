import { FormEvent, useEffect, useRef, useState } from 'react';
import { AlertCircle, Check, FolderKanban, X } from 'lucide-react';
import { User, WorkspaceRole } from '../types/document';
import { AvatarBadge } from './AvatarBadge';

interface WorkspaceModalProps {
  isOpen: boolean;
  activeUser: User;
  allUsers: User[];
  isCreating?: boolean;
  onClose: () => void;
  onCreate: (input: {
    name: string;
    description: string;
    memberEmails: string[];
    memberRoles: Record<string, WorkspaceRole>;
  }) => Promise<void>;
}

export function WorkspaceModal({
  isOpen,
  activeUser,
  allUsers,
  isCreating = false,
  onClose,
  onCreate,
}: WorkspaceModalProps) {
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [selectedEmails, setSelectedEmails] = useState<string[]>([]);
  const [selectedRoles, setSelectedRoles] = useState<Record<string, WorkspaceRole>>({});
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!isOpen) {
      setName('');
      setDescription('');
      setSelectedEmails([]);
      setSelectedRoles({});
      setError(null);
      return;
    }

    const focusTimer = window.setTimeout(() => inputRef.current?.focus(), 20);
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isCreating) onClose();
    };
    window.document.addEventListener('keydown', handleKey);
    return () => {
      window.clearTimeout(focusTimer);
      window.document.removeEventListener('keydown', handleKey);
    };
  }, [isOpen, isCreating, onClose]);

  if (!isOpen) return null;

  const invitableUsers = allUsers.filter(
    (u) => u.email.toLowerCase() !== activeUser.email.toLowerCase()
  );

  const toggleMember = (email: string) => {
    const normalized = email.toLowerCase();
    setSelectedEmails((prev) =>
      prev.includes(normalized) ? prev.filter((e) => e !== normalized) : [...prev, normalized]
    );
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) {
      setError('Workspace name cannot be empty.');
      return;
    }
    if (trimmed.length > 80) {
      setError('Workspace name must be 80 characters or fewer.');
      return;
    }
    setError(null);
    try {
      const memberRoles: Record<string, WorkspaceRole> = {};
      for (const email of selectedEmails) {
        memberRoles[email] = selectedRoles[email] ?? 'editor';
      }
      await onCreate({
        name: trimmed,
        description: description.trim(),
        memberEmails: selectedEmails,
        memberRoles,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create workspace.');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/35 backdrop-blur-[2px] p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget && !isCreating) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="create-workspace-title"
        className="animate-modal-in w-full max-w-lg rounded-xl border border-slate-200 bg-white shadow-xl shadow-slate-900/10"
      >
        <div className="flex items-start justify-between gap-4 px-6 pt-5 pb-4 border-b border-slate-100">
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-indigo-100 bg-indigo-50 text-indigo-600">
              <FolderKanban className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 id="create-workspace-title" className="text-base font-semibold text-slate-900">
                Create workspace
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                All documents added here are shared with members based on their assigned role.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isCreating}
            aria-label="Close create workspace dialog"
            className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} noValidate>
          <div className="px-6 py-5 space-y-4">
            <div>
              <label
                htmlFor="workspace-name-input"
                className="block text-xs font-medium text-slate-700 mb-1.5"
              >
                Workspace name
              </label>
              <input
                ref={inputRef}
                id="workspace-name-input"
                type="text"
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  if (error) setError(null);
                }}
                placeholder="e.g. Design Systems, Q2 Launch"
                aria-invalid={Boolean(error)}
                className={`w-full rounded-lg border px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 ${
                  error
                    ? 'border-red-300 bg-red-50/40 focus:border-red-500 focus:ring-red-500/20'
                    : 'border-slate-200 bg-white focus:border-indigo-500 focus:ring-indigo-500/20'
                }`}
              />
              {error && (
                <p role="alert" className="mt-1.5 flex items-center gap-1.5 text-xs text-red-600">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>{error}</span>
                </p>
              )}
            </div>

            <div>
              <label
                htmlFor="workspace-description-input"
                className="block text-xs font-medium text-slate-700 mb-1.5"
              >
                Description <span className="font-normal text-slate-400">(optional)</span>
              </label>
              <textarea
                id="workspace-description-input"
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Briefly describe what documents belong in this workspace..."
                className="w-full resize-none rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              />
            </div>

            {invitableUsers.length > 0 && (
              <div>
                <p className="text-xs font-medium text-slate-700 mb-1.5">
                  Invite teammates <span className="font-normal text-slate-400">(optional)</span>
                </p>
                <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200 bg-white">
                  {invitableUsers.map((user) => {
                    const lowerEmail = user.email.toLowerCase();
                    const checked = selectedEmails.includes(lowerEmail);
                    const assignedRole: WorkspaceRole = selectedRoles[lowerEmail] ?? 'editor';
                    return (
                      <li
                        key={user.email}
                        className="flex items-center justify-between gap-2 px-3.5 py-2.5 hover:bg-slate-50/70 transition-colors"
                      >
                        <button
                          type="button"
                          onClick={() => toggleMember(user.email)}
                          aria-pressed={checked}
                          className="flex flex-1 items-center gap-2.5 min-w-0 text-left"
                        >
                          <span
                            className={`flex h-4.5 w-4.5 shrink-0 items-center justify-center rounded border transition-colors ${
                              checked
                                ? 'border-indigo-600 bg-indigo-600 text-white'
                                : 'border-slate-300 bg-white'
                            }`}
                          >
                            {checked && <Check className="w-3 h-3" aria-hidden="true" />}
                          </span>
                          <AvatarBadge user={user} size="sm" />
                          <div className="min-w-0">
                            <p className="text-sm font-medium text-slate-900 truncate">
                              {user.name}
                            </p>
                            <p className="text-xs text-slate-500 truncate">{user.email}</p>
                          </div>
                        </button>
                        {checked && (
                          <select
                            aria-label={`Role for ${user.name}`}
                            value={assignedRole}
                            onChange={(e) =>
                              setSelectedRoles((prev) => ({
                                ...prev,
                                [lowerEmail]: e.target.value as WorkspaceRole,
                              }))
                            }
                            className="h-8 rounded-md border border-slate-200 bg-white px-2 text-xs font-medium text-slate-700 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 shrink-0"
                          >
                            <option value="admin">Admin</option>
                            <option value="editor">Editor</option>
                            <option value="viewer">Viewer</option>
                          </select>
                        )}
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}
          </div>

          <div className="flex items-center justify-end gap-2.5 border-t border-slate-100 bg-slate-50/70 px-6 py-3.5 rounded-b-xl">
            <button
              type="button"
              onClick={onClose}
              disabled={isCreating}
              className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isCreating}
              className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 transition-colors disabled:opacity-60 whitespace-nowrap"
            >
              {isCreating ? 'Creating...' : 'Create workspace'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
