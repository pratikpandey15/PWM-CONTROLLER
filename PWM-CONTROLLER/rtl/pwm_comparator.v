// -----------------------------------------------------------------------------
// Module: pwm_comparator
// Standard: Verilog-2001 (IEEE 1364-2001)
// Description:
//   Duty-cycle magnitude comparator with synchronous registered output stage.
//   Evaluates (count_q < active_duty) for clean boundary handling:
//     - active_duty == 0             -> ALWAYS 0 (0% duty cycle)
//     - 0 < active_duty < period     -> HIGH for count_q in [0, active_duty - 1]
//     - active_duty >= active_period -> ALWAYS 1 (100% duty cycle)
//   Registering pwm_out eliminates combinational carry-chain glitches.
// -----------------------------------------------------------------------------

`timescale 1ns / 1ps

module pwm_comparator #(
    parameter integer COUNTER_WIDTH = 16
) (
    input  wire                     clk,
    input  wire                     rst_n,
    input  wire                     enable,
    input  wire [COUNTER_WIDTH-1:0] count_q,
    input  wire [COUNTER_WIDTH-1:0] active_duty,
    output reg                      pwm_out
);

    wire pwm_next = enable && (count_q < active_duty);

    always @(posedge clk or negedge rst_n) begin
        if (!rst_n) begin
            pwm_out <= 1'b0;
        end else begin
            pwm_out <= pwm_next;
        end
    end

endmodule
