import { accountMenuCases, guestMenuTest, test } from '../../fixtures/account-menu-fixtures.js';

guestMenuTest('UI-11: guest Account opens the existing authentication form directly @allure.label.severity:normal', async ({ accountMenuFlow }) => {
  await accountMenuFlow.verifyGuestAccountAccess();
});

for (const scenario of accountMenuCases) {
  test.describe(scenario.name, () => {
    test.use({ accountMenuCase: scenario });

    test('UI-12: personalized account menu preserves the complete registered identity @allure.label.severity:normal', async ({ accountMenuFlow, accountMenuScenario }) => {
      await accountMenuFlow.verifyPersonalizedMenu(accountMenuScenario);
      await accountMenuFlow.verifyKeyboardDismissal();
    });
  });
}
