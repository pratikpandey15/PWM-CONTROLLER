# Advanced Parameterized PWM Controller

A clean, modular, synthesizable **Verilog-2001 (IEEE 1364-2001)** PWM controller featuring shadow-buffered glitch-free updates, runtime period and duty-cycle reconfiguration, range clamping, a registered output stage, and a 16-case self-checking testbench.

## Project Origin & Honest Tool Status

- This repository was created from scratch in an empty workspace (no pre-existing Verilog files were present to migrate).
- `iverilog`, `vvp`, `gtkwave`, and `yosys` are **not installed** in the cloud build container; ready-to-run scripts are provided in `simulation/` so native simulation and synthesis can be executed locally.
- The companion web studio includes a cycle-accurate TypeScript mirror of the exact Verilog RTL, executes all 16 testbench scenarios interactively, renders GTKWave-style waveforms, and exports genuine IEEE 1364 `.vcd` files.
- No FPGA hardware testing, LUT/FF counts, or Fmax timing numbers are claimed prior to running synthesis and place-and-route tools locally.

## Features

- Parameterized counter width (`COUNTER_WIDTH`, default 16, valid 2–32).
- Parameterized input clock metadata (`CLK_FREQ_HZ`, default 50 MHz).
- Runtime-adjustable period and duty cycle (`period_in`, `duty_in`, `cfg_we`).
- Exact 0%, 25%, 50%, 75%, and 100% duty-cycle support with zero off-by-one errors.
- Glitch-free shadow-register buffering committed at period boundaries (`period_end`).
- Exact-edge write handling when `cfg_we` coincides with `period_tick`.
- Built-in input validation and safe clamping (`cfg_error` flag).
- Synchronous output enable (`enable`) with clean counter reset while disabled.
- Asynchronous active-low reset (`rst_n`).
- Registered output stage (`pwm_out`) eliminating combinational comparator glitches.
- Single clock domain (zero generated clocks) and zero inferred latches.

## Technical Specifications (Default Parameters)

| Parameter | Default | Description |
| --- | --- | --- |
| `COUNTER_WIDTH` | `16` | Counter and config register width (bits) |
| `CLK_FREQ_HZ` | `50_000_000` | Input clock frequency (Hz) |
| `MIN_PERIOD` | `2` | Minimum allowed PWM period (clock cycles) |
| `DEFAULT_PERIOD` | `100` | Reset period (500 kHz at 50 MHz clock) |
| `DEFAULT_DUTY` | `50` | Reset duty count (50.00% at default period) |

## Architecture Overview

See [`docs/architecture.md`](docs/architecture.md) for the full block diagram, signal descriptions, and design rationale.

- `rtl/pwm_controller.v` — Top-level integration and parameter checks.
- `rtl/pwm_config.v` — Shadow/active register bank, clamping, boundary commit logic.
- `rtl/pwm_counter.v` — Modulo-`active_period` up-counter with `period_end` strobe.
- `rtl/pwm_comparator.v` — Unsigned comparator with registered glitch-free output FF.

## Design Equations

$$f_{\text{PWM}} = \frac{f_{\text{CLK}}}{P}, \qquad \text{Duty (\%)} = \frac{D}{P} \times 100\%, \qquad \Delta D = \frac{100\%}{P}$$

See [`docs/timing_analysis.md`](docs/timing_analysis.md) for rollover proof, frequency bounds, quantization error, and latency analysis.

## Repository Structure

```text
PWM-CONTROLLER/
├── rtl/
│   ├── pwm_controller.v
│   ├── pwm_counter.v
│   ├── pwm_config.v
│   └── pwm_comparator.v
├── testbench/
│   └── pwm_controller_tb.v
├── simulation/
│   ├── run_simulation.sh
│   ├── run_simulation.bat
│   ├── synth_check.ys
│   └── README.md
├── waveforms/
│   └── README.md
├── docs/
│   ├── architecture.md
│   ├── timing_analysis.md
│   └── verification_report.md
├── .gitignore
├── LICENSE
└── README.md
```

## Running Simulation Locally

```bash
cd PWM-CONTROLLER
chmod +x simulation/run_simulation.sh
./simulation/run_simulation.sh
gtkwave waveforms/pwm_controller.vcd
```

For synthesis verification with Yosys:

```bash
yosys -s simulation/synth_check.ys
```

## Limitations

- Single-channel output (no complementary dead-time pair or center-aligned mode yet).
- No bus wrapper (AXI4-Lite, APB, or Wishbone) included.
- Native `iverilog`, `yosys`, and FPGA board runs remain pending in a local toolchain environment.

## Future Improvements

- Optional center-aligned (up/down) counter mode.
- Complementary outputs with programmable dead-time insertion for H-bridge/motor control.
- Optional AXI4-Lite or APB slave register interface.
- Multi-channel shared-timebase instantiation.

## License

MIT License — see [`LICENSE`](LICENSE).
