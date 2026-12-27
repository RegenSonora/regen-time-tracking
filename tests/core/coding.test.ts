// GL account, class and dollar amounts on page 1, and the daily log (decision 0049).
import { describe, expect, it } from 'vitest';
import {
  coding,
  hasCoding,
  hoursNote,
  sharePayCents,
  sharePays,
  totalLabel,
} from '../../src/core/coding';
import { dailyLog } from '../../src/core/daily-log';
import { verifyFingerprint } from '../../src/core/fingerprint';
import { buildInvoiceDraft, createInvoice, type InvoiceInput } from '../../src/core/invoice';
import { countsByPeriod, taskCodes, type InvoiceCount } from '../../src/core/roles';
import type { Entry, Role } from '../../src/core/types';
import {
  counts,
  findTestRole,
  makeEntry,
  must,
  regen,
  sampleInput,
  tisupp,
} from './fixtures/wireframe-sample';

const catering = findTestRole('r-cc01');
const certified = findTestRole('chw-ce01');
const generalist = findTestRole('r-gc01');
const driver = findTestRole('r-ccc01');
const trainee = findTestRole('chw-tc01');

const K = 'Kitchen & Catering Labor';
const CHI = 'Community Health Initiative:';

function work(
  role: Role,
  date: string,
  start: string,
  stop: string,
  task: string,
  line: string,
  extra: Partial<Entry> = {},
): Entry {
  return makeEntry(date, start, stop, task, line, {
    source_id: regen.id,
    role_id: role.id,
    ...extra,
  });
}

const input = (
  role: Role | null,
  entries: Entry[],
  rate = 2000,
  overrides: Partial<InvoiceInput> = {},
): InvoiceInput =>
  sampleInput({
    now: '2026-12-19T09:00:00-07:00',
    invoice_date: '2026-12-19',
    source: regen,
    settings: { source_id: regen.id, rate_cents: rate, nte_cents: null },
    role,
    entries,
    prior_invoices: [],
    ...overrides,
  });

function draft(i: InvoiceInput) {
  const result = buildInvoiceDraft(i);
  if (!result.ok) throw new Error(`draft failed: ${result.reason}`);
  return result.invoice;
}

// The contractor mockup Chris approved: a catering week, $610.00.
const cateringWeek = [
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
  work(catering, '2026-12-18', '08:00:00', '09:30:00', 'vehicle-maintenance', 'maintenance-labor'),
  work(catering, '2026-12-18', '10:00:00', '11:00:00', 'leos-other', 'leos', {
    notes: 'Moved tables',
  }),
];

// The employee mockup: a Certified CHW's week at $25.00, $481.25.
const employeeWeek = [
  work(
    certified,
    '2026-12-14',
    '08:00:00',
    '10:00:00',
    'client-follow-up',
    'community-health-work',
    {
      notes: 'By phone',
    },
  ),
  work(certified, '2026-12-14', '10:00:00', '11:00:00', 'documentation', 'community-health-work'),
  work(
    certified,
    '2026-12-15',
    '08:00:00',
    '12:00:00',
    'transportation-service',
    'community-health-work',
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
  work(certified, '2026-12-17', '08:00:00', '09:30:00', 'documentation', 'community-health-work'),
  work(certified, '2026-12-17', '13:00:00', '16:00:00', 'hosting-open-hours', 'leos'),
  work(certified, '2026-12-18', '08:00:00', '10:00:00', 'admin-staffing', 'admin'),
  work(certified, '2026-12-18', '10:00:00', '11:15:00', 'other', 'other'),
];

describe('task codes (decision 0049)', () => {
  it('reads a task’s GL account and class from the role', () => {
    expect(taskCodes(catering, regen.id, 'leos', 'monday-breakfast-service')).toEqual({
      gl_account: K,
      class: "Leo's:Monday Breakfast Service",
    });
  });

  it('keeps the sheet’s blanks, and codes nothing without a role or for TISUPP', () => {
    expect(taskCodes(catering, regen.id, 'maintenance-labor', 'vehicle-maintenance')).toEqual({
      gl_account: 'Maintenance Labor',
      class: null,
    });
    expect(taskCodes(catering, regen.id, 'leos', 'leos-other')).toEqual({
      gl_account: null,
      class: "Leo's",
    });
    const none = { gl_account: null, class: null };
    expect(taskCodes(null, regen.id, 'leos', 'leos-other')).toEqual(none);
    expect(taskCodes(catering, regen.id, 'leos', 'no-such-task')).toEqual(none);
    expect(taskCodes(trainee, tisupp.id, 'chw-experience-hours', 'outreach')).toEqual(none);
  });

  it('codes the same task by its budget line', () => {
    // The generalist's Other is Other Contractors on one line, Community Health Labor on another.
    expect(taskCodes(generalist, regen.id, 'other-contractors', 'other').gl_account).toBe(
      'Other Contractors',
    );
    expect(taskCodes(generalist, regen.id, 'community-care-work', 'other')).toEqual({
      gl_account: 'Community Health Labor',
      class: `${CHI}CHW Services`,
    });
  });
});

describe('page 1 by GL account and class (decision 0049)', () => {
  it('adds up the contractor mockup: $610.00 over six rows', () => {
    const invoice = draft(input(catering, cateringWeek));
    expect(invoice.total_cents).toBe(61000);
    expect(hasCoding(invoice)).toBe(true);
    const c = coding(invoice);
    expect(c.rows).toEqual([
      {
        gl_account: 'Gleaning and Food processing Labor',
        class: 'Eat Local Initiative:Gleaning',
        blank_for: null,
        quarters: 12,
        amount_cents: 6000,
      },
      {
        gl_account: K,
        class: "Leo's:Monday Breakfast Service",
        blank_for: null,
        quarters: 20,
        amount_cents: 20000,
      },
      // The dinner's fee and its two cakes are one row: a count takes its task's codes.
      {
        gl_account: K,
        class: "Leo's:Wednesday Dinner Service",
        blank_for: null,
        quarters: 24,
        amount_cents: 25000,
      },
      {
        gl_account: 'Maintenance Labor',
        class: "Leo's",
        blank_for: null,
        quarters: 10,
        amount_cents: 5000,
      },
      // One blank: kept per task, after the coded rows, in the order worked.
      {
        gl_account: 'Maintenance Labor',
        class: null,
        blank_for: 'Vehicle maintenance',
        quarters: 6,
        amount_cents: 3000,
      },
      {
        gl_account: null,
        class: "Leo's",
        blank_for: "Leo's other",
        quarters: 4,
        amount_cents: 2000,
      },
    ]);
    expect(c.amount_cents).toBe(invoice.total_cents);
    expect([c.quarters, c.hourly_quarters, c.flat_quarters]).toEqual([76, 32, 44]);
    expect(hoursNote(c)).toBe('8.00 h paid by the hour · 11.00 h under flat pay');
    expect(totalLabel(invoice)).toBe('Amount due');
  });

  it('adds up the employee mockup: $481.25 of gross wages', () => {
    const invoice = draft(input(certified, employeeWeek, 2500));
    expect(invoice.kind).toBe('timesheet');
    expect(invoice.total_cents).toBe(48125);
    const c = coding(invoice);
    expect(
      c.rows.map((r) => [r.gl_account, r.class, r.blank_for, r.quarters, r.amount_cents]),
    ).toEqual([
      ['Salaries', 'Admin', null, 8, 5000],
      ['Salaries', `${CHI}CHW Resource development`, null, 10, 6250],
      ['Salaries', `${CHI}CHW Services`, null, 14, 8750],
      ['Salaries', `${CHI}Transportation Service`, null, 16, 10000],
      ['Salaries', "Leo's:Open Hours", null, 24, 15000],
      ['Salaries', null, 'Other', 5, 3125],
    ]);
    expect(c.amount_cents).toBe(48125);
    expect(hoursNote(c)).toBe('');
    expect(totalLabel(invoice)).toBe('Gross wages, before taxes and withholding');
  });

  it('adds the same codes together across budget lines', () => {
    // Leo's maintenance is Maintenance Labor / Leo's on both of the catering lines that have it.
    const invoice = draft(
      input(catering, [
        work(catering, '2026-12-14', '08:00:00', '09:00:00', 'leos-maintenance', 'leos'),
        work(
          catering,
          '2026-12-15',
          '08:00:00',
          '10:00:00',
          'leos-maintenance',
          'maintenance-labor',
        ),
      ]),
    );
    expect(invoice.lines).toHaveLength(2);
    expect(coding(invoice).rows).toEqual([
      {
        gl_account: 'Maintenance Labor',
        class: "Leo's",
        blank_for: null,
        quarters: 12,
        amount_cents: 6000,
      },
    ]);
  });

  it('never merges two tasks that each have one blank', () => {
    const invoice = draft(
      input(catering, [
        work(
          catering,
          '2026-12-14',
          '08:00:00',
          '09:00:00',
          'vehicle-maintenance',
          'maintenance-labor',
        ),
        work(
          catering,
          '2026-12-14',
          '09:00:00',
          '10:00:00',
          'other-maintenance',
          'maintenance-labor',
        ),
        work(
          catering,
          '2026-12-15',
          '08:00:00',
          '09:00:00',
          'vehicle-maintenance',
          'maintenance-labor',
        ),
      ]),
    );
    expect(
      coding(invoice).rows.map((r) => [r.gl_account, r.class, r.blank_for, r.quarters]),
    ).toEqual([
      ['Maintenance Labor', null, 'Vehicle maintenance', 8],
      ['Maintenance Labor', null, 'Other maintenance', 4],
    ]);
  });

  it('puts all of TISUPP on one "Office to code" row per budget line', () => {
    const hours = (date: string, task: string) =>
      makeEntry(date, '09:00:00', '10:00:00', task, 'chw-experience-hours', {
        role_id: trainee.id,
      });
    const invoice = draft(
      sampleInput({
        role: trainee,
        entries: [
          hours('2026-10-20', 'outreach'),
          hours('2026-10-21', 'documentation'),
          hours('2026-10-22', 'meetings'),
        ],
        prior_invoices: [],
      }),
    );
    expect(coding(invoice).rows).toEqual([
      {
        gl_account: null,
        class: null,
        blank_for: 'CHW experience hours',
        quarters: 12,
        amount_cents: 6000,
      },
    ]);
  });

  it('codes nothing on a phone with no role: one row per budget line', () => {
    const invoice = draft(sampleInput());
    const c = coding(invoice);
    expect(c.rows.every((r) => r.gl_account === null && r.class === null)).toBe(true);
    expect(c.rows.map((r) => r.blank_for).sort()).toEqual(
      [...new Set(invoice.entries.map((e) => e.budget_line_name))].sort(),
    );
    expect(c.amount_cents).toBe(18500);
    expect(c.quarters).toBe(37);
  });

  it('codes trip gas to its own GL account, under the trip’s class', () => {
    const trip = work(
      driver,
      '2026-12-14',
      '08:00:00',
      '09:30:00',
      'transportation-service',
      'community-care-work',
      {
        counts: counts({}, { miles_driven: 45 }),
      },
    );
    const short = work(
      driver,
      '2026-12-15',
      '08:00:00',
      '09:00:00',
      'transportation-service',
      'community-care-work',
      {
        counts: counts({}, { miles_driven: 12 }),
      },
    );
    const invoice = draft(input(driver, [trip, short]));
    expect(invoice.entries[0]?.trip?.gas_gl_account).toBe('Fuel - transportation service');
    expect(coding(invoice).rows).toEqual([
      {
        gl_account: 'Fuel - transportation service',
        class: `${CHI}Transportation Service`,
        blank_for: null,
        quarters: 0,
        amount_cents: 2000,
      },
      {
        gl_account: 'Transportation Contractors',
        class: `${CHI}Transportation Service`,
        blank_for: null,
        quarters: 10,
        amount_cents: 6000,
      },
    ]);
    expect(coding(invoice).amount_cents).toBe(invoice.total_cents);
  });

  it('keeps rows adding up to the total with a rate that doesn’t divide evenly', () => {
    // $22.50: a quarter hour is $5.625. Three quarter hours on one line are $16.88, rounded once.
    const q = (date: string, task: string) =>
      work(generalist, date, '09:00:00', '09:15:00', task, 'resilient-home-services-contracting');
    const invoice = draft(
      input(
        generalist,
        [
          q('2026-12-14', 'tree-planting'),
          q('2026-12-15', 'water-harvesting'),
          q('2026-12-16', 'tree-removal'),
        ],
        2250,
      ),
    );
    expect(invoice.total_cents).toBe(1688);
    const pays = [...sharePays(invoice).values()].flat().map(sharePayCents);
    expect(pays).toEqual([563, 562, 563]);
    const c = coding(invoice);
    expect(c.amount_cents).toBe(1688);
    expect(c.rows.map((r) => r.amount_cents).sort()).toEqual([562, 563, 563]);
  });

  it('splits a split entry by its task shares', () => {
    const split = work(
      certified,
      '2026-12-14',
      '08:00:00',
      '10:00:00',
      'client-follow-up',
      'community-health-work',
      {
        tasks: [
          { task_id: 'client-follow-up', quarters: 5 },
          { task_id: 'documentation', quarters: 3 },
        ],
      },
    );
    const c = coding(draft(input(certified, [split], 2500)));
    expect(c.rows.map((r) => [r.class, r.quarters, r.amount_cents])).toEqual([
      [`${CHI}CHW Resource development`, 3, 1875],
      [`${CHI}CHW Services`, 5, 3125],
    ]);
  });
});

describe('the daily log (decision 0049)', () => {
  it('lists the contractor mockup one row per task per day, in date order', () => {
    const log = dailyLog(draft(input(catering, cateringWeek)));
    expect(
      log.rows.map((r) => [
        r.date,
        r.kind,
        r.name,
        r.budget_line_name,
        r.quarters,
        r.pay,
        r.amount_cents,
        r.notes,
      ]),
    ).toEqual([
      [
        '2026-12-14',
        'task',
        'Monday breakfast service',
        "Leo's",
        20,
        'Flat',
        20000,
        'Eggs and pancakes',
      ],
      ['2026-12-15', 'task', "Leo's maintenance", "Leo's", 10, '$20.00/h', 5000, 'Fixed sink leak'],
      ['2026-12-16', 'task', 'Wednesday dinner service', "Leo's", 24, 'Flat', 20000, ''],
      ['2026-12-16', 'count', '2 Cakes made', "Leo's", null, '$25.00 each', 5000, ''],
      ['2026-12-17', 'task', 'Gleaning', 'Eat Local Network', 12, '$20.00/h', 6000, ''],
      ['2026-12-18', 'task', 'Vehicle maintenance', 'Maintenance labor', 6, '$20.00/h', 3000, ''],
      ['2026-12-18', 'task', "Leo's other", "Leo's", 4, '$20.00/h', 2000, 'Moved tables'],
    ]);
    expect([log.quarters, log.amount_cents]).toEqual([76, 61000]);
  });

  it('makes one row of the same task twice in a day: hours added, notes joined', () => {
    const log = dailyLog(
      draft(
        input(
          certified,
          [
            work(
              certified,
              '2026-12-14',
              '08:00:00',
              '09:00:00',
              'client-follow-up',
              'community-health-work',
              { notes: 'By phone' },
            ),
            work(
              certified,
              '2026-12-14',
              '13:00:00',
              '14:30:00',
              'client-follow-up',
              'community-health-work',
              { notes: 'Home visit' },
            ),
            work(
              certified,
              '2026-12-14',
              '15:00:00',
              '15:30:00',
              'client-follow-up',
              'community-health-work',
              { notes: 'By phone' },
            ),
          ],
          2500,
        ),
      ),
    );
    expect(log.rows).toHaveLength(1);
    expect(log.rows[0]).toMatchObject({
      quarters: 12,
      amount_cents: 7500,
      notes: 'By phone; Home visit',
      pay: '$25.00/h',
    });
  });

  it('shows a flat-rate task’s count as its pay when it has no other', () => {
    const reset = work(
      generalist,
      '2026-12-14',
      '08:00:00',
      '11:00:00',
      'lehr-reset',
      'eat-local-network',
      {
        counts: counts({}, { lehrs_reset: 10 }),
      },
    );
    const invoice = draft(input(generalist, [reset]));
    const log = dailyLog(invoice);
    expect(log.rows).toHaveLength(1);
    expect(log.rows[0]).toMatchObject({
      kind: 'task',
      name: 'LEHR reset',
      detail: '2.5 LEHRs reset at $140.00 each',
      quarters: 12,
      pay: 'Flat',
      amount_cents: 35000,
    });
    expect(log.amount_cents).toBe(invoice.total_cents);
    expect(coding(invoice).rows).toEqual([
      {
        gl_account: 'LEHR garden maintenance & Support',
        class: 'Eat Local Initiative:LEHR Resetting',
        blank_for: null,
        quarters: 12,
        amount_cents: 35000,
      },
    ]);
  });

  it('gives a trip’s gas a row of its own, after the trip', () => {
    const trip = work(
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
    );
    const log = dailyLog(draft(input(driver, [trip])));
    expect(
      log.rows.map((r) => [r.kind, r.name, r.quarters, r.pay, r.amount_cents, r.notes]),
    ).toEqual([
      ['task', 'Transportation service', 6, 'Flat', 4000, 'Clinic'],
      ['gas', 'Gas reimbursement', null, '', 2000, ''],
    ]);
  });

  it('matches page 1 for every example', () => {
    for (const i of [
      input(catering, cateringWeek),
      input(certified, employeeWeek, 2500),
      sampleInput(),
    ]) {
      const invoice = draft(i);
      const log = dailyLog(invoice);
      const c = coding(invoice);
      expect(log.amount_cents).toBe(invoice.total_cents);
      expect(log.amount_cents).toBe(c.amount_cents);
      expect(log.quarters).toBe(c.quarters);
    }
  });
});

describe('codes on the record (decision 0049)', () => {
  it('freezes each task share’s codes and seals them in fingerprint form v8', async () => {
    const result = await createInvoice(input(catering, cateringWeek));
    if (!result.ok) throw new Error(result.reason);
    const { invoice } = result;
    expect(invoice.canonical_version).toBe(8);
    expect(must(invoice.entries[0]).tasks[0]).toMatchObject({
      gl_account: K,
      class: "Leo's:Monday Breakfast Service",
    });
    expect(await verifyFingerprint(invoice)).toBe(true);
    // Recoding a share breaks the seal.
    const recoded = structuredClone(invoice);
    must(must(recoded.entries[0]).tasks[0]).class = "Leo's";
    expect(await verifyFingerprint(recoded)).toBe(false);
  });

  it('keeps earlier records on the layout they were made with', () => {
    expect(hasCoding({ canonical_version: 7 })).toBe(false);
    expect(hasCoding({ canonical_version: 8 })).toBe(true);
  });
});

describe('counts on page 1 (decision 0049)', () => {
  const row = (label: string, period: number, step: 'quarter' | null = null): InvoiceCount => ({
    id: label,
    label,
    unit: null,
    step,
    period,
    all_time: period,
  });

  it('lists this period’s highest value first; ties keep the list order', () => {
    const rows = [
      row('Rides', 3),
      row('Miles', 84),
      row('Follow-ups', 6),
      row('Meals', 6),
      row('Open hours', 22),
    ];
    expect(countsByPeriod(rows).map((r) => r.label)).toEqual([
      'Miles',
      'Open hours',
      'Follow-ups',
      'Meals',
      'Rides',
    ]);
  });

  it('compares a quarter-step count by its real value', () => {
    // 10 quarter-units are 2.5, less than 3.
    expect(
      countsByPeriod([row('LEHRs reset', 10, 'quarter'), row('Trees', 3)]).map((r) => r.label),
    ).toEqual(['Trees', 'LEHRs reset']);
  });
});
