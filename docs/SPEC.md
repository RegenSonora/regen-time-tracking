# Regen Time Tracking — product spec

_Decided with Chris on October 30–31, 2026; roles, counts per task, employee timesheets and grant periods added for 0.11.0 on November 3, 2026 (decisions 0027–0034, [roles plan](roles-plan.md)). Wireframes: https://claude.ai/artifact/92kpyaebTLS2Ht4Le6jDmP (private; share from its Share menu). Source form: `docs/source/CHW_Timesheet_and_Invoice_TISUPP.xlsx`, kept locally and not committed; this spec carries everything needed from it._

This file is the requirements source for the build. When it is silent or contradicts itself, stop and ask; do not invent product behavior. Record each new decision in `docs/decisions/`.

## 1. Purpose and users

A lightweight phone app for people who work for Regenerating Sonora, Inc.: Community Health Workers (CHWs) and other roles such as the Resilience Team Lead, as contractors or employees. A person logs time in the field, then generates an invoice (contractors) or a timesheet (employees) for one funding source, signs it, and emails it to a reviewer or supervisor, who signs and sends it to the office.

- **Contractor:** logs time, generates invoices, signs.
- **Employee:** logs time, submits timesheets, signs (decision 0031).
- **Reviewer:** signs "Services received" on a contractor's invoice outside the app. Usually the CHW Team Lead; when the Team Lead is the person invoicing, someone else signs under an internal policy the app does not know about.
- **Supervisor:** signs an employee's timesheet below the employee's signature, outside the app.
- **Office:** reviews, approves and pays on paper or later in another system.

The app is a separate product from the grant compliance platform. It shares no code with it.

## 2. Platform

| Topic | Decision |
|---|---|
| Phones | iPhone and Android. One CHW per phone. |
| Hosting | GitHub Pages at `https://regensonora.github.io/regen-time-tracking/`. A custom subdomain comes later (not now). |
| Repo | `RegenSonora/regen-time-tracking`, public |
| License | Code: Apache 2.0. Docs, task lists and certification text: CC BY 4.0 |
| Install | Home Screen web app. iPhone: setup is blocked until the app is opened from the Home Screen (Safari and the Home Screen app keep separate storage). Android: Chrome offers Install; setup is not blocked. |
| Offline | Works with no signal after the first load |
| Server | None. No data ever leaves the phone except the invoice files the CHW shares. |
| Storage | On the phone only (IndexedDB). Request persistent storage; show its status in Settings. |
| Backup | None. Invoiced work is safe in email; uninvoiced entries are lost with the phone. Settings tells the CHW to invoice often. |
| Language | English only |
| Logo | None now. Keep an optional, empty logo setting so one can be added without redesign. |
| Notifications | None. The only timer reminder is the always-visible running clock. |

**Subdomain move:** phone data belongs to the web address. Before switching to a custom subdomain, every CHW must invoice all open entries; the old address shows a one-time "We moved" notice.

**Erasing risk:** removing the app from the Home Screen (iPhone) or clearing site data (Android) erases all entries not yet invoiced. Setup and the procedure doc must say so.

## 3. Funding sources

Each funding source is a JSON file in the repo, validated against a JSON Schema at build time. Task lists are static; a new funding source is a new file plus a release. The format must allow loading a source by link or QR code later without rework.

- **Grant period (decision 0033):** each source has `period_start` and `period_end` (null for none). A source isn't offered for time dated outside its period; hours inside it can still be billed after it ends.
- **Certification texts (decision 0031):** `certification_text` for contractors and `employee_certification_text` for employees.
- **Budget line display name (decision 0028):** a line may carry a `display_name` shown in the app; its `name` prints on the files.

### TISUPP — Trauma-Informed Substance Use Prevention Program

- **Grant period:** October 1, 2026 to September 30, 2027.
- **Not-to-exceed (NTE):** yes for contractors, prefilled from the role (decision 0030); none on timesheets (decision 0031).
- **Rate:** $20.00 for the first 240 hours, then $23.00. With a role, the raise and the 480-hour CHW Certification goal come from the role (§3 Roles). The source file keeps `rate_step` and `certification_step` for phones set up before roles (decision 0032).
- **Employee certification text:** "I certify that the hours shown on this timesheet were worked on the dates listed for the TISUPP grant, the hours are accurate, no participant names are included, and these hours have not been reported under any other funding source."
- **Report funding line:** "Trauma-Informed Substance Use Prevention Program (TISUPP), funded by the Governor's Office of Youth, Faith and Family through Arizona State University. Contracted through Regenerating Sonora, Inc."
- **Certification text:** "I certify that the services listed were performed on the dates shown on the attached timesheet pages for the TISUPP grant, the hours are accurate, no participant names are included, and these hours have not been billed to Regenerating Sonora under any other funding source or to any other funder."
- **Tasks (21) and core competencies:**

| # | Task | Core competency |
|---|---|---|
| 1 | Outreach | Outreach |
| 2 | Interview and intake | Individual & Community Assessment |
| 3 | Screening and referrals | Individual & Community Assessment |
| 4 | Resource research | Knowledge Base |
| 5 | Resource acquisition | Service Coordination & Navigation |
| 6 | Application assistance | Service Coordination & Navigation |
| 7 | Transportation | Service Coordination & Navigation |
| 8 | Advocacy | Advocacy |
| 9 | Conversational support | Communication Skills |
| 10 | Supporting client self-efficacy | Capacity-Building |
| 11 | Technical assistance | Education & Facilitation |
| 12 | Client or community workshops | Education & Facilitation |
| 13 | Client check in | Interpersonal & Relationship-Building |
| 14 | Client follow up | Service Coordination & Navigation |
| 15 | Re-screening | Individual & Community Assessment |
| 16 | Individual and community assessment | Individual & Community Assessment |
| 17 | Documentation | Professional Skills & Conduct |
| 18 | Data analysis and reporting | Evaluation & Research Skills |
| 19 | Developing tools/processes | Professional Skills & Conduct |
| 20 | Meetings | Professional Skills & Conduct |
| 21 | Training / continuing education | Professional Skills & Conduct |

- **Certified CHW tasks (decision 0035):** 11 more, with no core competency, all on the TISUPP Grant line: Planning meeting, Quarterly partnership meeting, CHW referral services, Training hours, Developing materials, Listening sessions, Marketing and outreach, Family workshop facilitation, Full Moon Garden Party support, Youth Academy support, Green Thumb Warriors support.
- **Budget lines (14):** New CHWs: training, stipends, field hours · CHW referrals · Outreach and marketing · Listening sessions · Community Atlas · Family Tree · Family Resilience Workshops · Youth Leadership Academy · Green Thumb Warriors · Full Moon Garden Parties · Youth and family field trips · Quarterly partnership meetings · CHW experience hours (from the Gila port) · TISUPP Grant (decision 0035)

(The source spreadsheet combines "CHW referrals, outreach, marketing" into one line; Chris split it.)

### Regen General Operating

- **Grant period:** none.
- **NTE:** none. No contract tracking box on its invoices.
- **Tasks (74):** the first 21 TISUPP tasks plus **Domestic support**, which have core competencies (Domestic support blank), plus 15 Resilience Team Lead tasks with none: Firewise assessing, Residential fuel reduction, Municipal fuel reduction, Dump runs, LEHR maintenance, Pinal garden maintenance, Regen lot clean and maintenance, Transport and supply runs, Plant propagation, Tree planting, Tree removal, Water harvesting, Garden support, Paid training, Other. Then 26 Certified CHW tasks with none (decision 0035), listed under their lines below. Then 7 Regen Generalist tasks with none (decision 0038): Gleaning, Food processing, Eat Local marketing, LEHR reset, Garden maintenance, Eat Local grower support, LEHR installation. Then 4 Regen Catering tasks with none (decision 0042): Monday breakfast service, Wednesday dinner service, Vehicle maintenance, Other maintenance.
- **Budget lines (25):** the 12 TISUPP lines plus **Domestic support**, plus Fire risk reduction work, Maintenance labor, Resilient Home Services contracting, Team development, and Other contractors (shown in the app as "Other"), plus the Certified CHW lines (decision 0035):
  - **Community Health Work:** 13 existing tasks (Interview and intake, Screening and referrals, Resource research, Resource acquisition, Application assistance, Advocacy, Technical assistance, Client check in, Client follow up, Domestic support, Documentation, Developing tools/processes, Other), plus Transportation service, Social support, Leo's CHW support, CHW partnership building, Marketing and outreach, CHW internal meetings.
  - **Leo's:** Hosting open hours, Cooking Monday breakfast, Hosting Monday breakfast, Serving Monday dinner, Cooking Wednesday dinner, Serving Wednesday dinner, Hosting Wednesday dinner, Hosting special event, Leo's internal meetings, Leo's maintenance, Leo's marketing, Leo's other.
  - **Eat Local Network:** Eat Local meetings, Eat Local Forum event assistance, Full Moon Garden Party event support, Green Thumb Warriors event support, Green Thumb Warriors planning, Eat Local Network: other.
  - **Admin:** Admin: marketing, Admin: staffing.
  - **Other:** Other.
- **CHW experience hours (decision 0036):** the same line as TISUPP's, for CHW Trainee (Employee). Its tasks are the 21 trainee tasks above.
- **Community Care Work (decision 0038):** for the Regen Generalist and the Community Care Contractor (decision 0045): Domestic support, Transportation service, Other.
- **Certification text:** "I certify that the services listed were performed on the dates shown on the attached timesheet pages, the hours are accurate, and no participant names are included." The CHW always signs and certifies.
- **Employee certification text (decision 0035):** "I certify that the hours shown on this timesheet were worked on the dates listed, the hours are accurate, no participant names are included, and these hours have not been reported under any other funding source."

### Roles (decision 0027)

`src/roles/roles.json`, checked at build time against the funding sources. Each role lists its funding sources, the budget lines under each, and the tasks under each line with the counts each task shows (decision 0029). Roles never name a person.

- **Shared count list (decision 0029):** Contacts, Referrals given, Referral follow-ups, Rides provided, Applications completed, Client goals achieved, Quick wins provided, Screenings conducted, Applications approved (CHW Trainees); Trailer loads removed, Assessments completed, LEHR resets completed, Plants propagated, Trees planted, Trees removed, Water capacity added (gal), Grow space added (sq ft), Certifications earned (Resilience Team Lead); 38 for the Certified CHW (decision 0035), from Homes cleaned to Green Thumb Warriors sessions supported, including Miles driven (mi) and Value of resources unlocked (dollars); 8 for the Regen Generalist (decision 0038): Flyers posted, Food gleaned (lb), Food processed (lb), LEHRs reset (in 0.25 steps, decision 0039), Soil harvested (gal), LEHR homes supported, Growers supported, LEHRs installed; Cakes made and Generators rented for the Regen Catering Contractor (decision 0042). Ids never change; a count taken out of use is retired, not deleted.

| Code | Name | Type | `chw` | Funding | Rate | NTE | Raise | Certification |
|---|---|---|---|---|---|---|---|---|
| CHW-TC01 | CHW Trainee (Contractor) | Contractor | true | TISUPP · CHW experience hours, all 21 tasks | $20.00 | $10,320.00 | $23.00 after 240 hrs | 480 hrs |
| CHW-TE01 | CHW Trainee (Employee) | Employee | true | TISUPP and Regen General Operating · CHW experience hours, all 21 tasks on each (decision 0036) | $20.00 on each | none | $23.00 after 240 hrs, added over both sources | 480 hrs |
| CHW-CE01 | Certified CHW (Employee) | Employee | false | Regen General Operating · Community Health Work, Leo's, Eat Local Network, Admin, Other; TISUPP · TISUPP Grant (decision 0035) | $25.00 | none | none | none |
| R-TL01 | Resilience Team Lead | Contractor | false | Regen General Operating · the 5 Team Lead lines and 15 tasks | $22.00 | none | none | none |
| R-GC01 | Regen Generalist Contractor | Contractor | false | Regen General Operating · Resilient Home Services contracting, Other, Leo's, Eat Local Network, Community Care Work (decision 0038) | none (typed at setup) | none | none | none |
| R-C01 | Resilience Contractor | Contractor | false | Regen General Operating · Fire risk reduction work, Maintenance labor, Resilient Home Services contracting, Other (decision 0040) | none (typed at setup) | none | none | none |
| R-CC01 | Regen Catering Contractor | Contractor | false | Regen General Operating · Maintenance labor, Other, Leo's, Eat Local Network (decision 0042) | $20.00 | none | none | none |
| R-CCC01 | Community Care Contractor | Contractor | false | Regen General Operating · Other, Community Care Work (decision 0045) | none (typed at setup) | none | none | none |

- **GL account and class (decision 0049):** every task of a role carries the QuickBooks GL account and class its pay goes to (`gl_account` and `class` in the roles file), from the office's sheet of December 26, 2026. A blank (`null`) is left on purpose: the office codes that work by hand. TISUPP tasks carry none. A trip fee names the GL account of its gas (`gas_gl_account`: Fuel - transportation service); the gas takes the trip task's class. Workers never see or pick a code while logging time.
- **Service fees (decision 0043):** a role's task can carry a fee per entry (`entry_fee` in the roles file), prefilled on the Counts step and lowerable to any amount from $0.00 up to the fee, never above it. R-CC01's Monday breakfast service, Wednesday dinner service and Full Moon Garden Party event support are $200.00 each; their hours are tracked, not billed. Cakes made and Generators rented are $25.00 each on top (flat rates, whole numbers). Contractor roles only.
- **Trip fees (decision 0045):** a role's task can be paid per trip (`trip_fee` in the roles file). Each entry with the task is one trip; its **Miles driven** picks the tier. R-CCC01's Transportation service: 1–30 mi $20.00; 31–60 mi $40.00 + $20.00 gas; 61–160 mi $60.00 + $40.00 gas; 161+ mi $80.00 + $60.00 gas. Its hours are tracked, not billed. Contractor roles only, never with another way of paying the same task.
- **Flat-rate tasks (decision 0039):** a role's task can be paid by one of its counts instead of by the hour (`flat_rate` in the roles file). R-GC01's LEHR reset (Eat Local Network) and R-C01's (Maintenance labor, decision 0040) pay $140.00 per LEHR reset, in 0.25 steps. Its hours are tracked, not billed. Contractor roles only.
- **One raise per role (decision 0036):** the raise counts hours invoiced or submitted (and waiting) on every source of the role that has the raise, added together. The reminder shows on each of those sources until that source's rate is changed. My stats shows the raise reached until every one of them is changed. Every raise on a role must match, which the build checks. CHW Certification and the Work Hours Report already add up every source of the role.
- **Office changes:** editing a role changes what everyone in it sees after the update; retiring it with `replaced_by` moves everyone in it; retiring it with no replacement stops new time (§5, decision 0027).

## 4. Profile and settings

- **Setup (decision 0027):** your details, then **Pick your role** (active roles by code and name, under bold headings: Community Care Team, Community Resilience, Other Roles; decision 0044; the Community Care Contractor is under Community Care Team, decision 0045), then a review of the role's sources, budget lines and tasks with a rate per source prefilled (decision 0030): **This is my role** or **Pick a different role**. Wording is neutral (decision 0034). The details step ends with **Your signature**: the stamp `/s/ <name>` and a check box to adopt it; Next waits for the check (decision 0046).
- **Your details:** name, initials, mailing address. No agreement # and no service area.
- **Your signature (decision 0046):** Settings shows the adopted stamp with **Remove signature**, or the check box and **Adopt signature** when none is adopted. Saving a different name removes the signature until it is adopted again. The adopt card, in Setup and Settings, reads "This is your name from Your details." under the stamp, with **Change your name**, which goes to the **Your name** field; the stamp itself is not typed in (decision 0048).
- **Role:** shown read-only in Settings, "Set at setup. Ask the office to change it." It can't be changed on the phone.
- **Per funding source of the role:** hourly rate (prefilled, editable) and, for contractors on a source with an NTE, the NTE amount (prefilled from the role, editable). Employees have no NTE field. There is no "Add a funding source"; the role's sources are set up at setup and after an office change.
- **Phones set up before roles (decision 0027):** keep working with no role and the 0.10.0 behavior until the app is cleared and set up again.
- **Initials:** used in invoice numbers. Changing them does not affect numbering.
- **Rate changes:** one rate per funding source. The rate in effect when an invoice is generated applies to every entry on it and is then frozen in that invoice. When the rate is edited while uninvoiced entries exist for that source, ask: "You have N entries not yet invoiced. They will be billed at the new rate." with **Create invoice first**, **Change rate now**, **Cancel**. Retroactive raises are handled by the office outside the app.
- **NTE edits:** allowed (agreement amendments). Each invoice prints the current amount.
- **My Tasks (decision 0041):** roles listed in `src/roles/my-tasks.json` (today R-TL01) get **My Tasks** on Home. The office's tasks show with a priority (Low, Medium, High) only the office sets, and any office notes start in the task's Notes box, where people can edit or delete them; people add, rename and delete their own tasks. Each task has a status (Not started, In progress, Blocked, Completed) and notes, saved on the phone as they change. **Share progress** shares PNG pictures (1080 × 1920) of every task; long notes continue on more pictures and are never cut off.

## 5. Logging time

- **Funding source:** a chip in the header picks the source for new entries, from the role's sources. The chip is locked while a timer runs. The task screen shows the source with **Change**, offering only sources that take time on the entry's date (decision 0033).
- **Timer:** Start → large running clock with the largest button, **Stop**. The timer survives closing the app (the start time is stored). **Discard timer** needs a confirmation or Undo.
- **Pause (decision 0037):** **Pause** stops the clock; **Resume** goes on. A pause can last any length and survives closing the app. On Stop, one entry is saved with its real start and stop plus its breaks; Stop while paused ends the entry at the pause.
- **Record time** (decision 0025): date, start, end. An end earlier than the start means the next day.
- **Rounding:** each entry rounds to the nearest 0.25 h, from its worked time (start to stop less any breaks). Chris accepted that per-entry rounding can bill slightly more than raw time.
- **Too short:** an entry that rounds to 0 h (under 7.5 minutes) is blocked with a plain message; it is never saved.
- **Overlaps:** blocked, compared on raw start and stop times.
- **Entry date:** an entry belongs to its start date, including entries that cross midnight.
- **Entry flow (decision 0028):** Stop (or enter times) → budget line and tasks (the role's lines for the source; the line defaults to the last one used, or is picked for you when the role has only one; the role's tasks for that line, recent tasks first) → split your time (only when two or more tasks are checked) → counts and notes → Save. A typical entry is 4 taps.
- **Grant periods (decision 0033):** Enter times says "None of your funding takes time on this date. Ask the office." when no source of the role covers the date. When every source has ended, Home says "No active funding for your role. Ask the office.", hides Start timer, and keeps Record time for dates inside a period.
- **One option (decision 0028):** a funding source or budget line with only one choice is picked for you and shown as a plain label, never a control: "Billed to: TISUPP", or "Billed to: TISUPP · CHW experience hours" when both have one choice. With one funding source, Home shows the same label in place of the funding source chip.
- **Several tasks (decision 0024):** tasks are check boxes. With two or more checked, "Split your time" gives each a share in 0.25 h steps, starting with all hours on the first checked task, and shows what is left ("0.50 h left", "0.25 h too many", "All 1.50 h assigned"). Next is blocked until the shares add up to the entry's billed hours. A task left at 0 h is dropped. One checked task gets all the hours and skips the step. A flat-rate or service-fee task reads "(tracked, not billed)" (decisions 0039, 0043).
- **Service fee (decision 0043):** for each checked service-fee task, the Counts step shows "Fee for Wednesday dinner service", prefilled with the full fee: "Up to $200.00. Lower it if you charged less." More than the fee, or text that isn't an amount, stops Save. The fee is kept on the entry as saved.
- **Trip miles (decision 0045):** with a trip-fee task checked, Save needs Miles driven of at least 1 ("Enter the miles for this trip."). Miles driven gets a box to type the number in, between − and +. Under the counts: "Trip fee: $40.00 (31–60 mi) · Gas: $20.00".
- **Counts (all optional, default 0; decision 0029):** whole numbers, except a quarter-step count, which steps by 0.25 and shows as a decimal (decision 0039). The counts of the checked tasks, in the shared list's order, with units, plus any count that already has a value, plus "Add another count" (label + number). An added label that matches one of the entry's counts, ignoring case and spaces, is refused: "Trees planted is already a count above. Use that one." Phones with no role show the five CHW counts.
- **Notes:** optional, with the warning "Don't include client names. Notes appear on the timesheet."
- **Editing:** entries can be edited or deleted until invoiced, then are locked. Save and delete show Undo. If the billed hours change, a one-task entry follows them; a split entry must be split again before saving. Changing the times clips an entry's breaks to them; **Remove breaks** clears them (decision 0037).
- **Home:** "Not yet invoiced" ("Not yet submitted" for employees) list for the selected funding source with entry count, hours and amount. With nothing waiting it says "Start timer and start working or record time." Below it, **My stats**, then Past invoices (Past timesheets), then Generate Regen Invoice (Submit timesheet) (decisions 0026, 0031). Hour amounts read "hrs" ("4.5 hrs").
- **Raise reminder (decision 0030):** at 240 hours, "You've reached 240 hours. Generate your invoice now (Submit your timesheet now), then change your rate to $23.00 in Settings."; once billed, "Your rate is now $23.00. Change it in Settings before your next invoice (timesheet)."
- **My stats (decision 0032):** combined across the role's sources: hours invoiced or submitted with the hours still waiting; hrs needed for pay increase (roles with a raise); hrs needed for CHW Cert eligibility and the Eligible button (roles with certification); all-time totals of the role's counts above 0, or "No counts yet."; "Counts invoices and timesheets made on this phone." Phones with no role keep the source-based card of decision 0026.
- **Work Hours Report (decisions 0026, 0032):** for roles with certification (CHW Trainees), from Settings or the Eligible button. Invoiced or submitted hours of the past three years per core competency across the role's sources, in the order and wording of the ADHS CHW Hours Worked/Volunteered Attestation Form, with the dates completed; shared as PDF, PNG and CSV.
- **After an office change (decision 0027):** a replaced role switches on the next open, with a one-time notice "Your role was updated by the office: …" and any rate to check; an inactive role shows "Your role is no longer active. Ask the office." and takes no new time.

## 6. Invoices

- **One invoice per funding source and role.** It includes every uninvoiced entry for that source logged under one role: the role of the oldest waiting entry, so after an office change the old role's hours go out first (decision 0027). Employees **submit a timesheet** the same way, in the same single transaction (decision 0031).
- **Generate button:** shown only when the selected source has at least one uninvoiced entry; labelled "Generate Regen Invoice", or "Submit timesheet" when the next hours are an employee's (decisions 0025, 0031); a row under Past invoices, the same size, light green with dark gold text (decision 0026).
- **Invoice number:** `<INITIALS>-<YYYY>-<NNN>`, for example `CC-2026-004`; timesheets use the same counter ("Timesheet CC-2026-004"). One counter shared by all funding sources. It keeps counting across years and is never reset by changing initials. YYYY is the invoice date's year.
- **Invoice date:** the day it is generated. **Service period:** first entry date to last entry date.
- **Pay by GL account and class (decision 0049):** the preview and page 1 list one row per GL account and class, with hours and amount, for contractors and employees. Work on different budget lines with the same codes is added together, and flat pay (service fees, flat rates, trips) is included; a trip's gas is a row under its own GL account. A blank reads "Office to code" and the amount still shows: with one blank the row names its task and is never merged with another task's; with both blank there is one row per budget line. Rows with both codes come first (by GL account, then class), then one blank, then both blank. The total reads **Amount due**, or **Gross wages, before taxes and withholding** for an employee: straight time at the pay rate; overtime, taxes and withholding are payroll's. The Hours column holds every hour worked; when some pay is flat, a note says how many hours are paid by the hour and how many are under flat pay. Codes are frozen on the record when it is made.
- **Lines (stored):** the record keeps one line per budget line with billed hours: hours, rate, amount. Line amount = quarter-hours × rate in cents ÷ 4, rounded half up to the cent. These lines, and the fee, trip, gas and flat rows below, set the total and are in the QR code; from decision 0049 on they are not printed as a table. A task's amount on a row or in the daily log comes from running totals within its budget line, so rows always add up to the total; with a rate that doesn't divide by four cents, a row can differ by one cent from hours × rate.
- **Service-fee rows (decision 0043):** each service-fee task with fees above $0.00 gets one row per budget line after the hourly row: "Leo's: Wednesday dinner service ×2", "up to $200.00", the fees added up. Fee rows come before flat rows.
- **Trip and gas rows (decision 0045):** after a line's fee and flat rows, one row per tier with trips: "Community Care Work: Transportation service, 2 trips 1–30 mi", "$20.00", the fees added up. Then one gas row for the line with the gas added up and no tier: "Community Care Work: Gas reimbursement".
- **Flat-rate rows (decision 0039):** each flat-rate task with a count this period gets its own row right after its budget line's hourly row: "Eat Local Network: 2.5 LEHRs reset", rate $140.00, amount $350.00. Its hours are left out of the line's hours and noted under the total as tracked, not billed. Invoice total = sum of the hourly rows and the flat rows. Home's waiting amount counts the same way.
- **NTE tracker (TISUPP contractors only; none on timesheets):** NTE amount; billed before this invoice (sum of earlier invoices for this source on this phone); this invoice; remaining. Over the limit: a warning only ("OVER CONTRACT LIMIT: do not pay without an amendment" on the PDF), never a block. No NTE entered: "Enter your not-to-exceed amount in Settings."
- **Counts (decisions 0029, 0049):** only counts with a value this period, highest first (ties keep the shared list's order), each with its all-time total for this funding source on this phone (including this invoice). The record freezes the labels and units of its counts.
- **Role and kind:** the record freezes its role (id, code, name, employment, `chw`) and its kind, `invoice` or `timesheet`.
- **Signature (decision 0046):** the preview's main button is **Apply signature**; once tapped it shows the stamp and today's date and becomes **Create invoice files** (Create timesheet files), with **Undo signature**. With no signature adopted it is gray, reads "Add signature in Settings" and opens Settings. Applied before midnight and created after, nothing is created and the preview asks: "It's a new day. Apply your signature again.", so the signed date is always the invoice date. The invoice freezes the stamp and the date it was applied; neither is in the fingerprint.
- **After generating:** the entries are locked. The app can re-create and re-share any past invoice from stored data.

## 7. Output files

One "Create invoice files" (or "Create timesheet files") action produces four files and shares them together through the phone's share sheet (download fallback where sharing is not supported).

| File | Name | Content |
|---|---|---|
| PDF | `<SOURCE>_<INVOICE#>_<first-date>_to_<last-date>.pdf` | Page 1 invoice (or timesheet summary) with your typed signature (decision 0046); then the daily log (decision 0049). The reviewer or supervisor signs it, unless they sign the picture instead. |
| Picture | `<SOURCE>_<INVOICE#>_invoice.png`, or `_timesheet.png` | Page 1 as a PNG, 200 dpi, with the same typed signature, for the reviewer or supervisor to sign in a photo app (decision 0018). They sign the PDF or the picture, not both. |
| Timesheet CSV | `<SOURCE>_<INVOICE#>_timesheet.csv` | The daily log, same rows as the PDF's (decision 0049) |
| Entry log CSV | `<SOURCE>_<INVOICE#>_entries.csv` | One row per task share of each entry, raw start and stop times, GL account, class and amount |

### PDF page 1 (invoice)

Title and funding source name; invoice #, invoice date, service period, hourly rate; From (contractor name, mailing address); Bill to (Regenerating Sonora, Inc., PO Box 154, Superior, AZ 85173); **pay by GL account and class** with hours and amount per row, then **Amount due** and the note on hours under flat pay (§6, decision 0049); counts with a value this period, highest first, with all-time totals and units (at most 10; decisions 0029, 0049); NTE tracker (when the source has one); certification text; **Contractor** signature box and date (decision 0034), filled with the typed signature and the date it was applied (decision 0046); **Services received (reviewer)** printed name, title, signature box, date; office box: Reviewed by / Date, Approved by / Date, Payment date / Check or transaction #; QR code; fingerprint; "Page 1 of N".

- A blank GL account or class prints "Office to code" with a line to write on, and under it "For:" and the task. A row with both blank prints "Office to code (budget line)" with a line each for GL account and class.
- There is no budget line section. Budget line totals stay in the stored record, the QR code and the entry log CSV; each daily log row names its budget line.
- When the rows don't fit page 1 at 8 pt or larger, page 1 says which pages list them and keeps the total, counts and signatures. The rows go on portrait pages of their own right after it, the last ending with the total.

### PDF page 1 (timesheet summary, employees; decisions 0031, 0049)

"TIMESHEET" and funding source name; timesheet #, date, service period, **Pay rate**; From (employee), Employer; pay by GL account and class as on the invoice, with **Gross wages, before taxes and withholding**; counts as above; the employee certification text; **Employee** signature box and date, filled as on the invoice (decision 0046), then **Supervisor signature** box, **Supervisor name** and **Date**, blank; office box: Reviewed by / Date, Approved by / Date; QR code; fingerprint; "Page 1 of N". No NTE box.

### PDF daily log pages (decision 0049)

Landscape, after page 1 (and any pages of GL account and class rows). The log replaces the timesheet grid: there are no date columns, and no GL account or class.

- One row per task per day, in date order. The same task twice in a day is one row: hours added, notes joined with "; ". A split entry adds each task share to its own row, and its notes to each of those rows.
- Columns: Date, Task, Notes, Hours, Pay, Amount. Under the task, in small text: its budget line, and its core competency for CHW roles (decision 0032). Notes is the widest column, 40% of the page.
- The date ("Mon 12/14") prints once per day, and again at the top of a new page.
- A task paid by the hour shows the rate ("$20.00/h") and its amount. A service-fee or trip task shows its hours, "Flat" and the fee. A flat-rate task with no other pay shows its hours, "Flat", its count's pay, and the count under the task ("2.5 LEHRs reset at $140.00 each").
- A flat-rate count on a task that also has a fee, and a trip's gas, get rows of their own with no hours: "2 Cakes made", "$25.00 each"; "Gas reimbursement".
- Text is 9 pt and never shrinks; notes are never cut. Pages break between rows, and between days when a day fits on one page. A note taller than a page runs on to the next page under "(continued)".
- A **Total** row ends the log and matches page 1. With several pages, each also shows its **Page total**, "Part X of Y" and "Continued on page N."
- Footer: "Contractor initials" or "Employee initials" line (decision 0034), fingerprint, invoice #, "Page X of N".
- Header: "Daily log" and the source code, the page's date range, name, "Invoice # · Rate" or "Timesheet # · Pay rate".

### Records made before decision 0049

An invoice or timesheet keeps the layout it was made with (its fingerprint's canonical form, v1 to v7): page 1 lists budget lines (hours, rate and amount for a contractor; hours only for an employee) with service-fee, flat-rate, trip and gas rows; the pages after it are a grid of the next 7 dates worked per page, with subtotals by budget line, shrinking to 7 pt before notes are cut (decision 0013); the timesheet CSV has one block per grid page and no dollar amounts (decision 0001); an employee's shows no dollar amounts besides the pay rate (decision 0031). Sharing one again gives the same PDF and timesheet CSV, byte for byte. Its entry log has the current columns, with the four added by decision 0049 blank.

### CSV rules

UTF-8 with byte-order mark; ISO dates; RFC 4180 quoting; any cell starting with `=`, `+`, `-` or `@` gets a leading apostrophe. Both CSVs carry the invoice # and full fingerprint. Hours have two decimals; the rate is in dollars with two decimals. Layouts approved by Chris on October 31, 2026 (decision 0001); the timesheet CSV became the daily log, and the entry log gained four columns, on December 27, 2026 (decision 0049).

### Timesheet CSV layout (for people; the daily log, decision 0049)

A header block, a blank line, then the daily log as one table, then a total row. Dates are ISO; hours and amounts are plain numbers with two decimals; Pay reads as on the PDF. For employees the header block reads `Timesheet #`, `Employee` and `Pay rate` (decisions 0031, 0034); for roles with `chw: false` the Core competency column is left out (decision 0032).

```
Invoice #,CC-2026-004
Funding source,REGEN-GO
Contractor,Carmen Cruz
Service period,2026-12-14,2026-12-18
Rate,20.00
Fingerprint,<64 hex characters>

Date,Task,Budget line,Notes,Hours,Pay,Amount
2026-12-14,Monday breakfast service,Leo's,Eggs and pancakes,5.00,Flat,200.00
2026-12-15,Leo's maintenance,Leo's,Fixed sink leak,2.50,$20.00/h,50.00
2026-12-16,Wednesday dinner service,Leo's,,6.00,Flat,200.00
2026-12-16,2 Cakes made,Leo's,,,$25.00 each,50.00
2026-12-17,Gleaning,Eat Local Network,,3.00,$20.00/h,60.00
2026-12-18,Vehicle maintenance,Maintenance labor,,1.50,$20.00/h,30.00
2026-12-18,Leo's other,Leo's,Moved tables,1.00,$20.00/h,20.00
Total,,,,19.00,,610.00
```

- Rows match the PDF daily log exactly, in the same order. With the Core competency column, it comes after Task.
- A flat-rate task with no other pay names its count after the task: `LEHR reset (2.5 LEHRs reset at $140.00 each)`.
- Notes from entries combined into one row are joined with "; ".

### Entry log CSV layout (one header row, one row per task share of each entry)

| Column | Example | Notes |
|---|---|---|
| `invoice_number` | CC-2026-004 | |
| `fingerprint` | 3f9a21c7… | Full 64-character value |
| `funding_source` | TISUPP | |
| `entry_id` | UUID | Repeats on each part of a split entry |
| `part` | 1 of 2 | Which task share of the entry this row is (decision 0024) |
| `entry_date` | 2026-10-30 | Start date |
| `start` | 2026-10-30T09:12:04-07:00 | ISO 8601 with offset |
| `stop` | 2026-10-30T10:37:10-07:00 | |
| `raw_duration` | 1:25:06 | Worked time, h:mm:ss before rounding, for the whole entry (start to stop less breaks) |
| `paused` | 0:20:00 | Total of the entry's breaks, h:mm:ss (decision 0037) |
| `billed_hours` | 1.00 | This row's task share, in 0.25 h; the column adds up to the invoice hours. 0.00 for a flat-rate task |
| `unbilled_hours` | 0.00 | A flat-rate or service-fee task's share, tracked, not billed (decisions 0039, 0043) |
| `task` | Client check in | |
| `core_competency` | Interpersonal & Relationship-Building | Blank for Domestic support |
| `budget_line` | CHW referrals | |
| `rate` | 20.00 | The invoice's or timesheet's rate |
| `fee` | 150.00 | This row's service fee, as saved on the entry; blank for other tasks (decision 0043) |
| `trip_fee` | 40.00 | The trip fee, on the trip task's row; blank for other rows (decision 0045) |
| `gas_reimbursement` | 20.00 | The trip's gas, on the trip task's row; 0.00 when the tier has none, blank for other rows (decision 0045) |
| `gl_account` | Kitchen & Catering Labor | The row's GL account; blank when the office codes it (decision 0049) |
| `class` | Leo's:Wednesday Dinner Service | The row's class, by its full name; blank when the office codes it |
| `amount` | 250.00 | The row's pay under its GL account and class: by the hour, its service fee, its trip fee and its flat-rate counts. Gas is not in it |
| `gas_gl_account` | Fuel - transportation service | The GL account of the row's `gas_reimbursement`, under the row's class; blank for other rows |
| one column per count id, e.g. `contacts`, … `certifications_earned` | 1 | Every count in the roles file, in list order, retired ones included; blank unless above 0 (decision 0029); quarter-step counts as decimals, e.g. 2.5 (decision 0039) |
| `other_counts` | Food boxes=2; Library cards=1 | Custom counts joined with "; " |
| `notes` | Met at the library table | |
| `created_at` | ISO 8601 with offset | |
| `updated_at` | ISO 8601 with offset | |

- `amount` and `gas_reimbursement` together add up to the invoice total. Amounts are still rounded once per budget line; each row gets its share of that figure (§6). The four columns of decision 0049 are blank for records made before it.
- Start, stop, `raw_duration` and `paused` repeat on every part of an entry. Counts, other counts and notes are on part 1 only, so the columns add up.
- Columns are the same for every invoice and timesheet, so files can be combined. New counts are added at the end of the count columns; past invoices shared again get the current columns.

### Fingerprint and QR code

- **Fingerprint:** SHA-256 over a canonical JSON form of the invoice (header, entries, lines, totals, rate). Shown short on the PDF (`3F9A-21C7`), full in both CSVs and the QR code. The canonical form is versioned and must never change silently. v1 has one task per entry; v2 (decision 0024) lists each entry's task shares; v3 (decision 0031) adds the kind, the role, the certification text and counts by id; v4 (decision 0037) adds each entry's breaks; v5 (decision 0039) adds each task share's billed flag, the flat-rate rows and the unbilled hours; v6 (decision 0043) adds each entry's service fees and the fee rows; v7 (decision 0045) adds each entry's trip, the trip rows and the gas rows; v8 (decision 0049) adds each task share's GL account and class and each trip's gas GL account. Invoices keep the version they were made with.
- **QR code:** invoice #, period, hours and amount by budget line, fingerprint. Invoices with flat-rate rows use payload v2, which adds them (decision 0039); invoices with service-fee rows use v3, which adds those too (decision 0043); invoices with trip or gas rows use v4, which adds those as well (decision 0045). Readable after printing or scanning so a later system can match paper to data.

## 8. Signatures

The person's own signature is applied in the app (decision 0046); everyone after them signs outside it:

1. The CHW adopts a typed signature once (Setup or Settings) and taps **Apply signature** on the preview. The files come out signed and dated.
2. The CHW shares the files and emails them to themselves.
3. The CHW emails the PDF or the picture (decision 0018) and both CSVs to the reviewer.
4. The reviewer signs that file (iPhone Markup, Adobe Acrobat Reader Fill & Sign on Android, or a photo app for the picture) and sends everything to the office.

Employees (decision 0031): the employee's signature is on the timesheet summary page; they email the PDF or picture with both CSVs to their supervisor, and the supervisor signs the same page below it and sends everything to the office.

Invoices made before decision 0046 have no signature; the person signs them outside the app as before.

Guardrails, written in a one-page procedure (`docs/signing-procedure.md`, CC BY 4.0): email only, never edit a signed file (corrections are a new invoice from the app), the office keeps the final PDF with its email thread. Office lines are signed on paper.

## 9. Screens

Install gate (iPhone) · Setup: details, Pick your role, Your role (review) · Home (with the role notice and the "No active funding" and "no longer active" messages) · Timer running · What did you do? (tasks and budget line) · Split your time · Counts and notes · Enter times · Invoice preview (New invoice / New timesheet) · Invoice created / Timesheet created (share) · Past invoices / Past timesheets · Settings · Rate change check · Work Hours Report · My Tasks (decision 0041) · plus edit entry and "show all entries" (not drawn). See the wireframes.

## 10. Field usability and quality

- High contrast for sunlight; main actions in the bottom third; buttons at least 56 px tall, all targets at least 44 px.
- Large timer digits; Stop is the largest button.
- Lists instead of dropdowns; typing only for notes, custom counts and hand-entered times.
- Every step saves immediately; interruptions never lose a half-entered record.
- Clear confirmation after Save; errors in plain words next to the field; Undo after Save and Delete.
- Follows the phone's light or dark setting.
- WCAG 2.1 AA.
- Neutral styling: gray tones with one accent color (blue `#1f5fc8`). On Home, Record time is as big as Start timer, green with dark brown text (decision 0025); Generate Regen Invoice is light green `#dcefd0` with dark gold `#7a5800` text (decision 0026).

## 11. Out of scope

Expenses or mileage (time only, except flat-rate tasks, service fees and trip fees with their gas, decisions 0039, 0043, 0045) · "nature of the activity" field · service area · agreement # · backup and restore · server, sync or push notifications · drawn signatures, and in-app signing by reviewers, supervisors or the office · Excel export · Spanish · logo (slot only) · supplemental invoices for retroactive raises · contractor onboarding documents · a QuickBooks upload file (later; the office types from page 1 for now, decision 0049) · overtime, taxes and withholding on timesheets.

## 12. Open questions (ask Chris before building the affected part)

None as of November 3, 2026.
