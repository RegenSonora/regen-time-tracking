// Invoices for the file writer tests, built by the real rules from the M1 fixtures.
import { fingerprintOf } from '../../src/core/fingerprint';
import { createInvoice, type InvoiceInput } from '../../src/core/invoice';
import type { Invoice } from '../../src/core/types';
import { sampleInput } from '../core/fixtures/wireframe-sample';

export async function invoiceFrom(overrides: Partial<InvoiceInput> = {}): Promise<Invoice> {
  const result = await createInvoice(sampleInput(overrides));
  if (!result.ok) throw new Error(result.reason);
  return result.invoice;
}

/** The wireframe sample: CC-2026-004, 8 entries on 8 dates, $185.00, over the NTE. */
export const sampleInvoice = () => invoiceFrom();

const without = <T extends object, K extends keyof T>(o: T, ...keys: K[]): Omit<T, K> =>
  Object.fromEntries(Object.entries(o).filter(([k]) => !keys.includes(k as K))) as Omit<T, K>;

/**
 * The invoice as a release before decision 0049 made it: canonical form v7, no GL account or
 * class on its task shares. Its files keep the budget line table and the grid of 7 dates.
 */
export async function asLegacy(invoice: Invoice): Promise<Invoice> {
  const old: Invoice = {
    ...invoice,
    canonical_version: 7,
    entries: invoice.entries.map((e) => {
      const { trip, ...rest } = e;
      return {
        ...rest,
        tasks: e.tasks.map((t) => without(t, 'gl_account', 'class')),
        ...(trip && { trip: without(trip, 'gas_gl_account') }),
      };
    }),
  };
  return { ...old, fingerprint: await fingerprintOf(old) };
}

export const legacyInvoiceFrom = async (overrides: Partial<InvoiceInput> = {}) =>
  asLegacy(await invoiceFrom(overrides));

export const legacySampleInvoice = () => legacyInvoiceFrom();

const BOM = '\uFEFF';

/** Bytes → text, checking the UTF-8 byte-order mark is there. */
export function csvText(bytes: Uint8Array): string {
  const text = new TextDecoder('utf-8', { ignoreBOM: true }).decode(bytes);
  if (!text.startsWith(BOM)) throw new Error('CSV has no byte-order mark');
  return text.slice(1);
}
