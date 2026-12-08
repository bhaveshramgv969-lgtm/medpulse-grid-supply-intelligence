import React, { memo, useMemo, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Eye,
  Minus,
  Plus,
  Search,
} from 'lucide-react';
import { CHART_CONFIG, ENGINE_CONSTANTS } from '../config/constants';
import { RiskSeverity, StockoutForecast } from '../engine/types';
import { sanitizeSearchQuery } from '../security/validators';

export interface StockoutSectionProps {
  forecasts: readonly StockoutForecast[];
  selectedFacilityId: string | 'ALL';
  onUpdateConsumptionRate: (
    facilityId: string,
    medicineId: string,
    nextRate: number
  ) => void;
}

/**
 * Compact inline SVG sparkline depicting 30-day projected inventory depletion.
 */
const DepletionSparkline: React.FC<{
  curve: readonly number[];
  severity: RiskSeverity;
}> = memo(({ curve, severity }) => {
  const width = CHART_CONFIG.SPARKLINE_WIDTH;
  const height = CHART_CONFIG.SPARKLINE_HEIGHT;
  const padY = CHART_CONFIG.SPARKLINE_PADDING_Y;
  const maxVal = Math.max(1, ...curve);
  const points = curve
    .map((val, idx) => {
      const x = (idx / Math.max(1, curve.length - 1)) * width;
      const y = height - (val / maxVal) * (height - padY * 2) - padY;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');

  const strokeColor =
    severity === RiskSeverity.CRITICAL
      ? '#B91C1C'
      : severity === RiskSeverity.WARNING
      ? '#B45309'
      : severity === RiskSeverity.WATCH
      ? '#0369A1'
      : '#15803D';

  return (
    <svg
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      className="overflow-visible"
      role="img"
      aria-label={`30-day depletion trajectory starting at ${curve[0] ?? 0} units and ending at ${curve[curve.length - 1] ?? 0} units`}
    >
      <line
        x1={0}
        y1={height - padY}
        x2={width}
        y2={height - padY}
        stroke="#E2E8F0"
        strokeWidth={1}
      />
      <polyline
        fill="none"
        stroke={strokeColor}
        strokeWidth={CHART_CONFIG.SPARKLINE_STROKE_WIDTH}
        strokeLinecap="round"
        strokeLinejoin="round"
        points={points}
      />
    </svg>
  );
});

DepletionSparkline.displayName = 'DepletionSparkline';

/**
 * Predictive Stockout Intelligence table with validated search filtering,
 * days-of-cover indicators, depletion curves, and inline rate adjustments.
 */
export const StockoutSection: React.FC<StockoutSectionProps> = memo(
  ({ forecasts, selectedFacilityId, onUpdateConsumptionRate }) => {
    const [rawQuery, setRawQuery] = useState('');
    const [severityFilter, setSeverityFilter] = useState<RiskSeverity | 'ALL'>('ALL');

    const sanitizedQuery = useMemo(() => {
      const res = sanitizeSearchQuery(rawQuery);
      return res.ok ? res.value.toLowerCase() : '';
    }, [rawQuery]);

    const filteredForecasts = useMemo(() => {
      return forecasts.filter((item) => {
        if (selectedFacilityId !== 'ALL' && item.facilityId !== selectedFacilityId) {
          return false;
        }
        if (severityFilter !== 'ALL' && item.severity !== severityFilter) {
          return false;
        }
        if (sanitizedQuery) {
          const haystack = `${item.facilityName} ${item.medicineName} ${item.severity}`.toLowerCase();
          if (!haystack.includes(sanitizedQuery)) {
            return false;
          }
        }
        return true;
      });
    }, [forecasts, selectedFacilityId, severityFilter, sanitizedQuery]);

    const renderSeverityBadge = (severity: RiskSeverity) => {
      switch (severity) {
        case RiskSeverity.CRITICAL:
          return (
            <span className="inline-flex items-center gap-1 rounded border border-red-200 bg-red-50 px-2 py-0.5 text-xs font-semibold text-red-800 whitespace-nowrap">
              <AlertCircle className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Critical</span>
            </span>
          );
        case RiskSeverity.WARNING:
          return (
            <span className="inline-flex items-center gap-1 rounded border border-amber-200 bg-amber-50 px-2 py-0.5 text-xs font-semibold text-amber-800 whitespace-nowrap">
              <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Warning</span>
            </span>
          );
        case RiskSeverity.WATCH:
          return (
            <span className="inline-flex items-center gap-1 rounded border border-sky-200 bg-sky-50 px-2 py-0.5 text-xs font-semibold text-sky-800 whitespace-nowrap">
              <Eye className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Watch</span>
            </span>
          );
        default:
          return (
            <span className="inline-flex items-center gap-1 rounded border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-xs font-semibold text-emerald-800 whitespace-nowrap">
              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Nominal</span>
            </span>
          );
      }
    };

    return (
      <section
        id="inventory"
        aria-labelledby="stockout-heading"
        className="rounded-lg border border-slate-200 bg-white p-5"
      >
        <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 id="stockout-heading" className="text-base font-semibold text-slate-900">
              Predictive Stockout Intelligence
            </h2>
            <p className="text-xs text-slate-500">
              Real-time days-of-cover, depletion dates, and 30-day burn curves across facility inventory.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search
                className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-400"
                aria-hidden="true"
              />
              <input
                type="search"
                value={rawQuery}
                onChange={(e) => setRawQuery(e.target.value)}
                placeholder="Filter facility or medicine"
                aria-label="Filter stockout forecasts by facility or medicine"
                className="w-52 rounded-md border border-slate-300 bg-white py-1.5 pl-8 pr-3 text-xs text-slate-900 placeholder:text-slate-400"
              />
            </div>

            <div
              role="group"
              aria-label="Filter by severity"
              className="inline-flex items-center gap-1 rounded-md bg-slate-100 p-1"
            >
              {(
                ['ALL', RiskSeverity.CRITICAL, RiskSeverity.WARNING, RiskSeverity.NOMINAL] as const
              ).map((level) => (
                <button
                  key={level}
                  type="button"
                  onClick={() => setSeverityFilter(level)}
                  aria-pressed={severityFilter === level}
                  className={`rounded px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    severityFilter === level
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {level === 'ALL' ? 'All' : level.charAt(0) + level.slice(1).toLowerCase()}
                </button>
              ))}
            </div>
          </div>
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
                  On Hand
                </th>
                <th scope="col" className="py-2.5 pr-4 text-right font-semibold">
                  Daily Burn
                </th>
                <th scope="col" className="py-2.5 pr-4 text-right font-semibold">
                  Days Cover
                </th>
                <th scope="col" className="py-2.5 pr-4 font-semibold">
                  Projected Stockout
                </th>
                <th scope="col" className="py-2.5 pr-4 font-semibold">
                  Risk Status
                </th>
                <th scope="col" className="py-2.5 text-right font-semibold">
                  30d Curve
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredForecasts.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-8 text-center text-slate-500">
                    No stockout records match your active filter criteria.
                  </td>
                </tr>
              ) : (
                filteredForecasts.map((item) => {
                  const stockoutDateText = item.projectedStockoutDateIso
                    ? new Date(item.projectedStockoutDateIso).toLocaleDateString('en-US', {
                        month: 'short',
                        day: 'numeric',
                      })
                    : `Stable (>${ENGINE_CONSTANTS.MAX_FORECAST_DATE_HORIZON_DAYS}d)`;

                  const decreasedRate = Math.max(
                    ENGINE_CONSTANTS.MIN_INLINE_DAILY_RATE,
                    Math.round(
                      (item.effectiveDailyRate - ENGINE_CONSTANTS.CONSUMPTION_ADJUST_STEP) *
                        100
                    ) / 100
                  );
                  const increasedRate =
                    Math.round(
                      (item.effectiveDailyRate + ENGINE_CONSTANTS.CONSUMPTION_ADJUST_STEP) *
                        100
                    ) / 100;

                  return (
                    <tr key={item.key} className="hover:bg-slate-50/80 transition-colors">
                      <td className="py-2.5 pr-4 font-medium text-slate-900 whitespace-nowrap">
                        {item.facilityName}
                      </td>
                      <td className="py-2.5 pr-4 text-slate-700 whitespace-nowrap">
                        {item.medicineName}
                      </td>
                      <td className="py-2.5 pr-4 text-right font-mono font-semibold text-slate-900 tabular-nums">
                        {item.totalStock}
                        {item.inboundApprovedUnits > 0 && (
                          <span className="ml-1 text-[11px] font-normal text-emerald-700">
                            (+{item.inboundApprovedUnits})
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 pr-4 text-right font-mono text-slate-700 tabular-nums">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() =>
                              onUpdateConsumptionRate(
                                item.facilityId,
                                item.medicineId,
                                decreasedRate
                              )
                            }
                            aria-label={`Decrease daily consumption rate for ${item.facilityName} ${item.medicineName}`}
                            className="rounded border border-slate-200 p-0.5 text-slate-600 hover:bg-slate-100 cursor-pointer"
                          >
                            <Minus className="h-3 w-3" aria-hidden="true" />
                          </button>
                          <span className="w-14 text-right">{item.effectiveDailyRate}/d</span>
                          <button
                            type="button"
                            onClick={() =>
                              onUpdateConsumptionRate(
                                item.facilityId,
                                item.medicineId,
                                increasedRate
                              )
                            }
                            aria-label={`Increase daily consumption rate for ${item.facilityName} ${item.medicineName}`}
                            className="rounded border border-slate-200 p-0.5 text-slate-600 hover:bg-slate-100 cursor-pointer"
                          >
                            <Plus className="h-3 w-3" aria-hidden="true" />
                          </button>
                        </div>
                      </td>
                      <td className="py-2.5 pr-4 text-right font-mono font-semibold text-slate-900 tabular-nums">
                        {item.daysOfCover >= ENGINE_CONSTANTS.INFINITE_COVER_CAP_DAYS
                          ? `${ENGINE_CONSTANTS.INFINITE_COVER_CAP_DAYS}+`
                          : `${item.daysOfCover}d`}
                      </td>
                      <td className="py-2.5 pr-4 font-mono text-slate-700 tabular-nums whitespace-nowrap">
                        {stockoutDateText}
                      </td>
                      <td className="py-2.5 pr-4">{renderSeverityBadge(item.severity)}</td>
                      <td className="py-2.5 text-right">
                        <div className="inline-flex justify-end">
                          <DepletionSparkline
                            curve={item.forecastCurve}
                            severity={item.severity}
                          />
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>
    );
  }
);

StockoutSection.displayName = 'StockoutSection';
