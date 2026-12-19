# Architecture Specification

## Overview

The PWM Controller uses a clean, single-clock-domain **Verilog-2001 (IEEE 1364-2001)** hierarchy consisting of three focused submodules instantiated under a parameterized top-level wrapper (`pwm_controller`).

## Block Diagram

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

## Module Hierarchy

| Module | File | Responsibility |
| --- | --- | --- |
| `pwm_controller` | `rtl/pwm_controller.v` | Top-level wrapper, parameter sanity checks (`translate_off`), submodule interconnection |
| `pwm_config` | `rtl/pwm_config.v` | Combinational range clamping, shadow/active registers, boundary commit, status flags |
| `pwm_counter` | `rtl/pwm_counter.v` | Parameterized modulo-`active_period` up-counter and terminal-count `period_end` strobe |
| `pwm_comparator` | `rtl/pwm_comparator.v` | Magnitude compare (`count_q < active_duty`) with registered synchronous output flip-flop |

## Key Engineering Decisions

1. **Asynchronous Active-Low Reset (`rst_n`)**: Guarantees deterministic safe output (`pwm_out = 0`, `count_q = 0`) even if the input clock stalls at startup. All sequential elements share the same reset convention.
2. **No Generated Clocks**: The controller runs in one clock domain (`clk`). `enable` acts as a synchronous control input rather than gating or dividing `clk`, keeping static timing analysis straightforward on FPGAs and ASICs.
3. **Shadow-to-Active Double Buffering**: Mid-period writes update only `shadow_period` and `shadow_duty`. Transfer into `active_*` occurs exclusively on `period_end` (or immediately when disabled), eliminating runt pulses and duty-cycle skew.
4. **Registered Output Stage**: Latching `(enable && count_q < active_duty)` into a flip-flop inside `pwm_comparator` eliminates combinational carry-chain glitches from the output pin.
5. **Exact-Edge Write Handling**: If `cfg_we` is asserted on the exact cycle `period_end == 1`, `pwm_config` updates both shadow and active registers immediately so the next period reflects the new value without waiting an extra full cycle.
6. **Zero-Latch Validation**: Combinational clamping in `pwm_config` assigns explicit defaults to every variable at the top of `always @(*)`.
