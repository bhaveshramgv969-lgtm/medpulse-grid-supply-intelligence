import React, { memo } from 'react';
import { Plus, RotateCcw, SlidersHorizontal } from 'lucide-react';
import { INPUT_BOUNDS, SCENARIO_PRESETS } from '../config/constants';
import { ScenarioId } from '../engine/types';

export interface WorkspaceControlsProps {
  activeScenario: ScenarioId;
  demandMultiplier: number;
  leadTimeOffsetDays: number;
  onSelectScenario: (scenarioId: ScenarioId) => void;
  onChangeDemandMultiplier: (value: number) => void;
  onChangeLeadTimeOffset: (value: number) => void;
  onOpenAddBatch: () => void;
  onOpenPolicyRules: () => void;
  onResetSimulation: () => void;
}

const SCENARIO_LIST: readonly ScenarioId[] = [
  'baseline',
  'surge',
  'supply_delay',
  'expiry_wave',
];

/**
 * Interactive simulation controls: scenario switcher, demand/lead-time sliders,
 * batch addition, policy configuration, and deterministic reset.
 */
export const WorkspaceControls: React.FC<WorkspaceControlsProps> = memo(
  ({
    activeScenario,
    demandMultiplier,
    leadTimeOffsetDays,
    onSelectScenario,
    onChangeDemandMultiplier,
    onChangeLeadTimeOffset,
    onOpenAddBatch,
    onOpenPolicyRules,
    onResetSimulation,
  }) => {
    return (
      <section
        aria-label="Simulation controls"
        className="rounded-lg border border-slate-200 bg-white p-4"
      >
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-col gap-2">
            <span className="text-xs font-medium text-slate-600">
              Operational Scenario Preset
            </span>
            <div
              role="group"
              aria-label="Operational scenario presets"
              className="inline-flex flex-wrap items-center gap-1 rounded-md bg-slate-100 p-1"
            >
              {SCENARIO_LIST.map((id) => {
                const preset = SCENARIO_PRESETS[id];
                const isActive = activeScenario === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => onSelectScenario(id)}
                    aria-pressed={isActive}
                    className={`rounded px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      isActive
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {preset.label}
                  </button>
                );
              })}
            </div>
            <p className="text-xs text-slate-500">
              {SCENARIO_PRESETS[activeScenario].description}
            </p>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:flex lg:items-center lg:gap-6">
            <div className="flex flex-col gap-1.5 min-w-[190px]">
              <div className="flex items-center justify-between text-xs">
                <label
                  htmlFor="demand-multiplier-slider"
                  className="font-medium text-slate-700"
                >
                  Demand Velocity
                </label>
                <span className="font-mono font-semibold text-slate-900 tabular-nums">
                  {demandMultiplier.toFixed(2)}x
                </span>
              </div>
              <input
                id="demand-multiplier-slider"
                type="range"
                min={INPUT_BOUNDS.MIN_DEMAND_MULTIPLIER}
                max={INPUT_BOUNDS.MAX_DEMAND_MULTIPLIER}
                step={INPUT_BOUNDS.DEMAND_SLIDER_STEP}
                value={demandMultiplier}
                aria-label="Global demand velocity multiplier"
                aria-valuetext={`${demandMultiplier.toFixed(2)} times baseline`}
                onChange={(e) => onChangeDemandMultiplier(Number(e.target.value))}
                className="h-2 w-full cursor-pointer accent-sky-800"
              />
            </div>

            <div className="flex flex-col gap-1.5 min-w-[190px]">
              <div className="flex items-center justify-between text-xs">
                <label htmlFor="lead-time-slider" className="font-medium text-slate-700">
                  Supplier Lead-Time Offset
                </label>
                <span className="font-mono font-semibold text-slate-900 tabular-nums">
                  +{leadTimeOffsetDays}d
                </span>
              </div>
              <input
                id="lead-time-slider"
                type="range"
                min={INPUT_BOUNDS.MIN_LEAD_TIME_OFFSET_DAYS}
                max={INPUT_BOUNDS.MAX_LEAD_TIME_OFFSET_DAYS}
                step={INPUT_BOUNDS.LEAD_TIME_SLIDER_STEP}
                value={leadTimeOffsetDays}
                aria-label="Supplier lead time offset in days"
                aria-valuetext={`plus ${leadTimeOffsetDays} days`}
                onChange={(e) => onChangeLeadTimeOffset(Number(e.target.value))}
                className="h-2 w-full cursor-pointer accent-sky-800"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2 sm:col-span-2 lg:col-span-1">
              <button
                type="button"
                onClick={onOpenAddBatch}
                aria-label="Open add inventory batch modal"
                className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Add Batch</span>
              </button>
              <button
                type="button"
                onClick={onOpenPolicyRules}
                aria-label="Open supply policy threshold rules modal"
                className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Policy Rules</span>
              </button>
              <button
                type="button"
                onClick={onResetSimulation}
                aria-label="Reset simulation to baseline multi-facility state"
                className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Reset</span>
              </button>
            </div>
          </div>
        </div>
      </section>
    );
  }
);

WorkspaceControls.displayName = 'WorkspaceControls';
