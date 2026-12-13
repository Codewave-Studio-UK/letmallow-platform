# LetMallow 1.0.0-alpha.2 · Local marketplace

13/12/2026 · Development only · [Chat 02 specification](../specs/008-local-demo/spec.md) · Base `dev` at `146b392`

A visitor can use both sides of the marketplace without an account. Alex is the sample renter and Sam is the sample landlord. The 14 starting adverts, prices, descriptions and messages are fictional. Existing photographs are editorial examples. None represents an advertised property.

## Trying the demo

1. Search for a room in BS30 up to £900 a month with bills included. Save the search and a home. Compare the two rooms, lower the ceiling to £850 with Ask LetMallow, then undo.
2. Open an advert and choose **Try an enquiry**. Send a preset question. In **Messages**, select the other sample profile, reply and switch back. Use **Find tenants** to try the opposite direction. A Bristol minimum of £900 excludes the £899 wanted advert.
3. Choose a property or wanted advert, use fictional details, preview it and confirm. The relevant sample account shows **Pending review** and a reference. Withdrawal removes the advert and associated local enquiries. Pending adverts cannot appear in search or receive enquiries. This increment stops before administrator decisions.
4. **Reset demo** restores the original examples. Cancelling leaves the session alone. A confirmed reset clears both profiles’ changes, saved items, draft text, assistance state and comparison selections. Disabling assistance remains effective until reload.

## Data and service boundaries

- Both outputs load [demo-market.mjs](../public/market/demo-market.mjs). The app owns one instance. Its `feed()` supplies a validated snapshot for ordinary and assisted browsing. `pending()` returns copies of the unexpired pending records. The profile switch has no live permissions.
- A single `letmallow-demo-v1` entry in session storage survives reload in the same tab. The site does not read or clear previous account, search or draft keys. If storage is unavailable, changes last until reload. Unsubmitted drafts and questions stay in memory. Do not enter real details.
- Applied filters are held in a browser history entry and are absent from the request URL. Reset changes the session identifier so old history cannot restore previous demo filters. This does not delete browser history. The early history handler only claims demo entries handled by the app.
- The static build has no marketplace proxy. The framework’s marketplace route returns 404 before any account or database lookup. Native form submissions are blocked. The old service, billing and transport tests continue to run in isolation. No live identities, adverts, proof links, paid plans, checkouts, email or feedback hand-offs are needed. Official information links remain explicit choices.
- No deployment, database operation on hosted data, provider check, migration or spend was part of these checks. Do not use this build as a replacement for a running marketplace service.

## Verification

Follow the [local commands](agent/README.md#reproduce-the-build). Use Node 24 and the frozen pnpm lockfile. The Chromium test starts the compiled framework worker and serves the static output on loopback. Browser requests to marketplace or identity routes, network data transports, third-party destinations and writes fail the test. The service probes run separately.

| Local check on 13/12/2026 | Result |
| --- | --- |
| Node 24.24.0, pnpm 11.25.0 | 128 tests passed with no skips, including isolated service tests. Both builds, TypeScript and ESLint passed. |
| Agent checks | The built modules matched, positive and negative schema examples passed and 24 generated responses validated. |
| Chromium 158 on Linux | Full renter and landlord journeys passed on the static build at 320 CSS pixels and the framework build at 1,280 CSS pixels. Both also passed blocked-storage checks at 320 pixels and ordinary search and editor checks with assistance disabled. |
| Request inspection | The final local run observed 1,533 browser requests. No marketplace requests, unexpected writes, external traffic, content policy violations or page errors occurred. Eight separate local API probes returned 404. The static output contained no proxy. |
| History regression | Back after reset initially triggered a framework page request. The early history handler fixed this. Back to results, Forward to details and Back after reset passed on both outputs. |

## Remaining work

The framework still reports an unclassified root route during compilation. Its compiled home page is exercised in Chromium. Virtual viewports do not establish physical Android, screen-reader or full accessibility conformance. The assistant’s held-out task precision remains 94/100. Automatic task selection stays off. The earlier Swansea handover, map matching and wording defects remain separate tasks. The comma-separated Bristol examples exercise the existing map format without changing its matching rules.

The next increment is the simulated administrator dashboard. Start from the app’s existing local store and the disconnected review presentation. Keep hosted permissions and services out of that workflow.
