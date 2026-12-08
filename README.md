# Media Preflight Beta — v0.3.0

A metadata-only production planning and delivery preflight prototype with a free public trial and invitation-only extended beta. Plan before spending, validate before delivering, and recover without blindly regenerating. This working name is not a cleared trademark.

## Try it

Public MCP URL: `https://media-preflight-beta.dlwnstkd11.workers.dev/trial/mcp`

Use a remote Streamable HTTP MCP client. No API key required. The first two admitted calls per IP per UTC day unlock all existing features; the remaining eight use the basic feature scope. Approximate edge throttling and a shared daily trial cap also apply.

[Apply for free extended beta access](https://docs.google.com/forms/d/e/1FAIpQLSeXjIO2c8Da6andZg1PdJQCWTm6FqUxAdOO7GUU3ynOjZRofQ/viewform) — 50 full-feature calls per day per approved key. Applications ask for an email address and use case; access is not automatic.

## Plans and early access

| Plan | Access |
| --- | --- |
| Public trial | Free; up to 10 admitted calls per IP per UTC day, first two with full features; shared capacity limits apply. |
| Extended beta | Free by approval; 50 full-feature tool invocations per key per UTC day. |
| Proposed Pro | $9.99/month under evaluation. Not available for purchase yet; paid quotas and subscription access management are not implemented. |

[Apply for extended beta access](https://docs.google.com/forms/d/e/1FAIpQLSeXjIO2c8Da6andZg1PdJQCWTm6FqUxAdOO7GUU3ynOjZRofQ/viewform) or [join the beta feedback thread](https://github.com/jslee1986/media-preflight-mcp/issues/1). Would full-feature access at $9.99/month be useful in your workflow? No payment is requested.

[Importable n8n render guardrail example](examples/n8n-preflight.json): a four-node, credential-free public trial workflow with a conditional rendering gate. The workflow JSON has been reviewed, but execution in n8n Cloud has not been independently verified. Connect a renderer only to the TRUE output, and revalidate actual output before delivery.

[Official MCP Registry entry](https://registry.modelcontextprotocol.io/v0.1/servers/io.github.jslee1986%2Fmedia-preflight-mcp/versions/latest).

## Tools

- `plan_production`: filters destinations with known commercial eligibility failures, checks up to 20 caller-supplied output candidates, and finds a minimum-cost set covering all destinations with PASS results. If requirements remain unknown, returns a conditional candidate rather than promising delivery. Costs are integer USD cents. The example candidate is illustrative, not a verified generator capability.
- `validate_and_fix`: checks scoped metadata and optional caller-supplied normalized overlay/exclusion rectangles. Returns non-executed FFmpeg argument arrays for a limited subset of container and codec failures. It does not resize, trim, upload, or overwrite files.
- `explain_error`: maps an allowlisted set of endpoint-specific errors to recovery guidance. Never retries or echoes the error body.

## Scope and sources

Rule snapshot: 2026-12-08.1. Sources were checked on December 8, 2026. See `src/engine.mjs` for source URLs and exact checks. This is a partial validator, not an upload acceptance, legal rights, commercial licensing or account safety guarantee. YouTube checks Shorts classification only. TikTok has a conservative default duration ceiling; supply the actual creator limit where available. Instagram checks a documented subset and explicitly leaves remaining requirements unknown. Adobe Stock checks listed metadata and declared rights/disclosure; other resolutions and moderation requirements need review. Shutterstock has an AI eligibility check, not a complete media validator. Overlay geometry must be supplied by the caller; no verified platform UI masks are bundled. No platform API calls are made. No live rule refresh or provider capability database is included.

PASS refers only to the implemented checks. UNKNOWN is not a pass. Actual output metadata must be rechecked after rendering. Costs are caller-supplied counterfactual estimates for an equivalent delivery scope, not actual realized savings. Repeated estimates must not be aggregated. No provider pricing or customer savings are inferred. The service does not collect request bodies or store media; avoid submitting credentials or signed URLs. Platform-level operational metadata may be retained by the infrastructure provider. FFmpeg conversions can lose quality, metadata and streams; review arguments, preserve source files, and validate output locally.

## Local test

Node.js 22 or later. No dependencies required for the engine and tests.

```sh
npm test
```

## Deploy to Cloudflare Workers (requires account access)

Use a free Workers account and verify current quotas. Install Wrangler in your own environment, authenticate, and create a D1 database:

```sh
npx wrangler login
npx wrangler d1 create media-preflight-beta
```

Copy the returned database ID into `wrangler.toml`. Apply the schema:

```sh
npx wrangler d1 execute media-preflight-beta --remote --file=schema.sql
npx wrangler deploy
```

Provision a separate random beta key for each participant; do not share keys in source control. Generate a key and its hash locally:

```sh
node --input-type=module -e "import {randomBytes,createHash} from 'node:crypto'; const key=randomBytes(32).toString('base64url'); console.log('Key:',key); console.log('Hash:',createHash('sha256').update(key).digest('hex'));"
```

Insert only the generated 64-character hexadecimal hash into D1:

```sh
npx wrangler d1 execute media-preflight-beta --remote --command="INSERT INTO beta_keys(key_hash) VALUES ('REPLACE_WITH_HASH')"
```

The daily quota is 50 tool invocations per key, resets at midnight UTC, and is enforced by a conditional atomic SQL update. Discovery and health checks are not counted as tool invocations. Requests are limited to 32 KiB. Only approved keys are admitted. Billing is disabled; no automatic paid conversion. Revoke keys by setting `enabled=0`. Periodically remove old daily usage rows according to your retention policy. Free infrastructure quotas and authentication traffic still apply; configure operational abuse controls before public access. The deployed beta passed a live test of 50 permitted calls and HTTP 429 on call 51 on December 8, 2026.

## REST example

```sh
curl -X POST "$BASE_URL/v1/tools/plan_production" \
  -H "Authorization: Bearer $BETA_KEY" \
  -H 'Content-Type: application/json' \
  --data @examples/plan.json
```

## MCP endpoint

POST `/mcp` with an invitation-only beta bearer key. The server implements a JSON-only, stateless HTTP tools subset for 2026-07-28 and retains the legacy initialize flow for 2025-03-26, 2025-06-18 and 2025-11-25. Modern requests do not require initialization. They require matching routing headers and per-request metadata. No OAuth discovery, server-initiated notifications or SSE streaming is provided. Modern discovery and tool lists return conservative private cache hints with zero freshness lifetime.

Modern discovery example:

```sh
curl -X POST "$BASE_URL/mcp" \
  -H "Authorization: Bearer $BETA_KEY" \
  -H 'Content-Type: application/json' \
  -H 'Accept: application/json, text/event-stream' \
  -H 'MCP-Protocol-Version: 2026-07-28' \
  -H 'Mcp-Method: server/discover' \
  -d '{"jsonrpc":"2.0","id":1,"method":"server/discover","params":{"_meta":{"io.modelcontextprotocol/protocolVersion":"2026-07-28","io.modelcontextprotocol/clientCapabilities":{}}}}'
```

Use the same metadata for `tools/list` and `tools/call`. For calls, also set `Mcp-Name` to the exact tool name in `params.name`. Legacy clients use the existing initialize flow. See the [official transport specification](https://modelcontextprotocol.io/specification/2026-07-28/basic/transports/streamable-http).

## Release status and launch gates

The invitation-only V0.3 beta is deployed. Live REST calls, legacy MCP calls for all three tools, and the D1 daily quota were verified on December 8, 2026. Modern protocol support is a required launch gate; do not claim full protocol conformance until independent client interoperability tests pass. Public trial access is active. The official MCP Registry entry is published; payment integration, automated source refresh and validated commercial demand are not yet available.

- [x] Live `/health` advertises 2026-07-28 and all three legacy revisions (verified December 8, 2026).
- [x] Modern 2026-07-28 discovery, tool listing and all three tool calls verified on the live endpoint (December 8, 2026).
- [x] Independent official MCP Inspector v2.17.0 tool discovery in modern and legacy modes and modern tool invocation verified (December 8, 2026; Actions run 48019411623).
- [x] Public trial first two full-feature calls, basic-tier transition, edge throttle and 11th-call IP daily rejection verified on the live endpoint (December 8, 2026).
- [x] Aggregate 1,000-call cap verified in isolated SQLite tests; no production quota exhaustion test.
- [x] Operator reported rotating the shared-computer trial secret on a trusted device; old test key confirmed disabled in D1.
- [x] Operator generated a replacement private test key on a trusted device, registered its hash and verified authenticated MCP tool discovery (December 8, 2026).
- [x] Public beta application form URL verified in deployment configuration and live MCP tool response.
- [x] Official MCP Registry publication and public lookup verified (December 8, 2026; Actions run 48025542504).
- [ ] Collect external beta feedback and validate paid demand.

All public project materials are in English.

## Public trial safeguards (active)

- Keep the authenticated beta path and its existing D1 quota of 50 tool invocations per key per UTC day. Never use D1 or a shared beta key for anonymous trial traffic.
- Apply the Cloudflare Workers Rate Limiting binding first, using the trusted Cloudflare client IP, with a limit of 3 requests per 60 seconds per IP for the public invocation path. The edge counter is approximate and location-local, not a strict global quota. Reject missing trusted IP information or unavailable limiters rather than bypassing protection. Bound discovery traffic separately without charging tool invocations.
- Only requests admitted by the edge limiter may reach a SQLite-backed Durable Object. Atomically reserve the per-IP and aggregate UTC-day quotas together: 10 accepted tool invocations per IP and 1,000 across all public trial clients. Avoid raw IP storage; use a keyed pseudonymous identifier with bounded retention. Reject excess requests without calling the engine or D1. Include a public trial disable switch and fail closed if quota storage is unavailable.
- The first two accepted tool invocations per IP per UTC day may use the full existing engine, including multi-platform optimization and supported FFmpeg argument suggestions. Invocations 3–10 permit single-platform basic checks and scoped error explanation without full fix arguments or multi-platform cost optimization. Restricted requests must receive a clear beta-access message and a verified application URL once one exists; never invent a signup URL.
- Deploy the Durable Object class, binding, edge limiter binding, and SQLite migration together in Wrangler configuration (`new_sqlite_classes` for the migration-based configuration). Keep billing disabled and do not enable paid infrastructure automatically.
- Before directory submission, verify two full-feature calls, the reduced feature scope on call 3, the edge throttle, the day cap (call 11, paced so the minute limiter does not mask it), the aggregate cap, concurrent quota enforcement, and continued authenticated beta operation. For MCP tool errors, verify the correct structured error and `isError` as applicable; for REST quota failures, verify HTTP 429. Test on an independent client and another network. Do not exhaust the production aggregate quota for testing; use isolated test state.
- Shared IPs can share allowances; changing IPs can evade an IP-only cap. Edge rate limiting and Durable Objects do not guarantee availability under distributed abuse or eliminate account-wide Workers free-tier request exhaustion. Keep directory promotion on hold until the release gates pass. Disable the public trial if smoke checks fail or abuse is detected.

## Public trial staging and activation

The trial uses separate `/trial/mcp` and `/trial/v1/tools/{name}` routes. The authenticated routes remain unchanged. No shared bearer key is used. Trial activation requires an operator-generated, random `TRIAL_IP_SECRET` of at least 32 characters stored as a Cloudflare secret, and `PUBLIC_TRIAL_ENABLED = "true"` in Wrangler configuration. The repository flag is synchronized to true for the active trial; set it to false and deploy to disable the trial. Generate and store the secret on a trusted device, not in source control or on a shared computer. Never rotate it during a quota test; rotating it changes per-IP identifiers.

`BETA_APPLICATION_URL` is configured to the verified public application form linked above. The full-feature allowance refers to existing engine functionality, not arbitrary FFmpeg repair. A valid but feature-restricted invocation consumes one of the ten admitted daily slots and returns a scoped access error rather than running the advanced engine. Discovery has its own approximate 20 requests/minute/IP limiter and no daily tool charge. Both limiters precede the quota object; malformed or invalid requests do not reserve tool quota. Daily pseudonymous records are removed when the next UTC day receives its first admitted request.

Cloudflare binding namespaces in Wrangler must be unique within the account; verify no collision before enabling. Use Wrangler 4.36.0 or later. Do not enable the trial until migration and binding deployment succeed. Independent client interoperability, live minute/day/feature checks and a real beta application path are launch gates. The SQLite tests use an isolated local database; they are not evidence of Cloudflare runtime behavior.

## Live quota smoke test

After deployment and D1 initialization, set `BASE_URL` and `BETA_KEY` in your local environment. Use a dedicated fresh test key, never a customer's key. Run `node scripts/smoke-live.mjs`. The test consumes 50 calls, verifies that REST returns HTTP 429 on the next request, and checks that MCP returns a structured tool error after quota exhaustion. No credentials are printed. A successful run verifies the deployed endpoint, not full MCP conformance. Revoke the test key afterward.

## Registry release

The core engine and transport are frozen after successful Inspector validation. The remote-only Registry manifest is in `server.json`. The manual `Publish official MCP Registry` workflow uses GitHub OIDC and a pinned, signature-verified publisher. Do not dispatch it until shared-computer secrets and the test key have been replaced on a trusted device and a verified beta application URL has been connected. Version 0.3.0 was published on December 8, 2026; [official registry entry](https://registry.modelcontextprotocol.io/v0.1/servers/io.github.jslee1986%2Fmedia-preflight-mcp/versions/latest).
