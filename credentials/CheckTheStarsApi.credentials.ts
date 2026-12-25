import type {
	IAuthenticateGeneric,
	Icon,
	ICredentialTestRequest,
	ICredentialType,
	INodeProperties,
} from 'n8n-workflow';

export class CheckTheStarsApi implements ICredentialType {
	name = 'checkTheStarsApi';

	displayName = 'CheckTheStars API';

	icon: Icon = { light: 'file:checkthestars.svg', dark: 'file:checkthestars.dark.svg' };

	documentationUrl = 'https://www.checkthestars.com/developers';

	properties: INodeProperties[] = [
		{
			displayName: 'API Key',
			name: 'apiKey',
			type: 'string',
			typeOptions: { password: true },
			default: '',
			required: true,
			description:
				'In your CheckTheStars business dashboard, open Integrations, then API keys, and create a key. It starts with cts_.',
		},
	];

	authenticate: IAuthenticateGeneric = {
		type: 'generic',
		properties: {
			headers: {
				Authorization: '=Bearer {{$credentials.apiKey}}',
			},
		},
	};

	test: ICredentialTestRequest = {
		request: {
			baseURL: 'https://www.checkthestars.com/api/v1',
			url: '/me',
		},
	};
}
