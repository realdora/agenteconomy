# Learn editorial workflow

## Weekly desk review

Use the questions readers actually ask, the existing commerce disclosure file and feedback from source submissions. If an existing guide answers the same question, improve that guide. A separate URL should answer a distinct question with a specific example. Keep the protocol and Stats pages as the home for changing figures.

From the website directory, run `npm run learn:review`. For a full comparison, use a local copy of the public dashboard feed and write the private review page outside the website.

```sh
npm run learn:review -- --feed=../dash/dashboard/dist/commerce-disclosures.json --html=../Learn-review.html
node --test scripts/learn.test.mjs
```

The check reads files locally. Without a feed it explicitly skips the disclosure comparison. Use `--as-of=2027-01-13` to simulate a later review. It reports deadlines within seven days, overdue articles, and new, changed or absent disclosures. Missing entries warrant investigation. The check cannot detect edits on a publisher’s website until the saved feed reflects them. Visit the original pages, check scope, dates, population and units, and document any correction. The script does not change content, run a collector or block publication of data.

## Updating or writing a guide

1. Edit one entry in `learn.json`. To add a guide, copy the nearest entry and use a unique, permanent lowercase id. Keep existing ids stable. The index, search, topic filters, routes, metadata, citation, sitemap and llms.txt derive from these records.
2. Write the question as the title and answer it immediately. Give one worked example and a boundary on what the metric can show. Keep historical numbers tied to a dated source. A source should be an HTTPS primary reference or a working site path.
3. Choose a metric from agents, x402, ucp or listings. Match the article's subject. The metric panel uses the existing feed and observation date. On a missing reading it shows unavailable. Never substitute zero. For new metrics add an explicit reader in Metric.tsx and extend the review schema. The site uses its usual one-hour cache policy. The paired preview uses staged data.
4. Choose artwork from identity, loop, bag, wave, globe or layers. Each section is a heading and a paragraph. Supply one quiz with distinct choices, the zero-based answer index, and a reason. Check all choices in the preview.
5. Review fast-changing protocols, methods and adoption claims every 30 days, stable definitions every 90 days. Check earlier if an underlying definition changes. Set reviewed to the actual editorial check date only. A feed update alone leaves it untouched.
6. Run the review and tests. Verify the article with the source links, citation, dashboard destination and mobile layout. When a release changes the site, update What's new on both hosts with a shared release id. Keep Support the creator first. Follow the normal approval process for publishing.

## Original research

The December 2026 checkout study uses the seven records in `checkout-2026-12.json`. Its group and observed fields are editorial judgments. Each announcement has one group. An empty value is permitted for a qualitative claim. The sample, public CSV, conclusions, source links and publication date form one edition. Do not silently add announcements from the latest feed. For a correction, keep the old evidence recoverable and show a dated correction with the reason. Update text, conclusions, metadata, checks and export together. A larger new sample deserves its own dated study.

The 14 December Bazaar counts are a bounded extract of the existing x402Services data in `public/learn/bazaar-2026-12-14.json`. It keeps the worked example reproducible when the live directory changes. No credentials or raw client records belong in these files.

## Monthly planning

Check search queries, referrers, citations and visits from guides to the dashboard. Pick one useful unanswered question or a new primary-source finding. Avoid creating similar pages for keyword variants. Track factual corrections separately from new research. No scheduled tasks, paid tools or automated writing are required by this workflow.

## Cloud review

The companion dashboard branch owns the Learn editorial workflow. Once both releases are approved, the default branch reads the published website branch, runs this review and produces a weekly editorial brief in GitHub Actions. A branch run pairs the two feature branches for verification. A separate fallback slot handles a missed check. The workflow never needs a laptop, a Dune key or write permission. It does not publish articles.

Review the brief for material changes before drafting. An official release is a lead to verify against the specification. A traffic change needs a period and denominator. For each proposal, record the reader's question, the primary evidence, what remains unknown, the most relevant existing page and the decision to update, write or defer. Compare proposals with existing guides and Stats pages before adding a URL. Never put private search queries, account exports, reader details or email submissions in a public job summary or artifact.
