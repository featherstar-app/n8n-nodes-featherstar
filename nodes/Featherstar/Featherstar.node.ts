import {
	NodeApiError,
	NodeConnectionTypes,
	NodeOperationError,
	type IExecuteFunctions,
	type INodeExecutionData,
	type INodeType,
	type INodeTypeDescription,
	type JsonObject,
} from 'n8n-workflow';
import { getLocations, getReviewLinks } from '../shared/locations';
import { CREDENTIAL_TYPE } from '../shared/transport';
import { ACTIONS } from './actions';
import { properties } from './description';

/**
 * Programmatic style rather than declarative: every operation shares one mapping of Featherstar's status codes
 * (402 for the Pro plan, 403 for a read-only connection, 429 for the hourly reply limit) to messages that say
 * what to do, inputs are checked before a request is sent (reply length in bytes, location format), and review
 * searches filter by reviewer and text after the request. The same code also runs in the tests without an n8n
 * instance.
 */
export class Featherstar implements INodeType {
	description: INodeTypeDescription = {
		displayName: 'Featherstar',
		name: 'featherstar',
		icon: { light: 'file:../../icons/featherstar.svg', dark: 'file:../../icons/featherstar.dark.svg' },
		group: ['transform'],
		version: 1,
		subtitle: '={{$parameter["operation"] + ": " + $parameter["resource"]}}',
		description:
			'Read Google reviews, post owner replies and send customers your Google review link with Featherstar',
		defaults: {
			name: 'Featherstar',
		},
		usableAsTool: true,
		inputs: [NodeConnectionTypes.Main],
		outputs: [NodeConnectionTypes.Main],
		credentials: [
			{
				name: CREDENTIAL_TYPE,
				required: true,
			},
		],
		properties,
	};

	methods = {
		listSearch: {
			getLocations,
			getReviewLinks,
		},
	};

	async execute(this: IExecuteFunctions): Promise<INodeExecutionData[][]> {
		const items = this.getInputData();
		const returnData: INodeExecutionData[] = [];

		for (let i = 0; i < items.length; i++) {
			try {
				const resource = this.getNodeParameter('resource', i) as string;
				const operation = this.getNodeParameter('operation', i) as string;
				const run = ACTIONS[resource]?.[operation];
				if (!run) {
					throw new NodeOperationError(
						this.getNode(),
						`The operation "${operation}" is not available for "${resource}"`,
						{ description: 'Choose another operation in the node.', itemIndex: i },
					);
				}
				const rows = await run.call(this, i);
				for (const json of rows) returnData.push({ json, pairedItem: { item: i } });
			} catch (error) {
				if (this.continueOnFail()) {
					returnData.push({
						json: { error: (error as Error).message, description: (error as { description?: string }).description ?? null },
						pairedItem: { item: i },
					});
					continue;
				}
				// Errors from actions.ts and transport.ts already carry a message and a description for the user;
				// n8n's error classes return such an error unchanged when it is wrapped again.
				if (error instanceof NodeApiError) throw new NodeApiError(this.getNode(), error as unknown as JsonObject);
				throw new NodeOperationError(this.getNode(), error as Error, { itemIndex: i });
			}
		}

		return [returnData];
	}
}
