export function BlockDiagram() {
  return (
    <div className="space-y-8">
      {/* Top-Level SVG RTL Block Diagram */}
      <div className="bg-white border border-slate-200 rounded-lg p-6 overflow-x-auto">
        <div className="flex flex-wrap items-baseline justify-between gap-2 mb-5">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Top-Level RTL Block Diagram
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Single clock domain (clk) · Asynchronous active-low reset (rst_n) · Registered glitch-free output
            </p>
          </div>
          <span className="text-xs font-mono text-slate-500">
            pwm_controller.v (Verilog-2001)
          </span>
        </div>

        <svg
          viewBox="0 0 940 370"
          className="w-full min-w-[740px] h-auto block font-mono"
          role="img"
          aria-label="PWM controller RTL architecture block diagram"
        >
          <defs>
            <marker id="arrow" viewBox="0 0 10 10" refX="8.5" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
              <path d="M 0 1 L 10 5 L 0 9 z" fill="#475569" />
            </marker>
            <marker id="arrowBlue" viewBox="0 0 10 10" refX="8.5" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
              <path d="M 0 1 L 10 5 L 0 9 z" fill="#2563EB" />
            </marker>
          </defs>

          {/* Outer module boundary */}
          <rect x="130" y="20" width="680" height="330" rx="8" fill="#F8FAFC" stroke="#CBD5E1" strokeWidth="1.5" strokeDasharray="5 4" />
          <text x="148" y="42" fill="#475569" fontSize="11" fontWeight="600">
            pwm_controller (COUNTER_WIDTH = W)
          </text>

          {/* pwm_config block */}
          <rect x="200" y="68" width="230" height="128" rx="6" fill="#FFFFFF" stroke="#2563EB" strokeWidth="1.5" />
          <rect x="200" y="68" width="230" height="28" rx="6" fill="#EFF6FF" />
          <rect x="200" y="88" width="230" height="8" fill="#EFF6FF" />
          <text x="315" y="86" fill="#1E40AF" fontSize="12" fontWeight="600" textAnchor="middle">
            pwm_config (u_config)
          </text>
          <text x="315" y="114" fill="#334155" fontSize="10.5" textAnchor="middle">
            Range Check &amp; Clamping
          </text>
          <text x="315" y="132" fill="#334155" fontSize="10.5" textAnchor="middle">
            Shadow Registers (P, D)
          </text>
          <text x="315" y="150" fill="#334155" fontSize="10.5" textAnchor="middle">
            Boundary Commit Mux
          </text>
          <text x="315" y="168" fill="#334155" fontSize="10.5" textAnchor="middle">
            Active Registers (P, D)
          </text>

          {/* pwm_counter block */}
          <rect x="200" y="226" width="230" height="96" rx="6" fill="#FFFFFF" stroke="#334155" strokeWidth="1.5" />
          <rect x="200" y="226" width="230" height="28" rx="6" fill="#F1F5F9" />
          <rect x="200" y="246" width="230" height="8" fill="#F1F5F9" />
          <text x="315" y="244" fill="#0F172A" fontSize="12" fontWeight="600" textAnchor="middle">
            pwm_counter (u_counter)
          </text>
          <text x="315" y="274" fill="#334155" fontSize="10.5" textAnchor="middle">
            Modulo-P Up Counter
          </text>
          <text x="315" y="292" fill="#334155" fontSize="10.5" textAnchor="middle">
            0 .. active_period - 1
          </text>
          <text x="315" y="309" fill="#64748B" fontSize="10" textAnchor="middle">
            Terminal compare → period_end
          </text>

          {/* pwm_comparator block */}
          <rect x="520" y="176" width="230" height="122" rx="6" fill="#FFFFFF" stroke="#2563EB" strokeWidth="1.5" />
          <rect x="520" y="176" width="230" height="28" rx="6" fill="#EFF6FF" />
          <rect x="520" y="196" width="230" height="8" fill="#EFF6FF" />
          <text x="635" y="194" fill="#1E40AF" fontSize="12" fontWeight="600" textAnchor="middle">
            pwm_comparator (u_comparator)
          </text>
          <text x="635" y="228" fill="#334155" fontSize="11" textAnchor="middle">
            count_q &lt; active_duty
          </text>
          <rect x="576" y="244" width="118" height="36" rx="4" fill="#F1F5F9" stroke="#475569" strokeWidth="1.2" />
          <text x="635" y="266" fill="#0F172A" fontSize="10.5" fontWeight="600" textAnchor="middle">
            Output D-FF
          </text>

          {/* External Input Arrows (Left) */}
          {[
            { y: 98, label: 'period_in[W-1:0]' },
            { y: 122, label: 'duty_in[W-1:0]' },
            { y: 146, label: 'cfg_we' },
          ].map((p) => (
            <g key={p.label}>
              <line x1="20" y1={p.y} x2="198" y2={p.y} stroke="#475569" strokeWidth="1.3" markerEnd="url(#arrow)" />
              <text x="20" y={p.y - 5} fill="#0F172A" fontSize="10.5">{p.label}</text>
            </g>
          ))}

          {/* Global Control Lines */}
          {[
            { y: 248, label: 'enable' },
            { y: 274, label: 'clk' },
            { y: 300, label: 'rst_n' },
          ].map((p) => (
            <g key={p.label}>
              <line x1="20" y1={p.y} x2="198" y2={p.y} stroke="#475569" strokeWidth="1.3" markerEnd="url(#arrow)" />
              <text x="20" y={p.y - 5} fill="#0F172A" fontSize="10.5">{p.label}</text>
            </g>
          ))}
          {/* Tap clk/rst_n/enable up to u_config */}
          <line x1="168" y1="248" x2="168" y2="176" stroke="#94A3B8" strokeWidth="1" strokeDasharray="3 3" />
          <line x1="168" y1="176" x2="198" y2="176" stroke="#94A3B8" strokeWidth="1" markerEnd="url(#arrow)" />
          <circle cx="168" cy="248" r="2.5" fill="#475569" />
          <text x="163" y="214" fill="#64748B" fontSize="9.5" textAnchor="end">clk, rst_n, en</text>

          {/* Internal: active_period u_config -> u_counter */}
          <path d="M 380 196 L 380 224" fill="none" stroke="#475569" strokeWidth="1.4" markerEnd="url(#arrow)" />
          <text x="387" y="214" fill="#334155" fontSize="9.5">active_period[W-1:0]</text>

          {/* Internal: period_end feedback u_counter -> u_config */}
          <path d="M 248 226 L 248 198" fill="none" stroke="#2563EB" strokeWidth="1.4" markerEnd="url(#arrowBlue)" />
          <text x="242" y="214" fill="#1D4ED8" fontSize="9.5" textAnchor="end">period_end</text>

          {/* Internal: active_duty u_config -> u_comparator */}
          <path d="M 430 162 L 495 162 L 495 215 L 518 215" fill="none" stroke="#475569" strokeWidth="1.4" markerEnd="url(#arrow)" />
          <text x="488" y="156" fill="#334155" fontSize="9.5" textAnchor="end">active_duty[W-1:0]</text>

          {/* Internal: count_q u_counter -> u_comparator */}
          <path d="M 430 264 L 518 264" fill="none" stroke="#475569" strokeWidth="1.4" markerEnd="url(#arrow)" />
          <text x="474" y="257" fill="#334155" fontSize="9.5" textAnchor="middle">count_q[W-1:0]</text>

          {/* Status Outputs (Right from u_config) */}
          {[
            { y: 90, label: 'cfg_pending' },
            { y: 114, label: 'cfg_applied' },
            { y: 138, label: 'cfg_error' },
          ].map((o) => (
            <g key={o.label}>
              <line x1="430" y1={o.y} x2="915" y2={o.y} stroke="#475569" strokeWidth="1.2" markerEnd="url(#arrow)" />
              <text x="822" y={o.y - 5} fill="#0F172A" fontSize="10.5">{o.label}</text>
            </g>
          ))}

          {/* Primary pwm_out */}
          <line x1="750" y1="262" x2="915" y2="262" stroke="#2563EB" strokeWidth="2.2" markerEnd="url(#arrowBlue)" />
          <text x="822" y="255" fill="#1D4ED8" fontSize="11.5" fontWeight="600">pwm_out</text>

          {/* period_tick & count_out */}
          <path d="M 430 302 L 474 302 L 474 322 L 915 322" fill="none" stroke="#64748B" strokeWidth="1.2" markerEnd="url(#arrow)" />
          <text x="822" y="317" fill="#475569" fontSize="10">period_tick / count_out</text>
        </svg>
      </div>

      {/* Signal Table + Design Rationale */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200">
            <h3 className="text-sm font-semibold text-slate-900">Port Interface Summary</h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                  <th className="py-2.5 px-4 font-medium">Signal</th>
                  <th className="py-2.5 px-3 font-medium">Dir</th>
                  <th className="py-2.5 px-3 font-medium">Width</th>
                  <th className="py-2.5 px-4 font-medium">Description</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {[
                  ['clk', 'in', '1', 'System clock (single clock domain, no generated clocks).'],
                  ['rst_n', 'in', '1', 'Asynchronous active-low reset forcing pwm_out = 0 and defaults.'],
                  ['enable', 'in', '1', 'Synchronous enable. Low resets count_out and holds output LOW.'],
                  ['cfg_we', 'in', '1', 'Write strobe capturing period_in / duty_in into shadow registers.'],
                  ['period_in', 'in', 'W', 'Requested PWM period in clock cycles [MIN_PERIOD, 2^W - 1].'],
                  ['duty_in', 'in', 'W', 'Requested HIGH cycles per period [0, period_in].'],
                  ['pwm_out', 'out', '1', 'Registered glitch-free PWM output driven by D flip-flop.'],
                  ['count_out', 'out', 'W', 'Current modulo-P counter value (0 to active_period - 1).'],
                  ['active_period_out', 'out', 'W', 'Active period currently driving the counter.'],
                  ['active_duty_out', 'out', 'W', 'Active duty threshold currently driving the comparator.'],
                  ['period_tick', 'out', '1', 'Asserted on final cycle (count_out == active_period - 1).'],
                  ['cfg_pending', 'out', '1', 'High while a shadow update awaits the next period boundary.'],
                  ['cfg_applied', 'out', '1', 'Single-cycle pulse when shadow registers commit to active.'],
                  ['cfg_error', 'out', '1', 'High if the most recent write required range clamping.'],
                ].map(([sig, dir, width, desc]) => (
                  <tr key={sig} className="hover:bg-slate-50/70">
                    <td className="py-2 px-4 font-mono font-medium text-slate-900 whitespace-nowrap">{sig}</td>
                    <td className="py-2 px-3 font-mono text-slate-600">{dir}</td>
                    <td className="py-2 px-3 font-mono tabular-nums text-slate-600">{width}</td>
                    <td className="py-2 px-4 text-slate-600">{desc}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
          <h3 className="text-sm font-semibold text-slate-900">Key Architectural Choices</h3>
          {[
            {
              title: 'Asynchronous active-low reset',
              body: 'Drives pwm_out = 0 safely even if clk is absent during power-on initialization.',
            },
            {
              title: 'Shadow-to-active buffering',
              body: 'Prevents mid-frame duty or period writes from slicing a pulse short or stalling the counter.',
            },
            {
              title: 'Exact-edge write handling',
              body: 'Writes coinciding with period_tick commit immediately without adding a full extra period of latency.',
            },
            {
              title: 'Registered output stage',
              body: 'Captures (count_q < active_duty) in a flip-flop to remove combinational comparator carry glitches.',
            },
            {
              title: 'Explicit default assignments',
              body: 'Every combinational branch in pwm_config initializes outputs upfront to prevent inferred latches.',
            },
          ].map((item) => (
            <div key={item.title} className="pt-3 first:pt-0 border-t first:border-t-0 border-slate-100">
              <p className="text-xs font-semibold text-slate-900">{item.title}</p>
              <p className="text-xs text-slate-600 leading-relaxed mt-1">{item.body}</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
