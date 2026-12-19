import type { Locator, Page } from '@playwright/test';

export class AccountPage {
  readonly accountMenu: Locator;
  readonly accountTrigger: Locator;
  readonly accountNavigation: Locator;
  readonly accountLink: Locator;
  readonly accountLabel: Locator;
  readonly avatar: Locator;
  readonly profileName: Locator;
  readonly profileAvatar: Locator;
  readonly chevron: Locator;
  readonly guestProfileIcon: Locator;
  readonly signInLink: Locator;
  readonly myBookingsLink: Locator;
  readonly signOutButton: Locator;
  readonly wordmark: Locator;
  readonly spacesHeading: Locator;
  readonly pageBody: Locator;
  readonly myBookingsHeading: Locator;
  readonly signInPrompt: Locator;
  readonly noBookingsHeading: Locator;
  readonly bookingsLoadError: Locator;
  readonly retryBookingsButton: Locator;
  readonly browseSpacesLink: Locator;
  readonly cancellationDialog: Locator;
  readonly keepBookingButton: Locator;
  readonly confirmCancellationButton: Locator;

  constructor(private readonly page: Page) {
    this.accountMenu = page.getByRole('button', { name: /^Account menu for / });
    this.accountTrigger = page.locator('.account-trigger');
    this.accountNavigation = page.getByRole('navigation', { name: 'Account' });
    this.accountLink = page.getByRole('link', { name: 'Account', exact: true });
    this.accountLabel = this.accountTrigger.locator('.account-label');
    this.avatar = this.accountMenu.locator('.account-avatar');
    this.profileName = this.accountNavigation.locator('.account-full-name');
    this.profileAvatar = this.accountNavigation.locator('.account-avatar');
    this.chevron = this.accountTrigger.locator('.account-chevron');
    this.guestProfileIcon = this.accountLink.locator('.account-portrait svg');
    this.signInLink = this.accountNavigation.getByRole('link', { name: 'Sign in', exact: true });
    this.myBookingsLink = this.accountNavigation.getByRole('link', { name: 'My Bookings' });
    this.signOutButton = this.accountNavigation.getByRole('button', { name: 'Sign out', exact: true });
    this.wordmark = page.getByRole('link', { name: 'SpaceBook', exact: true });
    this.spacesHeading = page.getByRole('heading', { name: 'Find room for your next idea.' });
    this.pageBody = page.locator('body');
    this.myBookingsHeading = page.getByRole('heading', { name: 'My Bookings' });
    this.signInPrompt = page.getByRole('heading', { name: 'Sign in to see your bookings.' });
    this.noBookingsHeading = page.getByRole('heading', { name: 'No bookings yet.' });
    this.bookingsLoadError = page.getByRole('heading', { name: 'Could not load bookings.', exact: true });
    this.retryBookingsButton = page.getByRole('button', { name: 'Retry', exact: true });
    this.browseSpacesLink = page.getByRole('link', { name: 'Browse spaces', exact: true });
    this.cancellationDialog = page.getByRole('dialog', { name: 'Cancel this booking?' });
    this.keepBookingButton = this.cancellationDialog.getByRole('button', { name: 'Keep booking' });
    this.confirmCancellationButton = this.cancellationDialog.getByRole('button', { name: 'Yes, cancel booking' });
  }

  accountName(fullName: string): Locator {
    return this.page.getByRole('button', { name: `Account menu for ${fullName}`, exact: true })
      .getByText(fullName.trim().split(/\s+/u)[0]!, { exact: true }).and(this.accountLabel);
  }

  bookingRow(reference: string): Locator {
    return this.page.getByRole('article').filter({ hasText: reference });
  }

  bookingGroup(name: 'Upcoming' | 'Cancelled'): Locator {
    return this.page.getByRole('heading', { name: new RegExp(`^${name} \\(\\d+\\)$`) }).locator('..');
  }

  bookingGroupHeading(name: 'Upcoming' | 'Cancelled', count: number): Locator {
    return this.page.getByRole('heading', { name: `${name} (${count})`, exact: true });
  }

  bookingRowInGroup(name: 'Upcoming' | 'Cancelled', reference: string): Locator {
    return this.bookingGroup(name).getByRole('article').filter({ hasText: reference });
  }

  bookingReference(reference: string): Locator {
    return this.bookingRow(reference);
  }

  bookingSpaceName(reference: string): Locator {
    return this.bookingRow(reference).getByRole('heading', { level: 3 });
  }

  bookingStatus(reference: string, status: 'Confirmed' | 'Cancelled'): Locator {
    return this.bookingRow(reference).getByText(status, { exact: true });
  }

  bookingDetailsLink(reference: string): Locator {
    return this.bookingRow(reference).getByRole('link', { name: 'View' });
  }

  cancelBookingButton(reference: string): Locator {
    return this.bookingRow(reference).getByRole('button', { name: 'Cancel', exact: true });
  }

  async openSpaces(path = '/spaces'): Promise<void> {
    await this.page.goto(path);
  }

  async openAccountMenu(): Promise<void> {
    if (!await this.accountNavigation.isVisible()) await this.accountTrigger.click();
  }

  async focusAccount(): Promise<void> { await this.accountTrigger.focus(); }

  async pressKey(key: string): Promise<void> { await this.page.keyboard.press(key); }

  async setViewport(viewport: { width: number; height: number }): Promise<void> {
    await this.page.setViewportSize(viewport);
  }

  async reduceMotion(): Promise<void> { await this.page.emulateMedia({ reducedMotion: 'reduce' }); }

  async menuLayout() {
    return this.page.evaluate(() => {
      const trigger = document.querySelector('.account-trigger')!.getBoundingClientRect();
      const dropdown = document.querySelector('.account-dropdown')!.getBoundingClientRect();
      const name = document.querySelector('.account-full-name') as HTMLElement | null;
      const label = document.querySelector('.account-label') as HTMLElement;
      return {
        triggerRight: trigger.right, dropdownRight: dropdown.right, dropdownLeft: dropdown.left,
        pageWidth: document.documentElement.scrollWidth, viewportWidth: window.innerWidth,
        fullNameFits: !name || name.scrollWidth <= name.clientWidth,
        fullNameWraps: !!name && name.clientHeight > parseFloat(getComputedStyle(name).lineHeight),
        labelTruncated: label.scrollWidth > label.clientWidth
      };
    });
  }

  async clickSpacesHeading(): Promise<void> {
    await this.spacesHeading.click();
  }

  async openMyBookings(): Promise<void> {
    await this.openAccountMenu();
    await this.myBookingsLink.click();
  }

  async signOut(): Promise<void> {
    await this.openAccountMenu();
    await this.signOutButton.click();
  }
}
