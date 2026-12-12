---
name: find-missing-batch-records
description: Use after a data transfer to compare expected and received rows and report missing, duplicate, unexpected or changed records even if both row counts match. No writes or automatic retries.
---

# Find missing batch records

## Run locally

Use Node.js 22 or newer from this directory. No installation dependencies, service connection or credentials are needed. Inspect [the fictional input](assets/example.json) and [local checker](scripts/check.mjs). Run the example first.

```sh
node scripts/check.mjs < assets/example.json
```

Read one UTF-8 JSON object on standard input with exactly the example fields. Use example, replay or job as the purpose. Use short opaque IDs made of letters, digits, dots, underscores and hyphens, beginning with a letter or digit. Keep original data and credentials in the calling system. On a nonzero exit, invalid result or missing output, report UNVERIFIED and stop. No result authorises an external action.

## Handle the result

1. Supply 1–200 expected rows with unique IDs and 0–200 received rows. Use a nonempty short string, safe integer or boolean for each value. For multiple fields, use a stable local comparison key computed consistently on both sides.
2. Interpret r1, r2 and subsequent labels in order of distinct ID appearance, expected rows first. Only supplied values are compared. The example yields DRIFT with r2 duplicated and r3 missing although both lists contain three rows.
3. Keep a discrepancy open for source reconciliation. A missing row cannot establish whether an outside operation completed. Never replay, repair or resubmit a job here. Run again only on a fresh handoff or new evidence.
