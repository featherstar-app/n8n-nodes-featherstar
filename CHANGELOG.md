# Changelog

## 0.1.0

- First release.
- Featherstar node: Location → Get Many (with the Google review link), Review → Get and Get Many (with reply status, stars, date, reviewer name and text filters), Reply → Create and Delete, Statistic → Get, Widget → Get Many, and, on every Featherstar plan, Review Link → Get Many and Review Request → Create. Usable as an AI agent tool.
- Featherstar Trigger: New Review, with "Only Unanswered" and "Minimum Stars" options.
- Messages that say what happened and what to do for every Featherstar answer (sign-in, plan, read-only connection, not found, reply limit), and input checks before a request is sent.
- Featherstar OAuth2 API credential: sign in with Featherstar. On n8n 2.49.0 and later n8n registers its OAuth client automatically (dynamic client registration with PKCE); a Custom OAuth2 mode covers older versions.
