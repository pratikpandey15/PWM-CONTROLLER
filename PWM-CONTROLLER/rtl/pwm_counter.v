// -----------------------------------------------------------------------------
// Module: pwm_counter
// Standard: Verilog-2001 (IEEE 1364-2001)
// Description:
//   Parameterized modulo-N synchronous up-counter with asynchronous active-low
//   reset. Counts from 0 to (active_period - 1), yielding exactly active_period
//   clock cycles per PWM frame. Asserts period_end on the final cycle of the
//   active frame so shadow registers commit cleanly on the rollover edge.
// -----------------------------------------------------------------------------

`timescale 1ns / 1ps

module pwm_counter #(
    parameter integer COUNTER_WIDTH = 16
) (
    input  wire                     clk,
    input  wire                     rst_n,
    input  wire                     enable,
    input  wire [COUNTER_WIDTH-1:0] active_period,
    output reg  [COUNTER_WIDTH-1:0] count_q,
    output wire                     period_end
);

    localparam [COUNTER_WIDTH-1:0] ZERO = {COUNTER_WIDTH{1'b0}};
    localparam [COUNTER_WIDTH-1:0] ONE  = {{(COUNTER_WIDTH-1){1'b0}}, 1'b1};

    // Guard against degenerate period < 2 inside the terminal-count compare.
    wire [COUNTER_WIDTH-1:0] last_count = (active_period > ONE) ? (active_period - ONE) : ZERO;

    // High during the last clock cycle of the current PWM period when enabled.
    assign period_end = enable && (count_q == last_count);

    always @(posedge clk or negedge rst_n) begin
        if (!rst_n) begin
            count_q <= ZERO;
        end else if (!enable) begin
            // Resetting the counter while disabled ensures the next enabled
            // cycle always begins cleanly at phase 0 of a full period.
            count_q <= ZERO;
        end else if (count_q >= last_count) begin
            // Use >= rather than == to self-recover if active_period ever
            // changed unexpectedly to a smaller value.
            count_q <= ZERO;
        end else begin
            count_q <= count_q + ONE;
        end
    end

endmodule
