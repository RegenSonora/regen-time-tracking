# Release checklist (real phones)

Run on **one iPhone** (Safari) and **one Android phone** (Chrome) before each release that people will use (CLAUDE.md "Definition of done"; BUILD_PLAN M5, M6). The automated tests cover the rules and both browser engines; this list covers what only a real phone can show.

Write down for the record: date, who ran it, phone model, OS version, browser version, and the app version from the bottom of Settings (for example `Version 0.9.0 (a1b2c3d)`).

Mark each step ✅ or ❌. Any ❌ blocks the release until fixed or accepted by Chris in `docs/decisions/`.

## Before you start

- [ ] CI is green on `main` and the Pages deploy finished.
- [ ] https://regensonora.github.io/regen-time-tracking/ opens and Settings shows the commit just deployed.
- [ ] The phone has a mail app signed in, and (Android) Adobe Acrobat Reader installed.
- [ ] Use a test name and initials (for example "Test CHW", `TT`). Delete the app from the phone afterwards.

## 1. Install

| # | iPhone | Android |
|---|---|---|
| 1.1 | Open the address in **Safari**. The page says to add the app to the Home Screen; setup is **not** shown. | Open the address in **Chrome**. Setup is shown. |
| 1.2 | Share › **Add to Home Screen**. The icon shows the desert night scene (moon over the mesa, sun behind the purple mountain), and the name "Regen Time". | Menu › **Install app** (or **Add to Home screen**). Same icon; on the app drawer it is not cut off. |
| 1.3 | Open the app from the Home Screen icon. It opens full screen (no Safari bars) and shows setup. | Open from the icon. It opens full screen and shows setup. |
| 1.4 | Setup warns that removing the app from the Home Screen (iPhone) or clearing the site's data (Android) erases entries not yet invoiced. | Same warning. |
| 1.5 | Finish setup with role **CHW-TC01**: details, **Pick your role**, review, **This is my role**. Home shows "Not yet invoiced". | Same. |

## 2. Storage status

- [ ] Settings › This phone shows the storage status. Write down what it says (protected / not protected / can't protect).
- [ ] The status reads in plain words, and the "Invoice often" hint is shown.

## 3. Offline

- [ ] With signal, open the app once and wait 10 seconds.
- [ ] Close the app fully (swipe it away). Turn on **airplane mode** (Wi-Fi off too).
- [ ] Open the app from the icon. Home appears with your entries; no "no internet" page.
- [ ] Start the timer, wait 8 minutes, Stop, check a task, Save. The entry shows on Home.
- [ ] Add an entry of at least 30 minutes with **two tasks** checked. On **Split your time**, move 0.25 h with − and +: the bar says what is left, and Next only works once it says all hours are assigned.
- [ ] Add an entry with **Record time**. It saves.
- [ ] Close the app, open it again, still offline. Both entries are there.
- [ ] Turn airplane mode off.

## 4. Timer survives closing the app

- [ ] Start the timer, wait 2 minutes, tap **Pause**: the clock stops and says Paused. Close the app fully, wait 5 minutes, open it: still Paused with the same clock. Tap **Resume**, wait 8 minutes, Stop: the hours leave out the pause, and the entry shows "… paused".
- [ ] Start the timer. Close the app fully. Wait 2 minutes. Open it: the clock kept counting from the start time.
- [ ] Lock the phone for 10 minutes, unlock, open: still counting. Stop and save (or Discard timer).

## 5. Invoice and share sheet

- [ ] Have at least 8 entries on 8+ different dates (use Enter times with past dates).
- [ ] Tap **Generate Regen Invoice**. The preview shows the right hours, rate and total.
- [ ] Tap **Create invoice files**. "Invoice created" shows the four file names.
- [ ] Tap **Share files**. The phone's share sheet opens with **all four files**: the PDF, the picture (PNG) and both CSVs.
- [ ] Share to Mail (iPhone) or Gmail (Android) and send to yourself. On iPhone Mail, choose **Actual Size** if asked. The email arrives with all four attachments, with the right names.
- [ ] Open the PDF from the email: invoice page, then the daily log; text is sharp; the QR code is visible.
- [ ] Open the picture (PNG) from the email: it looks like PDF page 1; text is sharp.
- [ ] Open each CSV in a spreadsheet app: one header row, no broken columns.
- [ ] On Home, **Past invoices** › tap the invoice › **Share files** again. The share sheet has the same four files.
- [ ] **My stats** on Home: Hours invoiced equals the invoice's hours; hrs needed for pay increase and for CHW Cert eligibility are 240 and 480 minus that.
- [ ] **Generate Regen Invoice** sits under Past invoices, the same height; its light green and gold text are readable outdoors.
- [ ] **Settings › Work Hours Report** › **Share report**: the share sheet has the PDF, the picture (PNG) and the CSV. The PDF's rows match the ADHS form's 11 core competencies, with hours and dates.

## 6. Signing (decision 0046)

| # | iPhone | Android |
|---|---|---|
| 6.1 | Setup: **Next** on Your details says "Check the box to adopt your signature." until the box is checked. The card shows `/s/` and the name as typed, and **Change your name** under it puts the cursor in Your name. | Same. |
| 6.2 | On a phone set up before this release, the invoice preview's button is gray and says **Add signature in Settings**; tapping it opens Settings at **Your signature**. Adopt it, go back: the button says **Apply signature**. | Same. |
| 6.3 | **Apply signature** shows the stamp and "Signed" with today's date; **Undo signature** takes it back. Create the files. | Same. |
| 6.4 | Open the PDF from Mail: the Contractor box shows the signature in italic, "Signed electronically in Regen Time Tracking", and today's date on the Date line. The reviewer's box still says "Sign here". | Open the PDF in **Adobe Acrobat Reader**: same. |
| 6.5 | Open the picture (PNG): the signature and date match the PDF. | Same. |
| 6.6 | As the reviewer: **Markup** the PDF, sign Services received, **Done**, forward it with both CSVs. On a computer, both signatures are there and the text is still selectable. | As the reviewer: **Fill & Sign** in Acrobat Reader, sign Services received, save, forward. Same check. |
| 6.7 | As the reviewer, sign the picture in Photos (**Edit › Markup**), email it at **Actual Size**. On a computer, both signatures are there and a phone camera still reads the QR code. | Google Photos **Edit › Markup**, same check. |
| 6.8 | Change your name in **Settings** and save: Your signature asks you to adopt it again, and the preview is gray until you do. | Same. |
| 6.9 | Just before midnight, tap **Apply signature**; after midnight, tap **Create invoice files**. It says "It's a new day. Apply your signature again." and creates nothing; applying again dates the invoice and the signature today. | Same. |

## 7. Update flow

Needs a new build deployed while the phone has the app installed (any small commit to `main`).

- [ ] Before the deploy, note the version in Settings.
- [ ] After the deploy finishes, start a timer in the app. Close and reopen the app (not fully closed: switch away and back). **No** update bar appears while the timer runs.
- [ ] Stop the timer and save the entry. Back on Home, the bar **"Updated, tap to reload"** appears above the buttons (it may take up to a minute, or a second switch away and back).
- [ ] Tap it. The app reloads on Home; entries are all there; Settings shows the **new** version.
- [ ] Repeat once without tapping: deploy, then fully close and reopen the app. The new version loads by itself; no entry is lost.

## 8. Idle for 8+ days (iPhone)

Safari may erase website data after 7 days without use; an app opened from the Home Screen should keep it.

- [ ] Leave at least one entry not yet invoiced. Note the date.
- [ ] Don't open the app for **8 days or more**.
- [ ] Open it from the Home Screen icon. The entry is still there. Write down how many days it was.

## 9. Field checks

- [ ] Outdoors in sunlight, the timer, Stop and Save are easy to read and tap.
- [ ] Switch the phone to dark mode: every screen is readable.
- [ ] Text size set to large in the phone's settings: nothing is cut off on Home, the entry steps or the invoice preview.

## 10. Roles, counts and timesheets (0.11.0)

Use a clean install for each role: remove the app between roles (this erases its test data).

- [ ] **Pick your role** shows three bold headings in order (Community Care Team, Community Resilience, Other Roles), each with its roles.
- [ ] **Setup with each role:** CHW-TC01, CHW-TE01, R-TL01, R-GC01, R-C01, R-CC01 and R-CCC01 (under Community Care Team). Each review screen shows the role's sources, budget lines and tasks, and the rate filled in ($20.00, $20.00, $22.00); R-GC01's, R-C01's and R-CCC01's rates are blank until typed. **Pick a different role** goes back to the list. Settings shows the role read-only.
- [ ] **A split entry with counts** (R-TL01): budget line Resilient Home Services contracting, check Water harvesting and Tree planting, split the time, then the counts step shows Water capacity added (gal) and Trees planted, nothing else. Typing "trees planted" in **+ Add another count** says it is already a count above.
- [ ] **LEHR resets** (R-GC01; then R-C01 on Maintenance labor): an Eat Local Network entry with LEHR reset and Garden maintenance; the split marks LEHR reset "(tracked, not billed)"; LEHRs reset steps 0.25 at a time to 2.5. Page 1 shows "LEHR garden maintenance & Support · Eat Local Initiative:LEHR Resetting · 0.50 · $350.00" and the note "0.50 h paid by the hour · 0.50 h under flat pay"; the daily log shows LEHR reset with "2.5 LEHRs reset at $140.00 each", Flat, $350.00; the QR code scans.
- [ ] **Service fees** (R-CC01): a Wednesday dinner service entry shows "Fee for Wednesday dinner service" at 200.00; typing 250 says it can't be more than $200.00; 150 with 3 cakes saves. Page 1 shows "Kitchen & Catering Labor · Leo's:Wednesday Dinner Service" at $225.00 (the fee and the cakes); the daily log shows the dinner as Flat $150.00 and a row "3 Cakes made · $25.00 each · $75.00"; the entry log's fee column says 150.00; the QR code scans.
- [ ] **Trip fees** (R-CCC01 at $20.00): a Transportation service entry with no miles won't save ("Enter the miles for this trip."). Type 45 into Miles driven (the number keypad opens; + then makes it 46, − back to 45) to log a 45-mile trip ("Trip fee: $40.00 (31–60 mi) · Gas: $20.00"), a 100-mile trip and 2 hrs of Domestic support. Home shows $200.00. Page 1 shows "Transportation Contractors" at $100.00, "Fuel - transportation service" at $60.00 and Domestic Support at $40.00, each with its class, and Amount due $200.00; the daily log shows each trip as Flat with a "Gas reimbursement" row under it; the entry log's trip_fee and gas_reimbursement columns are on the trip rows; the QR code scans.
- [ ] **GL account and class** (R-CC01, decision 0049): log Leo's maintenance, Vehicle maintenance and Leo's other. Page 1 lists "Maintenance Labor · Leo's"; Vehicle maintenance reads "Office to code" under Class with "For: Vehicle maintenance"; Leo's other reads "Office to code" under GL account. Each row's amount prints and they add up to Amount due. The daily log lists each task under its date with notes, hours, pay and amount, and no GL account or class. The timesheet CSV has the same rows; the entry log has gl_account, class and amount filled in.
- [ ] **A past invoice keeps its look** (a phone with an invoice made before 0.16.0): Past invoices › tap it › Share files. Its PDF still has the budget line table and the grid of dates.
- [ ] **A contractor invoice, signed** (CHW-TC01 or R-TL01): page 1 says **Contractor**; it lists pay by GL account and class, then only counts used this period, highest first; R-TL01's daily log has no core competency under the tasks. For CHW-TC01 (TISUPP) every row reads "Office to code", one per budget line, with lines to write the GL account and class on.
- [ ] **An employee timesheet, signed** (CHW-TE01): Home says "Not yet submitted" and **Submit timesheet**. Page 1 says **TIMESHEET**, shows Pay rate, pay by GL account and class and **Gross wages, before taxes and withholding**, and has the **Supervisor signature** box below the employee's. Apply the signature as the employee: it fills the **Employee** box. Then sign the same file as the supervisor (PDF on one phone, picture on the other). **Past timesheets** lists it with its hours and gross wages.
- [ ] **My stats** for a CHW Trainee: hours invoiced or submitted, the pay increase and CHW Cert rows, and count totals after the first invoice. For R-TL01: hours and count totals only, with units ("gal").
- [ ] **Work Hours Report** (CHW Trainee): **Settings › Work Hours Report** shares the PDF, PNG and CSV. R-TL01's Settings has no Work Hours Report.
- [ ] **A role edit reaches the phone:** after a deploy that changes a task's name or counts for the role, tap **Updated, tap to reload**; the entry steps show the change and existing entries are still there.

## 11. My Tasks (0.14.0, decision 0041)

Use R-TL01, on a build whose `my-tasks.json` lists at least one task of each priority.

- [ ] Home shows **My Tasks** with "0 of N done". Another role (CHW-TC01) has no My Tasks.
- [ ] Each office task shows its priority in words and color (High red, Medium amber, Low green), readable in sunlight and in dark mode. The priority can't be changed.
- [ ] Garden clean up's Notes box starts with "Complete by Monday for garden party." Change its status: the note stays. Delete the note, close the app, open it: the note stays deleted.
- [ ] **Status** opens the phone's own picker; pick Blocked. Type notes of a few lines. Close the app fully, open it: status and notes are still there.
- [ ] **Add my own task**, rename it with **Edit**, delete it, then **Undo**: it comes back with its status and notes.
- [ ] **Share progress** opens the share sheet with one picture; send it to yourself and open it in the photo app: names, priorities, statuses and notes are readable.
- [ ] Paste a very long note (a page or more) and share: two or more pictures arrive, marked "Page 1 of 2"…, and the note continues with "(continued)", nothing cut off.
- [ ] After an update that retires a task, it disappears; adding it back with the same id shows the old notes.

## After

- [ ] Remove the app from the phone (this erases the test data).
- [ ] File the results with the release (PR or issue comment), including any ❌ and what was done about it.
