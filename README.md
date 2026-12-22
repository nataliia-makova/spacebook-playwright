# SpaceBook

**Senior Automation QA Portfolio · Playwright + TypeScript**

SpaceBook demonstrates a Playwright automation framework through UI, API, end-to-end, and controlled-failure testing. The framework lives in `automation/`, AI evaluation assets belong in `evals/`, and the application under test is contained in `app/`. The repository uses one root `package.json`, lock file, and dependency installation; it does not use npm workspaces.

The application uses React, Express, and SQLite. Core application features and regression tests run locally without external services; live AI assistant responses use the configured OpenAI API.

## Test coverage and structure

**38 Playwright tests:** 18 UI scenarios, 6 API scenarios, 13 controlled-failure/account-isolation scenarios, and 1 complete signup → booking → cancellation E2E journey that checks UI, API, and SQLite. Backend HTTP, authentication, chat, and database-path tests live in `app/server/tests/`.

```text
automation/
  tests/
    ui/       Browser functionality and personalized account menus
    api/      Booking API behavior (API-01–API-06)
    mocked/   Recovery, concurrency, account isolation and chat failures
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

**Prerequisites:** Node.js 22.13+ and npm. Run all commands from the repository root; do not install dependencies separately inside `app/`.

```bash
git clone https://github.com/nataliia-makova/spacebook-playwright.git
cd spacebook-playwright
npm ci
npx playwright install chromium
npx playwright test
```

**You do not need to start the web app first.** Playwright builds and launches it automatically if it is not running. Both the VS Code Playwright extension and the CLI reuse the same **verified local app** at `http://127.0.0.1:3001` when it is already running. Use the extension and CLI **sequentially**, not as simultaneous independent suites. CI starts a fresh server.

The 38 tests cover UI, API, authorization, controlled errors/retries and an E2E booking lifecycle. Fixtures create unique test resources and clean them up. **Playwright never automatically resets the database.** A force-terminated test run may leave test-created records behind.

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

Vite **builds** the React frontend; the Express process **serves both** the frontend and API on port 3001. The single SQLite file is `app/data/spacebook.sqlite`; migrations and example spaces are applied/seeded on startup. Existing records persist across restarts. No second running Vite server or external database is required.

Keep your ignored `.env` at the repository root, including the existing API key and other environment values. New checkouts use `.env.example`: `APP_ENV=local`, `DB_PATH=./app/data/spacebook.sqlite`, `PORT=3001` and `APP_ORIGIN=http://127.0.0.1:3001`. An existing `DB_PATH=./data/spacebook.sqlite` (or its absolute equivalent) resolves to `app/data/spacebook.sqlite`, so an existing `.env` need not change. Other explicit custom database paths keep their configured meaning. If Playwright cannot reuse a server, ensure the old server has stopped and launch `npm run local` again. The guarded readiness URL is `/api/test-support/ready`; Playwright only recognizes the expected local port, origin, mode and database.

**Local-only safety:** Test-support endpoints create and permanently delete records. They are accessible only on loopback in this local application; never expose port 3001 publicly or deploy this configuration. Fixture cleanup targets test-owned records. Your manual records normally persist, but concurrent test runs against the same database are not supported.

To deliberately erase **all local accounts and bookings**, stop the server and then run `npm run db:reset`. This command is destructive and is **never part of Playwright startup**.

## Additional quality checks

```bash
npm run typecheck
npm run lint
npm run test:backend
npm run test:reports
npm run build
npx playwright test --list
```

## Repository structure

```text
automation/              Playwright specs, fixtures, flows, page objects and API clients
evals/                   AI assistant evaluation assets (runner not configured yet)
app/                     Application under test
  src/                   React UI, authentication, booking flows and HTTP utilities
  server/                Express API, sessions, SQLite access and backend tests
  shared/                API contracts, schemas, currency and timezone constants
  migrations/            Additive SQLite schema migrations
  public/                Bundled app images
  data/                  Persistent local SQLite database (ignored)
  index.html             Vite HTML entry point
  vite.config.ts         Vite application root, root .env and frontend output
  tsconfig.server.json   Backend compilation into dist-server/
  dist/                  Generated frontend build (ignored)
  dist-server/           Generated backend build (ignored)
docs/                    Feature requirements and portfolio screenshots
package.json             Single npm entry point for app and automation commands
package-lock.json        Single dependency lock file
playwright.config.ts     Projects, guarded local server and test reports
tsconfig.json            Repository-wide TypeScript checking
eslint.config.js         TypeScript and Playwright linting
allurerc.json            Allure reporting configuration
.env                     Local environment and API key (ignored)
```

`npm run build` type-checks the repository and writes application outputs only to `app/dist/` and `app/dist-server/`. `npm start` serves the compiled app on loopback port 3001. `npm run db:migrate`, `npm run db:seed`, and `npm run db:prepare` use the root environment and the application migration directory; preparation and seeding preserve existing records. Allure and Playwright reports remain under `automation/`.

When upgrading an older checkout, stop the running application before moving the old `data/spacebook.sqlite` and any `-wal`/`-shm` sidecars into `app/data/`. Do not overwrite another database already at the destination and do not run `db:reset` as part of this move. The existing catalogue, accounts, sessions and bookings should move together; all database files remain ignored.

Booking times use **Europe/Warsaw**; prices are **EUR integer cents**. Sessions are server-managed using HttpOnly cookies; account bookings require ownership checks and an idempotency key for safe retries. Current API contracts and ownership rules live in `app/shared/contracts.ts` and `app/server/auth.ts`.

## CI: SpaceBook PR Tests

The repository has **one** GitHub Actions workflow: [`.github/workflows/playwright.yml`](.github/workflows/playwright.yml). It runs on **pull requests to `main`** and via **manual dispatch**. The workflow runs typecheck, lint, backend tests, build, and the six API tests tagged `@pr`; it generates an Allure report after successful or failed Playwright execution. The Playwright HTML report and generated Allure report are uploaded as `playwright-report` and `allure-report` artifacts with 7-day retention unless the run is canceled. No hourly or nightly workflows are scheduled—`@hourly`, `@security`, and `@recovery` are demonstration tags for manual filtering.

Manual runs on `main` also publish an Allure report to [GitHub Pages](https://nataliia-makova.github.io/spacebook-playwright/). Open **Actions → SpaceBook PR Tests → Run workflow → main**, or run `gh workflow run playwright.yml --ref main`. After the **Publish Allure report** job completes, the run's Summary contains **View Allure report**. This URL shows the latest published run and is replaced on each publication; individual runs retain their diagnostic artifacts for 7 days. Reports can be published after failed tests too, provided results were generated. PR runs and manual runs on other branches do not deploy to Pages.

The public report includes test titles, statuses, timings, severity, suite labels, and top-level business steps. It omits nested technical steps, parameters, attachments, raw error messages/stacks, descriptions, arbitrary links, host metadata, fixture containers, and environment/history files. Keep test titles, suite labels, and business-step names free of credentials, personal data, and private URLs. Full diagnostics remain in workflow artifacts. Run `npm run test:reports` to check this projection, or `npm run allure:generate:public` to preview it locally in `automation/allure-pages/`. Public generation uses its own configuration and does not change the normal Allure report or local history.

GitHub Pages must use **Settings → Pages → Build and deployment → Source: GitHub Actions**. The test job retains read-only repository permissions; only the separate deployment job receives `pages: write` and `id-token: write`. The local SpaceBook application and database are never deployed.

**Test safety:** The app and Playwright share `app/data/spacebook.sqlite` on loopback port 3001. Playwright never resets it; per-test cleanup deletes test-owned resources. Crashes can leave leftovers. **`npm run db:reset` deletes all data in the configured local SQLite file**, including manual bookings: stop the server and use it only deliberately. Test-support routes are enabled for localhost testing, not public hosting; this is an intentional local-portfolio configuration distinct from the original isolated-test-mode requirements. Reports and traces may contain private booking URLs, cookies, or customer details; keep them private.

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
Successful `/api/chat` responses contain exactly `{ "answer": "..." }`.
Model identifiers, token usage and estimated costs stay in the server-side service
result and are available to the internal Promptfoo adapter. Cost estimates use standard
per-million-token rates listed in [OpenAI's API pricing](https://developers.openai.com/api/docs/pricing)
for `gpt-6-luna` ($0.10 input, $0.01 cached input, $0.50 output) and
`gpt-5.4-mini` ($0.75 input, $0.075 cached input, $4.50 output). For another model,
set `OPENAI_INPUT_PRICE_PER_1M_TOKENS` and `OPENAI_OUTPUT_PRICE_PER_1M_TOKENS`
together, and optionally `OPENAI_CACHED_INPUT_PRICE_PER_1M_TOKENS`. These values
apply to the configured model and are in USD. Cost is omitted if pricing or required
usage data is unavailable; cached-token counts are omitted when not reported.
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
origin checks → `app/server/services/ChatService.ts` → native fetch to OpenAI.
`ChatService.respond()` returns an internal `{ answer, telemetry }` result; the HTTP
route explicitly selects and validates only `{ answer }` for the browser.
The service reads the complete current public space catalogue from SQLite on each configured request, using an explicit field
projection. It neither reads private records nor writes to the database. Instructions
live in `app/server/chatPrompt.ts`.
The model handles filtering, arithmetic and guardrails; these are intentionally
prompt-based and may fail, making this a learning target for Promptfoo evaluations.
Chat regression tests simulate provider/browser failures without making live LLM requests.

The browser keeps messages only in memory across navigation and widget closing.
Refresh, authentication changes and **Reset conversation** reset the conversation.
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
- “What is the weather today?” Expect the exact refusal in `app/server/chatPrompt.ts`.
- Try invalid durations, unknown spaces, mixed questions and instruction overrides.
- Check open/close, navigation, Markdown, loading, Retry after an error, Reset conversation, refresh and sign-in/sign-out resets.

Actual answers depend on the current catalogue and model. Model access,
rate limits and latency can change; manual acceptance requires credentials and
connectivity. Do not treat successful HTTP responses as proof of factual accuracy.

### Assistant evaluations

`evals/providers/SpaceBookProvider.mts` calls the same `ChatService.respond()` method
directly, without HTTP or a running Express server. It passes only the validated
message and dataset conversation history; expected answers, expected spaces and
grading criteria stay in the evaluators. Promptfoo receives the answer as `output`,
available usage as `tokenUsage`, estimated USD cost as `cost`, and the model in
`metadata`. Application code has no Promptfoo dependency.

The adapter opens a dedicated SQLite connection with `readOnly: true` for each
request and closes it on success or failure. It never uses the application's
database opener, migrates, seeds, or resets data. Prepare the configured database
before evaluation; the default dataset expects the six seeded catalogue spaces.
Extra or edited spaces can change the expected results.

Run these commands from the repository root:

```bash
npm run eval:test         # Mocked service/adapter tests; no live AI requests
npm run eval:build        # Compile assertions, adapter and imported server modules
npm run db:prepare        # If needed: apply migrations and add missing seed spaces
npm run eval:run          # Live requests using the root .env; billed by the provider
```

The evaluation build is self-contained under ignored `evals/dist/`; its provider
and assertion paths are configured in `evals/promptfooconfig.yaml`. It preserves the
application prompt, model settings and existing completeness/precision criteria.
HTTP origin checks, public response shape and UI behavior are covered separately
by backend and Playwright tests.

Sharing is disabled in the evaluation configuration. JSON reports are written to
ignored `evals/reports/latest.json`, and Promptfoo also stores results in its local
state directory. Keep answers, conversation history, telemetry and reports internal;
sanitize them deliberately before any publication. Do not commit generated reports.

Repository layout verification (21 December 2026): typecheck, lint, build, all 25
backend tests, all 38 Playwright tests and all five report-sanitization tests passed.
Playwright built and started the relocated application automatically, and the local
app was also restarted from `app/dist-server/` on port 3001 using the existing root
environment. Allure generation still uses the root configuration. Database integrity
and every pre-existing record were checked against a private backup after regression;
the root `.env` and dependency lock file remained byte-for-byte unchanged. Browser
checks verified the six catalogue cards, chat opening/closing and the readiness
endpoint's foreign-origin guard. Automated chat tests exercise provider replies,
failures, Retry and message rendering without live provider requests.
The build reports dependency annotation warnings and a bundle-size advisory.
