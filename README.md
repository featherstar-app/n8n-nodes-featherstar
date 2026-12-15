# n8n-nodes-featherstar

n8n community nodes for [Featherstar](https://featherstar.app), the Google reviews widget for websites. Use them to:

- start a workflow when a location gets a new Google review,
- read reviews and review statistics,
- publish or delete the owner reply to a review (for example a reply drafted by an AI node and approved by a person),
- get each location's Google review link, and write a ready-to-send review request in your customer's language, so you can ask for reviews from your own email or SMS tools.

[n8n](https://n8n.io/) is a [fair-code licensed](https://docs.n8n.io/sustainable-use-license/) workflow automation platform.

[Installation](#installation) · [Credentials](#credentials) · [Operations](#operations) · [Examples](#examples) · [Errors](#errors) · [Compatibility](#compatibility) · [Resources](#resources)

## Installation

n8n has verified this node. On n8n Cloud there is nothing to install: search for **Featherstar** in the nodes panel and drag it into your workflow.

On self-hosted n8n, follow the [installation guide](https://docs.n8n.io/integrations/community-nodes/installation/) in the n8n community nodes documentation and install `n8n-nodes-featherstar`.

## Credentials

You sign in with your Featherstar account (OAuth2). There is nothing to copy or paste. Every Featherstar plan can connect: **Review Link** and **Review Request** work on the free plan; the other operations and the trigger need the Pro plan.

1. In n8n, create a **Featherstar OAuth2 API** credential.
2. Leave the mode on **Automatic (recommended)** and click **Connect my account**.
3. Sign in to Featherstar with the Google account that manages your Business Profile and click **Allow**. Allow replying if your workflows should publish or delete replies.

In Automatic mode n8n registers itself with Featherstar for your own n8n address, so this works the same on n8n Cloud and on self-hosted n8n. Automatic mode needs n8n 2.49.0 or later.

The connection stays signed in while you use it: n8n renews the access token on its own, and the sign-in lasts 90 days from the last use. To disconnect n8n, open the [Featherstar dashboard](https://admin.featherstar.app) → **Connect other apps** → **Connected apps** and click **Disconnect** next to n8n.

### Custom OAuth2 mode (older n8n versions)

n8n versions before 2.49.0 do not have Automatic mode. You can also switch to **Custom OAuth2** in any version. In both cases you register a client for your n8n instance once:

1. In the credential, copy the **OAuth Redirect URL**, for example `https://n8n.example.com/rest/oauth2-credential/callback`.
2. Register a client with that URL:

   ```sh
   curl -X POST https://admin.featherstar.app/oauth/register \
     -H 'content-type: application/json' \
     -d '{"client_name":"n8n","redirect_uris":["https://n8n.example.com/rest/oauth2-credential/callback"],"token_endpoint_auth_method":"client_secret_basic","grant_types":["authorization_code","refresh_token"],"response_types":["code"]}'
   ```

3. Paste the `client_id` and `client_secret` from the response into the credential and click **Connect my account**.

The redirect URL must match exactly. If you move n8n to another address, register a new client.

## Operations

### Featherstar node

| Resource | Operation | What it returns |
| --- | --- | --- |
| Location | Get Many | One item per connected Google Business Profile location: `location`, `title`, `maps_url`, `review_url` (the link that opens the Google review form), `client` (an agency client's name, or `null`). |
| Review | Get Many | One item per review, newest first, at most 50: `id`, `author`, `stars`, `text`, `created`, `reply`, `reply_state`, `reply_rejected_reason`, `reply_updated`, `location`. Filters: reply status (all, unanswered, answered), minimum and maximum stars, created after, reviewer name contains, review text contains (the last two are applied to the reviews within the limit). Each review also has `answered`: `true` when it has a reply Google did not reject. |
| Review | Get | One review with its current owner reply. |
| Reply | Create | Publishes the owner reply to a review, or replaces the existing one. Returns `state`: `published`, `pending` (Google is still checking it) or `rejected`. |
| Reply | Delete | Removes the owner reply from a review. |
| Statistic | Get | Google's average and total, star distribution, reply rate, unanswered count and monthly averages for a location. |
| Widget | Get Many | Your website widgets with settings, last update and embed code. |
| Review Link | Get Many | Every plan. One item per location that has a Featherstar widget: `id`, `title`, `source` (`google` or `facebook`), `review_url`, `client`. Read from Featherstar's own records, without a call to Google. |
| Review Request | Create | Every plan. A short message asking for a review, with the location's review link, in the customer's language (`en`, `de`, `fr`, `es`, `it`, `pt`, `pl`, `nl`, `hu`): `subject`, `text`, `html`, `sms`, `review_url`, `language`, `business_name`, `location`, `link_id`. Featherstar sends nothing; the next node sends it. Leave **Review Link** empty if the account has only one. |

The node can also be used as a tool by n8n's AI Agent.

The **Location** field lists your locations (with the agency client's name for client locations). You can also choose **By Value** and paste or map a `location` value such as `accounts/123/locations/456`.

`reply_state` explained: Google checks owner replies before showing them. A `pending` reply is not public yet. A `rejected` reply is not public, and the review counts as unanswered again.

### Featherstar Trigger

**New Review** for a chosen location. The trigger checks on the schedule you set in n8n (Poll Times).

- The first check after you activate the workflow only remembers the existing reviews; it does not start the workflow for them.
- Later checks start the workflow once for every review it has not seen before, oldest first.
- When you click **Fetch Test Event**, the trigger returns the latest matching review, so you can map its fields.
- Options: **Only Unanswered** (on by default: skip reviews that already have a reply) and **Minimum Stars**.
- Changing the location or options starts over: the next check remembers the reviews again without starting the workflow.

## Examples

### New review → AI draft → human approval → publish the reply

1. **Featherstar Trigger**: event *New Review*, your location, *Only Unanswered* on.
2. An AI node (for example **Basic LLM Chain** or **OpenAI**) with a prompt like: "Write a short, friendly owner reply to this Google review in the reviewer's language. Do not promise refunds or discounts. Review by {{ $json.author }}, {{ $json.stars }} stars: {{ $json.text }}".
3. **Gmail** or **Slack** → *Send and Wait for Response* (approval type *Approve and Disapprove*), with the review and the draft in the message, sent to the person who answers reviews.
4. **If**: approved is true.
5. **Featherstar** → Reply → Create, with:
   - Location: *By Value*, `{{ $('Featherstar Trigger').item.json.location }}`
   - Review ID: `{{ $('Featherstar Trigger').item.json.id }}`
   - Text: the AI output, for example `{{ $('Basic LLM Chain').item.json.text }}`
6. Optionally check `{{ $json.state }}`: `pending` means Google is still checking the reply.

Always let a person read a reply before it is published: replies are public on Google and appear under your business name.

### New invoice → send the customer a review request

1. A trigger from your billing or booking tool, for example *New invoice*, *Order fulfilled* or *Appointment finished*.
2. **Featherstar** → Review Request → Create, with:
   - Review Link: your location (leave it empty if you have only one)
   - Language: the customer's language, for example mapped from the order: `{{ $json.customer.language }}`
   - Customer First Name: `{{ $json.customer.first_name }}`
3. **Gmail**, **Microsoft Outlook** or **Send Email** to the customer, with Subject `{{ $json.subject }}` and the message `{{ $json.html }}` (or `{{ $json.text }}`). For a text message, send `{{ $json.sms }}` with your SMS node instead.

This works on every Featherstar plan. If you only need the link, **Review Link → Get Many** returns `review_url` for each location.

Ask every customer the same way. Google's policies do not allow offering anything in return for a review (discounts, gifts, entry to a prize draw) or asking only customers you expect to be happy ("review gating"). Reviews collected that way can be removed and the Business Profile can be restricted. See Google's [policy on prohibited and restricted content](https://support.google.com/contributionpolicy/answer/7400114).

### Weekly report

**Schedule Trigger** (weekly) → **Featherstar** → Statistic → Get → **Slack** or **Send Email** with the average, reply rate and unanswered count.

## Errors

Every message says what happened, and the line under it says what to do. The most common ones:

| Featherstar answers | The node says | What to do |
| --- | --- | --- |
| `401` | Featherstar did not accept the sign-in | The connection was disconnected in the Featherstar dashboard or not used for 90 days. Open the credential and click **Connect my account** again. |
| `402` | This operation needs the Featherstar Pro plan | Review Link and Review Request work on every plan; the rest needs Pro. |
| `403` | This connection is read-only | Connect again and leave replying allowed on the Featherstar consent page. |
| `404` | Featherstar's message, for example "Not found on Google" | The node names the parameter to check (Location, Review ID or Review Link). |
| `429` | Featherstar's message, for example "at most 60 replies per hour" | Run the workflow again later, or add a **Wait** node between replies. |
| `400` | Featherstar's message, for example "Google is not connected" | Change the parameter it names, or connect Google again in the dashboard. |
| no answer, `5xx` | Featherstar is not responding right now | Try again in a few minutes. |

Some inputs are checked before anything is sent: a location value that is not like `accounts/123/locations/456`, an empty review ID or reply, a reply longer than Google's 4096-byte limit (accented letters count 2 bytes, emoji 4), a **Created After** value that is not a date, and a language Featherstar does not write in.

With **Settings → On Error → Continue**, a failed item outputs `error` and `description`, and the node goes on with the next item.

## Compatibility

- n8n 2.49.0 or later: everything, including the Automatic sign-in.
- Earlier versions: use the [Custom OAuth2 mode](#custom-oauth2-mode-older-n8n-versions). Versions before 2.49 have not been tested.

Built and tested with `n8n-workflow` 2.49.

## Resources

- [Featherstar](https://featherstar.app)
- [Answer Google reviews with an AI assistant](https://featherstar.app/guides/answer-google-reviews-with-ai/)
- [n8n community nodes documentation](https://docs.n8n.io/integrations/#community-nodes)

## Development

```sh
npm install
npm run lint    # n8n's community-node rules
npm test        # builds, then runs the tests in test/ against recorded, fictional Featherstar responses (no network)
npm run dev     # n8n on http://localhost:5678 with these nodes loaded
```

See [CONTRIBUTING.md](CONTRIBUTING.md). This package lives in its own GitHub repository and is published to npm only by the repository's GitHub Actions workflow, with npm provenance.

## License

[MIT](LICENSE.md)
