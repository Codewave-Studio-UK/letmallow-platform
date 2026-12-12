# Renter and landlord journeys

12/12/2026 · LetMallow 0.1.0-alpha.9 · Codewave Studio

## Scope

Give both sides of the marketplace a direct route from the header. Keep the alpha free to enquire, limited to England and Wales, with staff review before publication. Retain the existing Sites audience, account service and database. No new supplier, external inference or tracking.

The active identity uses a house and heart symbol, violet actions, DM Sans and italic Newsreader. The two existing font licences are in `public/market/fonts`. The original AI-generated terrace illustration is decorative, supplied in three WebP sizes. Area and interior photographs retain their existing credits. Decorative photos never stand in for a property in a community advert.

## Acceptance

- Find a home applies an inclusive rent ceiling. Find tenants applies an inclusive minimum to wanted budgets. Both entry points remain visible on the small-screen landing pages.
- AI search suggests editable filters locally. A postcode district matches text supplied in the advert area. It does not calculate distance. Map pins are approximate and remain limited to supported areas.
- Saved searches and area favourites use the current browser. Returning from an advert preserves the result filters. Provider links make the external destination clear. Budgets must be set again there.
- Each advert has separate details, description and preview steps. Keep private evidence off the public preview. Drafts stay in memory during editing. On a sign-in redirect, session storage allows one recovery within 30 minutes. Consent must be given after sign-in. Publication still requires human review.
- The Netlify front end sends account actions to the canonical Sites origin. A stable release remains separate.

## Verification

- All 20 Node tests passed. Both the Sites production build and the portable Netlify build completed.
- Browser checks used desktop and 320, 390 and 820 CSS pixel preview frames. Checked AI suggestions, saving and reopening a search, saved areas, list and map switching, mobile filters, browser history, empty results, carrying criteria into a wanted advert, and property and wanted previews up to sign-in.
- The local preview used the existing migrations and three synthetic adverts. A Cardiff flat at £950 matched a £1,000 ceiling and disappeared at £900. An £850 minimum in Bristol returned the £900 wanted advert and excluded the £650 one. No test adverts were submitted to the live service.
- Live operations before release were limited to reading Sites metadata and confirming the D1 table names. Account isolation, contact consent, staff review and Stripe events used automated fixtures. No live sign-in, enquiry, payment, Neon connection, external provider availability check or Netlify deployment was performed.
