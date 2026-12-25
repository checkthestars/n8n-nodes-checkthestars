import type {
	IDataObject,
	IExecuteFunctions,
	ILoadOptionsFunctions,
	INodeExecutionData,
	INodeListSearchItems,
	INodeListSearchResult,
	INodeProperties,
	INodeType,
	INodeTypeDescription,
	JsonObject,
} from 'n8n-workflow';
import { NodeApiError, NodeConnectionTypes, NodeOperationError, requestPath } from 'n8n-workflow';
import { apiRequest, flattenReview, STAR_OPTIONS, type ApiReview } from './shared';

// Programmatic style: outputs are flattened into one shape for every operation, invitations
// report "scheduled" or "skipped" with the reason, and Get Many follows the API's page numbers.

const REVIEW_URL = 'https:\\/\\/(?:www\\.)?checkthestars\\.com\\/(?:fr\\/)?reviews\\/(\\d+)';

const reviewLocator: INodeProperties = {
	displayName: 'Review',
	name: 'reviewId',
	type: 'resourceLocator',
	default: { mode: 'list', value: '' },
	required: true,
	description: 'The review to use',
	displayOptions: { show: { resource: ['review'], operation: ['get', 'reply'] } },
	modes: [
		{
			displayName: 'From List',
			name: 'list',
			type: 'list',
			placeholder: 'Select a review...',
			typeOptions: { searchListMethod: 'searchReviews', searchable: true },
		},
		{
			displayName: 'By URL',
			name: 'url',
			type: 'string',
			placeholder: 'e.g. https://www.checkthestars.com/reviews/812',
			extractValue: { type: 'regex', regex: REVIEW_URL },
			validation: [
				{
					type: 'regex',
					properties: { regex: `${REVIEW_URL}.*`, errorMessage: 'Not a CheckTheStars review URL' },
				},
			],
		},
		{
			displayName: 'By ID',
			name: 'id',
			type: 'string',
			placeholder: 'e.g. 812',
			validation: [
				{ type: 'regex', properties: { regex: '^\\d+$', errorMessage: 'A review ID is a number' } },
			],
		},
	],
};

export class CheckTheStars implements INodeType {
	description: INodeTypeDescription = {
		displayName: 'CheckTheStars',
		name: 'checkTheStars',
		icon: { light: 'file:checkthestars.svg', dark: 'file:checkthestars.dark.svg' },
		group: ['output'],
		version: 1,
		subtitle: '={{$parameter["operation"] + ": " + $parameter["resource"]}}',
		description: 'Read and reply to your CheckTheStars reviews, and send review invitations',
		defaults: { name: 'CheckTheStars' },
		usableAsTool: true,
		inputs: [NodeConnectionTypes.Main],
		outputs: [NodeConnectionTypes.Main],
		credentials: [{ name: 'checkTheStarsApi', required: true }],
		properties: [
			{
				displayName: 'Resource',
				name: 'resource',
				type: 'options',
				noDataExpression: true,
				options: [
					{ name: 'Review', value: 'review' },
					{ name: 'Review Invitation', value: 'invitation' },
				],
				default: 'review',
			},
			{
				displayName: 'Operation',
				name: 'operation',
				type: 'options',
				noDataExpression: true,
				displayOptions: { show: { resource: ['review'] } },
				options: [
					{ name: 'Get', value: 'get', description: 'Get a review', action: 'Get a review' },
					{
						name: 'Get Many',
						value: 'getAll',
						description: 'Get many reviews, newest first',
						action: 'Get many reviews',
					},
					{
						name: 'Reply',
						value: 'reply',
						description: 'Post your public reply under a review, or replace your current reply',
						action: 'Reply to a review',
					},
				],
				default: 'getAll',
			},
			{
				displayName: 'Operation',
				name: 'operation',
				type: 'options',
				noDataExpression: true,
				displayOptions: { show: { resource: ['invitation'] } },
				options: [
					{
						name: 'Send',
						value: 'send',
						description:
							'Schedule a review invitation email with your dashboard rules (delay, quiet hours, one per order)',
						action: 'Send a review invitation',
					},
				],
				default: 'send',
			},
			reviewLocator,
			{
				displayName: 'Reply',
				name: 'text',
				type: 'string',
				typeOptions: { rows: 4 },
				default: '',
				required: true,
				displayOptions: { show: { resource: ['review'], operation: ['reply'] } },
				description:
					'Shown publicly under the review (2 to 3,000 characters). The customer gets an email for your first reply.',
			},
			{
				displayName: 'Return All',
				name: 'returnAll',
				type: 'boolean',
				default: false,
				displayOptions: { show: { resource: ['review'], operation: ['getAll'] } },
				description: 'Whether to return all results or only up to a given limit',
			},
			{
				displayName: 'Limit',
				name: 'limit',
				type: 'number',
				typeOptions: { minValue: 1 },
				default: 50,
				displayOptions: { show: { resource: ['review'], operation: ['getAll'], returnAll: [false] } },
				description: 'Max number of results to return',
			},
			{
				displayName: 'Filters',
				name: 'filters',
				type: 'collection',
				placeholder: 'Add Filter',
				default: {},
				displayOptions: { show: { resource: ['review'], operation: ['getAll'] } },
				options: [
					{
						displayName: 'Stars',
						name: 'stars',
						type: 'multiOptions',
						options: STAR_OPTIONS,
						default: [],
						description: 'Only reviews with these stars',
					},
					{
						displayName: 'Created or Updated Since',
						name: 'since',
						type: 'dateTime',
						default: '',
						description: 'Only reviews created or changed after this date',
					},
				],
			},
			{
				displayName: 'Customer Email',
				name: 'email',
				type: 'string',
				placeholder: 'name@email.com',
				default: '',
				required: true,
				displayOptions: { show: { resource: ['invitation'], operation: ['send'] } },
			},
			{
				displayName: 'Additional Fields',
				name: 'additionalFields',
				type: 'collection',
				placeholder: 'Add Field',
				default: {},
				displayOptions: { show: { resource: ['invitation'], operation: ['send'] } },
				options: [
					{
						displayName: 'Customer Name',
						name: 'name',
						type: 'string',
						default: '',
						description: 'Used to greet the customer',
					},
					{
						displayName: 'Language',
						name: 'language',
						type: 'options',
						options: [
							{ name: 'English', value: 'en' },
							{ name: 'French', value: 'fr' },
						],
						default: 'en',
						description: 'Language of the invitation email',
					},
					{
						displayName: 'Order Number',
						name: 'order_number',
						type: 'string',
						default: '',
						description:
							'Recommended: an order only gets one invitation, and the review is marked as verified',
					},
				],
			},
		],
	};

	methods = {
		listSearch: {
			async searchReviews(
				this: ILoadOptionsFunctions,
				filter?: string,
				paginationToken?: string,
			): Promise<INodeListSearchResult> {
				const page = paginationToken ? Number(paginationToken) : 1;
				const response = await apiRequest.call(this, 'GET', requestPath`/reviews`, {
					per_page: 50,
					page,
				});
				const reviews = (response.data as ApiReview[]) ?? [];
				const meta = (response.meta as IDataObject) ?? {};
				const needle = (filter ?? '').toLowerCase();
				const results: INodeListSearchItems[] = reviews
					.map((r) => ({
						name: `${r.stars}★ · ${r.title || (r.text ?? '').slice(0, 50)} · ${r.reviewer ?? ''} (#${r.id})`,
						value: String(r.id),
						url: r.url,
					}))
					.filter((item) => !needle || item.name.toLowerCase().includes(needle));
				const more = page < Number(meta.last_page ?? 1);
				return { results, paginationToken: more ? String(page + 1) : undefined };
			},
		},
	};

	async execute(this: IExecuteFunctions): Promise<INodeExecutionData[][]> {
		const items = this.getInputData();
		const returnData: INodeExecutionData[] = [];

		for (let i = 0; i < items.length; i++) {
			try {
				const resource = this.getNodeParameter('resource', i) as string;
				const operation = this.getNodeParameter('operation', i) as string;

				if (resource === 'review' && (operation === 'get' || operation === 'reply')) {
					const reviewId = this.getNodeParameter('reviewId', i, '', { extractValue: true }) as string;
					if (!/^\d+$/.test(String(reviewId))) {
						throw new NodeOperationError(this.getNode(), 'The review ID must be a number', {
							itemIndex: i,
						});
					}
					const response =
						operation === 'get'
							? await apiRequest.call(this, 'GET', requestPath`/reviews/${reviewId}`)
							: await apiRequest.call(
									this,
									'POST',
									requestPath`/reviews/${reviewId}/reply`,
									{},
									{ text: this.getNodeParameter('text', i) as string },
								);
					returnData.push({
						json: flattenReview(response.data as ApiReview),
						pairedItem: { item: i },
					});
				} else if (resource === 'review' && operation === 'getAll') {
					const returnAll = this.getNodeParameter('returnAll', i) as boolean;
					const limit = returnAll ? Infinity : (this.getNodeParameter('limit', i) as number);
					const filters = this.getNodeParameter('filters', i) as { stars?: number[]; since?: string };
					const qs: IDataObject = { per_page: Math.min(100, Number.isFinite(limit) ? limit : 100) };
					if (filters.stars?.length) qs.stars = filters.stars.join(',');
					if (filters.since) qs.since = filters.since;

					let page = 1;
					let collected = 0;
					for (;;) {
						const response = await apiRequest.call(this, 'GET', requestPath`/reviews`, {
							...qs,
							page,
						});
						const reviews = (response.data as ApiReview[]) ?? [];
						for (const review of reviews) {
							if (collected >= limit) break;
							returnData.push({ json: flattenReview(review), pairedItem: { item: i } });
							collected++;
						}
						const lastPage = Number((response.meta as IDataObject)?.last_page ?? 1);
						if (collected >= limit || page >= lastPage || reviews.length === 0) break;
						page++;
					}
				} else if (resource === 'invitation' && operation === 'send') {
					const email = (this.getNodeParameter('email', i) as string).trim();
					const extra = this.getNodeParameter('additionalFields', i) as IDataObject;
					const body: IDataObject = { email, language: extra.language || 'en' };
					if (extra.name) body.name = extra.name;
					if (extra.order_number) body.order_number = extra.order_number;

					const response = await apiRequest.call(this, 'POST', requestPath`/invitations`, {}, body);
					const skipped = (response.skipped as IDataObject[]) ?? [];
					returnData.push({
						json: {
							email,
							status: Number(response.queued) > 0 ? 'scheduled' : 'skipped',
							send_at: (response.send_at as string | null) ?? null,
							skipped_reason: (skipped[0]?.reason as string | undefined) ?? null,
						},
						pairedItem: { item: i },
					});
				} else {
					throw new NodeOperationError(
						this.getNode(),
						`The operation "${operation}" is not supported for "${resource}"`,
						{ itemIndex: i },
					);
				}
			} catch (error) {
				if (this.continueOnFail()) {
					returnData.push({ json: { error: (error as Error).message }, pairedItem: { item: i } });
					continue;
				}
				if (error instanceof NodeOperationError) {
					throw new NodeOperationError(this.getNode(), error.message, { itemIndex: i });
				}
				throw new NodeApiError(this.getNode(), error as JsonObject, { itemIndex: i });
			}
		}

		return [returnData];
	}
}
