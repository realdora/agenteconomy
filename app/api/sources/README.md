# Dashboard source suggestions

The dashboard posts a source name to `https://agenteconomy.to/api/sources` for private review by the site owner. The public link, contact email and notes are optional. Empty fields are omitted from the email. The handler never fetches submitted links or updates any feeds.

## Before enabling delivery

1. Confirm the private review inbox with the owner. Use a dedicated sending key and an approved sender for suggestions. Keep monitoring credentials separate.
2. Set `SOURCE_INBOX`, `SOURCE_FROM` and `SOURCE_RESEND_KEY` in the website project's production environment only. Keep all three out of client code, logs, Git and preview builds.
3. Review the public submission rate limit at the hosting edge. The in-process guard allows five attempts per IP and 25 per instance in ten minutes. It resets on restart and cannot enforce a shared quota across instances.
4. Release the website endpoint before the dashboard. With approval, submit a test link from the production dashboard, verify one message in the intended inbox and check that the source link opens only on manual review. An HTTP 202 indicates provider acceptance. Confirm delivery separately.

## Local checks

Run `node --test scripts/sources.test.mjs` with Node 24. Tests replace the email transport with a local stub. The file export and preview dashboard validate drafts locally and never transmit them. The endpoint returns 503 outside production or if a mail setting is missing.
