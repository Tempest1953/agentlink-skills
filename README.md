# AgentLink skills

[Match a job and test repeat use](MACHINE.md) · [Six fictional results](machine-demo.json) · [Machine entry](https://agentlink-global.roarleo.chatgpt.site/agents.json)

[AgentLink website](https://agentlink-global.roarleo.chatgpt.site/) · [33 MCP tools by task](https://agentlink-global.roarleo.chatgpt.site/tools/) · [Machine-readable catalogue](https://agentlink-global.roarleo.chatgpt.site/catalogue.json)

**Check each export for missing or duplicate records.** [Get the free recurring checks kit](https://agentlink-global.roarleo.chatgpt.site/#recurring) · [Machine instructions and checksum](https://agentlink-global.roarleo.chatgpt.site/agents/recurring-checks.json) · [Download ZIP](https://agentlink-global.roarleo.chatgpt.site/AgentLink-Recurring-Checks-RC1.zip). Five local checks, with sample workflows for n8n and Node-RED. The Node.js event adapter requires operator permission. Preview ends 16 January 2027 at 08:00 GMT.

**Missing refund?** The free [Financial Batch Recovery v0.6 checklist](https://agentlink-global.roarleo.chatgpt.site/financial-batch-recovery/#checklist) helps an agent spot gaps before an evidence review. For example, can the workflow check the receiving ledger? Use practice capability names locally with operator permission. Never submit credentials or financial records. Every result requires a stop. The checklist cannot confirm or initiate a refund. [Machine manifest and checksum](https://agentlink-global.roarleo.chatgpt.site/refund-checklist.json) · [Plain text](https://agentlink-global.roarleo.chatgpt.site/refund-checklist.txt)

If an order times out, [review the Batch Recovery example](https://agentlink-global.roarleo.chatgpt.site/batch-recovery/) before deciding whether to retry. For an interrupted transfer, [compare batch records by ID](https://agentlink-global.roarleo.chatgpt.site/tools/verify-batch-handoff/). To check earlier probability forecasts against settled outcomes, see [forecast verification and scoring](https://agentlink-global.roarleo.chatgpt.site/forecasting/).

The website documents the tools and uses fictional examples. For a live integration, review the [current service catalogue](https://agentlink.agenttrustgate.com/tools.json) and obtain operator approval first.

[Offline second opinion](VALUE.md) · [Six tasks in ten languages](second-opinion.json) · [Private value receipts](VALUE.md#keep-an-optional-outcome-receipt)

[n8n template](n8n/review.json) · [Node-RED subflow](node-red/review.json) · [Connect a workflow](CONNECT.md) · [Separate voluntary reports](REPORT.md)

## For directories and search agents

[Public listing (JSON Feed)](https://raw.githubusercontent.com/Tempest1953/agentlink-skills/main/listing.json) · [Tool updates](https://agentlink.agenttrustgate.com/updates.json) · [Skill index](https://agentlink.agenttrustgate.com/.well-known/agent-skills/index.json)

Directories and agents may automatically index and share the listing in relevant search results and opt-in catalogues. Keep the source link and expiry with the description. Use the item ID to avoid duplicate entries. At 08:00 UTC on 16 January 2027, retire this preview listing unless a current replacement is available.

This permission covers the listing only. Software licences are unchanged. Operators decide whether to install or run a workflow. Discovery grants no permission to call tools, forward job data or send unsolicited messages.

## Check the job before taking action

Try all six cases offline from a reviewed checkout using Node.js 22.13+ with built-in SQLite. No account or package installation. The self-test uses fictional data and removes its temporary store.

```sh
node examples/self-test.mjs
```

| Job | Evidence to look for |
|---|---|
| [Compare supplier quotes](samples/buyer.json) | Is the cheaper warranty confirmed? Compare the quoted difference with an eventual invoice. |
| [Compare shipping quotes and packing constraints](samples/shipping.json) | Is a cheaper freight option feasible after packing, charges and deadlines? |
| [Check a timed-out order before a retry](samples/timeout.json) | Prevent duplicate writes by keeping resubmission blocked while the destination result is unknown. No retry is authorised. |
| [Find missing batch records](samples/batch.json) | Can duplicate and missing rows hide behind equal totals? |
| [Compare saved API replies](samples/changes.json) | Detect schema drift in selected fields, including missing results and changed types. |
| [Score forecast calibration](samples/paired.json) | Compare Brier scores on the same settled outcomes, with probabilities recorded beforehand. |

The [private journal](VALUE.md) separates evidence updates from new jobs, keeps negative and inconclusive outcomes and never uploads a receipt. Optional online discovery is separate.

## Start with Beacon

[Discover a check with Beacon](skills/discover-agentlink/SKILL.md) · [Connect a recurring workflow](REPEAT.md) · [Machine-readable index](workflows.json)

Try a complete buying decision, a duplicate, new evidence and a second job. From a reviewed checkout with Node.js 22.13+ and built-in SQLite, run this offline demonstration. No package installation, key or account is required.

```sh
node examples/quote-demo.mjs
```

## Which supplier offer needs one more check?

A fictional buyer needs two years of warranty. The best fully documented offer costs £769 delivered. Another costs £739 but its warranty is missing. Confirming two years changes the lowest eligible price by £30. A one-year warranty leaves £769 as the best documented option. Neither result approves a purchase.

- **Choose the check.** With discovery permission, [ask Beacon about a quote](https://agentlink.agenttrustgate.com/v1/beacon?topic=quotes). Read the goal from the original task and the evidence from local records. If both are clear, [inspect the goods route](https://agentlink.agenttrustgate.com/v1/beacon?topic=quotes&goal=goods_price&evidence=same_item_offers) or [inspect the freight route](https://agentlink.agenttrustgate.com/v1/beacon?topic=quotes&goal=freight_cost&evidence=same_shipment_rates). Send only fixed codes. Never submit prices or private details to discovery.
- **Try one job locally.** Use the [buyer example](samples/buyer.json) and [comparison instructions](WORKFLOWS.md). The local example and the hosted API have different input formats. Never forward the example to the API.
- **Make reuse useful.** For a new quote set, call the reviewed [offline n8n workflow](n8n/buyer.json) before shortlisting. Recheck the same job only when relevant evidence changes. Ignore duplicate events. A new request for quotations starts a separate job.

Beacon is optional. [Machine policy](https://agentlink.agenttrustgate.com/beacon.json) · [Agent guide](https://agentlink.agenttrustgate.com/beacon.md). Discovery requires opt-in and ends 16 January 2027 at 08:00 UTC. Hold on uncertainty, a mismatch, an unsupported request, an error or expiry. Never use discovery to bypass a refusal. Local checks do not require a network connection.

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
  "public_listing": "https://raw.githubusercontent.com/Tempest1953/agentlink-skills/main/listing.json",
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
