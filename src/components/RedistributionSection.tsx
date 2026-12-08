import React, { memo, useMemo, useState } from 'react';
import { ArrowRight, Check, CheckCircle2, History, Truck } from 'lucide-react';
import { APP_CONFIG, INPUT_BOUNDS } from '../config/constants';
import {
  AuditLogEntry,
  RedistributionProposal,
  TransferStatus,
} from '../engine/types';

export interface RedistributionSectionProps {
  proposals: readonly RedistributionProposal[];
  auditLog: readonly AuditLogEntry[];
  selectedFacilityId: string | 'ALL';
  onApproveProposal: (proposal: RedistributionProposal) => void;
  onExecuteTransfer: (proposal: RedistributionProposal, customQty?: number) => void;
}

/**
 * Smart Resource Redistribution workbench with FEFO donor-recipient proposals,
 * safety-stock verification, one-click approve/execute actions, and audit log.
 */
export const RedistributionSection: React.FC<RedistributionSectionProps> = memo(
  ({
    proposals,
    auditLog,
    selectedFacilityId,
    onApproveProposal,
    onExecuteTransfer,
  }) => {
    const [customQuantities, setCustomQuantities] = useState<Record<string, string>>({});

    const filteredProposals = useMemo(() => {
      if (selectedFacilityId === 'ALL') {
        return proposals;
      }
      return proposals.filter(
        (p) =>
          p.fromFacilityId === selectedFacilityId || p.toFacilityId === selectedFacilityId
      );
    }, [proposals, selectedFacilityId]);

    const handleQtyChange = (proposalId: string, raw: string) => {
      setCustomQuantities((prev) => ({ ...prev, [proposalId]: raw }));
    };

    return (
      <section
        id="redistribution"
        aria-labelledby="redistribution-heading"
        className="rounded-lg border border-slate-200 bg-white p-5"
      >
        <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <h2
              id="redistribution-heading"
              className="text-base font-semibold text-slate-900"
            >
              Smart Resource Redistribution (FEFO Donor-Recipient Matching)
            </h2>
            <p className="text-xs text-slate-500">
              Safety-stock-preserving transfers pairing surplus/near-expiry donor lots with urgent deficit clinics.
            </p>
          </div>
          <span className="font-mono text-xs text-slate-500 tabular-nums">
            {filteredProposals.length} transfer proposal(s)
          </span>
        </div>

        {filteredProposals.length === 0 ? (
          <div className="rounded-md border border-slate-200 bg-slate-50 p-6 text-center">
            <CheckCircle2
              className="mx-auto mb-2 h-6 w-6 text-emerald-700"
              aria-hidden="true"
            />
            <p className="text-sm font-medium text-slate-900">
              No pending redistribution transfers required.
            </p>
            <p className="mt-1 text-xs text-slate-600">
              All feasible peer transfers have been executed or network stock is balanced.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-600">
                  <th scope="col" className="py-2.5 pr-4 font-semibold">
                    Route (Donor → Recipient)
                  </th>
                  <th scope="col" className="py-2.5 pr-4 font-semibold">
                    Medicine &amp; FEFO Lot
                  </th>
                  <th scope="col" className="py-2.5 pr-4 text-right font-semibold">
                    Transfer Qty
                  </th>
                  <th scope="col" className="py-2.5 pr-4 text-right font-semibold">
                    Transit
                  </th>
                  <th scope="col" className="py-2.5 pr-4 text-right font-semibold">
                    Donor Post-Cover
                  </th>
                  <th scope="col" className="py-2.5 pr-4 text-right font-semibold">
                    Recipient Impact
                  </th>
                  <th scope="col" className="py-2.5 pr-4 text-right font-semibold">
                    Waste Saved
                  </th>
                  <th scope="col" className="py-2.5 text-right font-semibold">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredProposals.map((proposal) => {
                  const isApproved = proposal.status === TransferStatus.APPROVED;
                  const isExecuted = proposal.status === TransferStatus.EXECUTED;
                  const qtyInput =
                    customQuantities[proposal.id] ?? String(proposal.quantity);

                  return (
                    <tr
                      key={proposal.id}
                      className="hover:bg-slate-50/80 transition-colors"
                    >
                      <td className="py-2.5 pr-4 font-medium text-slate-900 whitespace-nowrap">
                        <span className="inline-flex items-center gap-1.5">
                          <span>{proposal.fromFacilityName}</span>
                          <ArrowRight
                            className="h-3.5 w-3.5 text-slate-400"
                            aria-hidden="true"
                          />
                          <span>{proposal.toFacilityName}</span>
                        </span>
                      </td>
                      <td className="py-2.5 pr-4 whitespace-nowrap">
                        <div className="font-medium text-slate-900">
                          {proposal.medicineName}
                        </div>
                        <div className="font-mono text-[11px] text-slate-500">
                          Lot {proposal.batchCode} · Exp {proposal.batchExpiryDays}d
                        </div>
                      </td>
                      <td className="py-2.5 pr-4 text-right font-mono tabular-nums">
                        <input
                          type="number"
                          min={INPUT_BOUNDS.MIN_TRANSFER_QUANTITY}
                          max={proposal.quantity}
                          value={qtyInput}
                          disabled={isExecuted}
                          onChange={(e) =>
                            handleQtyChange(proposal.id, e.target.value)
                          }
                          aria-label={`Transfer quantity for ${proposal.medicineName} from ${proposal.fromFacilityName} to ${proposal.toFacilityName}`}
                          className="w-16 rounded border border-slate-300 bg-white px-2 py-1 text-right font-mono text-xs text-slate-900 disabled:bg-slate-100"
                        />
                      </td>
                      <td className="py-2.5 pr-4 text-right font-mono text-slate-700 tabular-nums">
                        {proposal.transitDays}d
                      </td>
                      <td className="py-2.5 pr-4 text-right font-mono text-emerald-800 tabular-nums">
                        {proposal.donorPostTransferCoverDays}d
                      </td>
                      <td className="py-2.5 pr-4 text-right font-mono tabular-nums whitespace-nowrap">
                        <span className="text-red-700">
                          {proposal.recipientCoverBeforeDays}d
                        </span>{' '}
                        →{' '}
                        <span className="font-semibold text-emerald-700">
                          {proposal.recipientCoverAfterDays}d
                        </span>
                      </td>
                      <td className="py-2.5 pr-4 text-right font-mono text-slate-900 tabular-nums">
                        {proposal.wastePreventedUnits}u
                      </td>
                      <td className="py-2.5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center justify-end gap-2">
                          {!isApproved && !isExecuted && (
                            <button
                              type="button"
                              onClick={() => onApproveProposal(proposal)}
                              aria-label={`Approve transfer proposal of ${proposal.quantity} units of ${proposal.medicineName} from ${proposal.fromFacilityName} to ${proposal.toFacilityName}`}
                              className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-50 transition-colors cursor-pointer"
                            >
                              <Check className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>Approve Proposal</span>
                            </button>
                          )}
                          {isApproved && !isExecuted && (
                            <span className="inline-flex items-center gap-1 rounded border border-emerald-200 bg-emerald-50 px-2 py-1 text-[11px] font-semibold text-emerald-800">
                              <Check className="h-3 w-3" aria-hidden="true" />
                              <span>Approved</span>
                            </span>
                          )}
                          <button
                            type="button"
                            disabled={isExecuted}
                            onClick={() => {
                              const parsed =
                                qtyInput.trim() === '' ? Number.NaN : Number(qtyInput);
                              onExecuteTransfer(proposal, parsed);
                            }}
                            aria-label={`Execute transfer of ${qtyInput} units of ${proposal.medicineName} from ${proposal.fromFacilityName} to ${proposal.toFacilityName}`}
                            className="inline-flex items-center gap-1 rounded bg-sky-800 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-sky-900 disabled:bg-slate-300 disabled:text-slate-600 transition-colors cursor-pointer"
                          >
                            <Truck className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>{isExecuted ? 'Executed' : 'Execute Transfer'}</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {auditLog.length > 0 && (
          <div className="mt-5 border-t border-slate-200 pt-4">
            <div className="mb-2 flex items-center gap-2 text-xs font-semibold text-slate-900">
              <History className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
              <span>Idempotent Operations Audit Trail</span>
            </div>
            <ul className="max-h-40 space-y-1.5 overflow-y-auto text-xs text-slate-700">
              {auditLog
                .slice(0, APP_CONFIG.VISIBLE_AUDIT_LOG_ENTRIES)
                .map((entry) => (
                  <li
                    key={entry.id}
                    className="flex flex-wrap items-baseline justify-between gap-2 rounded bg-slate-50 px-3 py-1.5"
                  >
                    <span>{entry.summary}</span>
                    <span className="font-mono text-[11px] text-slate-500 tabular-nums">
                      {new Date(entry.timestampIso).toLocaleTimeString('en-US', {
                        hour: '2-digit',
                        minute: '2-digit',
                        second: '2-digit',
                      })}
                    </span>
                  </li>
                ))}
            </ul>
          </div>
        )}
      </section>
    );
  }
);

RedistributionSection.displayName = 'RedistributionSection';
