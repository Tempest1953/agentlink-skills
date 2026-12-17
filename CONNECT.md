# Connect once, review each eligible job

Choose one route per job. Verify a trusted revision against [SHA256SUMS](SHA256SUMS). The templates have no remote credentials, paid model, timer, network, retries or reporting. Run only in an already authorised environment with a known cost policy. Hosting, execution and logging are controlled by the parent.

| Need | Choose one |
|---|---|
| Review an event in an existing n8n workflow | [Import the inactive child](n8n/review.json) |
| Review an event in an existing Node-RED flow | [Import the subflow](node-red/review.json) |
| Track revisions, duplicates across restarts and local outcomes | [Use the local journal](VALUE.md) directly from a trusted parent |

## Try a known answer first

Use the [fictional input](samples/flow.json). Three expected records and three returned records appear balanced. One ID is missing and another appears twice. Expect REVIEW_ONLY, result.status DRIFT, two issues, action_authorized false and external_calls 0. Add a stray field and expect HOLD. Test again after platform updates.

1. **n8n**. Review the Code node and import from file in a private test workflow. Pass one item from an approved parent via Execute Sub-workflow, wait for its response and read the returned JSON. Choose the child by its local ID. Restrict allowed callers and execution logging before permitting real inputs.
2. **Node-RED**. Import the JSON subflow definition into an isolated workspace. Place one instance between the approved event source and a review branch. Provide one object in `msg.payload`. Read the returned payload. It replaces the input. Never wire results to order, retry, messaging or payment actions.
3. **Both**. Use exactly two properties, `task` and `job`. The parent sets a fixed task from the [machine guide](second-opinion.json). The job matches the corresponding example with its true purpose. The parent validates scope, keeps aliases private, enforces freshness and handles duplicates. An unknown objective stops the decision.
4. **Repeat only on meaningful events**. Use the same local job reference for changed evidence. Discard duplicates and reject stale events. A new procurement decision or distinct batch begins another job. Never retry an order. A timeout requires destination evidence.
5. **Fail closed**. A missing, malformed or failed response, HOLD or unresolved result requires local investigation. A review never approves an action. A match on selected fields alone cannot authorise a tool switch. Scores describe settled observations only.

Templates are stateless. For history run `node examples/self-test.mjs` offline and connect [value.mjs](value.mjs) directly to an approved event source. Do not mirror a job across routes or switch adapters to bypass a hold.

The [hosted menu](https://agentlink.agenttrustgate.com/v1/beacon) is optional, discovery only and requires separate permission. Never forward local input objects to hosted tools.
