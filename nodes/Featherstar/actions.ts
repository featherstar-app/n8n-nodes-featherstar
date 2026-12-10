import { NodeOperationError, type IDataObject, type IExecuteFunctions } from 'n8n-workflow';
import { LOCATION_PATTERN } from '../shared/locations';
import { shapeReview } from '../shared/reviews';
import { featherstarApiRequest } from '../shared/transport';

/** Google's limit for an owner reply, in UTF-8 bytes. */
export const REPLY_MAX_BYTES = 4096;

const NOT_FOUND_LOCATION =
	"Check the 'Location' parameter: pick the location from the list, or use a value from Location → Get Many.";
const NOT_FOUND_REVIEW =
	"Check the 'Location' and 'Review ID' parameters. The review ID comes from Review → Get Many or the Featherstar Trigger, and the review must belong to that location.";
const NOT_FOUND_LINK =
	"Check the 'Review Link' parameter: pick the location from the list, or use an ID from Review Link → Get Many. A location gets a review link once it has a Featherstar widget.";

type Run = (this: IExecuteFunctions, i: number) => Promise<IDataObject[]>;

function locationOf(fn: IExecuteFunctions, i: number): string {
	const value = String(fn.getNodeParameter('location', i, '', { extractValue: true }) ?? '').trim();
	if (!new RegExp(LOCATION_PATTERN).test(value)) {
		throw new NodeOperationError(fn.getNode(), `The 'Location' value "${value}" is not a Featherstar location`, {
			description:
				"Pick the location from the list, or use the 'location' value returned by Location → Get Many, for example accounts/123/locations/456.",
			itemIndex: i,
		});
	}
	return value;
}

function reviewIdOf(fn: IExecuteFunctions, i: number): string {
	const value = String(fn.getNodeParameter('reviewId', i, '') ?? '').trim();
	if (!value) {
		throw new NodeOperationError(fn.getNode(), "The 'Review ID' parameter is empty", {
			description:
				"Map the 'id' field of a review from Review → Get Many or the Featherstar Trigger.",
			itemIndex: i,
		});
	}
	return value;
}

/** Applies "Return All" and "Limit" to a list Featherstar returns in one response. */
function limited(fn: IExecuteFunctions, i: number, rows: IDataObject[]): IDataObject[] {
	if (fn.getNodeParameter('returnAll', i, false) as boolean) return rows;
	return rows.slice(0, fn.getNodeParameter('limit', i, 50) as number);
}

const getManyLocations: Run = async function (i) {
	const r = await featherstarApiRequest.call(this, 'GET', '/api/v1/locations', { itemIndex: i });
	return limited(this, i, (r.locations ?? []) as IDataObject[]);
};

const getReview: Run = async function (i) {
	const location = locationOf(this, i);
	const reviewId = reviewIdOf(this, i);
	const r = await featherstarApiRequest.call(
		this,
		'GET',
		`/api/v1/reviews/${encodeURIComponent(reviewId)}`,
		{ qs: { location }, notFound: NOT_FOUND_REVIEW, itemIndex: i },
	);
	return [shapeReview(r, location)];
};

const getManyReviews: Run = async function (i) {
	const location = locationOf(this, i);
	const limit = this.getNodeParameter('limit', i, 50) as number;
	const f = this.getNodeParameter('filters', i, {}) as {
		since?: string;
		minStars?: number;
		maxStars?: number;
		replyStatus?: string;
		author?: string;
		text?: string;
	};
	let since: string | undefined;
	if (f.since) {
		const t = Date.parse(f.since);
		if (Number.isNaN(t)) {
			throw new NodeOperationError(this.getNode(), `The 'Created After' value "${f.since}" is not a date`, {
				description: 'Use a date such as 2026-11-01, or pick one from the date picker.',
				itemIndex: i,
			});
		}
		since = new Date(t).toISOString();
	}
	const r = await featherstarApiRequest.call(this, 'GET', '/api/v1/reviews', {
		qs: {
			location,
			filter: f.replyStatus ?? 'unanswered',
			min_stars: f.minStars && f.minStars > 1 ? f.minStars : undefined,
			max_stars: f.maxStars && f.maxStars < 5 ? f.maxStars : undefined,
			since,
			limit: Math.min(50, Math.max(1, limit)),
		},
		notFound: NOT_FOUND_LOCATION,
		itemIndex: i,
	});
	const author = (f.author ?? '').trim().toLowerCase();
	const text = (f.text ?? '').trim().toLowerCase();
	return ((r.reviews ?? []) as IDataObject[])
		.filter(
			(rv) =>
				(!author || String(rv.author ?? '').toLowerCase().includes(author)) &&
				(!text || String(rv.text ?? '').toLowerCase().includes(text)),
		)
		.map((rv) => shapeReview(rv, location));
};

const createReply: Run = async function (i) {
	const location = locationOf(this, i);
	const reviewId = reviewIdOf(this, i);
	const text = String(this.getNodeParameter('text', i, '') ?? '').trim();
	if (!text) {
		throw new NodeOperationError(this.getNode(), "The 'Text' parameter is empty", {
			description: 'Write the reply, or map it from the node that drafted it.',
			itemIndex: i,
		});
	}
	const bytes = Buffer.byteLength(text, 'utf8');
	if (bytes > REPLY_MAX_BYTES) {
		throw new NodeOperationError(
			this.getNode(),
			`The reply in 'Text' is ${bytes} bytes, longer than Google's limit of ${REPLY_MAX_BYTES}`,
			{
				description:
					'Shorten the reply. Accented letters count 2 bytes and emoji 4. If an AI node writes it, ask for a shorter reply.',
				itemIndex: i,
			},
		);
	}
	const r = await featherstarApiRequest.call(this, 'POST', '/api/v1/replies', {
		body: { location, review_id: reviewId, text },
		notFound: NOT_FOUND_REVIEW,
		itemIndex: i,
	});
	return [{ ...r, location }];
};

const deleteReply: Run = async function (i) {
	const location = locationOf(this, i);
	const reviewId = reviewIdOf(this, i);
	const r = await featherstarApiRequest.call(this, 'DELETE', '/api/v1/replies', {
		qs: { location, review_id: reviewId },
		notFound: NOT_FOUND_REVIEW,
		itemIndex: i,
	});
	return [{ deleted: true, ...r, location }];
};

const getManyReviewLinks: Run = async function (i) {
	const r = await featherstarApiRequest.call(this, 'GET', '/api/v1/review-links', { itemIndex: i });
	return limited(this, i, (r.links ?? []) as IDataObject[]);
};

/** In the order of REQUEST_LANGS in api/src/review-request.ts. */
const LANGUAGE_CODES = ['en', 'de', 'fr', 'es', 'it', 'pt', 'pl', 'nl', 'hu'];

const createReviewRequest: Run = async function (i) {
	const linkId = String(
		this.getNodeParameter('reviewLink', i, '', { extractValue: true }) ?? '',
	).trim();
	const language = String(this.getNodeParameter('language', i, 'en') ?? '')
		.trim()
		.toLowerCase();
	if (language && !LANGUAGE_CODES.includes(language)) {
		throw new NodeOperationError(this.getNode(), `The 'Language' value "${language}" is not supported`, {
			description: `Use one of: ${LANGUAGE_CODES.join(', ')}.`,
			itemIndex: i,
		});
	}
	const customerName = String(this.getNodeParameter('customerName', i, '') ?? '').trim();
	const options = this.getNodeParameter('options', i, {}) as { businessName?: string };
	const body: IDataObject = {};
	if (linkId) body.link_id = linkId;
	if (language) body.language = language;
	if (customerName) body.customer_name = customerName;
	if (options.businessName?.trim()) body.business_name = options.businessName.trim();
	const r = await featherstarApiRequest.call(this, 'POST', '/api/v1/review-requests', {
		body,
		notFound: NOT_FOUND_LINK,
		itemIndex: i,
	});
	return [r];
};

const getStatistics: Run = async function (i) {
	const location = locationOf(this, i);
	const r = await featherstarApiRequest.call(this, 'GET', '/api/v1/stats', {
		qs: { location },
		notFound: NOT_FOUND_LOCATION,
		itemIndex: i,
	});
	return [r];
};

const getManyWidgets: Run = async function (i) {
	const r = await featherstarApiRequest.call(this, 'GET', '/api/v1/widgets', { itemIndex: i });
	return limited(this, i, (r.widgets ?? []) as IDataObject[]);
};

/** resource → operation → what it does. */
export const ACTIONS: Record<string, Record<string, Run>> = {
	location: { getAll: getManyLocations },
	review: { get: getReview, getAll: getManyReviews },
	reply: { create: createReply, delete: deleteReply },
	reviewLink: { getAll: getManyReviewLinks },
	reviewRequest: { create: createReviewRequest },
	statistics: { get: getStatistics },
	widget: { getAll: getManyWidgets },
};
