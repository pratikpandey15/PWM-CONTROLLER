# Advanced Parameterized PWM Controller — RTL Design & Verification

A clean, modular, synthesizable **Verilog-2001 (IEEE 1364-2001)** PWM controller with shadow-buffered glitch-free updates, runtime period and duty-cycle reconfiguration, range clamping, a registered output stage, a 16-case self-checking testbench, and an interactive web verification studio.

---

## 1. Project Objectives

- Generate accurate, configurable PWM frequency and duty-cycle waveforms with zero off-by-one errors.
- Support parameterized counter resolution (`COUNTER_WIDTH`) and input clock frequency (`CLK_FREQ_HZ`).
- Guarantee exact `0%`, `25%`, `50%`, `75%`, and `100%` duty-cycle boundary behavior.
- Eliminate mid-period glitches and runt pulses using shadow registers committed cleanly at period boundaries.
- Maintain synthesizable, latch-free, single-clock-domain Verilog-2001 RTL with portable scripts for Icarus Verilog, GTKWave, and Yosys.

## 2. Features

- Parameterized counter width (`2` to `32` bits, default `16`).
- Parameterized input clock metadata (`CLK_FREQ_HZ`, default `50_000_000`).
- Runtime-adjustable period and duty cycle (`period_in`, `duty_in`, `cfg_we`).
- Glitch-free shadow-to-active register commit on `period_end`.
- Exact-edge write handling when `cfg_we` coincides with `period_tick == 1`.
- Back-to-back write coalescing (last write wins before rollover).
- Built-in input validation and safe clamping (`cfg_error` flag).
- Synchronous output enable (`enable`) with clean counter reset while disabled.
- Asynchronous active-low reset (`rst_n`).
- Registered output flip-flop (`pwm_out`) eliminating combinational comparator carry glitches.
- Interactive web studio with a cycle-accurate TypeScript mirror of the RTL, multi-channel waveform viewer, equations calculator, file browser, and `.vcd` export.

## 3. Technical Specifications (Defaults)

| Parameter | Default | Description |
| --- | --- | --- |
| `COUNTER_WIDTH` | `16` | Counter and configuration register width (bits) |
| `CLK_FREQ_HZ` | `50_000_000` | Input clock frequency (Hz) |
| `MIN_PERIOD` | `2` | Minimum allowed PWM period (clock cycles) |
| `DEFAULT_PERIOD` | `100` | Reset period (`500 kHz` at `50 MHz` clock) |
| `DEFAULT_DUTY` | `50` | Reset duty count (`50.00%` at default period) |
| Reset Strategy | Async active-low | `rst_n` drives safe LOW output even without `clk` |
| Standard | Verilog-2001 | IEEE 1364-2001 synthesizable RTL |

## 4. Architecture & Block Diagram

```text
                       period_in[W-1:0]  duty_in[W-1:0]  cfg_we
                                 |             |            |
                                 v             v            v
                      +----------------------------------------+
                      |              pwm_config                |
   rst_n ------------>|  Validate / Clamp -> Shadow Registers  |---> cfg_error
   enable ----------->|  Boundary Commit  -> Active Registers  |---> cfg_pending
   clk -------------->|                                        |---> cfg_applied
                      +----------------------------------------+
                             |                        |
                   active_period[W-1:0]     active_duty[W-1:0]
                             |                        |
                             v                        |
                      +--------------+                |
   clk, rst_n, en --->|  pwm_counter |                |
                      |  0 .. P - 1  |                |
                      +--------------+                |
                        |          |                  |
                  count_q[W-1:0]  period_end ---------+---> (feedback to pwm_config)
                        |                             |---> period_tick (output)
                        v                             v
                      +----------------------------------------+
                      |            pwm_comparator              |
   clk, rst_n, en --->|  pwm_next = en & (count_q < active_duty)
                      |  Registered Output FF  -> pwm_out      |---> pwm_out (glitch-free)
                      +----------------------------------------+
```

Full port tables and design rationale are documented in [`PWM-CONTROLLER/docs/architecture.md`](PWM-CONTROLLER/docs/architecture.md).

## 5. Working Principle

1. **Configuration Write (`cfg_we = 1`)**: Incoming `period_in` and `duty_in` are validated combinationally (with upfront defaults to prevent latches). Values below `MIN_PERIOD` clamp to `MIN_PERIOD`; values with `duty_in > validated_period` clamp to `validated_period`. Both raise `cfg_error`. Validated values write into `shadow_period` / `shadow_duty`.
2. **Period Boundary Commit**: While `enable = 1`, `active_*` updates only when `period_end` (`count_q == active_period - 1`) asserts—eliminating mid-frame glitches. If `enable = 0` or `cfg_we` coincides exactly with `period_end`, the update commits immediately.
3. **Modulo-P Counting**: `pwm_counter` increments from `0` to `active_period - 1` and rolls over cleanly to `0`.
4. **Registered Comparison**: `pwm_comparator` registers `enable && (count_q < active_duty)` into `pwm_out` on each rising edge of `clk`.

## 6. Mathematical Equations

$$f_{\text{PWM}} = \frac{f_{\text{CLK}}}{P}, \qquad T_{\text{PWM}} = \frac{P}{f_{\text{CLK}}}, \qquad \text{Duty (\%)} = \frac{D}{P} \times 100\%$$

- **Duty-cycle resolution**: $\Delta D = \frac{100\%}{P}$ (worst-case rounding error $\pm\frac{50}{P}\%$).
- **0% duty cycle**: $D = 0 \Rightarrow$ `count_q < 0` is always false (`0` HIGH cycles).
- **100% duty cycle**: $D = P \Rightarrow$ `count_q < P` is always true (`P` HIGH cycles).
- **Frequency range**: $f_{\min} = \frac{f_{\text{CLK}}}{2^W - 1}$ to $f_{\max} = \frac{f_{\text{CLK}}}{\text{MIN\_PERIOD}}$.

Detailed rollover proofs and rounding tables are in [`PWM-CONTROLLER/docs/timing_analysis.md`](PWM-CONTROLLER/docs/timing_analysis.md).

## 7. Module Descriptions

| Module | File | Role |
| --- | --- | --- |
| `pwm_controller` | `PWM-CONTROLLER/rtl/pwm_controller.v` | Top-level wrapper with simulation-time parameter checks |
| `pwm_config` | `PWM-CONTROLLER/rtl/pwm_config.v` | Range validation/clamping, shadow/active buffers, commit logic |
| `pwm_counter` | `PWM-CONTROLLER/rtl/pwm_counter.v` | Modulo-`active_period` up-counter with `period_end` strobe |
| `pwm_comparator` | `PWM-CONTROLLER/rtl/pwm_comparator.v` | Unsigned comparator and registered output flip-flop |

## 8. Repository Structure

```text
.
├── README.md                              # Project overview & quickstart
├── PWM-CONTROLLER/
│   ├── rtl/
│   │   ├── pwm_controller.v
│   │   ├── pwm_config.v
│   │   ├── pwm_counter.v
│   │   └── pwm_comparator.v
│   ├── testbench/
│   │   └── pwm_controller_tb.v            # 16-case self-checking TB + VCD dump
│   ├── simulation/
│   │   ├── run_simulation.sh              # Linux/macOS Icarus Verilog script
│   │   ├── run_simulation.bat             # Windows Icarus Verilog script
│   │   ├── synth_check.ys                 # Yosys synthesis check script
│   │   └── README.md
│   ├── waveforms/
│   │   └── README.md                      # GTKWave signal guide
│   ├── docs/
│   │   ├── architecture.md
│   │   ├── timing_analysis.md
│   │   └── verification_report.md
│   ├── .gitignore
│   ├── LICENSE
│   └── README.md
└── src/                                   # Interactive PWM Controller RTL Studio web app
```

## 9. Simulation Setup & Commands

### Native Verilog (Icarus Verilog + GTKWave)

```bash
cd PWM-CONTROLLER
chmod +x simulation/run_simulation.sh
./simulation/run_simulation.sh
gtkwave waveforms/pwm_controller.vcd
```

Windows:
```bat
cd PWM-CONTROLLER
simulation\run_simulation.bat
gtkwave waveforms\pwm_controller.vcd
```

### Yosys Synthesis Check

```bash
cd PWM-CONTROLLER
yosys -s simulation/synth_check.ys
```

### Interactive Web Studio

```bash
npm install
npm run dev
```

Open the app to step clock cycles, inject mid-period writes or invalid configs, inspect waveforms, run the 16-case mirror testbench, browse/download repository files, and export genuine `.vcd` files for GTKWave.

## 10. Verification Test Cases & Actual Results

**Honest Tool Status:**
- **Cycle-Accurate TypeScript RTL Mirror**: Executed — **16/16 PASSED**.
- **Native `iverilog` / `vvp` / `gtkwave` / `yosys`**: Not installed in the cloud build container; scripts are ready to run locally.

| ID | Test Case | Expected | Mirror Result | Native `iverilog` |
| --- | --- | --- | --- | --- |
| T01 | Reset Behavior | `pwm_out=0`, `count=0`, defaults loaded | PASS (`0/1`) | Pending local run |
| T02 | Disabled Output Low | `0/8` HIGH, `count=0` | PASS (`0/8`) | Pending local run |
| T03 | Duty Cycle 0% | `0/20` HIGH, 0 transitions | PASS (`0/20`) | Pending local run |
| T04 | Duty Cycle 25% | `5/20` HIGH, 1 transition | PASS (`5/20`) | Pending local run |
| T05 | Duty Cycle 50% | `10/20` HIGH, 1 transition | PASS (`10/20`) | Pending local run |
| T06 | Duty Cycle 75% | `15/20` HIGH, 1 transition | PASS (`15/20`) | Pending local run |
| T07 | Duty Cycle 100% | `20/20` HIGH, 0 transitions | PASS (`20/20`) | Pending local run |
| T08 | Minimum Period (`P=2, D=1`) | `1/2` HIGH | PASS (`1/2`) | Pending local run |
| T09 | Max Period & Rollover (`P=255`) | `128/255` HIGH, rolls `254 -> 0` | PASS (`128/255`) | Pending local run |
| T10 | Mid-Period Duty Shadow | Frame 1: `4/16`, Frame 2: `12/16` | PASS (`12/16`) | Pending local run |
| T11 | Mid-Period Period Change | Frame 1: `8/16`, Frame 2: `2/8` | PASS (`2/8`) | Pending local run |
| T12 | Exact Rollover-Edge Write | Immediate commit, next frame `7/10` | PASS (`7/10`) | Pending local run |
| T13 | Back-to-Back Updates | Last write (`9/12`) wins | PASS (`9/12`) | Pending local run |
| T14 | Reset During Operation | Immediate async clear to `0` | PASS (`0/1`) | Pending local run |
| T15 | Invalid Period Clamped | `P=0 -> 2`, `cfg_error=1` | PASS (`1/2`) | Pending local run |
| T16 | Invalid Duty Clamped | `D=25 -> 10`, `cfg_error=1`, `10/10` | PASS (`10/10`) | Pending local run |

See [`PWM-CONTROLLER/docs/verification_report.md`](PWM-CONTROLLER/docs/verification_report.md).

## 11. Waveforms

Use the **Workbench** tab to inspect `clk`, `rst_n`, `enable`, `cfg_we`, `shadow_duty`, `active_period`, `active_duty`, `count_out`, `period_tick`, `cfg_pending`, `cfg_applied`, `cfg_error`, and `pwm_out`, or click **Export VCD** to open the trace directly in GTKWave. See [`PWM-CONTROLLER/waveforms/README.md`](PWM-CONTROLLER/waveforms/README.md) for the recommended GTKWave setup.

## 12. Synthesis Results

Not yet executed on this machine because Yosys / FPGA vendor tools are not installed in the container. No LUT, flip-flop, Fmax, or timing slack figures are claimed. Run `yosys -s PWM-CONTROLLER/simulation/synth_check.ys` locally to generate real utilization numbers.

## 13. Limitations

- Single-channel edge-aligned PWM only (no complementary dead-time outputs or center-aligned mode yet).
- No bus peripheral wrapper (AXI4-Lite, APB, or Wishbone).
- Native Icarus Verilog simulation, Yosys synthesis, and FPGA board testing have not yet been executed locally.

## 14. Future Improvements

- Optional center-aligned (up/down) counting mode.
- Complementary output pair with programmable dead-time insertion for motor/H-bridge control.
- Optional AXI4-Lite or APB slave register interface.
- Multi-channel shared-timebase parameterization.

## 15. Tools & Technologies

- **Hardware Description**: Verilog-2001 (IEEE 1364-2001)
- **Simulation & Waveforms (local scripts)**: Icarus Verilog (`iverilog` / `vvp`), GTKWave
- **Synthesis (local script)**: Yosys
- **Interactive Web Studio**: React 19, TypeScript, Vite, Tailwind CSS

## 16. License

MIT License — see [`PWM-CONTROLLER/LICENSE`](PWM-CONTROLLER/LICENSE).
