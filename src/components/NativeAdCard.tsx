import { useEffect, useRef } from 'react';
import { ExternalLink, Sparkles } from 'lucide-react';
import {
  trackActivityEvent,
  trackSponsorMetric,
  type SponsoredSlot,
} from '../lib/authService';

interface NativeAdCardProps {
  slot: SponsoredSlot | null;
  userId?: string | null;
  careerStage?: string;
  companyId?: string;
  city?: string;
}

export function NativeAdCard({
  slot,
  userId,
  careerStage,
  companyId,
  city,
}: NativeAdCardProps) {
  const trackedRef = useRef<string | null>(null);

  useEffect(() => {
    if (!slot) return;
    const key = `${slot.id}:${companyId ?? 'global'}`;
    if (trackedRef.current === key) return;
    trackedRef.current = key;
    trackSponsorMetric(slot.id, 'impression');
    trackActivityEvent({
      userId,
      eventType: 'ad_impression',
      companyId,
      targetLabel: slot.id,
      city,
      careerStage,
    });
  }, [slot, userId, companyId, city, careerStage]);

  if (!slot) return null;

  return (
    <div className="rounded-xl border border-indigo-200/80 bg-gradient-to-br from-indigo-50/80 via-white to-sky-50/70 p-3.5 shadow-2xs">
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1 rounded-md bg-indigo-100/90 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-indigo-700">
          <Sparkles className="h-2.5 w-2.5" />
          {slot.badgeText}
        </span>
        <span className="text-[10px] font-medium text-slate-400">{slot.sponsorName}</span>
      </div>

      <h4 className="mt-2 text-xs font-extrabold text-slate-900 leading-snug">
        {slot.headline}
      </h4>
      <p className="mt-1 text-[11px] leading-relaxed text-slate-600">{slot.description}</p>

      <div className="mt-2.5 flex justify-end">
        <a
          href={slot.targetUrl}
          target="_blank"
          rel="noreferrer sponsored"
          onClick={() => {
            trackSponsorMetric(slot.id, 'click');
            trackActivityEvent({
              userId,
              eventType: 'ad_click',
              companyId,
              targetLabel: slot.id,
              city,
              careerStage,
            });
          }}
          className="inline-flex items-center gap-1 rounded-lg bg-indigo-700 px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-indigo-800 transition-colors"
        >
          <span>{slot.ctaLabel}</span>
          <ExternalLink className="h-3 w-3" />
        </a>
      </div>
    </div>
  );
}
