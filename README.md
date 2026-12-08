# MedPulse Grid — AI Healthcare Medicine Supply Intelligence & Redistribution Platform

MedPulse Grid is a deterministic healthcare supply-chain intelligence platform built with React, TypeScript, and Tailwind CSS. It models multi-facility medicine inventory (**Facility A**, **Facility B**, **Facility C** across **Medicine X**, **Medicine Y**, **Medicine Z**), detects impending stockouts and expiry exposure, computes FEFO-prioritized inter-facility transfers, and generates supplier procurement schedules with explainable staff briefings.

## Architecture

- **`src/config/constants.ts`**: Centralized risk thresholds, input validation bounds, policy rule bounds, canvas configuration, scenario presets, and baseline multi-facility inventory seeds. Zero magic numbers appear in UI or engine modules.
- **`src/engine/types.ts`**: Strict TypeScript domain contracts and standard enums (`RiskSeverity`, `ExpiryAction`, `TransferStatus`, `ProcurementUrgency`).
- **`src/engine/supplyEngine.ts`**: Pure deterministic forecasting, expiry scoring, FEFO redistribution matching, procurement planning, explainable decision briefings, and idempotent transfer execution.
- **`src/engine/verificationSuite.ts`**: Shared automated verification runner powering both the Vitest suite and the in-app **Run Verification Suite** modal.
- **`src/security/validators.ts`**: Schema validators, bounded numeric checks, filter sanitization, and recursive prototype-pollution guards (`__proto__`, `constructor`, `prototype`).
- **`src/components/`**: Accessible, high-contrast clinical workspace modules (`Header`, `WorkspaceControls`, `SupplyNetworkCanvas`, `DecisionIntelligenceSection`, `StockoutSection`, `RedistributionSection`, `ExpirySection`, `ProcurementSection`, `BatchModal`, `PolicyRulesModal`, `VerificationModal`).
- **`src/tests/supplyEngine.test.ts`**: Vitest automated test suite covering forecasting, FEFO idempotency, procurement scaling, security rejections, and large-network performance.

## Supply Intelligence Logic

1. **Predictive Stockout Intelligence**: Computes effective daily demand (`dailyRate * demandMultiplier * (1 + spike%)`), remaining days of cover, projected stockout date, and 30-day depletion curves. Under baseline consumption (`1.25 units/day`), Facility A's `5 units` of Medicine X deplete in **4.0 days** (`CRITICAL`).
2. **Medicine Expiry Intelligence**: Evaluates each batch against local consumption prior to expiry (accounting for earlier-expiring peer lots), quantifying at-risk units and USD exposure and recommending **Redistribute First (FEFO)**, **Prioritize Dispensing**, or **Quarantine / Write-Off**.
3. **Smart Resource Redistribution**: Ranks deficit clinics by lowest days of cover, sorts eligible donor lots by earliest expiry (FEFO), and runs greedy capacity- and shelf-life-constrained matching while preserving each donor's safety reserve (`14 days` default). Transfers are strictly **idempotent** via executed proposal tracking.
4. **Intelligent Procurement Planning**: Calculates safety stock (`dailyRate * safetyStockDays * facilitySafetyFactor`), lead-time demand, reorder points, net available inventory (including approved inbound transfers), and recommended order quantities.
5. **AI Decision Intelligence**: Generates explainable operational briefings detailing why each risk occurs, affected facilities and batches, constraints/trade-offs, and direct staff action steps.

## Time & Space Complexity

- **Index Construction (`buildSupplyIndexes`)**: `O(F + M + R + B)` using `Map` lookups for `O(1)` resolution of facilities, medicines, directed routes, and facility-medicine pairs.
- **Stockout & Procurement Evaluation**: `O(F * M)` single pass (`O(F * M * H)` for the fixed 30-day curve).
- **Expiry & FEFO Redistribution**: `O(B log B)` batch sorting per medicine + `O(F log F)` recipient sorting + `O(D + R)` greedy donor-recipient matching.
- **Space Complexity**: `O(F * M + B)` with memoized derivations (`useMemo` / `useCallback`) keeping slider interactions well within a `<16ms` frame budget.

## Security Controls

- **Strict Content Security Policy** in `index.html` (`default-src 'self'; script-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'`).
- **Zero Dynamic Evaluation or Raw HTML Injection**: No `eval()`, `new Function()`, or `dangerouslySetInnerHTML`. Policy rules are evaluated via bounded numeric/boolean validation.
- **Input Validation & Sanitization**: `src/security/validators.ts` rejects `NaN`, `Infinity`, negative values, out-of-range quantities, invalid identifiers, and prototype-polluting keys, returning safe structured messages without exposing stack traces.

## Accessibility

- Semantic landmarks (`<header>`, `<nav>`, `<main>`, `<section>`, `<footer>`) and skip-to-content link.
- WCAG AA/AAA high-contrast surfaces, explicit text + icon pairing on all status indicators (never color-only), tabular numerals (`tabular-nums`), visible `focus-visible` outlines, keyboard `Escape` support on dialogs, `prefers-reduced-motion` support on the `<canvas>`, and `aria-live="polite"` announcements.

## Running Tests & Build

```bash
npm test      # Run Vitest unit & performance test suite
npm run lint  # Run TypeScript typechecking
npm run build # Build production bundle
```
