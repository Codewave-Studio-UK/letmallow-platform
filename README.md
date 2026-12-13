# LetMallow

A Codewave Studio demonstration of a residential rental marketplace for England and Wales, including islands. The development build uses fictional homes, wanted adverts, profiles and messages. Photographs are examples. Use synthetic inputs only.

## Local marketplace · 1.0.0-alpha.3

Read the [local marketplace specification](specs/008-local-demo/spec.md), [simulated administrator specification](specs/009-demo-review/spec.md), [release checks](docs/demo-alpha-3.md) and [Ask LetMallow guide](docs/agent/README.md). This development build is separate from any previously published Alpha. The [original product specification](docs/alpha-specification.md) and earlier hosted-service evidence describe the previous scope.

Try two rooms in BS30 at up to £900 a month, bills included. Compare them, change the ceiling to £850 and undo. Try an enquiry as Alex and switch to Sam in Messages to reply. Under **Find tenants**, search Bristol from £900. Preview either advert type and submit it for local review. The sample account shows the reference and pending status.

Open **Simulated administrator** from Sample accounts, the menu or the footer. Choose a pending advert or enter its full reference. Try **Check advert**, then decide manually. Choose **Approve**, tick the confirmation and confirm. **View in search** opens the relevant demo results. Return to **Published** to unpublish it. Rejected and unpublished adverts stay in the relevant sample account until withdrawn or reset.

**Reset demo** restores the original examples in this tab. Unsubmitted drafts disappear on reload. When tab storage is unavailable all changes last only until reload. No real contact, publication or payment takes place.

## Running the project

Use Node 24. The portable static front end and the service tests use Node built-ins. The framework build uses the tracked pnpm lockfile and the Sites starter toolchain. The test suite creates a fresh SQLite database in memory for each scenario.

```sh
node --test tests/*.test.mjs
node scripts/build-netlify.mjs
```

The second command produces `netlify-dist/`. Serve it at the web root. For the framework build and the two-host Chromium checks, see the [test commands](docs/agent/README.md). No service configuration is required.

## App versioning

Use the version in [package.json](package.json) to identify the app build. The owner chose a new major Alpha for the shared agent after `0.1.0-alpha.10`. During the `1.0.0` Alpha, check `dev` and advance the numeric prerelease suffix for each new build. Update the reviewer panel, release notes and pull request together. A stable release needs separate acceptance. See [Semantic Versioning](https://semver.org/).

## Isolation

Both builds read the same local module. The static build has no marketplace proxy. The framework route returns an unavailable response without reading identity or accessing a store. The earlier service, product prices and transport in `market/` remain available for isolated regression tests. Do not deploy this demo over a running service or connect live records to it.

## Assets

[Location photographs and source checks](docs/research/places.md) · [Interior photography](docs/research/interiors.md). DM Sans and Newsreader are served locally. No competitor adverts, images, logos, layout code or marketing copy are reproduced.
