import { useEffect, useRef } from 'react';
import { ExternalLink, Sparkles } from 'lucide-react';
import {
  incrementSponsorMetric,
  trackActivityEvent,
  type SponsoredSlot,
} from '../../lib/authService';

interface NativeAdCardProps {
  slot: SponsoredSlot | null;
  userId?: string | null;
  careerStatus?: string | null;
  companyId?: string;
  city?: string;
}

/**
 * Modular, non-intrusive contextual sponsor / affiliate card.
 * Intentionally does NOT inject third-party AdSense <script> tags so SPA/map views
 * remain policy-safe; AdSense can be toggled later on static SEO pages.
 */
export function NativeAdCard({
  slot,
  userId,
  careerStatus,
  companyId,
  city,
}: NativeAdCardProps) {
  const trackedRef = useRef<string | null>(null);

  useEffect(() => {
    if (!slot) return;
    const key = `${slot.id}:${companyId ?? 'panel'}`;
    if (trackedRef.current === key) return;
    trackedRef.current = key;

    // Safely increment DB impression counter for UUID sponsored_slots rows
    if (!slot.isFallback) {
      incrementSponsorMetric(slot.id, 'impression');
    }
  }, [slot, companyId]);

  if (!slot) return null;

  const isAffiliate = /linksredirect\.com|cuelinks/i.test(slot.targetUrl || '');

  return (
    <div className="rounded-xl border border-indigo-200/80 bg-gradient-to-br from-indigo-50/80 via-white to-sky-50/70 p-3.5 shadow-2xs">
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1 rounded-md bg-indigo-100/90 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-indigo-700">
          <Sparkles className="h-2.5 w-2.5" />
          {isAffiliate ? 'Sponsored · Affiliate' : 'Sponsored'}
        </span>
        <span className="text-[10px] font-medium text-slate-400">{slot.sponsorName}</span>
      </div>

      <h4 className="mt-2 text-xs font-extrabold text-slate-900 leading-snug">
        {slot.headline}
      </h4>
      <p className="mt-1 text-[11px] leading-relaxed text-slate-600">{slot.description}</p>

      <div className="mt-2.5 flex items-center justify-between gap-2">
        <span className="text-[10px] text-slate-400">
          {isAffiliate
            ? 'Affiliate link · We may earn a commission at no extra cost.'
            : 'Partner placement'}
        </span>
        <a
          href={slot.targetUrl}
          target="_blank"
          rel="sponsored noopener noreferrer"
          onClick={() => {
            if (!slot.isFallback) {
              incrementSponsorMetric(slot.id, 'click');
            }
            trackActivityEvent({
              userId,
              eventType: 'ad_click',
              companyId,
              targetLabel: slot.sponsorName,
              city,
              careerStatus,
            });
          }}
          className="shrink-0 inline-flex items-center gap-1 rounded-lg bg-indigo-700 px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-indigo-800 transition-colors"
        >
          <span>{slot.ctaText}</span>
          <ExternalLink className="h-3 w-3" />
        </a>
      </div>
    </div>
  );
}
