# 0049 — GL account, class and dollar amounts; the daily log

- **Status:** Accepted by Chris, December 26–27, 2026
- **Spec:** SPEC §3 (roles), §5 (Home), §6 (invoice), §7 (files, fingerprint), §9
- **Builds on:** decisions 0024 (task shares), 0027 (roles), 0029 (counts), 0039 (flat-rate tasks), 0043 (service fees), 0045 (trip fees), 0046 (signature)
- **Replaces:**
  - decision 0031's "no dollar amounts" on employee timesheets;
  - decision 0001's timesheet CSV layout;
  - decision 0013's shrinking and cut notes on timesheet pages;
  - SPEC §7's "7 unique dates per page" grid.

  Invoices and timesheets made before this decision keep the layout they were made with.

## Decision

1. **Every role task carries a GL account and a class**, `gl_account` and `class` in `src/roles/roles.json`, from Chris's sheet "tasks-gl-accounts-classes" (144 rows, December 26, 2026).
   - Both keys are required on every task. `null` means the sheet left it blank on purpose: the office codes that work by hand.
   - **TISUPP has no codes.** Every TISUPP task is `null` for both.
   - The trainee GL account is `Salaries: Community Health Worker Trainee`. The class is spelled `Community Health Initiative:CHW Resource development`.
   - The sheet lists Domestic support and Transportation service under budget lines of their own for R-GC01 and R-CCC01. The app keeps them under Community Care Work (decisions 0038, 0045) and takes their codes by task.
   - **Trip gas** (decision 0045) has its own GL account, `gas_gl_account` on the task's `trip_fee`: `Fuel - transportation service`. Its class is the trip task's class.
   - Counts paid at a flat rate (Cakes made, Generators rented, LEHRs reset) use their task's codes.
2. **Page 1 lists pay by GL account and class**, for contractors and employees. It replaces the budget line table.
   - One row per GL account and class: hours and amount. Work on different budget lines with the same codes is added together. Flat pay (service fees, flat rates, trips, gas) is included.
   - A blank prints "Office to code" with a line to write on, and the amount still prints.
     - One blank: the row names its task, and is never merged with another task's row.
     - Both blank: one row per budget line, "Office to code (CHW experience hours)".
   - Rows with both codes come first, by GL account, then class. Then rows with one blank, then rows with both blank.
   - The total reads **Amount due** for contractors and **Gross wages, before taxes and withholding** for employees.
   - The Hours column holds every hour worked. When some pay is flat, a note under the total says how many hours are paid by the hour and how many are under flat pay.
   - **No budget line section.** Budget line totals stay in the stored record, the QR code and the entry log CSV.
   - When the rows don't fit, page 1 keeps the total, counts and signatures, and the rows go on a page of their own right after it.
3. **Counts on page 1 are ordered by this period's value, highest first.** Ties keep the shared list's order.
4. **A daily log replaces the timesheet grid.** No date columns.
   - One row per task per day, in date order. The same task twice in a day is one row: hours added, notes joined.
   - Columns: Date, Task, Notes, Hours, Pay, Amount. Budget line, and core competency for CHW roles, print in small text under the task. Notes is the widest column.
   - No GL account or class here; they are on page 1.
   - The date prints once per day, and again at the top of a new page.
   - A task paid by the hour shows the rate and hours × rate. A service-fee or trip task shows its hours, "Flat" and the fee. A flat-rate task with no other pay shows its hours, "Flat" and the count's pay.
   - A flat-rate count on a task that also has a fee, and a trip's gas, get rows of their own: "2 Cakes made", "$25.00 each"; "Gas reimbursement".
   - Pages break between rows, and between days when they can. Text is never smaller than 8 pt and notes are never cut.
   - A total row ends the log and matches page 1. With several pages, each shows its page total.
5. **Employees see dollar amounts**: on the preview, in Past timesheets, on the timesheet summary and in the files. They are straight time at the pay rate when submitted. Overtime, taxes and withholding are payroll's.
6. **The same four files**, with the same names and types.
   - **PDF:** page 1 and the daily log as above.
   - **Picture:** page 1, as before.
   - **Timesheet CSV:** the header block, a blank line, then the daily log as one table with ISO dates: `Date, Task, Core competency (CHW roles), Budget line, Notes, Hours, Pay, Amount`, then a total row.
   - **Entry log CSV:** every column stays. Four are added after `gas_reimbursement`: `gl_account`, `class`, `amount` and `gas_gl_account`. They are blank for invoices made before this decision.
7. **A QuickBooks upload file is for later.** The office types from page 1 for now.

## Decided during the build

- **Total pay does not change.** The hourly amount is still rounded once per budget line (SPEC §6). Each task share's amount comes from running totals within its budget line (the amount through this share less the amount through the one before), so the rows always add up to the line's amount. With a rate that doesn't divide by four cents, such as $22.50, a row can differ by one cent from hours × rate.
- **Codes are frozen when the invoice or timesheet is made**, on each task share. Hours already waiting get the codes of the current roles file. Phones with no role get no codes: every row reads "Office to code".
- **Nothing new is stored on entries on the phone**, so there is no data upgrade, as with trips (decision 0045).
- **Fingerprint:** canonical form v8 adds each task share's GL account and class and each trip's gas GL account. v1–v7 are unchanged and older invoices keep verifying.
- **Which layout a record draws** follows its canonical form: v8 and later get page 1 by code and the daily log; v1–v7 keep the budget line table and the grid.
- **QR:** unchanged. It still carries hours and amount by budget line.

## Why

The office classifies every invoice and timesheet by hand before it goes into QuickBooks. Printing the account, class and amount lets them type from page 1. Blanks are left for work only the office can classify.
