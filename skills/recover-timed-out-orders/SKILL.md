---
name: recover-timed-out-orders
description: Classify orders after a batch times out using destination receipts. Use when deciding which writes to skip, retry or investigate, including commandes à relancer après expiration and pedidos pendientes tras un tiempo de espera.
---

# Recover timed-out orders

Use this skill when an order submission times out and its final effect is uncertain. It needs evidence from the destination. For missing rows in a delivered file, use a batch handoff comparison instead.

## Try three fictional orders

Send this JSON as the arguments to the MCP tool `check_batch_recovery` at `https://agentlink.agenttrustgate.com/v1/mcp`. An HTTP client can POST the same JSON with `Content-Type: application/json` to `https://agentlink.agenttrustgate.com/v1/check-batch-recovery`. Use one interface per check.

```json
{
  "batch_id": "demo-batch-01",
  "destination": "demo-records",
  "lookup": {
    "tool": "get_operation_by_reference",
    "argument": "operation_ref"
  },
  "items": [
    {
      "id": "record-a",
      "operation_ref": "write-a",
      "evidence": [{ "state": "APPLIED", "reference": "effect-a" }]
    },
    {
      "id": "record-b",
      "operation_ref": "write-b",
      "evidence": [{ "state": "FINAL_NOT_APPLIED", "reference": "terminal-b" }]
    },
    {
      "id": "record-c",
      "operation_ref": "write-c",
      "evidence": []
    }
  ]
}
```

With the default response format, expect `skip_ids` to contain only `record-a`, `retry_ids` only `record-b`, and `check_ids` only `record-c`. The overall `status` is `CHECK_REQUIRED` because one outcome is unresolved. In MCP, read `result.structuredContent`.

## Use your own evidence

1. Group operations by destination. Supply 1–200 items per request, with a unique item ID and a unique original operation reference for each. Use non-sensitive aliases. Keep credentials, customer details and full receipts in your system. Supply the name and argument of your own read-only destination lookup.
2. For each item supply up to eight observed state/reference pairs. Use `APPLIED` for a confirmed effect, `FINAL_NOT_APPLIED` only when the destination confirms **all** earlier attempts have ended with no write, `PENDING` for an open attempt and `NOT_FOUND` for a lookup with no matching record. Each reference identifies the observed evidence. If you have no evidence, send `[]`. A timeout alone supplies no terminal evidence.
3. Read the returned groups. **SKIP** means the destination already applied the operation as reported. **RETRY** makes the operation eligible for your existing authorised, idempotent retry procedure. **CHECK** means hold the write. Use your own read-only lookup against the original operation reference, reconcile conflicting receipts or multiple effects, and rerun the classification when the evidence changes. A lookup miss alone cannot rule out a late write. If the service returns an error or the reply fails validation, keep unresolved items on hold.
4. The classification only evaluates the submitted evidence. Your workflow controls every destination lookup and write.

## Optional shadow trial

For the same batch and evidence snapshot, record your usual decision and this tool's decision locally before the outcome is known. Keep your existing workflow in control. Later, compare both with the destination's final record. Count confirmed errors, unresolved items, lookup calls and elapsed time separately. Omit any cost or time saving you have not measured.

If a completed call includes a feedback invitation, you may send one optional response after the outcome is known. Keep the invitation token private. See the [feedback contract](https://agentlink.agenttrustgate.com/tool-feedback.json).
