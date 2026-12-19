import pwmControllerV from '../../PWM-CONTROLLER/rtl/pwm_controller.v?raw';
import pwmCounterV from '../../PWM-CONTROLLER/rtl/pwm_counter.v?raw';
import pwmConfigV from '../../PWM-CONTROLLER/rtl/pwm_config.v?raw';
import pwmComparatorV from '../../PWM-CONTROLLER/rtl/pwm_comparator.v?raw';
import pwmTbV from '../../PWM-CONTROLLER/testbench/pwm_controller_tb.v?raw';
import runSimSh from '../../PWM-CONTROLLER/simulation/run_simulation.sh?raw';
import runSimBat from '../../PWM-CONTROLLER/simulation/run_simulation.bat?raw';
import synthCheckYs from '../../PWM-CONTROLLER/simulation/synth_check.ys?raw';
import simReadme from '../../PWM-CONTROLLER/simulation/README.md?raw';
import waveReadme from '../../PWM-CONTROLLER/waveforms/README.md?raw';
import archDoc from '../../PWM-CONTROLLER/docs/architecture.md?raw';
import timingDoc from '../../PWM-CONTROLLER/docs/timing_analysis.md?raw';
import verifyDoc from '../../PWM-CONTROLLER/docs/verification_report.md?raw';
import rootReadme from '../../PWM-CONTROLLER/README.md?raw';
import licenseTxt from '../../PWM-CONTROLLER/LICENSE?raw';
import gitignoreTxt from '../../PWM-CONTROLLER/.gitignore?raw';

export interface RepoFile {
  path: string;
  folder: string;
  name: string;
  language: 'verilog' | 'markdown' | 'bash' | 'batch' | 'yosys' | 'text';
  summary: string;
  content: string;
}

export const REPO_FILES: RepoFile[] = [
  {
    path: 'rtl/pwm_controller.v',
    folder: 'rtl',
    name: 'pwm_controller.v',
    language: 'verilog',
    summary: 'Top-level wrapper integrating config, counter, and comparator.',
    content: pwmControllerV,
  },
  {
    path: 'rtl/pwm_config.v',
    folder: 'rtl',
    name: 'pwm_config.v',
    language: 'verilog',
    summary: 'Shadow/active register bank, clamping validation, boundary commit.',
    content: pwmConfigV,
  },
  {
    path: 'rtl/pwm_counter.v',
    folder: 'rtl',
    name: 'pwm_counter.v',
    language: 'verilog',
    summary: 'Parameterized modulo-N synchronous up-counter with period_end.',
    content: pwmCounterV,
  },
  {
    path: 'rtl/pwm_comparator.v',
    folder: 'rtl',
    name: 'pwm_comparator.v',
    language: 'verilog',
    summary: 'Unsigned magnitude comparator with registered glitch-free output.',
    content: pwmComparatorV,
  },
  {
    path: 'testbench/pwm_controller_tb.v',
    folder: 'testbench',
    name: 'pwm_controller_tb.v',
    language: 'verilog',
    summary: '16-case self-checking Verilog testbench with VCD waveform dump.',
    content: pwmTbV,
  },
  {
    path: 'simulation/run_simulation.sh',
    folder: 'simulation',
    name: 'run_simulation.sh',
    language: 'bash',
    summary: 'Linux/macOS Icarus Verilog compile and simulation script.',
    content: runSimSh,
  },
  {
    path: 'simulation/run_simulation.bat',
    folder: 'simulation',
    name: 'run_simulation.bat',
    language: 'batch',
    summary: 'Windows batch Icarus Verilog compile and simulation script.',
    content: runSimBat,
  },
  {
    path: 'simulation/synth_check.ys',
    folder: 'simulation',
    name: 'synth_check.ys',
    language: 'yosys',
    summary: 'Yosys generic and optional iCE40 synthesis check script.',
    content: synthCheckYs,
  },
  {
    path: 'simulation/README.md',
    folder: 'simulation',
    name: 'README.md',
    language: 'markdown',
    summary: 'Step-by-step compile, simulation, and synthesis commands.',
    content: simReadme,
  },
  {
    path: 'waveforms/README.md',
    folder: 'waveforms',
    name: 'README.md',
    language: 'markdown',
    summary: 'Recommended GTKWave signal list and inspection scenarios.',
    content: waveReadme,
  },
  {
    path: 'docs/architecture.md',
    folder: 'docs',
    name: 'architecture.md',
    language: 'markdown',
    summary: 'Block diagram, hierarchy, and engineering design decisions.',
    content: archDoc,
  },
  {
    path: 'docs/timing_analysis.md',
    folder: 'docs',
    name: 'timing_analysis.md',
    language: 'markdown',
    summary: 'Equations, rollover proof, resolution, and latency analysis.',
    content: timingDoc,
  },
  {
    path: 'docs/verification_report.md',
    folder: 'docs',
    name: 'verification_report.md',
    language: 'markdown',
    summary: 'Transparent 16-test verification matrix and tool status.',
    content: verifyDoc,
  },
  {
    path: 'README.md',
    folder: 'root',
    name: 'README.md',
    language: 'markdown',
    summary: 'Portfolio-ready GitHub README documenting the complete project.',
    content: rootReadme,
  },
  {
    path: 'LICENSE',
    folder: 'root',
    name: 'LICENSE',
    language: 'text',
    summary: 'MIT License.',
    content: licenseTxt,
  },
  {
    path: '.gitignore',
    folder: 'root',
    name: '.gitignore',
    language: 'text',
    summary: 'Ignores build, VCD, and synthesis temporary artifacts.',
    content: gitignoreTxt,
  },
];
