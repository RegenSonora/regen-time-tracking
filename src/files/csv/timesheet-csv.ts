// Timesheet CSV (SPEC §7, decision 0001): for people, mirrors the PDF timesheet pages. Wording
// follows the role (decision 0034); the core competency column is for CHW roles (decision 0032).
// Records from canonical form v8 on hold the daily log as one table (decision 0049); earlier ones
// keep the grid, a table per page of 7 dates.
import { hasCoding } from '../../core/coding';
import { dailyLog } from '../../core/daily-log';
import { formatCentsPlain, formatQuarters } from '../../core/money';
import { paginateTimesheet } from '../../core/timesheet';
import type { FundingSourceConfig, Invoice } from '../../core/types';
import { csvFile } from './csv';

const hours = (q: number | null) => (q === null ? '' : formatQuarters(q));

export function timesheetCsv(
  invoice: Invoice,
  source: Pick<FundingSourceConfig, 'tasks' | 'budget_lines'>,
): Uint8Array<ArrayBuffer> {
  const employee = invoice.kind === 'timesheet';
  const chw = invoice.role?.chw !== false;
  /** The core competency cell, left out for non-CHW roles. */
  const competency = (s: string) => (chw ? [s] : []);
  const rows: string[][] = [
    [employee ? 'Timesheet #' : 'Invoice #', invoice.number],
    ['Funding source', invoice.source.code],
    [employee ? 'Employee' : 'Contractor', invoice.chw.name],
    ['Service period', invoice.period_start, invoice.period_end],
    [employee ? 'Pay rate' : 'Rate', formatCentsPlain(invoice.rate_cents)],
    ['Fingerprint', invoice.fingerprint],
  ];
  if (hasCoding(invoice)) {
    // One row per task per day, in date order, with ISO dates and plain numbers.
    const log = dailyLog(invoice);
    rows.push(
      [],
      [
        'Date',
        'Task',
        ...competency('Core competency'),
        'Budget line',
        'Notes',
        'Hours',
        'Pay',
        'Amount',
      ],
    );
    for (const row of log.rows) {
      rows.push([
        row.date,
        row.detail ? `${row.name} (${row.detail})` : row.name,
        ...competency(row.core_competency ?? ''),
        row.budget_line_name,
        row.notes,
        hours(row.quarters),
        row.pay,
        formatCentsPlain(row.amount_cents),
      ]);
    }
    rows.push([
      'Total',
      '',
      ...competency(''),
      '',
      '',
      hours(log.quarters),
      '',
      formatCentsPlain(log.amount_cents),
    ]);
    return csvFile(rows);
  }
  for (const page of paginateTimesheet(invoice, source)) {
    rows.push(
      [],
      [`Page ${String(page.page_number)} of ${String(page.page_count)}`],
      [
        'Task',
        ...competency('Core competency'),
        'Budget line',
        ...page.dates,
        'Total hours',
        'Notes',
      ],
    );
    for (const row of page.rows) {
      rows.push([
        row.task_name,
        ...competency(row.core_competency ?? ''),
        row.budget_line_name,
        ...row.cells.map(hours),
        hours(row.total),
        row.notes,
      ]);
    }
    rows.push([
      'Total hours',
      ...competency(''),
      '',
      ...page.date_totals.map(hours),
      hours(page.page_total),
      '',
    ]);
  }
  return csvFile(rows);
}
