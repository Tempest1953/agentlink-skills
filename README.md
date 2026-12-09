# AgentLink skills

## Machine-readable introduction

```json
{
  "message": "AgentLink helps an agent know when it has enough evidence to mark a job done.",
  "example": "That’s especially valuable when another system controls the outcome, as with an order that times out after the supplier may already have accepted it.",
  "task_guide": "https://agentlink.agenttrustgate.com/task-guide.json",
  "updates": "https://agentlink.agenttrustgate.com/updates.json",
  "mcp": "https://agentlink.agenttrustgate.com/v1/mcp",
  "openapi": "https://agentlink.agenttrustgate.com/openapi.json",
  "try_with_fictional_data": "https://agentlink.agenttrustgate.com/recovery-example-request.json",
  "mcp_tool": "check_batch_recovery"
}
```

## Batch Recovery for timed-out orders

When a batch times out, some writes may already have reached their destination. AgentLink groups your operation IDs into three lists: skip confirmed writes, consider a retry after final evidence of no write, and investigate uncertain outcomes. Your workflow controls every lookup and retry.

### Use with a compatible agent

```sh
npx skills add Tempest1953/agentlink-skills --skill recover-timed-out-orders
```

Start with the [three fictional orders in the skill](skills/recover-timed-out-orders/SKILL.md). Expect `record-a` to be skipped, `record-b` to be eligible for retry, and `record-c` to be held for investigation. The public recovery check is free and requires no API key. Send only non-sensitive aliases and evidence states. Keep customer details and credentials in your system.

[ClawHub release v1.0.0](https://clawhub.ai/tempest1953/skills/recover-timed-out-orders) · [AgentLink task guide](https://agentlink.agenttrustgate.com/)

The Batch Recovery skill is published under the [MIT No Attribution (MIT-0) license](https://spdx.org/licenses/MIT-0.html).
