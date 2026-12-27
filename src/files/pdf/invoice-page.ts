// PDF page 1 (SPEC §7 "PDF page 1", wireframe PdfInvoice): the invoice, or for an employee the
// timesheet summary with the supervisor's approval (decision 0031). Laid out top to bottom at a
// scale; when a long one doesn't fit, it is drawn again smaller.
//
// Records from canonical form v8 on list pay by GL account and class (decision 0049); when those
// rows don't fit they go on pages of their own, right after page 1. Earlier records keep the
// budget line table, and an employee's shows hours only.
import {
  coding,
  hasCoding,
  hoursNote,
  totalLabel,
  type Coding,
  type CodingRow,
} from '../../core/coding';
import { countText } from '../../core/counts';
import { shortFingerprint } from '../../core/fingerprint';
import { invoiceRowCells, invoiceRows, unbilledNote } from '../../core/invoice';
import { formatDollars, formatQuarters } from '../../core/money';
import { countsByPeriod, invoiceCounts } from '../../core/roles';
import type { Invoice } from '../../core/types';
import { qrMatrix } from '../qr/matrix';
import { qrPayload } from '../qr/payload';
import { dateRange, longDate } from '../text';
import { fitText, textWidth, wrapLines, wrapText, type FontName } from './fonts';
import { LETTER, PdfPage, type Gray } from './writer';

/** Who the invoice is billed to (SPEC §7). The same for every funding source. */
export const BILL_TO = ['Regenerating Sonora, Inc.', 'PO Box 154', 'Superior, AZ 85173'] as const;

const MARGIN = 48;
const LEFT = MARGIN;
const RIGHT = LETTER.width - MARGIN;
const WIDTH = RIGHT - LEFT;
const BOTTOM = LETTER.height - 36;
const INK: Gray = 0.1;
const MUTED: Gray = 0.3;
const RULE: Gray = 0.75;
/** Counts listed on page 1; the rest are in the entry log CSV (decision 0029). */
const COUNTS_SHOWN = 10;
const ADDRESS_LINES = 4;

interface Ctx {
  page: PdfPage;
  /** Scale for type and vertical space; 1 is the design size. */
  k: number;
}

function text(
  c: Ctx,
  x: number,
  y: number,
  s: string,
  size: number,
  font: FontName = 'regular',
  gray: Gray = INK,
  align: 'left' | 'right' = 'left',
) {
  c.page.text(x, y, s, { size: size * c.k, font, gray, align });
}

/** Small caps-style section label. */
function caption(c: Ctx, x: number, y: number, s: string, maxWidth: number) {
  text(c, x, y, fitText(s.toUpperCase(), 'bold', 7.5 * c.k, maxWidth), 7.5, 'bold', MUTED);
}

/** "Label ______" on one baseline, the line running to x + width, with any value written on it. */
function fieldLine(c: Ctx, x: number, y: number, label: string, width: number, value?: string) {
  text(c, x, y, label, 8.5, 'regular', MUTED);
  const start = x + textWidth(label, 'regular', 8.5 * c.k) + 6;
  c.page.line(start, y + 2, x + width, y + 2, { width: 0.75, gray: INK });
  if (value)
    text(c, start + 4, y, fitText(value, 'regular', 9.5 * c.k, x + width - start - 4), 9.5);
}

/** A dashed box to sign in, or holding the person's typed signature (decision 0046). */
function signBox(c: Ctx, x: number, y: number, width: number, height: number, signature?: string) {
  c.page.rect(x, y, width, height, { width: 1, gray: 0.5, dash: 3 });
  if (!signature) {
    text(c, x + 6, y + height - 5, 'Sign here', 7.5, 'regular', MUTED);
    return;
  }
  text(
    c,
    x + 8,
    y + height * 0.55,
    fitText(signature, 'italic', 15 * c.k, width - 16),
    15,
    'italic',
  );
  const note = 'Signed electronically in Regen Time Tracking';
  text(
    c,
    x + 8,
    y + height - 5,
    fitText(note, 'regular', 7 * c.k, width - 16),
    7,
    'regular',
    MUTED,
  );
}

/** "40 gal", "2.5", or "40" for a count with no unit (decision 0039). */
const withUnit = (n: number, row: { unit: string | null; step: 'quarter' | null }) =>
  countText(n, {
    ...(row.unit !== null && { unit: row.unit }),
    ...(row.step && { step: row.step }),
  });

// The GL account and class table (decision 0049).
const GL_WIDTH = 196;
const CLASS_X = LEFT + GL_WIDTH + 10;
const CLASS_WIDTH = 186;
const CODE_HOURS_X = RIGHT - 78;

/** A table row's height at scale k, from the rule above it to the rule under it. */
function codeRowHeight(row: CodingRow, k: number): number {
  if (row.gl_account === null && row.class === null) {
    const name = wrapText(officeToCode(row), 'regular', 10 * k, CLASS_X + CLASS_WIDTH - LEFT);
    return (14 + 12 * (name.length - 1) + 15 + 8) * k;
  }
  const gl = wrapText(row.gl_account ?? '', 'regular', 10 * k, GL_WIDTH);
  const cls = wrapText(row.class ?? '', 'regular', 10 * k, CLASS_WIDTH);
  // A blank cell takes two lines: the line to write on, and what it is for.
  const blank = row.blank_for === null ? 1 : 2;
  return (14 + 12 * (Math.max(gl.length, cls.length, blank) - 1) + 6) * k;
}

const officeToCode = (row: CodingRow) => `Office to code (${row.blank_for ?? ''})`;

/** Draw one row with its top at y. A blank prints "Office to code" and a line to write on. */
function codeRow(c: Ctx, row: CodingRow, y: number): number {
  const k = c.k;
  const first = y + 14 * k;
  const bottom = y + codeRowHeight(row, k);
  if (row.gl_account === null && row.class === null) {
    const name = wrapText(officeToCode(row), 'regular', 10 * k, CLASS_X + CLASS_WIDTH - LEFT);
    name.forEach((line, i) => {
      text(c, LEFT, first + 12 * i * k, line, 10);
    });
    const write = first + (12 * (name.length - 1) + 15) * k;
    fieldLine(c, LEFT, write, 'GL account', GL_WIDTH);
    fieldLine(c, CLASS_X, write, 'Class', CLASS_WIDTH);
  } else {
    const cellAt = (x: number, width: number, value: string | null) => {
      if (value === null) {
        fieldLine(c, x, first, 'Office to code', width);
        const what = fitText(`For: ${row.blank_for ?? ''}`, 'regular', 8 * k, width);
        text(c, x, first + 12 * k, what, 8, 'regular', MUTED);
        return;
      }
      wrapText(value, 'regular', 10 * k, width).forEach((line, i) => {
        text(c, x, first + 12 * i * k, line, 10);
      });
    };
    cellAt(LEFT, GL_WIDTH, row.gl_account);
    cellAt(CLASS_X, CLASS_WIDTH, row.class);
  }
  text(c, CODE_HOURS_X, first, formatQuarters(row.quarters), 10, 'regular', INK, 'right');
  text(c, RIGHT, first, formatDollars(row.amount_cents), 10, 'regular', INK, 'right');
  c.page.line(LEFT, bottom, RIGHT, bottom, { width: 0.5, gray: RULE });
  return bottom;
}

/** The table's column labels and the rule under them. Returns the first row's top. */
function codeHeader(c: Ctx, y: number): number {
  caption(c, LEFT, y, 'GL account', GL_WIDTH);
  caption(c, CLASS_X, y, 'Class', CLASS_WIDTH);
  text(c, CODE_HOURS_X, y, 'HOURS', 7.5, 'bold', MUTED, 'right');
  text(c, RIGHT, y, 'AMOUNT', 7.5, 'bold', MUTED, 'right');
  const rule = y + 5 * c.k;
  c.page.line(LEFT, rule, RIGHT, rule, { width: 1.5, gray: INK });
  return rule;
}

/** The total under the rows, and the hours note when some pay is flat. Returns its bottom. */
function codeTotal(c: Ctx, invoice: Invoice, pay: Coding, top: number): number {
  const k = c.k;
  let y = top + 15 * k;
  text(c, LEFT, y, totalLabel(invoice), 10.5, 'bold');
  text(c, CODE_HOURS_X, y, formatQuarters(pay.quarters), 10.5, 'bold', INK, 'right');
  text(c, RIGHT, y, formatDollars(pay.amount_cents), 12, 'bold', INK, 'right');
  y += 6 * k;
  c.page.line(LEFT, y, RIGHT, y, { width: 1.5, gray: INK });
  const note = hoursNote(pay);
  if (note) {
    y += 12 * k;
    text(c, LEFT, y, fitText(note, 'regular', 8 * k, RIGHT - LEFT), 8, 'regular', MUTED);
  }
  return y;
}

/**
 * Draw page 1 at scale k. Returns how far down the content above the footer reaches.
 * `codesPages` is how many pages after this one hold the GL account and class rows; 0 draws
 * them here.
 */
function layout(
  c: Ctx,
  invoice: Invoice,
  pageCount: number,
  footerTop: number,
  codesPages = 0,
): number {
  const k = c.k;
  const coded = hasCoding(invoice);
  const half = (WIDTH - 24) / 2;
  const rightCol = LEFT + half + 24;
  const timesheet = invoice.kind === 'timesheet';
  let y = MARGIN;

  // Title, funding source, and the number, date and period.
  text(c, LEFT, y + 22 * k, timesheet ? 'TIMESHEET' : 'INVOICE', 24, 'bold');
  const title = wrapText(`${invoice.source.code} · ${invoice.source.name}`, 'bold', 10.5 * k, 300);
  let left = y + 22 * k;
  for (const line of title) {
    left += 14 * k;
    text(c, LEFT, left, line, 10.5, 'bold');
  }
  type Fact = [string, string, FontName];
  const facts: Fact[] = timesheet
    ? [
        ['Timesheet #', invoice.number, 'bold'],
        ['Date', longDate(invoice.invoice_date), 'regular'],
        ['Service period', dateRange(invoice.period_start, invoice.period_end), 'regular'],
        ['Pay rate', `${formatDollars(invoice.rate_cents)}/hr`, 'regular'],
      ]
    : [
        ['Invoice #', invoice.number, 'bold'],
        ['Invoice date', longDate(invoice.invoice_date), 'regular'],
        ['Service period', dateRange(invoice.period_start, invoice.period_end), 'regular'],
        // The table by code has no rate column (decision 0049).
        ...(coded
          ? [['Hourly rate', `${formatDollars(invoice.rate_cents)}/hr`, 'regular'] as Fact]
          : []),
      ];
  let right = y + 4 * k;
  for (const [label, value, font] of facts) {
    right += 13 * k;
    text(c, 372, right, label, 9.5, 'regular', MUTED);
    text(c, 446, right, value, 9.5, font);
  }
  y = Math.max(left, right) + 22 * k;

  // From and Bill to.
  caption(c, LEFT, y, timesheet ? 'From (employee)' : 'From (contractor)', half);
  caption(c, rightCol, y, timesheet ? 'Employer' : 'Bill to', half);
  const from = [
    invoice.chw.name,
    ...wrapLines(invoice.chw.mailing_address, 'regular', 9.5 * k, half, ADDRESS_LINES),
  ];
  from.forEach((line, i) => {
    text(c, LEFT, y + (14 + 12 * i) * k, fitText(line, 'regular', 9.5 * k, half), 9.5);
  });
  BILL_TO.forEach((line, i) => {
    text(c, rightCol, y + (14 + 12 * i) * k, line, 9.5);
  });
  y += (14 + 12 * Math.max(from.length, BILL_TO.length)) * k + 12 * k;

  if (coded) {
    // Pay by GL account and class, flat pay included (decision 0049).
    const pay = coding(invoice);
    y = codeHeader(c, y);
    if (codesPages === 0) {
      for (const row of pay.rows) y = codeRow(c, row, y);
    } else {
      const where = codesPages === 1 ? 'page 2' : `pages 2 to ${String(codesPages + 1)}`;
      text(c, LEFT, y + 14 * k, `Listed on ${where}`, 10);
      y += 20 * k;
      c.page.line(LEFT, y, RIGHT, y, { width: 0.5, gray: RULE });
    }
    y = codeTotal(c, invoice, pay, y) + 22 * k;
  } else {
    // Lines by budget line and the amount due; a timesheet shows hours only (decision 0031).
    const hoursX = timesheet ? RIGHT : 400;
    const rateX = 476;
    const nameWidth = 300;
    caption(c, LEFT, y, 'Budget line', nameWidth);
    text(c, hoursX, y, 'HOURS', 7.5, 'bold', MUTED, 'right');
    if (!timesheet) {
      text(c, rateX, y, 'RATE', 7.5, 'bold', MUTED, 'right');
      text(c, RIGHT, y, 'AMOUNT', 7.5, 'bold', MUTED, 'right');
    }
    y += 5 * k;
    c.page.line(LEFT, y, RIGHT, y, { width: 1.5, gray: INK });
    // Hourly rows, each followed by its fee and flat-rate rows, which have no hours
    // (decisions 0039, 0043).
    for (const row of invoiceRows(invoice)) {
      const cells = invoiceRowCells(row);
      const names = wrapText(cells.name, 'regular', 10 * k, nameWidth);
      const first = y + 14 * k;
      names.forEach((n, i) => {
        text(c, LEFT, first + 12 * i * k, n, 10);
      });
      if (cells.quarters !== null) {
        text(c, hoursX, first, formatQuarters(cells.quarters), 10, 'regular', INK, 'right');
      }
      if (!timesheet) {
        text(c, rateX, first, cells.rate, 10, 'regular', INK, 'right');
        text(c, RIGHT, first, formatDollars(cells.amount_cents), 10, 'regular', INK, 'right');
      }
      y = first + (12 * (names.length - 1) + 6) * k;
      c.page.line(LEFT, y, RIGHT, y, { width: 0.5, gray: RULE });
    }
    y += 15 * k;
    text(c, LEFT, y, timesheet ? 'Total hours' : 'Amount due', 10.5, 'bold');
    text(c, hoursX, y, formatQuarters(invoice.total_quarters), 10.5, 'bold', INK, 'right');
    if (!timesheet) text(c, RIGHT, y, formatDollars(invoice.total_cents), 12, 'bold', INK, 'right');
    y += 6 * k;
    c.page.line(LEFT, y, RIGHT, y, { width: 1.5, gray: INK });
    // Flat-rate tasks' hours: on the timesheet pages, not in the hours above (decision 0039).
    const unbilled = invoice.unbilled_quarters ?? 0;
    if (unbilled > 0) {
      y += 12 * k;
      text(
        c,
        LEFT,
        y,
        fitText(unbilledNote(invoice), 'regular', 8 * k, RIGHT - LEFT),
        8,
        'regular',
        MUTED,
      );
    }
    y += 22 * k;
  }

  // Counts (left) and contract tracking (right).
  const top = y;
  caption(c, LEFT, y, 'Counts (numbers only, no names)', half);
  const periodX = LEFT + 168;
  const allX = LEFT + half;
  y += 13 * k;
  text(c, periodX, y, 'This period', 7.5, 'bold', MUTED, 'right');
  text(
    c,
    allX,
    y,
    fitText(`All time, ${invoice.source.code}`, 'bold', 7.5 * k, 70),
    7.5,
    'bold',
    MUTED,
    'right',
  );
  // Only counts with a value this period, each with its all-time total (decision 0029).
  // From decision 0049 on, this period's highest value comes first.
  const listed = invoiceCounts(invoice.count_defs, invoice.counts_period, invoice.counts_all_time);
  const rows = coded ? countsByPeriod(listed) : listed;
  if (rows.length === 0) {
    y += 12 * k;
    text(c, LEFT, y, 'None this period', 9, 'regular', MUTED);
  }
  for (const row of rows.slice(0, COUNTS_SHOWN)) {
    y += 12 * k;
    text(c, LEFT, y, fitText(row.label, 'regular', 9 * k, 108), 9);
    text(c, periodX, y, withUnit(row.period, row), 9, 'bold', INK, 'right');
    text(c, allX, y, withUnit(row.all_time, row), 9, 'regular', INK, 'right');
  }
  if (rows.length > COUNTS_SHOWN) {
    y += 12 * k;
    const more = rows.length - COUNTS_SHOWN;
    text(c, LEFT, y, `${String(more)} more in the entry log CSV`, 8, 'regular', MUTED);
  }
  const countsBottom = y;

  y = top;
  const nte = invoice.nte;
  if (nte.state !== 'none') caption(c, rightCol, y, 'Contract tracking', half);
  if (nte.state === 'not_entered') {
    y += 14 * k;
    text(c, rightCol, y, 'Not-to-exceed amount not entered', 9);
  } else if (nte.state === 'tracked') {
    const trackRows: [string, number][] = [
      ['Not-to-exceed amount', nte.nte_cents],
      ['Billed before this invoice', nte.billed_before_cents],
      ['This invoice', nte.this_invoice_cents],
      ['Remaining', nte.remaining_cents],
    ];
    y += 1 * k;
    trackRows.forEach(([label, cents], i) => {
      y += 12 * k;
      const font: FontName = i === 3 ? 'bold' : 'regular';
      text(c, rightCol, y, label, 9, font);
      text(c, RIGHT, y, formatDollars(cents), 9, font, INK, 'right');
    });
    if (nte.over) {
      const warning = wrapText(
        'OVER CONTRACT LIMIT: do not pay without an amendment',
        'bold',
        8.5 * k,
        half - 12,
      );
      const boxTop = y + 6 * k;
      const boxHeight = (warning.length * 11 + 6) * k;
      c.page.rect(rightCol, boxTop, half, boxHeight, { width: 1.2, gray: INK });
      warning.forEach((line, i) => {
        text(c, rightCol + 6, boxTop + (12 + 11 * i) * k, line, 8.5, 'bold');
      });
      y = boxTop + boxHeight;
    }
  }
  y = Math.max(countsBottom, y) + 18 * k;

  // Certification.
  const cert = wrapText(
    `Certification: ${invoice.source.certification_text}`,
    'regular',
    8.5 * k,
    WIDTH - 20,
  );
  const certHeight = (cert.length * 11 + 10) * k;
  c.page.rect(LEFT, y, WIDTH, certHeight, { fill: 0.95, stroke: false });
  cert.forEach((line, i) => {
    text(c, LEFT + 10, y + (14 + 11 * i) * k, line, 8.5);
  });
  y += certHeight + 18 * k;

  // Signatures. An employee signs first, then the supervisor signs below (decision 0031). The
  // person's own box holds their typed signature when one was applied (decision 0046).
  const sig = invoice.signature;
  const signedOn = sig && longDate(sig.signed_at.slice(0, 10));
  if (timesheet) {
    caption(c, LEFT, y, 'Employee', half);
    signBox(c, LEFT, y + 6 * k, half, 44 * k, sig?.text);
    fieldLine(c, LEFT, y + 70 * k, 'Date', half, signedOn);
    y += 88 * k;
    caption(c, LEFT, y, 'Supervisor signature', half);
    signBox(c, LEFT, y + 6 * k, half, 44 * k);
    fieldLine(c, rightCol, y + 26 * k, 'Supervisor name', half);
    fieldLine(c, rightCol, y + 50 * k, 'Date', half);
    y += 64 * k;
  } else {
    caption(c, LEFT, y, 'Contractor', half);
    caption(c, rightCol, y, 'Services received (reviewer)', half);
    signBox(c, LEFT, y + 6 * k, half, 44 * k, sig?.text);
    fieldLine(c, LEFT, y + 70 * k, 'Date', half, signedOn);
    fieldLine(c, rightCol, y + 20 * k, 'Printed name', half);
    fieldLine(c, rightCol, y + 38 * k, 'Title', half);
    signBox(c, rightCol, y + 44 * k, half, 34 * k);
    fieldLine(c, rightCol, y + 94 * k, 'Date', half);
    y += 108 * k;
  }

  // Office use, beside the QR code in the footer row.
  const officeWidth = footerQrLeft(invoice) - LEFT - 16;
  const officeTop = Math.max(y, footerTop);
  const officeHeight = 76 * k;
  c.page.rect(LEFT, officeTop, officeWidth, officeHeight, { width: 1.2, gray: INK });
  caption(c, LEFT + 10, officeTop + 13 * k, 'For Regenerating Sonora office use', officeWidth - 20);
  const cell = (officeWidth - 30) / 2;
  const pairs: [string, string][] = [
    ['Reviewed by', 'Date'],
    ['Approved by', 'Date'],
    ...(timesheet ? [] : [['Payment date', 'Check or transaction #'] as [string, string]]),
  ];
  pairs.forEach(([a, b], i) => {
    const row = officeTop + (32 + 18 * i) * k;
    fieldLine(c, LEFT + 10, row, a, cell);
    fieldLine(c, LEFT + 20 + cell, row, b, cell);
  });

  drawFooter(c, invoice, pageCount);
  return y;
}

const QR_MAX = 104;
const QR_CELL_MAX = 1.6;

function qrLayout(invoice: Invoice) {
  const matrix = qrMatrix(qrPayload(invoice));
  const cell = Math.min(QR_CELL_MAX, QR_MAX / matrix.length);
  return { matrix, cell, size: cell * matrix.length };
}

function footerQrLeft(invoice: Invoice): number {
  return RIGHT - qrLayout(invoice).size;
}

/** QR code bottom right, fingerprint and page number under it. Not scaled: it must scan. */
function drawFooter(c: Ctx, invoice: Invoice, pageCount: number) {
  const qr = qrLayout(invoice);
  const textTop = BOTTOM - 14;
  const qrTop = textTop - 8 - qr.size;
  c.page.modules(RIGHT - qr.size, qrTop, qr.cell, qr.matrix);
  c.page.text(RIGHT, textTop, `Fingerprint ${shortFingerprint(invoice.fingerprint)}`, {
    size: 8,
    gray: MUTED,
    align: 'right',
  });
  c.page.text(RIGHT, textTop + 10, `${invoice.number} · Page 1 of ${String(pageCount)}`, {
    size: 8,
    gray: MUTED,
    align: 'right',
  });
  c.page.text(
    LEFT,
    textTop + 10,
    `QR: ${invoice.kind === 'timesheet' ? 'timesheet' : 'invoice'} #, period, hours and amount by budget line, fingerprint`,
    {
      size: 7,
      gray: MUTED,
    },
  );
}

/** Where the office box starts at scale k: the bottom of the page less the footer. */
function footerTopAt(k: number): number {
  return BOTTOM - 26 - 76 * k;
}

const SCALES = [1, 0.95, 0.9, 0.85, 0.8, 0.75, 0.7, 0.65, 0.6, 0.55];
/** The GL account and class rows stay on page 1 only while its text is at least 8 pt. */
const CODES_INLINE_SCALES = SCALES.filter((k) => k >= 0.8);

/** Page 1 at the first of `scales` that fits, or at the last of them. */
function fitPage(
  invoice: Invoice,
  pageCount: number,
  scales: readonly number[],
  codesPages: number,
): { trial: PdfPage; scale: number; spare: number } {
  // Content must stay above the office box and clear of the QR code's quiet zone.
  const qr = qrLayout(invoice);
  const qrTop = BOTTOM - 22 - qr.size - 4 * qr.cell;
  for (const k of scales) {
    const trial = new PdfPage(LETTER.width, LETTER.height);
    const bottom = layout({ page: trial, k }, invoice, pageCount, footerTopAt(k), codesPages);
    const spare = Math.min(footerTopAt(k), qrTop) - bottom;
    if (spare >= 0 || k === scales[scales.length - 1]) return { trial, scale: k, spare };
  }
  /* c8 ignore next */
  throw new Error('unreachable');
}

// The pages of GL account and class rows, when page 1 can't hold them (decision 0049).
const CODES_TOP = MARGIN + 62;
const CODES_FOOTER = 30;
/** Room kept under the rows for the total and its note. */
const CODES_TOTAL = 44;

/**
 * The GL account and class rows split over pages of their own, or none when they fit on page 1.
 */
export function invoiceCodesPages(invoice: Invoice): CodingRow[][] {
  if (!hasCoding(invoice)) return [];
  if (fitPage(invoice, 1, CODES_INLINE_SCALES, 0).spare >= 0) return [];
  const space = BOTTOM - CODES_FOOTER - CODES_TOTAL - CODES_TOP;
  const pages: CodingRow[][] = [];
  let page: CodingRow[] = [];
  let used = 0;
  for (const row of coding(invoice).rows) {
    const height = codeRowHeight(row, 1);
    if (page.length > 0 && used + height > space) {
      pages.push(page);
      page = [];
      used = 0;
    }
    page.push(row);
    used += height;
  }
  pages.push(page);
  return pages;
}

/** Draw one page of GL account and class rows; the last one ends with the total. */
export function drawCodesPage(
  page: PdfPage,
  invoice: Invoice,
  pages: readonly CodingRow[][],
  index: number,
  pageCount: number,
): { spare: number } {
  const c: Ctx = { page, k: 1 };
  const timesheet = invoice.kind === 'timesheet';
  text(c, LEFT, MARGIN + 16, 'GL account and class', 17, 'bold');
  text(c, RIGHT, MARGIN + 12, invoice.chw.name, 10, 'regular', INK, 'right');
  const part = pages.length > 1 ? ` · Part ${String(index + 1)} of ${String(pages.length)}` : '';
  text(
    c,
    LEFT,
    MARGIN + 33,
    `${timesheet ? 'Timesheet' : 'Invoice'} ${invoice.number} · ${dateRange(invoice.period_start, invoice.period_end)}${part}`,
    10.5,
  );
  let y = codeHeader(c, CODES_TOP - 5);
  for (const row of pages[index] ?? []) y = codeRow(c, row, y);
  if (index === pages.length - 1) y = codeTotal(c, invoice, coding(invoice), y);
  page.text(RIGHT, BOTTOM - 10, `Fingerprint ${shortFingerprint(invoice.fingerprint)}`, {
    size: 8,
    gray: MUTED,
    align: 'right',
  });
  page.text(
    RIGHT,
    BOTTOM,
    `${invoice.number} · Page ${String(index + 2)} of ${String(pageCount)}`,
    { size: 8, gray: MUTED, align: 'right' },
  );
  return { spare: BOTTOM - CODES_FOOTER - y };
}

/**
 * Draw page 1 on `page`. Returns the scale used and the space left above the footer
 * (negative only if even the smallest scale overflowed). `codesPages` is how many pages of GL
 * account and class rows follow, from `invoiceCodesPages`.
 */
export function drawInvoicePage(
  page: PdfPage,
  invoice: Invoice,
  pageCount: number,
  codesPages = 0,
): { scale: number; spare: number } {
  const { trial, scale, spare } = fitPage(invoice, pageCount, SCALES, codesPages);
  page.ops.push(...trial.ops);
  page.shapes.push(...trial.shapes);
  return { scale, spare };
}
