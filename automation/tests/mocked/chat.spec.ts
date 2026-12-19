import { chatFailureScenarios, test } from '../../fixtures/chat-fixtures.js';

for (const scenario of chatFailureScenarios) {
  test.describe(scenario.name, () => {
    test.use({ chatFailure: scenario });

    test('MOCK-05: assistant explains failures and retries the original message @allure.label.severity:normal', { tag: '@recovery' }, async ({ chatFlow, chatFailure }) => {
      await chatFlow.verifyFailureAndRetry(chatFailure);
    });
  });
}
