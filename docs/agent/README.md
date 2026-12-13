# Ask LetMallow · 1.0.0-alpha.3

**Development preview · 13/12/2026**

[Checks and launch gates](verification.md) · [Operations and rollback](operations.md) · [46 original scenarios](../../tests/agent/acceptance.json) · [Pull request 18](https://github.com/Codewave-Studio-UK/letmallow-platform/pull/18)

The [simulated administrator](../demo-alpha-3.md) builds on the [local demo](../demo-alpha-2.md) at `ed251b9`. Document version 0.1.0 and local contract version 1 are independent of the app version. The agent uses a local language classifier, explicit rules and grounded templates. It has no model account, network inference, database tables, background jobs, analytics or billing fallback. No new runtime packages are required.

## Reproduce the build

Run from a clean checkout on Linux with Node 24 (tested on 24.24.0), pnpm 11.25.0 and Python 3.12 for extended checks. Node tests and the static build run without installing the framework. Use an isolated working tree so the installer's machine-specific pnpm store settings stay local.

```sh
git switch dev
node --test tests/*.test.mjs
node scripts/build-netlify.mjs
npm run install:ci
node scripts/run-framework.mjs build
node_modules/.bin/tsc --noEmit
npm run lint
node scripts/agent-eval.mjs --test
node scripts/agent-check.mjs
```

For browser and JSON Schema checks, use a disposable Python environment. The browser script starts the compiled worker and serves the static output on loopback ports 8790 and 8091. It exercises the built-in examples, rejects marketplace and external requests from the browser and closes the test servers. Separate loopback probes check that the framework service is disabled. Do not use real accounts. Use the committed Node suite for the database and server permission checks.

```sh
python3 -m venv /tmp/letmallow-qa
. /tmp/letmallow-qa/bin/activate
python -m pip install playwright==1.62.0 jsonschema==4.26.0
python -m playwright install chromium
python tests/agent/validate.py
python tests/agent/browser.py
```

If the Chromium browser already exists, set `CHROMIUM` to its executable and skip the browser download. Set `AXE_JS` to a local copy of axe-core 4.10.3's `axe.min.js` to run the additional dialog and dashboard scans. These optional tools stay outside the web bundle. `npm run start` runs the compiled demo worker locally. Test fixtures never seed a public marketplace.

## First journeys to try

1. Open **Ask LetMallow** from the home page or navigation menu. Search for “Room in BS30 up to £900 a month with bills included”. Check the proposed filters and select Search. For the sample browser data, the £850 and £900 rooms qualify.
2. Reopen the assistant. Enter “Make that £850”. Confirm the monthly amount, apply, then undo. Save a search and reopen it under Saved. Applying filters uses ordinary history. Asking a question never saves it.
3. Select two or three offers and choose Compare selected. The linked columns show rent and bills. Only the rent difference is calculated. A missing availability or access claim stays unknown.
4. Select Draft and choose an offer or wanted advert. Enter general area, nation, type, monthly amount and bills in the normal editor. On Description, choose Draft a description. Accept title and body separately. Cancel leaves both intact. Submit fictional details on either build. The advert stays pending in the sample account.
5. Choose Help. Reporting and live support are unavailable in this demo. Area info offers official ONS lookups only.
6. Use Messages to switch sample profiles. Reset demo clears the local changes for both profiles. Open **Simulated administrator** to review either profile’s adverts, including with assistance off.

## Code map

| Module under `public/market/` | Responsibility |
| --- | --- |
| `app.mjs`, `shell.mjs` | Both hosts share routes, in-tab history, profiles, enquiries and the demo editor. |
| `demo-market.mjs` | One tab owns the fictional records. Separate search and review views read them. Only a confirmed visitor decision changes review status. |
| `history.js` | Restores demo navigation before the framework can request a new page. |
| `agent/render.mjs` | Loads on demand. Presents a native dialog, task buttons, editable proposal, clarification, opt-in, comparison, help and explicit handovers. |
| `agent/controller.mjs` | Holds tab state, turn number, one undo, provisional filters and idle expiry. Rechecks output against selected rows, requested bounds, form projection or reviewed source. |
| `agent/interpret.mjs`, `price.mjs`, `model.mjs` | Process at most 500 Unicode code points. Safety and exclusion rules run first. The classifier suggests a task. Money uses integer pence and exact weekly comparisons. |
| `smart-search.mjs` | Original type examples and local classifier. The former permissive parser has been retired. |
| `locations.mjs`, `domain.mjs`, `snapshot.mjs` | Shared area aliases, district and nation checks, mode, price and bills matching, public feed validation and expiry. |
| `agent/policy.mjs`, `agent/tools.mjs` | Closed plan shape, permitted surface, selected input and action lists. Each turn invokes at most one pure tool. Fallback links are user choices. |
| `agent/cards.mjs` | Versioned help, maintenance dates and approved HTTPS destinations. Contains no sample rent amounts. |
| `advert-editor.mjs`, `draft-review.mjs` | The form owns original text until submission or reload. Its projection omits evidence, title, body, authority and identity. |
| `review.mjs` | Local queue, lookup, optional checks and confirmation. Reads the build version from the shared page metadata. |

## Contracts and data flow

**No chat API.** The local request has `version, turn, tool, args`. The response has `version, turn, status, tool, facts, sourceIds, reasonCodes, next`. See the [request](../../tests/agent/plan.schema.json) and [response](../../tests/agent/result.schema.json) schemas and positive and negative examples. The schema checks shape. The host verifies intent and role. A reason or next action has no execution authority.

| Tool | Input and evidence |
| --- | --- |
| search | Homes use an inclusive maximum. Tenants use an inclusive minimum and wanted records only. Confirmed filters return matching current IDs and feed scope. |
| compare | Two or three selected public offer IDs, rechecked against the same fresh feed. Never compare wanted adverts. |
| draft | The current form's kind, nation, general area, rent and bills. Review and accept a new title or body in the host. |
| help / area | Approved topics or official ONS lookups. Disabled or expired data cannot provide a figure. |
| review / sources | The demo uses its own local review surface without identity or permissions. The original reviewer surface still requires authorisation. Checks return issue codes, jurisdictional prompts and card health. No scores, proof links or commands. |

## Previous hosted service at 1.0.0-alpha.1

The following contract is historical. See [current demo boundaries](../demo-alpha-3.md).

**Public read.** `GET /api/homes` returns `{ads, serverNow, truncated}` with server time in Unix seconds. One query orders by creation descending then ID ascending. Row 501 indicates truncation. Existing clients can still read `ads`. A legacy response without metadata gets a limited-scope label. The host advances expiry using elapsed monotonic time, refreshes on demand after 60 seconds, and coalesces simultaneous reads. Failed or malformed snapshots hide facts and show retry. There is no polling. Only this path is proxied on Netlify.

**Authenticated reads and writes.** Sites supplies identity. `GET /api/session` controls presentation. `GET /api/queue` independently requires the configured reviewer and returns up to 150 records. The host rechecks before a staff check or decision. `POST /api/moderate` separately enforces reviewer, expected status and expiry. A conflict reloads the queue and an unknown outcome is never retried automatically. Existing `submit`, `enquire`, `answer`, `withdraw` and `erase` remain ordinary host actions. No model or prompt can invoke them.

**Persistence.** The writer remains the existing marketplace database. No schema change, Neon cutover, billing change or API key is required. Saved search URLs contain confirmed ordinary fields, including bills and country, and only an outward district. The existing one-use 30-minute sign-in draft is separate. The agent keeps no transcript. Start again, sign-out, role change, page exit and 15 minutes idle clear its transient state. They do not erase user-saved searches or browser history.
