import type { Locator, Page } from '@playwright/test';

export class ChatAssistantPage {
  readonly input: Locator;
  readonly alert: Locator;
  readonly conversation: Locator;

  constructor(private readonly page: Page) {
    this.input = page.getByRole('textbox', { name: 'Message the assistant' });
    this.alert = page.getByRole('alert');
    this.conversation = page.getByRole('log', { name: 'Conversation' });
  }

  async open(): Promise<void> {
    await this.page.goto('/spaces');
    await this.page.getByRole('button', { name: 'Chat with assistant' }).click();
  }

  async send(message: string): Promise<void> {
    await this.input.fill(message);
    await this.page.getByRole('button', { name: 'Send', exact: true }).click();
  }

  async retry(): Promise<void> {
    await this.page.getByRole('button', { name: 'Retry', exact: true }).click();
  }
}
