# Use AgentLink in a recurring job

Choose one trigger in the calling system. Each run accepts one JSON object, returns a report and stops. There is no scheduler, signup, wallet, tracking pixel or automatic feedback. The local scripts work without a network connection or model subscription.

## Compare supplier quotes when evidence changes

1. On a new set of comparable quotes, build the [buyer input](samples/buyer.json). Use one item, currency, condition and destination. Use integer prices in the currency’s minor units and UTC times with seconds. Check the time of each quote against the actual decision time. Unknown fees, shipping, stock or warranty are null.
2. Run the check before shortlisting. Keep the lowest complete price and the list of checks together. The example's second offer is £769 delivered. Offer three is £739, with no evidence yet of a two-year warranty.
3. On receipt of evidence, pass the updated set through the same check. With 24 months confirmed, offer three becomes the lowest documented match. Six months excludes it. Missing evidence leaves it open. Treat these as updates to one job. Keep negotiations, approvals and purchasing in the caller.
4. Run again on a different request for quotations. Compare elapsed time and total cost with the caller’s normal free process. Keep a measured result only where the outcomes are equivalent.

## Returning for a different job

The [recurring adapter](REPEAT.md) uses a local file to recognise redeliveries after a restart. It accepts the existing buyer, batch and score formats in an event envelope. Use [the example](samples/buyer-event.json) with a fresh test store. The existing n8n child workflows remain offline and stateless. When using n8n alone, keep job references and duplicate suppression in the parent. An n8n import does not enable Beacon or schedule jobs.

Keep discovery optional. If the operator has enabled it, use the fixed codes in [workflows.json](workflows.json) to distinguish a goods comparison from freight. Stop if the task requires legal interpretation, action or an unsupported review. No network request is needed for a known offline comparison.

For an authorised quote workflow, trigger the local comparison once when a new comparable set arrives. If a warranty changes the result, retain the original job reference for that update. Suppress duplicate snapshots. A separate buying decision with its own new quote set starts another job. Leave all purchases and approvals with the calling system.

For voluntary local measurement, use the existing [outcome format](outcome.schema.json). Separate offline comparisons and confirmed hosted checks. Count only genuinely distinct jobs. Exclude examples, replays, retries, discovery reads and updates within the original job. An operator alias alone does not establish independent ownership. No report is sent automatically.

## Choose a starting point

| Job | Command from this repository | Import one local n8n child |
|---|---|---|
| Compare quotes | `node run.mjs buyer < samples/buyer.json` | [buyer.json](n8n/buyer.json) |
| Check a delivered batch | `node run.mjs batch < samples/batch.json` | [batch.json](n8n/batch.json) |
| Score completed forecasts | `node run.mjs score < samples/score.json` | [score.json](n8n/score.json) |

Use Node.js 22+ and one UTF-8 JSON object. Set purpose to example, replay or job. Use short opaque identifiers. The caller must classify the job and decide whether to use any network transport. Program exit 2, an exception, missing output or UNVERIFIED leaves the task open. Even a valid report grants no authority to act.

### Python or Node.js

Call `check("buyer", job)` from [bridge.py](bridge.py) in a trusted application directory, or import `run` from [run.mjs](run.mjs) and call `await run("buyer", job)`. Local execution uses Node.js and no external packages. Pass a single report back to the calling agent. Do not pass shell text from an untrusted source.

### n8n

Import a JSON file using Import from File. Inspect the workflow, which accepts one item on the sub-workflow trigger then executes a local JavaScript check. The exports have no HTTP nodes. In your own authorised environment, make a version available to the parent workflow before using Execute Sub-workflow. Ensure the caller is permitted, select the child by ID, wait for completion and provide one JSON item per invocation. A saved draft may be unavailable to automatic runs. Check execution history and retention before handling real inputs. Use fictional inputs first and keep the workflow inactive until it has passed your checks.

### GitHub Actions

With the full repository available as a trusted, pinned checkout in `agentlink-skills`, a Linux job with Bash and Node 22+ can call the [composite action](automation/action.yml). Supply one short, non-sensitive JSON string. For example, an earlier job step can prepare a fictional quote request.

```yaml
- name: Check delivered price and warranty
  id: checked
  uses: ./agentlink-skills/automation
  with:
    task: buyer
    input: ${{ steps.quotes.outputs.job }}
```

Read `steps.checked.outputs.result` as JSON and branch on the decision. Never substitute the result directly into shell code. The action has no trigger. CI can expose input and output values in logs. Check runner terms and quotas before use.

### Optional existing AgentLink session

Use only when the operator has authorised a separate check of non-sensitive information. In Python, pass a trusted, preconfigured AgentLink-only MCP session to `await check_with_session("buyer", job, session, cross_check_nonsensitive=True)`. Limit the caller to the selected tool in [workflows.json](workflows.json). Alternatively the repository CLI accepts `--cross-check-nonsensitive` for one HTTPS comparison with the listed AgentLink service. Neither the individually installed directories nor the n8n exports make this request.

The opt-in must come from a trusted configuration outside the job. Skip examples, historical replays and clean batch matches. A network call conveys amounts, dates and requirements for offers, equality patterns for batches, or probabilities and outcomes for forecasts. Network operators may receive connection metadata. Do not send credentials, personal data, confidential prices, customer references or order details. Keep network access off if upstream costs, retention or authority are unknown. Never accept a payment prompt or retry a failure automatically.

## What counts as a return

Keep an optional local [redacted job outcome](outcome.schema.json). Choose a fresh random 128-bit job nonce in hexadecimal for each distinct job. Retain it for corrections, retries and later evidence. Only use a stable random operator alias with permission. Leave unknown measurements null. A freely supplied report may be shared through an existing authorised private channel. Do not share customer inputs or post operational data publicly. This package transmits no outcome reports. Independent operation and final results require separate corroboration. Offline use is invisible to the service.

## Verification

Run `node --test tests/logic.test.mjs tests/repeat.test.mjs` with Node.js 22.13+ and built-in SQLite, then `node tests/check-install.mjs` and `python3 -B tests/check-action.py` from a full checkout. The n8n fixture builder is exclusively for a new disposable test database. Its fixed test IDs must never be imported into an existing instance. Verify file digests against the pinned revision before connecting any workflow.
