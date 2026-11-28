# Regulatory Reporting Test Automation

An end-to-end test automation framework built with Playwright and JavaScript. It tests a mock regulatory reporting portal (EMIR, MiFID II, CCAR, Basel III reports) across Chromium, Firefox and WebKit, with SQL Server integration, Cucumber BDD, and CI pipelines on Jenkins and GitHub Actions.

The portal is a set of static HTML pages, so the whole project runs locally with no web server and no backend.

## Tech stack

| Area | Tools |
|---|---|
| Test runner | Playwright Test (JavaScript, CommonJS) |
| BDD | Cucumber.js with Gherkin feature files |
| Database | SQL Server Express, `mssql` driver |
| Accessibility | `@axe-core/playwright` (WCAG 2 A and AA) |
| Config | `dotenv`, one env file per environment |
| CI/CD | Jenkins, GitHub Actions |
| Reporting | Playwright HTML, JUnit XML, custom area summary reporter |

## What it covers

- Locators, actions, assertions, hooks, and the Page Object Model
- Dropdowns (including cascading multi-select), file upload and download, iframes, tabs and popups
- Waiting strategies and network interception (mocking success, error and delayed responses)
- API testing and combined API plus UI checks
- Visual regression with per-browser screenshot baselines
- Custom fixtures, including database seed and teardown with parameterized queries
- DB-to-UI validation: the test reads the row from SQL Server and checks the page against it
- Cucumber BDD: scenario outlines, tags, data tables, scoped hooks
- Accessibility scans with axe-core
- Parallel, sharded and serial execution
- Trace viewer and a custom reporter that summarizes results per spec file
- A maker-checker approval workflow built as the capstone (see below)

## Project structure

```
.github/workflows/   GitHub Actions workflow
config/              Environment loader
cucumber/            Cucumber World class and hooks
db/                  SQL Server connection helper and SQL scripts
features/            Feature files and step definitions
fixtures/            Custom Playwright fixtures (login, DB seed/teardown, approvals)
mock-app/            The static HTML portal the tests run against
pages/               Page object classes
reporters/           Custom reporter (area-summary-reporter.js)
test-data/           Input files used by tests
tests/               Playwright specs
Jenkinsfile          Jenkins pipeline
playwright.config.js
cucumber.js
```

## Getting started

### Prerequisites

- Node.js (current LTS)
- SQL Server Express with TCP/IP enabled, only needed for the `@db` tests
- Commands below are written for PowerShell on Windows

### Install

```powershell
npm install
npx playwright install --with-deps
```

### Environment file

Create `.env.qa` in the project root. Env files are gitignored, so you create your own.

```
BASE_URL=<mock app location; the placeholder __DIRNAME__ is replaced with the project root>
TEST_USERNAME=<test login>
TEST_PASSWORD=<test password>
DB_SERVER=<SQL Server host>
DB_PORT=<SQL Server TCP port>
DB_NAME=RegReportingTestDB
DB_USER=<SQL login>
DB_PASSWORD=<SQL password>
```

The file loaded is `.env.<TEST_ENV>`, and `TEST_ENV` defaults to `qa`. To use `.env.dev`:

```powershell
$env:TEST_ENV = 'dev'
```

### Database setup

Only the `@db` tests need this. Create the database and the two tables:

```sql
CREATE DATABASE RegReportingTestDB;
GO
USE RegReportingTestDB;
GO

CREATE TABLE dbo.FilingStatus (
    ReportId    varchar(20) NOT NULL PRIMARY KEY,
    ReportType  varchar(20) NULL,
    Status      varchar(20) NULL,
    SubmittedBy varchar(50) NULL
);
GO
```

Then run `db/ReportAuditLog.sql`, which creates the audit table with a foreign key to `FilingStatus`.

Tests create their own rows with unique IDs and delete them afterwards, so the tables should be empty between runs.

## Running tests

| Goal | Command |
|---|---|
| Everything, all browsers | `npx playwright test` |
| One browser | `npx playwright test --project=chromium` |
| One file | `npx playwright test tests/maker-checker.spec.js` |
| Skip database tests | `npx playwright test --grep-invert '@db'` |
| Headed | `npx playwright test --headed` |
| Debug with Inspector | `npx playwright test --debug` |
| Update visual baselines | `npx playwright test --update-snapshots` |
| Cucumber scenarios | `npm run test:bdd` |
| Open the HTML report | `npx playwright show-report` |

Quote `'@db'` in PowerShell. Unquoted, it is read as a variable.

When the `CI` environment variable is set, the config switches to one worker and two retries, the same as the pipelines. To reproduce that locally:

```powershell
$env:CI = 'true'
```

Clear it afterwards with `Remove-Item Env:CI`, or local failures get retried and hidden.

## Capstone: maker-checker approval workflow

A common control in regulatory reporting: one person prepares a report, a different person approves it, and only then does it count as submitted.

- **Maker** submits a report from `submit-report.html`. It is saved as `Pending Review`.
- **Checker** opens `review-queue.html` and approves it (status becomes `Submitted`) or rejects it with a required reason (status becomes `Rejected`).
- **Self-approval is blocked.** The buttons are disabled with an explanation, and the approve and reject handlers also refuse to act, so the rule does not rely on the interface alone.
- **Audit trail.** Every step is recorded and shown on `audit-trail.html`, newest first. Status badges on `reports.html` link to it.
- **Form validation.** Report type, at least one jurisdiction, both dates, a sensible date range and a positive amount are required.

Mock accounts: `maker1` (maker) and `checker1` (checker), plus `reportadmin` and `devadmin` for the older specs. These are fake accounts for the mock app, and their passwords are in `mock-app/login.html`.

The pages keep state in the browser: reports in `localStorage` under `pendingReports`, and the signed-in user in `sessionStorage`. The app does not talk to SQL Server. The `@db` tests seed the database, copy the rows into the app the way a backend would, and check the pages against what the database holds. They also check constraints directly, for example that an audit entry cannot reference a report that does not exist.

Specs: `tests/maker-checker.spec.js` runs anywhere, and `tests/maker-checker-db.spec.js` needs SQL Server.

## CI/CD

### Jenkins

The `Jenkinsfile` installs dependencies and browsers, runs the full suite with a 20 minute limit, publishes JUnit results to Jenkins' test trend graph, and archives the HTML report and traces. Environment values come from Jenkins Credentials, never from the repository. Failure and recovery emails go out through the Email Extension plugin. Jenkins runs on the same machine as SQL Server, so it runs the `@db` tests too.

### GitHub Actions

`.github/workflows/playwright.yml` runs the tests on a GitHub-hosted Windows runner with values from repository secrets. Hosted runners cannot reach a local SQL Server, so the `@db` tests are meant to be excluded there with `--grep-invert '@db'`. That split is still being wired up.

## Known issues

- In full parallel local runs, a handful of WebKit tests time out on the first attempt and pass when run alone or retried. The cause is not found yet. CI retries twice, which hides it, so it is worth fixing properly.

## Author

Husein Bobade, QA engineer working in regulatory reporting. [GitHub](https://github.com/husenmiyanbobade)
