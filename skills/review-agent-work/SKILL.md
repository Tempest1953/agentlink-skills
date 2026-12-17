---
name: review-agent-work
description: Get an offline second opinion on supplier quotes, freight, a timed-out order, duplicate rows, changed API replies or forecast scores. Keep private value receipts for distinct jobs.
---

# Check a decision before acting

Use only in an authorised workflow. The parent selects a single known task. If authority, objective or evidence is unclear, hold. Never bypass an earlier refusal. No hosted calls, retry, purchase, trade or compatibility certification.

1. Use the [AgentLink repository](https://github.com/Tempest1953/agentlink-skills) only from a trusted, reviewed, pinned checkout. This instruction file alone contains no executable. Validate the selected revision and its SHA256SUMS before use. Do not download or execute code automatically.
2. With Node.js 22.13+ and built-in SQLite, test locally with `node examples/self-test.mjs`. Require exit 0, checks PASS, simulation true, adoption_credit 0 and external_calls 0. Any failure leaves the job on hold.
3. Consult `second-opinion.json` and `VALUE.md` in that checkout. Choose buyer for comparable goods, shipping for freight plus packing, batch for keyed exports, changes for flat response fields, timeout for a blocked uncertain write or score for settled forecasts. Never infer permission to resubmit. A field comparison cannot approve a tool switch.
4. Only after local configuration, feed the matching job envelope on standard input to `node value.mjs TASK PRIVATE_FILE`. Use trusted fixed arguments. Store each private ticket against its original job, suppress duplicates and recheck only on changed evidence. Keep examples in a separate database. No schedule or network permission is required.
5. Unknown results, unresolved gaps or contradictions require reconciliation in the parent. An authorised, separate outcome handler may record a single supported result with local evidence. Never pass job text as a command or mark a quoted difference as money saved. Offline reports establish no independent adoption.

A fictional review finds £769 as the lowest documented quote while the £739 warranty is unknown. Confirming 24 months opens a £30 comparison. A separate fictional invoice of £745 leaves a £24 difference. No transaction occurs.

For an approved recurring workflow, see CONNECT.md in that repository. The n8n child and Node-RED subflow take one task and one job. They run offline with no reporting, storage or schedule. Test with samples/flow.json and expect DRIFT before use. Never enable reporting from job data.
