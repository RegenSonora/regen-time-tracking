// The invoice PDF (SPEC §7): page 1 invoice (or an employee's timesheet summary, decision 0031),
// then the timesheet. The only file that is signed.
//
// Records from canonical form v8 on: page 1 by GL account and class, those rows on pages of their
// own when page 1 can't hold them, then the daily log (decision 0049). Earlier records keep the
// grid of 7 dates per page they were made with.
import { hasCoding } from '../../core/coding';
import { paginateTimesheet } from '../../core/timesheet';
import type { FundingSourceConfig, Invoice } from '../../core/types';
import { dailyLogPages, drawDailyLogPage } from './daily-log-page';
import { drawCodesPage, drawInvoicePage, invoiceCodesPages } from './invoice-page';
import { drawTimesheetPage } from './timesheet-page';
import { LETTER, LETTER_LANDSCAPE, PdfDocument } from './writer';

/** How many pages the PDF has; page 1's footer prints it. */
export function invoicePageCount(
  invoice: Invoice,
  source: Pick<FundingSourceConfig, 'tasks' | 'budget_lines'>,
): number {
  if (!hasCoding(invoice)) return paginateTimesheet(invoice, source).length + 1;
  return 1 + invoiceCodesPages(invoice).length + dailyLogPages(invoice).length;
}

export function invoicePdf(
  invoice: Invoice,
  source: Pick<FundingSourceConfig, 'tasks' | 'budget_lines'>,
): Uint8Array<ArrayBuffer> {
  const doc = new PdfDocument();
  if (hasCoding(invoice)) {
    const codes = invoiceCodesPages(invoice);
    const log = dailyLogPages(invoice);
    const count = 1 + codes.length + log.length;
    drawInvoicePage(doc.addPage(LETTER), invoice, count, codes.length);
    codes.forEach((_, i) => {
      drawCodesPage(doc.addPage(LETTER), invoice, codes, i, count);
    });
    log.forEach((_, i) => {
      drawDailyLogPage(doc.addPage(LETTER_LANDSCAPE), invoice, log, i, 2 + codes.length + i, count);
    });
  } else {
    const pages = paginateTimesheet(invoice, source);
    drawInvoicePage(doc.addPage(LETTER), invoice, pages.length + 1);
    pages.forEach((page, i) => {
      drawTimesheetPage(doc.addPage(LETTER_LANDSCAPE), invoice, page, pages[i + 1]);
    });
  }
  return doc.bytes({
    title: `${invoice.kind === 'timesheet' ? 'Timesheet' : 'Invoice'} ${invoice.number}`,
    author: invoice.chw.name,
    created: invoice.created_at,
  });
}
