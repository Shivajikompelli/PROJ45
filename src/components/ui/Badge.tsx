import type { ReactNode } from 'react';

type BadgeTone = 'slate' | 'blue' | 'emerald' | 'amber' | 'rose' | 'indigo' | 'sky';

const TONE_CLASSES: Record<BadgeTone, string> = {
  slate: 'bg-slate-100 text-slate-600',
  blue: 'bg-blue-50 text-blue-700',
  emerald: 'bg-emerald-50 text-emerald-700',
  amber: 'bg-amber-50 text-amber-700',
  rose: 'bg-rose-50 text-rose-700',
  indigo: 'bg-indigo-50 text-indigo-700',
  sky: 'bg-sky-50 text-sky-700',
};

interface BadgeProps {
  tone?: BadgeTone;
  uppercase?: boolean;
  children: ReactNode;
  className?: string;
}

export function Badge({
  tone = 'slate',
  uppercase = false,
  children,
  className = '',
}: BadgeProps) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[10px] font-semibold ${
        uppercase ? 'font-bold uppercase tracking-wide' : ''
      } ${TONE_CLASSES[tone]} ${className}`}
    >
      {children}
    </span>
  );
}
