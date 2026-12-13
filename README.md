# AgentLink skills

## Choose a tool locally with AgentLink Gateway

[Gateway route map](gateway.json) · Free local planning · English, Spanish and French job descriptions

Look up one exact objective in `routes`. For example, `recover_timed_out_orders` points to `check_batch_recovery`. If the objective is missing, unknown or ambiguous, stop. The map covers 11 jobs and 10 existing public operations. Directory lookup is HTTP only.

The JSON file contains routing data only. It runs no tools, sends no task data and collects no fees. No installation is needed. Check [file digests](SHA256SUMS) against a trusted revision before use. Treat each result as a plan. Verify the current schema, evidence, availability and operator permission separately before making any request. Never infer permission to retry an order.

## Compare supplier quotes before shortlisting

Which offer meets the warranty requirement at the lowest delivered price? Use **Buyer’s Check** after receiving quotes or when evidence changes. A cheaper offer with an unknown warranty remains open for review. No purchase, supplier contact or account is required.

[Machine-readable workflow index](workflows.json) · [Integration and evidence guide](WORKFLOWS.md) · [File digests](SHA256SUMS)

| Trigger | Self-contained agent workflow | Example | n8n file |
|---|---|---|---|
| New quotes or updated terms | [Compare supplier quotes](skills/compare-supplier-quotes/SKILL.md) | [Three offers](samples/buyer.json) | [buyer](n8n/buyer.json) |
| An export arrives | [Find missing batch records](skills/find-missing-batch-records/SKILL.md) | [Duplicate and omission](samples/batch.json) | [batch](n8n/batch.json) |
| Binary outcomes settle | [Score settled forecasts](skills/score-settled-forecasts/SKILL.md) | [Three outcomes](samples/score.json) | [score](n8n/score.json) |

Install just the selected workflow into an authorised project. Review the code and permissions first. With a compatible skills CLI the Buyer’s Check command is

```sh
npx skills@1.10.1 add Tempest1953/agentlink-skills --skill compare-supplier-quotes
```

Alternatively use a trusted checkout with Node.js 22+ and no package installation.

```sh
node run.mjs buyer < samples/buyer.json
```

Expect `CHECK_REQUIRED`, a documented price of 76900 minor units for q2 and a warranty question for q3. Confirming a 24-month warranty for q3 changes the lowest complete price to 73900. Keep it as one job until evidence is resolved.

The three individual workflows run offline. The full repository also includes a [GitHub composite action](automation/action.yml), a [Python bridge](bridge.py) and an optional comparison with AgentLink through an explicitly authorised client. No automatic trading, payments, telemetry from the checkers or transaction retries. The installer and execution platforms have their own logging policies.

[Hosted verification](https://github.com/Tempest1953/agentlink-skills/actions/runs/48973388430) uses fictional jobs. It measures installation and execution only.

## Separate order recovery trial

Use the older order recovery instructions below with fictional examples only while independent reassessment of the revised instructions is outstanding. The three offline workflows above run separately and never invoke order recovery.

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
