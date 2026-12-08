import { useCallback, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowRightLeft,
  Clock,
  ShoppingCart,
} from 'lucide-react';
import { BatchModal } from './components/BatchModal';
import { DecisionIntelligenceSection } from './components/DecisionIntelligenceSection';
import { ExpirySection } from './components/ExpirySection';
import { Header } from './components/Header';
import { PolicyRulesModal } from './components/PolicyRulesModal';
import { ProcurementSection } from './components/ProcurementSection';
import { RedistributionSection } from './components/RedistributionSection';
import { StockoutSection } from './components/StockoutSection';
import { SupplyNetworkCanvas } from './components/SupplyNetworkCanvas';
import { VerificationModal } from './components/VerificationModal';
import { WorkspaceControls } from './components/WorkspaceControls';
import {
  APP_CONFIG,
  ENGINE_CONSTANTS,
  INPUT_BOUNDS,
  SCENARIO_PRESETS,
  createInitialSimulationState,
} from './config/constants';
import {
  approveTransferProposal,
  computeSupplyIntelligence,
  executeTransferProposal,
  pairKey,
} from './engine/supplyEngine';
import {
  PolicyRulesConfig,
  ProcurementPlan,
  RedistributionProposal,
  ScenarioId,
  SimulationState,
} from './engine/types';
import {
  ValidatedBatchInput,
  validateBoundedNumber,
  validateConsumptionInput,
  validateTransferQuantity,
} from './security/validators';

/**
 * MedPulse Grid root application orchestrating real-time supply intelligence,
 * FEFO redistribution, procurement planning, and accessible clinical telemetry.
 */
export default function App() {
  const [simState, setSimState] = useState<SimulationState>(() =>
    createInitialSimulationState()
  );
  const [activeScenario, setActiveScenario] = useState<ScenarioId>('baseline');
  const [selectedFacilityId, setSelectedFacilityId] = useState<string | 'ALL'>('ALL');
  const [liveAnnouncement, setLiveAnnouncement] = useState<string>('');
  const [errorBanner, setErrorBanner] = useState<string | null>(null);

  const [isBatchModalOpen, setIsBatchModalOpen] = useState(false);
  const [isPolicyModalOpen, setIsPolicyModalOpen] = useState(false);
  const [isVerificationOpen, setIsVerificationOpen] = useState(false);

  const snapshot = useMemo(() => computeSupplyIntelligence(simState), [simState]);

  const facilityIdSet = useMemo(
    () => new Set(simState.facilities.map((f) => f.id)),
    [simState.facilities]
  );

  const medicineIdSet = useMemo(
    () => new Set(simState.medicines.map((m) => m.id)),
    [simState.medicines]
  );

  const forecastMatrixMap = useMemo(() => {
    const map = new Map<string, { stock: number; days: number }>();
    for (const f of snapshot.forecasts) {
      map.set(f.key, { stock: f.totalStock, days: f.daysOfCover });
    }
    return map;
  }, [snapshot.forecasts]);

  const announce = useCallback((message: string) => {
    setLiveAnnouncement(message);
  }, []);

  const handleSelectScenario = useCallback(
    (scenarioId: ScenarioId) => {
      const preset = SCENARIO_PRESETS[scenarioId];
      setActiveScenario(scenarioId);
      setErrorBanner(null);
      setSimState((prev) => ({
        ...prev,
        demandMultiplier: preset.demandMultiplier,
        leadTimeOffsetDays: preset.leadTimeOffsetDays,
        expiryCompressionDays: preset.expiryCompressionDays,
      }));
      announce(`Scenario switched to ${preset.label}.`);
    },
    [announce]
  );

  const handleChangeDemandMultiplier = useCallback((rawVal: number) => {
    const res = validateBoundedNumber(
      rawVal,
      'Demand multiplier',
      INPUT_BOUNDS.MIN_DEMAND_MULTIPLIER,
      INPUT_BOUNDS.MAX_DEMAND_MULTIPLIER
    );
    if (!res.ok) {
      setErrorBanner(res.error);
      return;
    }
    setErrorBanner(null);
    setSimState((prev) => ({ ...prev, demandMultiplier: res.value }));
  }, []);

  const handleChangeLeadTimeOffset = useCallback((rawVal: number) => {
    const res = validateBoundedNumber(
      rawVal,
      'Lead-time offset',
      INPUT_BOUNDS.MIN_LEAD_TIME_OFFSET_DAYS,
      INPUT_BOUNDS.MAX_LEAD_TIME_OFFSET_DAYS,
      true
    );
    if (!res.ok) {
      setErrorBanner(res.error);
      return;
    }
    setErrorBanner(null);
    setSimState((prev) => ({ ...prev, leadTimeOffsetDays: res.value }));
  }, []);

  const handleUpdateConsumptionRate = useCallback(
    (facilityId: string, medicineId: string, nextEffectiveRate: number) => {
      const baseRate =
        nextEffectiveRate /
        Math.max(INPUT_BOUNDS.MIN_DEMAND_MULTIPLIER, simState.demandMultiplier);
      const validation = validateConsumptionInput(
        {
          facilityId,
          medicineId,
          dailyRate: baseRate,
          demandSpikePercent: 0,
        },
        facilityIdSet,
        medicineIdSet
      );

      if (!validation.ok) {
        setErrorBanner(validation.error);
        return;
      }

      setErrorBanner(null);
      setSimState((prev) => ({
        ...prev,
        consumptionProfiles: prev.consumptionProfiles.map((profile) =>
          profile.facilityId === facilityId && profile.medicineId === medicineId
            ? { ...profile, dailyRate: validation.value.dailyRate, demandSpikePercent: 0 }
            : profile
        ),
      }));
      announce(`Updated daily consumption rate for ${facilityId} ${medicineId}.`);
    },
    [simState.demandMultiplier, facilityIdSet, medicineIdSet, announce]
  );

  const handleAddBatch = useCallback(
    (validated: ValidatedBatchInput) => {
      setErrorBanner(null);
      setSimState((prev) => {
        const newBatch = {
          id: `batch-custom-${Date.now()}-${prev.batches.length + 1}`,
          batchCode: validated.batchCode,
          facilityId: validated.facilityId,
          medicineId: validated.medicineId,
          quantity: validated.quantity,
          expiryDays: validated.expiryDays,
        };
        const auditEntry = {
          id: `audit-${Date.now()}-${prev.auditLog.length + 1}`,
          timestampIso: new Date().toISOString(),
          actionType: 'BATCH_ADDED' as const,
          summary: `Added batch ${validated.batchCode} (${validated.quantity} units, ${validated.expiryDays}d expiry) to ${validated.facilityId}.`,
        };
        return {
          ...prev,
          batches: [...prev.batches, newBatch],
          auditLog: [auditEntry, ...prev.auditLog].slice(0, APP_CONFIG.MAX_AUDIT_LOG_ENTRIES),
        };
      });
      announce(
        `Added inventory batch ${validated.batchCode} with ${validated.quantity} units.`
      );
    },
    [announce]
  );

  const handleApproveProposal = useCallback(
    (proposal: RedistributionProposal) => {
      setErrorBanner(null);
      setSimState((prev) => approveTransferProposal(prev, proposal));
      announce(
        `Approved transfer of ${proposal.quantity} units of ${proposal.medicineName} from ${proposal.fromFacilityName} to ${proposal.toFacilityName}.`
      );
    },
    [announce]
  );

  const handleExecuteTransfer = useCallback(
    (proposal: RedistributionProposal, customQty?: number) => {
      if (customQty !== undefined) {
        const check = validateTransferQuantity(customQty, proposal.quantity);
        if (!check.ok) {
          setErrorBanner(check.error);
          announce(check.error);
          return;
        }
      }
      setErrorBanner(null);
      setSimState((prev) => executeTransferProposal(prev, proposal, customQty));
      announce(
        `Executed transfer of ${customQty ?? proposal.quantity} units of ${proposal.medicineName} to ${proposal.toFacilityName}.`
      );
    },
    [announce]
  );

  const handleApproveAndExecuteProposal = useCallback(
    (proposal: RedistributionProposal) => {
      setErrorBanner(null);
      setSimState((prev) => {
        const approved = approveTransferProposal(prev, proposal);
        return executeTransferProposal(approved, proposal);
      });
      announce(
        `Executed FEFO transfer of ${proposal.quantity} units of ${proposal.medicineName} to ${proposal.toFacilityName}.`
      );
    },
    [announce]
  );

  const handleLogPurchaseOrder = useCallback(
    (plan: ProcurementPlan) => {
      setErrorBanner(null);
      setSimState((prev) => {
        if (prev.orderedProcurementKeys.includes(plan.key)) {
          return prev;
        }
        const entry = {
          id: `audit-${Date.now()}-${prev.auditLog.length + 1}`,
          timestampIso: new Date().toISOString(),
          actionType: 'ORDER_LOGGED' as const,
          summary: `Logged purchase order for ${plan.recommendedOrderQty} units of ${plan.medicineName} at ${plan.facilityName} ($${plan.estimatedCostUsd.toLocaleString()}, ${plan.effectiveLeadTimeDays}d lead time).`,
        };
        return {
          ...prev,
          orderedProcurementKeys: [...prev.orderedProcurementKeys, plan.key],
          auditLog: [entry, ...prev.auditLog].slice(0, APP_CONFIG.MAX_AUDIT_LOG_ENTRIES),
        };
      });
      announce(
        `Purchase order logged for ${plan.recommendedOrderQty} units of ${plan.medicineName} at ${plan.facilityName}.`
      );
    },
    [announce]
  );

  const handleSavePolicy = useCallback(
    (nextPolicy: PolicyRulesConfig) => {
      setErrorBanner(null);
      setSimState((prev) => {
        const entry = {
          id: `audit-${Date.now()}-${prev.auditLog.length + 1}`,
          timestampIso: new Date().toISOString(),
          actionType: 'POLICY_UPDATED' as const,
          summary: `Updated policy thresholds (Critical <=${nextPolicy.criticalDaysThreshold}d, Donor reserve ${nextPolicy.donorSafetyDays}d, Target ${nextPolicy.targetCoverDays}d).`,
        };
        return {
          ...prev,
          policy: nextPolicy,
          auditLog: [entry, ...prev.auditLog].slice(0, APP_CONFIG.MAX_AUDIT_LOG_ENTRIES),
        };
      });
      announce('Supply policy rules updated.');
    },
    [announce]
  );

  const handleResetSimulation = useCallback(() => {
    setSimState(createInitialSimulationState());
    setActiveScenario('baseline');
    setSelectedFacilityId('ALL');
    setErrorBanner(null);
    announce('Simulation reset to baseline multi-facility inventory.');
  }, [announce]);

  const openBatchModal = useCallback(() => setIsBatchModalOpen(true), []);
  const closeBatchModal = useCallback(() => setIsBatchModalOpen(false), []);
  const openPolicyModal = useCallback(() => setIsPolicyModalOpen(true), []);
  const closePolicyModal = useCallback(() => setIsPolicyModalOpen(false), []);
  const openVerificationModal = useCallback(() => setIsVerificationOpen(true), []);
  const closeVerificationModal = useCallback(() => setIsVerificationOpen(false), []);

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-md focus:bg-sky-800 focus:px-4 focus:py-2 focus:text-xs focus:font-semibold focus:text-white"
      >
        Skip to main content
      </a>

      <Header onOpenVerification={openVerificationModal} />

      <div role="status" aria-live="polite" className="sr-only">
        {liveAnnouncement}
      </div>

      <main
        id="main-content"
        className="mx-auto max-w-[1440px] space-y-6 px-6 py-6"
      >
        <section id="overview" aria-labelledby="page-title" className="space-y-4">
          <div className="flex flex-col gap-2 md:flex-row md:items-end md:justify-between">
            <div>
              <h1
                id="page-title"
                className="font-display text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl"
              >
                Regional Medicine Supply Intelligence
              </h1>
              <p className="mt-1 text-sm text-slate-600">
                Predictive stockout telemetry, FEFO expiry protection, inter-facility redistribution, and replenishment planning.
              </p>
            </div>
            <div className="flex items-center gap-2 text-xs text-slate-500">
              <span>3 Clinical Facilities</span>
              <span aria-hidden="true">·</span>
              <span>3 Essential Formulations</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">
                {simState.batches.length} active batches
              </span>
            </div>
          </div>

          {errorBanner && (
            <div
              role="alert"
              className="flex items-center justify-between gap-4 rounded-md border border-red-200 bg-red-50 px-4 py-2.5 text-xs font-medium text-red-800"
            >
              <span>{errorBanner}</span>
              <button
                type="button"
                onClick={() => setErrorBanner(null)}
                className="font-semibold underline cursor-pointer"
              >
                Dismiss
              </button>
            </div>
          )}

          <WorkspaceControls
            activeScenario={activeScenario}
            demandMultiplier={simState.demandMultiplier}
            leadTimeOffsetDays={simState.leadTimeOffsetDays}
            onSelectScenario={handleSelectScenario}
            onChangeDemandMultiplier={handleChangeDemandMultiplier}
            onChangeLeadTimeOffset={handleChangeLeadTimeOffset}
            onOpenAddBatch={openBatchModal}
            onOpenPolicyRules={openPolicyModal}
            onResetSimulation={handleResetSimulation}
          />

          <div
            aria-label="Key supply metrics"
            className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4"
          >
            <div className="rounded-lg border border-slate-200 bg-white p-4">
              <div className="flex items-center justify-between text-xs font-medium text-slate-600">
                <span>Critical Stockout Alerts</span>
                <AlertCircle className="h-4 w-4 text-red-700" aria-hidden="true" />
              </div>
              <div className="mt-2 font-mono text-2xl font-bold text-slate-900 tabular-nums">
                {snapshot.summary.criticalStockoutCount}
              </div>
              <p className="mt-1 text-xs text-slate-600">
                Earliest depletion in{' '}
                <span className="font-mono font-semibold text-red-700 tabular-nums">
                  {snapshot.summary.earliestStockoutDays} days
                </span>
              </p>
            </div>

            <div className="rounded-lg border border-slate-200 bg-white p-4">
              <div className="flex items-center justify-between text-xs font-medium text-slate-600">
                <span>At-Risk Expiry Volume</span>
                <Clock className="h-4 w-4 text-amber-700" aria-hidden="true" />
              </div>
              <div className="mt-2 font-mono text-2xl font-bold text-slate-900 tabular-nums">
                {snapshot.summary.totalAtRiskExpiryUnits} units
              </div>
              <p className="mt-1 text-xs text-slate-600">
                Financial exposure{' '}
                <span className="font-mono font-semibold text-slate-900 tabular-nums">
                  ${snapshot.summary.totalAtRiskExpiryUsd.toLocaleString()}
                </span>
              </p>
            </div>

            <div className="rounded-lg border border-slate-200 bg-white p-4">
              <div className="flex items-center justify-between text-xs font-medium text-slate-600">
                <span>FEFO Transfer Potential</span>
                <ArrowRightLeft className="h-4 w-4 text-sky-800" aria-hidden="true" />
              </div>
              <div className="mt-2 font-mono text-2xl font-bold text-slate-900 tabular-nums">
                {snapshot.summary.totalRedistributableUnits} units
              </div>
              <p className="mt-1 text-xs text-slate-600">
                <span className="font-mono font-semibold text-emerald-700 tabular-nums">
                  {snapshot.summary.totalWastePreventedUnits}u
                </span>{' '}
                expiry waste prevented across {snapshot.summary.pendingProposalCount} proposals
              </p>
            </div>

            <div className="rounded-lg border border-slate-200 bg-white p-4">
              <div className="flex items-center justify-between text-xs font-medium text-slate-600">
                <span>Recommended Procurement</span>
                <ShoppingCart className="h-4 w-4 text-slate-700" aria-hidden="true" />
              </div>
              <div className="mt-2 font-mono text-2xl font-bold text-slate-900 tabular-nums">
                ${snapshot.summary.totalProcurementCostUsd.toLocaleString()}
              </div>
              <p className="mt-1 text-xs text-slate-600">
                <span className="font-mono font-semibold text-slate-900 tabular-nums">
                  {snapshot.summary.immediateProcurementCount}
                </span>{' '}
                immediate supplier order(s) required
              </p>
            </div>
          </div>
        </section>

        <section
          id="network"
          aria-label="Network topology and facility stock matrix"
          className="grid grid-cols-1 gap-6 xl:grid-cols-12"
        >
          <div className="xl:col-span-7">
            <SupplyNetworkCanvas
              facilities={simState.facilities}
              routes={simState.routes}
              forecasts={snapshot.forecasts}
              proposals={snapshot.proposals}
              selectedFacilityId={selectedFacilityId}
              onSelectFacility={setSelectedFacilityId}
            />
          </div>

          <div className="rounded-lg border border-slate-200 bg-white p-4 xl:col-span-5">
            <h2 className="text-base font-semibold text-slate-900">
              Multi-Facility Stock Distribution Matrix
            </h2>
            <p className="mb-3 text-xs text-slate-500">
              Live unit balances and days-of-cover across facilities and medicines.
            </p>
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-600">
                    <th scope="col" className="py-2 pr-3 font-semibold">
                      Medicine
                    </th>
                    {simState.facilities.map((fac) => (
                      <th
                        key={fac.id}
                        scope="col"
                        className="py-2 px-2 text-right font-semibold"
                      >
                        {fac.code}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {simState.medicines.map((med) => (
                    <tr key={med.id} className="hover:bg-slate-50/80">
                      <td className="py-3 pr-3">
                        <div className="font-semibold text-slate-900">{med.code}</div>
                        <div className="text-[11px] text-slate-500">
                          {med.genericClass} · LT {med.baseLeadTimeDays + simState.leadTimeOffsetDays}d
                        </div>
                      </td>
                      {simState.facilities.map((fac) => {
                        const cell = forecastMatrixMap.get(pairKey(fac.id, med.id));
                        const stock = cell?.stock ?? 0;
                        const days = cell?.days ?? 0;
                        const tone =
                          days <= simState.policy.criticalDaysThreshold
                            ? 'text-red-700'
                            : days <= simState.policy.warningDaysThreshold
                            ? 'text-amber-700'
                            : 'text-emerald-800';
                        return (
                          <td
                            key={fac.id}
                            className="py-3 px-2 text-right font-mono tabular-nums"
                          >
                            <div className="font-semibold text-slate-900">{stock}u</div>
                            <div className={`text-[11px] font-medium ${tone}`}>
                              {days >= ENGINE_CONSTANTS.INFINITE_COVER_CAP_DAYS
                                ? `${ENGINE_CONSTANTS.INFINITE_COVER_CAP_DAYS}+`
                                : `${days}d`}
                            </div>
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="mt-4 border-t border-slate-200 pt-3 text-xs text-slate-600">
              <p className="leading-relaxed">
                Active policy guards keep donor facilities above{' '}
                <span className="font-mono font-semibold text-slate-900 tabular-nums">
                  {simState.policy.donorSafetyDays}d
                </span>{' '}
                reserve and require{' '}
                <span className="font-mono font-semibold text-slate-900 tabular-nums">
                  {simState.policy.minRemainingShelfLifeDays}d
                </span>{' '}
                minimum shelf life after transit.
              </p>
            </div>
          </div>
        </section>

        <DecisionIntelligenceSection
          insights={snapshot.decisionInsights}
          proposals={snapshot.proposals}
          onApproveAndExecuteProposal={handleApproveAndExecuteProposal}
        />

        <StockoutSection
          forecasts={snapshot.forecasts}
          selectedFacilityId={selectedFacilityId}
          onUpdateConsumptionRate={handleUpdateConsumptionRate}
        />

        <RedistributionSection
          proposals={snapshot.proposals}
          auditLog={simState.auditLog}
          selectedFacilityId={selectedFacilityId}
          onApproveProposal={handleApproveProposal}
          onExecuteTransfer={handleExecuteTransfer}
        />

        <ExpirySection
          assessments={snapshot.expiryAssessments}
          selectedFacilityId={selectedFacilityId}
        />

        <ProcurementSection
          plans={snapshot.procurementPlans}
          selectedFacilityId={selectedFacilityId}
          orderedKeys={simState.orderedProcurementKeys}
          onLogPurchaseOrder={handleLogPurchaseOrder}
        />
      </main>

      <footer className="border-t border-slate-200 bg-white">
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-4 px-6 py-4 text-xs text-slate-500">
          <span>MedPulse Grid — Healthcare Supply Intelligence Platform</span>
          <span>Deterministic FEFO &amp; Safety-Stock Optimization</span>
        </div>
      </footer>

      <BatchModal
        isOpen={isBatchModalOpen}
        facilities={simState.facilities}
        medicines={simState.medicines}
        onClose={closeBatchModal}
        onSubmitBatch={handleAddBatch}
      />

      <PolicyRulesModal
        isOpen={isPolicyModalOpen}
        currentPolicy={simState.policy}
        onClose={closePolicyModal}
        onSavePolicy={handleSavePolicy}
      />

      <VerificationModal
        isOpen={isVerificationOpen}
        onClose={closeVerificationModal}
        onAnnounce={announce}
      />
    </div>
  );
}
