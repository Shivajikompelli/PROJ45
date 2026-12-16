import { AlertTriangle, CheckCircle2 } from 'lucide-react';
import type { LayoffAlert } from '../../types/company';

interface LayoffsTabProps {
  companyName: string;
  hub: string;
  alerts: LayoffAlert[];
}

export function LayoffsTab({ companyName, hub, alerts }: LayoffsTabProps) {
  if (alerts.length === 0) {
    return (
      <div className="rounded-xl border border-emerald-200/80 bg-emerald-50/50 p-4">
        <div className="flex items-start gap-2.5">
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
          <div>
            <h3 className="text-xs font-bold text-emerald-900">No Active Layoff Signals</h3>
            <p className="mt-1 text-xs leading-relaxed text-emerald-800/80">
              No workforce reduction or restructuring alerts reported for {companyName} in {hub}.
              Hiring outlook appears stable.
            </p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <>
      {alerts.map((alert) => (
        <div key={alert.id} className="rounded-xl border border-rose-200 bg-rose-50/50 p-3.5">
          <div className="flex items-center justify-between gap-2">
            <span
              className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide ${
                alert.severity === 'High'
                  ? 'bg-rose-600 text-white'
                  : alert.severity === 'Medium'
                    ? 'bg-rose-100 text-rose-800'
                    : 'bg-amber-100 text-amber-800'
              }`}
            >
              <AlertTriangle className="h-3 w-3" />
              {alert.severity} Severity
            </span>
            <span className="font-mono-data text-[11px] font-medium text-slate-500">
              {alert.date}
            </span>
          </div>

          <h3 className="mt-2 text-xs font-bold text-slate-900">
            Affected: {alert.affectedUnits}
          </h3>
          <p className="mt-0.5 font-mono-data text-[11px] font-semibold text-rose-700">
            Est. Impact: {alert.estimatedImpact}
          </p>
          <p className="mt-2 text-xs leading-relaxed text-slate-700">{alert.summary}</p>
          <p className="mt-2.5 text-[10px] font-medium text-slate-400">Source: {alert.source}</p>
        </div>
      ))}
    </>
  );
}
