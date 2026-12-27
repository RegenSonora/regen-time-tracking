// The daily log (decision 0049): one row per task per day, in date order, with notes, hours, pay
// and amount. It replaces the timesheet grid on records made from canonical form v8 on.
import { sharePays } from './coding';
import { quarterUnitsText } from './counts';
import { formatDollars } from './money';
import type { Invoice } from './types';

export interface DailyLogRow {
  /** YYYY-MM-DD. */
  date: string;
  /** task: hours on a task. count: a flat-rate count's pay. gas: a trip's gas reimbursement. */
  kind: 'task' | 'count' | 'gas';
  /** The task, "2 Cakes made", or "Gas reimbursement". */
  name: string;
  budget_line_name: string;
  /** Null when the task has none, and on count and gas rows. */
  core_competency: string | null;
  /** A flat-rate task's count when it is its only pay: "2.5 LEHRs reset at $140.00 each". */
  detail: string | null;
  /** The day's notes for the task, joined (decision 0003); "" on count and gas rows. */
  notes: string;
  /** Null on count and gas rows. */
  quarters: number | null;
  /** "$20.00/h", "Flat", "$25.00 each", or "" for gas. */
  pay: string;
  amount_cents: number;
}

export interface DailyLog {
  rows: DailyLogRow[];
  /** Every hour worked. */
  quarters: number;
  amount_cents: number;
}

function joinNotes(notes: readonly string[]): string {
  const kept: string[] = [];
  for (const note of notes) {
    const trimmed = note.trim();
    if (trimmed && !kept.includes(trimmed)) kept.push(trimmed);
  }
  return kept.join('; ');
}

interface Group {
  date: string;
  task_name: string;
  budget_line_name: string;
  core_competency: string | null;
  billed: boolean;
  quarters: number;
  notes: string[];
  hourly: number;
  /** Null until an entry of the group has a service fee or a trip fee. */
  fee: number | null;
  gas: number;
  flat: Map<string, { label: string; units: number; cents_per_unit: number; amount: number }>;
}

/**
 * The log's rows. The same task twice in a day is one row: hours added, notes joined. A split
 * entry adds each task share to its own row, and its notes to each (decision 0024).
 *
 * A task paid a fee or by the trip shows that as its amount; its flat-rate counts and its gas
 * follow on rows of their own. A flat-rate task with no other pay shows its count's pay itself.
 */
export function dailyLog(
  invoice: Pick<Invoice, 'entries' | 'rate_cents' | 'flat_lines' | 'fee_lines' | 'count_defs'>,
): DailyLog {
  const pays = sharePays(invoice);
  const groups = new Map<string, Group>();
  // invoice.entries are sorted by start, so days and rows come out in the order worked.
  for (const e of invoice.entries) {
    e.tasks.forEach((t, i) => {
      const pay = pays.get(e.id)?.[i];
      if (!pay) return;
      const key = `${e.entry_date}\u0000${e.budget_line_id}\u0000${t.task_id}`;
      let g = groups.get(key);
      if (!g) {
        g = {
          date: e.entry_date,
          task_name: t.task_name,
          budget_line_name: e.budget_line_name,
          core_competency: t.core_competency,
          billed: t.billed !== false,
          quarters: 0,
          notes: [],
          hourly: 0,
          fee: null,
          gas: 0,
          flat: new Map(),
        };
        groups.set(key, g);
      }
      g.quarters += t.quarters;
      g.notes.push(e.notes);
      g.hourly += pay.hourly_cents;
      if (pay.fee_cents !== null) g.fee = (g.fee ?? 0) + pay.fee_cents;
      if (pay.trip_cents !== null) g.fee = (g.fee ?? 0) + pay.trip_cents;
      g.gas += pay.gas_cents ?? 0;
      for (const f of pay.flat) {
        const seen = g.flat.get(f.count_id) ?? {
          label: f.label,
          units: 0,
          cents_per_unit: f.cents_per_unit,
          amount: 0,
        };
        seen.units += f.units_quarters;
        seen.amount += f.amount_cents;
        g.flat.set(f.count_id, seen);
      }
    });
  }

  const rate = `${formatDollars(invoice.rate_cents)}/h`;
  const rows: DailyLogRow[] = [];
  for (const g of groups.values()) {
    const flats = [...g.flat.values()];
    const countText = (f: (typeof flats)[number]) => `${quarterUnitsText(f.units)} ${f.label}`;
    // With no fee of its own, the task's amount is its counts' pay.
    const own = g.fee !== null;
    rows.push({
      date: g.date,
      kind: 'task',
      name: g.task_name,
      budget_line_name: g.budget_line_name,
      core_competency: g.core_competency,
      detail: own
        ? null
        : flats
            .map((f) => `${countText(f)} at ${formatDollars(f.cents_per_unit)} each`)
            .join('; ') || null,
      notes: joinNotes(g.notes),
      quarters: g.quarters,
      pay: g.billed ? rate : 'Flat',
      amount_cents: g.hourly + (g.fee ?? 0) + (own ? 0 : flats.reduce((n, f) => n + f.amount, 0)),
    });
    const extra = { date: g.date, budget_line_name: g.budget_line_name } as const;
    if (own) {
      for (const f of flats) {
        rows.push({
          ...extra,
          kind: 'count',
          name: countText(f),
          core_competency: null,
          detail: null,
          notes: '',
          quarters: null,
          pay: `${formatDollars(f.cents_per_unit)} each`,
          amount_cents: f.amount,
        });
      }
    }
    if (g.gas > 0) {
      rows.push({
        ...extra,
        kind: 'gas',
        name: 'Gas reimbursement',
        core_competency: null,
        detail: null,
        notes: '',
        quarters: null,
        pay: '',
        amount_cents: g.gas,
      });
    }
  }
  return {
    rows,
    quarters: rows.reduce((sum, r) => sum + (r.quarters ?? 0), 0),
    amount_cents: rows.reduce((sum, r) => sum + r.amount_cents, 0),
  };
}
