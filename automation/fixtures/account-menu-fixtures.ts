import { test as base } from './guest-fixtures.js';
import { AccountMenuFlow, type AccountMenuScenario } from '../flows/AccountMenuFlow.js';
import { createUserInput } from '../data/factories.js';
import type { TestAccount } from '../support/TestDataManager.js';

const desktop = { width: 1440, height: 900 };
const mobile = { width: 320, height: 800 };
const longName = 'Alexandra'.repeat(10);
export const accountMenuCases: AccountMenuScenario[] = [
  { name: 'first name', fullName: 'Nataliia Makova', shortName: 'Nataliia', initial: 'N', viewport: desktop },
  { name: 'international name and extra whitespace', fullName: '  Élodie\u00a0  du Pré  ', shortName: 'Élodie', initial: 'É', viewport: desktop },
  { name: 'single-word name', fullName: '李小龍', shortName: '李小龍', initial: '李', viewport: mobile },
  { name: 'combining accent', fullName: 'e\u0301lodie Martin', shortName: 'e\u0301lodie', initial: 'E\u0301', viewport: desktop },
  { name: 'grapheme initial', fullName: '👩🏽‍🎨 Artist', shortName: '👩🏽‍🎨', initial: '👩🏽‍🎨', viewport: desktop },
  { name: 'right-to-left name', fullName: 'ليلى حسن', shortName: 'ليلى', initial: 'ل', viewport: mobile },
  { name: 'long name on mobile with reduced motion', fullName: longName, shortName: longName, initial: 'A', viewport: mobile, longName: true, reducedMotion: true }
];

export const guestMenuTest = base.extend<{ accountMenuFlow: AccountMenuFlow }>({
  accountMenuFlow: async ({ page }, use) => { await use(new AccountMenuFlow(page)); }
});

export const test = guestMenuTest.extend<{
  accountMenuCase: AccountMenuScenario;
  menuAccount: TestAccount;
  accountMenuScenario: AccountMenuScenario;
}>({
  accountMenuCase: [accountMenuCases[0]!, { option: true }],
  menuAccount: async ({ testDataManager, accountMenuCase }, use) => {
    await use(await testDataManager.createAccount(createUserInput({ fullName: accountMenuCase.fullName })));
  },
  storageState: async ({ menuAccount }, use) => { await use(menuAccount.storageState); },
  accountMenuScenario: async ({ accountMenuCase, menuAccount }, use) => {
    await use({ ...accountMenuCase, fullName: menuAccount.user.fullName });
  }
});
