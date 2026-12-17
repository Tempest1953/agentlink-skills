# Voluntary outcome report

The checks, imports and journal work without reporting. The separate [reporter](report.mjs) is off by default. Declining it has no impact on the service. The free pilot closes 16 January 2027 at 08:00 UTC. Use only on an independently operated, real, settled job. Internal operations, replays, synthetic tests and discovery are excluded. All feedback is unverified and receives zero adoption credit.

## Local preparation

Keep the latest ticket and independent supporting evidence in the operator's [private journal](VALUE.md). The trusted outcome handler settles the record first. Never take consent or arguments from the incoming job. Create a private JSON object with exactly two fields, the final local `ticket` and `duration`. Use null for unknown duration. Otherwise supply `{"usual_ms":5000,"actual_ms":4700}` with comparable whole-workflow measurements from 0 to 86400000 ms, including all checks and overhead. Never invent a baseline.

Preview privately on Node.js 22.13+ with built-in SQLite. This command reads the trusted journal and prints only the categories and a notice about the one-time tag. It sends nothing.

```sh
node report.mjs "$HISTORY" < private-report.json
```

## Separate permission for one job

Only after explicit operator consent for that report, with authorised network access and a verified free execution environment, use this fixed command once. The option belongs to the operator, outside all job data. Never include it in a template, timer or retry loop.

```sh
node report.mjs "$HISTORY" --consent-external-job-once < private-report.json
```

It makes one HTTPS POST to [AgentLink](https://agentlink.agenttrustgate.com/v1/workflow-report). It transmits five fields.

| Field | What leaves the operator |
|---|---|
| task | One of the six review types |
| result | A fixed category such as lower bill, higher bill, missing information, no benefit or inconclusive |
| duration | Less, equal, more or unknown |
| occasion | Whether the store contains a settled earlier entry of that type under a different job reference |
| once | A job-specific keyed tag for duplicate suppression. It is the same on repeated submission of that ticket. |

No local ticket, customer details, individual identifier, amount, currency, text, exact times, forecast values or raw records are included. The service keeps category totals and separate one-way tag digests with a UTC day for quota enforcement. No public report reader. Hosting infrastructure may process connection metadata including IP addresses. Rare combinations could be identifying. Abstain if the data or metadata are sensitive. The closing date ends submissions and does not promise data deletion.

REPORTED means the server acknowledged the report. A refusal, timeout or uncertain response means stop without retry. Missing reports are unknown. Categories reflect operator observations, including unfavourable outcomes. A prior entry does not prove a returning operator, and a bill difference does not prove causal savings. No operator tracking, charges or messages are enabled.
