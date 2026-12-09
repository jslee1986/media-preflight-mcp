# Media Preflight Beta

**Check video delivery specs before spending credits on rendering.**

Media Preflight is a metadata-only MCP tool for AI video and stock footage workflows. Check requested output specs, compare production candidates and decide whether to proceed before calling your renderer.

## Try it free

Connect a remote Streamable HTTP MCP client to:

`https://media-preflight-beta.dlwnstkd11.workers.dev/trial/mcp`

No API key required. Start with `plan_production` or `validate_and_fix`.

- [Import the four-node n8n workflow example](examples/n8n-preflight.json)
- [Apply for free extended beta access](https://docs.google.com/forms/d/e/1FAIpQLSeXjIO2c8Da6andZg1PdJQCWTm6FqUxAdOO7GUU3ynOjZRofQ/viewform)
- [Share feedback or ask a question](https://github.com/jslee1986/media-preflight-mcp/issues/1)

## What it does

- Check supported delivery requirements before rendering.
- Compare up to 20 caller-supplied production candidates using your own cost estimates.
- Return limited FFmpeg repair suggestions and recovery guidance without executing commands or modifying files.

The n8n example uses a conditional rendering gate. Connect a renderer only to the TRUE output and revalidate actual output before delivery. The example JSON has been reviewed; full execution in a real n8n environment has not been independently verified.

## Free beta access

| Access | Limits |
| --- | --- |
| Public trial | Up to 10 admitted calls per IP per UTC day; first two full-feature, remaining eight basic. Edge throttling and shared capacity limits apply. |
| Extended beta | Free by approval; 50 full-feature tool invocations per key per UTC day. |
| Proposed Pro | $9.99/month under evaluation; not available for purchase. Paid quotas and subscription access management are not implemented. |

Beta applications ask for an email address and use case. Access is not automatic. No payment is requested.

## MCP tools

- `plan_production`: filters known commercial eligibility failures and compares caller-supplied candidates for minimum-cost coverage of destinations with PASS results. Unknown requirements remain conditional. Costs are integer USD cents.
- `validate_and_fix`: checks scoped metadata and optional normalized overlay/exclusion rectangles. Returns non-executed FFmpeg argument arrays for limited container and codec failures.
- `explain_error`: maps allowlisted endpoint-specific errors to recovery guidance without retrying or echoing error bodies.

## Scope and limitations

Rule snapshot: 2026-12-08.1. Sources were checked on December 8, 2026. See `src/engine.mjs` for source URLs and exact checks. This is a partial validator, not an upload acceptance, legal rights, commercial licensing or account safety guarantee. YouTube checks Shorts classification only. TikTok has a conservative default duration ceiling; supply the actual creator limit where available. Instagram checks a documented subset and explicitly leaves remaining requirements unknown. Adobe Stock checks listed metadata and declared rights/disclosure; other resolutions and moderation requirements need review. Shutterstock has an AI eligibility check, not a complete media validator. Overlay geometry must be supplied by the caller; no verified platform UI masks are bundled. No platform API calls are made. No live rule refresh or provider capability database is included.

PASS refers only to the implemented checks. UNKNOWN is not a pass. Actual output metadata must be rechecked after rendering. Costs are caller-supplied counterfactual estimates for an equivalent delivery scope, not actual realized savings. Repeated estimates must not be aggregated. No provider pricing or customer savings are inferred. The service does not collect request bodies or store media; avoid submitting credentials or signed URLs. Platform-level operational metadata may be retained by the infrastructure provider. FFmpeg conversions can lose quality, metadata and streams; review arguments, preserve source files, and validate output locally.

## Verification and compatibility

Version 0.3.0 is published in the [official MCP Registry](https://registry.modelcontextprotocol.io/v0.1/servers/io.github.jslee1986%2Fmedia-preflight-mcp/versions/latest).

- [Official MCP Inspector v2.17.0 check](https://github.com/jslee1986/media-preflight-mcp/actions/runs/48019411623): modern and legacy tool discovery and modern tool invocation passed on December 8, 2026.
- [Repository test run](https://github.com/jslee1986/media-preflight-mcp/actions/runs/48035224994): passed.
- Live authenticated beta quota and public trial feature transition and daily rejection were verified on December 8, 2026. Aggregate quota testing used isolated SQLite state, not production exhaustion.
- Full protocol conformance, real n8n workflow execution and commercial demand remain unverified.

The authenticated endpoint implements a JSON-only, stateless HTTP tools subset for 2026-07-28 and legacy initialization for 2025-03-26, 2025-06-18 and 2025-11-25. No OAuth discovery, SSE streaming or server-initiated notifications. See the [transport specification](https://modelcontextprotocol.io/specification/2026-07-28/basic/transports/streamable-http).

## Local tests

Node.js 22 or later. No dependencies required for the engine and tests.

```sh
npm test
```

## Feedback

If you use AI video generation or n8n, we'd like to hear whether pre-render validation fits your workflow. Please share your use case in the [beta feedback thread](https://github.com/jslee1986/media-preflight-mcp/issues/1). Do not include credentials, private media or signed URLs.

Media Preflight is a working name, not a cleared trademark.
