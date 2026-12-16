import type { ReactNode } from 'react';
import { Radar } from 'lucide-react';

interface PageHeaderProps {
  onLogoClick: () => void;
  subtitle?: string;
  maxWidthClass?: string;
  rightSlot?: ReactNode;
}

export function PageHeader({
  onLogoClick,
  subtitle = 'Global Hiring Map',
  maxWidthClass = 'max-w-5xl',
  rightSlot,
}: PageHeaderProps) {
  return (
    <header className="sticky top-0 z-20 border-b border-slate-200/80 bg-white/90 backdrop-blur-md">
      <div className={`mx-auto flex ${maxWidthClass} items-center justify-between px-4 py-3`}>
        <button
          type="button"
          onClick={onLogoClick}
          className="flex items-center gap-2 text-left cursor-pointer"
        >
          <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-slate-900 text-white">
            <Radar className="h-4 w-4" />
          </div>
          <div>
            <span className="block text-sm font-extrabold leading-none text-slate-900">
              HireRadar
            </span>
            {subtitle && (
              <span className="text-[11px] font-medium text-slate-500">{subtitle}</span>
            )}
          </div>
        </button>

        {rightSlot}
      </div>
    </header>
  );
}
