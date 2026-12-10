import type {
	ILoadOptionsFunctions,
	INodeListSearchItems,
	INodeListSearchResult,
	INodeProperties,
} from 'n8n-workflow';
import { featherstarApiRequest } from './transport';

/** Same pattern the Featherstar API accepts: an own location or an agency client's location. */
export const LOCATION_PATTERN = '^(client:cc_[\\w-]+/)?accounts/[\\w-]+/locations/[\\w-]+$';

type FeatherstarLocation = {
	location: string;
	title: string | null;
	maps_url: string | null;
	review_url: string | null;
	client: string | null;
};

/** Searchable list of the Google Business Profile locations connected to Featherstar. */
export async function getLocations(
	this: ILoadOptionsFunctions,
	filter?: string,
): Promise<INodeListSearchResult> {
	const response = await featherstarApiRequest.call(this, 'GET', '/api/v1/locations', {
		notFound: 'Connect a Google Business Profile in the Featherstar dashboard first.',
	});
	const locations = (response.locations ?? []) as FeatherstarLocation[];
	const needle = (filter ?? '').trim().toLowerCase();
	const results: INodeListSearchItems[] = locations
		.map((l) => ({
			name: l.client ? `${l.title ?? l.location} (${l.client})` : (l.title ?? l.location),
			value: l.location,
			url: l.maps_url ?? undefined,
		}))
		.filter((l) => !needle || l.name.toLowerCase().includes(needle))
		.sort((a, b) => a.name.localeCompare(b.name));
	return { results };
}

/** Location picker: choose from the list, or paste a location value (also works with expressions). */
export const locationLocator: INodeProperties = {
	displayName: 'Location',
	name: 'location',
	type: 'resourceLocator',
	default: { mode: 'list', value: '' },
	required: true,
	description: 'The Google Business Profile location',
	modes: [
		{
			displayName: 'From List',
			name: 'list',
			type: 'list',
			placeholder: 'Select a location...',
			typeOptions: {
				searchListMethod: 'getLocations',
				searchable: true,
			},
		},
		{
			displayName: 'By Value',
			name: 'id',
			type: 'string',
			placeholder: 'e.g. accounts/123/locations/456',
			hint: 'The "location" value returned by Location → Get Many',
			validation: [
				{
					type: 'regex',
					properties: {
						regex: LOCATION_PATTERN,
						errorMessage:
							'Not a valid location. Use a value like accounts/123/locations/456 from Location → Get Many.',
					},
				},
			],
		},
	],
};

type FeatherstarReviewLink = {
	id: string;
	title: string | null;
	source: string | null;
	review_url: string | null;
	client: string | null;
};

/** Searchable list of the review links Featherstar keeps for the account's widgets (every plan, no Google call). */
export async function getReviewLinks(
	this: ILoadOptionsFunctions,
	filter?: string,
): Promise<INodeListSearchResult> {
	const response = await featherstarApiRequest.call(this, 'GET', '/api/v1/review-links');
	const links = (response.links ?? []) as FeatherstarReviewLink[];
	const needle = (filter ?? '').trim().toLowerCase();
	const results: INodeListSearchItems[] = links
		.map((l) => {
			const title = l.title ?? l.id;
			return {
				name: l.client ? `${title} (${l.client})` : title,
				value: l.id,
				url: l.review_url ?? undefined,
			};
		})
		.filter((l) => !needle || l.name.toLowerCase().includes(needle));
	return { results };
}

/** Review link picker for review requests. Optional: an account with one review link can leave it empty. */
export const reviewLinkLocator: INodeProperties = {
	displayName: 'Review Link',
	name: 'reviewLink',
	type: 'resourceLocator',
	default: { mode: 'list', value: '' },
	description:
		'Which location the review is for. Locations appear here once they have a Featherstar widget. Leave empty if you have only one.',
	modes: [
		{
			displayName: 'From List',
			name: 'list',
			type: 'list',
			placeholder: 'Select a location...',
			typeOptions: {
				searchListMethod: 'getReviewLinks',
				searchable: true,
			},
		},
		{
			displayName: 'By ID',
			name: 'id',
			type: 'string',
			placeholder: 'e.g. src_abc123',
			hint: 'The "ID" value returned by Review Link → Get Many',
		},
	],
};
