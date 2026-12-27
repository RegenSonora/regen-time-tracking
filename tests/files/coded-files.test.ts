// The files of records made from decision 0049 on: page 1 by GL account and class, the daily log,
// the picture, and the timesheet CSV as one table.
import { describe, expect, it } from 'vitest';
import { coding } from '../../src/core/coding';
import { dailyLog } from '../../src/core/daily-log';
import { shortFingerprint } from '../../src/core/fingerprint';
import type { InvoiceInput } from '../../src/core/invoice';
import type { Entry, Invoice, Role } from '../../src/core/types';
import {
  buildInvoiceFiles,
  entriesCsvName,
  invoicePageShapes,
  pdfName,
  pngName,
  timesheetCsvName,
} from '../../src/files';
import { timesheetCsv } from '../../src/files/csv/timesheet-csv';
import { dailyLogPages, drawDailyLogPage, LOG_SIZE } from '../../src/files/pdf/daily-log-page';
import { drawInvoicePage, invoiceCodesPages } from '../../src/files/pdf/invoice-page';
import { invoicePageCount } from '../../src/files/pdf/invoice-pdf';
import { LETTER, LETTER_LANDSCAPE, PdfPage } from '../../src/files/pdf/writer';
import {
  countDefs,
  counts,
  findTestRole,
  makeEntry,
  regen,
  tisupp,
} from '../core/fixtures/wireframe-sample';
import { csvText, invoiceFrom, sampleInvoice } from './helpers';
import { readPdf } from './pdf-reader';

const catering = findTestRole('r-cc01');
const certified = findTestRole('chw-ce01');
const generalist = findTestRole('r-gc01');
const driver = findTestRole('r-ccc01');

const work = (
  role: Role,
  date: string,
  start: string,
  stop: string,
  task: string,
  line: string,
  extra: Partial<Entry> = {},
) => makeEntry(date, start, stop, task, line, { source_id: regen.id, role_id: role.id, ...extra });

const regenInvoice = (
  role: Role,
  entries: Entry[],
  rate = 2000,
  more: Partial<InvoiceInput> = {},
) =>
  invoiceFrom({
    now: '2026-12-19T09:00:00-07:00',
    invoice_date: '2026-12-19',
    source: regen,
    settings: { source_id: regen.id, rate_cents: rate, nte_cents: null },
    role,
    entries,
    prior_invoices: [],
    ...more,
  });

// The contractor mockup Chris approved: a catering week, $610.00.
const cateringWeek = () =>
  regenInvoice(catering, [
    work(catering, '2026-12-14', '06:00:00', '11:00:00', 'monday-breakfast-service', 'leos', {
      fees: { 'monday-breakfast-service': 20000 },
      notes: 'Eggs and pancakes',
    }),
    work(catering, '2026-12-15', '09:00:00', '11:30:00', 'leos-maintenance', 'leos', {
      notes: 'Fixed sink leak',
    }),
    work(catering, '2026-12-16', '14:00:00', '20:00:00', 'wednesday-dinner-service', 'leos', {
      fees: { 'wednesday-dinner-service': 20000 },
      counts: counts({}, { cakes_made: 2, meals_served: 88 }),
    }),
    work(catering, '2026-12-17', '08:00:00', '11:00:00', 'gleaning', 'eat-local-network'),
    work(
      catering,
      '2026-12-18',
      '08:00:00',
      '09:30:00',
      'vehicle-maintenance',
      'maintenance-labor',
    ),
    work(catering, '2026-12-18', '10:00:00', '11:00:00', 'leos-other', 'leos', {
      notes: 'Moved tables',
    }),
  ]);

// The employee mockup: a Certified CHW's week at $25.00, $481.25.
const employeeWeek = () =>
  regenInvoice(
    certified,
    [
      work(
        certified,
        '2026-12-14',
        '08:00:00',
        '10:00:00',
        'client-follow-up',
        'community-health-work',
        {
          notes: 'By phone',
          counts: counts({ referral_followups: 3, contacts: 5 }),
        },
      ),
      work(
        certified,
        '2026-12-14',
        '10:00:00',
        '11:00:00',
        'documentation',
        'community-health-work',
      ),
      work(
        certified,
        '2026-12-15',
        '08:00:00',
        '12:00:00',
        'transportation-service',
        'community-health-work',
        {
          counts: counts({ rides_provided: 2 }, { miles_driven: 84 }),
        },
      ),
      work(
        certified,
        '2026-12-16',
        '08:00:00',
        '09:30:00',
        'client-follow-up',
        'community-health-work',
      ),
      work(certified, '2026-12-16', '13:00:00', '16:00:00', 'hosting-open-hours', 'leos'),
      work(
        certified,
        '2026-12-17',
        '08:00:00',
        '09:30:00',
        'documentation',
        'community-health-work',
      ),
      work(certified, '2026-12-17', '13:00:00', '16:00:00', 'hosting-open-hours', 'leos'),
      work(certified, '2026-12-18', '08:00:00', '10:00:00', 'admin-staffing', 'admin'),
      work(certified, '2026-12-18', '10:00:00', '11:15:00', 'other', 'other'),
    ],
    2500,
  );

const pdfOf = async (invoice: Invoice, source = regen) => {
  const [pdf] = buildInvoiceFiles(invoice, source, countDefs);
  if (!pdf) throw new Error('no PDF');
  return readPdf(pdf.bytes);
};

describe('PDF page 1 by GL account and class (decision 0049)', () => {
  it('lists the contractor mockup: codes, hours, amounts, blanks and the total', async () => {
    const invoice = await cateringWeek();
    const pages = await pdfOf(invoice);
    expect(pages.map((p) => [p.width, p.height])).toEqual([
      [612, 792],
      [792, 612],
    ]);
    const text = pages[0]?.text ?? '';
    for (const expected of [
      'INVOICE',
      'Hourly rate $20.00/hr',
      'GL ACCOUNT CLASS HOURS AMOUNT',
      'Gleaning and Food processing Labor Eat Local Initiative:Gleaning 3.00 $60.00',
      "Kitchen & Catering Labor Leo's:Monday Breakfast Service 5.00 $200.00",
      "Kitchen & Catering Labor Leo's:Wednesday Dinner Service 6.00 $250.00",
      "Maintenance Labor Leo's 2.50 $50.00",
      'Maintenance Labor Office to code For: Vehicle maintenance 1.50 $30.00',
      "Office to code For: Leo's other Leo's 1.00 $20.00",
      'Amount due 19.00 $610.00',
      '8.00 h paid by the hour · 11.00 h under flat pay',
      'Meals served 88',
      'CONTRACTOR',
      'Payment date',
      `Fingerprint ${shortFingerprint(invoice.fingerprint)}`,
      `${invoice.number} · Page 1 of 2`,
    ]) {
      expect(text).toContain(expected);
    }
    // No budget line section, and none of the old table's rate column or fee rows.
    for (const gone of ['BUDGET LINE', 'RATE', 'up to', 'tracked, not billed', 'Cakes made at']) {
      expect(text).not.toContain(gone);
    }
  });

  it('gives an employee gross wages, with the supervisor line and no payment box', async () => {
    const invoice = await employeeWeek();
    const text = (await pdfOf(invoice))[0]?.text ?? '';
    for (const expected of [
      'TIMESHEET',
      'Pay rate $25.00/hr',
      'Salaries Admin 2.00 $50.00',
      'Salaries Community Health Initiative:CHW Resource development 2.50 $62.50',
      'Salaries Community Health Initiative:CHW Services 3.50 $87.50',
      'Salaries Community Health Initiative:Transportation Service 4.00 $100.00',
      "Salaries Leo's:Open Hours 6.00 $150.00",
      'Salaries Office to code For: Other 1.25 $31.25',
      'Gross wages, before taxes and withholding 19.25 $481.25',
      'SUPERVISOR SIGNATURE',
    ]) {
      expect(text).toContain(expected);
    }
    for (const gone of ['Amount due', 'Payment date', 'under flat pay', 'Total hours']) {
      expect(text).not.toContain(gone);
    }
  });

  it('orders counts by this period, highest first', async () => {
    const text = (await pdfOf(await employeeWeek()))[0]?.text ?? '';
    const at = (label: string) => text.indexOf(label);
    expect(at('Miles driven')).toBeGreaterThan(-1);
    expect(at('Miles driven')).toBeLessThan(at('Contacts'));
    expect(at('Contacts')).toBeLessThan(at('Referral follow-ups'));
    expect(at('Referral follow-ups')).toBeLessThan(at('Rides provided'));
  });

  it('prints one "Office to code" row per budget line when nothing is coded (TISUPP)', async () => {
    const invoice = await sampleInvoice();
    const text = (await pdfOf(invoice, tisupp))[0]?.text ?? '';
    for (const expected of [
      'Office to code (New CHWs: training, stipends, field hours) GL account Class 3.00 $60.00',
      'Office to code (CHW referrals) GL account Class 3.25 $65.00',
      'Office to code (Outreach and marketing) GL account Class 3.00 $60.00',
      'Amount due 9.25 $185.00',
      'Not-to-exceed amount $5,000.00',
    ]) {
      expect(text).toContain(expected);
    }
  });

  it('keeps page 1 at 8 pt or more with the rows on it, or moves them to pages of their own', async () => {
    // Every Generalist task on its own day: 33 tasks, most with codes of their own.
    const tasks = generalist.funding
      .find((f) => f.source_id === regen.id)
      ?.budget_lines.flatMap((l) => l.tasks.map((t) => [l.id, t.id] as const));
    const entries = (tasks ?? []).map(([line, task], i) =>
      work(
        generalist,
        `2026-11-${String(1 + (i % 28)).padStart(2, '0')}`,
        `${String(6 + Math.floor(i / 28) * 2).padStart(2, '0')}:00:00`,
        `${String(7 + Math.floor(i / 28) * 2).padStart(2, '0')}:00:00`,
        task,
        line,
        { notes: 'Long note about the work done that day, with detail. '.repeat(3) },
      ),
    );
    const invoice = await regenInvoice(generalist, entries);
    const rows = coding(invoice).rows;
    const codes = invoiceCodesPages(invoice);
    expect(codes.length).toBeGreaterThan(0);
    expect(codes.flat()).toEqual(rows);
    const pages = await pdfOf(invoice);
    expect(pages).toHaveLength(invoicePageCount(invoice, regen));
    const page1 = pages[0]?.text ?? '';
    expect(page1).toContain(
      `Listed on ${codes.length === 1 ? 'page 2' : `pages 2 to ${String(codes.length + 1)}`}`,
    );
    expect(page1).toContain('Amount due');
    expect(page1).toContain('CONTRACTOR');
    expect(page1).toContain(`Page 1 of ${String(pages.length)}`);
    // The rows' own pages are portrait, hold every row and end with the total.
    const codeText = pages
      .slice(1, 1 + codes.length)
      .map((p) => {
        expect([p.width, p.height]).toEqual([612, 792]);
        return p.text;
      })
      .join(' ');
    expect(codeText).toContain('GL account and class');
    for (const row of rows) {
      if (row.gl_account) expect(codeText).toContain(row.gl_account.split(' ')[0]);
    }
    expect(codeText).toContain(
      `Amount due ${(invoice.total_quarters / 4 + (invoice.unbilled_quarters ?? 0) / 4).toFixed(2)}`,
    );
    // Page 1 itself fits, and so does every page after it.
    const page = new PdfPage(LETTER.width, LETTER.height);
    expect(drawInvoicePage(page, invoice, pages.length, codes.length).spare).toBeGreaterThanOrEqual(
      0,
    );
  });

  it('keeps the rows on page 1 when they fit', async () => {
    expect(invoiceCodesPages(await cateringWeek())).toEqual([]);
    expect(invoiceCodesPages(await employeeWeek())).toEqual([]);
  });
});

describe('PDF daily log (decision 0049)', () => {
  it('lists the contractor mockup one row per task per day, with pay and amount', async () => {
    const invoice = await cateringWeek();
    const text = (await pdfOf(invoice))[1]?.text ?? '';
    for (const expected of [
      'Daily log · REGEN-GO',
      'Carmen Cruz',
      'Dec 14 – Dec 18, 2026',
      `Invoice ${invoice.number} · Rate $20.00/h`,
      'DATE TASK NOTES HOURS PAY AMOUNT',
      "Mon 12/14 Monday breakfast service Leo's Eggs and pancakes 5.00 Flat $200.00",
      "Tue 12/15 Leo's maintenance Leo's Fixed sink leak 2.50 $20.00/h $50.00",
      "Wed 12/16 Wednesday dinner service Leo's 6.00 Flat $200.00",
      '2 Cakes made $25.00 each $50.00',
      'Thu 12/17 Gleaning Eat Local Network 3.00 $20.00/h $60.00',
      'Fri 12/18 Vehicle maintenance Maintenance labor 1.50 $20.00/h $30.00',
      "Leo's other Leo's Moved tables 1.00 $20.00/h $20.00",
      'Total 19.00 $610.00',
      'Contractor initials',
      `${invoice.number} · Page 2 of 2`,
    ]) {
      expect(text).toContain(expected);
    }
    // The date prints once per day; codes and rollups are not here.
    expect(text.match(/Fri 12\/18/g)).toHaveLength(1);
    for (const gone of ['GL ACCOUNT', 'Kitchen & Catering', 'SUBTOTAL', 'Page total']) {
      expect(text).not.toContain(gone);
    }
  });

  it('prints wages for an employee', async () => {
    const invoice = await employeeWeek();
    const text = (await pdfOf(invoice))[1]?.text ?? '';
    expect(text).toContain(`Timesheet ${invoice.number} · Pay rate $25.00/h`);
    expect(text).toContain(
      'Mon 12/14 Client follow up Community Health Work By phone 2.00 $25.00/h $50.00',
    );
    expect(text).toContain('Total 19.25 $481.25');
    expect(text).toContain('Employee initials');
  });

  it('prints the core competency under the task for a CHW role', async () => {
    const invoice = await invoiceFrom({ role: findTestRole('chw-te01') });
    const text = (await pdfOf(invoice, tisupp))[1]?.text ?? '';
    expect(text).toContain(
      'Tue 10/20 Outreach Outreach and marketing · Outreach Library table 0.50 $20.00/h $10.00',
    );
    expect(text).toContain('Total 9.25 $185.00');
  });

  it('gives gas its own row and a flat-rate task its count', async () => {
    const invoice = await regenInvoice(driver, [
      work(
        driver,
        '2026-12-14',
        '08:00:00',
        '09:30:00',
        'transportation-service',
        'community-care-work',
        {
          counts: counts({}, { miles_driven: 45 }),
          notes: 'Clinic',
        },
      ),
    ]);
    const text = (await pdfOf(invoice))[1]?.text ?? '';
    expect(text).toContain('Transportation service Community Care Work Clinic 1.50 Flat $40.00');
    expect(text).toContain('Gas reimbursement $20.00');
    expect(text).toContain('Total 1.50 $60.00');

    const reset = await regenInvoice(generalist, [
      work(generalist, '2026-12-14', '08:00:00', '11:00:00', 'lehr-reset', 'eat-local-network', {
        counts: counts({}, { lehrs_reset: 10 }),
      }),
    ]);
    expect((await pdfOf(reset))[1]?.text).toContain(
      'LEHR reset Eat Local Network 2.5 LEHRs reset at $140.00 each 3.00 Flat $350.00',
    );
  });

  it('breaks long logs over pages, never shrinks below 8 pt and never cuts a note', async () => {
    const note = (i: number) =>
      `Day ${String(i)}: ` +
      'met the family, went over the plan and wrote up next steps. '.repeat(6) +
      `End ${String(i)}.`;
    const entries = Array.from({ length: 24 }, (_, i) =>
      work(
        certified,
        `2026-11-${String(i + 1).padStart(2, '0')}`,
        '08:00:00',
        '10:00:00',
        i % 2 ? 'documentation' : 'client-follow-up',
        'community-health-work',
        { notes: note(i) },
      ),
    );
    const invoice = await regenInvoice(certified, entries, 2500);
    const log = dailyLogPages(invoice);
    expect(log.length).toBeGreaterThan(2);
    expect(LOG_SIZE).toBeGreaterThanOrEqual(8);
    const pages = await pdfOf(invoice);
    expect(pages).toHaveLength(1 + log.length);
    const logText = pages
      .slice(1)
      .map((p) => p.text)
      .join(' ');
    // Every note is whole: its first and last words are there, and nothing ends in "…".
    for (let i = 0; i < 24; i++) {
      expect(logText).toContain(`Day ${String(i)}:`);
      expect(logText).toContain(`End ${String(i)}.`);
    }
    expect(logText).not.toContain('…');
    // Each page has its page total; they add up to the total on the last page.
    expect(log.reduce((sum, p) => sum + p.amount_cents, 0)).toBe(invoice.total_cents);
    expect(log.reduce((sum, p) => sum + p.quarters, 0)).toBe(dailyLog(invoice).quarters);
    pages.slice(1).forEach((p, i) => {
      expect([p.width, p.height]).toEqual([792, 612]);
      expect(p.text).toContain('Page total');
      expect(p.text).toContain(`Part ${String(i + 1)} of ${String(log.length)}`);
      expect(p.text).toContain(`Page ${String(i + 2)} of ${String(pages.length)}`);
      if (i < log.length - 1) expect(p.text).toContain(`Continued on page ${String(i + 3)}.`);
    });
    expect(pages[pages.length - 1]?.text).toContain('Total 48.00 $1,200.00');
    expect(pages[1]?.text).not.toContain('Total 48.00');
    // Nothing runs off a page.
    log.forEach((_, i) => {
      const page = new PdfPage(LETTER_LANDSCAPE.width, LETTER_LANDSCAPE.height);
      expect(
        drawDailyLogPage(page, invoice, log, i, i + 2, pages.length).spare,
      ).toBeGreaterThanOrEqual(0);
    });
  });

  it('runs a note taller than a page on to the next page', async () => {
    const long = 'word '.repeat(2400) + 'LAST';
    const invoice = await regenInvoice(catering, [
      work(catering, '2026-12-17', '08:00:00', '11:00:00', 'gleaning', 'eat-local-network', {
        notes: long,
      }),
    ]);
    const log = dailyLogPages(invoice);
    expect(log.length).toBeGreaterThan(1);
    const pages = (await pdfOf(invoice)).slice(1);
    expect(pages[1]?.text).toContain('Gleaning (continued)');
    expect(pages[pages.length - 1]?.text).toContain('LAST');
    expect(
      pages
        .map((p) => p.text)
        .join(' ')
        .match(/word/g),
    ).toHaveLength(2400);
    // Hours and amount print once, with the row's first piece.
    expect(log.map((p) => p.amount_cents)).toEqual([6000, ...log.slice(1).map(() => 0)]);
  });
});

describe('the picture and the CSV (decision 0049)', () => {
  it('paints page 1 by GL account and class, as the PDF has it', async () => {
    const invoice = await cateringWeek();
    const page = invoicePageShapes(invoice, regen);
    expect([page.width, page.height]).toEqual([612, 792]);
    const strings = page.shapes.flatMap((s) => (s.kind === 'text' ? [s.text] : []));
    for (const expected of [
      'INVOICE',
      'GL ACCOUNT',
      'CLASS',
      "Leo's:Monday Breakfast Service",
      'Office to code',
      'For: Vehicle maintenance',
      'Amount due',
      '$610.00',
      `${invoice.number} · Page 1 of 2`,
    ]) {
      expect(strings).toContain(expected);
    }
    expect(strings).not.toContain('BUDGET LINE');
  });

  it('shows an employee their wages on the picture', async () => {
    const page = invoicePageShapes(await employeeWeek(), regen);
    const strings = page.shapes.flatMap((s) => (s.kind === 'text' ? [s.text] : []));
    expect(strings).toContain('Gross wages, before taxes and withholding');
    expect(strings).toContain('$481.25');
  });

  it('still makes the same three files, with the same names', async () => {
    const invoice = await cateringWeek();
    const files = buildInvoiceFiles(invoice, regen, countDefs);
    expect(files.map((f) => f.type)).toEqual(['application/pdf', 'text/csv', 'text/csv']);
    expect(files.map((f) => f.name)).toEqual([
      pdfName(invoice),
      timesheetCsvName(invoice),
      entriesCsvName(invoice),
    ]);
    expect(pngName(invoice)).toMatch(/\.png$/);
  });

  it('writes the timesheet CSV as the daily log, one table with ISO dates', async () => {
    const invoice = await cateringWeek();
    const text = csvText(timesheetCsv(invoice, regen));
    expect(text.split('\r\n')).toEqual([
      `Invoice #,${invoice.number}`,
      'Funding source,REGEN-GO',
      'Contractor,Carmen Cruz',
      'Service period,2026-12-14,2026-12-18',
      'Rate,20.00',
      `Fingerprint,${invoice.fingerprint}`,
      '',
      'Date,Task,Budget line,Notes,Hours,Pay,Amount',
      "2026-12-14,Monday breakfast service,Leo's,Eggs and pancakes,5.00,Flat,200.00",
      "2026-12-15,Leo's maintenance,Leo's,Fixed sink leak,2.50,$20.00/h,50.00",
      "2026-12-16,Wednesday dinner service,Leo's,,6.00,Flat,200.00",
      "2026-12-16,2 Cakes made,Leo's,,,$25.00 each,50.00",
      '2026-12-17,Gleaning,Eat Local Network,,3.00,$20.00/h,60.00',
      '2026-12-18,Vehicle maintenance,Maintenance labor,,1.50,$20.00/h,30.00',
      "2026-12-18,Leo's other,Leo's,Moved tables,1.00,$20.00/h,20.00",
      'Total,,,,19.00,,610.00',
      '',
    ]);
  });

  it('adds the core competency column for a CHW role, and guards notes', async () => {
    const invoice = await invoiceFrom({
      role: findTestRole('chw-te01'),
      entries: [
        makeEntry('2026-10-30', '09:00:00', '10:00:00', 'outreach', 'outreach-and-marketing', {
          notes: '=1+1, "quoted"',
        }),
      ],
    });
    const text = csvText(timesheetCsv(invoice, tisupp));
    expect(text).toContain(`Timesheet #,${invoice.number}\r\n`);
    expect(text).toContain('Pay rate,20.00\r\n');
    expect(text).toContain('Date,Task,Core competency,Budget line,Notes,Hours,Pay,Amount\r\n');
    expect(text).toContain(
      `2026-10-30,Outreach,Outreach,Outreach and marketing,"'=1+1, ""quoted""",1.00,$20.00/h,20.00\r\n`,
    );
    expect(text).toContain('Total,,,,,1.00,,20.00\r\n');
  });
});
