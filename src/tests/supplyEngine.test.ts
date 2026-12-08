import { describe, expect, it } from 'vitest';
import {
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
  validateTransferQuantity,
} from '../security/validators';

describe('MedPulse Grid — Supply Intelligence & Security Suite', () => {
  it('1. Predicts stockout accurately (Facility A runs out of Medicine X in ~4 days)', () => {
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
    const medYA = snapshot.forecasts.find((f) => f.key === pairKey('FAC-A', 'MED-Y'));
    const medYB = snapshot.forecasts.find((f) => f.key === pairKey('FAC-B', 'MED-Y'));
    const medYC = snapshot.forecasts.find((f) => f.key === pairKey('FAC-C', 'MED-Y'));
    expect(medYA?.totalStock).toBe(80);
    expect(medYB?.totalStock).toBe(10);
    expect(medYC?.totalStock).toBe(15);

    const medZA = snapshot.forecasts.find((f) => f.key === pairKey('FAC-A', 'MED-Z'));
    const medZB = snapshot.forecasts.find((f) => f.key === pairKey('FAC-B', 'MED-Z'));
    const medZC = snapshot.forecasts.find((f) => f.key === pairKey('FAC-C', 'MED-Z'));
    expect(medZA?.totalStock).toBe(20);
    expect(medZB?.totalStock).toBe(15);
    expect(medZC?.totalStock).toBe(120);
  });

  it('2. Detects near-expiry risk, generates FEFO redistribution proposals, and executes transfers idempotently', () => {
    const state = createInitialSimulationState();
    const snapshot = computeSupplyIntelligence(state);

    const nearExpiryMedX = snapshot.expiryAssessments.find(
      (item) => item.batchId === 'batch-medx-b-201'
    );
    expect(nearExpiryMedX).toBeDefined();
    expect(nearExpiryMedX?.atRiskUnits).toBeGreaterThan(0);
    expect(nearExpiryMedX?.recommendedAction).toBe(ExpiryAction.REDISTRIBUTE_FEFO);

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

  it('3. Scales procurement reorder points and recommended quantities across lead times and demand rates', () => {
    const baseState = createInitialSimulationState();
    const baseSnap = computeSupplyIntelligence(baseState);
    const baseFacAMedX = baseSnap.procurementPlans.find(
      (p) => p.key === pairKey('FAC-A', 'MED-X')
    );

    expect(baseFacAMedX).toBeDefined();
    expect(baseFacAMedX?.urgency).toBe(ProcurementUrgency.IMMEDIATE);
    expect(baseFacAMedX?.recommendedOrderQty).toBeGreaterThan(0);

    const stressedState = {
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

  it('4. Rejects invalid/malicious inputs, blocks prototype pollution, and scales smoothly on large datasets', () => {
    const facilityIds = new Set(['FAC-A', 'FAC-B', 'FAC-C']);
    const medicineIds = new Set(['MED-X', 'MED-Y', 'MED-Z']);

    expect(
      validateBoundedNumber(-5, 'Quantity', 0, 1000).ok
    ).toBe(false);
    expect(
      validateBoundedNumber(Number.NaN, 'Quantity', 0, 1000).ok
    ).toBe(false);
    expect(
      validateBoundedNumber(Number.POSITIVE_INFINITY, 'Quantity', 0, 1000).ok
    ).toBe(false);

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

    const pollutedPayload = JSON.parse(
      '{"__proto__":{"isAdmin":true},"facilityId":"FAC-A"}'
    ) as unknown;
    expect(hasPrototypePollutionKey(pollutedPayload)).toBe(true);
    expect(
      validateBatchInput(pollutedPayload, facilityIds, medicineIds).ok
    ).toBe(false);

    const sanitized = sanitizeSearchQuery('<img src=x onerror=alert(1)>Facility A');
    expect(sanitized.ok).toBe(true);
    if (sanitized.ok) {
      expect(sanitized.value).not.toContain('<');
      expect(sanitized.value).not.toContain('>');
    }

    expect(validateTransferQuantity(50, 12).ok).toBe(false);
    expect(
      validatePolicyRules({
        ...DEFAULT_POLICY_RULES,
        criticalDaysThreshold: 20,
        warningDaysThreshold: 10,
      }).ok
    ).toBe(false);

    // Performance benchmark: 50 facilities x 10 medicines = 500 pairs, 1,000 batches
    const largeState = buildSyntheticStressState(50, 10);
    const startMs = performance.now();
    const largeSnap = computeSupplyIntelligence(largeState);
    const elapsedMs = performance.now() - startMs;

    expect(largeSnap.forecasts.length).toBe(500);
    expect(elapsedMs).toBeLessThan(250);

    // Ensure browser-shared verification suite passes all 4 checks
    const verificationResults = runVerificationSuite();
    expect(verificationResults.every((r) => r.passed)).toBe(true);
  });
});
