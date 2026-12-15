# Changelog

## 0.1.3

- The nodes and the credential show the Featherstar logo (a quill over a star) instead of a plain star, with a light and a dark version.
- The README says how to add the node on n8n Cloud, where n8n has verified it. The nodes work as in 0.1.2.

## 0.1.2

- Connecting failed with "Account connection failed" on n8n: the credential signed in through app.featherstar.app, but Featherstar finishes the sign-in on admin.featherstar.app, so n8n saw a different issuer and rejected the answer. The credential now uses https://admin.featherstar.app for discovery, sign-in and tokens.

## 0.1.1

- Published from GitHub Actions with an npm provenance statement. The nodes work as in 0.1.0.
- The package is marked public for npm (publishConfig).
- A test of the New Review trigger used a fixed date and failed once that date was more than three days old; it now uses dates relative to the test run.

## 0.1.0

- First release.
- Featherstar node: Location → Get Many (with the Google review link), Review → Get and Get Many (with reply status, stars, date, reviewer name and text filters), Reply → Create and Delete, Statistic → Get, Widget → Get Many, and, on every Featherstar plan, Review Link → Get Many and Review Request → Create. Usable as an AI agent tool.
- Featherstar Trigger: New Review, with "Only Unanswered" and "Minimum Stars" options.
- Messages that say what happened and what to do for every Featherstar answer (sign-in, plan, read-only connection, not found, reply limit), and input checks before a request is sent.
- Featherstar OAuth2 API credential: sign in with Featherstar. On n8n 2.49.0 and later n8n registers its OAuth client automatically (dynamic client registration with PKCE); a Custom OAuth2 mode covers older versions.
