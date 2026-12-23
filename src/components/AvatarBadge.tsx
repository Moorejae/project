import { AvatarColor, User } from '../types/document';

interface AvatarBadgeProps {
  user: Pick<User, 'initials' | 'color' | 'name'>;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  className?: string;
}

const COLOR_STYLES: Record<AvatarColor, string> = {
  indigo: 'bg-indigo-600 text-white ring-indigo-700/10',
  emerald: 'bg-emerald-600 text-white ring-emerald-700/10',
  amber: 'bg-amber-500 text-white ring-amber-600/15',
  slate: 'bg-slate-600 text-white ring-slate-700/10',
};

const SIZE_STYLES = {
  xs: 'w-5 h-5 text-[10px]',
  sm: 'w-6 h-6 text-[10px]',
  md: 'w-8 h-8 text-xs',
  lg: 'w-9 h-9 text-xs',
};

export function AvatarBadge({ user, size = 'md', className = '' }: AvatarBadgeProps) {
  return (
    <span
      title={user.name}
      aria-hidden="true"
      className={`inline-flex shrink-0 items-center justify-center rounded-full font-semibold tracking-tight ring-1 ring-inset select-none ${COLOR_STYLES[user.color]} ${SIZE_STYLES[size]} ${className}`}
    >
      {user.initials}
    </span>
  );
}
