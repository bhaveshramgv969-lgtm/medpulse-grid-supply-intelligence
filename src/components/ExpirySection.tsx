import React, { memo, useMemo } from 'react';
import {
  AlertOctagon,
  ArrowRightLeft,
  CheckCircle2,
  Clock,
} from 'lucide-react';
import { ExpiryAction, ExpiryAssessment } from '../engine/types';

export interface ExpirySectionProps {
  assessments: readonly ExpiryAssessment[];
  selectedFacilityId: string | 'ALL';
}

/**
 * Medicine Expiry Intelligence module quantifying batch-level shelf-life exposure
 * and recommending FEFO redistribution, dispensing prioritization, or quarantine.
 */
export const ExpirySection: React.FC<ExpirySectionProps> = memo(
  ({ assessments, selectedFacilityId }) => {
    const filtered = useMemo(() => {
      if (selectedFacilityId === 'ALL') {
        return assessments;
      }
      return assessments.filter((item) => item.facilityId === selectedFacilityId);
    }, [assessments, selectedFacilityId]);

    const renderActionBadge = (action: ExpiryAction) => {
      switch (action) {
        case ExpiryAction.REDISTRIBUTE_FEFO:
          return (
            <span className="inline-flex items-center gap-1 rounded border border-sky-200 bg-sky-50 px-2 py-0.5 text-xs font-semibold text-sky-900 whitespace-nowrap">
              <ArrowRightLeft className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Redistribute First (FEFO)</span>
            </span>
          );
        case ExpiryAction.PRIORITIZE_DISPENSING:
          return (
            <span className="inline-flex items-center gap-1 rounded border border-amber-200 bg-amber-50 px-2 py-0.5 text-xs font-semibold text-amber-800 whitespace-nowrap">
              <Clock className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Prioritize Dispensing</span>
            </span>
          );
        case ExpiryAction.QUARANTINE_WRITEOFF:
          return (
            <span className="inline-flex items-center gap-1 rounded border border-red-200 bg-red-50 px-2 py-0.5 text-xs font-semibold text-red-800 whitespace-nowrap">
              <AlertOctagon className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Quarantine / Write-Off</span>
            </span>
          );
        default:
          return (
            <span className="inline-flex items-center gap-1 rounded border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-xs font-semibold text-emerald-800 whitespace-nowrap">
              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Monitor Normal</span>
            </span>
          );
      }
    };

    return (
      <section
        aria-labelledby="expiry-heading"
        className="rounded-lg border border-slate-200 bg-white p-5"
      >
        <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <h2 id="expiry-heading" className="text-base font-semibold text-slate-900">
              Medicine Expiry Intelligence (FEFO Lot Audit)
            </h2>
            <p className="text-xs text-slate-500">
              Batch shelf-life exposure ranked against local consumption velocity to prevent avoidable waste.
            </p>
          </div>
          <span className="font-mono text-xs text-slate-500 tabular-nums">
            {filtered.length} active batch(es)
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-slate-600">
                <th scope="col" className="py-2.5 pr-4 font-semibold">
                  Batch Code
                </th>
                <th scope="col" className="py-2.5 pr-4 font-semibold">
                  Facility
                </th>
                <th scope="col" className="py-2.5 pr-4 font-semibold">
                  Medicine
                </th>
                <th scope="col" className="py-2.5 pr-4 text-right font-semibold">
                  Lot Qty
                </th>
                <th scope="col" className="py-2.5 pr-4 text-right font-semibold">
                  Days Left
                </th>
                <th scope="col" className="py-2.5 pr-4 text-right font-semibold">
                  Est. Consumed
                </th>
                <th scope="col" className="py-2.5 pr-4 text-right font-semibold">
                  At-Risk Units
                </th>
                <th scope="col" className="py-2.5 pr-4 text-right font-semibold">
                  Exposure
                </th>
                <th scope="col" className="py-2.5 font-semibold">
                  Recommended Action
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-8 text-center text-slate-500">
                    No batches present for the selected facility.
                  </td>
                </tr>
              ) : (
                filtered.map((item) => (
                  <tr key={item.batchId} className="hover:bg-slate-50/80 transition-colors">
                    <td className="py-2.5 pr-4 font-mono font-semibold text-slate-900 whitespace-nowrap">
                      {item.batchCode}
                    </td>
                    <td className="py-2.5 pr-4 text-slate-700 whitespace-nowrap">
                      {item.facilityName}
                    </td>
                    <td className="py-2.5 pr-4 text-slate-700 whitespace-nowrap">
                      {item.medicineName}
                    </td>
                    <td className="py-2.5 pr-4 text-right font-mono text-slate-900 tabular-nums">
                      {item.quantity}
                    </td>
                    <td className="py-2.5 pr-4 text-right font-mono text-slate-900 tabular-nums">
                      {item.expiryDays}d
                    </td>
                    <td className="py-2.5 pr-4 text-right font-mono text-slate-600 tabular-nums">
                      {item.projectedConsumedBeforeExpiry}
                    </td>
                    <td
                      className={`py-2.5 pr-4 text-right font-mono font-semibold tabular-nums ${
                        item.atRiskUnits > 0 ? 'text-red-700' : 'text-slate-600'
                      }`}
                    >
                      {item.atRiskUnits}
                    </td>
                    <td className="py-2.5 pr-4 text-right font-mono text-slate-900 tabular-nums">
                      ${item.atRiskValueUsd.toLocaleString()}
                    </td>
                    <td className="py-2.5">{renderActionBadge(item.recommendedAction)}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    );
  }
);

ExpirySection.displayName = 'ExpirySection';
