# Paired motor costs

## Question and inputs

How can the least expensive choice on average cost more on most future paths? A threshold alone gives the mean comparison. To inspect the distribution of differences we also need a joint model. Here both choices face exactly the same future material damage.

* [Dellaert, Frenk and van Rijsoort (1993), Table 1, p. 226](https://repub.eur.nl/pub/11669/Optimal_claim_behaviour_Vehicle.pdf#page=2) supplies 14 premium percentages and 56 class transitions. The engine transcribes rows from low class to high. A second transcription reads columns in descending order. A check compares every entry. At class 9, zero and one reimbursement lead to 10 and 6, costing 480 and 720 on base 1,200. With no further losses, the five renewal differences are 240, 210, 180, 150 and 120. They sum to 900 against a payout of 910.
* [Research on optimal claiming and induced transitions](https://doi.org/10.2139/ssrn.2790583) motivates adapting the choice at each incident. This exercise uses its own simplified risk-neutral objective and fixed coverage. It does not replicate the papers' complete models.
* Incident reporting can be compulsory regardless of payment. See the [GIA guidance for Singapore](https://gia.org.sg/faq/dos-and-donts-following-an-accident/) for one example. The historical tariff is unrelated to current Singapore terms. Both arms report incidents and only reimbursements affect the modelled rate.

The selected reversal uses a current loss of 1,110, excess 200, class 9, no prior reimbursements and three remaining quarters followed by five full years. The loss distribution in each future quarter assigns weights 90, 5, 3 and 2 to 0, 400, 900 and 3,000. We deliberately selected this example to demonstrate the effect. The weights are hypothetical. No claim frequencies or consumer savings were measured.

## Method

The browser and CLI share engine.mjs. Each of 56 states stores a class and a paid count capped at three. Let W be the sum of the four or fewer weights. V(t,s) stores the minimum expected remaining cost after the current decision, multiplied by W^t. Start at zero for no future quarters. Before the next draw renew if t is a positive multiple of four, charge the new class premium and reset the count. At the next draw compare paying the loss with paying the excess and incrementing the count. Each alternative includes its own V(t−1, next state). Weight the smaller cost by the draw weight and sum. Decline reimbursement at equality or without positive benefit. This recursion uses no future knowledge. Terminal cost is zero, so shortening the horizon can change the answer substantially.

For each forced initial choice, subsequent actions use that table. With zero benefit both arms self-pay. Move forward using one common shock at each step. Add the difference in paid loss and renewal premiums to the running gap. Paths with the same two states and same gap have identical future gap laws, so their integer weights can be summed. Keeping one loss index sequence per bucket gives a witness, even though the witness need not be typical. The final integer first moment must equal the difference between the two initial cost numerators. The program checks this and total mass on every solve. An independent draw per arm would retain the mean but misstate the distribution.

Each distribution row has an integer delta (claim minus pay), a decimal string weight and a witness code. Read each digit as a zero-based index in input.losses. The common denominator total also applies to numerators. Percentiles use the first sorted gap reaching the requested cumulative mass. Percentile zero gives the minimum. BigInt handles mass, decisions and moments. Decimal summaries are approximations, with probability 1 reserved for certainty. Conditional averages are zero by convention for impossible events. CLI verification recomputes the entire report from its embedded input and detects inconsistency. It cannot establish where the input came from.

The scalar table costs O(27 × 56 × K) for K loss rows. Paired work depends on distinct gaps and state pairs. Each layer costs O(K × active buckets), with a final sort by gap. Even 28 losses and six renewals cost at most 3,088,000 per arm. Packing the gap and two base-56 digits is safe in a JavaScript integer. Limits are 60,000 buckets per frontier, 3 million transitions and 20,000 final gaps. Exceeding any stops the solve. The browser computes synchronously and may pause briefly. The guard case with base 1,240 and losses 0, 413, 937, 3,121 is retained in tests/check.mjs.

## Measurements

One Linux x64 run, Node 24.22.3 on AMD EPYC 9V74, one JS thread. Run BENCH=1 sh tests/run.sh to repeat. Both fixed policies and the adaptive policy use the same tariff, inputs, shock law, 27-layer scalar budget and time horizon. One policy requests every positive payout. The other requests only above the increase in the next premium, treating other claims before that renewal as zero and any post-horizon premium as zero. Each baseline applies from today. The paired solve additionally builds the distribution, witnesses and all seven horizon comparisons.

|Initial class and future quarters|Adaptive cost|Any payout|Next renewal|Median scalar ms in same order|Full solve ms|Peak buckets|Gaps|
|---|---:|---:|---:|---|---:|---:|---:|
|9, 23|4405.40|5502.23|4699.70|1.086 / 0.715 / 0.847|123.96|9656|628|
|14, 27|4209.78|5358.05|4512.92|5.322 / 3.343 / 3.349|344.06|28196|1059|
|5, 27|5855.61|7872.24|7427.67|1.129 / 0.737 / 0.864|148.15|18831|801|

Scalar medians use 30 runs per rule after three warm-ups, rotating order. Paired times are single observations. Peak benchmark RSS was 219,504 KiB. Timing varies with system load. The adaptive calculation was slower. Its cost advantage is conditional on the assumed objective and inputs. On the default case, forcing reimbursement today then adapting costs 4,586.08 in expectation. The median gap is −10 and the 95th percentile is +1,190. The chance of equal cost is 0.35%.

## Adversarial checks

* tests/oracle.mjs recursively evaluates decision trees without state merging and pairs leaves by sequence. Seed 20261229 plus six fixtures give 186 cases and 49,472 sequences. Exact bins, cost numerators and representative paths agree. Always requesting a benefit ties the optimum 128 times and the near-term rule ties 165 times. No strict gain is guaranteed.
* If one future loss is equally likely to be 0 or 400, excess is 200, current damage is 300 and there is no renewal, the gap is always −100. Deliberately cross-pairing independent shocks instead gives −300, −100 and +100 with masses 1/4, 1/2 and 1/4. The test detects the false 25% risk despite the unchanged mean.
* Review caught an apparent certainty with opposite probability about 4.72 × 10⁻¹⁷. Regression tests preserve the distinction, check 101 percentile positions, all 628 default witnesses, 21 malformed scenarios and a resource rejection. tests/run.sh corrupts a bin weight and requires CLI verification to fail.
* Chromium 156 at widths 1280, 390 and 320 exercised both languages, real project subpath, keyboard, touch emulation, refresh, scenario editing, downloads and replay. Six axe scans passed. These checks do not cover physical phones, other engines or a human screen-reader study.
* Browser and CLI have no runtime packages, telemetry or remote data dependency. Browser tests use Playwright and its core (Apache-2.0) and axe-core (MPL-2.0). The lock includes optional macOS fsevents (MIT). None are shipped to visitors.
