/**
 * Domain types and interfaces for the MedPulse Grid supply intelligence platform.
 */

export enum RiskSeverity {
  CRITICAL = 'CRITICAL',
  WARNING = 'WARNING',
  WATCH = 'WATCH',
  NOMINAL = 'NOMINAL',
}

export enum ExpiryAction {
  REDISTRIBUTE_FEFO = 'REDISTRIBUTE_FEFO',
  PRIORITIZE_DISPENSING = 'PRIORITIZE_DISPENSING',
  QUARANTINE_WRITEOFF = 'QUARANTINE_WRITEOFF',
  MONITOR_NORMAL = 'MONITOR_NORMAL',
}

export enum TransferStatus {
  PROPOSED = 'PROPOSED',
  APPROVED = 'APPROVED',
  EXECUTED = 'EXECUTED',
}

export enum ProcurementUrgency {
  IMMEDIATE = 'IMMEDIATE',
  PLANNED = 'PLANNED',
  ADEQUATE = 'ADEQUATE',
}

export type ScenarioId = 'baseline' | 'surge' | 'supply_delay' | 'expiry_wave';

export interface Facility {
  readonly id: string;
  readonly code: string;
  readonly name: string;
  readonly region: string;
  readonly safetyFactor: number;
  readonly maxStorageCapacity: number;
  readonly position: {
    readonly x: number;
    readonly y: number;
  };
}

export interface Medicine {
  readonly id: string;
  readonly code: string;
  readonly name: string;
  readonly genericClass: string;
  readonly unit: string;
  readonly unitCostUsd: number;
  readonly baseLeadTimeDays: number;
  readonly coldChainRequired: boolean;
}

export interface TransitRoute {
  readonly fromFacilityId: string;
  readonly toFacilityId: string;
  readonly transitDays: number;
  readonly maxShipmentUnits: number;
  readonly coldChainQualified: boolean;
}

export interface InventoryBatch {
  readonly id: string;
  readonly batchCode: string;
  readonly facilityId: string;
  readonly medicineId: string;
  readonly quantity: number;
  readonly expiryDays: number;
}

export interface ConsumptionProfile {
  readonly facilityId: string;
  readonly medicineId: string;
  readonly dailyRate: number;
  readonly demandSpikePercent: number;
}

export interface PolicyRulesConfig {
  readonly criticalDaysThreshold: number;
  readonly warningDaysThreshold: number;
  readonly targetCoverDays: number;
  readonly donorSafetyDays: number;
  readonly safetyStockDays: number;
  readonly expiryWarningDays: number;
  readonly minRemainingShelfLifeDays: number;
  readonly enableFefoPriority: boolean;
  readonly enforceColdChainMatch: boolean;
}

export interface ScenarioPreset {
  readonly id: ScenarioId;
  readonly label: string;
  readonly description: string;
  readonly demandMultiplier: number;
  readonly leadTimeOffsetDays: number;
  readonly expiryCompressionDays: number;
}

export interface StockoutForecast {
  readonly key: string;
  readonly facilityId: string;
  readonly facilityName: string;
  readonly medicineId: string;
  readonly medicineName: string;
  readonly totalStock: number;
  readonly effectiveDailyRate: number;
  readonly daysOfCover: number;
  readonly projectedStockoutDateIso: string | null;
  readonly severity: RiskSeverity;
  readonly forecastCurve: readonly number[];
  readonly inboundApprovedUnits: number;
}

export interface ExpiryAssessment {
  readonly batchId: string;
  readonly batchCode: string;
  readonly facilityId: string;
  readonly facilityName: string;
  readonly medicineId: string;
  readonly medicineName: string;
  readonly quantity: number;
  readonly expiryDays: number;
  readonly projectedConsumedBeforeExpiry: number;
  readonly atRiskUnits: number;
  readonly atRiskValueUsd: number;
  readonly recommendedAction: ExpiryAction;
}

export interface RedistributionProposal {
  readonly id: string;
  readonly fromFacilityId: string;
  readonly fromFacilityName: string;
  readonly toFacilityId: string;
  readonly toFacilityName: string;
  readonly medicineId: string;
  readonly medicineName: string;
  readonly batchId: string;
  readonly batchCode: string;
  readonly batchExpiryDays: number;
  readonly quantity: number;
  readonly transitDays: number;
  readonly donorPostTransferCoverDays: number;
  readonly recipientCoverBeforeDays: number;
  readonly recipientCoverAfterDays: number;
  readonly wastePreventedUnits: number;
  readonly status: TransferStatus;
}

export interface ProcurementPlan {
  readonly key: string;
  readonly facilityId: string;
  readonly facilityName: string;
  readonly medicineId: string;
  readonly medicineName: string;
  readonly currentStock: number;
  readonly inboundApprovedUnits: number;
  readonly netAvailable: number;
  readonly effectiveDailyRate: number;
  readonly effectiveLeadTimeDays: number;
  readonly safetyStockUnits: number;
  readonly reorderPointUnits: number;
  readonly recommendedOrderQty: number;
  readonly estimatedCostUsd: number;
  readonly orderByDays: number;
  readonly urgency: ProcurementUrgency;
}

export interface DecisionInsight {
  readonly id: string;
  readonly title: string;
  readonly severity: RiskSeverity;
  readonly category: 'STOCKOUT' | 'EXPIRY' | 'REDISTRIBUTION' | 'PROCUREMENT';
  readonly why: string;
  readonly affected: string;
  readonly tradeoffs: string;
  readonly steps: readonly string[];
  readonly linkedProposalId?: string;
}

export interface AuditLogEntry {
  readonly id: string;
  readonly timestampIso: string;
  readonly actionType: 'PROPOSAL_APPROVED' | 'TRANSFER_EXECUTED' | 'BATCH_ADDED' | 'ORDER_LOGGED' | 'POLICY_UPDATED';
  readonly summary: string;
  readonly proposalId?: string;
}

export interface SimulationState {
  readonly facilities: readonly Facility[];
  readonly medicines: readonly Medicine[];
  readonly routes: readonly TransitRoute[];
  readonly batches: readonly InventoryBatch[];
  readonly consumptionProfiles: readonly ConsumptionProfile[];
  readonly policy: PolicyRulesConfig;
  readonly demandMultiplier: number;
  readonly leadTimeOffsetDays: number;
  readonly expiryCompressionDays: number;
  readonly approvedProposalIds: readonly string[];
  readonly executedProposalIds: readonly string[];
  readonly orderedProcurementKeys: readonly string[];
  readonly auditLog: readonly AuditLogEntry[];
  readonly asOfIso: string;
}

export interface SupplyIntelligenceSnapshot {
  readonly forecasts: readonly StockoutForecast[];
  readonly expiryAssessments: readonly ExpiryAssessment[];
  readonly proposals: readonly RedistributionProposal[];
  readonly procurementPlans: readonly ProcurementPlan[];
  readonly decisionInsights: readonly DecisionInsight[];
  readonly summary: {
    readonly criticalStockoutCount: number;
    readonly earliestStockoutDays: number;
    readonly totalAtRiskExpiryUnits: number;
    readonly totalAtRiskExpiryUsd: number;
    readonly pendingProposalCount: number;
    readonly totalRedistributableUnits: number;
    readonly totalWastePreventedUnits: number;
    readonly immediateProcurementCount: number;
    readonly totalProcurementCostUsd: number;
  };
}
