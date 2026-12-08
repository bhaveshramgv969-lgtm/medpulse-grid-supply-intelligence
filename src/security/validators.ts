import { INPUT_BOUNDS, POLICY_RULE_BOUNDS } from '../config/constants';
import { PolicyRulesConfig } from '../engine/types';

/**
 * Structured validation outcome returned by all MedPulse Grid input validators.
 */
export type ValidationResult<T> =
  | { readonly ok: true; readonly value: T }
  | { readonly ok: false; readonly error: string };

export interface ValidatedBatchInput {
  readonly facilityId: string;
  readonly medicineId: string;
  readonly batchCode: string;
  readonly quantity: number;
  readonly expiryDays: number;
}

export interface ValidatedConsumptionInput {
  readonly facilityId: string;
  readonly medicineId: string;
  readonly dailyRate: number;
  readonly demandSpikePercent: number;
}

const PROTOTYPE_POLLUTION_KEYS = new Set<string>([
  '__proto__',
  'constructor',
  'prototype',
]);

const SAFE_IDENTIFIER_PATTERN = /^[A-Za-z0-9_-]{2,40}$/;
const UNSAFE_TEXT_CHARS_PATTERN = /[<>"'`;\\]/g;
const CONTROL_CHARS_PATTERN = /[\u0000-\u001F\u007F]/g;

/**
 * Recursively checks an unknown payload for prototype-polluting property keys
 * (`__proto__`, `constructor`, `prototype`), including non-enumerable own keys.
 *
 * @param payload - Untrusted object or primitive value.
 * @param depth - Current recursion depth guard bounded by INPUT_BOUNDS.MAX_OBJECT_DEPTH.
 * @returns True if any prototype-polluting key is detected.
 */
export function hasPrototypePollutionKey(payload: unknown, depth = 0): boolean {
  if (
    depth > INPUT_BOUNDS.MAX_OBJECT_DEPTH ||
    payload === null ||
    typeof payload !== 'object'
  ) {
    return false;
  }

  if (Array.isArray(payload)) {
    return payload.some((item) => hasPrototypePollutionKey(item, depth + 1));
  }

  const record = payload as Record<string, unknown>;
  for (const key of Object.getOwnPropertyNames(record)) {
    if (PROTOTYPE_POLLUTION_KEYS.has(key)) {
      return true;
    }
    if (hasPrototypePollutionKey(record[key], depth + 1)) {
      return true;
    }
  }

  return false;
}

/**
 * Sanitizes free-text search or filter strings by stripping HTML/script characters,
 * control characters, and enforcing maximum character bounds.
 *
 * @param raw - Untrusted filter input string.
 * @returns Validated and sanitized filter string.
 */
export function sanitizeSearchQuery(raw: unknown): ValidationResult<string> {
  if (typeof raw !== 'string') {
    return { ok: false, error: 'Search filter must be text.' };
  }

  const cleaned = raw
    .replace(CONTROL_CHARS_PATTERN, '')
    .replace(UNSAFE_TEXT_CHARS_PATTERN, '')
    .trim()
    .slice(0, INPUT_BOUNDS.MAX_FILTER_LENGTH);

  return { ok: true, value: cleaned };
}

/**
 * Validates that a numeric input is finite, non-NaN, and within explicit inclusive bounds.
 *
 * @param raw - Untrusted numeric or numeric-string input.
 * @param fieldLabel - Human-readable field label for safe error messages.
 * @param min - Inclusive minimum allowed value.
 * @param max - Inclusive maximum allowed value.
 * @param requireInteger - When true, rejects fractional numbers.
 * @returns Validated finite number or safe structured error.
 */
export function validateBoundedNumber(
  raw: unknown,
  fieldLabel: string,
  min: number,
  max: number,
  requireInteger = false
): ValidationResult<number> {
  if (
    raw === null ||
    raw === undefined ||
    typeof raw === 'boolean' ||
    typeof raw === 'object'
  ) {
    return { ok: false, error: `${fieldLabel} must be a valid number.` };
  }

  let parsed = Number.NaN;
  if (typeof raw === 'number') {
    parsed = raw;
  } else if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (trimmed !== '') {
      parsed = Number(trimmed);
    }
  }

  if (!Number.isFinite(parsed) || Number.isNaN(parsed)) {
    return { ok: false, error: `${fieldLabel} must be a finite number.` };
  }

  if (parsed < min || parsed > max) {
    return {
      ok: false,
      error: `${fieldLabel} must be between ${min} and ${max}.`,
    };
  }

  if (requireInteger && !Number.isInteger(parsed)) {
    return { ok: false, error: `${fieldLabel} must be a whole number.` };
  }

  return { ok: true, value: parsed };
}

/**
 * Validates an identifier against safe alphanumeric/hyphen/underscore rules.
 *
 * @param raw - Untrusted identifier string.
 * @param fieldLabel - Human-readable label.
 * @param allowedValues - Optional allowlist of valid identifiers.
 * @returns Validated identifier string.
 */
export function validateSafeIdentifier(
  raw: unknown,
  fieldLabel: string,
  allowedValues?: ReadonlySet<string>
): ValidationResult<string> {
  if (typeof raw !== 'string') {
    return { ok: false, error: `${fieldLabel} is required.` };
  }

  const trimmed = raw.trim();
  if (PROTOTYPE_POLLUTION_KEYS.has(trimmed)) {
    return { ok: false, error: `${fieldLabel} contains a restricted keyword.` };
  }

  if (!SAFE_IDENTIFIER_PATTERN.test(trimmed)) {
    return {
      ok: false,
      error: `${fieldLabel} must be 2-40 characters using letters, numbers, hyphens, or underscores.`,
    };
  }

  if (allowedValues && !allowedValues.has(trimmed)) {
    return { ok: false, error: `${fieldLabel} is not recognized.` };
  }

  return { ok: true, value: trimmed };
}

/**
 * Validates an inventory batch creation or update payload.
 *
 * @param payload - Untrusted batch form payload.
 * @param allowedFacilityIds - Set of valid facility IDs.
 * @param allowedMedicineIds - Set of valid medicine IDs.
 * @returns Validated batch object or safe structured error.
 */
export function validateBatchInput(
  payload: unknown,
  allowedFacilityIds: ReadonlySet<string>,
  allowedMedicineIds: ReadonlySet<string>
): ValidationResult<ValidatedBatchInput> {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    return { ok: false, error: 'Batch input must be a structured object.' };
  }

  if (hasPrototypePollutionKey(payload)) {
    return { ok: false, error: 'Input contains prohibited property keys.' };
  }

  const record = payload as Record<string, unknown>;

  const facilityRes = validateSafeIdentifier(
    record.facilityId,
    'Facility',
    allowedFacilityIds
  );
  if (!facilityRes.ok) {
    return facilityRes;
  }

  const medicineRes = validateSafeIdentifier(
    record.medicineId,
    'Medicine',
    allowedMedicineIds
  );
  if (!medicineRes.ok) {
    return medicineRes;
  }

  const batchCodeRes = validateSafeIdentifier(record.batchCode, 'Batch code');
  if (!batchCodeRes.ok) {
    return batchCodeRes;
  }

  const qtyRes = validateBoundedNumber(
    record.quantity,
    'Batch quantity',
    INPUT_BOUNDS.MIN_TRANSFER_QUANTITY,
    INPUT_BOUNDS.MAX_QUANTITY,
    true
  );
  if (!qtyRes.ok) {
    return qtyRes;
  }

  const expiryRes = validateBoundedNumber(
    record.expiryDays,
    'Days until expiry',
    INPUT_BOUNDS.MIN_EXPIRY_DAYS,
    INPUT_BOUNDS.MAX_EXPIRY_DAYS,
    true
  );
  if (!expiryRes.ok) {
    return expiryRes;
  }

  return {
    ok: true,
    value: {
      facilityId: facilityRes.value,
      medicineId: medicineRes.value,
      batchCode: batchCodeRes.value.toUpperCase(),
      quantity: qtyRes.value,
      expiryDays: expiryRes.value,
    },
  };
}

/**
 * Validates facility-medicine daily consumption rate and spike percentage updates.
 *
 * @param payload - Untrusted consumption update payload.
 * @param allowedFacilityIds - Set of valid facility IDs.
 * @param allowedMedicineIds - Set of valid medicine IDs.
 * @returns Validated consumption update or safe structured error.
 */
export function validateConsumptionInput(
  payload: unknown,
  allowedFacilityIds: ReadonlySet<string>,
  allowedMedicineIds: ReadonlySet<string>
): ValidationResult<ValidatedConsumptionInput> {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    return { ok: false, error: 'Consumption input must be a structured object.' };
  }

  if (hasPrototypePollutionKey(payload)) {
    return { ok: false, error: 'Input contains prohibited property keys.' };
  }

  const record = payload as Record<string, unknown>;

  const facilityRes = validateSafeIdentifier(
    record.facilityId,
    'Facility',
    allowedFacilityIds
  );
  if (!facilityRes.ok) {
    return facilityRes;
  }

  const medicineRes = validateSafeIdentifier(
    record.medicineId,
    'Medicine',
    allowedMedicineIds
  );
  if (!medicineRes.ok) {
    return medicineRes;
  }

  const rateRes = validateBoundedNumber(
    record.dailyRate,
    'Daily consumption rate',
    INPUT_BOUNDS.MIN_DAILY_CONSUMPTION,
    INPUT_BOUNDS.MAX_DAILY_CONSUMPTION,
    false
  );
  if (!rateRes.ok) {
    return rateRes;
  }

  const spikeRes = validateBoundedNumber(
    record.demandSpikePercent ?? 0,
    'Demand spike percentage',
    INPUT_BOUNDS.MIN_SPIKE_PERCENT,
    INPUT_BOUNDS.MAX_SPIKE_PERCENT,
    false
  );
  if (!spikeRes.ok) {
    return spikeRes;
  }

  return {
    ok: true,
    value: {
      facilityId: facilityRes.value,
      medicineId: medicineRes.value,
      dailyRate:
        Math.round(rateRes.value * INPUT_BOUNDS.RATE_PRECISION) /
        INPUT_BOUNDS.RATE_PRECISION,
      demandSpikePercent:
        Math.round(spikeRes.value * INPUT_BOUNDS.TENTHS_PRECISION) /
        INPUT_BOUNDS.TENTHS_PRECISION,
    },
  };
}

/**
 * Validates a redistribution transfer quantity against available surplus.
 *
 * @param rawQuantity - Untrusted quantity input.
 * @param maxAvailable - Maximum allowable transfer units.
 * @returns Validated integer transfer quantity.
 */
export function validateTransferQuantity(
  rawQuantity: unknown,
  maxAvailable: number
): ValidationResult<number> {
  if (
    !Number.isFinite(maxAvailable) ||
    maxAvailable < INPUT_BOUNDS.MIN_TRANSFER_QUANTITY
  ) {
    return {
      ok: false,
      error: 'No transferable surplus is currently available for this batch.',
    };
  }

  return validateBoundedNumber(
    rawQuantity,
    'Transfer quantity',
    INPUT_BOUNDS.MIN_TRANSFER_QUANTITY,
    Math.floor(maxAvailable),
    true
  );
}

/**
 * Validates numeric and boolean policy rules without dynamic code evaluation.
 * Enforces logical ordering between critical, warning, and target cover thresholds.
 *
 * @param payload - Untrusted policy rule configuration object.
 * @returns Validated PolicyRulesConfig or safe structured error.
 */
export function validatePolicyRules(
  payload: unknown
): ValidationResult<PolicyRulesConfig> {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    return { ok: false, error: 'Policy rules must be a structured object.' };
  }

  if (hasPrototypePollutionKey(payload)) {
    return { ok: false, error: 'Policy configuration contains prohibited keys.' };
  }

  const record = payload as Record<string, unknown>;

  const critical = validateBoundedNumber(
    record.criticalDaysThreshold,
    'Critical threshold (days)',
    POLICY_RULE_BOUNDS.criticalDaysThreshold.min,
    POLICY_RULE_BOUNDS.criticalDaysThreshold.max,
    true
  );
  if (!critical.ok) return critical;

  const warning = validateBoundedNumber(
    record.warningDaysThreshold,
    'Warning threshold (days)',
    POLICY_RULE_BOUNDS.warningDaysThreshold.min,
    POLICY_RULE_BOUNDS.warningDaysThreshold.max,
    true
  );
  if (!warning.ok) return warning;

  const target = validateBoundedNumber(
    record.targetCoverDays,
    'Target cover window (days)',
    POLICY_RULE_BOUNDS.targetCoverDays.min,
    POLICY_RULE_BOUNDS.targetCoverDays.max,
    true
  );
  if (!target.ok) return target;

  const donorSafety = validateBoundedNumber(
    record.donorSafetyDays,
    'Donor safety reserve (days)',
    POLICY_RULE_BOUNDS.donorSafetyDays.min,
    POLICY_RULE_BOUNDS.donorSafetyDays.max,
    true
  );
  if (!donorSafety.ok) return donorSafety;

  const safetyStock = validateBoundedNumber(
    record.safetyStockDays,
    'Procurement safety stock (days)',
    POLICY_RULE_BOUNDS.safetyStockDays.min,
    POLICY_RULE_BOUNDS.safetyStockDays.max,
    true
  );
  if (!safetyStock.ok) return safetyStock;

  const expiryWarning = validateBoundedNumber(
    record.expiryWarningDays,
    'Expiry warning window (days)',
    POLICY_RULE_BOUNDS.expiryWarningDays.min,
    POLICY_RULE_BOUNDS.expiryWarningDays.max,
    true
  );
  if (!expiryWarning.ok) return expiryWarning;

  const minShelfLife = validateBoundedNumber(
    record.minRemainingShelfLifeDays,
    'Minimum post-transit shelf life (days)',
    POLICY_RULE_BOUNDS.minRemainingShelfLifeDays.min,
    POLICY_RULE_BOUNDS.minRemainingShelfLifeDays.max,
    true
  );
  if (!minShelfLife.ok) return minShelfLife;

  if (critical.value >= warning.value) {
    return {
      ok: false,
      error: 'Critical threshold must be strictly less than Warning threshold.',
    };
  }

  if (warning.value >= target.value) {
    return {
      ok: false,
      error: 'Warning threshold must be strictly less than Target cover window.',
    };
  }

  if (
    typeof record.enableFefoPriority !== 'boolean' ||
    typeof record.enforceColdChainMatch !== 'boolean'
  ) {
    return {
      ok: false,
      error: 'Boolean policy flags must be true or false.',
    };
  }

  return {
    ok: true,
    value: {
      criticalDaysThreshold: critical.value,
      warningDaysThreshold: warning.value,
      targetCoverDays: target.value,
      donorSafetyDays: donorSafety.value,
      safetyStockDays: safetyStock.value,
      expiryWarningDays: expiryWarning.value,
      minRemainingShelfLifeDays: minShelfLife.value,
      enableFefoPriority: record.enableFefoPriority,
      enforceColdChainMatch: record.enforceColdChainMatch,
    },
  };
}
