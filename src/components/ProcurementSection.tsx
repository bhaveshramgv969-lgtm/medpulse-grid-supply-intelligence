import React, { memo, useMemo } from 'react';
import { CheckCircle2, ClipboardCheck, ShoppingCart } from 'lucide-react';
import { ProcurementPlan, ProcurementUrgency } from '../engine/types';

export interface ProcurementSectionProps {
  plans: readonly ProcurementPlan[];
  selectedFacilityId: string | 'ALL';
  orderedKeys: readonly string[];
  onLogPurchaseOrder: (plan: ProcurementPlan) => void;
}

/**
 * Intelligent Procurement Planning module computing reorder points, safety stock buffers,
 * lead-time demand, estimated order spend, and one-click order logging.
 */
export const ProcurementSection: React.FC<ProcurementSectionProps> = memo(
  ({ plans, selectedFacilityId, orderedKeys, onLogPurchaseOrder }) => {
    const orderedSet = useMemo(() => new Set(orderedKeys), [orderedKeys]);

    const filteredPlans = useMemo(() => {
      if (selectedFacilityId === 'ALL') {
        return plans;
      }
      return plans.filter((p) => p.facilityId === selectedFacilityId);
    }, [plans, selectedFacilityId]);

    const renderUrgencyBadge = (urgency: ProcurementUrgency) => {
      if (urgency === ProcurementUrgency.IMMEDIATE) {
        return (
          <span className="inline-flex items-center gap-1 rounded border border-red-200 bg-red-50 px-2 py-0.5 text-xs font-semibold text-red-800 whitespace-nowrap">
            Immediate Order
          </span>
        );
      }
      if (urgency === ProcurementUrgency.PLANNED) {
        return (
          <span className="inline-flex items-center gap-1 rounded border border-amber-200 bg-amber-50 px-2 py-0.5 text-xs font-semibold text-amber-800 whitespace-nowrap">
            Planned Reorder
          </span>
        );
      }
      return (
        <span className="inline-flex items-center gap-1 rounded border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-xs font-semibold text-emerald-800 whitespace-nowrap">
          <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Adequate</span>
        </span>
      );
    };

    return (
      <section
        id="procurement"
        aria-labelledby="procurement-heading"
        className="rounded-lg border border-slate-200 bg-white p-5"
      >
        <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <h2 id="procurement-heading" className="text-base font-semibold text-slate-900">
              Intelligent Procurement Planning
            </h2>
            <p className="text-xs text-slate-500">
              Dynamic reorder points incorporating supplier lead times, safety buffers, and approved inbound transfers.
            </p>
          </div>
          <span className="font-mono text-xs text-slate-500 tabular-nums">
            {filteredPlans.filter((p) => p.recommendedOrderQty > 0).length} recommended order(s)
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-slate-600">
                <th scope="col" className="py-2.5 pr-4 font-semibold">
                  Facility
                </th>
                <th scope="col" className="py-2.5 pr-4 font-semibold">
                  Medicine
                </th>
                <th scope="col" className="py-2.5 pr-4 text-right font-semibold">
                  Net Available
                </th>
                <th scope="col" className="py-2.5 pr-4 text-right font-semibold">
                  Safety Stock
                </th>
                <th scope="col" className="py-2.5 pr-4 text-right font-semibold">
                  Reorder Point
                </th>
                <th scope="col" className="py-2.5 pr-4 text-right font-semibold">
                  Lead Time
                </th>
                <th scope="col" className="py-2.5 pr-4 text-right font-semibold">
                  Order Qty
                </th>
                <th scope="col" className="py-2.5 pr-4 text-right font-semibold">
                  Est. Spend
                </th>
                <th scope="col" className="py-2.5 pr-4 font-semibold">
                  Urgency
                </th>
                <th scope="col" className="py-2.5 text-right font-semibold">
                  Action
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredPlans.map((plan) => {
                const isOrdered = orderedSet.has(plan.key);
                return (
                  <tr key={plan.key} className="hover:bg-slate-50/80 transition-colors">
                    <td className="py-2.5 pr-4 font-medium text-slate-900 whitespace-nowrap">
                      {plan.facilityName}
                    </td>
                    <td className="py-2.5 pr-4 text-slate-700 whitespace-nowrap">
                      {plan.medicineName}
                    </td>
                    <td className="py-2.5 pr-4 text-right font-mono text-slate-900 tabular-nums">
                      {plan.netAvailable}
                    </td>
                    <td className="py-2.5 pr-4 text-right font-mono text-slate-600 tabular-nums">
                      {plan.safetyStockUnits}
                    </td>
                    <td className="py-2.5 pr-4 text-right font-mono text-slate-900 tabular-nums">
                      {plan.reorderPointUnits}
                    </td>
                    <td className="py-2.5 pr-4 text-right font-mono text-slate-700 tabular-nums">
                      {plan.effectiveLeadTimeDays}d
                    </td>
                    <td className="py-2.5 pr-4 text-right font-mono font-semibold text-slate-900 tabular-nums">
                      {plan.recommendedOrderQty}
                    </td>
                    <td className="py-2.5 pr-4 text-right font-mono text-slate-900 tabular-nums">
                      ${plan.estimatedCostUsd.toLocaleString()}
                    </td>
                    <td className="py-2.5 pr-4">{renderUrgencyBadge(plan.urgency)}</td>
                    <td className="py-2.5 text-right whitespace-nowrap">
                      {plan.recommendedOrderQty > 0 ? (
                        <button
                          type="button"
                          disabled={isOrdered}
                          onClick={() => onLogPurchaseOrder(plan)}
                          aria-label={`Log purchase order for ${plan.recommendedOrderQty} units of ${plan.medicineName} at ${plan.facilityName}`}
                          className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-50 disabled:border-emerald-200 disabled:bg-emerald-50 disabled:text-emerald-800 transition-colors cursor-pointer"
                        >
                          {isOrdered ? (
                            <>
                              <ClipboardCheck className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>PO Logged</span>
                            </>
                          ) : (
                            <>
                              <ShoppingCart className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>Log PO</span>
                            </>
                          )}
                        </button>
                      ) : (
                        <span className="text-slate-400" aria-label="No order required">
                          —
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    );
  }
);

ProcurementSection.displayName = 'ProcurementSection';
