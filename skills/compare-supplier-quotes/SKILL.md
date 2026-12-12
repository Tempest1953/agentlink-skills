---
name: compare-supplier-quotes
description: Use when a buying agent must compare supplier quotes by delivered price or identify a cheaper offer with missing warranty, stock, delivery cost or fees. Evaluate supplied offers offline without placing an order.
---

# Compare supplier quotes

## Run locally

Use Node.js 22 or newer from this directory. No installation dependencies, service connection or credentials are needed. Inspect [the fictional input](assets/example.json) and [local checker](scripts/check.mjs). Run the example first.

```sh
node scripts/check.mjs < assets/example.json
```

Read one UTF-8 JSON object on standard input with exactly the example fields. Use example, replay or job as the purpose. Use short opaque IDs made of letters, digits, dots, underscores and hyphens, beginning with a letter or digit. Keep original data and credentials in the calling system. On a nonzero exit, invalid result or missing output, report UNVERIFIED and stop. No result authorises an external action.

## Handle the result

1. Compare only the same item, destination, condition and currency. Confirm those facts and any additional purchasing rules locally. Use new, used or refurbished for condition. Provide 1–100 quotes, integer minor currency amounts and UTC timestamps to whole seconds. Replace seller and product identifiers with local aliases. Never invent fees, warranty or availability. Use null for unknown stock, warranty, shipping or extra fees. Use a positive warranty requirement.
2. Run on each fresh set of comparable offers before shortlisting. Set as_of to the actual comparison time for a live job and honour the maximum age. Refresh stale evidence before relying on a price.
3. Read lowest_complete_quote_ids and checks together. q1 means the first input offer. CHECK_REQUIRED keeps cheaper or tied offers in consideration until the listed evidence is resolved. NO_MATCH means no documented match under these checks. The example returns q2 at 76900 with q3 awaiting warranty. Changing q3's warranty to 24 months makes q3 the lowest complete quote at 73900.
4. Recheck only on new evidence. Keep updates under the same job reference. Report unresolved conditions to the calling workflow. Never place orders, authorise payments or contact suppliers.
