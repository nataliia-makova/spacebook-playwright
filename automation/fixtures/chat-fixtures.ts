import { test as base } from './guest-fixtures.js';
import { ChatFlow, type ChatFailureScenario } from '../flows/ChatFlow.js';

export const chatFailureScenarios: ChatFailureScenario[] = [
  { name: 'missing configuration', status: 503, code: 'AI_UNAVAILABLE', expectedMessage: 'The assistant is not configured. Set OPENAI_API_KEY on the server and restart the app.' },
  { name: 'provider failure', status: 502, code: 'REQUEST_FAILED', expectedMessage: 'The AI provider could not complete the request. Please try again later.' },
  { name: 'invalid API key', status: 502, code: 'AI_INVALID_KEY', expectedMessage: 'OpenAI rejected the API key. Configure a valid OpenAI key on the server and restart the app.' },
  { name: 'rate limit', status: 429, code: 'AI_UNAVAILABLE', expectedMessage: 'The assistant has reached its request limit. Please wait before trying again.' },
  { name: 'exhausted API credits', status: 429, code: 'AI_QUOTA_EXCEEDED', expectedMessage: 'The OpenAI API quota is exhausted. Check API billing and project limits before trying again.' },
  { name: 'provider timeout', status: 504, code: 'AI_UNAVAILABLE', expectedMessage: 'The AI provider took too long to respond. Please try again.' },
  { name: 'provider connection failure', status: 502, code: 'AI_CONNECTION_ERROR', expectedMessage: 'The server could not connect to the AI provider. Please try again later.' },
  { name: 'invalid provider response', status: 502, code: 'AI_INVALID_RESPONSE', expectedMessage: 'The AI provider returned an unexpected response. Please try again.' },
  { name: 'browser connection failure', status: 0, code: 'CONNECTION_ERROR', expectedMessage: 'The app server could not be reached or the request timed out. Check your connection and try again.' }
];

export const test = base.extend<{ chatFlow: ChatFlow; chatFailure: ChatFailureScenario }>({
  chatFlow: async ({ page }, use) => { await use(new ChatFlow(page)); },
  chatFailure: [chatFailureScenarios[0]!, { option: true }]
});
