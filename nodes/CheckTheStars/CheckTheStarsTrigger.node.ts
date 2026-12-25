import { createHmac, timingSafeEqual } from 'crypto';
import type {
	IDataObject,
	IHookFunctions,
	INodeType,
	INodeTypeDescription,
	IWebhookFunctions,
	IWebhookResponseData,
} from 'n8n-workflow';
import { NodeConnectionTypes, requestPath } from 'n8n-workflow';
import { apiRequest, flattenReview, STAR_OPTIONS, type ApiReview } from './shared';

// CheckTheStars signs each delivery: X-CTS-Signature = sha256=hex(hmac(secret, timestamp + "." + body)).
const MAX_AGE_SECONDS = 300;

function validSignature(secret: string, timestamp: string, body: Buffer, signature: string): boolean {
	if (!/^\d+$/.test(timestamp) || Math.abs(Date.now() / 1000 - Number(timestamp)) > MAX_AGE_SECONDS) {
		return false;
	}
	const expected = Buffer.from(
		'sha256=' + createHmac('sha256', secret).update(`${timestamp}.`).update(body).digest('hex'),
	);
	const given = Buffer.from(signature);
	return given.length === expected.length && timingSafeEqual(given, expected);
}

export class CheckTheStarsTrigger implements INodeType {
	description: INodeTypeDescription = {
		displayName: 'CheckTheStars Trigger',
		name: 'checkTheStarsTrigger',
		icon: { light: 'file:checkthestars.svg', dark: 'file:checkthestars.dark.svg' },
		group: ['trigger'],
		version: 1,
		subtitle: '={{$parameter["events"].join(", ")}}',
		description: 'Starts the workflow the moment a review is posted, edited or answered on CheckTheStars',
		defaults: { name: 'CheckTheStars Trigger' },
		inputs: [],
		outputs: [NodeConnectionTypes.Main],
		credentials: [{ name: 'checkTheStarsApi', required: true }],
		webhooks: [
			{
				name: 'default',
				httpMethod: 'POST',
				responseMode: 'onReceived',
				path: 'webhook',
			},
		],
		properties: [
			{
				displayName: 'Events',
				name: 'events',
				type: 'multiOptions',
				required: true,
				default: ['review.created'],
				options: [
					{ name: 'New Review', value: 'review.created', description: 'A customer posts a review' },
					{
						name: 'Updated Review',
						value: 'review.updated',
						description: 'A customer edits their review',
					},
					{ name: 'New Reply', value: 'reply.created', description: 'Your team replies to a review' },
				],
			},
			{
				displayName: 'Options',
				name: 'options',
				type: 'collection',
				placeholder: 'Add Option',
				default: {},
				options: [
					{
						displayName: 'Only for These Stars',
						name: 'stars',
						type: 'multiOptions',
						options: STAR_OPTIONS,
						default: [],
						description:
							'For example 1 and 2 stars, to answer unhappy customers fast. Leave empty for every review.',
					},
				],
			},
		],
	};

	webhookMethods = {
		default: {
			async checkExists(this: IHookFunctions): Promise<boolean> {
				const data = this.getWorkflowStaticData('node');
				if (data.webhookId === undefined) return false;
				const url = this.getNodeWebhookUrl('default');
				const response = await apiRequest.call(this, 'GET', requestPath`/webhooks`);
				const exists = ((response.data as IDataObject[]) ?? []).some(
					(hook) => String(hook.id) === String(data.webhookId) && hook.url === url,
				);
				if (!exists) {
					delete data.webhookId;
					delete data.webhookSecret;
				}
				return exists;
			},

			async create(this: IHookFunctions): Promise<boolean> {
				const events = this.getNodeParameter('events') as string[];
				const options = this.getNodeParameter('options', {}) as { stars?: number[] };
				const stars = options.stars ?? [];
				const body: IDataObject = { url: this.getNodeWebhookUrl('default'), events };
				if (stars.length) body.stars = stars;
				const response = await apiRequest.call(this, 'POST', requestPath`/webhooks`, {}, body);
				const hook = response.data as IDataObject;
				if (!hook?.id) return false;
				const data = this.getWorkflowStaticData('node');
				data.webhookId = hook.id;
				data.webhookSecret = hook.secret;
				return true;
			},

			async delete(this: IHookFunctions): Promise<boolean> {
				const data = this.getWorkflowStaticData('node');
				if (data.webhookId !== undefined) {
					try {
						await apiRequest.call(this, 'DELETE', requestPath`/webhooks/${String(data.webhookId)}`);
					} catch (error) {
						this.logger.warn(
							`CheckTheStars: could not remove webhook ${String(data.webhookId)}: ${(error as Error).message}`,
						);
						return false;
					}
					delete data.webhookId;
					delete data.webhookSecret;
				}
				return true;
			},
		},
	};

	async webhook(this: IWebhookFunctions): Promise<IWebhookResponseData> {
		const req = this.getRequestObject();
		const payload = this.getBodyData() as IDataObject;
		const secret = this.getWorkflowStaticData('node').webhookSecret as string | undefined;
		const events = this.getNodeParameter('events') as string[];

		let review = payload.review as ApiReview | undefined;
		if (secret) {
			const ok = validSignature(
				secret,
				String(req.headers['x-cts-timestamp'] ?? ''),
				req.rawBody ?? Buffer.from(''),
				String(req.headers['x-cts-signature'] ?? ''),
			);
			if (!ok) {
				const res = this.getResponseObject();
				res.status(401).send('Invalid signature').end();
				return { noWebhookResponse: true };
			}
		} else if (review?.id) {
			// No saved secret (for example a test run): read the review from the API instead of trusting the body.
			const response = await apiRequest.call(this, 'GET', requestPath`/reviews/${String(review.id)}`);
			review = response.data as ApiReview;
		}

		if (!review?.id || !events.includes(String(payload.event))) {
			return { webhookResponse: 'ignored' };
		}
		const company = (payload.company as IDataObject) ?? {};
		return {
			workflowData: [
				this.helpers.returnJsonArray([
					flattenReview(review, {
						event: payload.event,
						company_name: company.name ?? null,
						company_domain: company.domain ?? null,
					}),
				]),
			],
		};
	}
}
