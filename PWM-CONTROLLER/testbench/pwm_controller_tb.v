// -----------------------------------------------------------------------------
// Testbench: pwm_controller_tb
// Standard: Verilog-2001 (IEEE 1364-2001)
// Description:
//   Self-checking testbench verifying 16 functional and boundary cases of
//   pwm_controller (COUNTER_WIDTH = 8, CLK_FREQ_HZ = 50_000_000, MIN_PERIOD = 2).
//   Generates waveforms/pwm_controller.vcd for GTKWave inspection.
//
// Important timing note:
//   Because pwm_out is registered synchronously inside pwm_comparator, on the
//   clock edge immediately after enable rises with count_out == 0, pwm_out
//   samples (0 < active_duty). Measuring N consecutive clock edges after
//   settling captures one exact PWM frame of length active_period.
// -----------------------------------------------------------------------------

`timescale 1ns / 1ps

module pwm_controller_tb;

    localparam integer COUNTER_WIDTH  = 8;
    localparam integer CLK_FREQ_HZ    = 50_000_000;
    localparam integer MIN_PERIOD     = 2;
    localparam integer DEFAULT_PERIOD = 20;
    localparam integer DEFAULT_DUTY   = 10;
    localparam integer CLK_PERIOD_NS  = 20; // 50 MHz

    reg                      clk;
    reg                      rst_n;
    reg                      enable;
    reg                      cfg_we;
    reg  [COUNTER_WIDTH-1:0] period_in;
    reg  [COUNTER_WIDTH-1:0] duty_in;

    wire                     pwm_out;
    wire [COUNTER_WIDTH-1:0] count_out;
    wire [COUNTER_WIDTH-1:0] active_period_out;
    wire [COUNTER_WIDTH-1:0] active_duty_out;
    wire                     period_tick;
    wire                     cfg_pending;
    wire                     cfg_error;
    wire                     cfg_applied;

    integer pass_count;
    integer fail_count;
    integer high_cycles;
    integer i;
    integer transitions;
    reg     prev_pwm;

    pwm_controller #(
        .COUNTER_WIDTH  (COUNTER_WIDTH),
        .CLK_FREQ_HZ    (CLK_FREQ_HZ),
        .MIN_PERIOD     (MIN_PERIOD),
        .DEFAULT_PERIOD (DEFAULT_PERIOD),
        .DEFAULT_DUTY   (DEFAULT_DUTY)
    ) dut (
        .clk               (clk),
        .rst_n             (rst_n),
        .enable            (enable),
        .cfg_we            (cfg_we),
        .period_in         (period_in),
        .duty_in           (duty_in),
        .pwm_out           (pwm_out),
        .count_out         (count_out),
        .active_period_out (active_period_out),
        .active_duty_out   (active_duty_out),
        .period_tick       (period_tick),
        .cfg_pending       (cfg_pending),
        .cfg_error         (cfg_error),
        .cfg_applied       (cfg_applied)
    );

    initial clk = 1'b0;
    always #(CLK_PERIOD_NS / 2) clk = ~clk;

    task report_result;
        input         cond;
        input [511:0] test_name;
        input integer expected_high;
        input integer actual_high;
        input integer period_len;
        begin
            if (cond) begin
                pass_count = pass_count + 1;
                $display("[PASS] %0s | high=%0d/%0d (exp=%0d) duty=%0.2f%%",
                         test_name, actual_high, period_len, expected_high,
                         (period_len > 0) ? (100.0 * actual_high / period_len) : 0.0);
            end else begin
                fail_count = fail_count + 1;
                $display("[FAIL] %0s | high=%0d/%0d (exp=%0d) duty=%0.2f%%",
                         test_name, actual_high, period_len, expected_high,
                         (period_len > 0) ? (100.0 * actual_high / period_len) : 0.0);
            end
        end
    endtask

    task apply_cfg;
        input [COUNTER_WIDTH-1:0] p;
        input [COUNTER_WIDTH-1:0] d;
        begin
            @(negedge clk);
            period_in = p;
            duty_in   = d;
            cfg_we    = 1'b1;
            @(posedge clk);
            @(negedge clk);
            cfg_we    = 1'b0;
        end
    endtask

    task measure_frame;
        input  integer frame_len;
        output integer out_high;
        output integer out_transitions;
        integer k;
        begin
            out_high        = 0;
            out_transitions = 0;
            for (k = 0; k < frame_len; k = k + 1) begin
                @(posedge clk);
                #1; // sample post-NBA registered value
                if (pwm_out) out_high = out_high + 1;
                if (k > 0 && pwm_out !== prev_pwm) out_transitions = out_transitions + 1;
                prev_pwm = pwm_out;
            end
        end
    endtask

    task wait_for_rollover;
        integer guard;
        begin
            guard = 0;
            while (count_out !== {COUNTER_WIDTH{1'b0}} && guard < 300) begin
                @(posedge clk);
                #1;
                guard = guard + 1;
            end
        end
    endtask

    task do_reset;
        begin
            enable    = 1'b0;
            cfg_we    = 1'b0;
            period_in = DEFAULT_PERIOD;
            duty_in   = DEFAULT_DUTY;
            rst_n     = 1'b0;
            repeat (2) @(posedge clk);
            #1;
            rst_n = 1'b1;
        end
    endtask

    initial begin
        $dumpfile("waveforms/pwm_controller.vcd");
        $dumpvars(0, pwm_controller_tb);

        pass_count = 0;
        fail_count = 0;
        prev_pwm   = 1'b0;

        $display("====================================================================");
        $display("  PWM Controller Self-Checking Testbench (WIDTH=%0d, MIN_P=%0d)", COUNTER_WIDTH, MIN_PERIOD);
        $display("====================================================================");

        // T01: Reset behavior
        do_reset();
        report_result(
            (pwm_out === 1'b0 && count_out === 8'd0 &&
             active_period_out === DEFAULT_PERIOD[7:0] &&
             active_duty_out === DEFAULT_DUTY[7:0] &&
             cfg_pending === 1'b0 && cfg_error === 1'b0),
            "T01_Reset_Behavior", 0, pwm_out, 1
        );

        // T02: Disabled output stays LOW and counter stays at 0
        enable = 1'b0;
        high_cycles = 0;
        for (i = 0; i < 8; i = i + 1) begin
            @(posedge clk);
            #1;
            if (pwm_out) high_cycles = high_cycles + 1;
        end
        report_result(
            (high_cycles == 0 && count_out === 8'd0),
            "T02_Disabled_Output_Low", 0, high_cycles, 8
        );

        // T03: 0% duty cycle (P=20, D=0)
        apply_cfg(8'd20, 8'd0);
        @(negedge clk); enable = 1'b1;
        measure_frame(20, high_cycles, transitions);
        report_result((high_cycles == 0 && transitions == 0), "T03_Duty_0pct", 0, high_cycles, 20);

        // T04: 25% duty cycle (P=20, D=5)
        do_reset();
        apply_cfg(8'd20, 8'd5);
        @(negedge clk); enable = 1'b1;
        measure_frame(20, high_cycles, transitions);
        report_result((high_cycles == 5 && transitions == 1), "T04_Duty_25pct", 5, high_cycles, 20);

        // T05: 50% duty cycle (P=20, D=10)
        do_reset();
        apply_cfg(8'd20, 8'd10);
        @(negedge clk); enable = 1'b1;
        measure_frame(20, high_cycles, transitions);
        report_result((high_cycles == 10 && transitions == 1), "T05_Duty_50pct", 10, high_cycles, 20);

        // T06: 75% duty cycle (P=20, D=15)
        do_reset();
        apply_cfg(8'd20, 8'd15);
        @(negedge clk); enable = 1'b1;
        measure_frame(20, high_cycles, transitions);
        report_result((high_cycles == 15 && transitions == 1), "T06_Duty_75pct", 15, high_cycles, 20);

        // T07: 100% duty cycle (P=20, D=20)
        do_reset();
        apply_cfg(8'd20, 8'd20);
        @(negedge clk); enable = 1'b1;
        measure_frame(20, high_cycles, transitions);
        report_result((high_cycles == 20 && transitions == 0), "T07_Duty_100pct", 20, high_cycles, 20);

        // T08: Minimum period (P=2, D=1 -> 50%)
        do_reset();
        apply_cfg(8'd2, 8'd1);
        @(negedge clk); enable = 1'b1;
        measure_frame(2, high_cycles, transitions);
        report_result((high_cycles == 1), "T08_Min_Period_P2_D1", 1, high_cycles, 2);

        // T09: Maximum period & rollover (P=255, D=128)
        do_reset();
        apply_cfg(8'd255, 8'd128);
        @(negedge clk); enable = 1'b1;
        measure_frame(255, high_cycles, transitions);
        report_result((high_cycles == 128 && count_out === 8'd0), "T09_Max_Period_P255_Rollover", 128, high_cycles, 255);

        // T10: Mid-period duty update (P=16, D=4 -> D=12) is glitch-free
        do_reset();
        apply_cfg(8'd16, 8'd4);
        @(negedge clk); enable = 1'b1;
        high_cycles = 0;
        for (i = 0; i < 16; i = i + 1) begin
            if (i == 6) begin
                @(negedge clk);
                period_in = 8'd16;
                duty_in   = 8'd12;
                cfg_we    = 1'b1;
                @(posedge clk); #1;
                if (pwm_out) high_cycles = high_cycles + 1;
                @(negedge clk);
                cfg_we    = 1'b0;
            end else begin
                @(posedge clk); #1;
                if (pwm_out) high_cycles = high_cycles + 1;
            end
        end
        // Active frame must finish with 4 HIGH cycles; next frame must have 12.
        begin : t10_check
            integer next_high, next_tr;
            measure_frame(16, next_high, next_tr);
            report_result((high_cycles == 4 && next_high == 12 && next_tr == 1),
                          "T10_MidPeriod_Duty_Shadow", 12, next_high, 16);
        end

        // T11: Mid-period period/frequency change (P=16,D=8 -> P=8,D=2)
        do_reset();
        apply_cfg(8'd16, 8'd8);
        @(negedge clk); enable = 1'b1;
        high_cycles = 0;
        for (i = 0; i < 16; i = i + 1) begin
            if (i == 5) begin
                @(negedge clk);
                period_in = 8'd8;
                duty_in   = 8'd2;
                cfg_we    = 1'b1;
                @(posedge clk); #1;
                if (pwm_out) high_cycles = high_cycles + 1;
                @(negedge clk);
                cfg_we    = 1'b0;
            end else begin
                @(posedge clk); #1;
                if (pwm_out) high_cycles = high_cycles + 1;
            end
        end
        begin : t11_check
            integer next_high, next_tr;
            measure_frame(8, next_high, next_tr);
            report_result((high_cycles == 8 && next_high == 2 && active_period_out === 8'd8),
                          "T11_MidPeriod_Period_Change", 2, next_high, 8);
        end

        // T12: Exact rollover-edge write (cfg_we asserted while period_tick == 1)
        do_reset();
        apply_cfg(8'd10, 8'd3);
        @(negedge clk); enable = 1'b1;
        for (i = 0; i < 9; i = i + 1) begin
            @(posedge clk); #1;
        end
        // Now count_out == 9 and period_tick == 1.
        @(negedge clk);
        period_in = 8'd10;
        duty_in   = 8'd7;
        cfg_we    = 1'b1;
        @(posedge clk); #1; // rollover edge commits immediately
        @(negedge clk);
        cfg_we    = 1'b0;
        measure_frame(10, high_cycles, transitions);
        report_result((high_cycles == 7 && cfg_pending === 1'b0),
                      "T12_Exact_Rollover_Edge_Write", 7, high_cycles, 10);

        // T13: Back-to-back configuration updates (last write wins)
        do_reset();
        apply_cfg(8'd12, 8'd2);
        @(negedge clk); enable = 1'b1;
        @(posedge clk); #1;
        apply_cfg(8'd12, 8'd4);
        apply_cfg(8'd12, 8'd9);
        wait_for_rollover();
        measure_frame(12, high_cycles, transitions);
        report_result((high_cycles == 9), "T13_BackToBack_LastWriteWins", 9, high_cycles, 12);

        // T14: Reset during active PWM pulse
        do_reset();
        apply_cfg(8'd16, 8'd12);
        @(negedge clk); enable = 1'b1;
        repeat (4) @(posedge clk);
        #1;
        rst_n = 1'b0;
        #1;
        report_result((pwm_out === 1'b0 && count_out === 8'd0),
                      "T14_Reset_During_Operation", 0, pwm_out, 1);
        @(negedge clk); rst_n = 1'b1;

        // T15: Invalid period clamping (P=0 -> MIN_PERIOD=2, cfg_error=1)
        do_reset();
        apply_cfg(8'd0, 8'd1);
        report_result((active_period_out === 8'd2 && active_duty_out === 8'd1 && cfg_error === 1'b1),
                      "T15_Invalid_Period_Clamped", 1, active_duty_out, active_period_out);

        // T16: Invalid duty clamping (P=10, D=25 -> D=10, cfg_error=1, 100%)
        do_reset();
        apply_cfg(8'd10, 8'd25);
        @(negedge clk); enable = 1'b1;
        measure_frame(10, high_cycles, transitions);
        report_result((active_duty_out === 8'd10 && cfg_error === 1'b1 && high_cycles == 10),
                      "T16_Invalid_Duty_Clamped", 10, high_cycles, 10);

        $display("====================================================================");
        $display("  SUMMARY: %0d PASSED, %0d FAILED (Total: %0d)",
                 pass_count, fail_count, pass_count + fail_count);
        $display("====================================================================");

        if (fail_count != 0) begin
            $display("TESTBENCH FAILED.");
        end
        $finish;
    end

endmodule
