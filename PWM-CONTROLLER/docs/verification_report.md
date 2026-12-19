# Verification Report

## Execution Transparency

- **Interactive Browser Verification**: All 16 testbench scenarios are executed live inside the companion web workbench using a cycle-accurate TypeScript mirror of `rtl/pwm_controller.v`, `rtl/pwm_counter.v`, `rtl/pwm_config.v`, and `rtl/pwm_comparator.v`.
- **Icarus Verilog / GTKWave / Yosys**: Not installed in the sandbox environment used to generate this repository. Native Verilog simulation and synthesis commands are provided in `simulation/`. No native Icarus Verilog, Yosys LUT/FF, timing slack, or FPGA hardware measurements are claimed here.

## Testbench Matrix (`testbench/pwm_controller_tb.v`)

Configuration: `COUNTER_WIDTH = 8`, `CLK_FREQ_HZ = 50_000_000`, `MIN_PERIOD = 2`, `DEFAULT_PERIOD = 20`, `DEFAULT_DUTY = 10`.

| ID | Scenario | Stimulus | Expected Outcome | Native `iverilog` Status |
| --- | --- | --- | --- | --- |
| T01 | Reset Behavior | Assert `rst_n = 0` for 2 cycles | `pwm_out=0`, `count_out=0`, defaults loaded, flags cleared | Pending local run |
| T02 | Disabled Output | Hold `enable = 0` for 8 cycles | `pwm_out=0`, `count_out=0` throughout | Pending local run |
| T03 | 0% Duty Cycle | `P=20, D=0` | `0/20` HIGH cycles, 0 transitions | Pending local run |
| T04 | 25% Duty Cycle | `P=20, D=5` | `5/20` HIGH cycles, 1 falling edge | Pending local run |
| T05 | 50% Duty Cycle | `P=20, D=10` | `10/20` HIGH cycles, 1 falling edge | Pending local run |
| T06 | 75% Duty Cycle | `P=20, D=15` | `15/20` HIGH cycles, 1 falling edge | Pending local run |
| T07 | 100% Duty Cycle | `P=20, D=20` | `20/20` HIGH cycles, 0 transitions | Pending local run |
| T08 | Minimum Period | `P=2, D=1` | `1/2` HIGH cycles (50.00%) | Pending local run |
| T09 | Maximum Period & Rollover | `P=255, D=128` | `128/255` HIGH cycles, counter rolls `254 -> 0` | Pending local run |
| T10 | Mid-Period Duty Shadow | `P=16, D=4 -> D=12` at cycle 6 | Frame 1 keeps `4/16`, frame 2 outputs `12/16` | Pending local run |
| T11 | Mid-Period Period Change | `P=16,D=8 -> P=8,D=2` at cycle 5 | Frame 1 keeps `8/16`, frame 2 outputs `2/8` | Pending local run |
| T12 | Exact Rollover-Edge Write | Assert `cfg_we` when `period_tick=1` | Commits immediately without dropping a cycle | Pending local run |
| T13 | Back-to-Back Updates | Write `D=4` then `D=9` in same frame | Last write (`9/12`) wins cleanly at boundary | Pending local run |
| T14 | Reset During Operation | Assert `rst_n = 0` mid-pulse | Immediate async clear to `pwm_out=0`, `count_out=0` | Pending local run |
| T15 | Invalid Period Clamping | `P=0, D=1` | Clamped to `P=2, D=1`, `cfg_error=1` | Pending local run |
| T16 | Invalid Duty Clamping | `P=10, D=25` | Clamped to `P=10, D=10`, `cfg_error=1`, `10/10` HIGH | Pending local run |
