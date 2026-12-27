// Pay by GL account and class (decision 0049): what each task share of an invoice or timesheet is
// paid, and page 1's rows. Everything here is worked out from the frozen record, so re-creating a
// past invoice's files gives the same rows.
import { flatAmountCents, formatQuarters, lineAmountCents } from './money';
import type { Invoice } from './types';

/** The first canonical form whose records carry codes and draw page 1 by code and the daily log. */
export const CODED_FROM_VERSION = 8;

/** Does this record draw the layout of decision 0049? Earlier records keep the one they had. */
export function hasCoding(invoice: Pick<Invoice, 'canonical_version'>): boolean {
  return invoice.canonical_version >= CODED_FROM_VERSION;
}

/** One flat-rate count's pay on one entry (decision 0039). */
export interface FlatPay {
  count_id: string;
  label: string;
  /** In quarter-units, as on the invoice's flat rows. */
  units_quarters: number;
  cents_per_unit: number;
  amount_cents: number;
}

/** What one task share of one entry is paid. */
export interface SharePay {
  /** Pay by the hour; 0 for a share whose hours are tracked, not billed. */
  hourly_cents: number;
  /** The entry's service fee for this task; null when the task has none (decision 0043). */
  fee_cents: number | null;
  /** The trip fee, on the trip task's share; null otherwise (decision 0045). */
  trip_cents: number | null;
  /** The trip's gas, on the trip task's share; null otherwise. Coded apart from the task. */
  gas_cents: number | null;
  flat: FlatPay[];
}

type PayInvoice = Pick<
  Invoice,
  'entries' | 'rate_cents' | 'flat_lines' | 'fee_lines' | 'count_defs'
>;

/**
 * Each entry's pay per task share, in the order of its `tasks`, by entry id.
 *
 * The hourly amount is rounded once per budget line (SPEC §6), so a share gets the line's amount
 * through its hours less the amount through the hours before it. The shares then add up to the
 * line's amount exactly; with a rate that doesn't divide by four cents one can differ by a cent
 * from hours × rate. Flat-rate counts are split the same way.
 */
export function sharePays(invoice: PayInvoice): Map<string, SharePay[]> {
  const pays = new Map<string, SharePay[]>(
    invoice.entries.map((e) => [
      e.id,
      e.tasks.map(() => ({
        hourly_cents: 0,
        fee_cents: null,
        trip_cents: null,
        gas_cents: null,
        flat: [],
      })),
    ]),
  );
  const feeTasks = new Set(
    (invoice.fee_lines ?? []).map((l) => `${l.budget_line_id}\u0000${l.task_id}`),
  );
  const running = new Map<string, number>();
  for (const e of invoice.entries) {
    const list = pays.get(e.id) ?? [];
    e.tasks.forEach((t, i) => {
      const pay = list[i];
      if (!pay) return;
      if (t.billed !== false) {
        const before = running.get(e.budget_line_id) ?? 0;
        const after = before + t.quarters;
        running.set(e.budget_line_id, after);
        pay.hourly_cents =
          lineAmountCents(after, invoice.rate_cents) - lineAmountCents(before, invoice.rate_cents);
      }
      if (feeTasks.has(`${e.budget_line_id}\u0000${t.task_id}`)) {
        pay.fee_cents = e.fees?.[t.task_id] ?? 0;
      }
      if (e.trip?.task_id === t.task_id) {
        pay.trip_cents = e.trip.fee_cents;
        pay.gas_cents = e.trip.gas_cents;
      }
    });
  }
  for (const flat of invoice.flat_lines ?? []) {
    const perUnit =
      invoice.count_defs.find((c) => c.id === flat.count_id)?.step === 'quarter' ? 1 : 4;
    let before = 0;
    for (const e of invoice.entries) {
      if (e.budget_line_id !== flat.budget_line_id) continue;
      const i = e.tasks.findIndex((t) => t.task_id === flat.task_id);
      const units = (e.counts.values[flat.count_id] ?? 0) * perUnit;
      const pay = pays.get(e.id)?.[i];
      if (!pay || units === 0) continue;
      const after = before + units;
      pay.flat.push({
        count_id: flat.count_id,
        label: flat.count_label,
        units_quarters: units,
        cents_per_unit: flat.cents_per_unit,
        amount_cents:
          flatAmountCents(after, flat.cents_per_unit) -
          flatAmountCents(before, flat.cents_per_unit),
      });
      before = after;
    }
  }
  return pays;
}

/** A share's pay that is coded to its task: everything but the gas. */
export function sharePayCents(pay: SharePay): number {
  return (
    pay.hourly_cents +
    (pay.fee_cents ?? 0) +
    (pay.trip_cents ?? 0) +
    pay.flat.reduce((sum, f) => sum + f.amount_cents, 0)
  );
}

/** One row of page 1: the pay under one GL account and class. */
export interface CodingRow {
  /** Null: the office codes it. */
  gl_account: string | null;
  class: string | null;
  /**
   * What a blank is for: the task when one code is blank, the budget line when both are. Null
   * when the row has both codes.
   */
  blank_for: string | null;
  /** Every hour worked, paid by the hour or not. */
  quarters: number;
  amount_cents: number;
}

export interface Coding {
  /** Rows with both codes by GL account then class, then one blank, then both blank. */
  rows: CodingRow[];
  quarters: number;
  /** Hours paid by the hour. */
  hourly_quarters: number;
  /** Hours under flat pay: tracked, not billed (decisions 0039, 0043, 0045). */
  flat_quarters: number;
  amount_cents: number;
}

const byText = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

/**
 * Page 1's rows (decision 0049). Work with the same GL account and class is added together across
 * budget lines. A row with one blank is kept per task, so the office can tell what it is; rows
 * with both blank are added together per budget line.
 */
export function coding(invoice: PayInvoice): Coding {
  const pays = sharePays(invoice);
  const rows = new Map<string, CodingRow & { rank: number }>();
  const add = (
    gl: string | null,
    cls: string | null,
    line: { id: string; name: string },
    task: { id: string; name: string },
    quarters: number,
    cents: number,
  ) => {
    const blanks = (gl === null ? 1 : 0) + (cls === null ? 1 : 0);
    const key =
      blanks === 0
        ? `0\u0000${gl ?? ''}\u0000${cls ?? ''}`
        : blanks === 1
          ? `1\u0000${gl ?? ''}\u0000${cls ?? ''}\u0000${line.id}\u0000${task.id}`
          : `2\u0000${line.id}`;
    const row = rows.get(key);
    if (row) {
      row.quarters += quarters;
      row.amount_cents += cents;
      return;
    }
    rows.set(key, {
      gl_account: gl,
      class: cls,
      blank_for: blanks === 0 ? null : blanks === 1 ? task.name : line.name,
      quarters,
      amount_cents: cents,
      rank: blanks,
    });
  };
  let hourly = 0;
  let flat = 0;
  for (const e of invoice.entries) {
    const line = { id: e.budget_line_id, name: e.budget_line_name };
    e.tasks.forEach((t, i) => {
      const pay = pays.get(e.id)?.[i];
      if (!pay) return;
      const task = { id: t.task_id, name: t.task_name };
      const gl = t.gl_account ?? null;
      const cls = t.class ?? null;
      if (t.billed === false) flat += t.quarters;
      else hourly += t.quarters;
      add(gl, cls, line, task, t.quarters, sharePayCents(pay));
      // Gas is a reimbursement with an account of its own, under the trip's class.
      if (pay.gas_cents) add(e.trip?.gas_gl_account ?? null, cls, line, task, 0, pay.gas_cents);
    });
  }
  // Rows with both codes read alphabetically; the others stay in the order the work was done.
  const sorted = [...rows.values()]
    .map((row, i) => ({ row, i }))
    .sort(
      (a, b) =>
        a.row.rank - b.row.rank ||
        (a.row.rank === 0
          ? byText(a.row.gl_account ?? '', b.row.gl_account ?? '') ||
            byText(a.row.class ?? '', b.row.class ?? '')
          : 0) ||
        a.i - b.i,
    )
    .map(({ row }) => ({
      gl_account: row.gl_account,
      class: row.class,
      blank_for: row.blank_for,
      quarters: row.quarters,
      amount_cents: row.amount_cents,
    }));
  return {
    rows: sorted,
    quarters: hourly + flat,
    hourly_quarters: hourly,
    flat_quarters: flat,
    amount_cents: sorted.reduce((sum, r) => sum + r.amount_cents, 0),
  };
}

/**
 * "8.00 h paid by the hour · 11.00 h under flat pay", under page 1's total, or "" when every hour
 * is paid by the hour.
 */
export function hoursNote(c: Pick<Coding, 'hourly_quarters' | 'flat_quarters'>): string {
  if (c.flat_quarters === 0) return '';
  return `${formatQuarters(c.hourly_quarters)} h paid by the hour · ${formatQuarters(c.flat_quarters)} h under flat pay`;
}

/** The total's label: employees see wages before payroll's part (decision 0049). */
export function totalLabel(invoice: Pick<Invoice, 'kind'>): string {
  return invoice.kind === 'timesheet' ? 'Gross wages, before taxes and withholding' : 'Amount due';
}
