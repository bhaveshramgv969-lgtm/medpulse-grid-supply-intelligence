import { describe, expect, it } from 'vitest';
import {
  BENCHMARK_CONFIG,
  ENGINE_CONSTANTS,
  createInitialSimulationState,
  DEFAULT_POLICY_RULES,
} from '../config/constants';
import {
  approveTransferProposal,
  computeSupplyIntelligence,
  executeTransferProposal,
  pairKey,
} from '../engine/supplyEngine';
import {
  ExpiryAction,
  ProcurementUrgency,
  RiskSeverity,
  SimulationState,
  TransferStatus,
} from '../engine/types';
import {
  buildSyntheticStressState,
  runVerificationSuite,
} from '../engine/verificationSuite';
import {
  hasPrototypePollutionKey,
  sanitizeSearchQuery,
  validateBatchInput,
  validateBoundedNumber,
  validateConsumptionInput,
  validatePolicyRules,
  validateSafeIdentifier,
  validateTransferQuantity,
} from '../security/validators';

describe('MedPulse Grid — Comprehensive Supply Intelligence & Security Suite', () => {
  it('1. Predicts stockout accurately across baseline and zero-consumption boundary cases', () => {
    const state = createInitialSimulationState();
    const snapshot = computeSupplyIntelligence(state);

    const facAMedX = snapshot.forecasts.find(
      (forecast) => forecast.key === pairKey('FAC-A', 'MED-X')
    );
    expect(facAMedX).toBeDefined();
    expect(facAMedX?.totalStock).toBe(5);
    expect(facAMedX?.effectiveDailyRate).toBe(1.25);
    expect(facAMedX?.daysOfCover).toBe(4);
    expect(facAMedX?.severity).toBe(RiskSeverity.CRITICAL);
    expect(facAMedX?.projectedStockoutDateIso).not.toBeNull();
    expect(facAMedX?.forecastCurve[0]).toBe(5);
    expect(facAMedX?.forecastCurve[4]).toBe(0);

    // Verify exact seeded totals for Medicine Y and Medicine Z across A, B, C
    expect(snapshot.forecasts.find((f) => f.key === pairKey('FAC-A', 'MED-Y'))?.totalStock).toBe(80);
    expect(snapshot.forecasts.find((f) => f.key === pairKey('FAC-B', 'MED-Y'))?.totalStock).toBe(10);
    expect(snapshot.forecasts.find((f) => f.key === pairKey('FAC-C', 'MED-Y'))?.totalStock).toBe(15);

    expect(snapshot.forecasts.find((f) => f.key === pairKey('FAC-A', 'MED-Z'))?.totalStock).toBe(20);
    expect(snapshot.forecasts.find((f) => f.key === pairKey('FAC-B', 'MED-Z'))?.totalStock).toBe(15);
    expect(snapshot.forecasts.find((f) => f.key === pairKey('FAC-C', 'MED-Z'))?.totalStock).toBe(120);

    // Zero daily consumption edge case should cap cover cleanly at INFINITE_COVER_CAP_DAYS
    const zeroDemandState: SimulationState = {
      ...state,
      consumptionProfiles: state.consumptionProfiles.map((p) =>
        p.facilityId === 'FAC-A' && p.medicineId === 'MED-X'
          ? { ...p, dailyRate: 0 }
          : p
      ),
    };
    const zeroDemandSnap = computeSupplyIntelligence(zeroDemandState);
    const zeroForecast = zeroDemandSnap.forecasts.find(
      (f) => f.key === pairKey('FAC-A', 'MED-X')
    );
    expect(zeroForecast?.daysOfCover).toBe(ENGINE_CONSTANTS.INFINITE_COVER_CAP_DAYS);
    expect(zeroForecast?.projectedStockoutDateIso).toBeNull();
    expect(zeroForecast?.severity).toBe(RiskSeverity.NOMINAL);
  });

  it('2. Detects near-expiry risk, enforces FEFO & cold-chain constraints, and executes transfers idempotently', () => {
    const state = createInitialSimulationState();
    const snapshot = computeSupplyIntelligence(state);

    const nearExpiryMedX = snapshot.expiryAssessments.find(
      (item) => item.batchId === 'batch-medx-b-201'
    );
    expect(nearExpiryMedX).toBeDefined();
    expect(nearExpiryMedX?.atRiskUnits).toBeGreaterThan(0);
    expect(nearExpiryMedX?.recommendedAction).toBe(ExpiryAction.REDISTRIBUTE_FEFO);

    // Expired batch (expiryDays compressed to 0) triggers QUARANTINE_WRITEOFF
    const expiredState: SimulationState = {
      ...state,
      expiryCompressionDays: 30,
    };
    const expiredSnap = computeSupplyIntelligence(expiredState);
    const quarantined = expiredSnap.expiryAssessments.find(
      (item) => item.batchId === 'batch-medx-b-201'
    );
    expect(quarantined?.recommendedAction).toBe(ExpiryAction.QUARANTINE_WRITEOFF);

    const proposal = snapshot.proposals.find(
      (item) =>
        item.fromFacilityId === 'FAC-B' &&
        item.toFacilityId === 'FAC-A' &&
        item.medicineId === 'MED-X'
    );
    expect(proposal).toBeDefined();
    expect(proposal?.batchId).toBe('batch-medx-b-201');
    expect(proposal?.status).toBe(TransferStatus.PROPOSED);
    expect(proposal?.donorPostTransferCoverDays).toBeGreaterThanOrEqual(
      DEFAULT_POLICY_RULES.donorSafetyDays
    );

    if (!proposal) {
      throw new Error('Expected FEFO redistribution proposal to exist.');
    }

    // Cold-chain policy must block cold-chain medicines over unqualified routes
    const nonColdChainState: SimulationState = {
      ...state,
      routes: state.routes.map((r) => ({ ...r, coldChainQualified: false })),
    };
    const blockedColdChainSnap = computeSupplyIntelligence(nonColdChainState);
    expect(blockedColdChainSnap.proposals.some((p) => p.medicineId === 'MED-X')).toBe(false);
    // Non-cold-chain Medicine Y should still be allowed
    expect(blockedColdChainSnap.proposals.some((p) => p.medicineId === 'MED-Y')).toBe(true);

    // Approve idempotently
    const approvedOnce = approveTransferProposal(state, proposal);
    const approvedTwice = approveTransferProposal(approvedOnce, proposal);
    expect(approvedOnce.approvedProposalIds).toContain(proposal.id);
    expect(approvedTwice.auditLog.length).toBe(approvedOnce.auditLog.length);

    // Execute idempotently
    const executedOnce = executeTransferProposal(approvedOnce, proposal);
    const executedTwice = executeTransferProposal(executedOnce, proposal);
    expect(executedTwice).toEqual(executedOnce);

    const facAStockAfter = executedOnce.batches
      .filter((b) => b.facilityId === 'FAC-A' && b.medicineId === 'MED-X')
      .reduce((sum, b) => sum + b.quantity, 0);
    const facBStockAfter = executedOnce.batches
      .filter((b) => b.facilityId === 'FAC-B' && b.medicineId === 'MED-X')
      .reduce((sum, b) => sum + b.quantity, 0);

    expect(facAStockAfter).toBe(5 + proposal.quantity);
    expect(facBStockAfter).toBe(100 - proposal.quantity);

    // Guard against over-transfer beyond donor safety reserve
    const overTransferState = executeTransferProposal(state, proposal, 5000);
    const facBSafeStock = overTransferState.batches
      .filter((b) => b.facilityId === 'FAC-B' && b.medicineId === 'MED-X')
      .reduce((sum, b) => sum + b.quantity, 0);
    expect(facBSafeStock).toBeGreaterThanOrEqual(28);
  });

  it('3. Computes procurement reorder plans accurately across lead times, demand spikes, and inbound transfers', () => {
    const baseState = createInitialSimulationState();
    const baseSnap = computeSupplyIntelligence(baseState);
    const baseFacAMedX = baseSnap.procurementPlans.find(
      (p) => p.key === pairKey('FAC-A', 'MED-X')
    );

    expect(baseFacAMedX).toBeDefined();
    expect(baseFacAMedX?.urgency).toBe(ProcurementUrgency.IMMEDIATE);
    expect(baseFacAMedX?.recommendedOrderQty).toBeGreaterThan(0);

    // Approving inbound proposal credits netAvailable and reduces recommended order qty
    const medXProposal = baseSnap.proposals.find(
      (p) =>
        p.fromFacilityId === 'FAC-B' &&
        p.toFacilityId === 'FAC-A' &&
        p.medicineId === 'MED-X'
    );
    expect(medXProposal).toBeDefined();
    if (medXProposal) {
      const withInboundApproved = approveTransferProposal(baseState, medXProposal);
      const inboundSnap = computeSupplyIntelligence(withInboundApproved);
      const planWithInbound = inboundSnap.procurementPlans.find(
        (p) => p.key === pairKey('FAC-A', 'MED-X')
      );
      expect(planWithInbound?.inboundApprovedUnits).toBe(medXProposal.quantity);
      expect(planWithInbound!.recommendedOrderQty).toBeLessThan(
        baseFacAMedX!.recommendedOrderQty
      );
    }

    const stressedState: SimulationState = {
      ...baseState,
      demandMultiplier: 2.0,
      leadTimeOffsetDays: 5,
    };
    const stressedSnap = computeSupplyIntelligence(stressedState);
    const stressedFacAMedX = stressedSnap.procurementPlans.find(
      (p) => p.key === pairKey('FAC-A', 'MED-X')
    );

    expect(stressedFacAMedX).toBeDefined();
    expect(stressedFacAMedX!.reorderPointUnits).toBeGreaterThan(
      baseFacAMedX!.reorderPointUnits
    );
    expect(stressedFacAMedX!.recommendedOrderQty).toBeGreaterThan(
      baseFacAMedX!.recommendedOrderQty
    );
    expect(stressedFacAMedX!.estimatedCostUsd).toBeGreaterThan(
      baseFacAMedX!.estimatedCostUsd
    );
  });

  it('4. Generates structured explainable AI Decision Intelligence briefings', () => {
    const state = createInitialSimulationState();
    const snapshot = computeSupplyIntelligence(state);

    expect(snapshot.decisionInsights.length).toBeGreaterThan(0);
    const medXInsight = snapshot.decisionInsights.find((i) =>
      i.id.includes('FAC-A::MED-X')
    );
    expect(medXInsight).toBeDefined();
    expect(medXInsight?.severity).toBe(RiskSeverity.CRITICAL);
    expect(medXInsight?.why).toContain('Facility A');
    expect(medXInsight?.affected).toContain('MX-B201');
    expect(medXInsight?.tradeoffs).toContain('safety cover');
    expect(medXInsight?.steps.length).toBeGreaterThanOrEqual(2);
    expect(medXInsight?.linkedProposalId).toBeDefined();
  });

  it('5. Rejects invalid/malicious inputs, blocks prototype pollution, and scales smoothly on large datasets', () => {
    const facilityIds = new Set(['FAC-A', 'FAC-B', 'FAC-C']);
    const medicineIds = new Set(['MED-X', 'MED-Y', 'MED-Z']);

    expect(validateBoundedNumber(-5, 'Quantity', 0, 1000).ok).toBe(false);
    expect(validateBoundedNumber(Number.NaN, 'Quantity', 0, 1000).ok).toBe(false);
    expect(validateBoundedNumber(Number.POSITIVE_INFINITY, 'Quantity', 0, 1000).ok).toBe(false);
    expect(validateBoundedNumber('   ', 'Quantity', 0, 1000).ok).toBe(false);
    expect(validateBoundedNumber(12.5, 'Quantity', 0, 1000, true).ok).toBe(false);
    expect(validateBoundedNumber({}, 'Quantity', 0, 1000).ok).toBe(false);

    expect(validateSafeIdentifier('__proto__', 'ID').ok).toBe(false);
    expect(validateSafeIdentifier('constructor', 'ID').ok).toBe(false);

    const badBatch = validateBatchInput(
      {
        facilityId: 'FAC-A',
        medicineId: 'MED-X',
        batchCode: '<script>',
        quantity: 10,
        expiryDays: 30,
      },
      facilityIds,
      medicineIds
    );
    expect(badBatch.ok).toBe(false);

    const badConsumption = validateConsumptionInput(
      {
        facilityId: 'FAC-A',
        medicineId: 'MED-X',
        dailyRate: -2,
        demandSpikePercent: 0,
      },
      facilityIds,
      medicineIds
    );
    expect(badConsumption.ok).toBe(false);

    const nestedPolluted = JSON.parse(
      '{"meta":{"constructor":{"prototype":{"pwned":true}}},"facilityId":"FAC-A"}'
    ) as unknown;
    expect(hasPrototypePollutionKey(nestedPolluted)).toBe(true);

    const pollutedPayload = JSON.parse(
      '{"__proto__":{"isAdmin":true},"facilityId":"FAC-A"}'
    ) as unknown;
    expect(hasPrototypePollutionKey(pollutedPayload)).toBe(true);
    expect(validateBatchInput(pollutedPayload, facilityIds, medicineIds).ok).toBe(false);

    const sanitized = sanitizeSearchQuery('<img src=x onerror=alert(1)>Facility A');
    expect(sanitized.ok).toBe(true);
    if (sanitized.ok) {
      expect(sanitized.value).not.toContain('<');
      expect(sanitized.value).not.toContain('>');
    }

    expect(validateTransferQuantity(50, 12).ok).toBe(false);
    expect(validateTransferQuantity(0, 12).ok).toBe(false);
    expect(
      validatePolicyRules({
        ...DEFAULT_POLICY_RULES,
        criticalDaysThreshold: 20,
        warningDaysThreshold: 10,
      }).ok
    ).toBe(false);

    // Performance benchmark: 50 facilities x 10 medicines = 500 pairs, 1,000 batches
    const largeState = buildSyntheticStressState(
      BENCHMARK_CONFIG.UNIT_TEST_FACILITY_COUNT,
      BENCHMARK_CONFIG.UNIT_TEST_MEDICINE_COUNT
    );
    const startMs = performance.now();
    const largeSnap = computeSupplyIntelligence(largeState);
    const elapsedMs = performance.now() - startMs;

    expect(largeSnap.forecasts.length).toBe(
      BENCHMARK_CONFIG.UNIT_TEST_FACILITY_COUNT *
        BENCHMARK_CONFIG.UNIT_TEST_MEDICINE_COUNT
    );
    expect(elapsedMs).toBeLessThan(BENCHMARK_CONFIG.MAX_ACCEPTABLE_RUNTIME_MS);

    const verificationResults = runVerificationSuite();
    expect(verificationResults.length).toBe(5);
    expect(verificationResults.every((r) => r.passed)).toBe(true);
  });
});
