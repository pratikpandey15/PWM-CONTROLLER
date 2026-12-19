// -----------------------------------------------------------------------------
// Module: pwm_controller (Top-Level)
// Standard: Verilog-2001 (IEEE 1364-2001)
// Description:
//   Parameterized, synthesizable PWM controller featuring:
//     - Configurable counter width (COUNTER_WIDTH) and input clock metadata
//     - Runtime-adjustable period and duty cycle
//     - Glitch-free shadow-to-active updates at PWM period boundaries
//     - Built-in range validation and safe clamping (cfg_error flag)
//     - Registered output stage eliminating combinational comparator glitches
//     - Single clock domain with synchronous enable (no generated clocks)
//     - Asynchronous active-low reset (rst_n)
//
// Equations:
//   f_PWM       = CLK_FREQ_HZ / active_period
//   Duty (%)    = (active_duty / active_period) * 100
//   Resolution  = 100 / active_period (%)
// -----------------------------------------------------------------------------

`timescale 1ns / 1ps

module pwm_controller #(
    parameter integer COUNTER_WIDTH  = 16,
    parameter integer CLK_FREQ_HZ    = 50_000_000,
    parameter integer MIN_PERIOD     = 2,
    parameter integer DEFAULT_PERIOD = 100,
    parameter integer DEFAULT_DUTY   = 50
) (
    input  wire                     clk,
    input  wire                     rst_n,
    input  wire                     enable,
    input  wire                     cfg_we,
    input  wire [COUNTER_WIDTH-1:0] period_in,
    input  wire [COUNTER_WIDTH-1:0] duty_in,
    output wire                     pwm_out,
    output wire [COUNTER_WIDTH-1:0] count_out,
    output wire [COUNTER_WIDTH-1:0] active_period_out,
    output wire [COUNTER_WIDTH-1:0] active_duty_out,
    output wire                     period_tick,
    output wire                     cfg_pending,
    output wire                     cfg_error,
    output wire                     cfg_applied
);

    wire [COUNTER_WIDTH-1:0] active_period;
    wire [COUNTER_WIDTH-1:0] active_duty;
    wire [COUNTER_WIDTH-1:0] shadow_period;
    wire [COUNTER_WIDTH-1:0] shadow_duty;
    wire [COUNTER_WIDTH-1:0] count_q;
    wire                     period_end;

    // synthesis translate_off
    initial begin
        if (COUNTER_WIDTH < 2 || COUNTER_WIDTH > 32) begin
            $display("ERROR [%m]: COUNTER_WIDTH (%0d) must be in range [2, 32].", COUNTER_WIDTH);
        end
        if (CLK_FREQ_HZ <= 0) begin
            $display("ERROR [%m]: CLK_FREQ_HZ (%0d) must be positive.", CLK_FREQ_HZ);
        end
        if (MIN_PERIOD < 2) begin
            $display("WARNING [%m]: MIN_PERIOD (%0d) < 2; clamped internally to 2.", MIN_PERIOD);
        end
        if (DEFAULT_PERIOD < MIN_PERIOD ||
            (COUNTER_WIDTH < 31 && DEFAULT_PERIOD > ((1 << COUNTER_WIDTH) - 1))) begin
            $display("WARNING [%m]: DEFAULT_PERIOD (%0d) out of range; clamped internally.",
                     DEFAULT_PERIOD);
        end
        if (DEFAULT_DUTY < 0 || DEFAULT_DUTY > DEFAULT_PERIOD) begin
            $display("WARNING [%m]: DEFAULT_DUTY (%0d) out of range [0, %0d]; clamped internally.",
                     DEFAULT_DUTY, DEFAULT_PERIOD);
        end
    end
    // synthesis translate_on

    pwm_config #(
        .COUNTER_WIDTH  (COUNTER_WIDTH),
        .MIN_PERIOD     (MIN_PERIOD),
        .DEFAULT_PERIOD (DEFAULT_PERIOD),
        .DEFAULT_DUTY   (DEFAULT_DUTY)
    ) u_config (
        .clk           (clk),
        .rst_n         (rst_n),
        .enable        (enable),
        .cfg_we        (cfg_we),
        .period_in     (period_in),
        .duty_in       (duty_in),
        .period_end    (period_end),
        .active_period (active_period),
        .active_duty   (active_duty),
        .shadow_period (shadow_period),
        .shadow_duty   (shadow_duty),
        .cfg_pending   (cfg_pending),
        .cfg_error     (cfg_error),
        .cfg_applied   (cfg_applied)
    );

    pwm_counter #(
        .COUNTER_WIDTH (COUNTER_WIDTH)
    ) u_counter (
        .clk           (clk),
        .rst_n         (rst_n),
        .enable        (enable),
        .active_period (active_period),
        .count_q       (count_q),
        .period_end    (period_end)
    );

    pwm_comparator #(
        .COUNTER_WIDTH (COUNTER_WIDTH)
    ) u_comparator (
        .clk         (clk),
        .rst_n       (rst_n),
        .enable      (enable),
        .count_q     (count_q),
        .active_duty (active_duty),
        .pwm_out     (pwm_out)
    );

    assign count_out         = count_q;
    assign active_period_out = active_period;
    assign active_duty_out   = active_duty;
    assign period_tick       = period_end;

endmodule
