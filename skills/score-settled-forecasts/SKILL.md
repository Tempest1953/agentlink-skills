---
name: score-settled-forecasts
description: Use after binary events resolve to calculate the Brier score and calibration by probability band from past forecasts. Compare against the constant 50 percent baseline offline without issuing new predictions.
---

# Score settled binary forecasts

## Run locally

Use Node.js 22 or newer from this directory. No installation dependencies, service connection or credentials are needed. Inspect [the fictional input](assets/example.json) and [local checker](scripts/check.mjs). Run the example first.

```sh
node scripts/check.mjs < assets/example.json
```

Read one UTF-8 JSON object on standard input with exactly the example fields. Use example, replay or job as the purpose. Use short opaque IDs made of letters, digits, dots, underscores and hyphens, beginning with a letter or digit. Keep original data and credentials in the calling system. On a nonzero exit, invalid result or missing output, report UNVERIFIED and stop. No result authorises an external action.

## Handle the result

1. Use 1–200 settled cases with distinct aliases, original probabilities from 0 to 1 and binary outcomes 0 or 1. Check timing and resolution separately. Keep the total number of eligible cases and any missing or unresolved cases visible in the caller's report. Never substitute another outcome.
2. Read the sample size, mean Brier score and observed frequencies in each probability band. The example has three cases and mean Brier 0.12 against 0.25 for the constant baseline. Lower loss is better on the supplied cases.
3. Separate correlated questions, examples and replays from prospective evidence. Re-evaluate only after further outcomes settle. Report descriptive scores only. Do not issue forecasts, recommend investments, change a model or trade.
