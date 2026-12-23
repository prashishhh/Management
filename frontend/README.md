# WeCan Management frontend

React and Vite workspace. The visual tokens in src/styles/global.css follow the Apple-inspired design reference. Features are organized by business area, with shared layout and UI components under src/components.

Run `npm install` then `npm run dev` inside frontend. The development server proxies /api to Django at http://127.0.0.1:8000. Run `npm run build` for a production build.

## Employees

Open `/employees` and press Cmd+K or Ctrl+K to search. Staff can browse the public directory. Owners can manage profiles, photos, documents and leave, review payroll and change history, and restore archived employees. The views, model helpers and API calls live under `src/features/employees`.

Run `node --test tests/*.test.js` from the frontend directory for unit tests. To exercise the frontend API client against Django, activate the backend virtual environment and run `python tests/employee-preview.py --test` from the same directory. This requires installed frontend and backend dependencies and free local ports 8011 and 5181. The test uses a temporary database and media folder. Omit `--test` for an interactive preview with temporary credentials and press Enter to stop it.

## Expenses

Open `/expenses` for the searchable register. Both roles can add and edit expenses, upload receipts, and review filtered NPR totals. Owners can also create categories in advance, export matching current expenses, inspect history, and archive or restore records. A receipt upload happens after saving the expense. If it fails, retry in Receipts on the saved expense.

The isolated `python tests/employee-preview.py --test` command above exercises the employee, expense and letter registers. For the optional desktop and mobile browser suite, install Playwright Core and its Chromium browser in a test environment, then run `python tests/employee-preview.py --browser`. The suite was tested with playwright-core 1.54.2 and Chromium build 1181.

## Income

Open `/income` as an owner. It uses the expense views with the settings in `src/features/expenses/model/books.js`.

## Choosing files

Every upload uses `src/features/registers/components/FileChooser.jsx`. It shows the name, size and first page of each file, then waits for OK or Cancel. Nothing is stored before OK. In a form that is not saved yet, OK keeps the files ready and saving the form uploads them.

## Letters

Owners set the letterhead with **Letterhead** on the letters page. Outgoing letters with letter text have a **Download PDF** button.

Open `/letters` to register incoming and outgoing correspondence. Leave the office reference empty for automatic numbering. The reference, direction and date become permanent on registration. Setting a status only updates the register and never sends mail.

Staff and owners can search, filter, update status and remarks, and upload or view linked scans. Owners also have history, archive and restore controls. The API and Chromium tests above cover these workflows with disposable records. The feature lives under `src/features/letters` and shares search, dialogs, date fields and API utilities with the other registers.

## Documents

Open `/documents` to upload, preview and download files. Owners can keep a file private, link it to an employee, or share it through an expense or letter. Staff can only access files on current expenses and letters. Only owners can edit metadata, review activity, archive and restore. The original bytes and linked record stay fixed. Upload a replacement separately.

Run `python tests/employee-preview.py --test --documents` and `python tests/employee-preview.py --browser --documents` in the frontend directory with the setup above. Omit `--documents` to include the other register tests. Both modes create disposable records.

## Payroll and leave

Owners can open `/payroll` and `/employee-leaves`. Both screens share a searchable employee picker. Use the employee name, employee code, department or position. Archived employees remain searchable in history filters.

Record salary rates, payments, advances and deductions in Payroll. Enter a different period date for payments that settle a prior month. To correct an entry, archive it and record its replacement. Statements are live estimates for an AD or BS month. Proration by calendar days requires an explicit selection. The ledger does not issue payments, generate final payslips, apply statutory deductions or automatically deduct leave.

Leave supports pending, approved and rejected requests, inclusive start and end dates, edit history, archive and restore. The employee profile and standalone register share the same form and backend.

Run `python tests/employee-preview.py --test --staffing` for both API suites and `python tests/employee-preview.py --browser --staffing` for the combined browser workflow using the test setup above. Omit `--staffing` to exercise all registers.

## Reports and audit log

Owners can open `/reports` to review month-to-date or custom inclusive AD/BS periods. Search narrows visible sections. Exports include the complete report for the selected period and use the latest data at generation time. Payroll payments and expense totals are separate because records can overlap.

Open `/audit` to review actions by actor, resource, record and date, including before and after values when available. Times use Nepal time. The integrity check scans the whole office regardless of the current filters. It is read-only and cannot repair data, prove authenticity or replace backups.

With the setup above, run `python tests/employee-preview.py --test --analytics` for report and audit API tests. Run `python tests/employee-preview.py --browser --analytics` for the combined browser flow and PDF and Excel content checks. The browser fixture includes employees without audit events to exercise the review screen. The clean API fixture creates records through the app.

## Backup and recovery

Owners can open `/backups` to enable backups, save the one-time recovery code, create and verify snapshots, search and download encrypted `.wcb` restore points, and restore. A restore always verifies and previews the archive first (date, type and record counts), then requires an acknowledgement and the word RESTORE. It replaces all records, signs everyone out and keeps the previous data folder on the Mac.

If the database, signing secret or owner is unavailable, the app shows a recovery screen instead of sign-in. Reopening WeCan Management provides a one-time `#setup=` link, which lets that screen list backups or import a `.wcb` file and restore it with the recovery code.

Run `python tests/employee-preview.py --test --backups` and `python tests/employee-preview.py --browser --backups` with the setup above. Both suites use a temporary office folder, then delete it; they also simulate a missing database to exercise the recovery screen.
