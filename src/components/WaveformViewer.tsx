import { useMemo, useState } from 'react';
import { Minus, Plus, Maximize2 } from 'lucide-react';
import type { PwmState } from '../rtl/pwmSimulator';

interface WaveformViewerProps {
  trace: PwmState[];
  counterWidth: number;
  title?: string;
  subtitle?: string;
  onResetView?: () => void;
}

type Radix = 'dec' | 'hex';

interface BitChannel {
  key: keyof PwmState;
  label: string;
  color: string;
  height: number;
}

interface BusChannel {
  key: keyof PwmState;
  label: string;
  color: string;
  height: number;
}

const BIT_CHANNELS_TOP: BitChannel[] = [
  { key: 'rst_n', label: 'rst_n', color: '#94A3B8', height: 22 },
  { key: 'enable', label: 'enable', color: '#94A3B8', height: 22 },
  { key: 'cfg_we', label: 'cfg_we', color: '#FBBF24', height: 22 },
];

const BUS_CHANNELS: BusChannel[] = [
  { key: 'shadow_duty', label: 'shadow_duty', color: '#FBBF24', height: 26 },
  { key: 'active_period', label: 'active_period', color: '#818CF8', height: 26 },
  { key: 'active_duty', label: 'active_duty', color: '#A78BFA', height: 26 },
  { key: 'count_out', label: 'count_out', color: '#CBD5E1', height: 26 },
];

const BIT_CHANNELS_BOT: BitChannel[] = [
  { key: 'period_tick', label: 'period_tick', color: '#818CF8', height: 22 },
  { key: 'cfg_pending', label: 'cfg_pending', color: '#FBBF24', height: 22 },
  { key: 'cfg_applied', label: 'cfg_applied', color: '#34D399', height: 22 },
  { key: 'cfg_error', label: 'cfg_error', color: '#F87171', height: 22 },
  { key: 'pwm_out', label: 'pwm_out', color: '#38BDF8', height: 34 },
];

const ROW_GAP = 10;
const HEADER_H = 26;
const CLK_H = 24;

export function WaveformViewer({
  trace,
  counterWidth,
  title = 'Logic Analyzer Waveform',
  subtitle,
}: WaveformViewerProps) {
  const [cellWidth, setCellWidth] = useState<number>(28);
  const [radix, setRadix] = useState<Radix>('dec');
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const fmtVal = (v: number) => {
    if (radix === 'hex') {
      const hexDigits = Math.max(1, Math.ceil(counterWidth / 4));
      return '0x' + v.toString(16).toUpperCase().padStart(hexDigits, '0');
    }
    return String(v);
  };

  // Compute y-offsets cleanly so labels & SVG share exact coordinates.
  const layout = useMemo(() => {
    const rows: Array<{
      kind: 'clk' | 'bit' | 'bus';
      key: keyof PwmState | 'clk';
      label: string;
      color: string;
      y: number;
      h: number;
    }> = [];
    let y = HEADER_H;
    rows.push({ kind: 'clk', key: 'clk', label: 'clk', color: '#34D399', y, h: CLK_H });
    y += CLK_H + ROW_GAP;
    for (const c of BIT_CHANNELS_TOP) {
      rows.push({ kind: 'bit', ...c, y, h: c.height });
      y += c.height + ROW_GAP;
    }
    for (const b of BUS_CHANNELS) {
      rows.push({ kind: 'bus', ...b, y, h: b.height });
      y += b.height + ROW_GAP;
    }
    for (const c of BIT_CHANNELS_BOT) {
      rows.push({ kind: 'bit', ...c, y, h: c.height });
      y += c.height + ROW_GAP;
    }
    return { rows, totalHeight: y + 8 };
  }, []);

  const svgWidth = Math.max(600, trace.length * cellWidth + 16);
  const inspected = hoverIdx !== null && trace[hoverIdx] ? trace[hoverIdx] : trace[trace.length - 1] ?? null;

  const buildBitPath = (key: keyof PwmState, yTop: number, h: number) => {
    if (trace.length === 0) return '';
    const yHigh = yTop + 3;
    const yLow = yTop + h - 3;
    let d = '';
    for (let i = 0; i < trace.length; i++) {
      const val = Number(trace[i][key]) ? 1 : 0;
      const y = val ? yHigh : yLow;
      const x0 = i * cellWidth;
      const x1 = x0 + cellWidth;
      if (i === 0) {
        d += `M ${x0} ${y} L ${x1} ${y}`;
      } else {
        const prevVal = Number(trace[i - 1][key]) ? 1 : 0;
        if (prevVal !== val) {
          d += ` L ${x0} ${y} L ${x1} ${y}`;
        } else {
          d += ` L ${x1} ${y}`;
        }
      }
    }
    return d;
  };

  const buildClkPath = (yTop: number, h: number) => {
    if (trace.length === 0) return '';
    const yHigh = yTop + 3;
    const yLow = yTop + h - 3;
    let d = '';
    for (let i = 0; i < trace.length; i++) {
      const x0 = i * cellWidth;
      const xm = x0 + cellWidth * 0.5;
      const x1 = x0 + cellWidth;
      d += i === 0
        ? `M ${x0} ${yLow} L ${x0} ${yHigh} L ${xm} ${yHigh} L ${xm} ${yLow} L ${x1} ${yLow}`
        : ` L ${x0} ${yHigh} L ${xm} ${yHigh} L ${xm} ${yLow} L ${x1} ${yLow}`;
    }
    return d;
  };

  // Group contiguous identical bus values into crisp trapezoid segments
  const buildBusSegments = (key: keyof PwmState) => {
    const segs: Array<{ start: number; end: number; value: number }> = [];
    for (let i = 0; i < trace.length; i++) {
      const v = Number(trace[i][key]);
      if (segs.length === 0 || segs[segs.length - 1].value !== v) {
        segs.push({ start: i, end: i + 1, value: v });
      } else {
        segs[segs.length - 1].end = i + 1;
      }
    }
    return segs;
  };

  const handleFit = () => {
    if (trace.length === 0) return;
    const target = Math.max(8, Math.min(48, Math.floor(820 / trace.length)));
    setCellWidth(target);
  };

  const labelStep = cellWidth < 14 ? 5 : cellWidth < 22 ? 2 : 1;

  return (
    <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 border-b border-slate-200">
        <div className="min-w-0">
          <h3 className="text-sm font-semibold text-slate-900 truncate">{title}</h3>
          {subtitle && (
            <p className="text-xs text-slate-500 mt-0.5 truncate">{subtitle}</p>
          )}
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <div className="flex items-center gap-1 p-0.5 bg-slate-100 rounded-md">
            <button
              type="button"
              onClick={() => setRadix('dec')}
              className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                radix === 'dec'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Dec
            </button>
            <button
              type="button"
              onClick={() => setRadix('hex')}
              className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                radix === 'hex'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Hex
            </button>
          </div>

          <div className="flex items-center border border-slate-200 rounded-md divide-x divide-slate-200">
            <button
              type="button"
              onClick={() => setCellWidth((w) => Math.max(6, w - 6))}
              aria-label="Zoom out"
              className="p-1.5 text-slate-600 hover:bg-slate-50 hover:text-slate-900 transition-colors cursor-pointer"
            >
              <Minus className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={handleFit}
              aria-label="Fit waveform"
              className="p-1.5 text-slate-600 hover:bg-slate-50 hover:text-slate-900 transition-colors cursor-pointer"
            >
              <Maximize2 className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setCellWidth((w) => Math.min(56, w + 6))}
              aria-label="Zoom in"
              className="p-1.5 text-slate-600 hover:bg-slate-50 hover:text-slate-900 transition-colors cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Main Dark Logic Analyzer Surface */}
      <div className="bg-[#0B1120] text-slate-200 flex">
        {/* Fixed Signal Names Column */}
        <div className="w-40 shrink-0 border-r border-slate-800 bg-[#0F172A] select-none">
          <div className="h-[26px] px-3 flex items-center justify-between text-[11px] font-mono text-slate-400 border-b border-slate-800">
            <span>Signal</span>
            <span>Val</span>
          </div>
          <div className="relative" style={{ height: layout.totalHeight - HEADER_H }}>
            {layout.rows.map((row) => {
              const val =
                inspected && row.kind !== 'clk' && row.key !== 'clk'
                  ? row.kind === 'bus'
                    ? fmtVal(Number(inspected[row.key]))
                    : String(inspected[row.key])
                  : row.kind === 'clk'
                  ? '↕'
                  : '–';
              return (
                <div
                  key={row.label}
                  className="absolute left-0 right-0 px-3 flex items-center justify-between font-mono text-[11px]"
                  style={{ top: row.y - HEADER_H, height: row.h }}
                >
                  <span
                    className={`truncate ${
                      row.key === 'pwm_out' ? 'text-sky-300 font-semibold' : 'text-slate-300'
                    }`}
                  >
                    {row.label}
                  </span>
                  <span
                    className="tabular-nums pl-2 shrink-0"
                    style={{ color: row.color }}
                  >
                    {val}
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        {/* Scrollable Waveform Canvas */}
        <div
          className="flex-1 overflow-x-auto thin-scroll relative"
          onMouseLeave={() => setHoverIdx(null)}
        >
          <svg
            width={svgWidth}
            height={layout.totalHeight}
            className="block cursor-crosshair select-none"
            onMouseMove={(e) => {
              const rect = e.currentTarget.getBoundingClientRect();
              const x = e.clientX - rect.left;
              const idx = Math.floor(x / cellWidth);
              if (idx >= 0 && idx < trace.length) {
                setHoverIdx(idx);
              }
            }}
          >
            {/* Header rule */}
            <line x1={0} y1={HEADER_H} x2={svgWidth} y2={HEADER_H} stroke="#1E293B" strokeWidth={1} />

            {/* Grid ticks & Period boundary guides */}
            {trace.map((s, i) => {
              const x = i * cellWidth;
              const showNum = i % labelStep === 0;
              return (
                <g key={i}>
                  <line
                    x1={x}
                    y1={HEADER_H}
                    x2={x}
                    y2={layout.totalHeight}
                    stroke={s.period_tick ? '#334155' : '#1E293B'}
                    strokeWidth={s.period_tick ? 1 : 0.6}
                    strokeDasharray={s.period_tick ? '3 3' : undefined}
                  />
                  {s.cfg_applied === 1 && (
                    <rect
                      x={x}
                      y={HEADER_H}
                      width={cellWidth}
                      height={layout.totalHeight - HEADER_H}
                      fill="#34D399"
                      fillOpacity={0.07}
                    />
                  )}
                  {s.cfg_error === 1 && s.cfg_we === 1 && (
                    <rect
                      x={x}
                      y={HEADER_H}
                      width={cellWidth}
                      height={layout.totalHeight - HEADER_H}
                      fill="#F87171"
                      fillOpacity={0.09}
                    />
                  )}
                  {showNum && (
                    <text
                      x={x + cellWidth / 2}
                      y={HEADER_H - 8}
                      fill="#64748B"
                      fontSize={10}
                      fontFamily="IBM Plex Mono, monospace"
                      textAnchor="middle"
                    >
                      {s.cycle}
                    </text>
                  )}
                </g>
              );
            })}

            {/* Traces */}
            {layout.rows.map((row) => {
              if (row.kind === 'clk') {
                return (
                  <path
                    key={row.label}
                    d={buildClkPath(row.y, row.h)}
                    fill="none"
                    stroke={row.color}
                    strokeWidth={1.3}
                  />
                );
              }
              if (row.kind === 'bit') {
                const isPwm = row.key === 'pwm_out';
                return (
                  <g key={row.label}>
                    <line
                      x1={0}
                      y1={row.y + row.h + ROW_GAP / 2}
                      x2={svgWidth}
                      y2={row.y + row.h + ROW_GAP / 2}
                      stroke="#131C2E"
                      strokeWidth={1}
                    />
                    <path
                      d={buildBitPath(row.key as keyof PwmState, row.y, row.h)}
                      fill="none"
                      stroke={row.color}
                      strokeWidth={isPwm ? 2 : 1.35}
                    />
                  </g>
                );
              }
              // Multi-bit Bus
              const segs = buildBusSegments(row.key as keyof PwmState);
              return (
                <g key={row.label}>
                  {segs.map((seg, sIdx) => {
                    const x0 = seg.start * cellWidth;
                    const x1 = seg.end * cellWidth;
                    const w = x1 - x0;
                    const yT = row.y + 3;
                    const yM = row.y + row.h / 2;
                    const yB = row.y + row.h - 3;
                    const bev = Math.min(4, w / 4);
                    const pts = `${x0},${yM} ${x0 + bev},${yT} ${x1 - bev},${yT} ${x1},${yM} ${x1 - bev},${yB} ${x0 + bev},${yB}`;
                    return (
                      <g key={sIdx}>
                        <polygon
                          points={pts}
                          fill="#131C2E"
                          stroke={row.color}
                          strokeOpacity={0.75}
                          strokeWidth={1}
                        />
                        {w >= 18 && (
                          <text
                            x={(x0 + x1) / 2}
                            y={yM + 3.5}
                            fill="#E2E8F0"
                            fontSize={10}
                            fontFamily="IBM Plex Mono, monospace"
                            textAnchor="middle"
                          >
                            {fmtVal(seg.value)}
                          </text>
                        )}
                      </g>
                    );
                  })}
                </g>
              );
            })}

            {/* Hover Crosshair */}
            {hoverIdx !== null && (
              <g>
                <rect
                  x={hoverIdx * cellWidth}
                  y={HEADER_H}
                  width={cellWidth}
                  height={layout.totalHeight - HEADER_H}
                  fill="#38BDF8"
                  fillOpacity={0.12}
                />
                <line
                  x1={hoverIdx * cellWidth + cellWidth / 2}
                  y1={0}
                  x2={hoverIdx * cellWidth + cellWidth / 2}
                  y2={layout.totalHeight}
                  stroke="#38BDF8"
                  strokeWidth={1}
                />
              </g>
            )}
          </svg>
        </div>
      </div>

      {/* Quiet Cursor Readout Strip */}
      <div className="px-4 py-2 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 font-mono tabular-nums">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
          <span>
            Cursor: {inspected ? `Cycle ${inspected.cycle}` : '—'}
          </span>
          <span>
            Samples: {trace.length}
          </span>
          <span className="text-emerald-700">
            Green band: shadow commit (cfg_applied)
          </span>
          <span className="text-rose-700">
            Red band: clamped input (cfg_error)
          </span>
        </div>
        <span>Hover canvas to inspect exact register values</span>
      </div>
    </div>
  );
}
