import {
  Calendar,
  CheckCircle2,
  Clock,
  ExternalLink,
  Globe,
  MapPin,
  Trophy,
  X,
} from 'lucide-react';
import type { SponsoredSlot } from '../../lib/authService';
import type { HackathonEvent } from '../../types/company';
import { NativeAdCard } from '../monetization/NativeAdCard';

interface HackathonsPanelProps {
  events: HackathonEvent[];
  globalOnlineOnly: boolean;
  cityLabel: string;
  sponsoredSlot?: SponsoredSlot | null;
  userId?: string | null;
  careerStatus?: string | null;
  onToggleGlobalOnline: () => void;
  onClose: () => void;
}

export function formatDeadlineCountdown(
  registrationDeadline?: string,
  fallbackLabel?: string
): { text: string; urgent: boolean } {
  if (registrationDeadline) {
    const ms = Date.parse(registrationDeadline) - Date.now();
    if (!Number.isNaN(ms)) {
      if (ms <= 0) return { text: 'Closed', urgent: true };
      const hours = Math.floor(ms / (1000 * 60 * 60));
      const days = Math.floor(hours / 24);
      if (days === 0) return { text: `${Math.max(hours, 1)}h left`, urgent: true };
      if (days <= 5) return { text: `${days}d left`, urgent: true };
      return { text: `${days}d left`, urgent: false };
    }
  }
  return { text: fallbackLabel || 'Open Now', urgent: false };
}

export function HackathonsPanel({
  events,
  globalOnlineOnly,
  cityLabel,
  sponsoredSlot = null,
  userId = null,
  careerStatus = null,
  onToggleGlobalOnline,
  onClose,
}: HackathonsPanelProps) {
  const visibleEvents = globalOnlineOnly
    ? events.filter((e) => e.isOnline || e.format === 'Virtual')
    : events;

  const onlineCount = events.filter((e) => e.isOnline || e.format === 'Virtual').length;

  return (
    <aside
      id="hackathons-feed-drawer"
      aria-label="Global and City Hackathons"
      className="fixed bottom-0 left-0 right-0 z-30 h-[82dvh] w-full md:top-3.5 md:bottom-3.5 md:left-auto md:right-3.5 md:h-auto md:w-[416px]"
    >
      <div className="bento-surface flex h-full flex-col overflow-hidden rounded-t-3xl md:rounded-2xl">
        <div className="flex justify-center pt-2.5 pb-0.5 md:hidden">
          <div className="h-1 w-10 rounded-full bg-slate-300" />
        </div>
        {/* Header */}
        <div className="border-b border-slate-200/80 px-4 pt-3 pb-3.5 md:px-5 md:pt-4">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-600 text-white shadow-xs">
                <Trophy className="h-4 w-4" />
              </div>
              <div>
                <h2 className="text-sm font-extrabold tracking-tight text-slate-900">
                  Live Hackathons &amp; Challenges
                </h2>
                <p className="text-[11px] font-medium text-slate-500">
                  {globalOnlineOnly ? 'Global Online' : `${cityLabel} + Global Online`} ·{' '}
                  <span className="font-mono-data font-semibold text-slate-700">
                    {visibleEvents.length}
                  </span>{' '}
                  open
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close hackathons panel"
              className="rounded-xl p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="mt-3 flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                if (globalOnlineOnly) onToggleGlobalOnline();
              }}
              className={`rounded-xl px-3 py-1 text-xs font-semibold transition-all cursor-pointer ${
                !globalOnlineOnly
                  ? 'bg-slate-900 text-white'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200/80'
              }`}
            >
              All ({events.length})
            </button>
            <button
              type="button"
              onClick={() => {
                if (!globalOnlineOnly) onToggleGlobalOnline();
              }}
              className={`inline-flex items-center gap-1 rounded-xl px-3 py-1 text-xs font-semibold transition-all cursor-pointer ${
                globalOnlineOnly
                  ? 'bg-indigo-700 text-white'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200/80'
              }`}
            >
              <Globe className="h-3 w-3" />
              Global Online ({onlineCount})
            </button>
          </div>
        </div>

        {/* Event Cards */}
        <div className="drawer-scroll flex-1 overflow-y-auto px-4 py-3.5 space-y-3">
          {visibleEvents.length === 0 ? (
            <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-5 text-center text-xs text-slate-500">
              No active hackathons match this filter right now.
            </div>
          ) : (
            visibleEvents.map((ev) => {
              const countdown = formatDeadlineCountdown(ev.registrationDeadline, ev.deadline);
              const isOnline = ev.isOnline || ev.format === 'Virtual';
              return (
                <div
                  key={ev.id}
                  className="rounded-xl border border-amber-200/80 bg-amber-50/35 p-3.5 shadow-2xs transition-colors hover:border-amber-300"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="rounded-md bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-800">
                          {ev.eventType || 'Open Hackathon'}
                        </span>
                        <span
                          className={`inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] font-semibold ${
                            isOnline
                              ? 'bg-indigo-50 text-indigo-700'
                              : 'bg-slate-100 text-slate-700'
                          }`}
                        >
                          {isOnline ? <Globe className="h-2.5 w-2.5" /> : <MapPin className="h-2.5 w-2.5" />}
                          {isOnline ? 'Global Online' : ev.hostCity || 'In-Person'}
                        </span>
                      </div>
                      <h3 className="mt-1.5 text-sm font-bold text-slate-900 leading-snug">
                        {ev.name}
                      </h3>
                      {ev.organizationName && (
                        <p className="text-[11px] font-medium text-slate-500">
                          by {ev.organizationName}
                        </p>
                      )}
                    </div>

                    <span
                      className={`inline-flex shrink-0 items-center gap-1 rounded-md px-2 py-0.5 font-mono-data text-[10px] font-bold ${
                        countdown.urgent
                          ? 'bg-rose-100 text-rose-700'
                          : 'bg-emerald-50 text-emerald-700'
                      }`}
                    >
                      <Clock className="h-3 w-3" />
                      {countdown.text}
                    </span>
                  </div>

                  <p className="mt-2 font-mono-data text-xs font-semibold text-amber-900">
                    {ev.prizePool}
                  </p>

                  <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[11px] text-slate-600">
                    <span className="inline-flex items-center gap-1">
                      <Calendar className="h-3 w-3 text-slate-400" />
                      {ev.deadline}
                    </span>
                    {ev.sourceList && ev.sourceList.length > 0 && (
                      <span className="rounded bg-white/80 px-1.5 py-0.5 font-mono-data text-[10px] font-semibold text-slate-600 border border-slate-200/70">
                        {ev.sourceList.join(' + ')}
                      </span>
                    )}
                  </div>

                  {ev.hiringTrack && (
                    <div className="mt-2 inline-flex items-center gap-1 rounded-md bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700">
                      <CheckCircle2 className="h-3 w-3" />
                      Direct Hiring / PPI Track
                    </div>
                  )}

                  <div className="mt-2.5 flex justify-end border-t border-amber-200/60 pt-2">
                    <a
                      href={ev.registerUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-xs font-semibold text-amber-800 hover:text-amber-950"
                    >
                      Register Now
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  </div>
                </div>
              );
            })
          )}
          <NativeAdCard
            slot={sponsoredSlot}
            userId={userId}
            careerStatus={careerStatus}
            city={cityLabel}
          />
        </div>
      </div>
    </aside>
  );
}
