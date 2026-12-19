<h1 align="center">Advanced Parameterized PWM Controller</h1>

<p align="center">
  <strong>A synthesizable, shadow-buffered PWM generator in Verilog-2001 with glitch-free runtime reconfiguration</strong>
</p>

<p align="center">
  <img src="https://img.shields.io/badge/HDL-Verilog--2001-0077B6?style=for-the-badge" alt="Verilog-2001" />
  <img src="https://img.shields.io/badge/Simulation-Icarus%20Verilog-00B4D8?style=for-the-badge" alt="Icarus Verilog" />
  <img src="https://img.shields.io/badge/Waveforms-GTKWave-FF9E00?style=for-the-badge" alt="GTKWave" />
  <img src="https://img.shields.io/badge/Synthesis-Yosys-7209B7?style=for-the-badge" alt="Yosys" />
  <img src="https://img.shields.io/badge/License-MIT-green?style=for-the-badge" alt="MIT License" />
</p>

<p align="center">
  <a href="#-quick-start">Quick Start</a> •
  <a href="#-architecture">Architecture</a> •
  <a href="#-verification">Verification</a> •
  <a href="#-web-studio">Web Studio</a> •
  <a href="#-roadmap">Roadmap</a>
</p>

---

## 📌 Table of Contents

- [Overview](#-overview)
- [Features](#-features)
- [Specifications](#-specifications)
- [Architecture](#-architecture)
- [Module Descriptions](#-module-descriptions)
- [Interface](#-interface)
- [Operating Principle](#-operating-principle)
- [Math & Timing](#-math--timing)
- [Repository Structure](#-repository-structure)
- [Quick Start](#-quick-start)
- [Verification](#-verification)
- [Waveform Analysis](#-waveform-analysis)
- [Synthesis](#-synthesis)
- [Web Studio](#-web-studio)
- [Limitations](#-limitations)
- [Roadmap](#-roadmap)
- [Tools & Technologies](#-tools--technologies)
- [License](#-license)

---

## 🔍 Overview

This project implements a single-channel, edge-aligned PWM controller designed for clean RTL practice: modular blocks, a single clock domain, no latches, and a registered output stage. Period and duty-cycle values can be changed at runtime, and the new values take effect only at a period boundary, so the output never produces a runt pulse mid-frame.

The design is paired with a self-checking 16-case testbench and an interactive web studio that mirrors the RTL cycle by cycle.

---

## ✨ Features

- **Parameterized counter width**: `COUNTER_WIDTH` from 2 to 32 bits (default 16)
- **Parameterized clock metadata**: `CLK_FREQ_HZ` (default 50 MHz) for frequency calculations
- **Runtime reconfiguration**: `period_in`, `duty_in`, and `cfg_we` update the PWM on the fly
- **Glitch-free commit**: shadow registers transfer to active registers only at `period_end`
- **Exact-edge write handling**: a write coinciding with `period_tick` commits immediately
- **Write coalescing**: back-to-back writes before rollover use the last value (last write wins)
- **Input validation**: out-of-range values are clamped safely and flagged through `cfg_error`
- **Synchronous enable**: disabling the output clears the counter and forces the output low
- **Asynchronous active-low reset**: `rst_n` drives a safe LOW output even without a clock
- **Registered output flip-flop**: `pwm_out` is driven from a flip-flop, which removes comparator-carry glitches
- **Latch-free RTL**: all combinational blocks assign defaults before use
- **Verilog-2001 compliant**: portable across Icarus Verilog, Yosys, and common FPGA toolchains

---

## 📋 Specifications

| Parameter | Default | Description |
|---|:---:|---|
| `COUNTER_WIDTH` | `16` | Counter and configuration register width (bits) |
| `CLK_FREQ_HZ` | `50_000_000` | Input clock frequency (Hz) |
| `MIN_PERIOD` | `2` | Minimum allowed period (clock cycles) |
| `DEFAULT_PERIOD` | `100` | Reset period (500 kHz at 50 MHz) |
| `DEFAULT_DUTY` | `50` | Reset duty count (50% at default period) |
| Reset strategy | Async, active-low | `rst_n` forces a safe LOW output |
| HDL standard | Verilog-2001 | IEEE 1364-2001 synthesizable RTL |

---

## 🧱 Architecture

```text
                    period_in[W-1:0]   duty_in[W-1:0]   cfg_we
                           │                 │             │
                           ▼                 ▼             ▼
                 ┌──────────────────────────────────────────────┐
                 │                 pwm_config                   │
   rst_n ───────►│  Validate / Clamp ──► Shadow Registers       │──► cfg_error
   enable ──────►│  Boundary Commit  ──► Active Registers       │──► cfg_pending
                 │                                              │──► cfg_applied
                 └──────────────────────────────────────────────┘
                        │                          │
               active_period[W-1:0]       active_duty[W-1:0]
                        │                          │
                        ▼                          │
                 ┌──────────────┐                  │
   clk, rst_n ──►│ pwm_counter  │                  │
   enable ──────►│  0 … P-1     │                  │
                 └──────────────┘                  │
                   │         │                     │
             count_q[W-1:0] period_end ────────────┤
                   │         │                     │
                   │         └──► period_tick      │
                   ▼                               ▼
                 ┌──────────────────────────────────────────────┐
   clk, rst_n ──►│              pwm_comparator                  │
   enable ──────►│  pwm_next = enable & (count_q < active_duty) │──► pwm_out
                 │  Registered output flip-flop                 │
                 └──────────────────────────────────────────────┘
```

The `period_end` strobe feeds back from the counter to the configuration block, which uses it as the commit point for shadow-to-active transfers.

Full port tables and design rationale: [`PWM-CONTROLLER/docs/architecture.md`](PWM-CONTROLLER/docs/architecture.md)

---

## 🧩 Module Descriptions

| Module | File | Role |
|---|---|---|
| `pwm_controller` | `PWM-CONTROLLER/rtl/pwm_controller.v` | Top-level wrapper with simulation-time parameter checks |
| `pwm_config` | `PWM-CONTROLLER/rtl/pwm_config.v` | Range validation and clamping, shadow/active buffers, commit logic |
| `pwm_counter` | `PWM-CONTROLLER/rtl/pwm_counter.v` | Modulo-`active_period` up-counter that emits `period_end` |
| `pwm_comparator` | `PWM-CONTROLLER/rtl/pwm_comparator.v` | Unsigned comparator and registered output flip-flop |

---

## 🔌 Interface

| Signal | Direction | Width | Description |
|---|---|:---:|---|
| `clk` | Input | 1 | System clock. All state updates on the rising edge. |
| `rst_n` | Input | 1 | Asynchronous active-low reset. Forces `pwm_out` low. |
| `enable` | Input | 1 | Enables PWM generation. While low, the counter resets and the output is low. |
| `period_in` | Input | `W` | Requested period in clock cycles. |
| `duty_in` | Input | `W` | Requested high-time in clock cycles. |
| `cfg_we` | Input | 1 | Write strobe for `period_in` and `duty_in`. |
| `pwm_out` | Output | 1 | Registered PWM output. |
| `period_tick` | Output | 1 | Pulses at each period rollover. |
| `count_out` | Output | `W` | Current counter value. |
| `cfg_error` | Output | 1 | High when an input was clamped. |
| `cfg_pending` | Output | 1 | High while a shadow value is waiting for a boundary commit. |
| `cfg_applied` | Output | 1 | Indicates a shadow value has been committed to the active registers. |

---

## ⚙️ Operating Principle

1. **Configuration write (`cfg_we = 1`)**: `period_in` and `duty_in` are validated combinationally, with defaults assigned first to prevent latches. A period below `MIN_PERIOD` clamps to `MIN_PERIOD`. A duty above the validated period clamps to that period. Either case raises `cfg_error`. The validated values load into `shadow_period` and `shadow_duty`.
2. **Boundary commit**: while `enable = 1`, the active registers update only when `period_end` (`count_q == active_period - 1`) asserts. This prevents mid-frame glitches. If `enable = 0`, or if `cfg_we` coincides exactly with `period_end`, the update commits immediately.
3. **Modulo-P counting**: the counter runs from `0` to `active_period - 1` and rolls over to `0`.
4. **Registered comparison**: on each rising edge of `clk`, `pwm_out` loads `enable && (count_q < active_duty)`.

---

## 📐 Math & Timing

$$f_{\text{PWM}} = \frac{f_{\text{CLK}}}{P}, \qquad T_{\text{PWM}} = \frac{P}{f_{\text{CLK}}}, \qquad \text{Duty (\%)} = \frac{D}{P} \times 100\%$$

| Quantity | Expression | Note |
|---|---|---|
| Duty resolution | $\Delta D = \dfrac{100\%}{P}$ | Worst-case rounding error is $\pm\dfrac{50}{P}\%$ |
| 0% duty | $D = 0$ | `count_q < 0` is never true, so 0 high cycles |
| 100% duty | $D = P$ | `count_q < P` is always true, so $P$ high cycles |
| Frequency range | $f_{\min} = \dfrac{f_{\text{CLK}}}{2^W - 1}$ to $f_{\max} = \dfrac{f_{\text{CLK}}}{\text{MIN\_PERIOD}}$ | Limited by counter width and minimum period |

**Example:** at `f_CLK = 50 MHz` with `P = 100`, the PWM frequency is `500 kHz`. A duty of `D = 25` gives `25%`.

Rollover proofs and rounding tables: [`PWM-CONTROLLER/docs/timing_analysis.md`](PWM-CONTROLLER/docs/timing_analysis.md)

---

## 📁 Repository Structure

```text
.
├── README.md
├── PWM-CONTROLLER/
│   ├── rtl/
│   │   ├── pwm_controller.v
│   │   ├── pwm_config.v
│   │   ├── pwm_counter.v
│   │   └── pwm_comparator.v
│   ├── testbench/
│   │   └── pwm_controller_tb.v          # 16-case self-checking TB + VCD dump
│   ├── simulation/
│   │   ├── run_simulation.sh            # Linux/macOS (Icarus Verilog)
│   │   ├── run_simulation.bat           # Windows (Icarus Verilog)
│   │   ├── synth_check.ys               # Yosys synthesis check
│   │   └── README.md
│   ├── waveforms/
│   │   └── README.md                    # GTKWave signal guide
│   ├── docs/
│   │   ├── architecture.md
│   │   ├── timing_analysis.md
│   │   └── verification_report.md
│   ├── .gitignore
│   ├── LICENSE
│   └── README.md
└── src/                                 # Interactive web studio (React + TypeScript)
```

---

## 🚀 Quick Start

### Prerequisites

| Tool | Purpose | Link |
|---|---|---|
| Icarus Verilog | Compile and simulate | [iverilog](https://steveicarus.github.io/iverilog/) |
| GTKWave | View waveforms | [gtkwave](https://gtkwave.sourceforge.net/) |
| Yosys | Synthesis check (optional) | [yosyshq](https://yosyshq.net/yosys/) |
| Node.js 18+ | Run the web studio (optional) | [nodejs.org](https://nodejs.org/) |

### Linux / macOS

```bash
cd PWM-CONTROLLER
chmod +x simulation/run_simulation.sh
./simulation/run_simulation.sh
gtkwave waveforms/pwm_controller.vcd
```

### Windows

```bat
cd PWM-CONTROLLER
simulation\run_simulation.bat
gtkwave waveforms\pwm_controller.vcd
```

### Synthesis check

```bash
cd PWM-CONTROLLER
yosys -s simulation/synth_check.ys
```

---

## ✅ Verification

The testbench (`pwm_controller_tb.v`) contains 16 self-checking cases and dumps a VCD trace on every run.

| ID | Test case | Expected | Mirror result | Native `iverilog` |
|---|---|---|:---:|:---:|
| T01 | Reset behavior | `pwm_out=0`, `count=0`, defaults loaded | ✅ `0/1` | ⏳ Pending |
| T02 | Disabled output low | `0/8` HIGH, `count=0` | ✅ `0/8` | ⏳ Pending |
| T03 | Duty 0% | `0/20` HIGH, 0 transitions | ✅ `0/20` | ⏳ Pending |
| T04 | Duty 25% | `5/20` HIGH, 1 transition | ✅ `5/20` | ⏳ Pending |
| T05 | Duty 50% | `10/20` HIGH, 1 transition | ✅ `10/20` | ⏳ Pending |
| T06 | Duty 75% | `15/20` HIGH, 1 transition | ✅ `15/20` | ⏳ Pending |
| T07 | Duty 100% | `20/20` HIGH, 0 transitions | ✅ `20/20` | ⏳ Pending |
| T08 | Minimum period (`P=2, D=1`) | `1/2` HIGH | ✅ `1/2` | ⏳ Pending |
| T09 | Max period and rollover (`P=255`) | `128/255` HIGH, rolls `254 → 0` | ✅ `128/255` | ⏳ Pending |
| T10 | Mid-period duty shadow | Frame 1: `4/16`, Frame 2: `12/16` | ✅ `12/16` | ⏳ Pending |
| T11 | Mid-period period change | Frame 1: `8/16`, Frame 2: `2/8` | ✅ `2/8` | ⏳ Pending |
| T12 | Exact rollover-edge write | Immediate commit, next frame `7/10` | ✅ `7/10` | ⏳ Pending |
| T13 | Back-to-back updates | Last write (`9/12`) wins | ✅ `9/12` | ⏳ Pending |
| T14 | Reset during operation | Immediate async clear to `0` | ✅ `0/1` | ⏳ Pending |
| T15 | Invalid period clamped | `P=0 → 2`, `cfg_error=1` | ✅ `1/2` | ⏳ Pending |
| T16 | Invalid duty clamped | `D=25 → 10`, `cfg_error=1`, `10/10` | ✅ `10/10` | ⏳ Pending |

> **Status note:** the "Mirror result" column comes from the cycle-accurate TypeScript model in the web studio. The "Native `iverilog`" column will be filled in after running the testbench locally. Full report: [`PWM-CONTROLLER/docs/verification_report.md`](PWM-CONTROLLER/docs/verification_report.md)

---

## 📈 Waveform Analysis

Open `waveforms/pwm_controller.vcd` in GTKWave and add these signals:

| Signal | What to check |
|---|---|
| `clk`, `rst_n` | Reset clears `pwm_out` even between clock edges |
| `enable`, `cfg_we` | Writes take effect only at the boundary (unless they coincide with `period_end`) |
| `shadow_duty`, `active_duty` | `active_duty` changes only at `period_end` |
| `active_period` | Changes only at a commit point |
| `count_out` | Counts `0 → P-1`, then rolls to `0` |
| `period_tick` | One pulse per period |
| `cfg_pending`, `cfg_applied`, `cfg_error` | Config handshake and clamp flags |
| `pwm_out` | High for exactly `active_duty` cycles per frame |

Full GTKWave setup: [`PWM-CONTROLLER/waveforms/README.md`](PWM-CONTROLLER/waveforms/README.md)

---

## 🧪 Synthesis

Synthesis has **not yet been run** in this repository, because Yosys and FPGA vendor tools were not available in the build environment. No LUT count, flip-flop count, Fmax, or timing slack is claimed here.

To generate real utilization numbers:

```bash
yosys -s PWM-CONTROLLER/simulation/synth_check.ys
```

Results will be added to this section once the run completes.

---

## 🌐 Web Studio

The interactive studio is a React and TypeScript app built with Vite and Tailwind CSS. It includes:

- A cycle-accurate TypeScript mirror of the RTL
- A multi-channel waveform viewer for all key signals
- Mid-period write and invalid-config injection
- A 16-case mirror testbench runner
- An equations calculator for frequency, period, and duty
- A file browser for repository contents
- `.vcd` export that opens directly in GTKWave

```bash
npm install
npm run dev
```

Then open the local URL printed in the terminal.

---

## ⚠️ Limitations

- Single-channel, edge-aligned PWM only. No center-aligned mode.
- No complementary outputs or dead-time insertion yet.
- No bus interface (AXI4-Lite, APB, or Wishbone).
- Native Icarus Verilog simulation, Yosys synthesis, and FPGA board testing have not yet been run locally.

---

## 🗺️ Roadmap

- [ ] Run and record native `iverilog` results for all 16 test cases
- [ ] Run Yosys synthesis and publish utilization and timing numbers
- [ ] Center-aligned (up/down) counting mode
- [ ] Complementary output pair with programmable dead-time for H-bridge and motor drivers
- [ ] AXI4-Lite or APB slave register interface
- [ ] Multi-channel shared-timebase parameterization
- [ ] FPGA board bring-up with a demo on board LEDs or a motor driver

---

## 🛠️ Tools & Technologies

- **HDL**: Verilog-2001 (IEEE 1364-2001)
- **Simulation and waveforms**: Icarus Verilog, GTKWave
- **Synthesis**: Yosys
- **Web studio**: React 19, TypeScript, Vite, Tailwind CSS

---

## 📜 License

This project is licensed under the MIT License. See [`PWM-CONTROLLER/LICENSE`](PWM-CONTROLLER/LICENSE) for details.
