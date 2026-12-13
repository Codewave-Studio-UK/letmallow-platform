# Operating Ask LetMallow

**Development update · 1.0.0-alpha.3** — Use the [demo walkthrough](../demo-alpha-3.md). Both builds simulate the marketplace and review in one tab. Use only fictional details. Review manually if assistance is unavailable. Reset restores both sample profiles and clears decisions. No identity or staff account is needed.

## Earlier operations at 1.0.0-alpha.1

The authenticated reviewer, reporting and account instructions below are historical. Keep those services disconnected.

[Build and code map](README.md) · [Verification and open gates](verification.md)

## Release decision on 13/12/2026

Keep `1.0.0-alpha.1` on the development branch. Use the two local builds with synthetic records for demonstrations. No production publication, database migration, model provider, additional spend or new scheduled process is part of this release. The product owner decides whether a later build can enter a pilot.

The owner approved the preview help topics and the backup email in [assistance.mjs](../../public/market/assistance.mjs). The owner chose **official lookups only** for area data. The staff panel shows the release version, source status and last public read for this tab. There is no central prompt log or usage dashboard.

## Review an advert

1. Use an individually authorised identity on the authenticated host. The current pilot supports one configured reviewer through the server-only `REVIEWER_EMAIL`. Never share credentials. Sign out on shared devices.
2. Open Your account → Review adverts. Refresh if returning from another task. The first 150 pending and live records follow server order. A full batch can omit records.
3. Open one row and select **Check advert**. Compare the fixed rent, terms, possible exclusions, contact requests and country against the original record. Check evidence separately, including authority, relevant registration, licensing, particulars and any exemptions. Distinguish a quotation from an actual restriction. An empty checklist proves nothing about suitability or legality.
4. Leave the advert pending if evidence is missing. Dismissing suggestions has no effect on status. To approve, reject or unpublish, select the action, verify the record and tick the empty confirmation box yourself.
5. On conflict use the refreshed queue. After a timeout establish the actual status before deciding again. If access is revoked, stop and recheck the identity and role. Never work around access controls with a local setting.

Triage [reports](https://tally.so/r/8NzzzY) and email separately. If the form fails, use **Email support** in the footer or assistant. The visitor chooses what to send. Opening a link files no case. Keep references and evidence in the authorised case system, outside GitHub. A reviewer handles any investigation or removal.

## Maintain help and sources

| Content in [cards.mjs](../../public/market/agent/cards.mjs) | Review and suppression at 00:00 UTC |
| --- | --- |
| Preview help v1, reviewed 13/12/2026 | Due 11/02/2027. Suppress from 13/03/2027 or earlier on policy change. |
| Bristol and Cardiff v1, reference month October 2026 | Figures disabled. Example publication date 18/11/2026, due 16/12/2026 and expiry 02/01/2027. These dates exercise the maintenance rules. The product displays links only. |

Check [Report Fraud](https://www.reportfraud.police.uk/rental-fraud/), the relevant marketplace flow and the monitored email before renewing help. Compare [Bristol](https://www.ons.gov.uk/visualisations/housingpriceslocal/E06000023/), [Cardiff](https://www.ons.gov.uk/visualisations/housingpriceslocal/W06000015/) and [ONS local statistics](https://www.ons.gov.uk/explore-local-statistics/) with the registered destinations. Record the responsible role, date, version, issue and outcome without user data.

For an incorrect topic, withdraw it from the registry or set `helpApproved` to false for all guidance. Rebuild both outputs. Confirm that expired, withdrawn and missing cards offer a handover. Restore only after review and regression tests. Never extend statistical expiry by changing the checked date. Publishing any numerical area card needs a new owner decision, verified geography, unit, period, revision, attribution and licence, plus an updated display and tests.

## Keep expenditure at £0

The runtime has no hosted inference path. Keep that restriction even when a provider offers introductory credits. Before any hosted preview, verify the team allowance, hard stop, no payment card requirement, no automatic purchases, no paid extras and private access. Separately verify the Sites entitlement and managed storage limits. Block real signed-in operations if that service ceases to qualify. A local fixture cannot authenticate an operator.

For Netlify, pause optional production releases at 75% of the shared allowance and hold non-essential work at 90%. The team was already beyond the second threshold on 13/12/2026. No LetMallow deploy was visible. No upload was made. At the cap allow the pause. Do not buy extra capacity or rely on a paused host to serve a fallback. Resume only with verified headroom and the intended [Deploy Preview](https://docs.netlify.com/deploy/deploy-types/deploy-previews/) configuration. Keep the public reader and signed-in writer separate.

## Disable, roll back and recover

1. For a wrong price, private disclosure, access error, harmful guidance or uncertain cost, stop using the affected feature. **Disable assistance** immediately clears assistance for the current tab until reload. Ordinary controls remain. This cannot disable other sessions.
2. For a global stop set `agentEnabled = false` in [assistance.mjs](../../public/market/assistance.mjs) on a branch from `dev`. Rebuild both outputs, run the [checks](README.md) and merge the reviewed change to `dev`. Check ordinary search, editor, help and manual moderation. Verify no agent module request on opening the page. No database rollback is required.
3. A commit alone cannot recall a served copy. For deployed hosts use approved release controls to restore a verified compatible build or deliver both disabled outputs. Confirm the served version after a fresh load. If builds are blocked, apply existing host access or pause controls. For private data or authority failures isolate the service and involve the responsible operator immediately.
4. Record only the time, version, affected capability, error code, containment and result in the engineering record. Handle sensitive evidence and any notification assessment privately. Add a reproducer, fix the defect and repeat permission, recovery and both build checks. The release owner approves restoration.

**Last local rehearsal, 13/12/2026.** The automated browser run served the disabled configuration on both built outputs. It opened ordinary search and the offer editor without loading agent modules. A separate run exercised Disable assistance after a stalled request. Both passed. Hosted rollback and live access controls remain unverified.
