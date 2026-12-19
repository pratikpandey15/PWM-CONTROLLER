# Timing Analysis and Design Equations

## Fundamental Equations

Let:
- $f_{\text{CLK}}$ = `CLK_FREQ_HZ` (input clock frequency in Hz)
- $W$ = `COUNTER_WIDTH` (bits, $2 \le W \le 32$)
- $P$ = `active_period` (clock cycles per PWM frame, $P \in [\text{MIN\_PERIOD}, 2^W - 1]$)
- $D$ = `active_duty` (HIGH clock cycles per PWM frame, $D \in [0, P]$)

Then:

$$f_{\text{PWM}} = \frac{f_{\text{CLK}}}{P}$$

$$T_{\text{PWM}} = \frac{P}{f_{\text{CLK}}}$$

$$\text{Duty Cycle (\%)} = \frac{D}{P} \times 100\%$$

## Counter Rollover & Zero Off-by-One Guarantee

`pwm_counter` counts through the inclusive set $\{0, 1, \dots, P - 1\}$:
- Total states = $(P - 1) - 0 + 1 = P$ exact clock cycles.
- `period_end` asserts when `count_q == P - 1`.
- Because `count_q` resets to `0` on the following rising edge, maximum register value is $P - 1 \le 2^W - 2$, preventing unsigned overflow.

## Duty-Cycle Resolution & Boundary Conditions

- **Step size**: $\Delta D = \frac{100\%}{P}$
- **0% duty cycle** ($D = 0$): `count_q < 0` is always false for unsigned `count_q` $\Rightarrow$ 0 HIGH cycles.
- **100% duty cycle** ($D = P$): `count_q < P` is always true for $0 \le \text{count\_q} \le P - 1 \Rightarrow P$ HIGH cycles.
- **Rounding / Integer Division**: For a target duty percentage $d_{\text{target}}$, integer register value is:
  $$D = \operatorname{round}\!\left(\frac{d_{\text{target}} \cdot P}{100}\right)$$
  Maximum quantization error is $\pm \frac{50}{P}\%$.

## Frequency Bounds & Step Resolution

| Parameter | Expression | Example ($f_{\text{CLK}} = 50\text{ MHz}, W = 16$) |
| --- | --- | --- |
| Minimum Period ($P_{\min}$) | `MIN_PERIOD` (default `2`) | 2 cycles |
| Maximum Frequency ($f_{\max}$) | $f_{\text{CLK}} / P_{\min}$ | 25.000 MHz |
| Maximum Period ($P_{\max}$) | $2^W - 1$ | 65,535 cycles |
| Minimum Frequency ($f_{\min}$) | $f_{\text{CLK}} / (2^W - 1)$ | 762.951 Hz |
| Frequency Step at $P$ | $\Delta f(P) = \frac{f_{\text{CLK}}}{P} - \frac{f_{\text{CLK}}}{P + 1}$ | Variable (finer at large $P$) |

## Latency Notes

- `pwm_out` is synchronously registered inside `pwm_comparator`. After reset release and `enable` assertion, `pwm_out` updates on the next rising clock edge to reflect `(0 < active_duty)`.
- Shadow updates applied mid-period take effect on the **first cycle of the immediately following period** with zero mid-frame distortion.
- Asserting `rst_n = 0` asynchronously clears `pwm_out` and `count_q` to `0`.
