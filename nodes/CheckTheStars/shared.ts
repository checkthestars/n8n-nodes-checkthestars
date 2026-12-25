import type {
	IDataObject,
	IExecuteFunctions,
	IHookFunctions,
	IHttpRequestMethods,
	IHttpRequestOptions,
	ILoadOptionsFunctions,
	INodePropertyOptions,
	IWebhookFunctions,
	RequestPath,
	WithRequestTarget,
} from 'n8n-workflow';
import { requestUrl } from 'n8n-workflow';

export const API_BASE_URL = 'https://www.checkthestars.com/api/v1';

type Context = IExecuteFunctions | IHookFunctions | ILoadOptionsFunctions | IWebhookFunctions;

/** One call to the CheckTheStars API with the account's API key. */
export async function apiRequest(
	this: Context,
	method: IHttpRequestMethods,
	path: RequestPath,
	qs: IDataObject = {},
	body: IDataObject | undefined = undefined,
): Promise<IDataObject> {
	const options: WithRequestTarget<IHttpRequestOptions> = {
		method,
		url: requestUrl`${API_BASE_URL}${path}`,
		qs,
		body,
		json: true,
		headers: { Accept: 'application/json' },
	};
	return (await this.helpers.httpRequestWithAuthentication.call(
		this,
		'checkTheStarsApi',
		options,
	)) as IDataObject;
}

export const STAR_OPTIONS: INodePropertyOptions[] = [1, 2, 3, 4, 5].map((n) => ({
	name: `${n} Star${n > 1 ? 's' : ''}`,
	value: n,
}));

export interface ApiReview extends IDataObject {
	id: number;
	url: string;
	stars: number;
	title: string | null;
	text: string | null;
	language: string | null;
	reviewer: string | null;
	verification: string | null;
	source: string | null;
	order_number: string | null;
	location: string | null;
	experienced_at: string | null;
	created_at: string | null;
	updated_at: string | null;
	reply: { text: string; created_at: string | null; updated_at: string | null } | null;
}

/** The same flat item for every operation and the trigger (same fields as the Zapier and Make apps). */
export function flattenReview(review: ApiReview, extra: IDataObject = {}): IDataObject {
	return {
		review_id: review.id,
		url: review.url,
		stars: review.stars,
		title: review.title,
		text: review.text,
		language: review.language,
		reviewer: review.reviewer,
		verification: review.verification,
		source: review.source,
		order_number: review.order_number,
		location: review.location,
		experienced_at: review.experienced_at,
		created_at: review.created_at,
		updated_at: review.updated_at,
		reply_text: review.reply ? review.reply.text : null,
		reply_created_at: review.reply ? review.reply.created_at : null,
		...extra,
	};
}
