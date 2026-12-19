import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Download,
  Play,
  Pause,
  StepForward,
  RotateCcw,
  FastForward,
  SlidersHorizontal,
  AlertTriangle,
} from 'lucide-react';
import {
  PwmRtlModel,
  formatFrequency,
  generateVCD,
  getMaxPeriod,
  runScenarioPreset,
  runVerificationSuite,
  type PwmParams,
  type PwmState,
  type ScenarioId,
  type TestCaseResult,
} from './rtl/pwmSimulator';
import { WaveformViewer } from './components/WaveformViewer';
import { BlockDiagram } from './components/BlockDiagram';
import { EquationsView } from './components/EquationsView';
import { VerificationView } from './components/VerificationView';
import { RepositoryView } from './components/RepositoryView';

type TabId = 'workbench' | 'verification' | 'architecture' | 'equations' | 'repository';

const MAX_TRACE = 140;

const SCENARIOS: Array<{ id: ScenarioId; label: string }> = [
  { id: 'duty_sweep', label: 'Duty Sweep (0→100%)' },
  { id: 'mid_period_duty', label: 'Mid-Period Duty' },
  { id: 'mid_period_period', label: 'Period Change' },
  { id: 'back_to_back', label: 'Back-to-Back' },
  { id: 'invalid_clamp', label: 'Invalid Clamp' },
];

export default function App() {
  const [activeTab, setActiveTab] = useState<TabId>('workbench');

  // Initial preset: Duty Sweep showing 0%, 25%, 50%, 75%, 100% cleanly on first load
  const initialPreset = useMemo(() => runScenarioPreset('duty_sweep'), []);

  const [params, setParams] = useState<PwmParams>(initialPreset.params);
  const [trace, setTrace] = useState<PwmState[]>(initialPreset.trace);
  const [waveTitle, setWaveTitle] = useState<string>(initialPreset.title);
  const [waveSubtitle, setWaveSubtitle] = useState<string>(initialPreset.description);
  const [activeScenario, setActiveScenario] = useState<ScenarioId | null>('duty_sweep');

  // Live stepping model ref synced whenever user loads a new scenario or resets
  const modelRef = useRef<PwmRtlModel>(new PwmRtlModel(initialPreset.params));
  useEffect(() => {
    const last = initialPreset.trace[initialPreset.trace.length - 1];
    if (last) {
      modelRef.current.state = { ...last };
    }
  }, [initialPreset]);

  // Interactive runtime input controls
  const [enableIn, setEnableIn] = useState<boolean>(true);
  const [periodInput, setPeriodInput] = useState<number>(12);
  const [dutyInput, setDutyInput] = useState<number>(6);
  const [isRunning, setIsRunning] = useState<boolean>(false);

  // Self-checking testbench suite state
  const [tbResults, setTbResults] = useState<TestCaseResult[]>(() => runVerificationSuite());

  const maxPeriod = getMaxPeriod(params.counterWidth);
  const latest = trace[trace.length - 1] ?? modelRef.current.state;

  const appendStates = (nextStates: PwmState[]) => {
    setTrace((prev) => {
      const merged = [...prev, ...nextStates];
      return merged.length > MAX_TRACE ? merged.slice(merged.length - MAX_TRACE) : merged;
    });
  };

  const handleLoadScenario = (scenarioId: ScenarioId) => {
    setIsRunning(false);
    const res = runScenarioPreset(scenarioId);
    setActiveScenario(scenarioId);
    setParams(res.params);
    setTrace(res.trace);
    setWaveTitle(res.title);
    setWaveSubtitle(res.description);

    const last = res.trace[res.trace.length - 1];
    const m = new PwmRtlModel(res.params);
    if (last) {
      m.state = { ...last };
      setPeriodInput(last.active_period);
      setDutyInput(last.active_duty);
      setEnableIn(last.enable === 1);
    }
    modelRef.current = m;
  };

  const handleStep = (count = 1, forceWe = false, overrideP?: number, overrideD?: number) => {
    const p = overrideP !== undefined ? overrideP : periodInput;
    const d = overrideD !== undefined ? overrideD : dutyInput;
    const batch: PwmState[] = [];
    for (let i = 0; i < count; i++) {
      const we = forceWe && i === 0 ? 1 : 0;
      batch.push(
        modelRef.current.stepClock({
          rst_n: 1,
          enable: enableIn ? 1 : 0,
          cfg_we: we,
          period_in: p,
          duty_in: d,
        })
      );
    }
    setActiveScenario(null);
    appendStates(batch);
  };

  const handleAsyncReset = () => {
    setIsRunning(false);
    setActiveScenario(null);
    modelRef.current.params = { ...params };
    const s = modelRef.current.applyAsyncReset({
      enable: enableIn ? 1 : 0,
      cfg_we: 0,
      period_in: periodInput,
      duty_in: dutyInput,
    });
    const s2 = modelRef.current.stepClock({
      rst_n: 0,
      enable: enableIn ? 1 : 0,
      cfg_we: 0,
      period_in: periodInput,
      duty_in: dutyInput,
    });
    setWaveTitle('Interactive Live Simulation');
    setWaveSubtitle('Asynchronous active-low reset asserted. Click Step or Run to continue.');
    appendStates([s, s2]);
  };

  const handleApplyConfig = () => {
    setWaveTitle('Interactive Live Simulation');
    setWaveSubtitle(
      `cfg_we pulse captured P=${periodInput}, D=${dutyInput}. ${
        enableIn ? 'Shadow register waits until period_tick to commit.' : 'Disabled: committed immediately.'
      }`
    );
    handleStep(1, true);
  };

  const handleInjectInvalid = (kind: 'zero_period' | 'duty_overflow') => {
    setWaveTitle('Interactive Live Simulation — Invalid Input Test');
    if (kind === 'zero_period') {
      setWaveSubtitle('Injected period_in = 0 (< MIN_PERIOD = 2). Clamped safely with cfg_error = 1.');
      handleStep(1, true, 0, 1);
    } else {
      const badDuty = periodInput + 15;
      setWaveSubtitle(`Injected duty_in = ${badDuty} (> period_in = ${periodInput}). Clamped to 100% with cfg_error = 1.`);
      handleStep(1, true, periodInput, badDuty);
    }
  };

  // Continuous live stepping loop when Run is active
  useEffect(() => {
    if (!isRunning) return;
    const timer = window.setInterval(() => {
      handleStep(1, false);
    }, 180);
    return () => window.clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isRunning, enableIn, periodInput, dutyInput]);

  const handleExportVCD = () => {
    const vcdContent = generateVCD(trace, params);
    const blob = new Blob([vcdContent], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `pwm_controller_${activeScenario ?? 'interactive'}.vcd`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleInspectTestWaveform = (result: TestCaseResult) => {
    setIsRunning(false);
    setActiveScenario(null);
    setParams(result.params);
    setTrace(result.trace);
    setWaveTitle(`${result.id}: ${result.name}`);
    setWaveSubtitle(`${result.stimulus} — ${result.expectedSummary}`);
    const last = result.trace[result.trace.length - 1];
    const m = new PwmRtlModel(result.params);
    if (last) m.state = { ...last };
    modelRef.current = m;
    setActiveTab('workbench');
  };

  const handleParamChange = (nextWidth: number, nextClkMhz: number) => {
    const nextMax = getMaxPeriod(nextWidth);
    const safeDefP = Math.min(params.defaultPeriod, nextMax);
    const updated: PwmParams = {
      ...params,
      counterWidth: nextWidth,
      clkFreqHz: Math.max(100_000, Math.round(nextClkMhz * 1_000_000)),
      defaultPeriod: Math.max(2, safeDefP),
      defaultDuty: Math.min(params.defaultDuty, Math.max(2, safeDefP)),
    };
    setParams(updated);
    modelRef.current.params = updated;
    if (periodInput > nextMax) setPeriodInput(nextMax);
    if (dutyInput > nextMax) setDutyInput(nextMax);
  };

  const actualFreqHz = latest.active_period > 0 ? params.clkFreqHz / latest.active_period : 0;
  const actualDutyPct =
    latest.active_period > 0 ? (latest.active_duty / latest.active_period) * 100 : 0;
  const resolutionPct = latest.active_period > 0 ? 100 / latest.active_period : 0;
  const passedCount = tbResults.filter((r) => r.passed).length;

  const navItems: Array<{ id: TabId; label: string }> = [
    { id: 'workbench', label: 'Workbench' },
    { id: 'verification', label: 'Verification' },
    { id: 'architecture', label: 'Architecture' },
    { id: 'equations', label: 'Equations' },
    { id: 'repository', label: 'Repository' },
  ];

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col">
      {/* Strict 3-Zone Top Bar Contract */}
      <header className="sticky top-0 z-30 bg-white border-b border-slate-200 px-4 sm:px-6 lg:px-8">
        <div className="max-w-[1440px] mx-auto h-14 flex items-center justify-between gap-8">
          {/* Zone 1: Single wordmark */}
          <button
            type="button"
            onClick={() => setActiveTab('workbench')}
            className="text-base font-semibold tracking-tight text-slate-900 whitespace-nowrap shrink-0 cursor-pointer"
          >
            PWM Controller
          </button>

          {/* Zone 2: 5 concise single-line nav links */}
          <nav className="hidden md:flex items-center gap-6 text-sm h-full">
            {navItems.map((item) => {
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`h-full inline-flex items-center border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    isActive
                      ? 'border-blue-600 text-slate-900 font-medium'
                      : 'border-transparent text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: 1 primary action */}
          <button
            type="button"
            onClick={handleExportVCD}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            Export VCD
          </button>
        </div>

        {/* Mobile navigation row */}
        <nav className="md:hidden flex items-center gap-4 overflow-x-auto pb-2 text-xs border-t border-slate-100 pt-2">
          {navItems.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveTab(item.id)}
              className={`whitespace-nowrap shrink-0 pb-1 border-b-2 cursor-pointer ${
                activeTab === item.id
                  ? 'border-blue-600 text-slate-900 font-medium'
                  : 'border-transparent text-slate-600'
              }`}
            >
              {item.label}
            </button>
          ))}
        </nav>
      </header>

      {/* Main Content Container */}
      <main className="flex-1 w-full max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-6">
        {activeTab === 'workbench' && (
          <div className="space-y-6">
            {/* Compact Heading + Preset Selector Row */}
            <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
              <div>
                <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-slate-900">
                  Parameterized PWM RTL Workbench
                </h1>
                <p className="text-xs text-slate-500 mt-1">
                  Verilog-2001 · {params.counterWidth}-bit counter · {formatFrequency(params.clkFreqHz)} clock · {passedCount}/16 mirror tests passing
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg">
                {SCENARIOS.map((sc) => (
                  <button
                    key={sc.id}
                    type="button"
                    onClick={() => handleLoadScenario(sc.id)}
                    className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      activeScenario === sc.id
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {sc.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Asymmetric Split Console */}
            <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
              {/* Left Control Column */}
              <aside className="xl:col-span-3 bg-white border border-slate-200 rounded-lg p-5 space-y-5">
                <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-900">
                    <SlidersHorizontal className="w-3.5 h-3.5 text-slate-500" />
                    Parameters &amp; Stimulus
                  </span>
                  <button
                    type="button"
                    onClick={handleAsyncReset}
                    className="inline-flex items-center gap-1 text-xs font-medium text-rose-700 hover:text-rose-800 cursor-pointer whitespace-nowrap"
                  >
                    <RotateCcw className="w-3 h-3" />
                    Reset
                  </button>
                </div>

                {/* Clock & Counter Width */}
                <div className="grid grid-cols-2 gap-3">
                  <label className="block">
                    <span className="text-[11px] font-medium text-slate-600">Clock (MHz)</span>
                    <input
                      type="number"
                      min={1}
                      max={250}
                      value={Math.round(params.clkFreqHz / 1_000_000)}
                      onChange={(e) => handleParamChange(params.counterWidth, Math.max(1, Number(e.target.value) || 50))}
                      className="mt-1 w-full px-2.5 py-1.5 text-xs font-mono tabular-nums bg-slate-50 border border-slate-200 rounded-md focus:outline-none focus:border-blue-600"
                    />
                  </label>
                  <label className="block">
                    <span className="text-[11px] font-medium text-slate-600">Width (bits)</span>
                    <select
                      value={params.counterWidth}
                      onChange={(e) => handleParamChange(Number(e.target.value), params.clkFreqHz / 1_000_000)}
                      className="mt-1 w-full px-2 py-1.5 text-xs font-mono bg-slate-50 border border-slate-200 rounded-md focus:outline-none focus:border-blue-600"
                    >
                      {[4, 8, 10, 12, 16].map((w) => (
                        <option key={w} value={w}>{w}-bit</option>
                      ))}
                    </select>
                  </label>
                </div>

                {/* Period & Duty Inputs */}
                <div className="space-y-3.5 pt-3 border-t border-slate-100">
                  <label className="block">
                    <div className="flex justify-between text-[11px]">
                      <span className="font-medium text-slate-600">period_in (cycles)</span>
                      <span className="font-mono text-slate-500">min 2 · max {maxPeriod}</span>
                    </div>
                    <input
                      type="number"
                      min={0}
                      max={maxPeriod}
                      value={periodInput}
                      onChange={(e) => setPeriodInput(Math.max(0, Math.floor(Number(e.target.value) || 0)))}
                      className="mt-1 w-full px-2.5 py-1.5 text-xs font-mono tabular-nums bg-slate-50 border border-slate-200 rounded-md focus:outline-none focus:border-blue-600"
                    />
                  </label>

                  <label className="block">
                    <div className="flex justify-between text-[11px]">
                      <span className="font-medium text-slate-600">duty_in (cycles)</span>
                      <span className="font-mono tabular-nums text-slate-600">
                        {periodInput > 0 ? ((dutyInput / periodInput) * 100).toFixed(1) : '0.0'}%
                      </span>
                    </div>
                    <input
                      type="number"
                      min={0}
                      max={maxPeriod}
                      value={dutyInput}
                      onChange={(e) => setDutyInput(Math.max(0, Math.floor(Number(e.target.value) || 0)))}
                      className="mt-1 w-full px-2.5 py-1.5 text-xs font-mono tabular-nums bg-slate-50 border border-slate-200 rounded-md focus:outline-none focus:border-blue-600"
                    />
                    <input
                      type="range"
                      min={0}
                      max={Math.max(2, Math.min(maxPeriod, periodInput || 2))}
                      value={Math.min(dutyInput, Math.max(2, Math.min(maxPeriod, periodInput || 2)))}
                      onChange={(e) => setDutyInput(Number(e.target.value))}
                      className="mt-2 w-full accent-blue-600 cursor-pointer"
                    />
                  </label>

                  {/* Quick Duty Presets */}
                  <div className="grid grid-cols-5 gap-1">
                    {[0, 25, 50, 75, 100].map((pct) => (
                      <button
                        key={pct}
                        type="button"
                        onClick={() => {
                          const p = Math.max(2, periodInput);
                          setDutyInput(Math.round((pct / 100) * p));
                        }}
                        className="py-1 text-[11px] font-mono tabular-nums border border-slate-200 rounded hover:bg-slate-50 text-slate-700 cursor-pointer"
                      >
                        {pct}%
                      </button>
                    ))}
                  </div>

                  {/* Enable Toggle */}
                  <label className="flex items-center justify-between pt-1 cursor-pointer">
                    <span className="text-xs font-medium text-slate-700">Output enable</span>
                    <input
                      type="checkbox"
                      checked={enableIn}
                      onChange={(e) => setEnableIn(e.target.checked)}
                      className="w-4 h-4 accent-blue-600 cursor-pointer"
                    />
                  </label>

                  <button
                    type="button"
                    onClick={handleApplyConfig}
                    className="w-full py-2 px-3 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-md transition-colors cursor-pointer"
                  >
                    Write Shadow Config (cfg_we)
                  </button>
                </div>

                {/* Simulation Stepper Controls */}
                <div className="pt-3 border-t border-slate-100 space-y-2">
                  <span className="text-[11px] font-medium text-slate-600 block">Clock Control</span>
                  <div className="grid grid-cols-3 gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleStep(1)}
                      className="inline-flex items-center justify-center gap-1 py-2 text-xs font-medium border border-slate-200 rounded-md hover:bg-slate-50 text-slate-800 cursor-pointer whitespace-nowrap"
                    >
                      <StepForward className="w-3.5 h-3.5" />
                      +1
                    </button>
                    <button
                      type="button"
                      onClick={() => handleStep(Math.max(2, latest.active_period))}
                      className="inline-flex items-center justify-center gap-1 py-2 text-xs font-medium border border-slate-200 rounded-md hover:bg-slate-50 text-slate-800 cursor-pointer whitespace-nowrap"
                    >
                      <FastForward className="w-3.5 h-3.5" />
                      Frame
                    </button>
                    <button
                      type="button"
                      onClick={() => setIsRunning((r) => !r)}
                      className={`inline-flex items-center justify-center gap-1 py-2 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                        isRunning
                          ? 'bg-slate-900 text-white hover:bg-slate-800'
                          : 'border border-slate-200 text-slate-800 hover:bg-slate-50'
                      }`}
                    >
                      {isRunning ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                      {isRunning ? 'Pause' : 'Run'}
                    </button>
                  </div>
                </div>

                {/* Validation Fault Injection */}
                <div className="pt-3 border-t border-slate-100 space-y-2">
                  <span className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-600">
                    <AlertTriangle className="w-3 h-3 text-amber-600" />
                    Test Invalid Clamping
                  </span>
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleInjectInvalid('zero_period')}
                      className="py-1.5 px-2 text-[11px] font-mono border border-slate-200 rounded hover:bg-amber-50 hover:border-amber-300 text-slate-700 cursor-pointer whitespace-nowrap"
                    >
                      P = 0
                    </button>
                    <button
                      type="button"
                      onClick={() => handleInjectInvalid('duty_overflow')}
                      className="py-1.5 px-2 text-[11px] font-mono border border-slate-200 rounded hover:bg-amber-50 hover:border-amber-300 text-slate-700 cursor-pointer whitespace-nowrap"
                    >
                      D &gt; P
                    </button>
                  </div>
                </div>
              </aside>

              {/* Main Waveform Stage + Readout Strip */}
              <div className="xl:col-span-9 space-y-4 min-w-0">
                <WaveformViewer
                  trace={trace}
                  counterWidth={params.counterWidth}
                  title={waveTitle}
                  subtitle={waveSubtitle}
                />

                {/* Full-Width 4-Column Quantitative Readout Strip */}
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                  <div className="bg-white border border-slate-200 rounded-lg p-4">
                    <p className="text-xs text-slate-500">Active Frequency</p>
                    <p className="text-xl font-mono font-semibold tabular-nums text-slate-900 mt-1">
                      {formatFrequency(actualFreqHz)}
                    </p>
                    <p className="text-[11px] font-mono text-slate-500 mt-1">
                      T = {((latest.active_period / params.clkFreqHz) * 1e6).toFixed(3)} µs
                    </p>
                  </div>
                  <div className="bg-white border border-slate-200 rounded-lg p-4">
                    <p className="text-xs text-slate-500">Active Duty Cycle</p>
                    <p className="text-xl font-mono font-semibold tabular-nums text-blue-700 mt-1">
                      {actualDutyPct.toFixed(2)}%
                    </p>
                    <p className="text-[11px] font-mono text-slate-500 mt-1">
                      shadow = {latest.shadow_duty} / {latest.shadow_period}
                    </p>
                  </div>
                  <div className="bg-white border border-slate-200 rounded-lg p-4">
                    <p className="text-xs text-slate-500">Counter &amp; Frame</p>
                    <p className="text-xl font-mono font-semibold tabular-nums text-slate-900 mt-1">
                      {latest.count_out} / {latest.active_period}
                    </p>
                    <p className="text-[11px] font-mono text-slate-500 mt-1">
                      {latest.cfg_pending
                        ? 'Update pending boundary'
                        : latest.cfg_error
                        ? 'Last write clamped'
                        : 'Active frame steady'}
                    </p>
                  </div>
                  <div className="bg-white border border-slate-200 rounded-lg p-4">
                    <p className="text-xs text-slate-500">Duty Resolution</p>
                    <p className="text-xl font-mono font-semibold tabular-nums text-slate-900 mt-1">
                      {resolutionPct.toFixed(2)}%
                    </p>
                    <p className="text-[11px] font-mono text-slate-500 mt-1">
                      pwm_out = {latest.pwm_out} · enable = {latest.enable}
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {activeTab === 'verification' && (
          <VerificationView
            results={tbResults}
            onRerun={() => setTbResults(runVerificationSuite())}
            onInspectWaveform={handleInspectTestWaveform}
          />
        )}

        {activeTab === 'architecture' && <BlockDiagram />}

        {activeTab === 'equations' && <EquationsView />}

        {activeTab === 'repository' && <RepositoryView />}
      </main>

      {/* Quiet Footer */}
      <footer className="border-t border-slate-200 bg-white px-4 sm:px-6 lg:px-8 py-4 mt-8">
        <div className="max-w-[1440px] mx-auto flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
          <span>PWM-CONTROLLER · IEEE 1364-2001 Verilog RTL &amp; Interactive Verification Workbench</span>
          <span>Browser mirror verified · Local Icarus Verilog, GTKWave, and Yosys scripts included</span>
        </div>
      </footer>
    </div>
  );
}
