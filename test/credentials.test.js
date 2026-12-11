'use strict';

// The n8n credential signs in against the same Featherstar OAuth server, with the same scopes and PKCE, as the
// Zapier app (integrations/zapier/authentication.js and lib/api.js).
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { FeatherstarOAuth2Api } = require('./helpers');

describe('Featherstar OAuth2 API credential', () => {
	const c = new FeatherstarOAuth2Api();
	const value = (name) => c.properties.find((p) => p.name === name).default;

	it('extends n8n OAuth2 and can register its client automatically', () => {
		assert.deepEqual(c.extends, ['oAuth2Api']);
		assert.equal(c.dynamicClientRegistration, true);
		assert.equal(value('serverUrl'), 'https://admin.featherstar.app');
	});

	it('uses the authorization code grant with PKCE', () => {
		assert.equal(value('grantType'), 'authorizationCode');
		assert.equal(value('usePkce'), true);
	});

	it('uses the same endpoints and scopes as the Zapier app', () => {
		assert.equal(value('authUrl'), 'https://admin.featherstar.app/authorize');
		assert.equal(value('accessTokenUrl'), 'https://admin.featherstar.app/oauth/token');
		assert.equal(value('scope'), 'featherstar:read featherstar:write');
	});

	it('keeps every OAuth setting hidden, so the user only clicks "Connect my account"', () => {
		for (const p of c.properties) assert.equal(p.type, 'hidden', p.name);
	});
});
