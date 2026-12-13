# LetMallow 1.0.0-alpha.2 · Local marketplace

13/12/2026 · Chat 02 · Based on dev 146b392

**Problem.** Demonstrating a marketplace currently depends on live supply, authentication and which host the visitor opens. An enquiry could reach a real person.

**Story.** As a prospective studio client, I want to try both sides of a rental search in one tab, see what the other sample profile receives and start again without creating a real account.

**Inputs and outputs.** Use fictional homes and wanted adverts in England and Wales including islands. Renters filter, save, compare and enquire. Landlords filter by minimum budget. Both can switch sample profiles, reply using fixed choices and preview a fictional advert. Confirmed submissions get a local reference and pending status. They stay out of search. Do not rank people. Leave ordinary controls available with assistance off.

**Boundaries and edge cases**

- Use one versioned session-storage entry per tab. Ignore existing account, draft and saved data. Keep unsent drafts in memory. When storage is blocked, continue in memory, explain reload behaviour and never use a network fallback.
- Keep entered filters out of requests on reload. Reset only demo state, including drafts, messages, saved items, selection and assistance. Cancel leaves the session intact. Guard against stale history and invalid saved data.
- Serve local assets, keep example photos labelled and use existing design tokens. Remove provider search, account hand-offs, reporting destinations, payment and pricing surfaces. Official information links remain user-initiated. No hosted changes, new dependencies or spend.
- No administrator actions here. Later work covers simulated decisions, country and bills transfer, list/map matching, language parsing, the full accessibility pass and refactoring.

**Acceptance and done**

1. Two BS30 rooms at £850 and £900 a month include bills. Show a £50 comparison, narrow to £850 and undo. In Find tenants a Bristol minimum of £900 includes £900 and excludes £899. Exercise Welsh and island samples.
2. Save a home, area and search. Send an enquiry and reply via the other profile. Check both advert previews, pending isolation, withdrawal, reload, reset and denied storage.
3. Inspect actual browser requests on both local builds. Reject marketplace, identity, payment, third-party and unexpected write requests. Test the isolated legacy service with fixtures only.
4. Record the version, tests, limitations and handover. Integrate by pull request to dev only.
