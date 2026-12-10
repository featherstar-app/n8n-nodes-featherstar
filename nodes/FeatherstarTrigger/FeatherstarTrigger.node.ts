import {
	NodeConnectionTypes,
	NodeOperationError,
	type IDataObject,
	type INodeExecutionData,
	type INodeType,
	type INodeTypeDescription,
	type IPollFunctions,
} from 'n8n-workflow';
import { getLocations, locationLocator } from '../shared/locations';
import { shapeReview } from '../shared/reviews';
import { CREDENTIAL_TYPE, featherstarApiRequest } from '../shared/transport';

/** How many review ids the trigger remembers per workflow. */
const SEEN_LIMIT = 300;
/** Reviews created this long before the newest one already seen still count as new (Google can list a review late). */
const LATE_WINDOW_MS = 3 * 24 * 60 * 60 * 1000;

type Review = IDataObject & { id: string; created: string | null };

type PollState = {
	/** Location and options the state belongs to; a change starts over without emitting old reviews. */
	key?: string;
	seen?: string[];
	newest?: string | null;
	/** When the trigger started watching with this key. */
	startedAt?: string;
};

export class FeatherstarTrigger implements INodeType {
	description: INodeTypeDescription = {
		displayName: 'Featherstar Trigger',
		name: 'featherstarTrigger',
		icon: { light: 'file:../../icons/featherstar.svg', dark: 'file:../../icons/featherstar.dark.svg' },
		group: ['trigger'],
		version: 1,
		subtitle: 'New review',
		description: 'Starts the workflow when a location gets a new Google review',
		defaults: {
			name: 'Featherstar Trigger',
		},
		polling: true,
		inputs: [],
		outputs: [NodeConnectionTypes.Main],
		credentials: [
			{
				name: CREDENTIAL_TYPE,
				required: true,
			},
		],
		properties: [
			{
				displayName: 'Event',
				name: 'event',
				type: 'options',
				noDataExpression: true,
				options: [
					{
						name: 'New Review',
						value: 'newReview',
						description: 'A new Google review of the location',
					},
				],
				default: 'newReview',
			},
			locationLocator,
			{
				displayName: 'Options',
				name: 'options',
				type: 'collection',
				placeholder: 'Add Option',
				default: {},
				options: [
					{
						displayName: 'Minimum Stars',
						name: 'minStars',
						type: 'number',
						typeOptions: { minValue: 1, maxValue: 5 },
						default: 1,
						description: 'Only trigger for reviews with at least this many stars',
					},
					{
						displayName: 'Only Unanswered',
						name: 'onlyUnanswered',
						type: 'boolean',
						default: true,
						description:
							'Whether to skip new reviews that already have an owner reply when the trigger checks',
					},
				],
			},
		],
	};

	methods = {
		listSearch: {
			getLocations,
		},
	};

	async poll(this: IPollFunctions): Promise<INodeExecutionData[][] | null> {
		const location = this.getNodeParameter('location', '', { extractValue: true }) as string;
		const options = this.getNodeParameter('options', {}) as {
			minStars?: number;
			onlyUnanswered?: boolean;
		};

		const qs: IDataObject = { location, limit: 50 };
		if (options.onlyUnanswered) qs.filter = 'unanswered';
		if (options.minStars && options.minStars > 1) qs.min_stars = options.minStars;

		const response = await featherstarApiRequest.call(this, 'GET', '/api/v1/reviews', {
			qs,
			notFound:
				"Check the 'Location' parameter: pick the location from the list, or use a value from Location → Get Many in the Featherstar node.",
		});
		// Newest first, as the API returns them.
		const reviews = ((response.reviews ?? []) as Review[]).filter((r) => typeof r.id === 'string');
		const toItem = (r: Review): INodeExecutionData => ({ json: shapeReview(r, location) });

		// Manual test: show the latest matching review so the user can map its fields.
		if (this.getMode() === 'manual') {
			if (reviews.length) return [[toItem(reviews[0])]];
			throw new NodeOperationError(this.getNode(), 'No review of this location matches the options', {
				description: options.onlyUnanswered
					? "Every recent review already has a reply. To fetch a test event, turn off 'Only Unanswered' for a moment, or lower 'Minimum Stars'."
					: "Lower 'Minimum Stars', or choose a location that has reviews.",
			});
		}

		const state = this.getWorkflowStaticData('node') as PollState;
		const key = JSON.stringify([location, !!options.onlyUnanswered, options.minStars ?? 1]);
		const remember = () => {
			const ids = reviews.map((r) => r.id);
			state.seen = [...new Set([...ids, ...(state.seen ?? [])])].slice(0, SEEN_LIMIT);
			const newestNow = reviews.map((r) => r.created).find((c): c is string => !!c) ?? null;
			if (newestNow && (!state.newest || Date.parse(newestNow) > Date.parse(state.newest))) {
				state.newest = newestNow;
			}
		};

		// First run (or the location or options changed): remember what exists, emit nothing.
		if (state.key !== key || !state.seen) {
			state.key = key;
			state.seen = [];
			state.newest = null;
			state.startedAt = new Date().toISOString();
			remember();
			return null;
		}

		// Older reviews that show up later (for example after a reply was deleted) are not "new".
		const seen = new Set(state.seen);
		const reference = Math.max(
			state.newest ? Date.parse(state.newest) : 0,
			state.startedAt ? Date.parse(state.startedAt) : 0,
		);
		const cutoff = reference ? reference - LATE_WINDOW_MS : -Infinity;
		const fresh = reviews.filter((r) => {
			if (seen.has(r.id)) return false;
			const created = r.created ? Date.parse(r.created) : NaN;
			return Number.isNaN(created) || created >= cutoff;
		});
		remember();

		if (!fresh.length) return null;
		// Oldest first, so workflows handle reviews in the order they were written.
		return [fresh.reverse().map(toItem)];
	}
}
