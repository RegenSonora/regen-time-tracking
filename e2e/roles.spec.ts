// Roles on screen (roles plan R4; decisions 0027, 0028, 0029, 0031, 0032, 0033).
import { expect, test, type Page } from '@playwright/test';
import { readPdf } from '../tests/files/pdf-reader.js';
import {
  expectAccessible,
  fillDetails,
  heading,
  parseCsv,
  pickLine,
  readPng,
  setUp,
  sharedFiles,
  stubShare,
  taskBox,
  ZONE,
} from './helpers.js';

test.use({ timezoneId: ZONE });

/** A My stats row by its label. */
const stat = (page: Page, label: string | RegExp) =>
  page.locator('.stat').filter({ has: page.locator('dt', { hasText: label }) });

/** Record time from Home and land on "What did you do?". */
async function recordTime(page: Page, date: string, start: string, end: string) {
  await page.getByRole('button', { name: 'Record time' }).click();
  await expect(heading(page, 'Enter times')).toBeVisible();
  await expect(async () => {
    await page.getByLabel('Date').fill(date);
    await page.getByLabel('Start').fill(start);
    await page.getByLabel('End').fill(end);
    await expect(page.getByLabel('Date')).toHaveValue(date, { timeout: 500 });
    await expect(page.getByLabel('End')).toHaveValue(end, { timeout: 500 });
  }).toPass();
}

test('setup picks a role, reviews it with the rate prefilled, and can pick again', async ({
  page,
}) => {
  await page.clock.install({ time: new Date('2026-11-03T09:00:00-07:00') });
  await page.goto('./');
  await fillDetails(page);
  await page.getByRole('button', { name: 'Next' }).click();

  await expect(heading(page, 'Pick your role')).toBeVisible();
  await expectAccessible(page, 'pick your role');
  for (const code of ['CHW-TC01', 'CHW-TE01', 'R-TL01', 'R-GC01', 'R-C01', 'R-CC01', 'R-CCC01']) {
    await expect(page.getByRole('button', { name: new RegExp(`^${code}`) })).toBeVisible();
  }
  // Bold headings over the roles, in the office's order (decision 0044).
  await expect(page.getByRole('heading', { level: 2 })).toHaveText([
    'Community Care Team',
    'Community Resilience',
    'Other Roles',
  ]);
  const group = (name: string) => page.getByRole('region', { name });
  const codesIn = async (name: string) =>
    (await group(name).locator('.check-name').allTextContents()).map((t) => t.trim());
  expect(await codesIn('Community Care Team')).toEqual([
    'CHW-TC01',
    'CHW-TE01',
    'CHW-CE01',
    'R-CCC01',
  ]);
  expect(await codesIn('Community Resilience')).toEqual(['R-TL01', 'R-C01']);
  expect(await codesIn('Other Roles')).toEqual(['R-CC01', 'R-GC01']);

  await page.getByRole('button', { name: /^CHW-TC01/ }).click();
  await expect(heading(page, 'Your role')).toBeVisible();
  await expect(page.getByText('CHW-TC01 · CHW Trainee (Contractor)')).toBeVisible();
  await expect(page.getByRole('heading', { name: /TISUPP/ })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'CHW experience hours' })).toBeVisible();
  await expect(page.getByRole('listitem').filter({ hasText: /^Outreach$/ })).toBeVisible();
  await expect(page.getByLabel('Hourly rate for TISUPP')).toHaveValue('20.00');
  await expect(page.getByText('It goes up to $23.00 after 240 hours.')).toBeVisible();
  await expectAccessible(page, 'review role');

  // A wrong pick is fixed before setup ends (decision 0027).
  await page.getByRole('button', { name: 'Pick a different role' }).click();
  await page.getByRole('button', { name: /^R-TL01/ }).click();
  await expect(page.getByText('R-TL01 · Resilience Team Lead')).toBeVisible();
  await expect(page.getByLabel('Hourly rate for REGEN-GO')).toHaveValue('22.00');
  // The app shows a budget line's display name (decision 0028).
  await expect(page.getByRole('heading', { name: 'Other', exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Fire risk reduction work' })).toBeVisible();

  // Back walks the steps, and the details are kept.
  await page.getByRole('button', { name: 'Back' }).click();
  await expect(heading(page, 'Pick your role')).toBeVisible();
  await page.getByRole('button', { name: 'Back' }).click();
  await expect(heading(page, 'Set up')).toBeVisible();
  await expect(page.getByLabel('Your name')).toHaveValue('Carmen Cruz');

  await page.getByRole('button', { name: 'Next' }).click();
  await page.getByRole('button', { name: /^R-TL01/ }).click();
  await page.getByRole('button', { name: 'This is my role' }).click();
  await expect(heading(page, 'Regen Time Tracking')).toBeVisible();

  // Settings shows the role read-only, with no way to add a source and no CHW report (0032).
  await page.getByRole('button', { name: 'Settings' }).click();
  await expect(page.getByText('R-TL01 · Resilience Team Lead')).toBeVisible();
  await expect(page.getByText('Set at setup. Ask the office to change it.')).toBeVisible();
  await expect(page.getByLabel('Hourly rate for REGEN-GO')).toHaveValue('22.00');
  await expect(page.getByText('Add a funding source')).toHaveCount(0);
  await expect(page.getByText('Work Hours Report')).toHaveCount(0);
  await expectAccessible(page, 'settings with a role');
});

test("a Team Lead entry: the role's lines, tasks and counts with units", async ({ page }) => {
  await page.clock.install({ time: new Date('2026-11-03T09:00:00-07:00') });
  await setUp(page, 'R-TL01');
  await recordTime(page, '2026-11-02', '09:00', '10:00');
  await page.getByRole('button', { name: 'Next' }).click();
  await expect(heading(page, 'What did you do?')).toBeVisible();
  await expect(page.getByText('Billed to: REGEN-GO')).toBeVisible();
  await expect(page.getByText('Pick a budget line to see its tasks.')).toBeVisible();

  await page
    .locator('.field', { has: page.getByText('Budget line', { exact: true }) })
    .getByRole('button')
    .click();
  const lines = page.getByRole('dialog').getByRole('button');
  await expect(lines.filter({ hasText: 'Other' })).toHaveCount(1);
  await expect(lines.filter({ hasText: 'CHW referrals' })).toHaveCount(0);
  await page
    .getByRole('dialog')
    .getByRole('button', { name: 'Resilient Home Services contracting', exact: true })
    .click();
  await expect(taskBox(page, 'Water harvesting')).toBeVisible();
  await expect(taskBox(page, 'Dump runs')).toHaveCount(0);
  await taskBox(page, 'Water harvesting').check();
  await expectAccessible(page, 'role task step');
  await page.getByRole('button', { name: 'Next' }).click();

  await expect(heading(page, 'Counts and notes')).toBeVisible();
  await expect(page.getByText('Water capacity added')).toBeVisible();
  await expect(page.getByText('Trees planted')).toHaveCount(0);
  await expect(page.getByText('Contacts')).toHaveCount(0);
  await page.getByRole('button', { name: 'More water capacity added' }).click();
  await expect(page.getByText('1 gal')).toBeVisible();

  // "Add another count" points to a count the entry already has (decision 0029).
  await page.getByRole('button', { name: '+ Add another count' }).click();
  await page.getByLabel('Count 1 name').fill('water CAPACITY added');
  await expect(
    page.getByText('Water capacity added is already a count above. Use that one.'),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Save entry' }).click();
  await expect(heading(page, 'Counts and notes')).toBeVisible();
  await expect(
    page.getByText('One extra count repeats a count above. Use that one, or remove it.'),
  ).toBeVisible();
  await expectAccessible(page, 'duplicate count');
  await page.getByLabel('Count 1 name').fill('Rain barrels');
  await page.getByRole('button', { name: 'Save entry' }).click();
  await expect(heading(page, 'Regen Time Tracking')).toBeVisible();
  await expect(page.getByRole('button', { name: /Water harvesting/ })).toBeVisible();

  // My stats for a role with no raise and no certification (decision 0032).
  await expect(stat(page, 'Hours invoiced')).toContainText('+ 1 hr not yet invoiced');
  await expect(stat(page, /pay increase/)).toHaveCount(0);
  await expect(stat(page, /CHW Cert/)).toHaveCount(0);
  await expect(page.getByText('No counts yet.')).toBeVisible();

  await page.getByRole('button', { name: 'Generate Regen Invoice' }).click();
  await page.getByRole('button', { name: 'Apply signature' }).click();
  await page.getByRole('button', { name: 'Create invoice files' }).click();
  await expect(heading(page, 'Invoice created')).toBeVisible();
  await page.getByRole('button', { name: 'Done' }).click();
  await page.getByRole('button', { name: 'Done anyway' }).click();
  await expect(heading(page, 'Regen Time Tracking')).toBeVisible();
  await expect(stat(page, 'Hours invoiced')).toContainText('1 hr');
  await expect(stat(page, 'Water capacity added')).toContainText('1 gal');
  await expect(page.getByText('No counts yet.')).toHaveCount(0);
  await expect(page.getByText('Counts invoices and timesheets made on this phone.')).toBeVisible();
  await expectAccessible(page, 'team lead my stats');
});

test('a CHW Trainee entry is billed to the one line, with its tasks counts', async ({ page }) => {
  await page.clock.install({ time: new Date('2026-11-03T09:00:00-07:00') });
  await setUp(page);
  await recordTime(page, '2026-11-02', '09:00', '10:00');
  await page.getByRole('button', { name: 'Next' }).click();
  await expect(page.getByText('Billed to: TISUPP · CHW experience hours')).toBeVisible();
  await taskBox(page, 'Outreach').check();
  await page.getByRole('button', { name: 'Next' }).click();
  await expect(heading(page, 'Counts and notes')).toBeVisible();
  await expect(page.getByText('Contacts')).toBeVisible();
  await expect(page.getByText('Rides provided')).toHaveCount(0);
  await page.getByRole('button', { name: 'Save entry' }).click();
  await expect(heading(page, 'Regen Time Tracking')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Generate Regen Invoice' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Not yet invoiced' })).toBeVisible();
});

test('an employee submits timesheets', async ({ page }) => {
  await page.clock.install({ time: new Date('2026-11-03T09:00:00-07:00') });
  await setUp(page, 'CHW-TE01');
  await expect(page.getByRole('heading', { name: 'Not yet submitted' })).toBeVisible();
  await expect(page.getByRole('button', { name: /Past timesheets/ })).toBeVisible();

  await recordTime(page, '2026-11-02', '09:00', '10:00');
  await page.getByRole('button', { name: 'Next' }).click();
  await taskBox(page, 'Outreach').check();
  await page.getByRole('button', { name: 'Next' }).click();
  await page.getByRole('button', { name: 'Save entry' }).click();
  await expect(page.getByRole('button', { name: 'Submit timesheet' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Generate Regen Invoice' })).toHaveCount(0);
  await expectAccessible(page, 'employee home');

  await page.getByRole('button', { name: /Past timesheets/ }).click();
  await expect(heading(page, 'Past timesheets')).toBeVisible();
  await expect(page.getByText('No timesheets yet.')).toBeVisible();
  await page.getByRole('button', { name: 'Back' }).click();

  // No NTE for employees (decision 0031); the CHW report stays (decision 0032).
  await page.getByRole('button', { name: 'Settings' }).click();
  await expect(page.getByText('CHW-TE01 · CHW Trainee (Employee)')).toBeVisible();
  await expect(page.getByLabel(/Not-to-exceed/)).toHaveCount(0);
  await expect(page.getByLabel(/Next invoice number/)).toBeVisible();
  await expect(page.getByText('Work Hours Report')).toBeVisible();
});

test('after every source ends, only time dated inside a period can be recorded', async ({
  page,
}) => {
  await page.clock.install({ time: new Date('2027-10-02T09:00:00-07:00') });
  await setUp(page);
  await expect(page.getByText('No active funding for your role. Ask the office.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Start timer' })).toHaveCount(0);

  await recordTime(page, '2027-10-01', '09:00', '10:00');
  await expect(
    page.getByText('None of your funding takes time on this date. Ask the office.'),
  ).toBeVisible();
  await expect(page.getByRole('button', { name: 'Next' })).toBeDisabled();

  await page.getByLabel('Date').fill('2027-09-30');
  await expect(page.getByRole('button', { name: 'Next' })).toBeEnabled();
  await page.getByRole('button', { name: 'Next' }).click();
  await taskBox(page, 'Outreach').check();
  await page.getByRole('button', { name: 'Next' }).click();
  await page.getByRole('button', { name: 'Save entry' }).click();
  await expect(heading(page, 'Regen Time Tracking')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Generate Regen Invoice' })).toBeVisible();
});

test('an employee submits a timesheet: summary page, no amounts, supervisor line', async ({
  page,
}) => {
  test.setTimeout(90_000);
  await page.clock.install({ time: new Date('2026-11-03T09:00:00-07:00') });
  await stubShare(page);
  await setUp(page, 'CHW-TE01');
  await recordTime(page, '2026-11-02', '09:00', '10:30');
  await page.getByRole('button', { name: 'Next' }).click();
  await taskBox(page, 'Outreach').check();
  await page.getByRole('button', { name: 'Next' }).click();
  await page.getByRole('button', { name: 'More contacts' }).click();
  await page.getByRole('button', { name: 'Save entry' }).click();

  // My stats for an employee CHW Trainee (decision 0032).
  await expect(stat(page, 'Hours submitted')).toContainText('+ 1.5 hrs not yet submitted');
  await expect(stat(page, 'Hrs needed for pay increase')).toContainText('240 hrs');
  await expect(stat(page, 'Hrs needed for CHW Cert eligibility')).toContainText('480 hrs');

  await page.getByRole('button', { name: 'Submit timesheet' }).click();
  await expect(heading(page, 'New timesheet')).toBeVisible();
  await expect(page.getByText('Pay rate')).toBeVisible();
  // An employee sees gross wages (decision 0049); TISUPP has no codes.
  await expect(
    page.getByRole('row', { name: /Office to code.*CHW experience hours.*1\.50 hrs.*\$30\.00/ }),
  ).toBeVisible();
  await expect(
    page.getByRole('row', {
      name: /Gross wages, before taxes and withholding.*1\.50 hrs.*\$30\.00/,
    }),
  ).toBeVisible();
  await expect(page.getByText('Contract limit')).toHaveCount(0);
  await expectAccessible(page, 'timesheet preview');

  await page.getByRole('button', { name: 'Apply signature' }).click();
  await page.getByRole('button', { name: 'Create timesheet files' }).click();
  await expect(heading(page, 'Timesheet created')).toBeVisible();
  // Signed by the employee (decision 0046): the PDF's line and two next steps name the supervisor.
  await expect(
    page.getByText('Your signature is already on the PDF and the picture.'),
  ).toBeVisible();
  await expect(page.getByText(/our supervisor/)).toHaveCount(3);
  await page.getByRole('button', { name: 'Share files' }).click();
  await expect(page.getByRole('status')).toHaveText('Files shared.');
  const [files] = await sharedFiles(page);
  expect(files?.map((f) => f.name)).toEqual([
    'TISUPP_CC-2026-001_2026-11-02_to_2026-11-02.pdf',
    'TISUPP_CC-2026-001_timesheet.png',
    'TISUPP_CC-2026-001_timesheet.csv',
    'TISUPP_CC-2026-001_entries.csv',
  ]);

  const pdf = await readPdf(new Uint8Array(files?.[0]?.bytes ?? []));
  const page1 = pdf[0]?.text ?? '';
  for (const expected of [
    'TIMESHEET',
    'Pay rate $20.00/hr',
    'Office to code (CHW experience hours) GL account Class 1.50 $30.00',
    'Gross wages, before taxes and withholding 1.50 $30.00',
    'Contacts 1 1',
    'SUPERVISOR SIGNATURE',
    'Supervisor name',
  ]) {
    expect(page1).toContain(expected);
  }
  expect(page1).not.toContain('Amount due');
  expect(pdf[1]?.text).toContain('Daily log · TISUPP');
  expect(pdf[1]?.text).toContain('Total 1.50 $30.00');
  expect(pdf[1]?.text).toContain('Employee initials');

  const png = await readPng(page, files?.[1]?.bytes ?? []);
  expect(png.qr).toContain('"n":"CC-2026-001"');

  const sheet = parseCsv(files?.[2]?.bytes ?? []);
  expect(sheet.slice(0, 5).map((r) => r[0])).toEqual([
    'Timesheet #',
    'Funding source',
    'Employee',
    'Service period',
    'Pay rate',
  ]);
  const log = parseCsv(files?.[3]?.bytes ?? []);
  const header = log[0] ?? [];
  expect(log[1]?.[header.indexOf('contacts')]).toBe('1');
  expect(log[1]?.[header.indexOf('trees_planted')]).toBe('');

  await page.getByRole('button', { name: 'Done' }).click();
  await expect(stat(page, 'Hours submitted')).toContainText('1.5 hrs');
  await expect(stat(page, 'Hrs needed for pay increase')).toContainText('238.5 hrs');
  await expect(stat(page, 'Contacts')).toContainText('1');
  await page.getByRole('button', { name: /Past timesheets 1 timesheet/ }).click();
  await expect(page.getByRole('button', { name: /CC-2026-001/ })).toContainText('1.5 hrs');
});

test("a Certified CHW: both sources, Leo's tasks, a timesheet with no core competencies", async ({
  page,
}) => {
  test.setTimeout(90_000);
  await page.clock.install({ time: new Date('2026-11-16T09:00:00-07:00') });
  await stubShare(page);
  await page.goto('./');
  await fillDetails(page);
  await page.getByRole('button', { name: 'Next' }).click();
  await page.getByRole('button', { name: /^CHW-CE01/ }).click();
  await expect(heading(page, 'Your role')).toBeVisible();
  await expect(page.getByText('TISUPP Grant')).toBeVisible();
  await expect(page.getByText("Leo's", { exact: true })).toBeVisible();
  await expect(page.getByText('CHW experience hours')).toHaveCount(0);
  await expect(page.getByRole('textbox', { name: /rate/i }).first()).toHaveValue('25.00');
  await page.getByRole('button', { name: 'This is my role' }).click();
  await expect(heading(page, 'Regen Time Tracking')).toBeVisible();

  // No raise or certification for a Certified CHW (decision 0035).
  await expect(stat(page, /pay increase/)).toHaveCount(0);
  await expect(stat(page, /CHW Cert/)).toHaveCount(0);

  await recordTime(page, '2026-11-16', '07:00', '09:00');
  await page.getByRole('button', { name: 'Next' }).click();
  await expect(heading(page, 'What did you do?')).toBeVisible();
  await pickLine(page, "Leo's");
  await taskBox(page, 'Cooking Monday breakfast').check();
  await expect(taskBox(page, 'Outreach')).toHaveCount(0);
  await expectAccessible(page, 'certified chw task step');
  await page.getByRole('button', { name: 'Next' }).click();
  await expect(heading(page, 'Counts and notes')).toBeVisible();
  await page.getByRole('button', { name: 'More meals cooked' }).click();
  await expect(page.getByText('Contacts')).toHaveCount(0);
  await page.getByRole('button', { name: 'Save entry' }).click();
  await expect(heading(page, 'Regen Time Tracking')).toBeVisible();

  await page.getByRole('button', { name: 'Submit timesheet' }).click();
  await expect(heading(page, 'New timesheet')).toBeVisible();
  await page.getByRole('button', { name: 'Apply signature' }).click();
  await page.getByRole('button', { name: 'Create timesheet files' }).click();
  await expect(heading(page, 'Timesheet created')).toBeVisible();
  await page.getByRole('button', { name: 'Share files' }).click();
  await expect(page.getByRole('status')).toHaveText('Files shared.');
  const [files] = await sharedFiles(page);
  const pdf = await readPdf(new Uint8Array(files?.[0]?.bytes ?? []));
  const page1 = pdf[0]?.text ?? '';
  expect(page1).toContain('Pay rate $25.00/hr');
  expect(page1).toContain("Salaries Leo's:Monday Breakfast Service 2.00 $50.00");
  expect(page1).toContain('Gross wages, before taxes and withholding 2.00 $50.00');
  expect(page1).toContain('hours have not been reported under any other funding source');
  expect(pdf[1]?.text).toContain('Cooking Monday breakfast');
  expect(pdf[1]?.text).not.toContain('CORE COMPETENCY');
  const log = parseCsv(files?.[3]?.bytes ?? []);
  const header = log[0] ?? [];
  expect(log[1]?.[header.indexOf('meals_cooked')]).toBe('1');
  await page.getByRole('button', { name: 'Done' }).click();
  await expect(stat(page, 'Meals cooked')).toContainText('1');

  await page.getByRole('button', { name: 'Settings' }).click();
  await expect(page.getByText('CHW-CE01 · Certified CHW (Employee)')).toBeVisible();
  await expect(page.getByText('Work Hours Report')).toHaveCount(0);
});

test('a Regen Generalist: LEHR resets paid per reset, their hours tracked, not billed', async ({
  page,
}) => {
  test.setTimeout(90_000);
  await page.clock.install({ time: new Date('2026-11-17T09:00:00-07:00') });
  await stubShare(page);
  await page.goto('./');
  await fillDetails(page);
  await page.getByRole('button', { name: 'Next' }).click();
  await page.getByRole('button', { name: /^R-GC01/ }).click();
  await expect(heading(page, 'Your role')).toBeVisible();
  await expect(page.getByText('R-GC01 · Regen Generalist Contractor')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Community Care Work' })).toBeVisible();
  // No preset rate: the contractor types it (decision 0038).
  await expect(page.getByLabel('Hourly rate for REGEN-GO')).toHaveValue('');
  await page.getByLabel('Hourly rate for REGEN-GO').fill('20.00');
  await expectAccessible(page, 'generalist review role');
  await page.getByRole('button', { name: 'This is my role' }).click();
  await expect(heading(page, 'Regen Time Tracking')).toBeVisible();

  // 1 hr: LEHR reset 0.5 hr (not billed) and Garden maintenance 0.5 hr; 2.5 resets.
  await recordTime(page, '2026-11-16', '09:00', '10:00');
  await page.getByRole('button', { name: 'Next' }).click();
  await pickLine(page, 'Eat Local Network');
  await taskBox(page, 'LEHR reset').check();
  await taskBox(page, 'Garden maintenance').check();
  await page.getByRole('button', { name: 'Next' }).click();
  await expect(heading(page, 'Split your time')).toBeVisible();
  await expect(page.getByText('LEHR reset (tracked, not billed)')).toBeVisible();
  await page.getByRole('button', { name: 'Less time on LEHR reset' }).click();
  await page.getByRole('button', { name: 'Less time on LEHR reset' }).click();
  await page.getByRole('button', { name: 'More time on Garden maintenance' }).click();
  await page.getByRole('button', { name: 'More time on Garden maintenance' }).click();
  await expectAccessible(page, 'generalist split step');
  await page.getByRole('button', { name: 'Next' }).click();
  await expect(heading(page, 'Counts and notes')).toBeVisible();
  const more = page.getByRole('button', { name: 'More lehrs reset' });
  for (let i = 0; i < 10; i++) await more.click();
  await expect(page.locator('.cnt', { hasText: 'LEHRs reset' }).locator('.val')).toHaveText('2.5');
  await expectAccessible(page, 'generalist counts step');
  await page.getByRole('button', { name: 'Save entry' }).click();
  await expect(heading(page, 'Regen Time Tracking')).toBeVisible();
  await expect(page.getByText(/1 entry · 1 hr · \$360\.00/)).toBeVisible();

  await page.getByRole('button', { name: 'Generate Regen Invoice' }).click();
  await expect(
    page.getByRole('row', { name: /Eat Local Initiative:LEHR Resetting/ }),
  ).toContainText('$350.00');
  await expect(page.getByRole('row', { name: /Eat Local Initiative:Garden/ })).toContainText(
    '$10.00',
  );
  await expect(page.getByText('0.50 h paid by the hour · 0.50 h under flat pay.')).toBeVisible();
  await expectAccessible(page, 'generalist invoice preview');
  await page.getByRole('button', { name: 'Apply signature' }).click();
  await page.getByRole('button', { name: 'Create invoice files' }).click();
  await expect(heading(page, 'Invoice created')).toBeVisible();
  await page.getByRole('button', { name: 'Share files' }).click();
  await expect(page.getByRole('status')).toHaveText('Files shared.');
  const [files] = await sharedFiles(page);
  const pdf = await readPdf(new Uint8Array(files?.[0]?.bytes ?? []));
  const page1 = pdf[0]?.text ?? '';
  expect(page1).toContain(
    'LEHR garden maintenance & Support Eat Local Initiative:LEHR Resetting 0.50 $350.00',
  );
  expect(page1).toContain('Maintenance Labor Eat Local Initiative:Garden 0.50 $10.00');
  expect(page1).toContain('Amount due 1.00 $360.00');
  expect(page1).toContain('0.50 h paid by the hour · 0.50 h under flat pay');
  expect(pdf[1]?.text).toContain(
    'LEHR reset Eat Local Network 2.5 LEHRs reset at $140.00 each 0.50 Flat $350.00',
  );
  const log = parseCsv(files?.[3]?.bytes ?? []);
  const header = log[0] ?? [];
  expect(log[1]?.[header.indexOf('lehrs_reset')]).toBe('2.5');
  expect(log[1]?.[header.indexOf('unbilled_hours')]).toBe('0.50');
  await page.getByRole('button', { name: 'Done' }).click();
  await expect(stat(page, 'LEHRs reset')).toContainText('2.5');

  await page.getByRole('button', { name: 'Settings' }).click();
  await expect(
    page.getByText('LEHR reset: $140.00 each, by the “LEHRs reset” count.', { exact: false }),
  ).toBeVisible();
});

test('a Resilience Contractor: LEHR resets on Maintenance labor, paid per reset', async ({
  page,
}) => {
  test.setTimeout(90_000);
  await page.clock.install({ time: new Date('2026-11-17T09:00:00-07:00') });
  await stubShare(page);
  await page.goto('./');
  await fillDetails(page);
  await page.getByRole('button', { name: 'Next' }).click();
  await page.getByRole('button', { name: /^R-C01/ }).click();
  await expect(page.getByText('R-C01 · Resilience Contractor')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Maintenance labor' })).toBeVisible();
  await expect(page.getByLabel('Hourly rate for REGEN-GO')).toHaveValue('');
  await page.getByLabel('Hourly rate for REGEN-GO').fill('22.00');
  await page.getByRole('button', { name: 'This is my role' }).click();
  await expect(heading(page, 'Regen Time Tracking')).toBeVisible();

  // 2 hrs of LEHR reset alone: nothing billed by the hour, 1.5 resets × $140.00.
  await recordTime(page, '2026-11-16', '08:00', '10:00');
  await page.getByRole('button', { name: 'Next' }).click();
  await pickLine(page, 'Maintenance labor');
  await expect(taskBox(page, 'Firewise assessing')).toHaveCount(0);
  await taskBox(page, 'LEHR reset').check();
  await page.getByRole('button', { name: 'Next' }).click();
  await expect(heading(page, 'Counts and notes')).toBeVisible();
  const more = page.getByRole('button', { name: 'More lehrs reset' });
  for (let i = 0; i < 6; i++) await more.click();
  await expect(page.locator('.cnt', { hasText: 'LEHRs reset' }).locator('.val')).toHaveText('1.5');
  await expectAccessible(page, 'resilience contractor counts step');
  await page.getByRole('button', { name: 'Save entry' }).click();
  await expect(page.getByText(/1 entry · 2 hrs · \$210\.00/)).toBeVisible();

  await page.getByRole('button', { name: 'Generate Regen Invoice' }).click();
  await expect(page.getByText('0.00 h paid by the hour · 2.00 h under flat pay.')).toBeVisible();
  await page.getByRole('button', { name: 'Apply signature' }).click();
  await page.getByRole('button', { name: 'Create invoice files' }).click();
  await expect(heading(page, 'Invoice created')).toBeVisible();
  await page.getByRole('button', { name: 'Share files' }).click();
  await expect(page.getByRole('status')).toHaveText('Files shared.');
  const [files] = await sharedFiles(page);
  const pdf = await readPdf(new Uint8Array(files?.[0]?.bytes ?? []));
  const page1 = pdf[0]?.text ?? '';
  expect(page1).toContain(
    'LEHR garden maintenance & Support Eat Local Initiative:LEHR Resetting 2.00 $210.00',
  );
  expect(page1).toContain('Amount due 2.00 $210.00');
  expect(pdf[1]?.text).toContain('1.5 LEHRs reset at $140.00 each 2.00 Flat $210.00');
});

test('a Regen Catering Contractor: a lowered dinner fee, cakes, and an hourly task', async ({
  page,
}) => {
  test.setTimeout(90_000);
  await page.clock.install({ time: new Date('2026-11-18T09:00:00-07:00') });
  await stubShare(page);
  await page.goto('./');
  await fillDetails(page);
  await page.getByRole('button', { name: 'Next' }).click();
  await page.getByRole('button', { name: /^R-CC01/ }).click();
  await expect(page.getByText('R-CC01 · Regen Catering Contractor')).toBeVisible();
  await expect(page.getByLabel('Hourly rate for REGEN-GO')).toHaveValue('20.00');
  await page.getByRole('button', { name: 'This is my role' }).click();
  await expect(heading(page, 'Regen Time Tracking')).toBeVisible();

  // Wednesday dinner 3 hrs plus 1 hr of Leo's maintenance; 3 cakes; the fee lowered to $150.
  await recordTime(page, '2026-11-11', '14:00', '18:00');
  await page.getByRole('button', { name: 'Next' }).click();
  await pickLine(page, "Leo's");
  await taskBox(page, 'Wednesday dinner service').check();
  await taskBox(page, "Leo's maintenance").check();
  await page.getByRole('button', { name: 'Next' }).click();
  await expect(heading(page, 'Split your time')).toBeVisible();
  await expect(page.getByText('Wednesday dinner service (tracked, not billed)')).toBeVisible();
  for (let i = 0; i < 4; i++) {
    await page.getByRole('button', { name: 'Less time on Wednesday dinner service' }).click();
    await page.getByRole('button', { name: "More time on Leo's maintenance" }).click();
  }
  await expect(page.getByText('All 4 hrs assigned')).toBeVisible();
  await page.getByRole('button', { name: 'Next' }).click();
  await expect(heading(page, 'Counts and notes')).toBeVisible();
  const fee = page.getByLabel('Fee for Wednesday dinner service');
  await expect(fee).toHaveValue('200.00');
  await expect(page.getByText('Up to $200.00. Lower it if you charged less.')).toBeVisible();
  await fee.fill('250');
  await expect(page.getByText("The fee can't be more than $200.00.")).toBeVisible();
  await page.getByRole('button', { name: 'Save entry' }).click();
  await expect(page.getByText('Check the service fee.')).toBeVisible();
  await fee.fill('150');
  const moreCakes = page.getByRole('button', { name: 'More cakes made' });
  for (let i = 0; i < 3; i++) await moreCakes.click();
  await expectAccessible(page, 'catering counts step');
  await page.getByRole('button', { name: 'Save entry' }).click();
  await expect(heading(page, 'Regen Time Tracking')).toBeVisible();
  // $20.00 for Leo's maintenance + $150.00 fee + 3 × $25.00 cakes.
  await expect(page.getByText(/1 entry · 4 hrs · \$245\.00/)).toBeVisible();

  await page.getByRole('button', { name: 'Generate Regen Invoice' }).click();
  // The dinner's fee and its cakes are one row: a count takes its task's codes (decision 0049).
  await expect(page.getByRole('row', { name: /Leo's:Wednesday Dinner Service/ })).toContainText(
    '$225.00',
  );
  await expect(page.getByRole('row', { name: /Maintenance Labor/ })).toContainText('$20.00');
  await expectAccessible(page, 'catering invoice preview');
  await page.getByRole('button', { name: 'Apply signature' }).click();
  await page.getByRole('button', { name: 'Create invoice files' }).click();
  await expect(heading(page, 'Invoice created')).toBeVisible();
  await page.getByRole('button', { name: 'Share files' }).click();
  await expect(page.getByRole('status')).toHaveText('Files shared.');
  const [files] = await sharedFiles(page);
  const pdf = await readPdf(new Uint8Array(files?.[0]?.bytes ?? []));
  const page1 = pdf[0]?.text ?? '';
  expect(page1).toContain("Kitchen & Catering Labor Leo's:Wednesday Dinner Service 3.00 $225.00");
  expect(page1).toContain("Maintenance Labor Leo's 1.00 $20.00");
  expect(page1).toContain('Amount due 4.00 $245.00');
  expect(pdf[1]?.text).toContain('3.00 Flat $150.00');
  expect(pdf[1]?.text).toContain('3 Cakes made $25.00 each $75.00');
  const log = parseCsv(files?.[3]?.bytes ?? []);
  const header = log[0] ?? [];
  const dinnerRow = log.find((r) => r[header.indexOf('task')] === 'Wednesday dinner service');
  expect(dinnerRow?.[header.indexOf('fee')]).toBe('150.00');
  await page.getByRole('button', { name: 'Done' }).click();

  await page.getByRole('button', { name: 'Settings' }).click();
  await expect(
    page.getByText('Wednesday dinner service: up to $200.00 each entry.', { exact: false }),
  ).toBeVisible();
});

test('a Community Care Contractor: trips paid by distance with gas, Domestic support by the hour', async ({
  page,
}) => {
  test.setTimeout(120_000);
  await page.clock.install({ time: new Date('2026-11-18T18:00:00-07:00') });
  await stubShare(page);
  await page.goto('./');
  await fillDetails(page);
  await page.getByRole('button', { name: 'Next' }).click();
  await page.getByRole('button', { name: /^R-CCC01/ }).click();
  await expect(page.getByText('R-CCC01 · Community Care Contractor')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Community Care Work' })).toBeVisible();
  await expect(page.getByLabel('Hourly rate for REGEN-GO')).toHaveValue('');
  await page.getByLabel('Hourly rate for REGEN-GO').fill('20.00');
  await page.getByRole('button', { name: 'This is my role' }).click();
  await expect(heading(page, 'Regen Time Tracking')).toBeVisible();

  /** One trip: Transportation service alone, with its miles. */
  const trip = async (start: string, end: string, miles: number, note: RegExp) => {
    await recordTime(page, '2026-11-18', start, end);
    await page.getByRole('button', { name: 'Next' }).click();
    await pickLine(page, 'Community Care Work');
    await taskBox(page, 'Transportation service').check();
    await page.getByRole('button', { name: 'Next' }).click();
    await expect(heading(page, 'Counts and notes')).toBeVisible();
    await expect(page.getByText('One entry is one trip.', { exact: false })).toBeVisible();
    await page.getByRole('button', { name: 'Save entry' }).click();
    await expect(page.getByText('Enter the miles for this trip.')).toBeVisible();
    // Miles are typed in (decision 0045); + and − still nudge the number.
    const box = page.getByRole('textbox', { name: 'Miles driven' });
    await box.fill(String(miles - 1));
    await page.getByRole('button', { name: 'More miles driven' }).click();
    await expect(box).toHaveValue(String(miles));
    await expect(page.getByText(note)).toBeVisible();
    await page.getByRole('button', { name: 'Save entry' }).click();
    await expect(heading(page, 'Regen Time Tracking')).toBeVisible();
  };

  // A 12-mile trip ($20.00) and a 61-mile trip ($60.00 + $40.00 gas).
  await trip('08:00', '09:00', 12, /^Trip fee: \$20\.00 \(1–30 mi\)$/);
  await trip('10:00', '12:00', 61, /^Trip fee: \$60\.00 \(61–160 mi\) · Gas: \$40\.00$/);
  // 2 hrs of Domestic support at $20.00.
  await recordTime(page, '2026-11-18', '13:00', '15:00');
  await page.getByRole('button', { name: 'Next' }).click();
  await pickLine(page, 'Community Care Work');
  await taskBox(page, 'Domestic support').check();
  await page.getByRole('button', { name: 'Next' }).click();
  await expect(page.getByText('One entry is one trip.', { exact: false })).toHaveCount(0);
  await expectAccessible(page, 'community care counts step');
  await page.getByRole('button', { name: 'Save entry' }).click();
  await expect(heading(page, 'Regen Time Tracking')).toBeVisible();
  // $20.00 + $60.00 + $40.00 gas + 2 hrs × $20.00.
  await expect(page.getByText(/3 entries · 5 hrs · \$160\.00/)).toBeVisible();

  await page.getByRole('button', { name: 'Generate Regen Invoice' }).click();
  // Both trips are one row; gas has its own GL account (decision 0049).
  await expect(page.getByRole('row', { name: /Transportation Contractors/ })).toContainText(
    '$80.00',
  );
  await expect(page.getByRole('row', { name: /Fuel - transportation service/ })).toContainText(
    '$40.00',
  );
  await expect(page.getByRole('row', { name: /Domestic Support/ })).toContainText('$40.00');
  await expectAccessible(page, 'community care invoice preview');
  await page.getByRole('button', { name: 'Apply signature' }).click();
  await page.getByRole('button', { name: 'Create invoice files' }).click();
  await expect(heading(page, 'Invoice created')).toBeVisible();
  await page.getByRole('button', { name: 'Share files' }).click();
  await expect(page.getByRole('status')).toHaveText('Files shared.');
  const [files] = await sharedFiles(page);
  const pdf = await readPdf(new Uint8Array(files?.[0]?.bytes ?? []));
  const page1 = pdf[0]?.text ?? '';
  expect(page1).toContain(
    'Domestic Support Community Health Initiative:Domestic Support 2.00 $40.00',
  );
  expect(page1).toContain(
    'Fuel - transportation service Community Health Initiative:Transportation Service 0.00 $40.00',
  );
  expect(page1).toContain(
    'Transportation Contractors Community Health Initiative:Transportation Service 3.00 $80.00',
  );
  expect(page1).toContain('Amount due 5.00 $160.00');
  expect(pdf[1]?.text).toContain('Gas reimbursement $40.00');
  const log = parseCsv(files?.[3]?.bytes ?? []);
  const header = log[0] ?? [];
  const tripRows = log.filter((r) => r[header.indexOf('task')] === 'Transportation service');
  expect(
    tripRows.map((r) => [
      r[header.indexOf('miles_driven')],
      r[header.indexOf('trip_fee')],
      r[header.indexOf('gas_reimbursement')],
    ]),
  ).toEqual([
    ['12', '20.00', '0.00'],
    ['61', '60.00', '40.00'],
  ]);
  await page.getByRole('button', { name: 'Done' }).click();

  await page.getByRole('button', { name: 'Settings' }).click();
  await expect(
    page.getByText('Transportation service: $20.00 a trip for 1–30 mi', { exact: false }),
  ).toBeVisible();
});

/** Point the stored profile at another role id, as if the office's roles file changed. */
async function setStoredRole(page: Page, roleId: string) {
  await page.evaluate(async (id) => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const req = indexedDB.open('regen-time-tracking');
      req.onsuccess = () => {
        resolve(req.result);
      };
      req.onerror = () => {
        reject(req.error ?? new Error('open failed'));
      };
    });
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(['profile'], 'readwrite');
      const all = tx.objectStore('profile').getAll();
      all.onsuccess = () => {
        for (const p of all.result as object[])
          tx.objectStore('profile').put({ ...p, role_id: id });
      };
      tx.oncomplete = () => {
        resolve();
      };
      tx.onerror = () => {
        reject(tx.error ?? new Error('write failed'));
      };
    });
    db.close();
  }, roleId);
  await page.reload();
  await expect(heading(page, 'Regen Time Tracking')).toBeVisible();
}

test('a role no longer in the roles file takes no new time; waiting hours still go out', async ({
  page,
}) => {
  await page.clock.install({ time: new Date('2026-11-03T09:00:00-07:00') });
  await setUp(page);
  await recordTime(page, '2026-11-02', '09:00', '10:00');
  await page.getByRole('button', { name: 'Next' }).click();
  await taskBox(page, 'Outreach').check();
  await page.getByRole('button', { name: 'Next' }).click();
  await page.getByRole('button', { name: 'Save entry' }).click();
  await expect(heading(page, 'Regen Time Tracking')).toBeVisible();

  await setStoredRole(page, 'gone-01');
  await expect(page.getByText('Your role is no longer active. Ask the office.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Start timer' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Record time' })).toHaveCount(0);
  await expectAccessible(page, 'inactive role');

  // The waiting hour goes out under the role it was logged with.
  await page.getByRole('button', { name: 'Generate Regen Invoice' }).click();
  await page.getByRole('button', { name: 'Apply signature' }).click();
  await page.getByRole('button', { name: 'Create invoice files' }).click();
  await expect(heading(page, 'Invoice created')).toBeVisible();
});
