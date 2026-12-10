'use strict';

// A small stand-in for the parts of n8n the nodes use, so the compiled nodes (dist/) run without an n8n instance.
// No test reaches the network: every request is answered from test/fixtures (recorded, fictional responses in the
// shape api/src/public-api.ts and api/src/mcp-tools.ts return) or with an error built like n8n's request helper's.
const path = require('node:path');

const DIST = path.join(__dirname, '..', 'dist');
const { Featherstar } = require(path.join(DIST, 'nodes/Featherstar/Featherstar.node.js'));
const { FeatherstarTrigger } = require(path.join(DIST, 'nodes/FeatherstarTrigger/FeatherstarTrigger.node.js'));
const { FeatherstarOAuth2Api } = require(path.join(DIST, 'credentials/FeatherstarOAuth2Api.credentials.js'));

const fixture = (name) => require(path.join(__dirname, 'fixtures', `${name}.json`));

const LOC = 'accounts/100000000000000000001/locations/200000000000000000001';

/** An error shaped like the AxiosError n8n's httpRequest helpers throw for a non-2xx answer. */
function httpError(status, body) {
	class AxiosError extends Error {}
	const e = new AxiosError(`Request failed with status code ${status}`);
	e.name = 'AxiosError';
	e.isAxiosError = true;
	e.response = { status, data: body, headers: {} };
	return e;
}

/**
 * Answers requests from a table: { 'GET /api/v1/locations': fixture | Error | (options) => fixture }.
 * Records every request in `calls`, and fails the test for a request the table does not expect.
 */
function fakeApi(routes) {
	const calls = [];
	async function httpRequestWithAuthentication(credentialType, options) {
		calls.push({ credentialType, ...options });
		const key = `${options.method} ${options.url}`;
		if (!(key in routes)) throw new Error(`Unexpected request in test: ${key}`);
		let answer = routes[key];
		if (typeof answer === 'function') answer = answer(options);
		if (answer instanceof Error) throw answer;
		return JSON.parse(JSON.stringify(answer));
	}
	return { calls, httpRequestWithAuthentication };
}

const NODE = { id: 'n1', name: 'Featherstar', type: 'n8n-nodes-featherstar.featherstar', typeVersion: 1, position: [0, 0], parameters: {} };

/** Parameter lookup with n8n's resource locator handling ({ mode, value } + extractValue). */
function param(all, name, fallback, opts) {
	const v = name in all ? all[name] : fallback;
	if (opts && opts.extractValue && v && typeof v === 'object' && '__rl' in v) return v.value;
	return v;
}

/** Runs the Featherstar node's execute() for one or more items, each with its own parameters. */
async function runNode(paramsPerItem, routes, { continueOnFail = false } = {}) {
	const list = Array.isArray(paramsPerItem) ? paramsPerItem : [paramsPerItem];
	const api = fakeApi(routes);
	const ctx = {
		getInputData: () => list.map(() => ({ json: {} })),
		getNodeParameter: (name, i, fallback, opts) => param(list[i], name, fallback, opts),
		getNode: () => NODE,
		continueOnFail: () => continueOnFail,
		helpers: { httpRequestWithAuthentication: api.httpRequestWithAuthentication },
	};
	const out = await new Featherstar().execute.call(ctx);
	return { out: out[0], calls: api.calls };
}

/** A trigger whose static data survives between polls, like an active workflow's. */
function makeTrigger(params, { mode = 'trigger' } = {}) {
	const staticData = {};
	const node = { ...NODE, name: 'Featherstar Trigger', type: 'n8n-nodes-featherstar.featherstarTrigger' };
	return {
		staticData,
		async poll(routes) {
			const api = fakeApi(routes);
			const ctx = {
				getNodeParameter: (name, fallback, opts) => param(params, name, fallback, opts),
				getNode: () => node,
				getMode: () => mode,
				getWorkflowStaticData: () => staticData,
				helpers: { httpRequestWithAuthentication: api.httpRequestWithAuthentication },
			};
			const result = await new FeatherstarTrigger().poll.call(ctx);
			return { result, calls: api.calls };
		},
	};
}

/** Runs a listSearch method of a node (the Location and Review Link pickers). */
async function listSearch(NodeClass, method, routes, filter) {
	const api = fakeApi(routes);
	const ctx = { getNode: () => NODE, helpers: { httpRequestWithAuthentication: api.httpRequestWithAuthentication } };
	return new NodeClass().methods.listSearch[method].call(ctx, filter);
}

const rl = (value, mode = 'list') => ({ __rl: true, mode, value });

module.exports = { Featherstar, FeatherstarTrigger, FeatherstarOAuth2Api, fixture, httpError, runNode, makeTrigger, listSearch, rl, LOC };
