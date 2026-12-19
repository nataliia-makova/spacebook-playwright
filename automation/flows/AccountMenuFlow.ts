import { expect, test, type Page } from '@playwright/test';
import { AccountPage } from '../pages/AccountPage.js';
import { AuthPage } from '../pages/AuthPage.js';

export type AccountMenuScenario = {
  name: string;
  fullName: string;
  shortName: string;
  initial: string;
  viewport: { width: number; height: number };
  longName?: boolean;
  reducedMotion?: boolean;
};

export class AccountMenuFlow {
  constructor(private readonly page: Page) {}

  async verifyGuestAccountAccess(): Promise<void> {
    await test.step('Open the existing authentication form directly from the guest account control', async () => {
      const account = new AccountPage(this.page);
      const auth = new AuthPage(this.page);
      const destination = '/spaces?type=podcast-booth&minCapacity=2';
      await account.setViewport({ width: 320, height: 800 });
      await account.openSpaces(destination);
      await expect(account.accountLink).toBeVisible();
      await expect(account.accountLabel).toHaveText('Account');
      await expect(account.guestProfileIcon).toHaveAttribute('width', '22');
      await expect(account.guestProfileIcon).toHaveAttribute('stroke-width', '1.5');
      await expect(account.accountLink).toHaveCSS('height', '44px');
      await expect(account.accountMenu).toHaveCount(0);
      await expect(account.accountNavigation).toHaveCount(0);
      await account.focusAccount();
      await account.pressKey('Tab');
      await account.pressKey('Shift+Tab');
      await expect(account.accountLink).toBeFocused();
      await expect(account.accountLink).toHaveCSS('outline-style', 'solid');
      await account.pressKey('Enter');
      await expect(auth.signinHeading).toBeVisible();
      await expect(this.page).toHaveURL(new RegExp(`/auth\\?mode=signin&returnTo=${encodeURIComponent(destination)}$`));
      await auth.switchToSignup();
      await expect(auth.heading).toBeVisible();
      await expect(auth.fullNameInput).toBeVisible();
      await expect(this.page).toHaveURL(new RegExp(`/auth\\?mode=signup&returnTo=${encodeURIComponent(destination)}$`));
    });
  }

  async verifyPersonalizedMenu(scenario: AccountMenuScenario): Promise<void> {
    await test.step('Show the short name and monogram while keeping the complete registered name readable', async () => {
      const account = new AccountPage(this.page);
      await account.setViewport(scenario.viewport);
      if (scenario.reducedMotion) await account.reduceMotion();
      await account.openSpaces();
      await expect(account.accountName(scenario.fullName)).toBeVisible();
      await expect(account.accountLabel).toHaveText(scenario.shortName);
      await expect(account.avatar).toHaveText(scenario.initial);
      await expect(account.avatar).toHaveCSS('width', '32px');
      await expect(account.avatar).toHaveCSS('height', '32px');
      await expect(account.avatar).toHaveCSS('font-size', '18px');
      await expect(account.avatar).toHaveCSS('background-color', 'rgb(240, 227, 231)');
      await expect(account.avatar).toHaveCSS('color', 'rgb(120, 47, 64)');
      await expect(account.accountTrigger).toHaveCSS('height', '44px');
      await expect(account.accountTrigger).toHaveCSS('border-top-width', '0px');
      await expect(account.accountTrigger).toHaveCSS('font-size', '14px');
      await expect(account.accountTrigger).toHaveCSS('font-weight', '500');
      await account.openAccountMenu();
      await expect(account.profileName).toHaveText(scenario.fullName);
      await expect(account.profileAvatar).toHaveText(scenario.initial);
      await expect(account.myBookingsLink).toBeVisible();
      await expect(account.signOutButton).toBeVisible();
      await expect(account.signInLink).toHaveCount(0);
      await expect(account.accountTrigger).toHaveAttribute('aria-expanded', 'true');
      await expect(account.chevron).toHaveCSS('transform', 'matrix(-1, 0, 0, -1, 0, 0)');
      const layout = await account.menuLayout();
      expect(layout.dropdownRight).toBeCloseTo(layout.triggerRight, 0);
      expect(layout.dropdownLeft).toBeGreaterThanOrEqual(0);
      expect(layout.pageWidth).toBeLessThanOrEqual(layout.viewportWidth);
      expect(layout.fullNameFits).toBe(true);
      if (scenario.longName) {
        expect(layout.fullNameWraps).toBe(true);
        expect(layout.labelTruncated).toBe(true);
      }
      if (scenario.reducedMotion) await expect(account.chevron).toHaveCSS('transition-duration', '0s');
    });
  }

  async verifyKeyboardDismissal(): Promise<void> {
    await test.step('Navigate signed-in actions by keyboard and dismiss without losing focus', async () => {
      const account = new AccountPage(this.page);
      await account.focusAccount();
      await account.pressKey('Tab');
      await expect(account.myBookingsLink).toBeFocused();
      await account.pressKey('Tab');
      await expect(account.signOutButton).toBeFocused();
      await account.pressKey('Escape');
      await expect(account.accountNavigation).toBeHidden();
      await expect(account.accountTrigger).toHaveAttribute('aria-expanded', 'false');
      await expect(account.accountTrigger).toBeFocused();
      await expect(account.accountTrigger).toHaveCSS('outline-style', 'solid');
      await account.pressKey('Enter');
      await expect(account.accountNavigation).toBeVisible();
      await account.pressKey('Shift+Tab');
      await expect(account.wordmark).toBeFocused();
      await expect(account.accountNavigation).toBeHidden();
    });
  }
}
