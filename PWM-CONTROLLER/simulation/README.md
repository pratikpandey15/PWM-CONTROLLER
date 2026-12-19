# Simulation and Synthesis Guide

Run all commands from the `PWM-CONTROLLER/` directory.

## Environment Note

Icarus Verilog (`iverilog`), `vvp`, GTKWave (`gtkwave`), and Yosys (`yosys`) were **not installed** in the cloud workspace used to generate this repository. All scripts below are provided ready to run locally.

## Icarus Verilog + GTKWave

### Linux / macOS
```bash
chmod +x simulation/run_simulation.sh
./simulation/run_simulation.sh
gtkwave waveforms/pwm_controller.vcd
```

### Windows
```bat
simulation\run_simulation.bat
gtkwave waveforms\pwm_controller.vcd
```

### Manual Commands
```bash
iverilog -Wall -g2001 -o simulation/build/pwm_controller_tb.vvp \
  rtl/pwm_counter.v rtl/pwm_config.v rtl/pwm_comparator.v \
  rtl/pwm_controller.v testbench/pwm_controller_tb.v

vvp simulation/build/pwm_controller_tb.vvp
```

## Yosys Synthesis Check
```bash
yosys -s simulation/synth_check.ys
```

Inspect output for:
- Zero latch warnings (`$_DLATCH_` should not appear).
- Flip-flop count (`$_DFF_` cells scaling with `COUNTER_WIDTH`).
- Clean `check -assert` completion with 0 problems.
