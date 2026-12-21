import { expect, test, type Page, type Route } from '@playwright/test';
import type { ChatRequest } from '../../app/shared/contracts.js';
import { ChatAssistantPage } from '../pages/ChatAssistantPage.js';

export type ChatFailureScenario = {
  name: string;
  status: number;
  code: string;
  expectedMessage: string;
};

export class ChatFlow {
  constructor(private readonly page: Page) {}

  async verifyFailureAndRetry(scenario: ChatFailureScenario): Promise<void> {
    await test.step('Explain the chat failure and recover without duplicating the message', async () => {
      const assistant = new ChatAssistantPage(this.page);
      const requests: ChatRequest[] = [];
      const message = 'Find a space for two people.';
      const answer = 'You can compare spaces in the catalogue.';
      const handler = async (route: Route) => {
        requests.push(route.request().postDataJSON() as ChatRequest);
        if (requests.length > 1) {
          await route.fulfill({ json: { answer } });
        } else if (scenario.status === 0) {
          await route.abort('failed');
        } else {
          await route.fulfill({
            status: scenario.status,
            // Deliberately generic: the UI must use status/code, not raw server text.
            json: { error: { code: scenario.code, message: 'Generic server failure' } }
          });
        }
      };
      await this.page.route('**/api/chat', handler);
      try {
        await assistant.open();
        await assistant.send(message);
        await expect(assistant.alert).toContainText(scenario.expectedMessage);
        await expect(assistant.input).toBeDisabled();
        expect(requests).toEqual([{ message, history: [] }]);
        await assistant.retry();
        await expect(assistant.conversation.getByText(answer, { exact: true })).toBeVisible();
        await expect(assistant.alert).toHaveCount(0);
        await expect(assistant.conversation.getByText(message, { exact: false })).toHaveCount(1);
        await expect(assistant.input).toBeEnabled();
        expect(requests).toHaveLength(2);
        expect(requests[1]).toEqual(requests[0]);
      } finally {
        await this.page.unroute('**/api/chat', handler);
      }
    });
  }
}
