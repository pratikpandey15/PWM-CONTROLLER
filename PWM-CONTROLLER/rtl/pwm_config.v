// -----------------------------------------------------------------------------
// Module: pwm_config
// Standard: Verilog-2001 (IEEE 1364-2001)
// Description:
//   Runtime configuration register bank implementing shadow/active buffering,
//   input range validation (clamping), and period-boundary synchronous commit.
//   Prevents mid-cycle duty or period changes from corrupting an active frame
//   or creating runt pulses.
// -----------------------------------------------------------------------------

`timescale 1ns / 1ps

module pwm_config #(
    parameter integer COUNTER_WIDTH  = 16,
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
    input  wire                     period_end,
    output reg  [COUNTER_WIDTH-1:0] active_period,
    output reg  [COUNTER_WIDTH-1:0] active_duty,
    output reg  [COUNTER_WIDTH-1:0] shadow_period,
    output reg  [COUNTER_WIDTH-1:0] shadow_duty,
    output reg                      cfg_pending,
    output reg                      cfg_error,
    output reg                      cfg_applied
);

    // Safe elaborated defaults even if user supplies out-of-range parameters.
    localparam integer MAX_INT_VAL     = (COUNTER_WIDTH >= 31) ? 32'h7FFF_FFFF : ((1 << COUNTER_WIDTH) - 1);
    localparam integer SAFE_MIN_PERIOD = (MIN_PERIOD < 2) ? 2 :
                                         ((MIN_PERIOD > MAX_INT_VAL) ? MAX_INT_VAL : MIN_PERIOD);
    localparam integer SAFE_DEF_PERIOD = (DEFAULT_PERIOD < SAFE_MIN_PERIOD) ? SAFE_MIN_PERIOD :
                                         ((DEFAULT_PERIOD > MAX_INT_VAL) ? MAX_INT_VAL : DEFAULT_PERIOD);
    localparam integer SAFE_DEF_DUTY   = (DEFAULT_DUTY < 0) ? 0 :
                                         ((DEFAULT_DUTY > SAFE_DEF_PERIOD) ? SAFE_DEF_PERIOD : DEFAULT_DUTY);

    localparam [COUNTER_WIDTH-1:0] MIN_PERIOD_VAL = SAFE_MIN_PERIOD;
    localparam [COUNTER_WIDTH-1:0] INIT_PERIOD    = SAFE_DEF_PERIOD;
    localparam [COUNTER_WIDTH-1:0] INIT_DUTY      = SAFE_DEF_DUTY;

    // Combinational validation of incoming runtime configuration.
    reg [COUNTER_WIDTH-1:0] validated_period;
    reg [COUNTER_WIDTH-1:0] validated_duty;
    reg                     input_invalid;

    always @(*) begin
        // Explicit defaults guarantee zero inferred latches.
        // Note: upper period bound (2^COUNTER_WIDTH - 1) is enforced naturally
        // by the unsigned [COUNTER_WIDTH-1:0] port width.
        validated_period = period_in;
        validated_duty   = duty_in;
        input_invalid    = 1'b0;

        if (period_in < MIN_PERIOD_VAL) begin
            validated_period = MIN_PERIOD_VAL;
            input_invalid    = 1'b1;
        end

        if (duty_in > validated_period) begin
            validated_duty = validated_period;
            input_invalid  = 1'b1;
        end
    end

    always @(posedge clk or negedge rst_n) begin
        if (!rst_n) begin
            active_period <= INIT_PERIOD;
            active_duty   <= INIT_DUTY;
            shadow_period <= INIT_PERIOD;
            shadow_duty   <= INIT_DUTY;
            cfg_pending   <= 1'b0;
            cfg_error     <= 1'b0;
            cfg_applied   <= 1'b0;
        end else begin
            cfg_applied <= 1'b0;

            if (cfg_we) begin
                shadow_period <= validated_period;
                shadow_duty   <= validated_duty;
                cfg_error     <= input_invalid;

                // Commit immediately if output is disabled OR if write coincides
                // with the exact terminal cycle of the active PWM period.
                if (!enable || period_end) begin
                    active_period <= validated_period;
                    active_duty   <= validated_duty;
                    cfg_pending   <= 1'b0;
                    cfg_applied   <= 1'b1;
                end else begin
                    cfg_pending   <= 1'b1;
                end
            end else if (!enable && cfg_pending) begin
                // Flush any queued shadow configuration as soon as disabled.
                active_period <= shadow_period;
                active_duty   <= shadow_duty;
                cfg_pending   <= 1'b0;
                cfg_applied   <= 1'b1;
            end else if (period_end && cfg_pending) begin
                // Safe, glitch-free boundary transfer from shadow to active.
                active_period <= shadow_period;
                active_duty   <= shadow_duty;
                cfg_pending   <= 1'b0;
                cfg_applied   <= 1'b1;
            end
        end
    end

endmodule
