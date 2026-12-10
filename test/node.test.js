'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { Featherstar, fixture, httpError, runNode, listSearch, rl, LOC } = require('./helpers');

const TOKEN = 'featherstarOAuth2Api';

describe('Location → Get Many', () => {
	it('returns one item per location, with the review link', async () => {
		const { out, calls } = await runNode({ resource: 'location', operation: 'getAll', returnAll: true }, {
			'GET /api/v1/locations': fixture('locations'),
		});
		assert.equal(out.length, 2);
		assert.equal(out[0].json.title, 'Juniper Bistro');
		assert.match(out[0].json.review_url, /writereview/);
		assert.deepEqual(out[0].pairedItem, { item: 0 });
		assert.equal(calls[0].credentialType, TOKEN);
		assert.equal(calls[0].baseURL, 'https://admin.featherstar.app');
	});

	it('applies the limit', async () => {
		const { out } = await runNode({ resource: 'location', operation: 'getAll', returnAll: false, limit: 1 }, {
			'GET /api/v1/locations': fixture('locations'),
		});
		assert.equal(out.length, 1);
	});
});

describe('Review → Get Many', () => {
	const base = { resource: 'review', operation: 'getAll', location: rl(LOC), limit: 50 };

	it('sends the filters as query parameters and returns one item per review', async () => {
		const { out, calls } = await runNode(
			{ ...base, limit: 20, filters: { replyStatus: 'all', minStars: 2, maxStars: 4, since: '2026-11-01' } },
			{ 'GET /api/v1/reviews': fixture('reviews') },
		);
		assert.deepEqual(calls[0].qs, {
			location: LOC,
			filter: 'all',
			min_stars: 2,
			max_stars: 4,
			since: '2026-11-01T00:00:00.000Z',
			limit: 20,
		});
		assert.equal(out.length, 3);
		assert.equal(out[0].json.location, LOC);
	});

	it('asks for unanswered reviews by default and leaves out filters at their widest', async () => {
		const { calls } = await runNode({ ...base, filters: { minStars: 1, maxStars: 5 } }, {
			'GET /api/v1/reviews': fixture('reviews'),
		});
		assert.deepEqual(calls[0].qs, { location: LOC, filter: 'unanswered', limit: 50 });
	});

	it("marks a review whose reply Google rejected as not answered", async () => {
		const { out } = await runNode({ ...base, filters: { replyStatus: 'all' } }, { 'GET /api/v1/reviews': fixture('reviews') });
		assert.deepEqual(out.map((o) => o.json.answered), [false, false, true]);
	});

	it('filters by reviewer name and text, not case-sensitive', async () => {
		const byName = await runNode({ ...base, filters: { author: 'ben' } }, { 'GET /api/v1/reviews': fixture('reviews') });
		assert.deepEqual(byName.out.map((o) => o.json.id), ['AbFvOqm3demo0002']);
		const byText = await runNode({ ...base, filters: { text: 'COFFEE' } }, { 'GET /api/v1/reviews': fixture('reviews') });
		assert.deepEqual(byText.out.map((o) => o.json.id), ['AbFvOqm3demo0003']);
	});

	it('accepts an agency client location typed by value', async () => {
		const client = 'client:cc_demo01/accounts/100000000000000000002/locations/200000000000000000002';
		const { calls } = await runNode({ ...base, location: rl(client, 'id') }, { 'GET /api/v1/reviews': fixture('reviews') });
		assert.equal(calls[0].qs.location, client);
	});

	it('rejects a location that is not a Featherstar location, before any request', async () => {
		await assert.rejects(runNode({ ...base, location: rl('Juniper Bistro', 'id') }, {}), (e) => {
			assert.match(e.message, /'Location' value "Juniper Bistro" is not a Featherstar location/);
			assert.match(e.description, /Location → Get Many/);
			return true;
		});
	});

	it('rejects a Created After value that is not a date', async () => {
		await assert.rejects(runNode({ ...base, filters: { since: 'last week' } }, {}), /'Created After' value "last week" is not a date/);
	});
});

describe('Review → Get', () => {
	it('puts the review ID in the path and the location in the query', async () => {
		const { out, calls } = await runNode(
			{ resource: 'review', operation: 'get', location: rl(LOC), reviewId: 'AbFvOqm3demo0003' },
			{ 'GET /api/v1/reviews/AbFvOqm3demo0003': fixture('review') },
		);
		assert.deepEqual(calls[0].qs, { location: LOC });
		assert.equal(out.length, 1);
		assert.equal(out[0].json.reply_state, 'pending');
		assert.equal(out[0].json.answered, true);
		assert.equal(out[0].json.location, LOC);
	});

	it('encodes a review ID that contains a slash', async () => {
		const { calls } = await runNode(
			{ resource: 'review', operation: 'get', location: rl(LOC), reviewId: 'a/b' },
			{ 'GET /api/v1/reviews/a%2Fb': fixture('review') },
		);
		assert.equal(calls.length, 1);
	});

	it('says which parameters to check when the review is not found', async () => {
		await assert.rejects(
			runNode(
				{ resource: 'review', operation: 'get', location: rl(LOC), reviewId: 'nope' },
				{ 'GET /api/v1/reviews/nope': httpError(404, { error: 'Not found on Google (check the location and review id).' }) },
			),
			(e) => {
				assert.equal(e.message, 'Not found on Google (check the location and review id).');
				assert.match(e.description, /'Location' and 'Review ID'/);
				assert.equal(e.httpCode, '404');
				return true;
			},
		);
	});
});

describe('Reply → Create', () => {
	const base = { resource: 'reply', operation: 'create', location: rl(LOC), reviewId: 'AbFvOqm3demo0003' };

	it('posts the trimmed reply and returns the state Google gave it', async () => {
		const { out, calls } = await runNode(
			{ ...base, text: '  We are sorry, Anna. Please come back and let us make it right.  ' },
			{ 'POST /api/v1/replies': fixture('reply-pending') },
		);
		assert.deepEqual(calls[0].body, {
			location: LOC,
			review_id: 'AbFvOqm3demo0003',
			text: 'We are sorry, Anna. Please come back and let us make it right.',
		});
		assert.equal(out[0].json.state, 'pending');
		assert.equal(out[0].json.published, false);
		assert.equal(out[0].json.location, LOC);
	});

	it('rejects an empty reply without calling Featherstar', async () => {
		await assert.rejects(runNode({ ...base, text: '   ' }, {}), /'Text' parameter is empty/);
	});

	it('counts the 4096-byte limit in bytes, as Google does', async () => {
		await assert.rejects(runNode({ ...base, text: 'é'.repeat(2049) }, {}), (e) => {
			assert.match(e.message, /4098 bytes, longer than Google's limit of 4096/);
			assert.match(e.description, /Shorten the reply/);
			return true;
		});
		const { calls } = await runNode({ ...base, text: 'é'.repeat(2048) }, { 'POST /api/v1/replies': fixture('reply-pending') });
		assert.equal(calls.length, 1);
	});

	it('explains a read-only connection', async () => {
		await assert.rejects(
			runNode({ ...base, text: 'Thanks' }, {
				'POST /api/v1/replies': httpError(403, { error: 'This connection is read-only. Connect Featherstar again and allow replying.' }),
			}),
			(e) => {
				assert.match(e.message, /read-only/);
				assert.match(e.description, /Connect my account/);
				assert.match(e.description, /leave replying allowed/);
				return true;
			},
		);
	});

	it('explains the hourly reply limit', async () => {
		await assert.rejects(
			runNode({ ...base, text: 'Thanks' }, { 'POST /api/v1/replies': httpError(429, { error: 'Rate limit: at most 60 replies per hour.' }) }),
			(e) => {
				assert.equal(e.message, 'Rate limit: at most 60 replies per hour.');
				assert.match(e.description, /60 replies per hour/);
				assert.match(e.description, /Wait node/);
				return true;
			},
		);
	});

	it('passes Google-connection messages on with the way to fix them', async () => {
		await assert.rejects(
			runNode({ ...base, text: 'Thanks' }, {
				'POST /api/v1/replies': httpError(400, { error: 'Google is not connected. Sign in again at the Featherstar dashboard.' }),
			}),
			(e) => {
				assert.match(e.message, /Google is not connected/);
				assert.match(e.description, /connect Google again/);
				return true;
			},
		);
	});
});

describe('Reply → Delete', () => {
	it('sends the location and review in the query string and confirms the deletion', async () => {
		const { out, calls } = await runNode(
			{ resource: 'reply', operation: 'delete', location: rl(LOC), reviewId: 'AbFvOqm3demo0002' },
			{ 'DELETE /api/v1/replies': fixture('reply-deleted') },
		);
		assert.deepEqual(calls[0].qs, { location: LOC, review_id: 'AbFvOqm3demo0002' });
		assert.equal(calls[0].body, undefined);
		assert.deepEqual(out[0].json, { deleted: true, review_id: 'AbFvOqm3demo0002', location: LOC });
	});

	it('rejects an empty review ID', async () => {
		await assert.rejects(runNode({ resource: 'reply', operation: 'delete', location: rl(LOC), reviewId: ' ' }, {}), /'Review ID' parameter is empty/);
	});
});

describe('Review Link → Get Many (every plan)', () => {
	it('returns one item per review link', async () => {
		const { out } = await runNode({ resource: 'reviewLink', operation: 'getAll', returnAll: true }, {
			'GET /api/v1/review-links': fixture('review-links'),
		});
		assert.deepEqual(out.map((o) => o.json.id), ['src_demo0001', 'src_demo0002']);
	});
});

describe('Review Request → Create (every plan)', () => {
	const base = { resource: 'reviewRequest', operation: 'create', reviewLink: rl('src_demo0001'), language: 'en', customerName: 'Anna', options: {} };

	it('sends only what was filled in and returns the message', async () => {
		const { out, calls } = await runNode(base, { 'POST /api/v1/review-requests': fixture('review-request') });
		assert.deepEqual(calls[0].body, { link_id: 'src_demo0001', language: 'en', customer_name: 'Anna' });
		assert.equal(out[0].json.subject, 'How was your visit to Juniper Bistro?');
		assert.match(out[0].json.text, /^Hi Anna,/);
		assert.match(out[0].json.sms, /writereview/);
	});

	it('leaves the link out when it is empty, so an account with one link needs none', async () => {
		const { calls } = await runNode(
			{ ...base, reviewLink: rl(''), customerName: '', options: { businessName: ' Juniper Bistro ' } },
			{ 'POST /api/v1/review-requests': fixture('review-request') },
		);
		assert.deepEqual(calls[0].body, { language: 'en', business_name: 'Juniper Bistro' });
	});

	it('accepts a mapped language code in capitals', async () => {
		const { calls } = await runNode({ ...base, language: 'DE' }, { 'POST /api/v1/review-requests': fixture('review-request') });
		assert.equal(calls[0].body.language, 'de');
	});

	it('rejects a language Featherstar does not write in', async () => {
		await assert.rejects(runNode({ ...base, language: 'sv' }, {}), (e) => {
			assert.match(e.message, /'Language' value "sv" is not supported/);
			assert.match(e.description, /en, de, fr, es, it, pt, pl, nl, hu/);
			return true;
		});
	});

	it('passes on "create a widget first" with a hint', async () => {
		await assert.rejects(
			runNode(base, {
				'POST /api/v1/review-requests': httpError(404, {
					error: 'No review link yet. Create a widget in the Featherstar dashboard first; its location’s review link is used.',
				}),
			}),
			(e) => {
				assert.match(e.message, /Create a widget/);
				assert.match(e.description, /'Review Link' parameter/);
				return true;
			},
		);
	});
});

describe('Statistic → Get', () => {
	it('returns one item with the statistics', async () => {
		const { out, calls } = await runNode({ resource: 'statistics', operation: 'get', location: rl(LOC) }, { 'GET /api/v1/stats': fixture('stats') });
		assert.deepEqual(calls[0].qs, { location: LOC });
		assert.equal(out.length, 1);
		assert.equal(out[0].json.google_average, 4.6);
	});

	it('explains that the Free plan does not include it', async () => {
		await assert.rejects(
			runNode({ resource: 'statistics', operation: 'get', location: rl(LOC) }, {
				'GET /api/v1/stats': httpError(402, { error: 'This step needs the Featherstar Pro plan.' }),
			}),
			(e) => {
				assert.equal(e.message, 'This operation needs the Featherstar Pro plan');
				assert.match(e.description, /review links and review requests work on every plan/);
				assert.equal(e.httpCode, '402');
				return true;
			},
		);
	});
});

describe('Widget → Get Many', () => {
	it('returns one item per widget', async () => {
		const { out } = await runNode({ resource: 'widget', operation: 'getAll', returnAll: false, limit: 50 }, {
			'GET /api/v1/widgets': fixture('widgets'),
		});
		assert.deepEqual(out.map((o) => o.json.public_id), ['pub_demo0001', 'pub_demo0002']);
	});
});

describe('Errors common to every operation', () => {
	it('asks to reconnect when the sign-in is no longer valid', async () => {
		await assert.rejects(
			runNode({ resource: 'widget', operation: 'getAll', returnAll: true }, {
				'GET /api/v1/widgets': httpError(401, { error: 'Missing or expired access token.' }),
			}),
			(e) => {
				assert.equal(e.message, 'Featherstar did not accept the sign-in');
				assert.match(e.description, /Connect my account/);
				return true;
			},
		);
	});

	it('says to try later when Featherstar does not answer', async () => {
		await assert.rejects(
			runNode({ resource: 'widget', operation: 'getAll', returnAll: true }, { 'GET /api/v1/widgets': httpError(503, 'Service Unavailable') }),
			/Featherstar is not responding right now/,
		);
	});

	it('reads the status from the older request-style error too', async () => {
		const e = Object.assign(new Error('402 - error'), { statusCode: 402, error: { error: 'This step needs the Featherstar Pro plan.' } });
		await assert.rejects(runNode({ resource: 'widget', operation: 'getAll', returnAll: true }, { 'GET /api/v1/widgets': e }), /needs the Featherstar Pro plan/);
	});

	it('with "Continue On Fail", outputs the message and goes on with the next item', async () => {
		const { out } = await runNode(
			[
				{ resource: 'statistics', operation: 'get', location: rl('bad', 'id') },
				{ resource: 'statistics', operation: 'get', location: rl(LOC) },
			],
			{ 'GET /api/v1/stats': fixture('stats') },
			{ continueOnFail: true },
		);
		assert.equal(out.length, 2);
		assert.match(out[0].json.error, /not a Featherstar location/);
		assert.match(out[0].json.description, /Location → Get Many/);
		assert.deepEqual(out[0].pairedItem, { item: 0 });
		assert.equal(out[1].json.google_average, 4.6);
		assert.deepEqual(out[1].pairedItem, { item: 1 });
	});
});

describe('Pickers', () => {
	it('lists locations with the agency client name, sorted, and searchable', async () => {
		const routes = { 'GET /api/v1/locations': fixture('locations') };
		const all = await listSearch(Featherstar, 'getLocations', routes);
		assert.deepEqual(all.results.map((r) => r.name), ['Juniper Bistro', 'Juniper Bistro Riverside (Example Agency Client)']);
		const some = await listSearch(Featherstar, 'getLocations', routes, 'agency');
		assert.equal(some.results.length, 1);
		assert.match(some.results[0].value, /^client:cc_demo01\//);
	});

	it('lists review links by location', async () => {
		const r = await listSearch(Featherstar, 'getReviewLinks', { 'GET /api/v1/review-links': fixture('review-links') }, 'riverside');
		assert.deepEqual(r.results, [
			{
				name: 'Juniper Bistro Riverside (Example Agency Client)',
				value: 'src_demo0002',
				url: 'https://search.google.com/local/writereview?placeid=ChIJdemo0002',
			},
		]);
	});
});

describe('Node description', () => {
	const d = new Featherstar().description;

	it('offers every operation it can run, with an action in sentence case', () => {
		const ops = d.properties.filter((p) => p.name === 'operation');
		const resources = d.properties.find((p) => p.name === 'resource').options.map((o) => o.value);
		for (const resource of resources) {
			const op = ops.find((p) => p.displayOptions.show.resource.includes(resource));
			assert.ok(op, `no operation list for ${resource}`);
			for (const o of op.options) assert.match(o.action, /^[A-Z][a-z]/, `${resource}.${o.value}`);
		}
	});

	it('is usable as an AI agent tool', () => {
		assert.equal(d.usableAsTool, true);
	});
});
