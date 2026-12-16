import type { ReactNode } from 'react';
import { X } from 'lucide-react';

interface ModalShellProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  titleBadge?: string;
  icon?: ReactNode;
  iconBgClass?: string;
  maxWidthClass?: string;
  progressPercent?: number;
  children: ReactNode;
}

export function ModalShell({
  isOpen,
  onClose,
  title,
  subtitle,
  titleBadge,
  icon,
  iconBgClass = 'bg-slate-900 text-white',
  maxWidthClass = 'max-w-md',
  progressPercent,
  children,
}: ModalShellProps) {
  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/45 backdrop-blur-xs p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        className={`bento-surface flex max-h-[92dvh] sm:max-h-[90vh] w-full ${maxWidthClass} flex-col overflow-hidden rounded-t-3xl sm:rounded-2xl border border-slate-200 bg-white shadow-2xl`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex justify-center pt-2.5 pb-0.5 sm:hidden">
          <div className="h-1 w-10 rounded-full bg-slate-300" />
        </div>
        <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3.5 sm:px-5 sm:py-4">
          <div className="flex items-center gap-2.5">
            {icon && (
              <div
                className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${iconBgClass}`}
              >
                {icon}
              </div>
            )}
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-sm font-extrabold text-slate-900">{title}</h2>
                {titleBadge && (
                  <span className="rounded-md bg-slate-100 px-2 py-0.5 font-mono-data text-[10px] font-bold text-slate-600">
                    {titleBadge}
                  </span>
                )}
              </div>
              {subtitle && <p className="text-[11px] text-slate-500">{subtitle}</p>}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={`Close ${title}`}
            className="rounded-xl p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {typeof progressPercent === 'number' && (
          <div className="h-1 w-full bg-slate-100">
            <div
              className="h-full bg-blue-700 transition-all duration-300"
              style={{ width: `${progressPercent}%` }}
            />
          </div>
        )}

        {children}
      </div>
    </div>
  );
}
