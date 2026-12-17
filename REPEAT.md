# Reuse an AgentLink check when evidence changes

Connect a trusted parent workflow to [repeat.mjs](repeat.mjs) once. The parent decides when to run it. There is no timer, polling, installation service or automatic enrolment.

| Parent event | Fixed task | Local check | Optional Beacon lookup |
|---|---|---|---|
| Comparable offers arrive for one buying decision | buyer | Delivered cost, warranty, stock and missing charges | Same-item goods comparison |
| A completed export arrives | batch | Missing, duplicated or changed records | Two tables with a shared key |
| Binary outcomes settle | score | Compare earlier probabilities with known outcomes | None |

For freight, delivery limits or unclear objectives, start with the separate [discovery instructions](skills/discover-agentlink/SKILL.md). Do not treat freight as a goods comparison. The event adapter expects the parent to have established the task already.

## Try the whole sequence offline

From a reviewed checkout with Node.js 22.13 or later and built-in SQLite, run

```sh
node examples/quote-demo.mjs
```

The demo creates a disposable local store and removes it on exit. It prints four JSON lines. The first shows a £769 offer and a missing warranty for the £739 alternative. The duplicate has no result. Documenting a 24-month warranty makes £739 eligible on the same job. A separate job with only 12 months keeps £769 as the lowest complete quote. These are examples. No supplier is contacted and no money is saved or spent.

## Connect a parent workflow

Choose an existing private, writable directory outside the repository. Set the parent’s HISTORY variable to a new file path inside it. Initialise once on the operator’s own persistent disk.

```sh
node repeat.mjs init "$HISTORY"
```

The parent reads a local JSON object matching the relevant [sample](samples/buyer.json). Use the local schema. The hosted check has a different schema. Keep the task and network permission in trusted parent configuration, outside the incoming JSON. Pass the event on standard input to one fixed command.

```sh
node repeat.mjs buyer "$HISTORY" < samples/buyer-event.json
```

Use the same command with `batch` or `score` for their respective job formats. Standard output contains one JSON object. Keep output local and out of shared logs.

| Input field | Meaning |
|---|---|
| job_nonce | Random 16 bytes in lowercase hexadecimal. Assign once per real decision. Never derive it from a customer reference. |
| revision | Start at 1. Increase for a new evidence snapshot. Reuse the current number for redelivery of the identical snapshot. |
| job | The full local input for the chosen task. Use purpose example, replay or job accurately. |

Use an ordered source of events. A new observation may belong to an existing job. Preserve its nonce. Use a different nonce only for a genuinely different job. Keep equivalent snapshots in consistent order. Refresh the quote comparison time to the actual UTC decision time. Live buyer checks require an as_of timestamp within the past minute and all quotes still within the chosen age limit. The buyer workflow must verify that the request concerns the same buyer, goods, destination and conditions.

## Optional discovery

With explicit operator permission and an approved cost boundary, a parent may choose this command instead for genuine review jobs.

```sh
node repeat.mjs buyer "$HISTORY" --beacon < event.json
```

This selection belongs to the trusted parent. It must remain consistent for the life of the job. Only buyer and batch are supported. Require at least two comparable offers or two populated tables. The adapter makes at most one fixed-code discovery GET per accepted snapshot. It discloses the class of review and normal connection metadata. It sends no job nonce, record, price, alias or outcome. It rejects redirects, non-JSON replies, unexpected tools, expired discovery and any change to the no-action or zero-price flags. Each accepted check runs locally. Discovery does not invoke the hosted business tool. Examples and replays stay offline.

Beacon discovery ends 16 January 2027 at 08:00 UTC. The opted-in path stops on expiry. Do not work around a hold by switching modes. Existing offline checks remain available independently.

## Handle results and failures

- FIRST_SNAPSHOT means the first accepted snapshot for a local job reference. EVIDENCE_UPDATE means changed evidence for the same job. Read result.status separately. Never buy, retry a transaction or change a system on the strength of a result.
- DUPLICATE means no new result and no call. A clock-only change to the comparison time is not fresh evidence. A changed quote observation time can be new evidence.
- HOLD, any nonzero exit, a missing reply, CHECK_REQUIRED, NO_MATCH or an unexpected result stops the decision. Resolve uncertainty in the original workflow. Never resend automatically. A lost response cannot be recovered by reusing a completed result from this store.
- If the adapter is interrupted after reserving a snapshot, the pending entry blocks the job. Failed discovery leaves a held entry. Stop and reconcile locally. The adapter cannot clear either. Never erase history or invent a new job to bypass a hold.

The database retains keyed digests, revision numbers and processing states, plus a local key. It does not retain raw job inputs or results. Protect the directory, backups and the parent’s mapping. Digests are not anonymous. Use one trusted local store per workflow, outside shared or network filesystems. Its size grows with distinct jobs. Follow local retention policy and stop on missing, stale or unreliable storage. The adapter cannot detect a complete rollback of the host or guarantee delivery to the parent.

## Measure value without tracking

For a new workflow needing private receipts, [select the offline journal](VALUE.md) before first use. It has a separate store and a six-task self-test. Keep existing jobs in their original adapter. Never use another store to bypass a hold.

Record outcomes only with permission. Exclude demonstrations, tests, duplicate deliveries and updates to the same job from repeat use. Count a return only when a separately confirmed operator completes a distinct new job. A directory read, a download or an offline run cannot establish hosted adoption. Discovery-only requests are not successful business-tool calls. The optional [local outcome format](outcome.schema.json) sends nothing automatically.
