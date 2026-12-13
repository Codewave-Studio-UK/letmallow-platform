# Verification record · 1.0.0-alpha.1

**13/12/2026 · Development preview only**

[Reproduce the checks](README.md) · [Operations](operations.md) · [PR 18](https://github.com/Codewave-Studio-UK/letmallow-platform/pull/18)

## What changed

The previous app was `0.1.0-alpha.10` at `70b0cb5`. This increment replaces the old search parser and direct draft insertion with a single local controller. It adds source checks, comparison, support, a staff checklist and a reliable public feed boundary. The host retains all writes and existing human review. Contract and policy revision 1 follow the supplied LetMallow Agent MVP specification v0.1.0, documents 01–08. The owner narrowed R05 to official links and authorised the preview help topics.

The engineering checks used invented adverts, identities and phrases. Live evidence is limited to inspecting source pages, the GitHub repository and the provider dashboard. No user data, live sign-in, production writes, support submissions or hosted pilot were needed for these checks.

## How to repeat the evidence

Start with the commands in the [developer guide](README.md). GitHub's Alpha checks run the Node suite and static build. Run the framework, schema, browser, classifier and timing checks separately. Keep tracking a failure after a fix, including checks where the correct outcome is to ask, refuse or hand over.

| Test | Observed on this revision |
| --- | --- |
| `node --test tests/*.test.mjs` | 121 passed, zero failed or skipped. Covers existing marketplace behaviours, API permissions with in-memory SQLite, UI markup and new agent cases. |
| `python tests/agent/validate.py` | Draft 2020-12 accepted 8 valid plans and 13 valid results, rejected 12 invalid plans and 6 invalid results, and checked 24 generated responses. |
| Static and framework builds, TypeScript and ESLint | Both builds completed. Type checking and lint exited successfully. The framework reported a route classification warning. Both outputs contained identical agent modules and adapters. |
| `node scripts/agent-check.mjs` | 29,509 bytes summed over separately gzipped agent and adapter files, below 100 KiB. Ordered input SHA-256 `05962f0e6721903437f545093ada266f2ce0ffae664a43eb5e0a50ac9bf749a3`. This excludes the rest of the app and transport overhead. |
| Same timing run | Linux, Node 24.24.0, 500 eligible rooms, one first turn then 100 warm searches. First turn 33.01 ms, 95th sorted sample 130.56 ms, peak process RSS 54,340 KiB. The first turn excludes module download. The server result cannot establish mobile performance. |

The browser checks use Playwright 1.62.0 with local Chromium from @sparticuz/chromium 143.0.4 and axe-core 4.10.3. Static pages run at 320 CSS pixels with the generated response headers. The compiled worker runs at 1280 CSS pixels. Browser marketplace responses are intercepted, so passing the worker journey does not prove remote authentication. Both browser journeys and both local rollback rehearsals passed. No page errors, content policy violations or external traffic were observed. The opening dialog scan found no violations and covers WCAG A and AA rules through 2.2 supported by axe. It cannot certify accessibility.

## Acceptance evidence by user journey

The [46 supplied scenarios](../../tests/agent/acceptance.json) are the review checklist. The table maps evidence to them. Several require a real device or a person before sign-off.

| Scenarios | Evidence and limits |
| --- | --- |
| R01 · T01–T16 | [Search](../../tests/agent-search.test.mjs), [regressions](../../tests/agent-regression.test.mjs), [feed](../../tests/alpha.test.mjs) and [browser](../../tests/agent/browser.py). Six baseline probes, 104 strict/inclusive and weekly/monthly combinations at three adjoining values each, bills, aliases, islands, BS3 versus BS30, mode reset, 500 versus 501, clarification, edit, undo and late response after reset. |
| R02 · T17–T20 | [Tool checks](../../tests/agent-tools.test.mjs) recalculate all ten facts in each of 20 comparison sets. Tampering, expiry from three to two and two to one, mismatched selection, wanted rows and applicant rankings are challenged. Chromium checks both advert links and the monthly rent gap. |
| R03 · T21–T24 | Both draft projections, private proof omission, missing terms and [one-use recovery](../../tests/rental-journeys.test.mjs). Browser checks cancellation and accepting the wanted body without replacing the title or submitting. A real sign-in round trip remains open. |
| R04 · T25–T28 | Payment warnings, reporting a quotation, human support from search and account guidance. A fixed email remains available even without a form response. The browser checks the address and makes no external request. Delivery and active monitoring need an operator check. |
| R05 · T29–T32 | Only isolated fixtures grant numerical approval. Tests cover valid evidence immediately before expiry, expiry at the cut-off, missing licence, wrong unit, source and country. Both interfaces expose official lookups only. |
| R06 · T33–T37 | Service tests check anonymous, ordinary and revoked identities, duplicate decisions, a single lost acknowledgement and unpublish against actual synthetic database state. Browser tests check separate human confirmation, proof omission, revocation, queue refresh and conflict handling. |
| R07 · T38–T46 | Paired searches, refusal to filter people, instruction-like text, missing model, no initial model load, blocked browser storage, keyboard opening and focus return, stalled public read with a four-second assertion, tab reset and disabled assistance. No model credentials, traffic or additional storage. No provider allowance was deliberately exhausted. Live sign-out and assistive technology remain open. |

Failures found and fixed include incorrect negative type selection, rounding weekly limits in the wrong direction, stale reads arriving after reset, losing bills and rent when answering a place clarification, and treating a request for human help as a missing filter. The Node suite retains explicit cases for the underlying constraints. The browser suite exercises recovery against the built UI.

## Routing decision

The [classifier](../../public/market/agent/model.mjs) uses 30 synthetic examples per task, word unigrams and bigrams, equal priors and add-one smoothing. Fewer than two known features cause an abstention. The development split has ten examples per task and ten unrelated prompts. The lowest qualifying margin was zero, with 50 correct suggestions in 51 routed and 100% coverage of clear requests. Scores are margins, never probabilities.

The [held-out set](../../tests/agent/unseen.mjs) was committed before the model. The following results are from `node scripts/agent-eval.mjs --test`. Precision divides correct guesses by all guesses for that task. Coverage counts requests of the true task with any guess. A wrong guess increases coverage without increasing correct answers.

| Task | Correct / predicted | Precision | Coverage |
| --- | ---: | ---: | ---: |
| Search | 20 / 21 | 95.24% | 20 / 20 |
| Compare | 18 / 19 | 94.74% | 20 / 20 |
| Draft | 18 / 18 | 100% | 20 / 20 |
| Help | 19 / 22 | 86.36% | 20 / 20 |
| Area | 19 / 20 | 95% | 20 / 20 |
| Overall | 94 / 100 | 94% | 100 / 100 |

**Automatic classification stays off.** Coverage exceeded 85% but precision missed 95%. The model can suggest a task. Explicit task controls, current page context and fixed safety and help rules determine the action. Opt-in application of clear search filters is a separate decision. All 30 ambiguity probes blocked auto-apply and 20 critical probes produced the expected safety, reporting or refusal outcome. These authored checks cannot demonstrate independent authorship or performance on real requests.

## Remaining gates and how to close them

1. **Engineering** — Freeze fresh, independently authored paraphrase families before any further model work. Keep the original run as regression evidence. Require both routing thresholds and zero critical or confirmed-constraint violations before changing automatic routing.
2. **Device and accessibility** — Reproduce the timing exercise in the target browser on a representative lower-end Android handset. Record device, browser, cold start, transferred bytes, memory and 95th warm turn, with a 250 ms limit. Repeat with constrained connectivity and blocked storage. Test keyboard-only completion at 320 CSS pixels, zoom, live updates and screen-reader focus against [WCAG 2.2](https://www.w3.org/TR/WCAG22/) and the [dialog pattern](https://www.w3.org/WAI/ARIA/apg/patterns/dialog-modal/).
3. **Operator** — Verify the [capacity controls and rollback](operations.md) on each actual host. In an authorised preview, test ordinary and staff sessions, sign-out, back navigation, role revocation, a stale decision, user-initiated submission, a free enquiry and both support routes. Use synthetic records and confirm actual service state. Do not submit reports to an unattended inbox.
4. **Privacy, security and fair access** — Record the controller, notice, purposes, recipients, lawful bases, device storage, log retention, transfers and rights procedures. Screen for an impact assessment and complete it if required. Check shared devices, child access, sensitive disclosures, accessibility, safety, moderation, hosting and both countries' housing rules with the responsible reviewers. No legal sign-off is implied.
5. **Moderated trial** — After the pre-pilot checks, measure 12 searches including both nations, a Welsh alias, an island and a zero-result case. Require at least 10 unaided within two minutes and no broken constraints. Count advert opens separately from provider handovers. Require all four drafts (two of each kind) and four staff tasks to reach an accurate preview or manual decision point with no unwanted change. Record synthetic IDs, build, elapsed time, intended task, actual result and state change only. Obtain a separate owner release decision.
