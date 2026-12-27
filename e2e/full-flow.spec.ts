// The whole job end to end (BUILD_PLAN M5): setup → entries over 9 dates → invoice → files →
// re-share, with axe on each screen (SPEC §5–§8, §10).
import { expect, test, type Page } from '@playwright/test';
import { readPdf } from '../tests/files/pdf-reader.js';
import {
  addEntry,
  expectAccessible,
  heading,
  parseCsv,
  pickLine,
  setUpWithoutRole,
  taskBox,
  readPng,
  sharedFiles,
  stubShare,
  ZONE,
} from './helpers.js';

test.use({ timezoneId: ZONE });

async function pickSource(page: Page, code: string): Promise<void> {
  await page.getByRole('button', { name: /^Funding source .+\. Change$/ }).click();
  await page
    .getByRole('dialog')
    .getByRole('button', { name: new RegExp(`^${code}`) })
    .click();
  await expect(page.getByRole('button', { name: `Funding source ${code}. Change` })).toBeVisible();
}

/** TISUPP entries typed in, on 8 dates; the timer adds the 9th. 10.5 h. */
const TYPED = [
  { date: '2026-10-19', start: '09:00', end: '10:00' },
  {
    date: '2026-10-20',
    start: '13:00',
    end: '14:30',
    task: 'Outreach',
    line: 'Outreach and marketing',
  },
  { date: '2026-10-21', start: '09:00', end: '09:45' },
  {
    date: '2026-10-22',
    start: '10:00',
    end: '12:00',
    task: 'Training / continuing education',
    line: 'New CHWs: training, stipends, field hours',
  },
  // Crosses midnight: belongs to its start date (SPEC §5).
  { date: '2026-10-23', start: '22:30', end: '00:15' },
  {
    date: '2026-10-26',
    start: '09:00',
    end: '10:00',
    task: 'Outreach',
    line: 'Outreach and marketing',
  },
  { date: '2026-10-27', start: '09:00', end: '11:00' },
  {
    date: '2026-10-28',
    start: '09:00',
    end: '09:30',
    task: 'Outreach',
    line: 'Outreach and marketing',
  },
];

test('setup → 9 dates of entries → invoice → files → re-share', async ({ page }) => {
  test.setTimeout(180_000);
  await page.clock.install({ time: new Date('2026-10-30T09:00:00-07:00') });
  await stubShare(page);

  await page.goto('./');
  await expect(heading(page, 'Set up')).toBeVisible();
  await expectAccessible(page, 'setup');
  await setUpWithoutRole(page, { regen: true });
  await expectAccessible(page, 'home, empty');

  // A timed entry with counts and notes: Oct 30, 9:00–10:30.
  await page.getByRole('button', { name: 'Start timer' }).click();
  await expect(page.getByRole('timer')).toBeVisible();
  await expectAccessible(page, 'timer running');
  await page.clock.fastForward('01:30:00');
  await page.getByRole('button', { name: 'Stop' }).click();
  // Split between two tasks: Client check in 1 h, Outreach 0.5 h (decision 0024).
  await taskBox(page, 'Client check in').check();
  await taskBox(page, 'Outreach').check();
  await expectAccessible(page, 'task step');
  await pickLine(page, 'CHW referrals');
  await page.getByRole('button', { name: 'Next' }).click();
  await expect(heading(page, 'Split your time')).toBeVisible();
  await page.getByRole('button', { name: 'Less time on Client check in' }).click();
  await page.getByRole('button', { name: 'Less time on Client check in' }).click();
  await expectAccessible(page, 'split step, hours left');
  await page.getByRole('button', { name: 'More time on Outreach' }).click();
  await page.getByRole('button', { name: 'More time on Outreach' }).click();
  await expect(page.getByText('All 1.5 hrs assigned')).toBeVisible();
  await expectAccessible(page, 'split step');
  await page.getByRole('button', { name: 'Next' }).click();
  await expect(heading(page, 'Counts and notes')).toBeVisible();
  await page.getByRole('button', { name: 'More contacts' }).click();
  await page.getByRole('button', { name: 'More contacts' }).click();
  await page.getByRole('button', { name: 'More referrals given' }).click();
  await page.getByLabel('Notes (optional)').fill('Met at the clinic, follow up next week');
  await expectAccessible(page, 'counts step');
  await page.getByRole('button', { name: 'Save entry' }).click();
  await expect(heading(page, 'Regen Time Tracking')).toBeVisible();

  for (const entry of TYPED) await addEntry(page, entry);
  await expect(page.getByText('9 entries · 12 hrs · $240.00')).toBeVisible();

  // One REGEN-GO entry stays off the TISUPP invoice.
  await pickSource(page, 'REGEN-GO');
  await addEntry(page, {
    date: '2026-10-29',
    start: '13:00',
    end: '14:00',
    task: 'Outreach',
    line: 'Outreach and marketing',
  });
  await expect(page.getByText('1 entry · 1 hr · $18.00')).toBeVisible();
  await pickSource(page, 'TISUPP');
  await expectAccessible(page, 'home with entries');

  // Preview.
  await page.getByRole('button', { name: 'Generate Regen Invoice' }).click();
  await expect(heading(page, 'New invoice')).toBeVisible();
  await expect(page.getByText('CC-2026-001')).toBeVisible();
  await expect(page.getByText('9 on 9 dates (2 PDF pages)')).toBeVisible();
  // No role on this phone: the office codes every budget line (decision 0049).
  const codeRow = (name: RegExp) => page.getByRole('row', { name });
  await expect(
    codeRow(/Office to code.*New CHWs: training, stipends, field hours.*2\.00 hrs.*\$40\.00/),
  ).toBeVisible();
  await expect(codeRow(/Office to code.*CHW referrals.*7\.00 hrs.*\$140\.00/)).toBeVisible();
  await expect(
    codeRow(/Office to code.*Outreach and marketing.*3\.00 hrs.*\$60\.00/),
  ).toBeVisible();
  await expect(codeRow(/Amount due.*12\.00 hrs.*\$240\.00/)).toBeVisible();
  await expectAccessible(page, 'invoice preview');

  // Create and share.
  await page.getByRole('button', { name: 'Apply signature' }).click();
  await page.getByRole('button', { name: 'Create invoice files' }).click();
  await expect(heading(page, 'Invoice created')).toBeVisible();
  await expect(page.getByText('9 entries are now locked.')).toBeVisible();
  await expectAccessible(page, 'invoice created');
  await page.getByRole('button', { name: 'Share files' }).click();
  await expect(page.getByRole('status')).toHaveText('Files shared.');
  const [first] = await sharedFiles(page);
  expect(first?.map((f) => f.name)).toEqual([
    'TISUPP_CC-2026-001_2026-10-19_to_2026-10-30.pdf',
    'TISUPP_CC-2026-001_invoice.png',
    'TISUPP_CC-2026-001_timesheet.csv',
    'TISUPP_CC-2026-001_entries.csv',
  ]);
  const [pdfFile, pngFile, timesheetFile, entriesFile] = first ?? [];

  // Entry log CSV: one row per task share of each TISUPP entry, all sharing one fingerprint.
  const [header = [], ...rows] = parseCsv(entriesFile?.bytes ?? []);
  const col = (name: string) => header.indexOf(name);
  expect(rows).toHaveLength(10);
  // Decision 0037: worked time, then the pauses (none here).
  expect(header.slice(col('raw_duration'), col('raw_duration') + 3)).toEqual([
    'raw_duration',
    'paused',
    'billed_hours',
  ]);
  expect(new Set(rows.map((r) => r[col('paused')]))).toEqual(new Set(['0:00:00']));
  expect(new Set(rows.map((r) => r[col('funding_source')]))).toEqual(new Set(['TISUPP']));
  const billed = rows.reduce((sum, r) => sum + Number(r[col('billed_hours')]) * 4, 0);
  expect(billed).toBe(48);
  const midnight = rows.find((r) => r[col('start')] === '2026-10-23T22:30:00-07:00');
  expect(midnight?.[col('entry_date')]).toBe('2026-10-23');
  expect(midnight?.[col('billed_hours')]).toBe('1.75');
  const timed = rows.filter((r) => r[col('entry_date')] === '2026-10-30');
  expect(
    timed.map((r) => ['part', 'task', 'billed_hours', 'contacts', 'notes'].map((c) => r[col(c)])),
  ).toEqual([
    ['1 of 2', 'Client check in', '1.00', '2', 'Met at the clinic, follow up next week'],
    ['2 of 2', 'Outreach', '0.50', '', ''],
  ]);
  const fingerprints = new Set(rows.map((r) => r[col('fingerprint')]));
  expect(fingerprints.size).toBe(1);
  const fingerprint = [...fingerprints][0] ?? '';
  expect(fingerprint).toMatch(/^[0-9a-f]{64}$/);

  // Timesheet CSV: the daily log as one table, same fingerprint (decision 0049).
  const sheet = parseCsv(timesheetFile?.bytes ?? []);
  expect(sheet.filter((r) => r[0] === 'Date')).toHaveLength(1);
  expect(sheet.filter((r) => /^\d{4}-\d\d-\d\d$/.test(r[0] ?? ''))).toHaveLength(10);
  expect(sheet.find((r) => r[0] === 'Total')?.slice(-3)).toEqual(['12.00', '', '240.00']);
  expect(sheet.find((r) => r[0] === 'Fingerprint')?.[1]).toBe(fingerprint);

  // PDF: invoice page plus the daily log, short fingerprint printed.
  const pdf = await readPdf(new Uint8Array(pdfFile?.bytes ?? []));
  expect(pdf).toHaveLength(2);
  expect(pdf[0]?.text).toContain('Office to code (CHW referrals) GL account Class 7.00 $140.00');
  expect(pdf[0]?.text).toContain('Amount due 12.00 $240.00');
  expect(pdf[0]?.text).toContain(
    `Fingerprint ${`${fingerprint.slice(0, 4)}-${fingerprint.slice(4, 8)}`.toUpperCase()}`,
  );
  expect(pdf[1]?.text).toContain('Daily log · TISUPP');
  expect(pdf[1]?.text).toContain('DATE TASK NOTES HOURS PAY AMOUNT');
  expect(pdf[1]?.text).toContain('Total 12.00 $240.00');

  // Picture of page 1 (decision 0018): its QR code carries the same fingerprint.
  const png = await readPng(page, pngFile?.bytes ?? []);
  expect([png.width, png.height]).toEqual([1700, 2200]);
  expect(png.qr).toContain(`"f":"${fingerprint}"`);

  // Home: TISUPP is clear; REGEN-GO still waits.
  await page.getByRole('button', { name: 'Done' }).click();
  await expect(page.getByText('Start timer and start working or record time.')).toBeVisible();
  await pickSource(page, 'REGEN-GO');
  await expect(page.getByText('1 entry · 1 hr · $18.00')).toBeVisible();

  // Settings, then re-share from Past invoices on Home: the same bytes (SPEC §6).
  await page.getByRole('button', { name: 'Settings' }).click();
  await expectAccessible(page, 'settings');
  await page.getByRole('button', { name: 'Back' }).click();
  await expectAccessible(page, 'home with past invoices');
  await page.getByRole('button', { name: /Past invoices 1 invoice/ }).click();
  await expect(heading(page, 'Past invoices')).toBeVisible();
  await expectAccessible(page, 'past invoices');
  await page.getByRole('button', { name: /CC-2026-001/ }).click();
  await expect(heading(page, 'Invoice CC-2026-001')).toBeVisible();
  await page.getByRole('button', { name: 'Share files' }).click();
  await expect(page.getByRole('status')).toHaveText('Files shared.');
  const [, again] = await sharedFiles(page);
  expect(again).toEqual(first);
});
