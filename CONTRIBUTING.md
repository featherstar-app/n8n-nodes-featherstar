# Contributing and releasing

## Where this package lives

This folder is the source of the npm package `n8n-nodes-featherstar`. It is meant to live in its own GitHub repository (for example `github.com/featherstar-app/n8n-nodes-featherstar`), with this folder as the repository root. Since May 1 2026 n8n only verifies community nodes that are published from GitHub Actions with an npm provenance statement, so releases are never published from a laptop: `.github/workflows/publish.yml` publishes when a version tag is pushed. The workflows only run from the repository root, so they do not run while this folder sits inside the Featherstar monorepo.

## Develop

```sh
npm install
npm run dev     # starts n8n on http://localhost:5678 with these nodes loaded and hot reload
npm run lint    # n8n's community-node rules; must pass with no warnings
npm run build
npm test        # builds, then runs test/*.test.js with Node's test runner (no network, no extra dependency)
```

The nodes call `https://admin.featherstar.app` with an OAuth2 access token from `https://app.featherstar.app`. Review Link and Review Request work with any Featherstar account; the other operations and the trigger need Pro. With `npm run dev` (n8n on localhost, 2.49.0 or later) the Automatic mode registers a client for `http://localhost:5678/rest/oauth2-credential/callback`.

## Release

1. Update `CHANGELOG.md`.
2. Run `npm run release` on the default branch. It lints, builds, bumps the version, commits, tags and pushes.
3. The tag push runs `.github/workflows/publish.yml`, which publishes to npm with provenance.

## Tests

`test/` runs the compiled nodes in a small stand-in for n8n (`test/helpers.js`). Every request is answered from `test/fixtures/`: recorded, fictional responses (Juniper Bistro) in the shapes the Featherstar API returns, or an error built like the one n8n's request helper throws. When the API's responses change, update the fixtures with them. `test/` is not part of the npm package (`files` in package.json).
