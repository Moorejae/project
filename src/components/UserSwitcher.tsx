import { useEffect, useRef, useState } from 'react';
import { Check, ChevronDown } from 'lucide-react';
import { User } from '../types/document';
import { AvatarBadge } from './AvatarBadge';

interface UserSwitcherProps {
  users: User[];
  activeUser: User;
  onSelectUser: (user: User) => void;
}

export function UserSwitcher({ users, activeUser, onSelectUser }: UserSwitcherProps) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;

    const handleClickOutside = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  return (
    <div ref={containerRef} className="relative shrink-0">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`Active workspace user: ${activeUser.name}. Click to switch user.`}
        className="flex items-center gap-2.5 rounded-lg border border-slate-200 bg-white pl-1.5 pr-2.5 py-1.5 text-left transition-colors hover:bg-slate-50 hover:border-slate-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40 whitespace-nowrap shrink-0"
      >
        <AvatarBadge user={activeUser} size="sm" />
        <div className="hidden sm:flex flex-col leading-tight min-w-0">
          <span className="text-[13px] font-medium text-slate-900 truncate max-w-[120px]">
            {activeUser.name}
          </span>
          <span className="text-[11px] text-slate-500 truncate max-w-[120px]">
            {activeUser.email}
          </span>
        </div>
        <span className="sm:hidden text-[13px] font-medium text-slate-900">
          {activeUser.name.split(' ')[0]}
        </span>
        <ChevronDown
          className={`w-3.5 h-3.5 text-slate-400 transition-transform duration-150 ${
            open ? 'rotate-180' : ''
          }`}
        />
      </button>

      {open && (
        <div
          role="menu"
          aria-label="Switch active workspace user"
          className="animate-fade-in absolute right-0 top-full mt-2 w-72 rounded-xl border border-slate-200 bg-white p-1.5 shadow-lg shadow-slate-900/8 z-50"
        >
          <div className="px-2.5 pt-1.5 pb-2 border-b border-slate-100">
            <p className="text-[11px] font-medium text-slate-500">
              Active Workspace User
            </p>
          </div>
          <div className="py-1 flex flex-col gap-0.5">
            {users.map((user) => {
              const isActive = user.email === activeUser.email;
              return (
                <button
                  key={user.email}
                  type="button"
                  role="menuitemradio"
                  aria-checked={isActive}
                  onClick={() => {
                    onSelectUser(user);
                    setOpen(false);
                  }}
                  className={`flex items-center gap-3 w-full rounded-lg px-2.5 py-2 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40 ${
                    isActive
                      ? 'bg-slate-50 text-slate-900'
                      : 'text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <AvatarBadge user={user} size="md" />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-medium text-slate-900 truncate">
                        {user.name}
                      </span>
                      {user.role && (
                        <span className="text-[11px] text-slate-400 truncate">
                          {user.role}
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-500 truncate">{user.email}</p>
                  </div>
                  {isActive && (
                    <Check className="w-4 h-4 text-indigo-600 shrink-0" aria-hidden="true" />
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
