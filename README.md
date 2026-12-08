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

The daily quota is 50 tool invocations per key, resets at midnight UTC, and is enforced by a conditional atomic SQL update. Discovery and health checks are not counted as tool invocations. Requests are limited to 32 KiB. Only approved keys are admitted. Billing is disabled; no automatic paid conversion. Revoke keys by setting `enabled=0`. Periodically remove old daily usage rows according to your retention policy. Free infrastructure quotas and authentication traffic still apply; configure operational abuse controls before public access. D1 counters have not been tested against a live account.

## REST example

```sh
curl -X POST "$BASE_URL/v1/tools/plan_production" \
  -H "Authorization: Bearer $BETA_KEY" \
  -H 'Content-Type: application/json' \
  --data @examples/plan.json
```

## MCP endpoint

POST `/mcp` with the beta bearer key and JSON-RPC. This prototype implements the legacy stateless HTTP subset for 2025-03-26, 2025-06-18 and 2025-11-25: initialize, ping, tools/list and tools/call. No SSE sessions, OAuth discovery or modern 2026-07-28 support are implemented. It has not been conformance-tested against an external MCP client. Install the official SDK and test modern and legacy clients before registry submission. Configure the client to provide its bearer key explicitly.

```sh
curl -X POST "$BASE_URL/mcp" \
  -H "Authorization: Bearer $BETA_KEY" \
  -H 'Content-Type: application/json' \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/list"}'
```

## Release status

Local prototype only. No live endpoint, registry listing, public repository, payment integration, automated source refresh, or validated commercial demand yet. Before beta launch, review all rule sources, run a live D1 quota test and independent MCP client smoke test, and configure monitoring and retention. All public project materials are in English.

## Live quota smoke test

After deployment and D1 initialization, set `BASE_URL` and `BETA_KEY` in your local environment. Use a dedicated fresh test key, never a customer's key. Run `node scripts/smoke-live.mjs`. The test consumes 50 calls, verifies that REST returns HTTP 429 on the next request, and checks that MCP returns a structured tool error after quota exhaustion. No credentials are printed. A successful run verifies the deployed endpoint, not full MCP conformance. Revoke the test key afterward.
