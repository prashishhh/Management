# Office Management API

Backend-only Django REST Framework MVP for one Mac. Each feature owns its models,
serializers, views, migrations and tests. Shared dates, filtering, archive and
audit behavior live in `backend/core`. Django serves a JSON API and protected file downloads.

## First install

For the macOS package, backups, restore drills and upgrades, follow the [installation and recovery guide](deployment/README.md). The root URL opens the setup and recovery console.

### Developer setup

Use Python 3.13 and uv. From this folder run:

```sh
uv venv --python 3.13
source .venv/bin/activate
uv pip install -r requirements.txt
cd backend
python initialize.py
python manage.py createsuperuser
gunicorn --bind 127.0.0.1:8000 config.wsgi:application
```

The first two uv steps can be skipped in the existing checkout if the environment
is already installed. Activate it before running Python commands.
For later starts, activate the environment, enter backend and run only Gunicorn.
Use the same macOS account for setup and daily operation.

Data defaults to `~/Library/Application Support/OfficeManagement/`. To use a
disposable demo directory, export `OFFICE_DATA="$(mktemp -d)/office"` before initialization
and keep the same environment for subsequent commands. The initializer creates a
private signing secret and SQLite database and refuses nonempty directories.
Never rerun initialization to repair missing records. Stop the service and preserve
the entire data directory before migration or recovery. Use `python manage.py migrate`
for upgrades after making a verified backup.

**Use sample records until you have completed a restore drill on the target Mac.**
The health endpoint checks availability, not full integrity. Missing databases fail
closed. Uploaded files are local, with a 10 MiB limit, format validation and
SHA-256 verification at download and preview. Validation is not a malware scan.

## API

All paths below are relative to `http://localhost:8000/api/v1/`. Use one hostname
consistently. GET `auth/session/` returns a CSRF token and the current user.
Keep cookies and send the token as `X-CSRFToken` on writes. POST username and
password to the same path. Use the rotated token from the login response.
DELETE ends the session. Sessions expire after an hour of inactivity.

Send related record IDs as positive integers or decimal digit strings. Submit
each scalar form field once. The receipt upload endpoint accepts repeated
`files` fields. Employee and leave lists reject unknown or repeated filters.
Use `archived=true` or `archived=false` for archive-aware lists. Detail and
restore requests operate on the specified record independently of list filters.

| Path | Behavior |
| --- | --- |
| system/health/ | Public database availability check, HTTP 200 or 503 |
| recovery/ | GET mode and CSRF token, POST owner backup actions or recovery with setup token |
| recovery/download/?source=&name= | Owner-only download of one listed encrypted `.wcb` archive |
| schema/ | Owner-only OpenAPI schema |
| auth/password/ | POST current_password and new_password to change your own password |
| staff/ | Owner creates, lists and patches staff accounts, including deactivation |
| employees/ | Staff directory and owner-only private fields and editing |
| employees/choices/ | Owner-only department and position names |
| employee-leaves/ | Owner-only leave records, filter by employee, category and status |
| expenses/ | NPR expense register, searchable by code, title, category, method, vendor and description |
| expense-categories/ | List categories or create one as owner |
| expenses/{id}/receipts/ | POST files as repeated multipart fields |
| expenses/summary/ | Totals by month, year, category and payment method |
| expenses/export/ | Owner-only PDF or Excel download |
| income/ | Owner-only NPR income register with the same search, filters, summary/, export/ and archive as expenses |
| income-categories/ | List or create income categories |
| income/{id}/attachments/ | POST files as repeated multipart fields |
| letters/{id}/pdf/ | Outgoing letter with text as a PDF, on the letterhead when one is set |
| letters/letterhead/ | Owner-only GET, POST (one A4 portrait page) or DELETE |
| documents/check/ | POST a file to validate it and preview its first page. Nothing is stored |
| letters/ | IN and OUT registers, filter by direction and status |
| documents/ | Multipart upload with title, category, file and optional employee, expense or letter ID |
| documents/{id}/preview/?page=1 | Authenticated PNG preview of one page |
| documents/{id}/download/ | Authenticated, verified attachment download |
| payroll/ | Owner-only history, filter by employee and kind (rate, payment, advance, deduction) |
| payroll/statement/ | Owner-only monthly estimate, requires employee and month |
| dashboard/ | AD or BS totals through today and recent records |
| reports/summary/ | Owner-only cross-module report |
| reports/export/ | Owner-only PDF or Excel summary |
| audit/integrity/ | Owner-only database, business record and attachment checks |
| audit/ | Owner-only change history for business records |

Business lists use page (25 rows) and search. Only owners can list archived records with archived=true. Filter by from/to
on employees (joining date), expenses, letters and payroll. Dates accept
`2024-04-13` or `BS:2081-01-01`. Responses include both calendars where applicable.
The supported range is limited by the bundled conversion library.

Both roles can enter and edit expenses and correspondence. Only owners archive
with DELETE or restore with POST to `{id}/restore/`. Staff can upload and read
attachments for active expenses and letters only. Company and HR files are private
to owners. Use the batch endpoint below or link individual documents with their expense ID.
Payroll entries and file contents are immutable. Archive and replace to correct.
Payroll is recorded separately and does not automatically create expenses.

Income is visible to owners only, in every endpoint: the register, dashboard,
reports, documents, audit and exports. Net is income less expenses. It leaves out
payroll, because salaries may also be recorded as expenses.

The letterhead is a private document in the Letterhead category. The newest
current one is used, so it is included in backups. Every PDF export is printed on
it. Its description holds the company details written at the top of Excel exports. It is never part of this
repository. Letter text can be edited until the letter is sent.

## Dashboard and reports

The dashboard uses today's date in Kathmandu. AD is the default. Pass
`calendar=BS` for Bikram Sambat month and year boundaries. Totals exclude future
and archived expenses. The dashboard returns up to five recent expenses, letters
and permitted documents. Only the owner sees pending leave, backup status and the
first five recorded future payments in the next 30 days. These are dated ledger
entries, not predicted salary dates. Backup status shows the latest verified local snapshot and optional destination results after setup.

The owner's reporting endpoints accept either both inclusive `from` and `to`
dates or neither. The default range is month-to-date. The calendar option sets
the default period and expense buckets. Explicit dates use ISO AD or a BS: prefix.
For example, GET `reports/summary/?from=2024-04-13&to=2024-05-13&calendar=BS`.
Use the same filters on `reports/export/` with `type=pdf` or `type=xlsx`.

The summary uses active records and their current statuses. It counts joins and
departures by employment date, leave requests overlapping the range, letters by
letter date and documents by local upload date. Payroll uses transaction dates.
Salary rates are excluded. Payments, advances and deductions remain separate
from expenses because the registers may overlap. Totals grouped by month, year,
category and payment method are alternate views of the same expenses.

## Audit and integrity

Before upgrading, stop Gunicorn, verify an independent backup of all office data
and run `python backend/manage.py migrate` from the root with the environment active.
Migration audit.0002 preserves previous events. Actor names and correction reasons
are blank for older events where the original information was never recorded.

- Owners can query `audit/?resource=expenses.expense&record_id=42`. Additional
  filters are actor ID, action, inclusive from/to dates and search by actor name,
  resource, action or reason. Results are newest first. Record IDs are scoped to
  their resource.
- Use the optional `X-Change-Reason` request header for business record updates,
  archives and restores. Limit it to 300 characters and keep secrets out. Changes
  and their audit events share a transaction. New events capture the actor's name
  at the time. Successful API logins, logouts, document downloads, previews and
  exports are logged. An export event records generation, not delivery.
- GET `audit/integrity/` runs a read-only scan. It checks SQLite structure and
  foreign keys, compares registered business records with available snapshots,
  and checks stored file hashes, including archived attachments. Missing history,
  older events without snapshots and possible inconsistencies return `review`.
  Inspect the issues before deciding what to do. An unlinked file may still
  contain valuable information. The scan never deletes or repairs files.
- Standard application and ORM operations block editing or deleting audit events
  and hard deletion of business records. Someone with direct access to SQLite
  could still change the database. The scan does not prove authenticity or
  compare derived fields and information omitted from audit snapshots. It needs
  a working database and does not replace independent backups or disaster recovery.

Run `pytest backend/reports backend/audit -q` to check Phases 7 and 8.

## Upgrading letters, documents and payroll

Stop Gunicorn and verify an independent backup of the data directory first.
From the project root with the virtual environment active, run
`uv pip install -r requirements.txt`, then `python backend/manage.py migrate`.
Restart the service after `python backend/manage.py migrate --check` passes.
Existing files stay in place. Existing payroll entries use their original
transaction date for period allocation. No previous reference is renumbered.

## Letter register

POST direction (IN or OUT), date, party and subject to letters/. Optional fields
include remarks, reference and status. Incoming correspondence can also have
a sender_reference separate from the office's permanent reference.

- IN defaults to Received. It may progress through In review and Replied to
  Closed. Intermediate steps are optional.
- OUT defaults to Draft. Mark a draft Sent or Cancelled. A sent letter may
  become Delivered. Recording an existing letter directly at its current status
  is supported. No email or physical delivery is triggered.
- Date, direction and reference are immutable. After issue, cancellation or
  closure, party, subject and sender reference are fixed. Remarks remain editable.
- Default numbering is OFF/OUT/2025/0001. Configure OFFICE_LETTER_PREFIX
  (1–30 characters), OFFICE_LETTER_YEAR (AD or BS) and OFFICE_LETTER_DIGITS
  (minimum width, 1–10). Each prefix, year and direction has an independent
  sequence. Manual references are Unicode-normalized and uppercased. Archiving
  preserves their reservation.
- Search by reference, sender reference, subject, party or remarks. The
  attachment_count counts unarchived documents. Upload scans via documents/
  using the letter ID. View the change history using the owner's audit endpoint.

## Document archive

Submit one multipart file per request with title, category, optional description
and at most one linked employee, expense or letter ID. An unlinked document
belongs to the owner's private archive. Use the category, employee, expense,
letter and upload-date from/to filters or search title, filename, category and
description. Owners can PATCH title, category and description only.

PDF, PNG and JPEG uploads are validated offline in a separate process.
Images must be single-frame and at most 25 megapixels. The PDF check opens the
document and its first page. Previews render the requested page as PNG using a
one-based page number. If a stored file disappears, retrieval returns 404.
A checksum mismatch returns 409. Existing uploads are not rewritten by migration.
Archive and upload a replacement to correct damaged content.

## Payroll ledger

Only owners can access payroll. POST an employee ID, kind, date and positive
NPR amount. Optional fields are reference, period_on and note. Use a distinct
reference for each transaction. Reusing an active reference is rejected.
An otherwise identical payment without a reference is also rejected.
Archive incorrect entries and record replacements. Restoration rechecks conflicts.

- A rate is a monthly salary effective on its date. Record changes as new
  entries. Each employee can have one active rate per effective date.
- For payment, deduction and advance, date is the actual transaction date.
  period_on defaults to date. Set it to a date within employment in the month
  being settled to record a later payment. History filters use transaction dates.
- GET `payroll/statement/?employee=1&month=2025-05` or use `month=BS:2082-02`.
  Active advances and deductions reduce that month's gross. Subtract payments
  to find the remaining balance. Negative balances retain the overpayment.
  Advances are applied once to the selected period. There is no automatic
  cross-month carry or loan installment schedule.
- For a partial month or a rate change during the month, the default result
  has null gross, net and balance and a proration_required basis. Only if the
  office uses inclusive calendar days, add `prorate=calendar`. This weights
  each day's salary rate by the number of days in the selected calendar month
  and rounds once to two decimal places, half up. Missing or conflicting salary
  history leaves the estimate unresolved.
- Statements are live estimates. They do not finalize payslips, move money,
  calculate taxes or statutory contributions, or deduct leave automatically.

Run `pytest backend/letters backend/documents backend/payroll -q` for these
modules. The full suite also exercises upgrades of preexisting records.

## Expense management

For an existing installation, stop Gunicorn and verify an independent copy of
the data directory before upgrading. Activate the virtual environment and run
`uv pip install -r requirements.txt` followed by `python backend/manage.py migrate`
from the project root. Expense migration 0002 preserves existing category names
and receipt relationships, and adds an amount constraint and register index.

Example POST to `expenses/` with a session and CSRF token:

```json
{
  "title": "Office supplies",
  "amount": "1250.75",
  "date": "BS:2081-01-01",
  "category": "Stationery",
  "payment_method": "Cash",
  "vendor": "Example Shop"
}
```

- Use NPR amounts from 0.01 through 999999999999.99 with up to two decimal
  places. Send decimals as strings. Vendor and description are optional.
  The API assigns an EXP code and returns both dates and an active receipt count.
  PATCH only writable fields. Corrections retain before and after audit snapshots.
- Owners and staff can record new category names when saving expenses. Only
  owners can register categories in advance using POST to expense-categories/
  with a name. Existing entries retain their category when another entry changes.
- Attach 1–10 PDF, JPEG or PNG receipts per multipart request using the repeated
  field `files` at `expenses/{id}/receipts/`. Each file is limited to 10 MiB.
  Use `documents/?expense=ID` for metadata and the document download route for
  files. Attached documents stay linked when an expense is archived and restored.
- List by newest transaction date first. Use `search`, `category`, `payment_method`,
  `vendor` (substring), inclusive `from` and `to`, `min_amount`, `max_amount` and
  `has_receipt=true|false`. Use each parameter once. The list accepts `page`
  and owners can also list archived expenses using `archived=true`.
- Summaries and exports apply the same filters to all matching active records,
  regardless of pagination. `expenses/summary/?calendar=BS` groups by Bikram
  Sambat months and years. Default grouping and the dashboard use AD.
- Use `expenses/export/?type=xlsx` for the full register with descriptions or
  `expenses/export/?type=pdf` for a compact register. Receipts are counted,
  not embedded. PDF rendering uses macOS Arial Unicode. Set `OFFICE_REPORT_FONT`
  to a compatible local Unicode font path if necessary.

Run `pytest backend/expenses -q` for the Phase 3 tests.

## Employee management

For an existing installation, stop Gunicorn, verify an independent backup of the
full data directory, then run `python manage.py migrate` from backend. Migration
0002 builds department and position tables from existing names without changing
employee IDs. Reversing the migration drops new fields and leave records.

Create an employee with full_name, department, designation and joined_on. For example:

```json
{
  "full_name": "Example Employee",
  "department": "Finance",
  "designation": "Accountant",
  "joined_on": "BS:2081-01-01"
}
```

- The API generates a stable employee_code. Search by code, name, department or
  designation. Filter by department, designation and active=true or false. Only
  owners can filter by joining date with from/to.
- Staff see only id, employee_code, full_name, department, designation and active.
  Employee records and application user accounts have independent lifecycles.
- An owner can create new department and position names by using them in a profile.
  The existing address field holds the current address. The permanent_address,
  phone, email and identification fields are optional. Submit identification_type
  and identification_number together. They are normalized to uppercase and kept
  unique as a pair across active, inactive and archived records. Identification
  numbers are stored in local SQLite. Audit snapshots record only whether one
  was supplied.
- Upload a photo or agreement via documents/ with the employee ID. PATCH the
  employee's photo field with the ID of their active PNG/JPEG document, or null
  to clear the photo. Download files via the protected documents endpoint.
  Use documents/?employee=ID and payroll/?employee=ID for the owner's history.
- Use PATCH with active=false and optional left_on for departure. Reopening an
  employee requires clearing left_on. Archiving hides the profile separately
  and preserves its document and payroll links. Use writable fields only.
- For employee-leaves/ send employee (ID), category, start_on, end_on and
  optional reason and status. Status defaults to pending. Approved and pending
  periods cannot overlap for one employee. Rejected requests do not reserve
  dates. Counts include both endpoints and weekends. Inactive employees require
  a departure date for historical leave. Archiving an employee freezes leave
  changes until restoration. Restoring leave rechecks dates and overlap.
- No statutory leave allowances, holiday calendars or payroll adjustments are
  inferred from leave records.

Run `pytest backend/employees -q` from the project root for the Phase 2 tests.

## Authentication and authorization

An owner is an active Django superuser. Other active users have the office staff
role, independent of the Django admin is_staff flag. The staff API accepts only
username, password and is_active. Owners can reset a staff password with PATCH
to staff/{id}/. Resets and deactivation remove that user's active database
sessions. Re-enabling requires a fresh login. A self-service password change
rotates the current session key and invalidates other sessions. Staff account
changes and password changes are audited without storing passwords or hashes
in the audit records.

Login allows 10 POST requests per minute per anonymous client address
(or per user when already signed in). Password changes allow 5 requests per
minute per user. Successful attempts count. These limits use process-local
memory for the single-worker localhost setup. All anonymous browsers on the same
loopback address share the limit. HTTP 429 includes Retry-After. Keep the server
bound to loopback. Network deployment would require separate configuration.

Run `pytest backend/accounts -q` to check Phase 1 independently.

## Verification

From the project root with the virtual environment active:

```sh
pytest -q
python backend/manage.py makemigrations --check --settings=config.testing
python backend/manage.py spectacular --validate --fail-on-warn --settings=config.testing --file /tmp/office-api.yml
```

Tests isolate the database and uploads. The recovery drill in
`backend/backup/tests/browser_flow.py` runs through Django's HTTP test client.
It creates an owner, employee, leave, expense, receipt, letter, scan and payroll
entries, backs them up and simulates loss of the office directory. After import
it checks session revocation, reports, balances, file retrieval, audit integrity
and the next letter number. The [package smoke test](deployment/README.md)
runs the same drill with the bundled interpreter.

## Scope

The packaged console handles owner setup, backup and restore. Staff workflows
remain API-only. Statutory payroll rules, leave balances and LAN access are outside this MVP.
