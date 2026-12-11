import type { Icon, ICredentialType, INodeProperties } from 'n8n-workflow';

/**
 * Sign in with Featherstar (OAuth2).
 *
 * n8n 2.49 and later register the OAuth client automatically ("Automatic" mode, RFC 7591 dynamic
 * client registration with PKCE): n8n reads the metadata at `serverUrl`, registers itself with
 * this instance's own redirect URL, and the user only clicks "Connect my account".
 * In "Custom OAuth2" mode (and on older n8n versions) the user enters a client ID and secret
 * registered for their instance; see the README.
 */
export class FeatherstarOAuth2Api implements ICredentialType {
	name = 'featherstarOAuth2Api';

	extends = ['oAuth2Api'];

	displayName = 'Featherstar OAuth2 API';

	icon: Icon = { light: 'file:../icons/featherstar.svg', dark: 'file:../icons/featherstar.dark.svg' };

	documentationUrl = 'https://github.com/featherstar-app/n8n-nodes-featherstar#credentials';

	dynamicClientRegistration = true;

	properties: INodeProperties[] = [
		{
			displayName: 'Server URL',
			name: 'serverUrl',
			type: 'hidden',
			default: 'https://admin.featherstar.app',
		},
		{
			displayName: 'Grant Type',
			name: 'grantType',
			type: 'hidden',
			default: 'authorizationCode',
		},
		{
			displayName: 'Use PKCE',
			name: 'usePkce',
			type: 'hidden',
			default: true,
		},
		{
			displayName: 'Authorization URL',
			name: 'authUrl',
			type: 'hidden',
			default: 'https://admin.featherstar.app/authorize',
			required: true,
		},
		{
			displayName: 'Access Token URL',
			name: 'accessTokenUrl',
			type: 'hidden',
			default: 'https://admin.featherstar.app/oauth/token',
			required: true,
		},
		{
			displayName: 'Scope',
			name: 'scope',
			type: 'hidden',
			default: 'featherstar:read featherstar:write',
		},
		{
			displayName: 'Auth URI Query Parameters',
			name: 'authQueryParameters',
			type: 'hidden',
			default: '',
		},
		{
			displayName: 'Authentication',
			name: 'authentication',
			type: 'hidden',
			default: 'header',
		},
	];
}
