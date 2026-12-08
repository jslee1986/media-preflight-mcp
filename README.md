# Media Preflight Beta — v0.3.0

An invitation-only, metadata-only production planning and delivery preflight prototype. Plan before spending, validate before delivering, and recover without blindly regenerating. This working name is not a cleared trademark.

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

POST `/mcp` with an invitation-only beta bearer key. The server implements a JSON-only, stateless HTTP tools subset for 2026-07-28 and retains the legacy initialize flow for 2025-03-26, 2025-06-18 and 2025-11-25. Modern requests do not require initialization. They require matching routing headers and per-request metadata. No OAuth discovery, server-initiated notifications or SSE streaming is provided.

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

The invitation-only V0.3 beta is deployed. Live REST calls, legacy MCP calls for all three tools, and the D1 daily quota were verified on December 8, 2026. Modern protocol support is a required launch gate; do not claim full protocol conformance until independent client interoperability tests pass. Public trial access, directory listing, payment integration, automated source refresh and validated commercial demand are not yet available.

- [ ] Modern 2026-07-28 discovery and tool calls verified on the live endpoint.
- [ ] Independent modern and legacy MCP client interoperability verified.
- [ ] Public trial access with bounded per-client and aggregate quotas verified.
- [ ] Registry submission and beta feedback collection.

All public project materials are in English.

## Live quota smoke test

After deployment and D1 initialization, set `BASE_URL` and `BETA_KEY` in your local environment. Use a dedicated fresh test key, never a customer's key. Run `node scripts/smoke-live.mjs`. The test consumes 50 calls, verifies that REST returns HTTP 429 on the next request, and checks that MCP returns a structured tool error after quota exhaustion. No credentials are printed. A successful run verifies the deployed endpoint, not full MCP conformance. Revoke the test key afterward.
