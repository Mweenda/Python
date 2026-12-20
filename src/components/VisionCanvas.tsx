import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react';
import { SnakeEngine } from '../game/engine';
import { BoardTheme, Cell, DIR_VECTORS, FruitType, TelemetrySnapshot, VisionLayer } from '../game/types';

export interface VisionCanvasHandle {
  draw: () => void;
}

interface VisionCanvasProps {
  engineRef: React.MutableRefObject<SnakeEngine | null>;
  layer: VisionLayer;
  boardTheme: BoardTheme;
  onLayerChange: (layer: VisionLayer) => void;
  telemetry: TelemetrySnapshot;
}

const LAYERS: { id: VisionLayer; label: string }[] = [
  { id: 'composite', label: 'All' },
  { id: 'heatmap', label: 'BFS' },
  { id: 'safety', label: 'Tail' },
  { id: 'cycle', label: 'Cycle' },
  { id: 'mask', label: 'Mask' },
];

function traceSmoothPath(
  ctx: CanvasRenderingContext2D,
  pts: { x: number; y: number }[],
  closed = false,
): void {
  if (pts.length < 2) return;
  if (pts.length === 2) {
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    ctx.lineTo(pts[1].x, pts[1].y);
    return;
  }

  ctx.beginPath();
  if (closed) {
    const firstMidX = (pts[pts.length - 1].x + pts[0].x) * 0.5;
    const firstMidY = (pts[pts.length - 1].y + pts[0].y) * 0.5;
    ctx.moveTo(firstMidX, firstMidY);
    for (let i = 0; i < pts.length; i++) {
      const next = pts[(i + 1) % pts.length];
      ctx.quadraticCurveTo(pts[i].x, pts[i].y, (pts[i].x + next.x) * 0.5, (pts[i].y + next.y) * 0.5);
    }
    ctx.closePath();
  } else {
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length - 1; i++) {
      ctx.quadraticCurveTo(
        pts[i].x,
        pts[i].y,
        (pts[i].x + pts[i + 1].x) * 0.5,
        (pts[i].y + pts[i + 1].y) * 0.5,
      );
    }
    const last = pts[pts.length - 1];
    ctx.lineTo(last.x, last.y);
  }
}

function drawFruitMarker(
  ctx: CanvasRenderingContext2D,
  type: FruitType,
  x: number,
  y: number,
  r: number,
): void {
  ctx.save();
  ctx.translate(x, y);
  if (type === 'banana') {
    ctx.strokeStyle = '#ca8a04';
    ctx.lineWidth = r * 0.65;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(0, -r * 0.15, r * 0.85, 0.25 * Math.PI, 0.78 * Math.PI);
    ctx.stroke();
    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = r * 0.45;
    ctx.stroke();
  } else if (type === 'pineapple') {
    // Crown
    ctx.fillStyle = '#2d7a2b';
    ctx.beginPath();
    ctx.moveTo(-r * 0.5, -r * 0.4);
    ctx.lineTo(0, -r * 1.15);
    ctx.lineTo(r * 0.5, -r * 0.4);
    ctx.closePath();
    ctx.fill();
    // Body
    ctx.fillStyle = '#d97706';
    ctx.beginPath();
    ctx.ellipse(0, r * 0.18, r * 0.65, r * 0.78, 0, 0, Math.PI * 2);
    ctx.fill();
  } else if (type === 'orange') {
    ctx.fillStyle = '#f97316';
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.9, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#3f8a2b';
    ctx.beginPath();
    ctx.arc(0, -r * 0.85, r * 0.25, 0, Math.PI * 2);
    ctx.fill();
  } else if (type === 'watermelon') {
    // Watermelon wedge
    ctx.fillStyle = '#166534';
    ctx.beginPath();
    ctx.arc(0, -r * 0.1, r * 1.0, 0, Math.PI);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#e11d48';
    ctx.beginPath();
    ctx.arc(0, -r * 0.1, r * 0.78, 0, Math.PI);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#1b1411';
    ctx.beginPath();
    ctx.arc(-r * 0.25, r * 0.25, r * 0.1, 0, Math.PI * 2);
    ctx.arc(r * 0.25, r * 0.25, r * 0.1, 0, Math.PI * 2);
    ctx.fill();
  } else {
    // Apple
    ctx.fillStyle = '#dc2626';
    ctx.beginPath();
    ctx.arc(0, r * 0.08, r * 0.85, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#3f8a2b';
    ctx.beginPath();
    ctx.ellipse(r * 0.25, -r * 0.85, r * 0.42, r * 0.2, -0.5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

export const VisionCanvas = forwardRef<VisionCanvasHandle, VisionCanvasProps>(
  function VisionCanvas({ engineRef, layer, boardTheme, onLayerChange, telemetry }, ref) {
    const canvasRef = useRef<HTMLCanvasElement | null>(null);
    const wrapRef = useRef<HTMLDivElement | null>(null);
    const layerRef = useRef<VisionLayer>(layer);
    const themeRef = useRef<BoardTheme>(boardTheme);
    layerRef.current = layer;
    themeRef.current = boardTheme;

    const draw = () => {
      const canvas = canvasRef.current;
      const engine = engineRef.current;
      if (!canvas || !engine) return;

      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const cssW = canvas.clientWidth;
      const cssH = canvas.clientHeight;
      if (cssW <= 0 || cssH <= 0) return;

      if (canvas.width !== Math.round(cssW * dpr) || canvas.height !== Math.round(cssH * dpr)) {
        canvas.width = Math.round(cssW * dpr);
        canvas.height = Math.round(cssH * dpr);
      }

      ctx.save();
      ctx.scale(dpr, dpr);

      const cols = engine.cols;
      const rows = engine.rows;
      const activeLayer = layerRef.current;

      ctx.fillStyle = activeLayer === 'mask' ? '#141c16' : '#eff4eb';
      ctx.fillRect(0, 0, cssW, cssH);

      const pad = 16;
      const cellSize = Math.min((cssW - pad * 2) / cols, (cssH - pad * 2) / rows);
      const boardW = cellSize * cols;
      const boardH = cellSize * rows;
      const ox = (cssW - boardW) / 2;
      const oy = (cssH - boardH) / 2;

      const cxOf = (gx: number) => ox + (gx + 0.5) * cellSize;
      const cyOf = (gz: number) => oy + (gz + 0.5) * cellSize;

      // Subtle natural wood frame border around the grass map
      ctx.fillStyle = activeLayer === 'mask' ? '#1e2920' : '#9c6e46';
      ctx.beginPath();
      ctx.roundRect(ox - 5, oy - 5, boardW + 10, boardH + 10, 6);
      ctx.fill();

      // 1. Clean uniform surface (no checkerboard boxes on the board)
      if (activeLayer === 'mask') {
        ctx.fillStyle = '#172119';
      } else if (activeLayer === 'heatmap') {
        ctx.fillStyle = '#e5ede0';
      } else {
        ctx.fillStyle = themeRef.current === 'wood' ? '#8b5f3d' : '#539436';
      }
      ctx.fillRect(ox, oy, boardW, boardH);

      for (let z = 0; z < rows; z++) {
        for (let x = 0; x < cols; x++) {
          const px = ox + x * cellSize;
          const py = oy + z * cellSize;

          // BFS distance heatmap
          if ((activeLayer === 'heatmap' || activeLayer === 'composite') && engine.plan.distMap) {
            const d = engine.plan.distMap[z * cols + x];
            if (d > 0) {
              const norm = 1 - Math.min(1, d / Math.max(1, engine.plan.maxDist));
              if (activeLayer === 'heatmap') {
                ctx.fillStyle = `rgba(29, 78, 216, ${(0.08 + norm * 0.5).toFixed(3)})`;
                ctx.fillRect(px, py, cellSize, cellSize);
                if (cols <= 16 && cellSize >= 14) {
                  ctx.fillStyle = norm > 0.48 ? '#ffffff' : '#1e3a5f';
                  ctx.font = `500 ${Math.max(8, Math.floor(cellSize * 0.34))}px "JetBrains Mono", monospace`;
                  ctx.textAlign = 'center';
                  ctx.textBaseline = 'middle';
                  ctx.fillText(String(d), px + cellSize / 2, py + cellSize / 2 + 0.5);
                }
              } else {
                ctx.fillStyle = `rgba(255, 255, 255, ${(norm * 0.14).toFixed(3)})`;
                ctx.fillRect(px, py, cellSize, cellSize);
              }
            }
          }
        }
      }

      // 2. Hamiltonian cycle overlay
      if (
        activeLayer === 'cycle' ||
        (activeLayer === 'composite' &&
          (engine.mode === 'hamiltonian' || engine.mode === 'hybrid'))
      ) {
        const cycle = engine.cycle.cycle;
        const pts = cycle.map((c) => ({ x: cxOf(c.x), y: cyOf(c.z) }));
        ctx.save();
        traceSmoothPath(ctx, pts, true);
        ctx.strokeStyle =
          activeLayer === 'cycle' ? 'rgba(30, 58, 95, 0.72)' : 'rgba(255, 255, 255, 0.28)';
        ctx.lineWidth = activeLayer === 'cycle' ? 1.5 : 1;
        ctx.stroke();

        if (activeLayer === 'cycle' && engine.snake.length > 0) {
          const h = engine.snake[0];
          const t = engine.snake[engine.snake.length - 1];
          const hIdx = engine.cycle.indexMap[h.z * cols + h.x];
          const tIdx = engine.cycle.indexMap[t.z * cols + t.x];
          const arcPts: { x: number; y: number }[] = [];
          let curr = hIdx;
          let steps = 0;
          while (steps < cycle.length) {
            arcPts.push({ x: cxOf(cycle[curr].x), y: cyOf(cycle[curr].z) });
            if (curr === tIdx) break;
            curr = (curr + 1) % cycle.length;
            steps++;
          }
          if (arcPts.length >= 2) {
            traceSmoothPath(ctx, arcPts, false);
            ctx.strokeStyle = '#1d4ed8';
            ctx.lineWidth = 2;
            ctx.lineCap = 'round';
            ctx.stroke();
          }
        }
        ctx.restore();
      }

      // 3. Virtual snake ghost silhouette in Tail Safety view
      if (activeLayer === 'safety' && engine.plan.bfsPath.length > 0) {
        const bfs = engine.plan.bfsPath;
        const combined: Cell[] = [];
        for (let i = bfs.length - 1; i >= 0; i--) combined.push(bfs[i]);
        for (let i = 0; i < engine.snake.length; i++) combined.push(engine.snake[i]);
        const vLen = Math.min(cols * rows, engine.snake.length + 1);
        const vPts = combined.slice(0, vLen).map((c) => ({ x: cxOf(c.x), y: cyOf(c.z) }));
        if (vPts.length >= 2) {
          ctx.save();
          traceSmoothPath(ctx, vPts, false);
          ctx.strokeStyle = engine.plan.tailSafe
            ? 'rgba(255, 255, 255, 0.45)'
            : 'rgba(245, 158, 11, 0.45)';
          ctx.lineWidth = cellSize * 0.56;
          ctx.lineCap = 'round';
          ctx.lineJoin = 'round';
          ctx.stroke();
          ctx.restore();
        }
      }

      // 4. Green Snake smooth continuous ribbon
      const interpBody = engine.getInterpolatedBody();
      if (interpBody.length >= 2) {
        const sPts = interpBody.map((c) => ({ x: cxOf(c.x), y: cyOf(c.z) }));
        ctx.save();
        traceSmoothPath(ctx, sPts, false);
        ctx.strokeStyle = '#256c2a';
        ctx.lineWidth = cellSize * 0.6;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.stroke();

        ctx.strokeStyle = '#2f7d32';
        ctx.lineWidth = cellSize * 0.38;
        ctx.stroke();

        if (activeLayer === 'mask') {
          let minX = Infinity;
          let minZ = Infinity;
          let maxX = -Infinity;
          let maxZ = -Infinity;
          for (const seg of interpBody) {
            minX = Math.min(minX, seg.x);
            minZ = Math.min(minZ, seg.z);
            maxX = Math.max(maxX, seg.x);
            maxZ = Math.max(maxZ, seg.z);
          }
          ctx.strokeStyle = 'rgba(134, 239, 172, 0.65)';
          ctx.setLineDash([4, 3]);
          ctx.lineWidth = 1;
          ctx.strokeRect(
            ox + minX * cellSize - 2,
            oy + minZ * cellSize - 2,
            (maxX - minX + 1) * cellSize + 4,
            (maxZ - minZ + 1) * cellSize + 4,
          );
        }
        ctx.restore();
      }

      // 5. BFS shortest path line
      const bfs = engine.plan.bfsPath;
      const head = engine.getInterpolatedHead();
      if (
        bfs.length > 0 &&
        (activeLayer === 'composite' || activeLayer === 'heatmap' || activeLayer === 'safety')
      ) {
        const bfsPts = [
          { x: cxOf(head.x), y: cyOf(head.z) },
          ...bfs.map((p) => ({ x: cxOf(p.x), y: cyOf(p.z) })),
        ];
        ctx.save();
        traceSmoothPath(ctx, bfsPts, false);
        ctx.strokeStyle = '#1d4ed8';
        ctx.lineWidth = 2;
        ctx.lineCap = 'round';
        ctx.setLineDash([5, 4]);
        ctx.stroke();
        ctx.restore();
      }

      // 6. Tail-safety verification path line
      const tailPath = engine.plan.tailPath;
      if (tailPath.length > 0 && (activeLayer === 'composite' || activeLayer === 'safety')) {
        const start = engine.plan.tailSafe && bfs.length > 0 ? bfs[bfs.length - 1] : head;
        const tailPts = [
          { x: cxOf(start.x), y: cyOf(start.z) },
          ...tailPath.map((p) => ({ x: cxOf(p.x), y: cyOf(p.z) })),
        ];
        ctx.save();
        traceSmoothPath(ctx, tailPts, false);
        ctx.strokeStyle = engine.plan.tailSafe ? '#fef08a' : '#b91c1c';
        ctx.lineWidth = activeLayer === 'safety' ? 2.4 : 1.8;
        ctx.lineCap = 'round';
        ctx.setLineDash([2.5, 3.5]);
        ctx.stroke();
        ctx.restore();
      }

      // 7. Actual active fruit marker (apple / orange / banana / pineapple)
      drawFruitMarker(
        ctx,
        engine.currentFruit.type,
        cxOf(engine.food.x),
        cyOf(engine.food.z),
        cellSize * 0.36,
      );

      if (engine.bonusOrb) {
        drawFruitMarker(
          ctx,
          engine.bonusOrb.fruitType,
          cxOf(engine.bonusOrb.cell.x),
          cyOf(engine.bonusOrb.cell.z),
          cellSize * 0.42,
        );
      }

      // 8. Sub-cell head tracking marker & heading arrow
      const hx = cxOf(head.x);
      const hy = cyOf(head.z);
      const dv = DIR_VECTORS[engine.heading];

      ctx.fillStyle = '#18491c';
      ctx.beginPath();
      ctx.arc(hx, hy, cellSize * 0.28, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(hx, hy, cellSize * 0.42, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.8;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(hx, hy);
      ctx.lineTo(hx + dv.x * cellSize * 0.72, hy + dv.z * cellSize * 0.72);
      ctx.stroke();

      ctx.restore();
    };

    useImperativeHandle(ref, () => ({ draw }));

    useEffect(() => {
      draw();
      const observer = new ResizeObserver(() => draw());
      if (wrapRef.current) observer.observe(wrapRef.current);
      return () => observer.disconnect();
    });

    return (
      <aside
        className="flex flex-col h-full w-full bg-[#f5f8f2] border-l border-[#d5dfd0] select-none overflow-hidden text-[#1c2b1e]"
        aria-label="Vision and pathfinding inspector"
      >
        {/* Header */}
        <div className="px-5 pt-4 pb-3 border-b border-[#d5dfd0]">
          <div className="flex items-baseline justify-between gap-2">
            <h2 className="font-display text-sm font-semibold tracking-wide text-[#1c2b1e] whitespace-nowrap">
              Vision & Pathfinding
            </h2>
            <span className="font-mono text-[11px] tabular-nums text-[#3f6239] whitespace-nowrap">
              {telemetry.cols}×{telemetry.rows}
            </span>
          </div>
          <p className="mt-1 text-xs text-[#4b5d4d] leading-snug line-clamp-2 min-h-[2.6em]">
            {telemetry.plannerReason}
          </p>
        </div>

        {/* Layer Switcher */}
        <div className="px-5 py-3 border-b border-[#d5dfd0]">
          <div
            role="group"
            aria-label="Vision overlay layer"
            className="grid grid-cols-5 gap-1 p-1 rounded-lg bg-[#e6ede1]"
          >
            {LAYERS.map((item) => {
              const active = layer === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => onLayerChange(item.id)}
                  className={`py-1.5 text-[11px] font-medium rounded-md transition-colors duration-150 whitespace-nowrap cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2f7d32] ${
                    active
                      ? 'bg-white text-[#1c2b1e] shadow-xs'
                      : 'text-[#4b5d4d] hover:text-[#1c2b1e]'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Live Vision Canvas */}
        <div ref={wrapRef} className="relative flex-1 min-h-[220px] w-full">
          <canvas
            ref={canvasRef}
            className="block w-full h-full"
            aria-label="Live top-down grass map with BFS shortest path and tail-safety path"
          />
        </div>

        {/* Clean Unboxed Legend */}
        <div className="px-5 py-3.5 border-t border-[#d5dfd0] grid grid-cols-2 gap-x-4 gap-y-2.5 text-xs text-[#2d3e2f]">
          <div className="flex items-center gap-2 whitespace-nowrap">
            <span className="inline-block w-3 h-0.5 rounded-full bg-blue-700 shrink-0" />
            <span>BFS path</span>
            <span className="font-mono tabular-nums text-[#5a6c5c] ml-auto">
              {telemetry.bfsLength > 0 ? telemetry.bfsLength : '—'}
            </span>
          </div>
          <div className="flex items-center gap-2 whitespace-nowrap">
            <span
              className={`inline-block w-3 h-0.5 rounded-full shrink-0 ${
                telemetry.tailSafe ? 'bg-amber-400' : 'bg-red-700'
              }`}
            />
            <span>Tail safety</span>
            <span className="font-mono tabular-nums text-[#5a6c5c] ml-auto">
              {telemetry.tailPathLength > 0 ? telemetry.tailPathLength : '—'}
            </span>
          </div>
          <div className="flex items-center gap-2 whitespace-nowrap">
            <span
              className="inline-block w-2.5 h-2.5 rounded-full shrink-0"
              style={{ backgroundColor: telemetry.fruitColor }}
            />
            <span>{telemetry.fruitLabel}</span>
            <span className="font-mono tabular-nums text-[#5a6c5c] ml-auto">
              {telemetry.tailSafe ? 'Safe' : 'Risk'}
            </span>
          </div>
          <div className="flex items-center gap-2 whitespace-nowrap">
            <span className="inline-block w-2.5 h-2.5 rounded-full border border-[#1e3a5f] shrink-0" />
            <span>Cycle tour</span>
            <span className="font-mono tabular-nums text-[#5a6c5c] ml-auto">
              {telemetry.totalCells}
            </span>
          </div>
        </div>

        {/* Palette Strip */}
        <div className="px-5 py-3 border-t border-[#d5dfd0] bg-[#ecf1e8]">
          <div className="flex items-center justify-between text-[11px] text-[#4b5d4d] mb-2">
            <span>Detected colors</span>
            <span className="font-mono text-[#5a6c5c] tabular-nums">
              Open {telemetry.reachableCount}/{telemetry.totalCells}
            </span>
          </div>
          <div className="flex items-center gap-4 text-[11px] font-mono text-[#3f5241]">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: telemetry.calibration.boardHexA }} />
              <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: telemetry.calibration.boardHexB }} />
              <span>Grass</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: telemetry.calibration.snakeHex }} />
              <span>Snake</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: telemetry.fruitColor }} />
              <span>Fruit</span>
            </span>
          </div>
        </div>
      </aside>
    );
  },
);
