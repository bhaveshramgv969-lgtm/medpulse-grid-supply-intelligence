import React, { memo, useMemo } from 'react';
import { AlertTriangle, CheckCircle2, Info } from 'lucide-react';
import {
  DecisionInsight,
  RedistributionProposal,
  RiskSeverity,
  TransferStatus,
} from '../engine/types';

export interface DecisionIntelligenceSectionProps {
  insights: readonly DecisionInsight[];
  proposals: readonly RedistributionProposal[];
  onApproveAndExecuteProposal: (proposal: RedistributionProposal) => void;
}

/**
 * Displays structured, explainable AI Decision Intelligence briefings detailing
 * root cause, affected batches, operational trade-offs, and staff steps.
 */
export const DecisionIntelligenceSection: React.FC<
  DecisionIntelligenceSectionProps
> = memo(({ insights, proposals, onApproveAndExecuteProposal }) => {
  const proposalMap = useMemo(() => {
    const map = new Map<string, RedistributionProposal>();
    for (const p of proposals) {
      map.set(p.id, p);
    }
    return map;
  }, [proposals]);

  return (
    <section
      aria-labelledby="decision-intelligence-heading"
      className="rounded-lg border border-slate-200 bg-white p-5"
    >
      <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <h2
            id="decision-intelligence-heading"
            className="text-base font-semibold text-slate-900"
          >
            AI Decision Intelligence &amp; Explainable Briefings
          </h2>
          <p className="text-xs text-slate-500">
            Deterministic root-cause rationale, batch constraints, and authorized clinical actions.
          </p>
        </div>
        <span className="font-mono text-xs text-slate-500 tabular-nums">
          {insights.length} active recommendation(s)
        </span>
      </div>

      {insights.length === 0 ? (
        <div className="rounded-md border border-slate-200 bg-slate-50 p-6 text-center">
          <CheckCircle2
            className="mx-auto mb-2 h-6 w-6 text-emerald-700"
            aria-hidden="true"
          />
          <p className="text-sm font-medium text-slate-900">
            All facilities operating within target safety thresholds.
          </p>
          <p className="mt-1 text-xs text-slate-600">
            No critical stockouts or unmitigated expiry exposures require intervention.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {insights.map((insight) => {
            const linkedProposal = insight.linkedProposalId
              ? proposalMap.get(insight.linkedProposalId)
              : undefined;
            const isCritical = insight.severity === RiskSeverity.CRITICAL;
            const badgeStyle = isCritical
              ? 'border-red-200 bg-red-50 text-red-800'
              : insight.severity === RiskSeverity.WARNING
              ? 'border-amber-200 bg-amber-50 text-amber-800'
              : 'border-sky-200 bg-sky-50 text-sky-800';

            return (
              <article
                key={insight.id}
                aria-label={insight.title}
                className="flex flex-col justify-between rounded-md border border-slate-200 bg-slate-50/60 p-4"
              >
                <div>
                  <div className="mb-2 flex items-start justify-between gap-3">
                    <h3 className="text-sm font-semibold text-slate-900">
                      {insight.title}
                    </h3>
                    <span
                      className={`inline-flex items-center gap-1 rounded border px-2 py-0.5 text-[11px] font-semibold whitespace-nowrap shrink-0 ${badgeStyle}`}
                    >
                      {isCritical ? (
                        <AlertTriangle className="h-3 w-3" aria-hidden="true" />
                      ) : (
                        <Info className="h-3 w-3" aria-hidden="true" />
                      )}
                      <span>{insight.severity}</span>
                    </span>
                  </div>

                  <dl className="space-y-2 text-xs text-slate-700">
                    <div>
                      <dt className="font-semibold text-slate-900">
                        Why Risk Occurs
                      </dt>
                      <dd className="mt-0.5 leading-relaxed">{insight.why}</dd>
                    </div>
                    <div>
                      <dt className="font-semibold text-slate-900">
                        Affected Facilities &amp; Batches
                      </dt>
                      <dd className="mt-0.5 leading-relaxed">{insight.affected}</dd>
                    </div>
                    <div>
                      <dt className="font-semibold text-slate-900">
                        Trade-Offs &amp; Constraints
                      </dt>
                      <dd className="mt-0.5 leading-relaxed">{insight.tradeoffs}</dd>
                    </div>
                    <div>
                      <dt className="font-semibold text-slate-900">
                        Recommended Supply Steps
                      </dt>
                      <dd className="mt-1">
                        <ol className="list-decimal space-y-1 pl-4">
                          {insight.steps.map((step, idx) => (
                            <li key={idx} className="leading-relaxed">
                              {step}
                            </li>
                          ))}
                        </ol>
                      </dd>
                    </div>
                  </dl>
                </div>

                {linkedProposal &&
                  linkedProposal.status !== TransferStatus.EXECUTED && (
                    <div className="mt-4 flex items-center justify-between gap-3 border-t border-slate-200 pt-3">
                      <span className="font-mono text-xs text-slate-600 tabular-nums">
                        {linkedProposal.fromFacilityName} → {linkedProposal.toFacilityName} ·{' '}
                        {linkedProposal.quantity}u
                      </span>
                      <button
                        type="button"
                        onClick={() => onApproveAndExecuteProposal(linkedProposal)}
                        aria-label={`Execute FEFO transfer of ${linkedProposal.quantity} units of ${linkedProposal.medicineName} from ${linkedProposal.fromFacilityName} to ${linkedProposal.toFacilityName}`}
                        className="rounded-md bg-sky-800 px-3 py-1.5 text-xs font-semibold text-white hover:bg-sky-900 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        Execute FEFO Transfer
                      </button>
                    </div>
                  )}
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
});

DecisionIntelligenceSection.displayName = 'DecisionIntelligenceSection';
