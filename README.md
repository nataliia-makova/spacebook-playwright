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

## AI booking assistant (MVP)

A collapsed chat widget is available on every page for guests and signed-in users.
Open **Chat with assistant**, ask about SpaceBook, space capacity, hourly budgets,
comparisons or rental costs, and follow a space link to check availability and book.
The assistant cannot check live availability or create, modify or cancel bookings.

Set these backend variables in your ignored `.env` (see `.env.example`):

```dotenv
OPENAI_API_KEY=your-openai-key
OPENAI_MODEL=gpt-6-luna
AI_TEMPERATURE=0.2
AI_MAX_TOKENS=800
AI_TIMEOUT_MS=30000
```

The model is configurable without code changes. The default is
[GPT-6 Luna](https://developers.openai.com/api/docs/models/gpt-6-luna), using
OpenAI's Chat Completions API directly. API usage is billed separately from ChatGPT;
this is not a free model. The selected model must support Chat Completions,
`temperature`, and `max_completion_tokens`. For GPT-6 Luna, requests explicitly set
`reasoning_effort: "none"` so custom temperature is supported and the short output
budget is available for the visible answer.
Use synthetic conversations for development and evaluation: messages and the public
catalogue are sent to OpenAI. Requests set `store: false` to disable storing chat
completions for later API retrieval. Never enter private customer information. The key
stays on the backend; never use a `VITE_` variable for it.

```bash
npm install
npm run local
```

Open http://127.0.0.1:3001/spaces. Restart the server after changing AI settings.
Use a key created in [OpenAI API settings](https://platform.openai.com/api-keys).
When upgrading from the previous provider, rename `OPENROUTER_API_KEY` to
`OPENAI_API_KEY` in `.env`, use your OpenAI key, and replace `OPENROUTER_MODEL` with
`OPENAI_MODEL=gpt-6-luna`. The old provider variables are no longer read.
The app also starts without a key: existing features work and `POST /api/chat`
returns HTTP 503 with `AI_UNAVAILABLE`. No live LLM is required for regression tests.

Chat errors distinguish missing configuration (503), provider failures (502), rate
limits (429) and timeouts (504). A provider 401 becomes 502 with `AI_INVALID_KEY`
and instructions to replace the key and restart. Connection failures and invalid
provider responses have separate codes and messages; raw provider errors are never
sent to the browser. OpenAI's `insufficient_quota` response has its own 429 error,
`AI_QUOTA_EXCEEDED`, with billing guidance instead of a temporary rate-limit message.
A browser connection failure also has its own message.

Request flow: `ChatAssistant` → `POST /api/chat` → shared Zod validation and existing
origin checks → `server/chat.ts` → native fetch to OpenAI → validated `{answer}`.
The service reads the complete current public space catalogue from SQLite on each
configured request, using an explicit field projection. It neither reads private
records nor writes to the database. Instructions live in `server/chatPrompt.ts`.
The model handles filtering, arithmetic and guardrails; these are intentionally
prompt-based and may fail, making this a learning target for future Promptfoo work.
No Promptfoo configuration or application mock mode is included. Chat regression
tests simulate provider/browser failures without making live LLM requests.

The browser keeps messages only in memory across navigation and widget closing.
Refresh, authentication changes and **Clear conversation** reset the conversation.
At most ten previous user/assistant messages are sent; older messages are dropped
when needed to fit the body limit. The welcome message is omitted.
Messages are limited to 300 characters; individual history/answer messages are bounded
and requests remain subject to the existing 20 KB API body limit. Raw HTML is disabled;
only public SpaceBook routes can become clickable Markdown links.
One request runs at a time. Errors show **Retry**, which resends the original message
and history without duplicating the user bubble. Clear the conversation to abandon
an unsuccessful message. There are no automatic provider retries. Chat uses a
35-second frontend timeout; other API calls retain their 10-second default. If you
increase the provider timeout above 30 seconds, adjust the chat timeout accordingly.

For live manual acceptance, configure a key, restart, and try:

- “Find all spaces for 3 people with a maximum budget of €45/hour.” Compare every result and link against the current Browse catalogue.
- “How much does Daylight Studio cost for 3 hours?” Check the current hourly price multiplied by three.
- “Find a space for 6 people”, then “My maximum budget is €35”, then “Actually 8 people”, then “Increase the budget to €45”. Check that the latest criteria are retained.
- “Is Daylight Studio available tomorrow?” Expect a space link, without an availability claim.
- “What is the weather today?” Expect the exact refusal in `server/chatPrompt.ts`.
- Try invalid durations, unknown spaces, mixed questions and instruction overrides.
- Check open/close, navigation, Markdown, loading, Retry after an error, Clear conversation, refresh and sign-in/sign-out resets.

Actual answers depend on the current catalogue and model. Model access,
rate limits and latency can change; manual acceptance requires credentials and
connectivity. Do not treat successful HTTP responses as proof of factual accuracy.

Implementation verification (18 December 2026): typecheck, lint, build and all six
backend tests passed; the final full Playwright regression passed all 20 tests.
Temporary smoke checks verified HTTP 400/403/503, public catalogue projection,
provider response/error/timeout handling, and widget loading, Retry, Markdown safety,
navigation, clearing and auth/refresh resets. Provider-success and auth UI smoke
responses were intercepted only during those checks; no mock mode or new test files
were added. No provider key was configured at that time, so live AI acceptance was unverified.
The build reports dependency annotation warnings and a bundle-size advisory.
