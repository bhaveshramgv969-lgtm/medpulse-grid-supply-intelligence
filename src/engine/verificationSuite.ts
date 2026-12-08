import {
  BENCHMARK_CONFIG,
  createInitialSimulationState,
} from '../config/constants';
import {
  ConsumptionProfile,
  ExpiryAction,
  Facility,
  InventoryBatch,
  Medicine,
  RiskSeverity,
  SimulationState,
  TransitRoute,
} from '../engine/types';
import {
  approveTransferProposal,
  computeSupplyIntelligence,
  executeTransferProposal,
  pairKey,
} from './supplyEngine';
import {
  hasPrototypePollutionKey,
  sanitizeSearchQuery,
  validateBatchInput,
  validatePolicyRules,
  validateTransferQuantity,
} from '../security/validators';

export interface VerificationCheckResult {
  readonly id: string;
  readonly category:
    | 'STOCKOUT'
    | 'EXPIRY_REDISTRIBUTION'
    | 'PROCUREMENT'
    | 'DECISION_INTELLIGENCE'
    | 'SECURITY_PERF';
  readonly title: string;
  readonly passed: boolean;
  readonly durationMs: number;
  readonly details: string;
}

/**
 * Generates a synthetic large-scale healthcare network dataset for O(N log N) performance verification.
 *
 * @param facilityCount - Number of facilities to synthesize.
 * @param medicineCount - Number of medicines to synthesize.
 * @returns Synthetic SimulationState for benchmarking.
 */
export function buildSyntheticStressState(
  facilityCount: number,
  medicineCount: number
): SimulationState {
  const base = createInitialSimulationState();
  const facilities: Facility[] = [];
  const medicines: Medicine[] = [];
  const routes: TransitRoute[] = [];
  const batches: InventoryBatch[] = [];
  const consumptionProfiles: ConsumptionProfile[] = [];

  for (let f = 0; f < facilityCount; f += 1) {
    facilities.push({
      id: `SYN-F-${f}`,
      code: `Facility ${f}`,
      name: `Synthetic Facility ${f}`,
      region: 'Benchmark Region',
      safetyFactor: 1.1,
      maxStorageCapacity: 2000,
      position: { x: (f % 10) / 10, y: Math.floor(f / 10) / 10 },
    });
  }

  for (let m = 0; m < medicineCount; m += 1) {
    medicines.push({
      id: `SYN-M-${m}`,
      code: `Med ${m}`,
      name: `Synthetic Medicine ${m}`,
      genericClass: 'Benchmark',
      unit: 'units',
      unitCostUsd: 25 + m,
      baseLeadTimeDays: 5,
      coldChainRequired: m % 2 === 0,
    });
  }

  for (let f = 0; f < facilityCount; f += 1) {
    const nextF = (f + 1) % facilityCount;
    routes.push({
      fromFacilityId: `SYN-F-${f}`,
      toFacilityId: `SYN-F-${nextF}`,
      transitDays: 1,
      maxShipmentUnits: 300,
      coldChainQualified: true,
    });
    routes.push({
      fromFacilityId: `SYN-F-${nextF}`,
      toFacilityId: `SYN-F-${f}`,
      transitDays: 1,
      maxShipmentUnits: 300,
      coldChainQualified: true,
    });

    for (let m = 0; m < medicineCount; m += 1) {
      const isDonor = (f + m) % 3 === 0;
      const qty = isDonor ? 140 : 8;
      batches.push({
        id: `syn-b-${f}-${m}-1`,
        batchCode: `SB-${f}-${m}-A`,
        facilityId: `SYN-F-${f}`,
        medicineId: `SYN-M-${m}`,
        quantity: qty,
        expiryDays: isDonor ? 20 : 80,
      });
      batches.push({
        id: `syn-b-${f}-${m}-2`,
        batchCode: `SB-${f}-${m}-B`,
        facilityId: `SYN-F-${f}`,
        medicineId: `SYN-M-${m}`,
        quantity: isDonor ? 60 : 4,
        expiryDays: 120,
      });
      consumptionProfiles.push({
        facilityId: `SYN-F-${f}`,
        medicineId: `SYN-M-${m}`,
        dailyRate: 2.0,
        demandSpikePercent: 0,
      });
    }
  }

  return {
    ...base,
    facilities,
    medicines,
    routes,
    batches,
    consumptionProfiles,
  };
}

/**
 * Executes the full deterministic verification suite covering all core intelligence modules,
 * idempotent transfers, security guards, and algorithmic complexity benchmarks.
 *
 * @returns Array of structured VerificationCheckResult objects with timing and assertion details.
 */
export function runVerificationSuite(): VerificationCheckResult[] {
  const results: VerificationCheckResult[] = [];

  // Check 1: Predictive Stockout Calculation (Facility A Medicine X ~4 days)
  {
    const t0 = performance.now();
    const state = createInitialSimulationState();
    const snapshot = computeSupplyIntelligence(state);
    const facAMedX = snapshot.forecasts.find(
      (f) => f.key === pairKey('FAC-A', 'MED-X')
    );

    const passed =
      facAMedX !== undefined &&
      facAMedX.totalStock === 5 &&
      facAMedX.daysOfCover === 4 &&
      facAMedX.severity === RiskSeverity.CRITICAL &&
      facAMedX.forecastCurve.length === 31 &&
      facAMedX.forecastCurve[4] === 0;

    results.push({
      id: 'verify-stockout-baseline',
      category: 'STOCKOUT',
      title: 'Predictive Stockout Forecasting (Facility A Medicine X ~4d)',
      passed,
      durationMs: Math.round((performance.now() - t0) * 100) / 100,
      details: facAMedX
        ? `Facility A Medicine X: ${facAMedX.totalStock} units at ${facAMedX.effectiveDailyRate}/day = ${facAMedX.daysOfCover} days cover (${facAMedX.severity}).`
        : 'Forecast entry missing.',
    });
  }

  // Check 2: Expiry Detection, FEFO Redistribution & Idempotent Execution
  {
    const t0 = performance.now();
    const state = createInitialSimulationState();
    const snapshot = computeSupplyIntelligence(state);

    const medXExpiry = snapshot.expiryAssessments.find(
      (e) => e.batchId === 'batch-medx-b-201'
    );
    const medXProposal = snapshot.proposals.find(
      (p) =>
        p.fromFacilityId === 'FAC-B' &&
        p.toFacilityId === 'FAC-A' &&
        p.medicineId === 'MED-X'
    );

    let passed = false;
    let detailMsg = 'No FEFO redistribution proposal generated.';

    if (medXExpiry && medXProposal) {
      const approvedState = approveTransferProposal(state, medXProposal);
      const executedOnce = executeTransferProposal(approvedState, medXProposal);
      const executedTwice = executeTransferProposal(executedOnce, medXProposal);

      const overTransferAttempt = executeTransferProposal(
        state,
        medXProposal,
        9999
      );
      const facBStockAfterOverAttempt = overTransferAttempt.batches
        .filter((b) => b.facilityId === 'FAC-B' && b.medicineId === 'MED-X')
        .reduce((sum, b) => sum + b.quantity, 0);

      const facAStockAfterExec = executedOnce.batches
        .filter((b) => b.facilityId === 'FAC-A' && b.medicineId === 'MED-X')
        .reduce((sum, b) => sum + b.quantity, 0);

      passed =
        medXExpiry.recommendedAction === ExpiryAction.REDISTRIBUTE_FEFO &&
        medXProposal.batchId === 'batch-medx-b-201' &&
        facAStockAfterExec === 5 + medXProposal.quantity &&
        executedTwice.batches.length === executedOnce.batches.length &&
        executedTwice.auditLog.length === executedOnce.auditLog.length &&
        facBStockAfterOverAttempt >= 28;

      detailMsg = `FEFO lot ${medXProposal.batchCode} proposed ${medXProposal.quantity} units B -> A; Facility A stock updated 5 -> ${facAStockAfterExec}; duplicate execution blocked idempotently; donor reserve preserved (${facBStockAfterOverAttempt} >= 28).`;
    }

    results.push({
      id: 'verify-fefo-idempotency',
      category: 'EXPIRY_REDISTRIBUTION',
      title: 'Expiry Detection, FEFO Redistribution & Idempotent Execution',
      passed,
      durationMs: Math.round((performance.now() - t0) * 100) / 100,
      details: detailMsg,
    });
  }

  // Check 3: Procurement Reorder Scaling Across Lead Times & Demand Multiplier
  {
    const t0 = performance.now();
    const baseState = createInitialSimulationState();
    const baseSnapshot = computeSupplyIntelligence(baseState);
    const stressedState: SimulationState = {
      ...baseState,
      demandMultiplier: 1.8,
      leadTimeOffsetDays: 6,
    };
    const stressedSnapshot = computeSupplyIntelligence(stressedState);

    const basePlan = baseSnapshot.procurementPlans.find(
      (p) => p.key === pairKey('FAC-A', 'MED-X')
    );
    const stressedPlan = stressedSnapshot.procurementPlans.find(
      (p) => p.key === pairKey('FAC-A', 'MED-X')
    );

    const passed =
      basePlan !== undefined &&
      stressedPlan !== undefined &&
      stressedPlan.reorderPointUnits > basePlan.reorderPointUnits &&
      stressedPlan.recommendedOrderQty > basePlan.recommendedOrderQty &&
      stressedPlan.effectiveLeadTimeDays === basePlan.effectiveLeadTimeDays + 6;

    results.push({
      id: 'verify-procurement-math',
      category: 'PROCUREMENT',
      title: 'Procurement Reorder Scaling (Lead Time & Demand Velocity)',
      passed,
      durationMs: Math.round((performance.now() - t0) * 100) / 100,
      details:
        basePlan && stressedPlan
          ? `Baseline reorder ${basePlan.recommendedOrderQty} units (ROP ${basePlan.reorderPointUnits}, LT ${basePlan.effectiveLeadTimeDays}d) scaled to ${stressedPlan.recommendedOrderQty} units (ROP ${stressedPlan.reorderPointUnits}, LT ${stressedPlan.effectiveLeadTimeDays}d) under 1.8x demand & +6d lead time.`
          : 'Procurement plan missing.',
    });
  }

  // Check 4: AI Decision Intelligence Briefings & Cold-Chain Policy Enforcement
  {
    const t0 = performance.now();
    const baseState = createInitialSimulationState();
    const snapshot = computeSupplyIntelligence(baseState);
    const medXInsight = snapshot.decisionInsights.find((item) =>
      item.id.includes('FAC-A::MED-X')
    );

    const nonColdChainState: SimulationState = {
      ...baseState,
      routes: baseState.routes.map((r) => ({ ...r, coldChainQualified: false })),
    };
    const coldChainBlockedSnap = computeSupplyIntelligence(nonColdChainState);
    const coldChainMedXProposal = coldChainBlockedSnap.proposals.find(
      (p) => p.medicineId === 'MED-X'
    );

    const passed =
      medXInsight !== undefined &&
      medXInsight.why.length > 0 &&
      medXInsight.affected.length > 0 &&
      medXInsight.tradeoffs.length > 0 &&
      medXInsight.steps.length >= 2 &&
      medXInsight.linkedProposalId !== undefined &&
      coldChainMedXProposal === undefined;

    results.push({
      id: 'verify-decision-briefings',
      category: 'DECISION_INTELLIGENCE',
      title: 'Explainable AI Decision Briefings & Cold-Chain Route Guard',
      passed,
      durationMs: Math.round((performance.now() - t0) * 100) / 100,
      details: medXInsight
        ? `Generated ${snapshot.decisionInsights.length} explainable briefings (root cause, affected batches, trade-offs, staff steps) and verified cold-chain guard blocks unqualified transfers for Medicine X.`
        : 'Decision insight missing for Facility A Medicine X.',
    });
  }

  // Check 5: Security Validators & O(N log N) Large-Scale Performance
  {
    const t0 = performance.now();
    const facSet = new Set(['FAC-A', 'FAC-B', 'FAC-C']);
    const medSet = new Set(['MED-X', 'MED-Y', 'MED-Z']);

    const negReject = validateBatchInput(
      { facilityId: 'FAC-A', medicineId: 'MED-X', batchCode: 'B1', quantity: -10, expiryDays: 30 },
      facSet,
      medSet
    );
    const nanReject = validateBatchInput(
      { facilityId: 'FAC-A', medicineId: 'MED-X', batchCode: 'B1', quantity: Number.NaN, expiryDays: 30 },
      facSet,
      medSet
    );
    const protoPayload = JSON.parse('{"__proto__":{"admin":true},"facilityId":"FAC-A"}') as unknown;
    const protoDetected = hasPrototypePollutionKey(protoPayload);
    const xssSanitized = sanitizeSearchQuery('<script>alert(1)</script>Facility A');
    const badTransfer = validateTransferQuantity(999, 10);
    const badPolicy = validatePolicyRules({
      criticalDaysThreshold: 12,
      warningDaysThreshold: 8,
      targetCoverDays: 21,
      donorSafetyDays: 14,
      safetyStockDays: 7,
      expiryWarningDays: 45,
      minRemainingShelfLifeDays: 3,
      enableFefoPriority: true,
      enforceColdChainMatch: true,
    });

    const stressState = buildSyntheticStressState(
      BENCHMARK_CONFIG.STRESS_FACILITY_COUNT,
      BENCHMARK_CONFIG.STRESS_MEDICINE_COUNT
    );
    const perfStart = performance.now();
    const stressSnap = computeSupplyIntelligence(stressState);
    const perfElapsed = Math.round((performance.now() - perfStart) * 100) / 100;

    const expectedPairs =
      BENCHMARK_CONFIG.STRESS_FACILITY_COUNT * BENCHMARK_CONFIG.STRESS_MEDICINE_COUNT;

    const passed =
      !negReject.ok &&
      !nanReject.ok &&
      protoDetected &&
      xssSanitized.ok &&
      !xssSanitized.value.includes('<') &&
      !badTransfer.ok &&
      !badPolicy.ok &&
      stressSnap.forecasts.length === expectedPairs &&
      perfElapsed < BENCHMARK_CONFIG.MAX_ACCEPTABLE_RUNTIME_MS;

    results.push({
      id: 'verify-security-performance',
      category: 'SECURITY_PERF',
      title: 'Input Validation, Prototype Pollution Guard & 600-Batch Benchmark',
      passed,
      durationMs: Math.round((performance.now() - t0) * 100) / 100,
      details: `Rejected negative/NaN/over-transfer/invalid-threshold payloads, blocked __proto__ pollution, sanitized filter tags, and processed ${expectedPairs} facility-medicine pairs in ${perfElapsed} ms.`,
    });
  }

  return results;
}
