# LetMallow 1.0.0-alpha.3 · Simulated administrator

13/12/2026 · Development only · [Chat 03 specification](../specs/009-demo-review/spec.md) · Base dev at ed251b9 · [Previous demo](demo-alpha-2.md)

## Try the review journey

1. Post a fictional property or wanted advert. Check the preview, submit and note the reference in **Sample accounts**. It should say **Pending review**. Search and enquiries exclude it.
2. Open **Simulated administrator** from that page, the menu or the footer. Expand the advert or use **Find by reference** with its full reference. The lookup searches both pending and published adverts across Alex and Sam.
3. Select **Check advert**. Check the price, wording and terms yourself. Dismiss the suggestions or leave the advert pending. Neither action changes its status.
4. Choose **Approve**. Check the title, reference and effect. Try cancelling first. Reopen, tick the confirmation and confirm. Choose **View in search**. Try an enquiry, then use **Published** to find the same advert and unpublish it.
5. Submit another advert. Choose **Disable assistance** and try rejecting it manually. Check the outcome in the relevant sample account. Withdrawal removes the record. **Reset demo** restores both profiles and all original examples.

## What changes

The app still owns one [local store](../public/market/demo-market.mjs) in the tab. The [dashboard](../public/market/review.mjs) reads copies of unexpired pending and published records, ten per page in insertion order, newest submissions first. It does not use the 500-advert search snapshot or the old hosted queue. Exact lookup works beyond the last visible page. Rejected and unpublished adverts stay in the sample account until withdrawal or reset. Unpublishing clears related enquiries, saved homes and comparison selection.

Confirmation checks the demo session, reference, original status, expiry and permitted action. Records cannot be edited or reopened. A stale decision refreshes the queue and makes no change. Reset rotates the session, including for examples whose references recur. Tab storage preserves decisions across reloads. Blocked storage limits changes to the current page lifetime.

The assistant's local review tool receives a projection containing structured terms and flags. It has no decision tool, staff identity, account permission or store handle. It never ranks people or verifies evidence. **Sources and checks** shows the build version from the page metadata and local card status. The reference field does not change the address or save the query. No hosted data, external models, provider checks, payments, real messages or deployments are involved. There are no new runtime dependencies or additional costs.

## Verification on 13/12/2026

Use the [reproduction commands](agent/README.md#reproduce-the-build). All data was synthetic. Chromium 158 ran on Linux with Playwright 1.62.0. The framework worker ran locally. The earlier authenticated service tests used isolated fixtures.

| Check | Observed result |
| --- | --- |
| Node 24.24.0 and pnpm 11.25.0 | 133 tests passed, none skipped. The 15 service and client tests also passed separately. Static and framework builds, TypeScript and ESLint passed. |
| Agent contracts | Both builds matched the source for the checked modules. Positive and negative schema fixtures and 24 generated responses passed. Task suggestions scored 94/100. Automatic routing stays off. |
| Both builds | Static at 320 CSS pixels and framework at 1,280. Renter and landlord searches, comparisons, undo, saves, enquiries, replies, preview and reset passed. Approved a property and a wanted advert into search. Verified cancellation, Escape, focus return, rejection, withdrawal, unpublishing and expiry while confirming. |
| Queue size | Reached the last page of 151 equal-time records. Found and unpublished the oldest of 151 and 501 by reference, then checked counts after reload on both builds. |
| Assistance and storage | Both builds passed manual approval at 320 pixels with storage blocked and assistance disabled. Reload removed the changes. With the build switch off, manual approval and search worked without requesting agent modules. |
| Targeted accessibility | axe-core 4.10.3 reported no violations in the tested assistant dialog, simulated dashboard with checks open and approval dialog on both builds. Static layout spot checks at 320, 390, 640, 768 and 1,280 pixels found no horizontal page overflow. |
| Request isolation | 2,222 browser requests on the final run. No marketplace requests, external traffic, unexpected writes, page errors, content policy violations or test markers in console output. No static proxy. Eight separate framework probes returned the expected 404 and demo response. |

An earlier rapid sequence of local probes returned a 503 on submit. A diagnostic run reported a worker restart mid-request and a subsequent read timed out. Spacing the probes by 350 ms produced 24 expected 404 responses in three rounds and eight in the final suite. The checks still require the exact response and never retry a write. No service code changed.

## Limits and recovery

The framework still reports an unclassified root route at build time. Its compiled home page worked. Virtual viewports and automated scans do not establish physical device, screen-reader or full WCAG 2.2 AA conformance. The public search snapshot still limits results to 500. Real staff access and evidence checks are outside the simulation. The older country and bills handover, map and language issues remain separate.

For local recovery, reset the tab. To remove this increment from development, revert its merge on a branch from dev and retest before a pull request. The previous build can discard a tab containing the new status values. No hosted rollback or migration is needed.
