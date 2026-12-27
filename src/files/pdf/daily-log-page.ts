// PDF daily log pages (decision 0049): landscape, one row per task per day in date order, with a
// wide notes column, hours, pay and amount. No date columns and no GL account or class; those are
// on page 1. Text stays at 9 pt: pages break instead, and notes are never cut.
import { dailyLog, type DailyLogRow } from '../../core/daily-log';
import { shortFingerprint } from '../../core/fingerprint';
import { formatDollars, formatQuarters } from '../../core/money';
import type { Invoice } from '../../core/types';
import { dateRange, monthDay, weekday } from '../text';
import { fitText, textWidth, wrapText, type FontName } from './fonts';
import { LETTER_LANDSCAPE, PdfPage, type Gray } from './writer';

const MARGIN = 36;
const LEFT = MARGIN;
const RIGHT = LETTER_LANDSCAPE.width - MARGIN;
const BOTTOM = LETTER_LANDSCAPE.height - 30;
const INK: Gray = 0.1;
const MUTED: Gray = 0.3;
const RULE: Gray = 0.75;
const PAD = 3;

/** The log's text size. Never smaller than 8 pt (decision 0049). */
export const LOG_SIZE = 9;
const SMALL = 7.5;
const LEADING = LOG_SIZE * 1.25;
const SMALL_LEADING = SMALL * 1.25;
const VPAD = 3;
const HEADER_HEIGHT = 20;
const TOTAL_ROW = LEADING + VPAD * 2 + 4;
/** Where the grid starts, under the page's two header lines. */
const GRID_TOP = MARGIN + 16 + 17 + 12;
/** Under the grid: "Continued on page N" and the footer. */
const UNDER_GRID = 16 + 34;
/** Rows' space on a page: every page keeps room for its page total and the log's total. */
const ROWS_SPACE = BOTTOM - UNDER_GRID - GRID_TOP - HEADER_HEIGHT - TOTAL_ROW * 2;

interface Column {
  x: number;
  width: number;
  align: 'left' | 'right';
}

// Notes is the widest column, 40% of the page.
const DATE: Column = { x: LEFT, width: 70, align: 'left' };
const TASK: Column = { x: DATE.x + DATE.width, width: 198, align: 'left' };
const NOTES: Column = { x: TASK.x + TASK.width, width: 288, align: 'left' };
const HOURS: Column = { x: NOTES.x + NOTES.width, width: 46, align: 'right' };
const PAY: Column = { x: HOURS.x + HOURS.width, width: 62, align: 'right' };
const AMOUNT: Column = { x: PAY.x + PAY.width, width: RIGHT - PAY.x - PAY.width, align: 'right' };

/** A log row, or a piece of one whose notes run over a page, measured for the page. */
interface Piece {
  row: DailyLogRow;
  /** False for the pieces after the first: hours, pay and amount print once. */
  first: boolean;
  task: string[];
  /** Budget line, core competency and count detail, in small text under the task. */
  small: string[];
  notes: string[];
  height: number;
}

export interface DailyLogPage {
  pieces: Piece[];
  /** Hours and amount of the rows that start on this page. */
  quarters: number;
  amount_cents: number;
  first_date: string;
  last_date: string;
}

const wrap = (s: string, size: number, col: Column, font: FontName = 'regular') =>
  wrapText(s, font, size, col.width - PAD * 2);

const pieceHeight = (task: number, small: number, notes: number) =>
  Math.max(LEADING, task * LEADING + small * SMALL_LEADING, notes * LEADING) + VPAD * 2 + 2;

/** A row as one piece, or several when its notes alone are taller than a page. */
function pieces(row: DailyLogRow, chw: boolean): Piece[] {
  const task = wrap(row.name, LOG_SIZE, TASK);
  const under = [
    row.kind === 'task' ? row.budget_line_name : '',
    chw ? (row.core_competency ?? '') : '',
  ].filter(Boolean);
  const small = [
    ...wrap(under.join(' · '), SMALL, TASK),
    ...(row.detail ? wrap(row.detail, SMALL, TASK) : []),
  ];
  const notes = wrap(row.notes, LOG_SIZE, NOTES);
  const perPage = Math.floor((ROWS_SPACE - VPAD * 2 - 2) / LEADING);
  const out: Piece[] = [];
  for (let at = 0; at === 0 || at < notes.length; at += perPage) {
    const first = at === 0;
    const part = notes.slice(at, at + perPage);
    const t = first ? task : wrap(`${row.name} (continued)`, LOG_SIZE, TASK);
    const s = first ? small : [];
    out.push({
      row,
      first,
      task: t,
      small: s,
      notes: part,
      height: pieceHeight(t.length, s.length, part.length),
    });
  }
  return out;
}

/**
 * The log split into pages. Pages break between rows, and between days when a day fits on a page
 * of its own; a row's notes run on to the next page only when they are taller than a page.
 */
export function dailyLogPages(invoice: Invoice): DailyLogPage[] {
  const chw = invoice.role?.chw !== false;
  const days = new Map<string, Piece[]>();
  for (const row of dailyLog(invoice).rows) {
    days.set(row.date, [...(days.get(row.date) ?? []), ...pieces(row, chw)]);
  }
  const pages: Piece[][] = [];
  let page: Piece[] = [];
  let used = 0;
  const turn = () => {
    pages.push(page);
    page = [];
    used = 0;
  };
  for (const day of days.values()) {
    const height = day.reduce((sum, p) => sum + p.height, 0);
    // Keep the day together when a fresh page can hold it.
    if (page.length > 0 && used + height > ROWS_SPACE && height <= ROWS_SPACE) turn();
    for (const piece of day) {
      if (page.length > 0 && used + piece.height > ROWS_SPACE) turn();
      page.push(piece);
      used += piece.height;
    }
  }
  if (page.length > 0 || pages.length === 0) pages.push(page);
  return pages.map((list) => {
    const started = list.filter((p) => p.first);
    return {
      pieces: list,
      quarters: started.reduce((sum, p) => sum + (p.row.quarters ?? 0), 0),
      amount_cents: started.reduce((sum, p) => sum + p.row.amount_cents, 0),
      first_date: list[0]?.row.date ?? invoice.period_start,
      last_date: list[list.length - 1]?.row.date ?? invoice.period_end,
    };
  });
}

/**
 * Draw one log page. `pageNumber` and `pageCount` count the whole PDF; `last` adds the log's
 * total row. Returns the space left under the grid.
 */
export function drawDailyLogPage(
  pdf: PdfPage,
  invoice: Invoice,
  pages: readonly DailyLogPage[],
  index: number,
  pageNumber: number,
  pageCount: number,
): { spare: number } {
  const page = pages[index];
  if (!page) throw new RangeError('No such daily log page');
  const last = index === pages.length - 1;
  const text = (
    x: number,
    y: number,
    s: string,
    size: number,
    font: FontName = 'regular',
    gray: Gray = INK,
    align: 'left' | 'right' = 'left',
  ) => {
    pdf.text(x, y, s, { size, font, gray, align });
  };
  const cell = (
    col: Column,
    y: number,
    s: string,
    font: FontName = 'regular',
    gray: Gray = INK,
    size = LOG_SIZE,
  ) => {
    if (col.align === 'right') text(col.x + col.width - PAD, y, s, size, font, gray, 'right');
    else text(col.x + PAD, y, s, size, font, gray);
  };
  const timesheet = invoice.kind === 'timesheet';

  // Header.
  let y = MARGIN + 16;
  text(LEFT, y, `Daily log · ${invoice.source.code}`, 17, 'bold');
  text(RIGHT, y - 4, invoice.chw.name, 10, 'regular', INK, 'right');
  y += 17;
  const part = pages.length > 1 ? `Part ${String(index + 1)} of ${String(pages.length)} · ` : '';
  text(LEFT, y, `${part}${dateRange(page.first_date, page.last_date)}`, 10.5);
  text(
    RIGHT,
    y - 4,
    timesheet
      ? `Timesheet ${invoice.number} · Pay rate ${formatDollars(invoice.rate_cents)}/h`
      : `Invoice ${invoice.number} · Rate ${formatDollars(invoice.rate_cents)}/h`,
    10,
    'regular',
    INK,
    'right',
  );
  y = GRID_TOP;

  // Grid header.
  const headerBase = y + HEADER_HEIGHT - 6;
  const heads: [Column, string][] = [
    [DATE, 'DATE'],
    [TASK, 'TASK'],
    [NOTES, 'NOTES'],
    [HOURS, 'HOURS'],
    [PAY, 'PAY'],
    [AMOUNT, 'AMOUNT'],
  ];
  for (const [col, label] of heads) cell(col, headerBase, label, 'bold', MUTED, 7.5);
  y += HEADER_HEIGHT;
  pdf.line(LEFT, y, RIGHT, y, { width: 1.5, gray: INK });

  // Rows. The date prints once per day, and again at the top of a page.
  let date = '';
  for (const piece of page.pieces) {
    const { row } = piece;
    const base = y + VPAD + LOG_SIZE;
    if (row.date !== date) {
      date = row.date;
      if (y > GRID_TOP + HEADER_HEIGHT) pdf.line(LEFT, y, RIGHT, y, { width: 0.75, gray: MUTED });
      cell(DATE, base, `${weekday(date)} ${monthDay(date)}`, 'bold');
    }
    piece.task.forEach((l, i) => {
      cell(TASK, base + LEADING * i, l);
    });
    const smallBase = base + LEADING * (piece.task.length - 1) + SMALL_LEADING;
    piece.small.forEach((l, i) => {
      cell(TASK, smallBase + SMALL_LEADING * i, l, 'regular', MUTED, SMALL);
    });
    piece.notes.forEach((l, i) => {
      cell(NOTES, base + LEADING * i, l);
    });
    if (piece.first) {
      if (row.quarters !== null) cell(HOURS, base, formatQuarters(row.quarters));
      cell(PAY, base, row.pay);
      cell(AMOUNT, base, formatDollars(row.amount_cents));
    }
    y += piece.height;
    pdf.line(TASK.x, y, RIGHT, y, { width: 0.5, gray: RULE });
  }

  // Page total (when the log has several pages), then the log's total on its last page.
  pdf.line(LEFT, y, RIGHT, y, { width: 1.5, gray: INK });
  const totalRow = (label: string, quarters: number, cents: number) => {
    const base = y + VPAD + 2 + LOG_SIZE;
    cell(DATE, base, label, 'bold');
    cell(HOURS, base, formatQuarters(quarters), 'bold');
    cell(AMOUNT, base, formatDollars(cents), 'bold');
    y += TOTAL_ROW;
  };
  if (pages.length > 1) totalRow('Page total', page.quarters, page.amount_cents);
  if (last) {
    totalRow(
      'Total',
      pages.reduce((sum, p) => sum + p.quarters, 0),
      pages.reduce((sum, p) => sum + p.amount_cents, 0),
    );
  }
  const spare = BOTTOM - UNDER_GRID - y;

  if (!last) {
    text(LEFT, y + 14, `Continued on page ${String(pageNumber + 1)}.`, 9, 'regular', MUTED);
  }

  // Footer: initials line, fingerprint, invoice # and page number.
  const label = timesheet ? 'Employee initials' : 'Contractor initials';
  text(LEFT, BOTTOM, label, 9, 'regular', MUTED);
  const lineStart = LEFT + textWidth(label, 'regular', 9) + 6;
  pdf.line(lineStart, BOTTOM + 2, lineStart + 110, BOTTOM + 2, { width: 0.75, gray: INK });
  text(
    RIGHT,
    BOTTOM - 10,
    `Fingerprint ${shortFingerprint(invoice.fingerprint)}`,
    8,
    'regular',
    MUTED,
    'right',
  );
  text(
    RIGHT,
    BOTTOM,
    fitText(
      `${invoice.number} · Page ${String(pageNumber)} of ${String(pageCount)}`,
      'regular',
      8,
      300,
    ),
    8,
    'regular',
    MUTED,
    'right',
  );
  return { spare };
}
