import React, { memo, useCallback, useEffect, useMemo, useRef } from 'react';
import { CANVAS_CONFIG } from '../config/constants';
import {
  Facility,
  RedistributionProposal,
  RiskSeverity,
  StockoutForecast,
  TransferStatus,
  TransitRoute,
} from '../engine/types';

export interface SupplyNetworkCanvasProps {
  facilities: readonly Facility[];
  routes: readonly TransitRoute[];
  forecasts: readonly StockoutForecast[];
  proposals: readonly RedistributionProposal[];
  selectedFacilityId: string | 'ALL';
  onSelectFacility: (facilityId: string | 'ALL') => void;
}

interface FacilityNodeMeta {
  facility: Facility;
  x: number;
  y: number;
  totalStock: number;
  minDaysCover: number;
  worstSeverity: RiskSeverity;
}

/**
 * Interactive requestAnimationFrame supply network visualization canvas.
 * Displays facility health rings, directional FEFO transfer corridors, and clickable/keyboard-selectable nodes.
 */
export const SupplyNetworkCanvas: React.FC<SupplyNetworkCanvasProps> = memo(
  ({
    facilities,
    routes,
    forecasts,
    proposals,
    selectedFacilityId,
    onSelectFacility,
  }) => {
    const canvasRef = useRef<HTMLCanvasElement | null>(null);

    const facilityMeta = useMemo<FacilityNodeMeta[]>(() => {
      const byId = new Map<
        string,
        { totalStock: number; minDaysCover: number; worstSeverity: RiskSeverity }
      >();

      const rankSeverity = (s: RiskSeverity): number => {
        if (s === RiskSeverity.CRITICAL) return 0;
        if (s === RiskSeverity.WARNING) return 1;
        if (s === RiskSeverity.WATCH) return 2;
        return 3;
      };

      for (const forecast of forecasts) {
        const current = byId.get(forecast.facilityId);
        if (!current) {
          byId.set(forecast.facilityId, {
            totalStock: forecast.totalStock,
            minDaysCover: forecast.daysOfCover,
            worstSeverity: forecast.severity,
          });
        } else {
          current.totalStock += forecast.totalStock;
          if (forecast.daysOfCover < current.minDaysCover) {
            current.minDaysCover = forecast.daysOfCover;
          }
          if (rankSeverity(forecast.severity) < rankSeverity(current.worstSeverity)) {
            current.worstSeverity = forecast.severity;
          }
        }
      }

      return facilities.map((facility) => {
        const stats = byId.get(facility.id) ?? {
          totalStock: 0,
          minDaysCover: 0,
          worstSeverity: RiskSeverity.NOMINAL,
        };
        return {
          facility,
          x: facility.position.x * CANVAS_CONFIG.LOGICAL_WIDTH,
          y: facility.position.y * CANVAS_CONFIG.LOGICAL_HEIGHT,
          ...stats,
        };
      });
    }, [facilities, forecasts]);

    const activeRoutes = useMemo(() => {
      const grouped = new Map<
        string,
        { fromId: string; toId: string; totalQty: number; hasApproved: boolean }
      >();

      for (const prop of proposals) {
        if (prop.status === TransferStatus.EXECUTED) {
          continue;
        }
        const key = `${prop.fromFacilityId}->${prop.toFacilityId}`;
        const existing = grouped.get(key);
        if (existing) {
          existing.totalQty += prop.quantity;
          if (prop.status === TransferStatus.APPROVED) {
            existing.hasApproved = true;
          }
        } else {
          grouped.set(key, {
            fromId: prop.fromFacilityId,
            toId: prop.toFacilityId,
            totalQty: prop.quantity,
            hasApproved: prop.status === TransferStatus.APPROVED,
          });
        }
      }

      return grouped;
    }, [proposals]);

    useEffect(() => {
      const canvas = canvasRef.current;
      if (!canvas) {
        return;
      }
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        return;
      }

      const prefersReducedMotion =
        typeof window !== 'undefined' &&
        typeof window.matchMedia === 'function' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches;

      const nodeMap = new Map<string, FacilityNodeMeta>();
      for (const item of facilityMeta) {
        nodeMap.set(item.facility.id, item);
      }

      let animationFrameId = 0;

      const drawFrame = (timestampMs: number) => {
        const dpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;
        const targetWidth = CANVAS_CONFIG.LOGICAL_WIDTH * dpr;
        const targetHeight = CANVAS_CONFIG.LOGICAL_HEIGHT * dpr;
        if (canvas.width !== targetWidth || canvas.height !== targetHeight) {
          canvas.width = targetWidth;
          canvas.height = targetHeight;
        }

        ctx.save();
        ctx.scale(dpr, dpr);

        ctx.fillStyle = CANVAS_CONFIG.COLORS.BACKGROUND;
        ctx.fillRect(0, 0, CANVAS_CONFIG.LOGICAL_WIDTH, CANVAS_CONFIG.LOGICAL_HEIGHT);

        ctx.strokeStyle = CANVAS_CONFIG.COLORS.GRID_LINE;
        ctx.lineWidth = 1;
        for (
          let gx = CANVAS_CONFIG.GRID_SPACING;
          gx < CANVAS_CONFIG.LOGICAL_WIDTH;
          gx += CANVAS_CONFIG.GRID_SPACING
        ) {
          ctx.beginPath();
          ctx.moveTo(gx, 0);
          ctx.lineTo(gx, CANVAS_CONFIG.LOGICAL_HEIGHT);
          ctx.stroke();
        }
        for (
          let gy = CANVAS_CONFIG.GRID_SPACING;
          gy < CANVAS_CONFIG.LOGICAL_HEIGHT;
          gy += CANVAS_CONFIG.GRID_SPACING
        ) {
          ctx.beginPath();
          ctx.moveTo(0, gy);
          ctx.lineTo(CANVAS_CONFIG.LOGICAL_WIDTH, gy);
          ctx.stroke();
        }

        const drawnUndirected = new Set<string>();
        for (const route of routes) {
          const pair =
            route.fromFacilityId < route.toFacilityId
              ? `${route.fromFacilityId}-${route.toFacilityId}`
              : `${route.toFacilityId}-${route.fromFacilityId}`;
          if (drawnUndirected.has(pair)) {
            continue;
          }
          drawnUndirected.add(pair);

          const fromNode = nodeMap.get(route.fromFacilityId);
          const toNode = nodeMap.get(route.toFacilityId);
          if (!fromNode || !toNode) {
            continue;
          }

          ctx.strokeStyle = CANVAS_CONFIG.COLORS.ROUTE_IDLE;
          ctx.lineWidth = 1.5;
          ctx.setLineDash([5, 5]);
          ctx.beginPath();
          ctx.moveTo(fromNode.x, fromNode.y);
          ctx.lineTo(toNode.x, toNode.y);
          ctx.stroke();
          ctx.setLineDash([]);
        }

        const cycleProgress = prefersReducedMotion
          ? 0.5
          : (timestampMs % CANVAS_CONFIG.PARTICLE_CYCLE_MS) /
            CANVAS_CONFIG.PARTICLE_CYCLE_MS;

        for (const edge of activeRoutes.values()) {
          const fromNode = nodeMap.get(edge.fromId);
          const toNode = nodeMap.get(edge.toId);
          if (!fromNode || !toNode) {
            continue;
          }

          const dx = toNode.x - fromNode.x;
          const dy = toNode.y - fromNode.y;
          const dist = Math.hypot(dx, dy) || 1;
          const nx = -dy / dist;
          const ny = dx / dist;
          const offset = CANVAS_CONFIG.CORRIDOR_LANE_OFFSET;
          const sx = fromNode.x + nx * offset;
          const sy = fromNode.y + ny * offset;
          const ex = toNode.x + nx * offset;
          const ey = toNode.y + ny * offset;

          const strokeColor = edge.hasApproved
            ? CANVAS_CONFIG.COLORS.ROUTE_APPROVED
            : CANVAS_CONFIG.COLORS.ROUTE_ACTIVE;

          ctx.strokeStyle = strokeColor;
          ctx.lineWidth = edge.hasApproved ? 2.8 : 2.0;
          ctx.beginPath();
          ctx.moveTo(sx, sy);
          ctx.lineTo(ex, ey);
          ctx.stroke();

          const px = sx + (ex - sx) * cycleProgress;
          const py = sy + (ey - sy) * cycleProgress;
          ctx.fillStyle = strokeColor;
          ctx.beginPath();
          ctx.arc(px, py, CANVAS_CONFIG.PARTICLE_RADIUS, 0, Math.PI * 2);
          ctx.fill();

          const mx = (sx + ex) / 2 + nx * CANVAS_CONFIG.EDGE_LABEL_OFFSET;
          const my = (sy + ey) / 2 + ny * CANVAS_CONFIG.EDGE_LABEL_OFFSET;
          ctx.font = '600 11px "IBM Plex Mono", monospace';
          const text = `${edge.totalQty}u`;
          const textWidth = ctx.measureText(text).width;
          ctx.fillStyle = '#FFFFFF';
          ctx.fillRect(mx - textWidth / 2 - 5, my - 9, textWidth + 10, 17);
          ctx.strokeStyle = strokeColor;
          ctx.lineWidth = 1;
          ctx.strokeRect(mx - textWidth / 2 - 5, my - 9, textWidth + 10, 17);
          ctx.fillStyle = strokeColor;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(text, mx, my);
        }

        for (const node of facilityMeta) {
          const isSelected = selectedFacilityId === node.facility.id;
          const severityColor =
            node.worstSeverity === RiskSeverity.CRITICAL
              ? CANVAS_CONFIG.COLORS.CRITICAL
              : node.worstSeverity === RiskSeverity.WARNING
              ? CANVAS_CONFIG.COLORS.WARNING
              : CANVAS_CONFIG.COLORS.NOMINAL;

          if (isSelected) {
            ctx.strokeStyle = CANVAS_CONFIG.COLORS.NODE_SELECTED;
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.arc(
              node.x,
              node.y,
              CANVAS_CONFIG.NODE_RADIUS + CANVAS_CONFIG.SELECTED_RING_OFFSET,
              0,
              Math.PI * 2
            );
            ctx.stroke();
          }

          ctx.fillStyle = CANVAS_CONFIG.COLORS.NODE_FILL;
          ctx.beginPath();
          ctx.arc(node.x, node.y, CANVAS_CONFIG.NODE_RADIUS, 0, Math.PI * 2);
          ctx.fill();

          ctx.strokeStyle = severityColor;
          ctx.lineWidth = CANVAS_CONFIG.RING_WIDTH;
          ctx.beginPath();
          ctx.arc(node.x, node.y, CANVAS_CONFIG.NODE_RADIUS, 0, Math.PI * 2);
          ctx.stroke();

          ctx.fillStyle = CANVAS_CONFIG.COLORS.TEXT_PRIMARY;
          ctx.font = '700 13px "Plus Jakarta Sans", sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(node.facility.id.replace('FAC-', ''), node.x, node.y - 4);

          ctx.fillStyle = severityColor;
          ctx.font = '600 10px "IBM Plex Mono", monospace';
          ctx.fillText(`${node.minDaysCover}d`, node.x, node.y + 10);

          ctx.fillStyle = CANVAS_CONFIG.COLORS.TEXT_PRIMARY;
          ctx.font = '600 12px "Public Sans", sans-serif';
          ctx.fillText(
            node.facility.code,
            node.x,
            node.y + CANVAS_CONFIG.NODE_RADIUS + CANVAS_CONFIG.LABEL_OFFSET_Y
          );

          ctx.fillStyle = CANVAS_CONFIG.COLORS.TEXT_MUTED;
          ctx.font = '500 11px "IBM Plex Mono", monospace';
          ctx.fillText(
            `${node.totalStock} units total`,
            node.x,
            node.y + CANVAS_CONFIG.NODE_RADIUS + CANVAS_CONFIG.SUBLABEL_OFFSET_Y
          );
        }

        ctx.restore();

        if (!prefersReducedMotion) {
          animationFrameId = window.requestAnimationFrame(drawFrame);
        }
      };

      animationFrameId = window.requestAnimationFrame(drawFrame);
      return () => {
        if (animationFrameId) {
          window.cancelAnimationFrame(animationFrameId);
        }
      };
    }, [facilityMeta, routes, activeRoutes, selectedFacilityId]);

    const handleCanvasClick = useCallback(
      (event: React.MouseEvent<HTMLCanvasElement>) => {
        const canvas = canvasRef.current;
        if (!canvas) {
          return;
        }
        const rect = canvas.getBoundingClientRect();
        const scaleX = CANVAS_CONFIG.LOGICAL_WIDTH / rect.width;
        const scaleY = CANVAS_CONFIG.LOGICAL_HEIGHT / rect.height;
        const clickX = (event.clientX - rect.left) * scaleX;
        const clickY = (event.clientY - rect.top) * scaleY;

        for (const node of facilityMeta) {
          const distance = Math.hypot(clickX - node.x, clickY - node.y);
          if (
            distance <=
            CANVAS_CONFIG.NODE_RADIUS + CANVAS_CONFIG.NODE_HIT_PADDING
          ) {
            onSelectFacility(
              selectedFacilityId === node.facility.id ? 'ALL' : node.facility.id
            );
            return;
          }
        }
      },
      [facilityMeta, selectedFacilityId, onSelectFacility]
    );

    const handleCanvasKeyDown = useCallback(
      (event: React.KeyboardEvent<HTMLCanvasElement>) => {
        if (event.key === 'Escape') {
          onSelectFacility('ALL');
          return;
        }
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          const sequence: Array<string | 'ALL'> = [
            'ALL',
            ...facilities.map((f) => f.id),
          ];
          const currentIdx = sequence.indexOf(selectedFacilityId);
          const nextIdx = (currentIdx + 1) % sequence.length;
          onSelectFacility(sequence[nextIdx]);
        }
      },
      [facilities, selectedFacilityId, onSelectFacility]
    );

    const canvasSummaryText = useMemo(() => {
      const nodeSummaries = facilityMeta
        .map(
          (n) =>
            `${n.facility.code}: ${n.totalStock} units total, lowest cover ${n.minDaysCover} days (${n.worstSeverity})`
        )
        .join('; ');
      return `Interactive regional medicine supply network showing ${facilities.length} facilities and ${activeRoutes.size} active redistribution corridors. Press Enter or Space to cycle selected facility filter, or Escape to reset. ${nodeSummaries}.`;
    }, [facilityMeta, facilities.length, activeRoutes.size]);

    return (
      <div className="rounded-lg border border-slate-200 bg-white p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Regional Supply &amp; Redistribution Topology
            </h2>
            <p className="text-xs text-slate-500">
              Click a facility node or use the selector buttons below to filter tables and inspect FEFO transfer corridors.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600">
            <span>
              <strong className="font-semibold text-red-700">Red</strong> Critical cover
            </span>
            <span aria-hidden="true">·</span>
            <span>
              <strong className="font-semibold text-amber-700">Amber</strong> Warning
            </span>
            <span aria-hidden="true">·</span>
            <span>
              <strong className="font-semibold text-sky-800">Blue</strong> Proposed FEFO flow
            </span>
            <span aria-hidden="true">·</span>
            <span>
              <strong className="font-semibold text-emerald-700">Green</strong> Approved flow
            </span>
          </div>
        </div>

        <div className="overflow-hidden rounded-md border border-slate-200 bg-slate-50">
          <canvas
            ref={canvasRef}
            tabIndex={0}
            onClick={handleCanvasClick}
            onKeyDown={handleCanvasKeyDown}
            role="img"
            aria-label={canvasSummaryText}
            className="block h-[290px] w-full cursor-pointer object-contain sm:h-[340px]"
          />
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
          <div
            role="group"
            aria-label="Filter dashboard by facility node"
            className="inline-flex flex-wrap items-center gap-1 rounded-md bg-slate-100 p-1"
          >
            <button
              type="button"
              onClick={() => onSelectFacility('ALL')}
              aria-pressed={selectedFacilityId === 'ALL'}
              className={`rounded px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                selectedFacilityId === 'ALL'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              All Facilities
            </button>
            {facilities.map((facility) => {
              const active = selectedFacilityId === facility.id;
              return (
                <button
                  key={facility.id}
                  type="button"
                  onClick={() => onSelectFacility(facility.id)}
                  aria-pressed={active}
                  className={`rounded px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {facility.code}
                </button>
              );
            })}
          </div>
          <span className="font-mono text-xs text-slate-500 tabular-nums">
            {activeRoutes.size} active transfer corridor(s)
          </span>
        </div>
      </div>
    );
  }
);

SupplyNetworkCanvas.displayName = 'SupplyNetworkCanvas';
