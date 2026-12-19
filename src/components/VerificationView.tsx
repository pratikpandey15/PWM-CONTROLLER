import { Fragment, useState } from 'react';
import { CheckCircle2, XCircle, Play, Activity, ChevronDown, ChevronRight } from 'lucide-react';
import type { TestCaseResult } from '../rtl/pwmSimulator';

interface VerificationViewProps {
  results: TestCaseResult[];
  onRerun: () => void;
  onInspectWaveform: (result: TestCaseResult) => void;
}

export function VerificationView({
  results,
  onRerun,
  onInspectWaveform,
}: VerificationViewProps) {
  const [expandedId, setExpandedId] = useState<string | null>('T10');
  const [category, setCategory] = useState<string>('All');

  const categories = ['All', 'Control', 'Duty Accuracy', 'Boundary', 'Glitch-Free', 'Validation'];
  const filtered = category === 'All' ? results : results.filter((r) => r.category === category);

  const passCount = results.filter((r) => r.passed).length;
  const failCount = results.length - passCount;

  return (
    <div className="space-y-6">
      {/* Honest Environment Notice & Run Action */}
      <div className="bg-white border border-slate-200 rounded-lg p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1">
          <h2 className="text-base font-semibold text-slate-900">
            Self-Checking Testbench Suite ({passCount} Passed · {failCount} Failed)
          </h2>
          <p className="text-xs text-slate-600 max-w-3xl leading-relaxed">
            Executed live against the cycle-accurate TypeScript mirror of{' '}
            <span className="font-mono text-slate-800">rtl/pwm_controller.v</span>{' '}
            (COUNTER_WIDTH = 8, MIN_PERIOD = 2, f_CLK = 50 MHz). Icarus Verilog, GTKWave, and Yosys are not
            installed in this cloud container; run <span className="font-mono text-slate-800">simulation/run_simulation.sh</span>{' '}
            locally to execute <span className="font-mono text-slate-800">testbench/pwm_controller_tb.v</span> natively.
          </p>
        </div>

        <button
          type="button"
          onClick={onRerun}
          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Play className="w-3.5 h-3.5" />
          Re-run 16 Tests
        </button>
      </div>

      {/* Interactive Filter Segmented Bar */}
      <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg w-fit">
        {categories.map((cat) => (
          <button
            key={cat}
            type="button"
            onClick={() => setCategory(cat)}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              category === cat
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {cat}
          </button>
        ))}
      </div>

      {/* Results Table */}
      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                <th className="py-2.5 px-4 font-medium w-20">ID</th>
                <th className="py-2.5 px-3 font-medium">Test Case</th>
                <th className="py-2.5 px-3 font-medium">Category</th>
                <th className="py-2.5 px-3 font-medium">Measured</th>
                <th className="py-2.5 px-3 font-medium">Status</th>
                <th className="py-2.5 px-4 font-medium text-right">Waveform</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.map((t) => {
                const isOpen = expandedId === t.id;
                return (
                  <Fragment key={t.id}>
                    <tr
                      onClick={() => setExpandedId(isOpen ? null : t.id)}
                      className="hover:bg-slate-50 cursor-pointer transition-colors"
                    >
                      <td className="py-3 px-4 font-mono font-semibold text-slate-900 whitespace-nowrap">
                        <span className="inline-flex items-center gap-1.5">
                          {isOpen ? (
                            <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
                          ) : (
                            <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
                          )}
                          {t.id}
                        </span>
                      </td>
                      <td className="py-3 px-3 font-medium text-slate-900">{t.name}</td>
                      <td className="py-3 px-3 text-slate-500">{t.category}</td>
                      <td className="py-3 px-3 font-mono tabular-nums text-slate-700 whitespace-nowrap">
                        {t.measuredHigh}/{t.periodLen} ({t.measuredDutyPct.toFixed(1)}%)
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        {t.passed ? (
                          <span className="inline-flex items-center gap-1 font-mono font-medium text-emerald-700">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            PASS
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 font-mono font-medium text-rose-700">
                            <XCircle className="w-3.5 h-3.5" />
                            FAIL
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onInspectWaveform(t);
                          }}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-blue-700 hover:bg-blue-50 rounded transition-colors cursor-pointer"
                        >
                          <Activity className="w-3.5 h-3.5" />
                          Inspect
                        </button>
                      </td>
                    </tr>
                    {isOpen && (
                      <tr className="bg-slate-50/70">
                        <td colSpan={6} className="px-10 py-3.5 text-xs text-slate-600">
                          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                            <div>
                              <span className="text-slate-500 block">Stimulus</span>
                              <span className="font-mono text-slate-800 mt-0.5 block">{t.stimulus}</span>
                            </div>
                            <div>
                              <span className="text-slate-500 block">Expected Outcome</span>
                              <span className="font-mono text-slate-800 mt-0.5 block">{t.expectedSummary}</span>
                            </div>
                            <div>
                              <span className="text-slate-500 block">Engineering Note</span>
                              <span className="text-slate-700 mt-0.5 block">{t.notes}</span>
                            </div>
                          </div>
                        </td>
                      </tr>
                    )}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Console Log Preview matching Verilog $display format */}
      <div className="bg-[#0B1120] border border-slate-800 rounded-lg p-4 overflow-x-auto thin-scroll">
        <p className="text-[11px] font-mono text-slate-400 mb-2">
          Simulated transcript (mirror of pwm_controller_tb.v $display format)
        </p>
        <pre className="text-[11.5px] font-mono leading-relaxed text-slate-300">
{`====================================================================
  PWM Controller RTL Mirror Testbench (WIDTH=8, MIN_P=2)
====================================================================
${results
  .map(
    (r) =>
      `[${r.passed ? 'PASS' : 'FAIL'}] ${r.id}_${r.name.replace(/[^a-zA-Z0-9]+/g, '_')} | high=${r.measuredHigh}/${r.periodLen} (exp=${r.expectedHigh}) duty=${r.measuredDutyPct.toFixed(2)}%`
  )
  .join('\n')}
====================================================================
  SUMMARY: ${passCount} PASSED, ${failCount} FAILED (Total: ${results.length})
====================================================================`}
        </pre>
      </div>
    </div>
  );
}
