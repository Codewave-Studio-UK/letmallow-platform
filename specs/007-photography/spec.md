# Homepage photography

12/12/2026 · LetMallow 0.1.0-alpha.10 · Codewave Studio

## Scope

Replace the illustrated street on both landing pages with high-definition interior photography. Keep the navigation, search options and editorial imagery distinct from the details in each property advert. See the [photography credits](../../docs/research/interiors.md).

## Acceptance

- Renters see the daylight lounge. Landlords see the double bedroom. Each page uses a different photo in its property advert prompt.
- Serve the 1,280 × 853 and 640 × 426 WebP files from the site. Let the browser choose the size for the viewport and screen density. Preserve the original proportions.
- Keep headings and controls legible on the warm neutral background. Place the photograph below the search fields on phones and beside the headline on larger screens.
- Leave the logo, interface icons and map in vector format. Use genuine, authorised property photography in listings.

## Verification

Checked both journeys in a desktop browser and in 320, 390, 735 and 840 pixel preview frames. Confirmed the narrow preview selected the smaller WebP. All 21 Node tests and the Sites and Netlify builds passed. The tests use synthetic fixtures for service behaviour. No live provider, account, payment or database changes were needed for this work.
