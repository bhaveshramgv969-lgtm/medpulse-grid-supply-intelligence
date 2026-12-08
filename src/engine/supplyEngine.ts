import { APP_CONFIG, ENGINE_CONSTANTS } from '../config/constants';
import {
  AuditLogEntry,
  ConsumptionProfile,
  DecisionInsight,
  ExpiryAction,
  ExpiryAssessment,
  Facility,
  InventoryBatch,
  Medicine,
  ProcurementPlan,
  ProcurementUrgency,
  RedistributionProposal,
  RiskSeverity,
  SimulationState,
  StockoutForecast,
  SupplyIntelligenceSnapshot,
  TransferStatus,
  TransitRoute,
} from './types';

/**
 * Indexed O(1) lookup structures built from simulation state in a single linear pass.
 */
export interface SupplyIndexes {
  readonly facilityById: ReadonlyMap<string, Facility>;
  readonly medicineById: ReadonlyMap<string, Medicine>;
  readonly routeByEdge: ReadonlyMap<string, TransitRoute>;
  readonly profileByPair: ReadonlyMap<string, ConsumptionProfile>;
  readonly batchesByPair: ReadonlyMap<string, InventoryBatch[]>;
  readonly batchesByMedicine: ReadonlyMap<string, InventoryBatch[]>;
  readonly batchById: ReadonlyMap<string, InventoryBatch>;
  readonly stockByPair: ReadonlyMap<string, number>;
  readonly approvedInboundByPair: ReadonlyMap<string, number>;
  readonly approvedSet: ReadonlySet<string>;
  readonly executedSet: ReadonlySet<string>;
}

/**
 * Rounds a finite numeric value to tenths precision.
 *
 * @param value - Input numeric value.
 * @returns Value rounded to 1 decimal place.
 */
function roundToTenths(value: number): number {
  return (
    Math.round(value * ENGINE_CONSTANTS.TENTHS_ROUNDING_PRECISION) /
    ENGINE_CONSTANTS.TENTHS_ROUNDING_PRECISION
  );
}

/**
 * Builds composite pair key for facility-medicine indexing.
 *
 * @param facilityId - Unique facility identifier.
 * @param medicineId - Unique medicine identifier.
 * @returns Deterministic composite key string.
 */
export function pairKey(facilityId: string, medicineId: string): string {
  return `${facilityId}::${medicineId}`;
}

/**
 * Builds composite edge key for directed transit route indexing.
 *
 * @param fromFacilityId - Origin facility identifier.
 * @param toFacilityId - Destination facility identifier.
 * @returns Deterministic directed edge key.
 */
export function edgeKey(fromFacilityId: string, toFacilityId: string): string {
  return `${fromFacilityId}->${toFacilityId}`;
}

/**
 * Constructs O(1) indexed maps over facilities, medicines, routes, profiles, and batches.
 * Time complexity: O(F + M + R + B).
 *
 * @param state - Current simulation state snapshot.
 * @returns Indexed lookup collections for downstream intelligence modules.
 */
export function buildSupplyIndexes(state: SimulationState): SupplyIndexes {
  const facilityById = new Map<string, Facility>();
  for (const facility of state.facilities) {
    facilityById.set(facility.id, facility);
  }

  const medicineById = new Map<string, Medicine>();
  for (const medicine of state.medicines) {
    medicineById.set(medicine.id, medicine);
  }

  const routeByEdge = new Map<string, TransitRoute>();
  for (const route of state.routes) {
    routeByEdge.set(edgeKey(route.fromFacilityId, route.toFacilityId), route);
  }

  const profileByPair = new Map<string, ConsumptionProfile>();
  for (const profile of state.consumptionProfiles) {
    profileByPair.set(pairKey(profile.facilityId, profile.medicineId), profile);
  }

  const batchesByPair = new Map<string, InventoryBatch[]>();
  const batchesByMedicine = new Map<string, InventoryBatch[]>();
  const batchById = new Map<string, InventoryBatch>();
  const stockByPair = new Map<string, number>();

  for (const batch of state.batches) {
    if (batch.quantity <= 0) {
      continue;
    }
    batchById.set(batch.id, batch);

    const pKey = pairKey(batch.facilityId, batch.medicineId);
    const pairList = batchesByPair.get(pKey);
    if (pairList) {
      pairList.push(batch);
    } else {
      batchesByPair.set(pKey, [batch]);
    }

    const medList = batchesByMedicine.get(batch.medicineId);
    if (medList) {
      medList.push(batch);
    } else {
      batchesByMedicine.set(batch.medicineId, [batch]);
    }

    stockByPair.set(pKey, (stockByPair.get(pKey) ?? 0) + batch.quantity);
  }

  const approvedSet = new Set<string>(state.approvedProposalIds);
  const executedSet = new Set<string>(state.executedProposalIds);

  return {
    facilityById,
    medicineById,
    routeByEdge,
    profileByPair,
    batchesByPair,
    batchesByMedicine,
    batchById,
    stockByPair,
    approvedInboundByPair: new Map<string, number>(),
    approvedSet,
    executedSet,
  };
}

/**
 * Computes effective daily consumption rate incorporating global multiplier and local spike.
 *
 * @param profile - Facility-medicine consumption profile.
 * @param demandMultiplier - Global scenario/slider demand multiplier.
 * @returns Effective units consumed per day.
 */
export function computeEffectiveDailyRate(
  profile: ConsumptionProfile | undefined,
  demandMultiplier: number
): number {
  if (!profile) {
    return 0;
  }
  const spikeFactor = 1 + profile.demandSpikePercent / ENGINE_CONSTANTS.PERCENT_DIVISOR;
  const effective = profile.dailyRate * demandMultiplier * spikeFactor;
  if (!Number.isFinite(effective) || effective <= 0) {
    return 0;
  }
  return (
    Math.round(effective * ENGINE_CONSTANTS.RATE_ROUNDING_PRECISION) /
    ENGINE_CONSTANTS.RATE_ROUNDING_PRECISION
  );
}

/**
 * Classifies days-of-cover into clinical supply risk severity.
 *
 * @param daysOfCover - Projected remaining days of supply.
 * @param criticalDays - Critical threshold in days.
 * @param warningDays - Warning threshold in days.
 * @param targetDays - Healthy target cover threshold in days.
 * @returns RiskSeverity enum value.
 */
export function classifyStockoutSeverity(
  daysOfCover: number,
  criticalDays: number,
  warningDays: number,
  targetDays: number
): RiskSeverity {
  if (daysOfCover <= criticalDays) {
    return RiskSeverity.CRITICAL;
  }
  if (daysOfCover <= warningDays) {
    return RiskSeverity.WARNING;
  }
  if (daysOfCover < targetDays) {
    return RiskSeverity.WATCH;
  }
  return RiskSeverity.NOMINAL;
}

/**
 * Computes predictive stockout forecasts and 30-day depletion curves for all facility-medicine pairs.
 * Time complexity: O(F * M * H) where H is the fixed forecast horizon.
 *
 * @param state - Current simulation state.
 * @param indexes - Prebuilt O(1) lookup indexes.
 * @param approvedInboundByPair - Optional precomputed approved inbound units per pair.
 * @returns Sorted array of StockoutForecast items (most urgent first).
 */
export function computeStockoutForecasts(
  state: SimulationState,
  indexes: SupplyIndexes,
  approvedInboundByPair: ReadonlyMap<string, number> = indexes.approvedInboundByPair
): StockoutForecast[] {
  const forecasts: StockoutForecast[] = [];
  const asOfMs = Date.parse(state.asOfIso) || Date.parse(APP_CONFIG.BASELINE_DATE_ISO);

  for (const facility of state.facilities) {
    for (const medicine of state.medicines) {
      const pKey = pairKey(facility.id, medicine.id);
      const totalStock = indexes.stockByPair.get(pKey) ?? 0;
      const profile = indexes.profileByPair.get(pKey);
      const effectiveDailyRate = computeEffectiveDailyRate(profile, state.demandMultiplier);
      const inboundApprovedUnits = approvedInboundByPair.get(pKey) ?? 0;

      const rawDaysOfCover =
        effectiveDailyRate > 0
          ? totalStock / effectiveDailyRate
          : totalStock > 0
          ? ENGINE_CONSTANTS.INFINITE_COVER_CAP_DAYS
          : 0;
      const daysOfCover = Math.min(
        ENGINE_CONSTANTS.INFINITE_COVER_CAP_DAYS,
        roundToTenths(rawDaysOfCover)
      );

      const projectedStockoutDateIso =
        effectiveDailyRate > 0 &&
        Number.isFinite(rawDaysOfCover) &&
        rawDaysOfCover < ENGINE_CONSTANTS.MAX_FORECAST_DATE_HORIZON_DAYS
          ? new Date(asOfMs + rawDaysOfCover * APP_CONFIG.MS_PER_DAY).toISOString()
          : null;

      const severity = classifyStockoutSeverity(
        daysOfCover,
        state.policy.criticalDaysThreshold,
        state.policy.warningDaysThreshold,
        state.policy.targetCoverDays
      );

      const forecastCurve: number[] = [];
      for (let day = 0; day <= APP_CONFIG.FORECAST_HORIZON_DAYS; day += 1) {
        const remaining = Math.max(0, roundToTenths(totalStock - effectiveDailyRate * day));
        forecastCurve.push(remaining);
      }

      forecasts.push({
        key: pKey,
        facilityId: facility.id,
        facilityName: facility.code,
        medicineId: medicine.id,
        medicineName: medicine.code,
        totalStock,
        effectiveDailyRate,
        daysOfCover,
        projectedStockoutDateIso,
        severity,
        forecastCurve,
        inboundApprovedUnits,
      });
    }
  }

  forecasts.sort((a, b) => a.daysOfCover - b.daysOfCover);
  return forecasts;
}

/**
 * Evaluates batch-level medicine expiry risk relative to projected local consumption and network deficits.
 * Time complexity: O(B log B) due to FEFO sorting by expiry days.
 *
 * @param state - Current simulation state.
 * @param indexes - Prebuilt O(1) lookup indexes.
 * @param forecastByPair - Map of stockout forecasts keyed by facility::medicine.
 * @returns Batch expiry assessments sorted by urgency and at-risk units.
 */
export function computeExpiryIntelligence(
  state: SimulationState,
  indexes: SupplyIndexes,
  forecastByPair: ReadonlyMap<string, StockoutForecast>
): ExpiryAssessment[] {
  const medicineHasDeficit = new Map<string, boolean>();
  for (const forecast of forecastByPair.values()) {
    if (forecast.daysOfCover < state.policy.targetCoverDays) {
      medicineHasDeficit.set(forecast.medicineId, true);
    }
  }

  const assessments: ExpiryAssessment[] = [];

  for (const batch of state.batches) {
    if (batch.quantity <= 0) {
      continue;
    }
    const facility = indexes.facilityById.get(batch.facilityId);
    const medicine = indexes.medicineById.get(batch.medicineId);
    if (!facility || !medicine) {
      continue;
    }

    const effectiveExpiryDays = Math.max(0, batch.expiryDays - state.expiryCompressionDays);
    const forecast = forecastByPair.get(pairKey(batch.facilityId, batch.medicineId));
    const dailyRate = forecast?.effectiveDailyRate ?? 0;

    // Account for earlier-expiring peer lots at the same facility consuming local demand first
    const pairBatches = indexes.batchesByPair.get(pairKey(batch.facilityId, batch.medicineId)) ?? [];
    let priorUnitsBeforeThisBatch = 0;
    for (const peer of pairBatches) {
      if (peer.id === batch.id) {
        continue;
      }
      const peerExpiry = Math.max(0, peer.expiryDays - state.expiryCompressionDays);
      if (
        peerExpiry < effectiveExpiryDays ||
        (peerExpiry === effectiveExpiryDays && peer.id < batch.id)
      ) {
        priorUnitsBeforeThisBatch += peer.quantity;
      }
    }

    const totalDemandBeforeExpiry = dailyRate * effectiveExpiryDays;
    const capacityForThisBatch = Math.max(0, totalDemandBeforeExpiry - priorUnitsBeforeThisBatch);
    const projectedConsumedBeforeExpiry = Math.min(
      batch.quantity,
      roundToTenths(capacityForThisBatch)
    );
    const atRiskUnits = Math.max(0, roundToTenths(batch.quantity - projectedConsumedBeforeExpiry));
    const atRiskValueUsd = Math.round(atRiskUnits * medicine.unitCostUsd);

    let recommendedAction = ExpiryAction.MONITOR_NORMAL;
    if (effectiveExpiryDays <= 0) {
      recommendedAction = ExpiryAction.QUARANTINE_WRITEOFF;
    } else if (atRiskUnits > 0 && medicineHasDeficit.get(medicine.id)) {
      recommendedAction = ExpiryAction.REDISTRIBUTE_FEFO;
    } else if (atRiskUnits > 0) {
      recommendedAction = ExpiryAction.PRIORITIZE_DISPENSING;
    }

    assessments.push({
      batchId: batch.id,
      batchCode: batch.batchCode,
      facilityId: facility.id,
      facilityName: facility.code,
      medicineId: medicine.id,
      medicineName: medicine.code,
      quantity: batch.quantity,
      expiryDays: effectiveExpiryDays,
      projectedConsumedBeforeExpiry,
      atRiskUnits,
      atRiskValueUsd,
      recommendedAction,
    });
  }

  assessments.sort((a, b) => {
    if (b.atRiskUnits !== a.atRiskUnits) {
      return b.atRiskUnits - a.atRiskUnits;
    }
    return a.expiryDays - b.expiryDays;
  });

  return assessments;
}

/**
 * Generates optimal FEFO redistribution proposals matching donor surplus to deficit facilities.
 * Uses O(B log B) FEFO batch sorting and O(D + R) greedy two-pointer matching per medicine.
 *
 * @param state - Current simulation state.
 * @param indexes - Prebuilt O(1) lookup indexes.
 * @param forecastByPair - Map of current facility-medicine forecasts.
 * @returns Ranked redistribution proposals respecting donor safety stock, cold-chain, and transit constraints.
 */
export function generateRedistributionProposals(
  state: SimulationState,
  indexes: SupplyIndexes,
  forecastByPair: ReadonlyMap<string, StockoutForecast>
): RedistributionProposal[] {
  const proposals: RedistributionProposal[] = [];

  for (const medicine of state.medicines) {
    const medBatches = indexes.batchesByMedicine.get(medicine.id) ?? [];
    if (medBatches.length === 0) {
      continue;
    }

    interface RecipientNeed {
      facilityId: string;
      facilityName: string;
      dailyRate: number;
      currentStock: number;
      neededUnits: number;
      coverBefore: number;
    }

    interface DonorLot {
      facilityId: string;
      facilityName: string;
      batch: InventoryBatch;
      effectiveExpiryDays: number;
    }

    const recipients: RecipientNeed[] = [];
    const donorSurplusRemaining = new Map<string, number>();
    const donorTotalStock = new Map<string, number>();
    const donorDailyRate = new Map<string, number>();

    for (const facility of state.facilities) {
      const fKey = pairKey(facility.id, medicine.id);
      const forecast = forecastByPair.get(fKey);
      if (!forecast) {
        continue;
      }

      const safetyReserve = Math.ceil(forecast.effectiveDailyRate * state.policy.donorSafetyDays);
      const surplus = Math.max(0, forecast.totalStock - safetyReserve);

      if (surplus > 0) {
        donorSurplusRemaining.set(facility.id, surplus);
        donorTotalStock.set(facility.id, forecast.totalStock);
        donorDailyRate.set(facility.id, forecast.effectiveDailyRate);
      }

      const targetUnits = Math.ceil(forecast.effectiveDailyRate * state.policy.targetCoverDays);
      const deficit = Math.max(0, targetUnits - forecast.totalStock);

      if (deficit > 0 && forecast.daysOfCover < state.policy.targetCoverDays) {
        recipients.push({
          facilityId: facility.id,
          facilityName: facility.code,
          dailyRate: forecast.effectiveDailyRate,
          currentStock: forecast.totalStock,
          neededUnits: deficit,
          coverBefore: forecast.daysOfCover,
        });
      }
    }

    if (recipients.length === 0 || donorSurplusRemaining.size === 0) {
      continue;
    }

    recipients.sort((a, b) => a.coverBefore - b.coverBefore);

    const donorLots: DonorLot[] = [];
    for (const batch of medBatches) {
      const surplus = donorSurplusRemaining.get(batch.facilityId) ?? 0;
      if (surplus <= 0 || batch.quantity <= 0) {
        continue;
      }
      const facility = indexes.facilityById.get(batch.facilityId);
      if (!facility) {
        continue;
      }
      donorLots.push({
        facilityId: facility.id,
        facilityName: facility.code,
        batch,
        effectiveExpiryDays: Math.max(0, batch.expiryDays - state.expiryCompressionDays),
      });
    }

    if (state.policy.enableFefoPriority) {
      donorLots.sort((a, b) => a.effectiveExpiryDays - b.effectiveExpiryDays);
    } else {
      donorLots.sort((a, b) => b.batch.quantity - a.batch.quantity);
    }

    const batchRemaining = new Map<string, number>();
    for (const lot of donorLots) {
      batchRemaining.set(lot.batch.id, lot.batch.quantity);
    }

    for (const recipient of recipients) {
      let remainingNeed = recipient.neededUnits;

      for (const lot of donorLots) {
        if (remainingNeed <= 0) {
          break;
        }
        if (lot.facilityId === recipient.facilityId) {
          continue;
        }

        const donorSurplus = donorSurplusRemaining.get(lot.facilityId) ?? 0;
        const lotQty = batchRemaining.get(lot.batch.id) ?? 0;
        if (donorSurplus <= 0 || lotQty <= 0) {
          continue;
        }

        const route = indexes.routeByEdge.get(edgeKey(lot.facilityId, recipient.facilityId));
        if (!route) {
          continue;
        }

        if (
          state.policy.enforceColdChainMatch &&
          medicine.coldChainRequired &&
          !route.coldChainQualified
        ) {
          continue;
        }

        const remainingShelfAfterTransit = lot.effectiveExpiryDays - route.transitDays;
        if (remainingShelfAfterTransit < state.policy.minRemainingShelfLifeDays) {
          continue;
        }

        const maxTransferable = Math.min(
          remainingNeed,
          donorSurplus,
          lotQty,
          route.maxShipmentUnits
        );

        const transferQty = Math.floor(maxTransferable);
        if (transferQty <= 0) {
          continue;
        }

        const proposalId = `prop-${lot.facilityId}-${recipient.facilityId}-${medicine.id}-${lot.batch.id}`;
        const status = indexes.executedSet.has(proposalId)
          ? TransferStatus.EXECUTED
          : indexes.approvedSet.has(proposalId)
          ? TransferStatus.APPROVED
          : TransferStatus.PROPOSED;

        const donorRate = donorDailyRate.get(lot.facilityId) ?? 0;
        const donorPrevStock = donorTotalStock.get(lot.facilityId) ?? 0;
        const donorAfterStock = donorPrevStock - transferQty;
        const donorPostCover =
          donorRate > 0
            ? Math.min(ENGINE_CONSTANTS.INFINITE_COVER_CAP_DAYS, roundToTenths(donorAfterStock / donorRate))
            : ENGINE_CONSTANTS.INFINITE_COVER_CAP_DAYS;

        const recipientAfterStock = recipient.currentStock + transferQty;
        const recipientCoverAfter =
          recipient.dailyRate > 0
            ? Math.min(
                ENGINE_CONSTANTS.INFINITE_COVER_CAP_DAYS,
                roundToTenths(recipientAfterStock / recipient.dailyRate)
              )
            : ENGINE_CONSTANTS.INFINITE_COVER_CAP_DAYS;

        const donorPotentialConsume = donorRate * lot.effectiveExpiryDays;
        const donorExcessBefore = Math.max(0, lotQty - donorPotentialConsume);
        const recipientConsumeWindow = recipient.dailyRate * Math.max(0, remainingShelfAfterTransit);
        const wastePreventedUnits = roundToTenths(
          Math.min(transferQty, donorExcessBefore, recipientConsumeWindow)
        );

        proposals.push({
          id: proposalId,
          fromFacilityId: lot.facilityId,
          fromFacilityName: lot.facilityName,
          toFacilityId: recipient.facilityId,
          toFacilityName: recipient.facilityName,
          medicineId: medicine.id,
          medicineName: medicine.code,
          batchId: lot.batch.id,
          batchCode: lot.batch.batchCode,
          batchExpiryDays: lot.effectiveExpiryDays,
          quantity: transferQty,
          transitDays: route.transitDays,
          donorPostTransferCoverDays: donorPostCover,
          recipientCoverBeforeDays: recipient.coverBefore,
          recipientCoverAfterDays: recipientCoverAfter,
          wastePreventedUnits,
          status,
        });

        donorSurplusRemaining.set(lot.facilityId, donorSurplus - transferQty);
        donorTotalStock.set(lot.facilityId, donorAfterStock);
        batchRemaining.set(lot.batch.id, lotQty - transferQty);
        recipient.currentStock = recipientAfterStock;
        remainingNeed -= transferQty;
      }
    }
  }

  proposals.sort((a, b) => a.recipientCoverBeforeDays - b.recipientCoverBeforeDays);
  return proposals;
}

/**
 * Idempotently approves a redistribution proposal without mutating inventory stock.
 *
 * @param state - Current simulation state.
 * @param proposal - Redistribution proposal to approve.
 * @returns Updated simulation state with approval recorded.
 */
export function approveTransferProposal(
  state: SimulationState,
  proposal: RedistributionProposal
): SimulationState {
  if (
    state.approvedProposalIds.includes(proposal.id) ||
    state.executedProposalIds.includes(proposal.id)
  ) {
    return state;
  }

  const entry: AuditLogEntry = {
    id: `audit-${Date.now()}-${state.auditLog.length + 1}`,
    timestampIso: new Date().toISOString(),
    actionType: 'PROPOSAL_APPROVED',
    summary: `Approved ${proposal.quantity} units of ${proposal.medicineName} (${proposal.batchCode}) from ${proposal.fromFacilityName} to ${proposal.toFacilityName}.`,
    proposalId: proposal.id,
  };

  return {
    ...state,
    approvedProposalIds: [...state.approvedProposalIds, proposal.id],
    auditLog: [entry, ...state.auditLog].slice(0, APP_CONFIG.MAX_AUDIT_LOG_ENTRIES),
  };
}

/**
 * Idempotently executes a redistribution transfer, preventing duplicate deductions or over-transfer.
 * Uses indexed lookups and verifies donor safety reserves and remaining batch balance before mutating state.
 *
 * @param state - Current simulation state.
 * @param proposal - Proposal to execute.
 * @param customQuantity - Optional bounded override quantity (validated prior to call).
 * @returns Updated simulation state with adjusted FEFO batch quantities and audit entry.
 */
export function executeTransferProposal(
  state: SimulationState,
  proposal: RedistributionProposal,
  customQuantity?: number
): SimulationState {
  if (state.executedProposalIds.includes(proposal.id)) {
    return state;
  }

  const indexes = buildSupplyIndexes(state);
  const sourceBatch = indexes.batchById.get(proposal.batchId);
  if (!sourceBatch || sourceBatch.quantity <= 0) {
    return state;
  }

  const requestedQty = customQuantity !== undefined ? customQuantity : proposal.quantity;
  if (!Number.isFinite(requestedQty) || requestedQty <= 0) {
    return state;
  }

  const donorPairKey = pairKey(proposal.fromFacilityId, proposal.medicineId);
  const donorTotal = indexes.stockByPair.get(donorPairKey) ?? 0;
  const donorProfile = indexes.profileByPair.get(donorPairKey);
  const donorRate = computeEffectiveDailyRate(donorProfile, state.demandMultiplier);
  const donorSafetyReserve = Math.ceil(donorRate * state.policy.donorSafetyDays);
  const maxSafeSurplus = Math.max(0, donorTotal - donorSafetyReserve);

  const safeTransferQty = Math.floor(
    Math.min(requestedQty, sourceBatch.quantity, maxSafeSurplus)
  );

  if (safeTransferQty <= 0) {
    return state;
  }

  const updatedBatches: InventoryBatch[] = [];
  for (const batch of state.batches) {
    if (batch.id === sourceBatch.id) {
      const remaining = batch.quantity - safeTransferQty;
      if (remaining > 0) {
        updatedBatches.push({ ...batch, quantity: remaining });
      }
    } else {
      updatedBatches.push(batch);
    }
  }

  const arrivalExpiryDays = Math.max(
    ENGINE_CONSTANTS.MIN_ARRIVAL_EXPIRY_DAYS,
    Math.round(sourceBatch.expiryDays - proposal.transitDays)
  );
  const transferredBatch: InventoryBatch = {
    id: `${sourceBatch.id}-xfer-${proposal.toFacilityId}-${state.executedProposalIds.length + 1}`,
    batchCode: `${sourceBatch.batchCode}-TR`,
    facilityId: proposal.toFacilityId,
    medicineId: proposal.medicineId,
    quantity: safeTransferQty,
    expiryDays: arrivalExpiryDays,
  };
  updatedBatches.push(transferredBatch);

  const entry: AuditLogEntry = {
    id: `audit-${Date.now()}-${state.auditLog.length + 1}`,
    timestampIso: new Date().toISOString(),
    actionType: 'TRANSFER_EXECUTED',
    summary: `Executed transfer of ${safeTransferQty} units of ${proposal.medicineName} (${sourceBatch.batchCode}) from ${proposal.fromFacilityName} to ${proposal.toFacilityName}.`,
    proposalId: proposal.id,
  };

  return {
    ...state,
    batches: updatedBatches,
    approvedProposalIds: state.approvedProposalIds.filter((id) => id !== proposal.id),
    executedProposalIds: [...state.executedProposalIds, proposal.id],
    auditLog: [entry, ...state.auditLog].slice(0, APP_CONFIG.MAX_AUDIT_LOG_ENTRIES),
  };
}

/**
 * Computes intelligent procurement reorder points and recommended order quantities.
 * Accounts for current stock, approved inbound transfers, safety stock, demand velocity, and lead times.
 *
 * @param state - Current simulation state.
 * @param forecastByPair - Map of current stockout forecasts.
 * @param approvedInboundByPair - Map of approved inbound transfer units per pair.
 * @returns Sorted array of ProcurementPlan items (most urgent first).
 */
export function computeProcurementPlans(
  state: SimulationState,
  forecastByPair: ReadonlyMap<string, StockoutForecast>,
  approvedInboundByPair: ReadonlyMap<string, number>
): ProcurementPlan[] {
  const plans: ProcurementPlan[] = [];

  for (const facility of state.facilities) {
    for (const medicine of state.medicines) {
      const pKey = pairKey(facility.id, medicine.id);
      const forecast = forecastByPair.get(pKey);
      const currentStock = forecast?.totalStock ?? 0;
      const effectiveDailyRate = forecast?.effectiveDailyRate ?? 0;
      const inboundApprovedUnits = approvedInboundByPair.get(pKey) ?? 0;
      const netAvailable = currentStock + inboundApprovedUnits;

      const effectiveLeadTimeDays = Math.max(
        ENGINE_CONSTANTS.MIN_EFFECTIVE_LEAD_TIME_DAYS,
        medicine.baseLeadTimeDays + state.leadTimeOffsetDays
      );

      const safetyStockUnits = Math.ceil(
        effectiveDailyRate * state.policy.safetyStockDays * facility.safetyFactor
      );
      const leadTimeDemand = effectiveDailyRate * effectiveLeadTimeDays;
      const reorderPointUnits = Math.ceil(leadTimeDemand + safetyStockUnits);
      const targetInventoryLevel = Math.ceil(
        effectiveDailyRate * state.policy.targetCoverDays + safetyStockUnits
      );

      const recommendedOrderQty =
        netAvailable <= reorderPointUnits
          ? Math.max(0, targetInventoryLevel - netAvailable)
          : 0;

      const estimatedCostUsd = recommendedOrderQty * medicine.unitCostUsd;
      const daysUntilReorder =
        effectiveDailyRate > 0
          ? Math.max(0, roundToTenths((netAvailable - reorderPointUnits) / effectiveDailyRate))
          : ENGINE_CONSTANTS.INFINITE_COVER_CAP_DAYS;

      let urgency = ProcurementUrgency.ADEQUATE;
      if (recommendedOrderQty > 0) {
        const immediateSafetyThreshold =
          leadTimeDemand + safetyStockUnits * ENGINE_CONSTANTS.IMMEDIATE_SAFETY_BUFFER_RATIO;
        urgency =
          netAvailable <= immediateSafetyThreshold ||
          (forecast?.daysOfCover ?? ENGINE_CONSTANTS.INFINITE_COVER_CAP_DAYS) <=
            effectiveLeadTimeDays
            ? ProcurementUrgency.IMMEDIATE
            : ProcurementUrgency.PLANNED;
      }

      plans.push({
        key: pKey,
        facilityId: facility.id,
        facilityName: facility.code,
        medicineId: medicine.id,
        medicineName: medicine.code,
        currentStock,
        inboundApprovedUnits,
        netAvailable,
        effectiveDailyRate,
        effectiveLeadTimeDays,
        safetyStockUnits,
        reorderPointUnits,
        recommendedOrderQty,
        estimatedCostUsd,
        orderByDays: daysUntilReorder,
        urgency,
      });
    }
  }

  plans.sort((a, b) => {
    const urgencyRank = (u: ProcurementUrgency) =>
      u === ProcurementUrgency.IMMEDIATE ? 0 : u === ProcurementUrgency.PLANNED ? 1 : 2;
    const rankDiff = urgencyRank(a.urgency) - urgencyRank(b.urgency);
    if (rankDiff !== 0) {
      return rankDiff;
    }
    return b.estimatedCostUsd - a.estimatedCostUsd;
  });

  return plans;
}

/**
 * Synthesizes explainable AI Decision Intelligence briefings from current risk forecasts,
 * expiry exposure, and feasible redistribution constraints.
 *
 * @param state - Current simulation state.
 * @param forecasts - Computed stockout forecasts.
 * @param expiryAssessments - Computed batch expiry assessments.
 * @param proposals - Computed redistribution proposals.
 * @param procurementPlans - Computed procurement plans.
 * @returns Ranked list of structured DecisionInsight recommendations.
 */
export function generateDecisionInsights(
  state: SimulationState,
  forecasts: readonly StockoutForecast[],
  expiryAssessments: readonly ExpiryAssessment[],
  proposals: readonly RedistributionProposal[],
  procurementPlans: readonly ProcurementPlan[]
): DecisionInsight[] {
  const insights: DecisionInsight[] = [];

  const proposalByRecipientPair = new Map<string, RedistributionProposal>();
  for (const prop of proposals) {
    const rKey = pairKey(prop.toFacilityId, prop.medicineId);
    if (!proposalByRecipientPair.has(rKey)) {
      proposalByRecipientPair.set(rKey, prop);
    }
  }

  const procurementByPair = new Map<string, ProcurementPlan>();
  for (const plan of procurementPlans) {
    procurementByPair.set(plan.key, plan);
  }

  for (const forecast of forecasts) {
    if (
      forecast.severity !== RiskSeverity.CRITICAL &&
      forecast.severity !== RiskSeverity.WARNING
    ) {
      continue;
    }

    const matchingProposal = proposalByRecipientPair.get(forecast.key);
    const matchingPlan = procurementByPair.get(forecast.key);

    if (matchingProposal) {
      insights.push({
        id: `insight-stockout-${forecast.key}`,
        title: `${forecast.facilityName}: ${forecast.medicineName} depletion in ${forecast.daysOfCover} days`,
        severity: forecast.severity,
        category: 'REDISTRIBUTION',
        why: `${forecast.facilityName} currently holds ${forecast.totalStock} units against ${forecast.effectiveDailyRate} units/day demand (${forecast.daysOfCover} days of cover), which falls below the ${matchingPlan?.effectiveLeadTimeDays ?? ENGINE_CONSTANTS.FALLBACK_LEAD_TIME_DAYS}-day supplier replenishment lead time.`,
        affected: `Deficit at ${forecast.facilityName} (${forecast.medicineName}); donor lot ${matchingProposal.batchCode} at ${matchingProposal.fromFacilityName} (${matchingProposal.batchExpiryDays} days remaining shelf life).`,
        tradeoffs: `Transferring ${matchingProposal.quantity} units takes ${matchingProposal.transitDays} day(s) in transit, preserves ${matchingProposal.donorPostTransferCoverDays} days of safety cover at ${matchingProposal.fromFacilityName}, and prevents ${matchingProposal.wastePreventedUnits} unit(s) of expiry waste.`,
        steps: [
          `Approve and execute FEFO transfer of ${matchingProposal.quantity} units (${matchingProposal.batchCode}) from ${matchingProposal.fromFacilityName} to ${forecast.facilityName}.`,
          `Coverage at ${forecast.facilityName} rises from ${matchingProposal.recipientCoverBeforeDays}d to ${matchingProposal.recipientCoverAfterDays}d immediately upon receipt.`,
          matchingPlan && matchingPlan.recommendedOrderQty > 0
            ? `Schedule backup supplier order of ${matchingPlan.recommendedOrderQty} units ($${matchingPlan.estimatedCostUsd.toLocaleString()}) if surge persists.`
            : `Monitor daily dispensing velocity at ${forecast.facilityName} post-transfer.`,
        ],
        linkedProposalId: matchingProposal.id,
      });
    } else if (matchingPlan && matchingPlan.recommendedOrderQty > 0) {
      insights.push({
        id: `insight-procure-${forecast.key}`,
        title: `${forecast.facilityName}: ${forecast.medicineName} requires external replenishment`,
        severity: forecast.severity,
        category: 'PROCUREMENT',
        why: `${forecast.facilityName} has ${forecast.daysOfCover} days of cover (${forecast.totalStock} units at ${forecast.effectiveDailyRate}/day) with insufficient transferable network surplus from peer facilities.`,
        affected: `${forecast.facilityName} — ${forecast.medicineName} (Reorder point: ${matchingPlan.reorderPointUnits} units; Safety stock: ${matchingPlan.safetyStockUnits} units).`,
        tradeoffs: `External replenishment incurs a ${matchingPlan.effectiveLeadTimeDays}-day supplier lead time and $${matchingPlan.estimatedCostUsd.toLocaleString()} order spend, requiring interim conservation protocols.`,
        steps: [
          `Submit immediate purchase order for ${matchingPlan.recommendedOrderQty} units ($${matchingPlan.estimatedCostUsd.toLocaleString()}).`,
          `Activate clinical substitution review if days of cover drops below ${state.policy.criticalDaysThreshold} days before delivery.`,
        ],
      });
    }
  }

  for (const assessment of expiryAssessments) {
    if (assessment.atRiskUnits <= 0) {
      continue;
    }
    const alreadyCovered = insights.some((item) =>
      item.affected.includes(assessment.batchCode)
    );
    if (alreadyCovered) {
      continue;
    }

    insights.push({
      id: `insight-expiry-${assessment.batchId}`,
      title: `${assessment.facilityName}: ${assessment.atRiskUnits} units at expiry risk (${assessment.batchCode})`,
      severity:
        assessment.expiryDays <= state.policy.expiryWarningDays / 2
          ? RiskSeverity.CRITICAL
          : RiskSeverity.WARNING,
      category: 'EXPIRY',
      why: `Batch ${assessment.batchCode} (${assessment.quantity} units) expires in ${assessment.expiryDays} days, while local consumption absorbs only ${assessment.projectedConsumedBeforeExpiry} units within that window.`,
      affected: `${assessment.facilityName} — ${assessment.medicineName}, Batch ${assessment.batchCode} ($${assessment.atRiskValueUsd.toLocaleString()} exposure).`,
      tradeoffs: `Without FEFO redistribution or prioritized clinical dispensing, ${assessment.atRiskUnits} units face write-off; outbound transfer must preserve at least ${state.policy.minRemainingShelfLifeDays} days shelf life post-transit.`,
      steps: [
        assessment.recommendedAction === ExpiryAction.REDISTRIBUTE_FEFO
          ? `Prioritize batch ${assessment.batchCode} for inter-facility FEFO transfer to deficit clinics.`
          : `Flag batch ${assessment.batchCode} for immediate FEFO dispensing priority at ${assessment.facilityName} pharmacy.`,
        `Verify cold-chain integrity and update bin labels to prevent newer lots from being picked first.`,
      ],
    });
  }

  return insights.slice(0, APP_CONFIG.MAX_INSIGHTS_DISPLAYED);
}

/**
 * Master pure computation producing the complete MedPulse Grid supply intelligence snapshot.
 * Runs in O(F*M + B log B) time with zero side effects.
 *
 * @param state - Current simulation state.
 * @returns Complete SupplyIntelligenceSnapshot covering all 5 intelligence modules.
 */
export function computeSupplyIntelligence(
  state: SimulationState
): SupplyIntelligenceSnapshot {
  const indexes = buildSupplyIndexes(state);

  const initialForecasts = computeStockoutForecasts(state, indexes);
  const initialForecastMap = new Map<string, StockoutForecast>();
  for (const forecast of initialForecasts) {
    initialForecastMap.set(forecast.key, forecast);
  }

  const proposals = generateRedistributionProposals(state, indexes, initialForecastMap);

  const approvedInboundByPair = new Map<string, number>();
  for (const proposal of proposals) {
    if (proposal.status === TransferStatus.APPROVED) {
      const key = pairKey(proposal.toFacilityId, proposal.medicineId);
      approvedInboundByPair.set(
        key,
        (approvedInboundByPair.get(key) ?? 0) + proposal.quantity
      );
    }
  }

  const forecasts = computeStockoutForecasts(state, indexes, approvedInboundByPair);
  const forecastMap = new Map<string, StockoutForecast>();
  for (const forecast of forecasts) {
    forecastMap.set(forecast.key, forecast);
  }

  const expiryAssessments = computeExpiryIntelligence(state, indexes, forecastMap);
  const procurementPlans = computeProcurementPlans(
    state,
    forecastMap,
    approvedInboundByPair
  );
  const decisionInsights = generateDecisionInsights(
    state,
    forecasts,
    expiryAssessments,
    proposals,
    procurementPlans
  );

  let criticalStockoutCount = 0;
  let earliestStockoutDays = Infinity;
  for (const forecast of forecasts) {
    if (forecast.severity === RiskSeverity.CRITICAL) {
      criticalStockoutCount += 1;
    }
    if (forecast.daysOfCover < earliestStockoutDays) {
      earliestStockoutDays = forecast.daysOfCover;
    }
  }

  let totalAtRiskExpiryUnits = 0;
  let totalAtRiskExpiryUsd = 0;
  for (const assessment of expiryAssessments) {
    totalAtRiskExpiryUnits += assessment.atRiskUnits;
    totalAtRiskExpiryUsd += assessment.atRiskValueUsd;
  }

  let pendingProposalCount = 0;
  let totalRedistributableUnits = 0;
  let totalWastePreventedUnits = 0;
  for (const proposal of proposals) {
    if (proposal.status !== TransferStatus.EXECUTED) {
      pendingProposalCount += 1;
      totalRedistributableUnits += proposal.quantity;
      totalWastePreventedUnits += proposal.wastePreventedUnits;
    }
  }

  let immediateProcurementCount = 0;
  let totalProcurementCostUsd = 0;
  for (const plan of procurementPlans) {
    if (plan.urgency === ProcurementUrgency.IMMEDIATE) {
      immediateProcurementCount += 1;
    }
    totalProcurementCostUsd += plan.estimatedCostUsd;
  }

  return {
    forecasts,
    expiryAssessments,
    proposals,
    procurementPlans,
    decisionInsights,
    summary: {
      criticalStockoutCount,
      earliestStockoutDays: Number.isFinite(earliestStockoutDays) ? earliestStockoutDays : 0,
      totalAtRiskExpiryUnits: roundToTenths(totalAtRiskExpiryUnits),
      totalAtRiskExpiryUsd: Math.round(totalAtRiskExpiryUsd),
      pendingProposalCount,
      totalRedistributableUnits,
      totalWastePreventedUnits: roundToTenths(totalWastePreventedUnits),
      immediateProcurementCount,
      totalProcurementCostUsd: Math.round(totalProcurementCostUsd),
    },
  };
}
