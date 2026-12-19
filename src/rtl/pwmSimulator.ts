// Cycle-accurate TypeScript mirror of PWM-CONTROLLER/rtl/pwm_controller.v
// Mirrors pwm_config.v, pwm_counter.v, and pwm_comparator.v edge-for-edge.

export interface PwmParams {
  counterWidth: number;
  clkFreqHz: number;
  minPeriod: number;
  defaultPeriod: number;
  defaultDuty: number;
}

export interface PwmInputs {
  rst_n: number;     // 0 or 1
  enable: number;    // 0 or 1
  cfg_we: number;    // 0 or 1
  period_in: number; // unsigned [counterWidth-1:0]
  duty_in: number;   // unsigned [counterWidth-1:0]
}

export interface PwmState {
  cycle: number;
  rst_n: number;
  enable: number;
  cfg_we: number;
  period_in: number;
  duty_in: number;
  shadow_period: number;
  shadow_duty: number;
  active_period: number;
  active_duty: number;
  count_out: number;
  period_tick: number;
  cfg_pending: number;
  cfg_error: number;
  cfg_applied: number;
  pwm_out: number;
}

export interface TestCaseResult {
  id: string;
  name: string;
  category: string;
  stimulus: string;
  expectedSummary: string;
  expectedHigh: number;
  measuredHigh: number;
  periodLen: number;
  measuredDutyPct: number;
  transitions: number;
  passed: boolean;
  notes: string;
  trace: PwmState[];
  params: PwmParams;
}

export type ScenarioId =
  | 'duty_sweep'
  | 'mid_period_duty'
  | 'mid_period_period'
  | 'back_to_back'
  | 'invalid_clamp';

export function getMaxPeriod(counterWidth: number): number {
  return counterWidth >= 31 ? 0x7fffffff : (1 << counterWidth) - 1;
}

export function clampParamDefaults(params: PwmParams): {
  safeMinPeriod: number;
  initPeriod: number;
  initDuty: number;
} {
  const maxVal = getMaxPeriod(params.counterWidth);
  const safeMinPeriod = Math.max(2, Math.min(params.minPeriod, maxVal));
  const initPeriod = Math.max(safeMinPeriod, Math.min(params.defaultPeriod, maxVal));
  const initDuty = Math.max(0, Math.min(params.defaultDuty, initPeriod));
  return { safeMinPeriod, initPeriod, initDuty };
}

export class PwmRtlModel {
  public params: PwmParams;
  public state: PwmState;

  constructor(params: PwmParams) {
    this.params = { ...params };
    const { initPeriod, initDuty } = clampParamDefaults(params);
    this.state = {
      cycle: 0,
      rst_n: 0,
      enable: 0,
      cfg_we: 0,
      period_in: initPeriod,
      duty_in: initDuty,
      shadow_period: initPeriod,
      shadow_duty: initDuty,
      active_period: initPeriod,
      active_duty: initDuty,
      count_out: 0,
      period_tick: 0,
      cfg_pending: 0,
      cfg_error: 0,
      cfg_applied: 0,
      pwm_out: 0,
    };
  }

  private getMask(): number {
    return getMaxPeriod(this.params.counterWidth);
  }

  private computePeriodEnd(enable: number, countQ: number, activePeriod: number): number {
    const lastCount = activePeriod > 1 ? activePeriod - 1 : 0;
    return enable && countQ === lastCount ? 1 : 0;
  }

  // Asynchronous active-low reset assert (mirrors negedge rst_n sensitivity list).
  public applyAsyncReset(inputs?: Partial<PwmInputs>): PwmState {
    const { initPeriod, initDuty } = clampParamDefaults(this.params);
    const mask = this.getMask();
    this.state = {
      cycle: this.state.cycle + 1,
      rst_n: 0,
      enable: inputs?.enable ?? 0,
      cfg_we: inputs?.cfg_we ?? 0,
      period_in: (inputs?.period_in ?? initPeriod) & mask,
      duty_in: (inputs?.duty_in ?? initDuty) & mask,
      shadow_period: initPeriod,
      shadow_duty: initDuty,
      active_period: initPeriod,
      active_duty: initDuty,
      count_out: 0,
      period_tick: 0,
      cfg_pending: 0,
      cfg_error: 0,
      cfg_applied: 0,
      pwm_out: 0,
    };
    return { ...this.state };
  }

  // Advance exactly one posedge clk cycle using non-blocking semantics
  // (all next-state expressions read pre-edge state s).
  public stepClock(rawInputs: PwmInputs): PwmState {
    const mask = this.getMask();
    const periodIn = Math.max(0, Math.floor(rawInputs.period_in)) & mask;
    const dutyIn = Math.max(0, Math.floor(rawInputs.duty_in)) & mask;
    const rstN = rawInputs.rst_n ? 1 : 0;
    const enable = rawInputs.enable ? 1 : 0;
    const cfgWe = rawInputs.cfg_we ? 1 : 0;

    if (!rstN) {
      return this.applyAsyncReset({ enable, cfg_we: cfgWe, period_in: periodIn, duty_in: dutyIn });
    }

    const s = this.state;
    const { safeMinPeriod } = clampParamDefaults(this.params);

    // Combinational period_end evaluated BEFORE clock edge using current regs
    const prePeriodEnd = this.computePeriodEnd(enable, s.count_out, s.active_period);

    // Combinational validation block (mirrors pwm_config.v)
    let validatedPeriod = periodIn;
    let validatedDuty = dutyIn;
    let inputInvalid = 0;

    if (periodIn < safeMinPeriod) {
      validatedPeriod = safeMinPeriod;
      inputInvalid = 1;
    }
    if (dutyIn > validatedPeriod) {
      validatedDuty = validatedPeriod;
      inputInvalid = 1;
    }

    // Sequential update: pwm_config
    let nextShadowPeriod = s.shadow_period;
    let nextShadowDuty = s.shadow_duty;
    let nextActivePeriod = s.active_period;
    let nextActiveDuty = s.active_duty;
    let nextPending = s.cfg_pending;
    let nextError = s.cfg_error;
    let nextApplied = 0;

    if (cfgWe) {
      nextShadowPeriod = validatedPeriod;
      nextShadowDuty = validatedDuty;
      nextError = inputInvalid;
      if (!enable || prePeriodEnd) {
        nextActivePeriod = validatedPeriod;
        nextActiveDuty = validatedDuty;
        nextPending = 0;
        nextApplied = 1;
      } else {
        nextPending = 1;
      }
    } else if (!enable && s.cfg_pending) {
      nextActivePeriod = s.shadow_period;
      nextActiveDuty = s.shadow_duty;
      nextPending = 0;
      nextApplied = 1;
    } else if (prePeriodEnd && s.cfg_pending) {
      nextActivePeriod = s.shadow_period;
      nextActiveDuty = s.shadow_duty;
      nextPending = 0;
      nextApplied = 1;
    }

    // Sequential update: pwm_counter
    const lastCount = s.active_period > 1 ? s.active_period - 1 : 0;
    let nextCount = 0;
    if (!enable) {
      nextCount = 0;
    } else if (s.count_out >= lastCount) {
      nextCount = 0;
    } else {
      nextCount = (s.count_out + 1) & mask;
    }

    // Sequential update: pwm_comparator (registered output stage)
    const nextPwmOut = enable && s.count_out < s.active_duty ? 1 : 0;

    // Post-edge combinational period_tick
    const postPeriodTick = this.computePeriodEnd(enable, nextCount, nextActivePeriod);

    this.state = {
      cycle: s.cycle + 1,
      rst_n: rstN,
      enable,
      cfg_we: cfgWe,
      period_in: periodIn,
      duty_in: dutyIn,
      shadow_period: nextShadowPeriod,
      shadow_duty: nextShadowDuty,
      active_period: nextActivePeriod,
      active_duty: nextActiveDuty,
      count_out: nextCount,
      period_tick: postPeriodTick,
      cfg_pending: nextPending,
      cfg_error: nextError,
      cfg_applied: nextApplied,
      pwm_out: nextPwmOut,
    };

    return { ...this.state };
  }
}

export function runScenarioPreset(scenario: ScenarioId): {
  title: string;
  description: string;
  params: PwmParams;
  trace: PwmState[];
} {
  const params: PwmParams = {
    counterWidth: 8,
    clkFreqHz: 50_000_000,
    minPeriod: 2,
    defaultPeriod: 12,
    defaultDuty: 3,
  };
  const dut = new PwmRtlModel(params);
  const trace: PwmState[] = [];

  const pushReset = (cycles = 2) => {
    for (let i = 0; i < cycles; i++) {
      trace.push(dut.stepClock({ rst_n: 0, enable: 0, cfg_we: 0, period_in: params.defaultPeriod, duty_in: params.defaultDuty }));
    }
  };

  if (scenario === 'duty_sweep') {
    const sweepDuties = [0, 3, 6, 9, 12]; // 0%, 25%, 50%, 75%, 100% for P=12
    pushReset(2);
    // Load initial P=12, D=0 while disabled
    trace.push(dut.stepClock({ rst_n: 1, enable: 0, cfg_we: 1, period_in: 12, duty_in: 0 }));
    for (let sIdx = 0; sIdx < sweepDuties.length; sIdx++) {
      const nextDuty = sIdx + 1 < sweepDuties.length ? sweepDuties[sIdx + 1] : sweepDuties[sIdx];
      for (let c = 0; c < 12; c++) {
        // Queue next duty cycle cleanly mid-frame at cycle 4
        const shouldWrite = sIdx + 1 < sweepDuties.length && c === 4;
        trace.push(dut.stepClock({ rst_n: 1, enable: 1, cfg_we: shouldWrite ? 1 : 0, period_in: 12, duty_in: nextDuty }));
      }
    }
    return {
      title: 'Duty Cycle Sweep (0% → 25% → 50% → 75% → 100%)',
      description: 'Fixed period P = 12 cycles demonstrating exact 0, 3, 6, 9, and 12 HIGH cycles with shadow-buffered transitions.',
      params,
      trace,
    };
  }

  if (scenario === 'mid_period_duty') {
    params.defaultPeriod = 16;
    params.defaultDuty = 4;
    const m = new PwmRtlModel(params);
    for (let i = 0; i < 2; i++) trace.push(m.stepClock({ rst_n: 0, enable: 0, cfg_we: 0, period_in: 16, duty_in: 4 }));
    for (let c = 0; c < 32; c++) {
      const isWrite = c === 6;
      trace.push(m.stepClock({ rst_n: 1, enable: 1, cfg_we: isWrite ? 1 : 0, period_in: 16, duty_in: isWrite ? 12 : 4 }));
    }
    return {
      title: 'Mid-Period Duty Update (Glitch-Free)',
      description: 'Writes D = 12 during cycle 6 of frame 1 (D = 4). Active duty holds steady until period_tick, then switches cleanly to 75%.',
      params,
      trace,
    };
  }

  if (scenario === 'mid_period_period') {
    params.defaultPeriod = 16;
    params.defaultDuty = 8;
    const m = new PwmRtlModel(params);
    for (let i = 0; i < 2; i++) trace.push(m.stepClock({ rst_n: 0, enable: 0, cfg_we: 0, period_in: 16, duty_in: 8 }));
    for (let c = 0; c < 32; c++) {
      const isWrite = c === 5;
      trace.push(m.stepClock({ rst_n: 1, enable: 1, cfg_we: isWrite ? 1 : 0, period_in: isWrite ? 8 : 16, duty_in: isWrite ? 2 : 8 }));
    }
    return {
      title: 'Runtime Period / Frequency Change',
      description: 'Doubles PWM frequency mid-frame (P = 16, D = 8 → P = 8, D = 2). First 16-cycle frame completes undisturbed.',
      params,
      trace,
    };
  }

  if (scenario === 'back_to_back') {
    params.defaultPeriod = 12;
    params.defaultDuty = 2;
    const m = new PwmRtlModel(params);
    for (let i = 0; i < 2; i++) trace.push(m.stepClock({ rst_n: 0, enable: 0, cfg_we: 0, period_in: 12, duty_in: 2 }));
    for (let c = 0; c < 24; c++) {
      let we = 0;
      let d = 2;
      if (c === 2) { we = 1; d = 5; }
      if (c === 3) { we = 1; d = 10; }
      if (c === 4) { we = 1; d = 9; }
      trace.push(m.stepClock({ rst_n: 1, enable: 1, cfg_we: we, period_in: 12, duty_in: d }));
    }
    return {
      title: 'Back-to-Back Updates (Last Write Wins)',
      description: 'Consecutive writes D = 5, D = 10, D = 9 within frame 1 overwrite the shadow register; frame 2 commits D = 9 (75%).',
      params,
      trace,
    };
  }

  // invalid_clamp
  params.defaultPeriod = 10;
  params.defaultDuty = 5;
  const m = new PwmRtlModel(params);
  for (let i = 0; i < 2; i++) trace.push(m.stepClock({ rst_n: 0, enable: 0, cfg_we: 0, period_in: 10, duty_in: 5 }));
  trace.push(m.stepClock({ rst_n: 1, enable: 1, cfg_we: 1, period_in: 0, duty_in: 1 })); // invalid P=0 -> clamp to 2
  for (let c = 0; c < 7; c++) trace.push(m.stepClock({ rst_n: 1, enable: 1, cfg_we: 0, period_in: 10, duty_in: 5 }));
  trace.push(m.stepClock({ rst_n: 1, enable: 1, cfg_we: 1, period_in: 10, duty_in: 25 })); // invalid D>P -> clamp to 10
  for (let c = 0; c < 18; c++) trace.push(m.stepClock({ rst_n: 1, enable: 1, cfg_we: 0, period_in: 10, duty_in: 5 }));
  return {
    title: 'Invalid Configuration Clamping',
    description: 'Requests P = 0 (clamped to MIN_PERIOD = 2) and D = 25 > P = 10 (clamped to 10). cfg_error flags both safely.',
    params,
    trace,
  };
}

// Mirror of testbench/pwm_controller_tb.v (all 16 self-checking tests)
export function runVerificationSuite(): TestCaseResult[] {
  const baseParams: PwmParams = {
    counterWidth: 8,
    clkFreqHz: 50_000_000,
    minPeriod: 2,
    defaultPeriod: 20,
    defaultDuty: 10,
  };
  const results: TestCaseResult[] = [];

  const doReset = (dut: PwmRtlModel, trace: PwmState[]) => {
    for (let i = 0; i < 2; i++) {
      trace.push(dut.stepClock({ rst_n: 0, enable: 0, cfg_we: 0, period_in: baseParams.defaultPeriod, duty_in: baseParams.defaultDuty }));
    }
  };

  const applyCfg = (dut: PwmRtlModel, trace: PwmState[], p: number, d: number, enable = 0) => {
    trace.push(dut.stepClock({ rst_n: 1, enable, cfg_we: 1, period_in: p, duty_in: d }));
  };

  const measureFrame = (dut: PwmRtlModel, trace: PwmState[], len: number, p: number, d: number) => {
    let high = 0;
    let transitions = 0;
    let prev = dut.state.pwm_out;
    for (let k = 0; k < len; k++) {
      const s = dut.stepClock({ rst_n: 1, enable: 1, cfg_we: 0, period_in: p, duty_in: d });
      trace.push(s);
      if (s.pwm_out) high++;
      if (k > 0 && s.pwm_out !== prev) transitions++;
      prev = s.pwm_out;
    }
    return { high, transitions };
  };

  // T01: Reset behavior
  {
    const dut = new PwmRtlModel(baseParams);
    const trace: PwmState[] = [];
    doReset(dut, trace);
    const s = dut.state;
    const passed = s.pwm_out === 0 && s.count_out === 0 && s.active_period === 20 && s.active_duty === 10 && s.cfg_pending === 0 && s.cfg_error === 0;
    results.push({
      id: 'T01', name: 'Reset Behavior', category: 'Control',
      stimulus: 'rst_n = 0 for 2 clock cycles',
      expectedSummary: 'pwm_out=0, count=0, defaults (P=20, D=10)',
      expectedHigh: 0, measuredHigh: s.pwm_out, periodLen: 1,
      measuredDutyPct: 0, transitions: 0, passed,
      notes: 'Asynchronous active-low reset initializes all registers cleanly.',
      trace, params: baseParams,
    });
  }

  // T02: Disabled output stays LOW
  {
    const dut = new PwmRtlModel(baseParams);
    const trace: PwmState[] = [];
    doReset(dut, trace);
    let high = 0;
    for (let i = 0; i < 8; i++) {
      const s = dut.stepClock({ rst_n: 1, enable: 0, cfg_we: 0, period_in: 20, duty_in: 10 });
      trace.push(s);
      if (s.pwm_out) high++;
    }
    results.push({
      id: 'T02', name: 'Disabled Output Low', category: 'Control',
      stimulus: 'enable = 0 for 8 clock cycles',
      expectedSummary: '0/8 HIGH, count_out held at 0',
      expectedHigh: 0, measuredHigh: high, periodLen: 8,
      measuredDutyPct: 0, transitions: 0,
      passed: high === 0 && dut.state.count_out === 0,
      notes: 'Synchronous enable prevents counter advance and holds output low.',
      trace, params: baseParams,
    });
  }

  // T03-T07: Duty cycle sweep (0, 25, 50, 75, 100%)
  const dutyTests = [
    { id: 'T03', name: 'Duty Cycle 0%', duty: 0, expTr: 0 },
    { id: 'T04', name: 'Duty Cycle 25%', duty: 5, expTr: 1 },
    { id: 'T05', name: 'Duty Cycle 50%', duty: 10, expTr: 1 },
    { id: 'T06', name: 'Duty Cycle 75%', duty: 15, expTr: 1 },
    { id: 'T07', name: 'Duty Cycle 100%', duty: 20, expTr: 0 },
  ];
  for (const t of dutyTests) {
    const dut = new PwmRtlModel(baseParams);
    const trace: PwmState[] = [];
    doReset(dut, trace);
    applyCfg(dut, trace, 20, t.duty, 0);
    const { high, transitions } = measureFrame(dut, trace, 20, 20, t.duty);
    results.push({
      id: t.id, name: t.name, category: 'Duty Accuracy',
      stimulus: `P = 20, D = ${t.duty}`,
      expectedSummary: `${t.duty}/20 HIGH (${((t.duty / 20) * 100).toFixed(0)}%)`,
      expectedHigh: t.duty, measuredHigh: high, periodLen: 20,
      measuredDutyPct: (high / 20) * 100, transitions,
      passed: high === t.duty && transitions === t.expTr,
      notes: t.duty === 0 || t.duty === 20 ? 'Static boundary level with zero transitions.' : 'Single clean falling edge inside the frame.',
      trace, params: baseParams,
    });
  }

  // T08: Minimum period (P=2, D=1)
  {
    const dut = new PwmRtlModel(baseParams);
    const trace: PwmState[] = [];
    doReset(dut, trace);
    applyCfg(dut, trace, 2, 1, 0);
    const { high, transitions } = measureFrame(dut, trace, 2, 2, 1);
    measureFrame(dut, trace, 6, 2, 1); // show several cycles in waveform
    results.push({
      id: 'T08', name: 'Minimum Period (P=2, D=1)', category: 'Boundary',
      stimulus: 'P = 2, D = 1 (50%)',
      expectedSummary: '1/2 HIGH per frame (f_CLK / 2)',
      expectedHigh: 1, measuredHigh: high, periodLen: 2,
      measuredDutyPct: (high / 2) * 100, transitions,
      passed: high === 1,
      notes: 'Fastest legal PWM frequency (25 MHz at 50 MHz input clock).',
      trace, params: baseParams,
    });
  }

  // T09: Maximum period & rollover (P=255, D=128)
  {
    const dut = new PwmRtlModel(baseParams);
    const trace: PwmState[] = [];
    doReset(dut, trace);
    applyCfg(dut, trace, 255, 128, 0);
    const { high, transitions } = measureFrame(dut, trace, 255, 255, 128);
    results.push({
      id: 'T09', name: 'Max Period & Rollover (P=255)', category: 'Boundary',
      stimulus: 'P = 255 (2^8 - 1), D = 128',
      expectedSummary: '128/255 HIGH, counter rolls 254 → 0',
      expectedHigh: 128, measuredHigh: high, periodLen: 255,
      measuredDutyPct: (high / 255) * 100, transitions,
      passed: high === 128 && dut.state.count_out === 0,
      notes: 'Confirms zero unsigned overflow at full COUNTER_WIDTH.',
      trace, params: baseParams,
    });
  }

  // T10: Mid-period duty update (P=16: D=4 -> D=12)
  {
    const dut = new PwmRtlModel(baseParams);
    const trace: PwmState[] = [];
    doReset(dut, trace);
    applyCfg(dut, trace, 16, 4, 0);
    let f1High = 0;
    for (let i = 0; i < 16; i++) {
      const s = dut.stepClock({ rst_n: 1, enable: 1, cfg_we: i === 6 ? 1 : 0, period_in: 16, duty_in: i === 6 ? 12 : 4 });
      trace.push(s);
      if (s.pwm_out) f1High++;
    }
    const f2 = measureFrame(dut, trace, 16, 16, 12);
    results.push({
      id: 'T10', name: 'Mid-Period Duty Shadow', category: 'Glitch-Free',
      stimulus: 'P = 16, active D=4; write D=12 at cycle 6',
      expectedSummary: 'Frame 1: 4/16 HIGH, Frame 2: 12/16 HIGH',
      expectedHigh: 12, measuredHigh: f2.high, periodLen: 16,
      measuredDutyPct: (f2.high / 16) * 100, transitions: f2.transitions,
      passed: f1High === 4 && f2.high === 12 && f2.transitions === 1,
      notes: `Frame 1 stayed intact at ${f1High}/16 HIGH; committed cleanly at boundary.`,
      trace, params: baseParams,
    });
  }

  // T11: Mid-period period/frequency change (P=16,D=8 -> P=8,D=2)
  {
    const dut = new PwmRtlModel(baseParams);
    const trace: PwmState[] = [];
    doReset(dut, trace);
    applyCfg(dut, trace, 16, 8, 0);
    let f1High = 0;
    for (let i = 0; i < 16; i++) {
      const s = dut.stepClock({ rst_n: 1, enable: 1, cfg_we: i === 5 ? 1 : 0, period_in: i === 5 ? 8 : 16, duty_in: i === 5 ? 2 : 8 });
      trace.push(s);
      if (s.pwm_out) f1High++;
    }
    const f2 = measureFrame(dut, trace, 8, 8, 2);
    results.push({
      id: 'T11', name: 'Mid-Period Period Change', category: 'Glitch-Free',
      stimulus: 'P=16,D=8; write P=8,D=2 at cycle 5',
      expectedSummary: 'Frame 1: 8/16, Frame 2: 2/8 (active_period=8)',
      expectedHigh: 2, measuredHigh: f2.high, periodLen: 8,
      measuredDutyPct: (f2.high / 8) * 100, transitions: f2.transitions,
      passed: f1High === 8 && f2.high === 2 && dut.state.active_period === 8,
      notes: 'Frequency doubled safely at rollover with no truncated first frame.',
      trace, params: baseParams,
    });
  }

  // T12: Exact rollover-edge write (cfg_we asserted when period_tick == 1)
  {
    const dut = new PwmRtlModel(baseParams);
    const trace: PwmState[] = [];
    doReset(dut, trace);
    applyCfg(dut, trace, 10, 3, 0);
    for (let i = 0; i < 9; i++) {
      trace.push(dut.stepClock({ rst_n: 1, enable: 1, cfg_we: 0, period_in: 10, duty_in: 3 }));
    }
    // Now count_out == 9 and period_tick == 1
    const edgeState = dut.stepClock({ rst_n: 1, enable: 1, cfg_we: 1, period_in: 10, duty_in: 7 });
    trace.push(edgeState);
    const f2 = measureFrame(dut, trace, 10, 10, 7);
    results.push({
      id: 'T12', name: 'Exact Rollover-Edge Write', category: 'Glitch-Free',
      stimulus: 'cfg_we = 1 on exact period_tick cycle (P=10, D=3 → D=7)',
      expectedSummary: 'Commits immediately, next frame 7/10 HIGH',
      expectedHigh: 7, measuredHigh: f2.high, periodLen: 10,
      measuredDutyPct: (f2.high / 10) * 100, transitions: f2.transitions,
      passed: f2.high === 7 && edgeState.cfg_pending === 0,
      notes: 'Avoids 1-frame stall or lost update on boundary write coincidence.',
      trace, params: baseParams,
    });
  }

  // T13: Back-to-back configuration updates
  {
    const dut = new PwmRtlModel(baseParams);
    const trace: PwmState[] = [];
    doReset(dut, trace);
    applyCfg(dut, trace, 12, 2, 0);
    trace.push(dut.stepClock({ rst_n: 1, enable: 1, cfg_we: 0, period_in: 12, duty_in: 2 }));
    trace.push(dut.stepClock({ rst_n: 1, enable: 1, cfg_we: 1, period_in: 12, duty_in: 4 }));
    trace.push(dut.stepClock({ rst_n: 1, enable: 1, cfg_we: 1, period_in: 12, duty_in: 9 }));
    let guard = 0;
    while (dut.state.count_out !== 0 && guard < 30) {
      trace.push(dut.stepClock({ rst_n: 1, enable: 1, cfg_we: 0, period_in: 12, duty_in: 9 }));
      guard++;
    }
    const f2 = measureFrame(dut, trace, 12, 12, 9);
    results.push({
      id: 'T13', name: 'Back-to-Back Updates', category: 'Glitch-Free',
      stimulus: 'Write D=4 then D=9 inside active P=12, D=2 frame',
      expectedSummary: 'Last write (9/12 HIGH) commits at boundary',
      expectedHigh: 9, measuredHigh: f2.high, periodLen: 12,
      measuredDutyPct: (f2.high / 12) * 100, transitions: f2.transitions,
      passed: f2.high === 9,
      notes: 'Shadow register cleanly retains latest write before rollover.',
      trace, params: baseParams,
    });
  }

  // T14: Reset during active operation
  {
    const dut = new PwmRtlModel(baseParams);
    const trace: PwmState[] = [];
    doReset(dut, trace);
    applyCfg(dut, trace, 16, 12, 0);
    for (let i = 0; i < 4; i++) {
      trace.push(dut.stepClock({ rst_n: 1, enable: 1, cfg_we: 0, period_in: 16, duty_in: 12 }));
    }
    const rstState = dut.applyAsyncReset({ enable: 1, cfg_we: 0, period_in: 16, duty_in: 12 });
    trace.push(rstState);
    results.push({
      id: 'T14', name: 'Reset During Operation', category: 'Control',
      stimulus: 'Assert rst_n = 0 mid-HIGH pulse',
      expectedSummary: 'Immediate pwm_out=0, count_out=0',
      expectedHigh: 0, measuredHigh: rstState.pwm_out, periodLen: 1,
      measuredDutyPct: 0, transitions: 1,
      passed: rstState.pwm_out === 0 && rstState.count_out === 0,
      notes: 'Async reset immediately drives safe LOW state.',
      trace, params: baseParams,
    });
  }

  // T15: Invalid period clamping (P=0 -> MIN_PERIOD=2)
  {
    const dut = new PwmRtlModel(baseParams);
    const trace: PwmState[] = [];
    doReset(dut, trace);
    applyCfg(dut, trace, 0, 1, 0);
    const s = dut.state;
    measureFrame(dut, trace, 6, 2, 1);
    results.push({
      id: 'T15', name: 'Invalid Period Clamped', category: 'Validation',
      stimulus: 'Write P = 0, D = 1 (below MIN_PERIOD = 2)',
      expectedSummary: 'Clamped to P=2, D=1, cfg_error=1',
      expectedHigh: 1, measuredHigh: s.active_duty, periodLen: s.active_period,
      measuredDutyPct: (s.active_duty / s.active_period) * 100, transitions: 0,
      passed: s.active_period === 2 && s.active_duty === 1 && s.cfg_error === 1,
      notes: 'Prevents divide-by-zero / degenerate 0-cycle period.',
      trace, params: baseParams,
    });
  }

  // T16: Invalid duty clamping (P=10, D=25 -> D=10)
  {
    const dut = new PwmRtlModel(baseParams);
    const trace: PwmState[] = [];
    doReset(dut, trace);
    applyCfg(dut, trace, 10, 25, 0);
    const errFlag = dut.state.cfg_error;
    const clampedD = dut.state.active_duty;
    const { high, transitions } = measureFrame(dut, trace, 10, 10, 25);
    results.push({
      id: 'T16', name: 'Invalid Duty Clamped', category: 'Validation',
      stimulus: 'Write P = 10, D = 25 (duty > period)',
      expectedSummary: 'Clamped to D=10, cfg_error=1, 10/10 HIGH',
      expectedHigh: 10, measuredHigh: high, periodLen: 10,
      measuredDutyPct: (high / 10) * 100, transitions,
      passed: clampedD === 10 && errFlag === 1 && high === 10,
      notes: 'Saturates cleanly to 100% duty cycle with explicit error flag.',
      trace, params: baseParams,
    });
  }

  return results;
}

// Export genuine IEEE 1364-2001 VCD file for opening directly in GTKWave
export function generateVCD(trace: PwmState[], params: PwmParams): string {
  const halfPeriodNs = Math.max(1, Math.round(1e9 / (2 * params.clkFreqHz)));
  const w = params.counterWidth;
  const toBin = (val: number) => 'b' + (val >>> 0).toString(2).padStart(w, '0');

  const lines: string[] = [
    '$date',
    `  ${new Date().toUTCString()}`,
    '$end',
    '$version',
    '  PWM Controller RTL Studio (Cycle-Accurate Mirror)',
    '$end',
    '$timescale 1ns $end',
    '$scope module pwm_controller_tb $end',
    '$scope module dut $end',
    '$var wire 1 ! clk $end',
    '$var wire 1 " rst_n $end',
    '$var wire 1 # enable $end',
    '$var wire 1 $ cfg_we $end',
    `$var wire ${w} % period_in [${w - 1}:0] $end`,
    `$var wire ${w} & duty_in [${w - 1}:0] $end`,
    `$var wire ${w} ' shadow_duty [${w - 1}:0] $end`,
    `$var wire ${w} ( active_period [${w - 1}:0] $end`,
    `$var wire ${w} ) active_duty [${w - 1}:0] $end`,
    `$var wire ${w} * count_out [${w - 1}:0] $end`,
    '$var wire 1 + period_tick $end',
    '$var wire 1 , cfg_pending $end',
    '$var wire 1 - cfg_applied $end',
    '$var wire 1 . cfg_error $end',
    '$var wire 1 / pwm_out $end',
    '$upscope $end',
    '$upscope $end',
    '$enddefinitions $end',
  ];

  trace.forEach((s, idx) => {
    const tRise = idx * halfPeriodNs * 2;
    const tFall = tRise + halfPeriodNs;
    lines.push(`#${tRise}`);
    lines.push('1!');
    lines.push(`${s.rst_n}"`);
    lines.push(`${s.enable}#`);
    lines.push(`${s.cfg_we}$`);
    lines.push(`${toBin(s.period_in)} %`);
    lines.push(`${toBin(s.duty_in)} &`);
    lines.push(`${toBin(s.shadow_duty)} '`);
    lines.push(`${toBin(s.active_period)} (`);
    lines.push(`${toBin(s.active_duty)} )`);
    lines.push(`${toBin(s.count_out)} *`);
    lines.push(`${s.period_tick}+`);
    lines.push(`${s.cfg_pending},`);
    lines.push(`${s.cfg_applied}-`);
    lines.push(`${s.cfg_error}.`);
    lines.push(`${s.pwm_out}/`);
    lines.push(`#${tFall}`);
    lines.push('0!');
  });

  return lines.join('\n') + '\n';
}

export function formatFrequency(hz: number): string {
  if (!Number.isFinite(hz) || hz <= 0) return '0 Hz';
  if (hz >= 1e6) return `${(hz / 1e6).toFixed(3)} MHz`;
  if (hz >= 1e3) return `${(hz / 1e3).toFixed(3)} kHz`;
  return `${hz.toFixed(2)} Hz`;
}
