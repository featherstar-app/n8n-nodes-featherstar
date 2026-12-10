import type { IDisplayOptions, INodeProperties } from 'n8n-workflow';
import { locationLocator, reviewLinkLocator } from '../shared/locations';

type Show = NonNullable<IDisplayOptions['show']>;

/** The languages Featherstar writes review requests in (api/src/review-request.ts). */
export const REQUEST_LANGUAGES = [
	{ name: 'Dutch', value: 'nl' },
	{ name: 'English', value: 'en' },
	{ name: 'French', value: 'fr' },
	{ name: 'German', value: 'de' },
	{ name: 'Hungarian', value: 'hu' },
	{ name: 'Italian', value: 'it' },
	{ name: 'Polish', value: 'pl' },
	{ name: 'Portuguese', value: 'pt' },
	{ name: 'Spanish', value: 'es' },
];

const location = (show: Show): INodeProperties => ({ ...locationLocator, displayOptions: { show } });

const reviewId = (show: Show): INodeProperties => ({
	displayName: 'Review ID',
	name: 'reviewId',
	type: 'string',
	required: true,
	default: '',
	displayOptions: { show },
	placeholder: 'e.g. AbFvOqk...',
	description: 'The "ID" of the review, from Review → Get Many or the Featherstar Trigger',
});

/** "Return All" and "Limit" for lists Featherstar returns in one response. */
const returnAllAndLimit = (show: Show): INodeProperties[] => [
	{
		displayName: 'Return All',
		name: 'returnAll',
		type: 'boolean',
		displayOptions: { show },
		default: false,
		description: 'Whether to return all results or only up to a given limit',
	},
	{
		displayName: 'Limit',
		name: 'limit',
		type: 'number',
		displayOptions: { show: { ...show, returnAll: [false] } },
		typeOptions: { minValue: 1 },
		default: 50,
		description: 'Max number of results to return',
	},
];

const operation = (resource: string, options: INodeProperties['options'], def: string): INodeProperties => ({
	displayName: 'Operation',
	name: 'operation',
	type: 'options',
	noDataExpression: true,
	displayOptions: { show: { resource: [resource] } },
	options,
	default: def,
});

export const properties: INodeProperties[] = [
	{
		displayName: 'Resource',
		name: 'resource',
		type: 'options',
		noDataExpression: true,
		options: [
			{ name: 'Location', value: 'location' },
			{ name: 'Reply', value: 'reply' },
			{ name: 'Review', value: 'review' },
			{ name: 'Review Link', value: 'reviewLink' },
			{ name: 'Review Request', value: 'reviewRequest' },
			{ name: 'Statistic', value: 'statistics' },
			{ name: 'Widget', value: 'widget' },
		],
		default: 'review',
	},

	// ── Location ────────────────────────────────────────────────────────────────
	operation(
		'location',
		[
			{
				name: 'Get Many',
				value: 'getAll',
				action: 'Get many locations',
				description:
					'Retrieve the connected Google Business Profile locations with their Google review link and Maps link',
			},
		],
		'getAll',
	),
	...returnAllAndLimit({ resource: ['location'], operation: ['getAll'] }),

	// ── Review ──────────────────────────────────────────────────────────────────
	operation(
		'review',
		[
			{
				name: 'Get',
				value: 'get',
				action: 'Get a review',
				description: 'Retrieve one review with its current owner reply',
			},
			{
				name: 'Get Many',
				value: 'getAll',
				action: 'Get many reviews',
				description: 'Retrieve the newest Google reviews of a location, with optional filters',
			},
		],
		'getAll',
	),
	location({ resource: ['review'] }),
	reviewId({ resource: ['review'], operation: ['get'] }),
	{
		displayName: 'Limit',
		name: 'limit',
		type: 'number',
		displayOptions: { show: { resource: ['review'], operation: ['getAll'] } },
		typeOptions: { minValue: 1, maxValue: 50 },
		default: 50,
		description: 'Max number of results to return',
		hint: 'Newest first. Featherstar returns at most 50 reviews per request.',
	},
	{
		displayName: 'Filters',
		name: 'filters',
		type: 'collection',
		placeholder: 'Add Filter',
		displayOptions: { show: { resource: ['review'], operation: ['getAll'] } },
		default: {},
		options: [
			{
				displayName: 'Created After',
				name: 'since',
				type: 'dateTime',
				default: '',
				description: 'Return only reviews created on or after this date',
			},
			{
				displayName: 'Maximum Stars',
				name: 'maxStars',
				type: 'number',
				typeOptions: { minValue: 1, maxValue: 5 },
				default: 5,
				description: 'Return only reviews with at most this many stars',
			},
			{
				displayName: 'Minimum Stars',
				name: 'minStars',
				type: 'number',
				typeOptions: { minValue: 1, maxValue: 5 },
				default: 1,
				description: 'Return only reviews with at least this many stars',
			},
			{
				displayName: 'Reply Status',
				name: 'replyStatus',
				type: 'options',
				options: [
					{ name: 'All', value: 'all', description: 'Answered and unanswered reviews' },
					{
						name: 'Answered',
						value: 'answered',
						description: 'Reviews with a published or pending owner reply',
					},
					{
						name: 'Unanswered',
						value: 'unanswered',
						description: 'Reviews without a reply, or whose reply Google rejected',
					},
				],
				default: 'unanswered',
			},
			{
				displayName: 'Review Text Contains',
				name: 'text',
				type: 'string',
				default: '',
				placeholder: 'e.g. coffee',
				description:
					'Return only reviews whose text contains this word or phrase (not case-sensitive). Applied to the reviews within the limit.',
			},
			{
				displayName: 'Reviewer Name Contains',
				name: 'author',
				type: 'string',
				default: '',
				placeholder: 'e.g. Anna',
				description:
					'Return only reviews whose reviewer name contains this text (not case-sensitive). Applied to the reviews within the limit.',
			},
		],
	},

	// ── Reply ───────────────────────────────────────────────────────────────────
	operation(
		'reply',
		[
			{
				name: 'Create',
				value: 'create',
				action: 'Create a reply',
				description:
					'Publish the owner reply to a review, or replace the existing one. The reply is public on Google.',
			},
			{
				name: 'Delete',
				value: 'delete',
				action: 'Delete a reply',
				description: 'Remove the owner reply from a review',
			},
		],
		'create',
	),
	{
		displayName:
			'Replies are public on Google. Let a person approve the text first, for example with a "Send and Wait for Response" step. The Featherstar connection must allow replying.',
		name: 'replyNotice',
		type: 'notice',
		default: '',
		displayOptions: { show: { resource: ['reply'] } },
	},
	location({ resource: ['reply'] }),
	reviewId({ resource: ['reply'] }),
	{
		displayName: 'Text',
		name: 'text',
		type: 'string',
		required: true,
		default: '',
		typeOptions: { rows: 5 },
		displayOptions: { show: { resource: ['reply'], operation: ['create'] } },
		description:
			"The exact reply text. At most 4096 bytes (accented letters count 2, emoji 4). Write it in the reviewer's language.",
	},

	// ── Review Link ─────────────────────────────────────────────────────────────
	operation(
		'reviewLink',
		[
			{
				name: 'Get Many',
				value: 'getAll',
				action: 'Get many review links',
				description:
					'Retrieve the Google review link of each location that has a Featherstar widget. Works on every plan.',
			},
		],
		'getAll',
	),
	...returnAllAndLimit({ resource: ['reviewLink'], operation: ['getAll'] }),

	// ── Review Request ──────────────────────────────────────────────────────────
	operation(
		'reviewRequest',
		[
			{
				name: 'Create',
				value: 'create',
				action: 'Create a review request',
				description:
					"Write a short review request with your Google review link in the customer's language, to send with the next node. Works on every plan.",
			},
		],
		'create',
	),
	{
		displayName:
			'Featherstar only writes the message; the next node (for example Gmail, Outlook or an SMS app) sends it from your own account. Send every customer the same request and offer nothing in return for a review.',
		name: 'requestNotice',
		type: 'notice',
		default: '',
		displayOptions: { show: { resource: ['reviewRequest'] } },
	},
	{ ...reviewLinkLocator, displayOptions: { show: { resource: ['reviewRequest'] } } },
	{
		displayName: 'Language',
		name: 'language',
		type: 'options',
		options: REQUEST_LANGUAGES,
		default: 'en',
		displayOptions: { show: { resource: ['reviewRequest'] } },
		description:
			'The language of the message. To map it from your order or booking data, use an expression that gives one of: en, de, fr, es, it, pt, pl, nl, hu.',
	},
	{
		displayName: 'Customer First Name',
		name: 'customerName',
		type: 'string',
		default: '',
		placeholder: 'e.g. Anna',
		displayOptions: { show: { resource: ['reviewRequest'] } },
		description: 'Used in the greeting ("Hi Anna,"). Leave empty for a greeting without a name.',
	},
	{
		displayName: 'Options',
		name: 'options',
		type: 'collection',
		placeholder: 'Add Option',
		default: {},
		displayOptions: { show: { resource: ['reviewRequest'] } },
		options: [
			{
				displayName: 'Business Name',
				name: 'businessName',
				type: 'string',
				default: '',
				placeholder: 'e.g. Juniper Bistro',
				description: "How the message is signed. Leave empty to use the location's name on Google.",
			},
		],
	},

	// ── Statistic ───────────────────────────────────────────────────────────────
	operation(
		'statistics',
		[
			{
				name: 'Get',
				value: 'get',
				action: 'Get review statistics',
				description:
					'Retrieve Google rating and total, star distribution, reply rate and monthly averages for a location',
			},
		],
		'get',
	),
	location({ resource: ['statistics'] }),

	// ── Widget ──────────────────────────────────────────────────────────────────
	operation(
		'widget',
		[
			{
				name: 'Get Many',
				value: 'getAll',
				action: 'Get many widgets',
				description: 'Retrieve your website review widgets with their settings, last update and embed code',
			},
		],
		'getAll',
	),
	...returnAllAndLimit({ resource: ['widget'], operation: ['getAll'] }),
];
