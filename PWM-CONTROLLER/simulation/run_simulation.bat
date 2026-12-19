@echo off
setlocal enabledelayedexpansion

if not exist simulation\build mkdir simulation\build
if not exist waveforms mkdir waveforms

echo [1/3] Compiling Verilog-2001 RTL and testbench with Icarus Verilog...
iverilog -Wall -g2001 -o simulation\build\pwm_controller_tb.vvp ^
  rtl\pwm_counter.v ^
  rtl\pwm_config.v ^
  rtl\pwm_comparator.v ^
  rtl\pwm_controller.v ^
  testbench\pwm_controller_tb.v
if errorlevel 1 exit /b 1

echo [2/3] Running simulation with vvp...
vvp simulation\build\pwm_controller_tb.vvp
if errorlevel 1 exit /b 1

echo [3/3] VCD generated at waveforms\pwm_controller.vcd
echo Open with: gtkwave waveforms\pwm_controller.vcd
