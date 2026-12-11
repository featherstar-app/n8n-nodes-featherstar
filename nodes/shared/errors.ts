import { NodeApiError, type INode, type JsonObject } from 'n8n-workflow';

/** Where the user picks plans and manages connected apps. */
export const DASHBOARD_URL = 'https://admin.featherstar.app';

const RECONNECT =
	"Open the 'Featherstar OAuth2 API' credential and click 'Connect my account' again.";

type Hints = {
	/** What to check when the API answers 404, for example "Check the 'Location' and 'Review ID' parameters." */
	notFound?: string;
};

type HttpLike = {
	httpCode?: unknown;
	statusCode?: unknown;
	status?: unknown;
	message?: unknown;
	error?: unknown;
	response?: { status?: unknown; statusCode?: unknown; data?: unknown; body?: unknown };
	cause?: HttpLike;
};

/** The HTTP status of a failed request, whichever shape n8n's request helper gave the error. */
export function statusOf(error: unknown): number | undefined {
	const e = (error ?? {}) as HttpLike;
	const candidates = [
		e.response?.status,
		e.response?.statusCode,
		e.httpCode,
		e.statusCode,
		e.status,
		e.cause?.response?.status,
		e.cause?.httpCode,
	];
	for (const c of candidates) {
		const n = typeof c === 'string' ? Number(c) : c;
		if (typeof n === 'number' && Number.isInteger(n) && n >= 100 && n < 600) return n;
	}
	return undefined;
}

/** Featherstar's own sentence from an `{ "error": "..." }` body, if the response carried one. */
export function apiMessageOf(error: unknown): string | undefined {
	const e = (error ?? {}) as HttpLike;
	const bodies = [e.response?.data, e.response?.body, e.error, e.cause?.response?.data];
	for (let body of bodies) {
		if (typeof body === 'string') {
			try {
				body = JSON.parse(body);
			} catch {
				continue;
			}
		}
		if (body && typeof body === 'object') {
			const msg = (body as { error?: unknown }).error;
			if (typeof msg === 'string' && msg.trim()) return msg.trim();
		}
	}
	return undefined;
}

/**
 * Turns a failed Featherstar API request into an error that says what happened (message) and what to do
 * (description), following the API's status codes (api/src/public-api.ts in the Featherstar repository).
 */
export function featherstarError(
	node: INode,
	error: unknown,
	hints: Hints = {},
	itemIndex?: number,
): NodeApiError {
	const status = statusOf(error);
	const said = apiMessageOf(error);
	let message: string;
	let description: string;

	switch (status) {
		case 401:
			message = 'Featherstar did not accept the sign-in';
			description = `The connection was disconnected in the Featherstar dashboard, or it was not used for 90 days. ${RECONNECT}`;
			break;
		case 402:
			message = 'This operation needs the Featherstar Pro plan';
			description = `Reviews, replies, statistics, locations and widgets need Pro; review links and review requests work on every plan. You can change the plan in the Featherstar dashboard (${DASHBOARD_URL}).`;
			break;
		case 403:
			message = said ?? 'This Featherstar connection is not allowed to do this';
			description = /read-only|not allowed|not granted/i.test(said ?? '') || !said
				? `To publish or delete replies, the connection must allow replying. ${RECONNECT} On the Featherstar consent page, leave replying allowed.`
				: RECONNECT;
			break;
		case 404:
			message = said ?? 'Featherstar could not find what this node asked for';
			description = hints.notFound ?? 'Check the parameters of this node.';
			break;
		case 429:
			message = said ?? 'Too many requests right now';
			description = /per hour/i.test(said ?? '')
				? 'Featherstar publishes at most 60 replies per hour per account (dashboard, AI assistants and automations together). Run the workflow again later, or add a Wait node between replies.'
				: 'Google or Featherstar is limiting requests for a moment. Wait a minute and run the node again.';
			break;
		default:
			if (status === undefined || status >= 500) {
				message = 'Featherstar is not responding right now';
				description = 'Wait a few minutes and run the node again.';
			} else {
				message = said ?? `Featherstar did not accept the request (HTTP ${status})`;
				description = /google is not connected/i.test(said ?? '')
					? `Sign in to the Featherstar dashboard (${DASHBOARD_URL}) and connect Google again.`
					: 'Change the parameter the message names and run the node again.';
			}
	}

	return new NodeApiError(node, error as JsonObject, {
		message,
		description,
		httpCode: status !== undefined ? String(status) : undefined,
		itemIndex,
	});
}
