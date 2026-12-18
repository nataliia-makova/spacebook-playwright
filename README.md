# SpaceBook

**Playwright + TypeScript QA Automation Portfolio**

SpaceBook is a purpose-built full-stack web application used to demonstrate a Playwright automation framework. The main focus of this repository is test automation: UI, API, end-to-end, and controlled-failure testing.

The application uses React, Express, and SQLite. It runs locally and requires no external database or cloud services.

## Test coverage and structure

**20 Playwright tests:** 9 UI scenarios, 6 API scenarios, 4 controlled-failure/account-isolation scenarios, and 1 complete signup → booking → cancellation E2E journey that checks UI, API, and SQLite. Six additional backend tests live in `server/tests/`.

```text
automation/
  tests/
    ui/       Browser functionality (UI-01–UI-09)
    api/      Booking API behavior (API-01–API-06)
    mocked/   Recovery, concurrency and account isolation (MOCK-01–MOCK-04)
    e2e/      Signup → booking → cancellation (E2E-01)
  fixtures/   Test-scoped accounts, scenarios, and cleanup
  flows/      Business actions, assertions, and Playwright test.step()
  pages/      Page objects and UI locators
  api/        Typed API clients
  data/       Test-data factories
  support/    TestDataManager and read-only SQLite verification
```

Specs remain business-readable: they call flow methods; flows hold assertions, page objects hold UI interactions, and API clients hold HTTP details. Fixtures create isolated data, and `TestDataManager` performs cleanup. See **[AGENTS.md](AGENTS.md)** for architecture and coding-agent conventions.

## Screenshots

These are real screenshots of the application and the Playwright HTML report, captured on 5 November 2026.

### Full test report

![Playwright HTML report showing 20 passed tests and no failures](docs/screenshots/playwright-report-20-passed.png)

### Test steps and reporting

The expanded `UI-06` test shows scenario-level `test.step()` actions, timing, and the relationship between the spec, flow, and page-object layers.

![Playwright UI-06 booking test steps in the HTML report](docs/screenshots/playwright-test-steps.png)

### Application under test

The SpaceBook booking page, with selectable dates, available time slots, and pricing.

![SpaceBook Daylight Studio booking page](docs/screenshots/spacebook-booking-page.png)

## Run the Playwright tests

**Prerequisites:** Node.js 22.13+ and npm.

```bash
git clone https://github.com/nataliia-makova/spacebook-playwright.git
cd spacebook-playwright
npm ci
npx playwright install chromium
npx playwright test
```

**You do not need to start the web app first.** Playwright builds and launches it automatically if it is not running. Both the VS Code Playwright extension and the CLI reuse the same **verified local app** at `http://127.0.0.1:3001` when it is already running. Use the extension and CLI **sequentially**, not as simultaneous independent suites. CI starts a fresh server.

The 20 tests cover UI, API, authorization, controlled errors/retries and an E2E booking lifecycle. Fixtures create unique test resources and clean them up. **Playwright never automatically resets the database.** A force-terminated test run may leave test-created records behind.

Run specific tests:

```bash
npx playwright test --project=api
npx playwright test --project=chromium
npx playwright test --grep @security
npx playwright test --grep @recovery
```

View the HTML report:

```bash
npx playwright show-report automation/playwright-report
```

Generate the Allure report from the test results:

```bash
npm run allure:generate
```

The generated report is saved to `automation/allure-report/` using `allurerc.json`.

## Explore the application manually (optional)

To use SpaceBook without Playwright:

```bash
npm run local
```

Open **http://127.0.0.1:3001/spaces** to browse, sign up, book, view My Bookings or cancel. Stop the server with **Ctrl+C**.

Vite **builds** the React frontend; the Express process **serves both** the frontend and API on port 3001. The single SQLite file is `data/spacebook.sqlite`; migrations and example spaces are applied/seeded on startup. Existing records persist across restarts. No second running Vite server or external database is required.

If an older `.env` exists, update it to match `.env.example`: `APP_ENV=local`, `DB_PATH=./data/spacebook.sqlite`, `PORT=3001` and `APP_ORIGIN=http://127.0.0.1:3001`. If Playwright cannot reuse a server, ensure the old server has stopped and launch `npm run local` again. The guarded readiness URL is `/api/test-support/ready`; Playwright only recognizes the expected local port, origin, mode and database.

**Local-only safety:** Test-support endpoints create and permanently delete records. They are accessible only on loopback in this local application; never expose port 3001 publicly or deploy this configuration. Fixture cleanup targets test-owned records. Your manual records normally persist, but concurrent test runs against the same database are not supported.

To deliberately erase **all local accounts and bookings**, stop the server and then run `npm run db:reset`. This command is destructive and is **never part of Playwright startup**.

## Additional quality checks

```bash
npm run typecheck
npm run lint
npm run test:backend
npm run build
npx playwright test --list
```

## Application structure

```text
src/          React UI, authentication screens, booking flows, HTTP utilities
server/       Express API, session authentication, SQLite access and backend tests
shared/       API contracts, schemas, currency and timezone constants
migrations/   SQLite schema migrations
public/       Bundled app images
docs/         Feature requirements
```

Booking times use **Europe/Warsaw**; prices are **EUR integer cents**. Sessions are server-managed using HttpOnly cookies; account bookings require ownership checks and an idempotency key for safe retries. See [Authentication and My Bookings requirements](docs/authentication-my-bookings-requirements.md) for further application behavior.

## CI: SpaceBook PR Tests

The repository has **one** GitHub Actions workflow: [`.github/workflows/playwright.yml`](.github/workflows/playwright.yml). It runs on **pull requests to `main`** and via **manual dispatch**. The workflow runs typecheck, lint, backend tests, build, and the six API tests tagged `@pr`; it generates an Allure report after successful or failed Playwright execution. The Playwright HTML report and generated Allure report are uploaded as `playwright-report` and `allure-report` artifacts with 7-day retention unless the run is canceled. No hourly or nightly workflows are scheduled—`@hourly`, `@security`, and `@recovery` are demonstration tags for manual filtering.

Manual runs on `main` also publish an Allure report to [GitHub Pages](https://nataliia-makova.github.io/spacebook-playwright/). Open **Actions → SpaceBook PR Tests → Run workflow → main**, or run `gh workflow run playwright.yml --ref main`. After the **Publish Allure report** job completes, the run's Summary contains **View Allure report**. This URL shows the latest published run and is replaced on each publication; individual runs retain their diagnostic artifacts for 7 days. Reports can be published after failed tests too, provided results were generated. PR runs and manual runs on other branches do not deploy to Pages.

The public report includes test titles, statuses, timings, severity, suite labels, and top-level business steps. It omits nested technical steps, parameters, attachments, raw error messages/stacks, descriptions, arbitrary links, host metadata, fixture containers, and environment/history files. Keep test titles, suite labels, and business-step names free of credentials, personal data, and private URLs. Full diagnostics remain in workflow artifacts. Run `npm run test:reports` to check this projection, or `npm run allure:generate:public` to preview it locally in `automation/allure-pages/`. Public generation uses its own configuration and does not change the normal Allure report or local history.

GitHub Pages must use **Settings → Pages → Build and deployment → Source: GitHub Actions**. The test job retains read-only repository permissions; only the separate deployment job receives `pages: write` and `id-token: write`. The local SpaceBook application and database are never deployed.

**Test safety:** The app and Playwright share `data/spacebook.sqlite` on loopback port 3001. Playwright never resets it; per-test cleanup deletes test-owned resources. Crashes can leave leftovers. **`npm run db:reset` deletes all data in the configured local SQLite file**, including manual bookings: stop the server and use it only deliberately. Test-support routes are enabled for localhost testing, not public hosting; this is an intentional local-portfolio configuration distinct from the original isolated-test-mode requirements. Reports and traces may contain private booking URLs, cookies, or customer details; keep them private.
