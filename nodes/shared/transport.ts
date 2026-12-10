import type {
	IDataObject,
	IExecuteFunctions,
	IHttpRequestMethods,
	IHttpRequestOptions,
	ILoadOptionsFunctions,
	IPollFunctions,
} from 'n8n-workflow';
import { featherstarError } from './errors';

export const BASE_URL = 'https://admin.featherstar.app';

export const CREDENTIAL_TYPE = 'featherstarOAuth2Api';

type RequestExtras = {
	qs?: IDataObject;
	body?: IDataObject;
	/** What to check when Featherstar answers 404. */
	notFound?: string;
	itemIndex?: number;
};

/**
 * Calls the Featherstar public API (`/api/v1/...`) with the connected account's OAuth2 access token.
 * n8n refreshes the token on a 401 and retries once. Any other failure becomes an error that says what
 * happened and what to do (see errors.ts).
 */
export async function featherstarApiRequest(
	this: IExecuteFunctions | IPollFunctions | ILoadOptionsFunctions,
	method: IHttpRequestMethods,
	path: string,
	{ qs, body, notFound, itemIndex }: RequestExtras = {},
): Promise<IDataObject> {
	const options: IHttpRequestOptions = {
		method,
		baseURL: BASE_URL,
		url: path,
		headers: { Accept: 'application/json' },
		json: true,
	};
	if (qs) {
		const clean: IDataObject = {};
		for (const [k, v] of Object.entries(qs)) {
			if (v !== undefined && v !== null && v !== '') clean[k] = v;
		}
		options.qs = clean;
	}
	if (body) options.body = body;
	try {
		return (await this.helpers.httpRequestWithAuthentication.call(
			this,
			CREDENTIAL_TYPE,
			options,
		)) as IDataObject;
	} catch (error) {
		throw featherstarError(this.getNode(), error, { notFound }, itemIndex);
	}
}
