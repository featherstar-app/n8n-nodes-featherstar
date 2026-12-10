'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { fixture, httpError, makeTrigger, rl, LOC } = require('./helpers');

const reviews = (list) => ({ ...fixture('reviews'), reviews: list });
const all = fixture('reviews').reviews;
const fresh = (id, created) => ({ ...all[0], id, created });

describe('Featherstar Trigger: New Review', () => {
	const params = { event: 'newReview', location: rl(LOC), options: { onlyUnanswered: true, minStars: 1 } };

	it('asks for unanswered reviews of the location', async () => {
		const t = makeTrigger(params);
		const { calls } = await t.poll({ 'GET /api/v1/reviews': reviews(all) });
		assert.deepEqual(calls[0].qs, { location: LOC, limit: 50, filter: 'unanswered' });
	});

	it('sends the minimum stars only when it narrows the list', async () => {
		const t = makeTrigger({ ...params, options: { onlyUnanswered: false, minStars: 4 } });
		const { calls } = await t.poll({ 'GET /api/v1/reviews': reviews(all) });
		assert.deepEqual(calls[0].qs, { location: LOC, limit: 50, min_stars: 4 });
	});

	it('only remembers the existing reviews on the first check', async () => {
		const t = makeTrigger(params);
		const { result } = await t.poll({ 'GET /api/v1/reviews': reviews(all) });
		assert.equal(result, null);
		assert.equal(t.staticData.seen.length, 3);
	});

	it('starts the workflow once per new review, oldest first', async () => {
		const t = makeTrigger(params);
		await t.poll({ 'GET /api/v1/reviews': reviews(all) });
		// Created after the first check started (dates relative to now: a fixed date drops out of the late window in time).
		const a = fresh('new-a', new Date(Date.now() + 60 * 60 * 1000).toISOString());
		const b = fresh('new-b', new Date(Date.now() + 2 * 60 * 60 * 1000).toISOString());
		const { result } = await t.poll({ 'GET /api/v1/reviews': reviews([b, a, ...all]) });
		assert.deepEqual(result[0].map((i) => i.json.id), ['new-a', 'new-b']);
		assert.equal(result[0][0].json.location, LOC);
		assert.equal(result[0][0].json.answered, false);
		const again = await t.poll({ 'GET /api/v1/reviews': reviews([b, a, ...all]) });
		assert.equal(again.result, null);
	});

	it('does not treat an old review that reappears as new', async () => {
		const t = makeTrigger(params);
		await t.poll({ 'GET /api/v1/reviews': reviews(all) });
		const old = fresh('old-one', '2025-01-01T00:00:00Z');
		const { result } = await t.poll({ 'GET /api/v1/reviews': reviews([...all, old]) });
		assert.equal(result, null);
	});

	it('starts over without firing when the location or options change', async () => {
		const t = makeTrigger(params);
		await t.poll({ 'GET /api/v1/reviews': reviews(all) });
		params.options.minStars = 3;
		try {
			const { result } = await t.poll({ 'GET /api/v1/reviews': reviews([fresh('new-c', '2026-12-08T08:00:00Z'), ...all]) });
			assert.equal(result, null);
		} finally {
			params.options.minStars = 1;
		}
	});

	it('returns the latest review for a test fetch', async () => {
		const t = makeTrigger(params, { mode: 'manual' });
		const { result } = await t.poll({ 'GET /api/v1/reviews': reviews(all) });
		assert.equal(result[0].length, 1);
		assert.equal(result[0][0].json.id, 'AbFvOqm3demo0003');
	});

	it('explains an empty test fetch', async () => {
		const t = makeTrigger(params, { mode: 'manual' });
		await assert.rejects(t.poll({ 'GET /api/v1/reviews': reviews([]) }), (e) => {
			assert.match(e.message, /No review of this location matches/);
			assert.match(e.description, /turn off 'Only Unanswered'/);
			return true;
		});
	});

	it('explains the Pro plan requirement', async () => {
		const t = makeTrigger(params);
		await assert.rejects(t.poll({ 'GET /api/v1/reviews': httpError(402, { error: 'This step needs the Featherstar Pro plan.' }) }), /needs the Featherstar Pro plan/);
	});
});
