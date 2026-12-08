import {
  ConsumptionProfile,
  Facility,
  InventoryBatch,
  Medicine,
  PolicyRulesConfig,
  ScenarioId,
  ScenarioPreset,
  SimulationState,
  TransitRoute,
} from '../engine/types';

/**
 * Centralized application, risk, validation bounds, canvas geometry, and seed configuration.
 * All domain thresholds and numeric constants live here to eliminate magic numbers.
 */

export const APP_CONFIG = {
  NAME: 'MedPulse Grid',
  SUBTITLE: 'Healthcare Medicine Supply Intelligence & Redistribution Platform',
  STORAGE_KEY: 'medpulse_grid_state_v1',
  BASELINE_DATE_ISO: '2026-12-08T08:00:00.000Z',
  FORECAST_HORIZON_DAYS: 30,
  MS_PER_DAY: 86_400_000,
  MAX_AUDIT_LOG_ENTRIES: 60,
  VISIBLE_AUDIT_LOG_ENTRIES: 12,
  MAX_INSIGHTS_DISPLAYED: 6,
} as const;

export const ENGINE_CONSTANTS = {
  INFINITE_COVER_CAP_DAYS: 999,
  MAX_FORECAST_DATE_HORIZON_DAYS: 365,
  RATE_ROUNDING_PRECISION: 1000,
  TENTHS_ROUNDING_PRECISION: 10,
  PERCENT_DIVISOR: 100,
  IMMEDIATE_SAFETY_BUFFER_RATIO: 0.5,
  MIN_ARRIVAL_EXPIRY_DAYS: 1,
  MIN_EFFECTIVE_LEAD_TIME_DAYS: 1,
  FALLBACK_LEAD_TIME_DAYS: 6,
  CONSUMPTION_ADJUST_STEP: 0.25,
  MIN_INLINE_DAILY_RATE: 0.25,
} as const;

export const RISK_THRESHOLDS = {
  CRITICAL_DAYS_OF_COVER: 5,
  WARNING_DAYS_OF_COVER: 10,
  WATCH_DAYS_OF_COVER: 15,
  TARGET_COVER_DAYS: 21,
  DONOR_SAFETY_DAYS: 14,
  SAFETY_STOCK_DAYS: 7,
  EXPIRY_CRITICAL_DAYS: 15,
  EXPIRY_WARNING_DAYS: 45,
  MIN_REMAINING_SHELF_LIFE_DAYS: 3,
} as const;

export const DEFAULT_POLICY_RULES: PolicyRulesConfig = {
  criticalDaysThreshold: RISK_THRESHOLDS.CRITICAL_DAYS_OF_COVER,
  warningDaysThreshold: RISK_THRESHOLDS.WARNING_DAYS_OF_COVER,
  targetCoverDays: RISK_THRESHOLDS.TARGET_COVER_DAYS,
  donorSafetyDays: RISK_THRESHOLDS.DONOR_SAFETY_DAYS,
  safetyStockDays: RISK_THRESHOLDS.SAFETY_STOCK_DAYS,
  expiryWarningDays: RISK_THRESHOLDS.EXPIRY_WARNING_DAYS,
  minRemainingShelfLifeDays: RISK_THRESHOLDS.MIN_REMAINING_SHELF_LIFE_DAYS,
  enableFefoPriority: true,
  enforceColdChainMatch: true,
};

export const POLICY_RULE_BOUNDS = {
  criticalDaysThreshold: { min: 1, max: 14 },
  warningDaysThreshold: { min: 3, max: 30 },
  targetCoverDays: { min: 7, max: 60 },
  donorSafetyDays: { min: 5, max: 45 },
  safetyStockDays: { min: 2, max: 30 },
  expiryWarningDays: { min: 7, max: 180 },
  minRemainingShelfLifeDays: { min: 1, max: 30 },
} as const;

export const INPUT_BOUNDS = {
  MIN_QUANTITY: 0,
  MAX_QUANTITY: 1_000_000,
  MIN_TRANSFER_QUANTITY: 1,
  MIN_DAILY_CONSUMPTION: 0.01,
  MAX_DAILY_CONSUMPTION: 50_000,
  MIN_SPIKE_PERCENT: -50,
  MAX_SPIKE_PERCENT: 300,
  MIN_DEMAND_MULTIPLIER: 0.5,
  MAX_DEMAND_MULTIPLIER: 2.5,
  DEMAND_SLIDER_STEP: 0.05,
  MIN_LEAD_TIME_OFFSET_DAYS: 0,
  MAX_LEAD_TIME_OFFSET_DAYS: 14,
  LEAD_TIME_SLIDER_STEP: 1,
  MIN_EXPIRY_DAYS: 1,
  MAX_EXPIRY_DAYS: 1_825,
  MAX_FILTER_LENGTH: 80,
  MAX_BATCH_CODE_LENGTH: 40,
  MAX_OBJECT_DEPTH: 8,
  RATE_PRECISION: 100,
  TENTHS_PRECISION: 10,
} as const;

export const CHART_CONFIG = {
  SPARKLINE_WIDTH: 96,
  SPARKLINE_HEIGHT: 28,
  SPARKLINE_PADDING_Y: 2,
  SPARKLINE_STROKE_WIDTH: 1.75,
} as const;

export const BENCHMARK_CONFIG = {
  STRESS_FACILITY_COUNT: 30,
  STRESS_MEDICINE_COUNT: 10,
  UNIT_TEST_FACILITY_COUNT: 50,
  UNIT_TEST_MEDICINE_COUNT: 10,
  MAX_ACCEPTABLE_RUNTIME_MS: 250,
} as const;

export const CANVAS_CONFIG = {
  LOGICAL_WIDTH: 720,
  LOGICAL_HEIGHT: 340,
  GRID_SPACING: 40,
  NODE_RADIUS: 28,
  NODE_HIT_PADDING: 10,
  SELECTED_RING_OFFSET: 7,
  RING_WIDTH: 4,
  CORRIDOR_LANE_OFFSET: 8,
  PARTICLE_RADIUS: 4.5,
  LABEL_OFFSET_Y: 16,
  SUBLABEL_OFFSET_Y: 31,
  EDGE_LABEL_OFFSET: 14,
  PARTICLE_CYCLE_MS: 2600,
  COLORS: {
    BACKGROUND: '#F8FAFC',
    GRID_LINE: '#E2E8F0',
    ROUTE_IDLE: '#CBD5E1',
    ROUTE_ACTIVE: '#0369A1',
    ROUTE_APPROVED: '#15803D',
    NODE_FILL: '#FFFFFF',
    NODE_STROKE: '#94A3B8',
    NODE_SELECTED: '#0F4C81',
    CRITICAL: '#B91C1C',
    WARNING: '#B45309',
    NOMINAL: '#15803D',
    TEXT_PRIMARY: '#0F172A',
    TEXT_MUTED: '#475569',
  },
} as const;

export const SEED_FACILITIES: readonly Facility[] = [
  {
    id: 'FAC-A',
    code: 'Facility A',
    name: 'Facility A — Metro General',
    region: 'North Clinical Hub',
    safetyFactor: 1.15,
    maxStorageCapacity: 400,
    position: { x: 0.2, y: 0.34 },
  },
  {
    id: 'FAC-B',
    code: 'Facility B',
    name: 'Facility B — Regional Trauma',
    region: 'East Logistics Corridor',
    safetyFactor: 1.0,
    maxStorageCapacity: 500,
    position: { x: 0.78, y: 0.28 },
  },
  {
    id: 'FAC-C',
    code: 'Facility C',
    name: 'Facility C — Valley Care',
    region: 'South Valley District',
    safetyFactor: 1.1,
    maxStorageCapacity: 450,
    position: { x: 0.5, y: 0.76 },
  },
];

export const SEED_MEDICINES: readonly Medicine[] = [
  {
    id: 'MED-X',
    code: 'Medicine X',
    name: 'Medicine X (Epinephrine 0.3mg)',
    genericClass: 'Emergency Anaphylaxis',
    unit: 'units',
    unitCostUsd: 42,
    baseLeadTimeDays: 6,
    coldChainRequired: true,
  },
  {
    id: 'MED-Y',
    code: 'Medicine Y',
    name: 'Medicine Y (Ceftriaxone 1g IV)',
    genericClass: 'Broad-Spectrum Antibiotic',
    unit: 'units',
    unitCostUsd: 18,
    baseLeadTimeDays: 5,
    coldChainRequired: false,
  },
  {
    id: 'MED-Z',
    code: 'Medicine Z',
    name: 'Medicine Z (Insulin Glargine)',
    genericClass: 'Endocrine Critical Care',
    unit: 'units',
    unitCostUsd: 64,
    baseLeadTimeDays: 7,
    coldChainRequired: true,
  },
];

export const SEED_TRANSIT_ROUTES: readonly TransitRoute[] = [
  { fromFacilityId: 'FAC-A', toFacilityId: 'FAC-B', transitDays: 1, maxShipmentUnits: 120, coldChainQualified: true },
  { fromFacilityId: 'FAC-B', toFacilityId: 'FAC-A', transitDays: 1, maxShipmentUnits: 120, coldChainQualified: true },
  { fromFacilityId: 'FAC-A', toFacilityId: 'FAC-C', transitDays: 1.5, maxShipmentUnits: 100, coldChainQualified: true },
  { fromFacilityId: 'FAC-C', toFacilityId: 'FAC-A', transitDays: 1.5, maxShipmentUnits: 100, coldChainQualified: true },
  { fromFacilityId: 'FAC-B', toFacilityId: 'FAC-C', transitDays: 1, maxShipmentUnits: 120, coldChainQualified: true },
  { fromFacilityId: 'FAC-C', toFacilityId: 'FAC-B', transitDays: 1, maxShipmentUnits: 120, coldChainQualified: true },
];

/**
 * Exact multi-facility baseline batch inventory:
 * - Medicine X: Facility A = 5, Facility B = 100 (55 + 45), Facility C = 20
 * - Medicine Y: Facility A = 80 (50 + 30), Facility B = 10, Facility C = 15
 * - Medicine Z: Facility A = 20, Facility B = 15, Facility C = 120 (55 + 65)
 */
export const SEED_INVENTORY_BATCHES: readonly InventoryBatch[] = [
  {
    id: 'batch-medx-a-101',
    batchCode: 'MX-A101',
    facilityId: 'FAC-A',
    medicineId: 'MED-X',
    quantity: 5,
    expiryDays: 60,
  },
  {
    id: 'batch-medx-b-201',
    batchCode: 'MX-B201',
    facilityId: 'FAC-B',
    medicineId: 'MED-X',
    quantity: 55,
    expiryDays: 25,
  },
  {
    id: 'batch-medx-b-202',
    batchCode: 'MX-B202',
    facilityId: 'FAC-B',
    medicineId: 'MED-X',
    quantity: 45,
    expiryDays: 95,
  },
  {
    id: 'batch-medx-c-301',
    batchCode: 'MX-C301',
    facilityId: 'FAC-C',
    medicineId: 'MED-X',
    quantity: 20,
    expiryDays: 75,
  },
  {
    id: 'batch-medy-a-102',
    batchCode: 'MY-A102',
    facilityId: 'FAC-A',
    medicineId: 'MED-Y',
    quantity: 50,
    expiryDays: 24,
  },
  {
    id: 'batch-medy-a-103',
    batchCode: 'MY-A103',
    facilityId: 'FAC-A',
    medicineId: 'MED-Y',
    quantity: 30,
    expiryDays: 110,
  },
  {
    id: 'batch-medy-b-203',
    batchCode: 'MY-B203',
    facilityId: 'FAC-B',
    medicineId: 'MED-Y',
    quantity: 10,
    expiryDays: 65,
  },
  {
    id: 'batch-medy-c-302',
    batchCode: 'MY-C302',
    facilityId: 'FAC-C',
    medicineId: 'MED-Y',
    quantity: 15,
    expiryDays: 55,
  },
  {
    id: 'batch-medz-a-104',
    batchCode: 'MZ-A104',
    facilityId: 'FAC-A',
    medicineId: 'MED-Z',
    quantity: 20,
    expiryDays: 70,
  },
  {
    id: 'batch-medz-b-204',
    batchCode: 'MZ-B204',
    facilityId: 'FAC-B',
    medicineId: 'MED-Z',
    quantity: 15,
    expiryDays: 85,
  },
  {
    id: 'batch-medz-c-303',
    batchCode: 'MZ-C303',
    facilityId: 'FAC-C',
    medicineId: 'MED-Z',
    quantity: 55,
    expiryDays: 24,
  },
  {
    id: 'batch-medz-c-304',
    batchCode: 'MZ-C304',
    facilityId: 'FAC-C',
    medicineId: 'MED-Z',
    quantity: 65,
    expiryDays: 120,
  },
];

/**
 * Baseline daily consumption profiles.
 * Facility A Medicine X: 5 units / 1.25 units per day = 4.0 days of cover (~4 days).
 */
export const SEED_CONSUMPTION_PROFILES: readonly ConsumptionProfile[] = [
  { facilityId: 'FAC-A', medicineId: 'MED-X', dailyRate: 1.25, demandSpikePercent: 0 },
  { facilityId: 'FAC-B', medicineId: 'MED-X', dailyRate: 2.0, demandSpikePercent: 0 },
  { facilityId: 'FAC-C', medicineId: 'MED-X', dailyRate: 1.5, demandSpikePercent: 0 },
  { facilityId: 'FAC-A', medicineId: 'MED-Y', dailyRate: 1.8, demandSpikePercent: 0 },
  { facilityId: 'FAC-B', medicineId: 'MED-Y', dailyRate: 2.2, demandSpikePercent: 0 },
  { facilityId: 'FAC-C', medicineId: 'MED-Y', dailyRate: 1.8, demandSpikePercent: 0 },
  { facilityId: 'FAC-A', medicineId: 'MED-Z', dailyRate: 2.5, demandSpikePercent: 0 },
  { facilityId: 'FAC-B', medicineId: 'MED-Z', dailyRate: 3.2, demandSpikePercent: 0 },
  { facilityId: 'FAC-C', medicineId: 'MED-Z', dailyRate: 2.0, demandSpikePercent: 0 },
];

export const SCENARIO_PRESETS: Record<ScenarioId, ScenarioPreset> = {
  baseline: {
    id: 'baseline',
    label: 'Baseline Operations',
    description: 'Standard regional demand velocity and nominal supplier lead times.',
    demandMultiplier: 1.0,
    leadTimeOffsetDays: 0,
    expiryCompressionDays: 0,
  },
  surge: {
    id: 'surge',
    label: 'Seasonal Surge',
    description: '1.6x acute demand surge across emergency and inpatient wards.',
    demandMultiplier: 1.6,
    leadTimeOffsetDays: 1,
    expiryCompressionDays: 0,
  },
  supply_delay: {
    id: 'supply_delay',
    label: 'Supplier Delay',
    description: 'Regional cold-chain disruption adding +5 days to external replenishment lead times.',
    demandMultiplier: 1.15,
    leadTimeOffsetDays: 5,
    expiryCompressionDays: 0,
  },
  expiry_wave: {
    id: 'expiry_wave',
    label: 'Expiry Audit',
    description: 'Accelerated 10-day shelf-life compression requiring immediate FEFO transfers.',
    demandMultiplier: 1.0,
    leadTimeOffsetDays: 0,
    expiryCompressionDays: 10,
  },
};

/**
 * Creates a fresh deep-cloned initial SimulationState with baseline facility and batch seeds.
 *
 * @returns Initialized SimulationState snapshot.
 */
export function createInitialSimulationState(): SimulationState {
  return {
    facilities: SEED_FACILITIES,
    medicines: SEED_MEDICINES,
    routes: SEED_TRANSIT_ROUTES,
    batches: SEED_INVENTORY_BATCHES.map((batch) => ({ ...batch })),
    consumptionProfiles: SEED_CONSUMPTION_PROFILES.map((profile) => ({ ...profile })),
    policy: { ...DEFAULT_POLICY_RULES },
    demandMultiplier: 1.0,
    leadTimeOffsetDays: 0,
    expiryCompressionDays: 0,
    approvedProposalIds: [],
    executedProposalIds: [],
    orderedProcurementKeys: [],
    auditLog: [],
    asOfIso: APP_CONFIG.BASELINE_DATE_ISO,
  };
}
