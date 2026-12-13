# LetMallow 1.0.0-alpha.3 · Simulated administrator

13/12/2026 · Chat 03 · Base dev ed251b9

**Problem.** A visitor can submit a fictional advert but cannot finish the review journey. The earlier staff queue also omitted older adverts after 150 results.

**Story.** As a prospective studio client, I want to submit a home or wanted advert, inspect it as a simulated administrator, decide whether to show it in demo search and see the result from either sample profile.

**Inputs and outputs.** Use the existing tab's records, an optional exact reference and a visitor's explicit confirmation. Show unexpired pending and published adverts in stable pages across both profiles. Optional local checks highlight points to inspect. They cannot make a decision, score people or send any text. Show the result in the sample account. Only published records can appear in search or receive enquiries.

**Rules and edge cases**

- Pending can become published or rejected. Published can become unpublished. Remove related enquiries and saved homes when unpublishing. Keep the outcome in the account until withdrawal or reset. Withdrawal removes the record and related items.
- Show the selected advert and proposed effect before confirmation. Require an initially unticked box. Cancelling, dismissing checks, stale state, expiry, withdrawal or a change of session must never execute a decision. Refresh after conflicts without retrying.
- Keep the simulation separate from identity, staff permissions and services. Preserve tab reload and memory fallback, labelled examples, existing styling, British English and England and Wales including islands. Target WCAG 2.2 AA. No new spend or runtime dependencies.
- Keep the prior search, map and language behaviour. Defer country conflict checks, the wider accessibility pass and refactoring.

**Acceptance and done**

1. Submit, find by reference, check, cancel and approve manually. Verify search visibility, rejection, unpublishing, withdrawal, stale confirmation and reset. Repeat manual decisions with assistance unavailable.
2. Reach and unpublish the oldest of 151 published records with equal creation times. Check 501 independently of the 500-advert search limit. Never truncate the review queue to a feed.
3. Exercise both local builds in Chromium with fictional inputs, inspect actual requests and test blocked storage. Preserve renter and landlord journeys and the isolated service suite. Run type checks and lint.
4. Record the version, verification, limits and next step. Integrate via pull request into dev only. No deployment or hosted data change.
