import { useMemo, useState } from 'react';
import { formatFrequency, getMaxPeriod } from '../rtl/pwmSimulator';

export function EquationsView() {
  const [clkMhz, setClkMhz] = useState<number>(50);
  const [width, setWidth] = useState<number>(16);
  const [targetFreqKhz, setTargetFreqKhz] = useState<number>(20);
  const [targetDutyPct, setTargetDutyPct] = useState<number>(37.5);

  const clkHz = Math.max(1, clkMhz * 1_000_000);
  const maxP = getMaxPeriod(width);
  const minP = 2;

  const calc = useMemo(() => {
    const idealP = clkHz / Math.max(1, targetFreqKhz * 1000);
    const P = Math.max(minP, Math.min(maxP, Math.round(idealP)));
    const actualFreqHz = clkHz / P;
    const freqErrPct = ((actualFreqHz - targetFreqKhz * 1000) / (targetFreqKhz * 1000)) * 100;
    const D = Math.max(0, Math.min(P, Math.round((targetDutyPct / 100) * P)));
    const actualDutyPct = (D / P) * 100;
    const dutyErrPct = actualDutyPct - targetDutyPct;
    const dutyResPct = 100 / P;
    const fMin = clkHz / maxP;
    const fMax = clkHz / minP;
    const nextFreqStep = P < maxP ? clkHz / P - clkHz / (P + 1) : 0;

    return {
      P,
      D,
      actualFreqHz,
      freqErrPct,
      actualDutyPct,
      dutyErrPct,
      dutyResPct,
      fMin,
      fMax,
      nextFreqStep,
      periodUs: (P / clkHz) * 1e6,
    };
  }, [clkHz, maxP, minP, targetFreqKhz, targetDutyPct]);

  // Rounding table for common period counts
  const periodSamples = [2, 10, 16, 20, 100, 255, 1000].filter((p) => p <= maxP);

  // Curve data: f_PWM vs P (normalized log-like display)
  const curvePoints = useMemo(() => {
    const pts: Array<{ p: number; f: number }> = [];
    for (let i = 0; i <= 40; i++) {
      const p = 2 + Math.round((i / 40) * 62);
      pts.push({ p, f: clkHz / p });
    }
    return pts;
  }, [clkHz]);

  const maxCurveF = clkHz / 2;

  return (
    <div className="space-y-8">
      {/* Core Equations Strip */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <p className="text-xs font-medium text-slate-500">PWM Frequency</p>
          <p className="font-mono text-lg font-semibold text-slate-900 mt-2">
            f_PWM = f_CLK / P
          </p>
          <p className="text-xs text-slate-500 mt-2 leading-relaxed">
            Exact integer division with zero off-by-one error; counter traverses states 0 through P − 1.
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <p className="text-xs font-medium text-slate-500">Duty Cycle</p>
          <p className="font-mono text-lg font-semibold text-slate-900 mt-2">
            Duty = (D / P) × 100%
          </p>
          <p className="text-xs text-slate-500 mt-2 leading-relaxed">
            D = 0 yields 0% (always LOW); D = P yields 100% (always HIGH) across every valid period.
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <p className="text-xs font-medium text-slate-500">Quantization Step</p>
          <p className="font-mono text-lg font-semibold text-slate-900 mt-2">
            ΔD = 100% / P
          </p>
          <p className="text-xs text-slate-500 mt-2 leading-relaxed">
            Worst-case duty rounding error is ±(50 / P)%. Larger periods trade frequency for finer duty steps.
          </p>
        </div>
      </div>

      {/* Interactive Design Calculator */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-lg p-6 space-y-5">
          <div>
            <h2 className="text-base font-semibold text-slate-900">Design Calculator</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Compute nearest synthesizable period and duty register values.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <label className="block">
              <span className="text-xs font-medium text-slate-700">Clock (MHz)</span>
              <input
                type="number"
                min={0.1}
                max={500}
                step={1}
                value={clkMhz}
                onChange={(e) => setClkMhz(Math.max(0.1, Number(e.target.value) || 50))}
                className="mt-1.5 w-full px-3 py-2 text-sm font-mono tabular-nums bg-slate-50 border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
              />
            </label>

            <label className="block">
              <span className="text-xs font-medium text-slate-700">Counter Width (bits)</span>
              <select
                value={width}
                onChange={(e) => setWidth(Number(e.target.value))}
                className="mt-1.5 w-full px-3 py-2 text-sm font-mono bg-slate-50 border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
              >
                {[4, 8, 10, 12, 16, 20, 24].map((w) => (
                  <option key={w} value={w}>{w}-bit (max {getMaxPeriod(w).toLocaleString()})</option>
                ))}
              </select>
            </label>
          </div>

          <label className="block">
            <div className="flex justify-between text-xs">
              <span className="font-medium text-slate-700">Target PWM Frequency</span>
              <span className="font-mono tabular-nums text-slate-600">{targetFreqKhz.toFixed(1)} kHz</span>
            </div>
            <input
              type="number"
              min={0.01}
              max={250000}
              step={1}
              value={targetFreqKhz}
              onChange={(e) => setTargetFreqKhz(Math.max(0.01, Number(e.target.value) || 1))}
              className="mt-1.5 w-full px-3 py-2 text-sm font-mono tabular-nums bg-slate-50 border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
            />
          </label>

          <label className="block">
            <div className="flex justify-between text-xs">
              <span className="font-medium text-slate-700">Target Duty Cycle</span>
              <span className="font-mono tabular-nums text-slate-600">{targetDutyPct.toFixed(2)}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={100}
              step={0.5}
              value={targetDutyPct}
              onChange={(e) => setTargetDutyPct(Number(e.target.value))}
              className="mt-2 w-full accent-blue-600 cursor-pointer"
            />
          </label>

          <div className="pt-4 border-t border-slate-100 grid grid-cols-2 gap-4 text-xs">
            <div>
              <p className="text-slate-500">Legal Range (f_min – f_max)</p>
              <p className="font-mono tabular-nums text-slate-900 mt-1">
                {formatFrequency(calc.fMin)} – {formatFrequency(calc.fMax)}
              </p>
            </div>
            <div>
              <p className="text-slate-500">Local Δf Step (P → P+1)</p>
              <p className="font-mono tabular-nums text-slate-900 mt-1">
                {formatFrequency(calc.nextFreqStep)}
              </p>
            </div>
          </div>
        </div>

        {/* Computed Output & Frequency Curve */}
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-lg p-6 flex flex-col justify-between gap-6">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pb-5 border-b border-slate-100">
            <div>
              <p className="text-xs text-slate-500">period_in</p>
              <p className="text-2xl font-mono font-semibold tabular-nums text-slate-900 mt-1">
                {calc.P}
              </p>
              <p className="text-[11px] font-mono text-slate-500 mt-0.5">{calc.periodUs.toFixed(2)} µs</p>
            </div>
            <div>
              <p className="text-xs text-slate-500">duty_in</p>
              <p className="text-2xl font-mono font-semibold tabular-nums text-blue-700 mt-1">
                {calc.D}
              </p>
              <p className="text-[11px] font-mono text-slate-500 mt-0.5">HIGH cycles</p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Actual f_PWM</p>
              <p className="text-lg font-mono font-semibold tabular-nums text-slate-900 mt-2">
                {formatFrequency(calc.actualFreqHz)}
              </p>
              <p className="text-[11px] font-mono text-slate-500 mt-0.5">
                err {calc.freqErrPct >= 0 ? '+' : ''}{calc.freqErrPct.toFixed(3)}%
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Actual Duty</p>
              <p className="text-lg font-mono font-semibold tabular-nums text-slate-900 mt-2">
                {calc.actualDutyPct.toFixed(3)}%
              </p>
              <p className="text-[11px] font-mono text-slate-500 mt-0.5">
                err {calc.dutyErrPct >= 0 ? '+' : ''}{calc.dutyErrPct.toFixed(3)}%
              </p>
            </div>
          </div>

          {/* Crisp SVG Hyperbolic Curve: f_PWM = f_CLK / P */}
          <div>
            <div className="flex items-center justify-between text-xs text-slate-500 mb-2">
              <span>Achievable Frequency Curve (P = 2 .. 64 cycles)</span>
              <span className="font-mono">Hyperbolic 1/P decay</span>
            </div>
            <svg viewBox="0 0 560 155" className="w-full h-auto block font-mono">
              <line x1="42" y1="12" x2="42" y2="128" stroke="#CBD5E1" strokeWidth="1" />
              <line x1="42" y1="128" x2="544" y2="128" stroke="#CBD5E1" strokeWidth="1" />
              {[0.25, 0.5, 0.75, 1].map((t) => {
                const y = 128 - t * 112;
                return (
                  <g key={t}>
                    <line x1="42" y1={y} x2="544" y2={y} stroke="#F1F5F9" strokeWidth="1" />
                    <text x="36" y={y + 3} fontSize="9" fill="#94A3B8" textAnchor="end">
                      {((maxCurveF * t) / 1e6).toFixed(1)}M
                    </text>
                  </g>
                );
              })}
              <polyline
                fill="none"
                stroke="#2563EB"
                strokeWidth="2"
                points={curvePoints
                  .map((pt) => {
                    const x = 42 + ((pt.p - 2) / 62) * 500;
                    const y = 128 - (pt.f / maxCurveF) * 112;
                    return `${x},${y}`;
                  })
                  .join(' ')}
              />
              {curvePoints
                .filter((_, idx) => idx % 4 === 0)
                .map((pt) => {
                  const x = 42 + ((pt.p - 2) / 62) * 500;
                  const y = 128 - (pt.f / maxCurveF) * 112;
                  return <circle key={pt.p} cx={x} cy={y} r="2.5" fill="#1D4ED8" />;
                })}
              <text x="42" y="145" fontSize="9.5" fill="#64748B">P=2</text>
              <text x="292" y="145" fontSize="9.5" fill="#64748B" textAnchor="middle">P=33</text>
              <text x="542" y="145" fontSize="9.5" fill="#64748B" textAnchor="end">P=64</text>
            </svg>
          </div>
        </div>
      </div>

      {/* Quantization & Integer Rounding Table */}
      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200">
          <h3 className="text-sm font-semibold text-slate-900">
            Duty-Cycle Resolution &amp; Rounding Effects ({clkMhz} MHz Clock)
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs font-mono tabular-nums">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-slate-600 font-sans">
                <th className="py-2.5 px-4 font-medium">Period (P)</th>
                <th className="py-2.5 px-4 font-medium">PWM Freq</th>
                <th className="py-2.5 px-4 font-medium">Resolution (ΔD)</th>
                <th className="py-2.5 px-4 font-medium">25% Actual</th>
                <th className="py-2.5 px-4 font-medium">50% Actual</th>
                <th className="py-2.5 px-4 font-medium">75% Actual</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {periodSamples.map((p) => {
                const pct = (target: number) => {
                  const d = Math.round((target / 100) * p);
                  return `${d}/${p} (${((d / p) * 100).toFixed(2)}%)`;
                };
                return (
                  <tr key={p} className="hover:bg-slate-50/70">
                    <td className="py-2.5 px-4 text-slate-900 font-medium">{p}</td>
                    <td className="py-2.5 px-4 text-slate-700">{formatFrequency(clkHz / p)}</td>
                    <td className="py-2.5 px-4 text-slate-700">{(100 / p).toFixed(3)}%</td>
                    <td className="py-2.5 px-4 text-slate-600">{pct(25)}</td>
                    <td className="py-2.5 px-4 text-slate-600">{pct(50)}</td>
                    <td className="py-2.5 px-4 text-slate-600">{pct(75)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
