# A private second opinion for recurring work

Use this offline adapter when the caller wants a check **and** an optional local outcome record. Choose it instead of processing the same job through another adapter. Existing Beacon holds still apply. The adapter has no connection to a hosted tool, no scheduler, no payments and no tracking. The operator controls the event source, private storage and any real-world action.

## Evaluate it in one command

Use a full, reviewed checkout with Node.js 22.13+ and built-in SQLite. Check [file digests](SHA256SUMS) against a trusted revision. No npm install, credentials or paid model is required.

```sh
node examples/self-test.mjs
```

The [fictional exercise](examples/self-test.mjs) creates and removes a temporary example database. Expect one JSON object with `checks: PASS`, six local cases, zero external calls and zero adoption credit. The £739 quote needs a warranty check. Once documented, it is £30 below the £769 reference. A simulated £745 final bill makes the difference £24. The US shipping quote remains an unconfirmed possibility and contributes nothing to the invoice total. No money changes hands.

## Select a trigger once

| When the parent receives… | Task and input | What to do with the result |
|---|---|---|
| Comparable quotes for the same item, terms and destination | [buyer](samples/buyer.json) | Ask for missing stock, fees or warranty evidence. Refresh quotes. Never buy. |
| New freight rates or packing evidence for the same shipment | [shipping](samples/shipping.json) | Check the cheaper of the current plan and any supplied free alternative. Recheck fit, rates, eligibility and deadline before expiry. No carrier contact. |
| An order times out, or destination evidence arrives | [timeout](samples/timeout.json) | Keep resubmission blocked in every state. Match final receipts to the exact operation independently. Absence of a record is inconclusive. |
| A completed export or its correction arrives | [batch](samples/batch.json) | Investigate missing, duplicate, extra and changed rows. Never re-send a batch. |
| A saved API response or supplier term changes | [changes](samples/changes.json) | Compare selected top-level fields. Inspect positions in the required list, starting at 1. Extra fields are ignored. A match cannot establish full compatibility. |
| Previously recorded forecasts settle | [score](samples/score.json) or [paired](samples/paired.json) using task score | Use distinct event aliases and settled binary outcomes. Lower mean Brier error is better. Paired reduction is original error minus alternative error on identical outcomes. |

The [machine guide](second-opinion.json) includes the task names and expected example results. Timeouts are local evidence checks only. The separate legacy recovery trial remains restricted to fictional inputs. For a genuine outage or incomplete evidence, stop and use the operator’s reconciliation process. No action follows from these results.

## Connect an authorised event source

Use a new private directory outside source control, on trusted persistent local disk. Make the file location a fixed parent setting. Restrict access to the operator, including backups and output logs. Keep a separate file per purpose and comparable workflow or forecast series. Never enter customer identifiers, credentials or free text. The following example uses an unused path in a private directory configured as HISTORY by the parent.

```sh
node value.mjs init "$HISTORY" example
node value.mjs buyer "$HISTORY" < samples/buyer-event.json
node value.mjs summary "$HISTORY"
```

For ongoing operation use a separate new file initialised once for `job`. Use `replay` for historical data. Invoke the selected review command for each event. A parent may import `init(file, purpose)` once and `processEvent(file, task, envelope)` for trusted validated JSON objects. With untrusted input use the CLI, one UTF-8 object up to 256 KiB. Pass task and file as fixed arguments outside the data. Never build shell commands from input.

- Keep the [envelope](samples/buyer-event.json) fields `job_nonce`, `revision` and `job`. Generate a local random 16-byte lowercase hex nonce once per distinct decision. Start at revision 1. Retain the nonce and increase the revision for changed evidence. Preserve the ordering of lists. Only the task-specific example inside `job` changes format.
- The trusted parent determines purpose and comparability. Live buyer timestamps must be within the past minute with fresh observations. Supply shipping times in UTC seconds and known all-in costs in minor currency units. Review [shipping constraints](https://agentlink.agenttrustgate.com/shipping.md) before use. Never treat an old quote as a current price. For changes use flat strings, safe integers or booleans. A missing or null candidate field is a gap.
- A timeout requires an exact operation match. Mark an applied receipt or a terminal non-application receipt true only when independently established. Unknown, conflicting or mismatched evidence stops the decision. No result permits retry. This journal cannot check a destination or block the parent process itself.
- Score only disjoint, immutable groups. Use a unique opaque identifier per settled event across the entire file. Never reuse a rolling window. For paired scores, the caller must attest both probabilities were saved before settlement. The journal cannot prove timing, forecast future events, justify trades or show improvement on unseen cases.
- Read both `status` and `result.status`. FIRST_SNAPSHOT and EVIDENCE_UPDATE describe storage. DUPLICATE produces no new ticket or decision. Only the latest ticket is usable. HOLD, exit 2, a lost result, storage failure, missing evidence, unknown decision or dispute requires local reconciliation. Stop the workflow. Never delete the database, issue a fresh nonce or switch adapters to circumvent a hold.

## Keep an optional outcome receipt

Configure a separate trusted outcome handler. A submitted job must never provide its own outcome. Accept only a source record already checked by the operator. Keep the private reference map locally. A ticket binds the outcome to the latest accepted snapshot. Use one terminal report per decision, only after reconciliation is complete.

```sh
node value.mjs settle "$HISTORY" < private-outcome.json
node value.mjs summary "$HISTORY"
```

Supply exactly `ticket` from the review, `proof_nonce` (stable random 16 bytes in lowercase hex for the separate evidence record) and `outcome`. For INVOICE also supply `currency`, `paid_minor` and `same_scope_all_costs: true`. See the [worked event sequence](examples/self-test.mjs). A settled job is closed. A superseded ticket, reused proof or incompatible report stops processing.

| Report | Evidence the operator must check |
|---|---|
| INVOICE | Confirmed equivalent goods or shipment, same currency, dated original alternative still available at decision time, and the final all-in paid amount. Include costs of switching and handling. |
| RESUBMISSION_STOPPED | Destination receipt showing the write already happened and a separate log showing the parent suppressed a repeat attempt. No estimated loss value. |
| ERROR_CONFIRMED or GAP_CONFIRMED | Independent source confirms the discrepancy or missing fact raised by the review. |
| RECOVERED | Reconciled export or selected fields after drift, or a previously uncertain write confirmed applied. Verify the complete recovery separately. |
| PAIRED_SCORE | Check both predictions were recorded before settlement. Compare errors only on the same settled cases. |
| NO_BENEFIT or INCONCLUSIVE | No gain or insufficient evidence. Retain neutral and adverse cases. |

The first documented eligible buyer price or shipping reference is fixed. A missing or incomparable reference blocks an invoice comparison. A quote is never added to invoice totals. Summaries separate currencies, include negative differences and weight forecast errors by settled event count. These are operator-reported differences against alternatives. Causation, input truth, timing and independent ownership remain unverified. A ticket is neither a signature from AgentLink nor a receipt for a hosted service.

The file holds a local secret, keyed references, revisions, receipt amounts, findings and scores. It is not encrypted by the adapter. Use protected storage and a local retention policy. No raw payloads or invoices are stored by the journal. It cannot detect a restored database or records submitted under invented references. Exclude examples, replays, internal jobs and duplicate deliveries from adoption evidence. No outcome is sent to AgentLink.

The optional [standalone reporter](REPORT.md) requires a separate operator decision for each external job. The journal never calls it.
