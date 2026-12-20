# AgentEconomy assistant distribution drafts

Nothing in this directory publishes an app. The public support contact for all four drafts is dora@dorajiang.com. Ask the owner before pushing or submitting. Verify each listing separately after the service, terms and privacy pages are live.

## Files and review

- For [OpenAI](https://developers.openai.com/plugins/deploy/submission), review the developer profile, domain, tool annotations, example answers and icon. From `distribution/openai/` run `zip -X ../agenteconomy-draft.zip plugin.json mcp.json assets/icon.png` with a fresh output name. Keep the two JSON files at the archive root. The [OpenAI package guide](https://developers.openai.com/plugins/build/plugins) requires the server extension `com.openai.auth.type = none`. The [generic schema](https://agent-plugins.org/schemas/1.0.0/mcp.schema.json) rejects this extension. Use the independent portable `distribution/mcp.json` for standard clients. Check the extended package in the platform validator before submission.
- `claude-review.json` and `google-review.json` are field notes for account owners. Copy the reviewed values into the relevant portals. The shared icon lives in `openai/assets/icon.png`. The [Claude directory policy](https://support.claude.com/en/articles/13145358-anthropic-software-directory-policy) usually excludes cryptocurrency software. Disclose the public token statistics and absence of transactional functions. A working private connection does not imply directory eligibility.
- For [Google](https://developers.google.com/connected-apps/gpc/prerequisites), use the owner or administrator account. Confirm an appropriate [category](https://developers.google.com/connected-apps/gpc/perform-the-steps) before creating the entry. It cannot be edited later. Leave it empty if none fits. Keep the [account and region restrictions](https://support.google.com/gemini/answer/17209137?hl=en) visible on the setup page.
- For the [MCP Registry](https://modelcontextprotocol.io/registry/authentication), use the root `server.json`. Check the namespace and published versions, authenticate the domain and validate the final version again before registration. Its untagged URL also serves general clients.

## Domain verification

For OpenAI, set `AE_OPENAI_APPS_PUBLIC_CHALLENGE` in the website production environment to the public challenge from the active draft. Check that `/.well-known/openai-apps-challenge` serves only that value as plain text with no newline or redirect. Confirm domain ownership in the portal before running tool discovery. The package version can advance independently of the MCP server version.

Only after approval, set `AE_GOOGLE_CONNECTED_PUBLIC_CHALLENGE` to the Google public challenge JSON including its verification_tokens array. Set `AE_MCP_REGISTRY_PUBLIC_KEY` to the base64-encoded public Ed25519 key. Never send or store a private signing key in the site. Check the HTTPS responses at `/.well-known/google-connected-apps` and `/.well-known/mcp-registry-auth` against the requested proofs. Each route returns 404 without valid configuration. Remove a public proof only after checking whether its provider still needs it.

## Acceptance

Test the production HTTPS address in each actual client after owner approval. Check discovery, no-login access, a dated statistic and a sourced monthly report. Confirm whether the platform retains the setup query string. A missing tag must remain unknown. Check the terms, privacy, homepage and support links. Confirm the public contact and review the service notes again before submission. The private usage report and its separate opt-in counter are documented in the dashboard repository under `ops/assistant-usage/`.
