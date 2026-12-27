// Invoice builder (SPEC §6): one funding source, every uninvoiced entry for it.
import { quarterUnitsText, sumCounts } from './counts';
import { CANONICAL_VERSION, fingerprintOf, type FingerprintedInvoice } from './fingerprint';
import { formatInvoiceNumber, normalizeInitials, takeNumber } from './invoice-number';
import { flatAmountCents, formatDollars, formatQuarters, lineAmountCents, sumCents } from './money';
import { entryFees, entryTrip, flatRates, taskCodes, tierLabel, tripFees } from './roles';
import { sharesMatch } from './task-split';
import { checkEntryTimes, entryDateOf, parseIso } from './time';
import type {
  CountDef,
  Entry,
  FundingSourceConfig,
  Invoice,
  InvoiceCounter,
  InvoiceEntry,
  InvoiceFeeLine,
  InvoiceFlatLine,
  InvoiceGasLine,
  InvoiceLine,
  InvoiceSignature,
  InvoiceTripLine,
  NteStatus,
  Profile,
  Role,
  SourceSettings,
} from './types';

export interface InvoiceInput {
  /** New invoice UUID. */
  id: string;
  /** Creation time, ISO 8601 with offset. */
  now: string;
  /** YYYY-MM-DD, the day it is generated. */
  invoice_date: string;
  source: FundingSourceConfig;
  settings: SourceSettings;
  profile: Profile;
  /**
   * The role this invoice is made under: that of the hours it bills, which after an office
   * change may be an older role than the person's (roles plan R7). Null for no role. Employees
   * get a timesheet (decision 0031).
   */
  role: Role | null;
  /**
   * Bill only waiting entries logged under this role id (see invoiceRoleId); the rest wait for
   * the next invoice. Undefined bills every waiting entry of the source.
   */
  entry_role_id?: string | null;
  /** The shared count list, for the labels the invoice freezes (decision 0029). */
  count_defs: readonly CountDef[];
  counter: InvoiceCounter;
  /** All entries on the phone; only this source's uninvoiced ones are used. */
  entries: readonly Entry[];
  /** All invoices on the phone, for the NTE tracker and all-time counts. */
  prior_invoices: readonly Invoice[];
  /** The person's applied signature (decision 0046). Left off, the invoice is unsigned. */
  signature?: InvoiceSignature;
}

export type InvoiceProblem =
  | { reason: 'no_entries' }
  | { reason: 'no_rate' }
  | { reason: 'bad_initials' }
  | { reason: 'bad_settings' }
  | { reason: 'bad_date' }
  | { reason: 'bad_entry'; entry_id: string };

export type InvoiceDraftResult =
  | { ok: true; invoice: FingerprintedInvoice; counter: InvoiceCounter; entry_ids: string[] }
  | ({ ok: false } & InvoiceProblem);

const DATE = /^\d{4}-\d{2}-\d{2}$/;

function isDate(text: string): boolean {
  return DATE.test(text) && new Date(`${text}T00:00:00Z`).toISOString().slice(0, 10) === text;
}

/** The uninvoiced entries a Generate button for this source would bill (SPEC §6). */
export function uninvoicedEntries(entries: readonly Entry[], sourceId: string): Entry[] {
  return entries.filter((e) => e.source_id === sourceId && e.invoice_id === null);
}

/**
 * The role the next invoice or timesheet at a source is made under: that of the oldest waiting
 * entry. Hours keep the role they were logged with, so after a role change the old role's hours
 * go first (roles plan R7). Undefined when nothing waits.
 */
export function invoiceRoleId(
  entries: readonly Entry[],
  sourceId: string,
): string | null | undefined {
  const waiting = uninvoicedEntries(entries, sourceId).sort((a, b) =>
    a.start < b.start ? -1 : a.start > b.start ? 1 : 0,
  );
  return waiting[0]?.role_id;
}

/**
 * Everything the invoice preview shows, without the fingerprint. Pure and synchronous;
 * createInvoice adds the fingerprint.
 */
export function buildInvoiceDraft(input: InvoiceInput): InvoiceDraftResult {
  const { source, settings, profile } = input;
  if (settings.source_id !== source.id) return { ok: false, reason: 'bad_settings' };
  if (!Number.isSafeInteger(settings.rate_cents) || settings.rate_cents < 1) {
    return { ok: false, reason: 'no_rate' };
  }
  if (normalizeInitials(profile.initials) !== profile.initials) {
    return { ok: false, reason: 'bad_initials' };
  }
  if (!isDate(input.invoice_date)) return { ok: false, reason: 'bad_date' };

  const tasks = new Map(source.tasks.map((t) => [t.id, t]));
  const taskIds = new Set(tasks.keys());
  const lines = new Map(source.budget_lines.map((l) => [l.id, l]));
  const billed = uninvoicedEntries(input.entries, source.id).filter(
    (e) => input.entry_role_id === undefined || e.role_id === input.entry_role_id,
  );
  if (billed.length === 0) return { ok: false, reason: 'no_entries' };

  // Flat-rate, service-fee and trip-fee tasks: hours tracked, not billed; the count, the fee or
  // the trip is billed instead (decisions 0039, 0043, 0045).
  const flat = flatRates(input.role, source.id);
  const fees = entryFees(input.role, source.id);
  const trips = tripFees(input.role, source.id);
  const isUnbilled = (lineId: string, taskId: string) =>
    flat.get(lineId)?.has(taskId) === true ||
    fees.get(lineId)?.has(taskId) === true ||
    trips.get(lineId)?.has(taskId) === true;

  const frozen: InvoiceEntry[] = [];
  for (const e of billed) {
    const line = lines.get(e.budget_line_id);
    const times = checkEntryTimes(e.start, e.stop, e.breaks);
    if (
      !line ||
      !times.ok ||
      entryDateOf(e.start) !== e.entry_date ||
      !sharesMatch(e.tasks, times.quarters, taskIds)
    ) {
      return { ok: false, reason: 'bad_entry', entry_id: e.id };
    }
    const trip = entryTrip(
      input.role,
      source.id,
      e.budget_line_id,
      e.tasks.map((s) => s.task_id),
      e.counts.values,
    );
    frozen.push({
      id: e.id,
      start: e.start,
      stop: e.stop,
      breaks: e.breaks.map((b) => ({ ...b })),
      entry_date: e.entry_date,
      quarters: times.quarters,
      tasks: e.tasks.map((s) => {
        const task = tasks.get(s.task_id) ?? { id: s.task_id, name: '', core_competency: null };
        return {
          task_id: task.id,
          task_name: task.name,
          core_competency: task.core_competency,
          quarters: s.quarters,
          ...(isUnbilled(e.budget_line_id, s.task_id) && { billed: false as const }),
          // Frozen here so a later roles file can't recode a past invoice (decision 0049).
          ...taskCodes(input.role, source.id, e.budget_line_id, s.task_id),
        };
      }),
      budget_line_id: line.id,
      budget_line_name: line.name,
      counts: structuredClone(e.counts),
      fees: { ...e.fees },
      ...(trip.state === 'trip' && {
        trip: {
          task_id: trip.task_id,
          fee_cents: trip.tier.fee_cents,
          gas_cents: trip.tier.gas_cents ?? 0,
          gas_gl_account: trips.get(e.budget_line_id)?.get(trip.task_id)?.gas_gl_account ?? null,
        },
      }),
      notes: e.notes,
      created_at: e.created_at,
      updated_at: e.updated_at,
    });
  }
  frozen.sort(
    (a, b) =>
      parseIso(a.start).epochMs - parseIso(b.start).epochMs ||
      (a.id < b.id ? -1 : a.id > b.id ? 1 : 0),
  );

  // One line per budget line with billed hours, in the source's order (decision 0002).
  const sharesOf = (lineId: string) =>
    frozen.filter((e) => e.budget_line_id === lineId).flatMap((e) => e.tasks);
  const invoiceLines: InvoiceLine[] = [];
  const flatLines: InvoiceFlatLine[] = [];
  const feeLines: InvoiceFeeLine[] = [];
  const tripLines: InvoiceTripLine[] = [];
  const gasLines: InvoiceGasLine[] = [];
  let unbilledQuarters = 0;
  for (const line of source.budget_lines) {
    const shares = sharesOf(line.id);
    const quarters = shares.filter((t) => t.billed !== false).reduce((n, t) => n + t.quarters, 0);
    unbilledQuarters += shares
      .filter((t) => t.billed === false)
      .reduce((n, t) => n + t.quarters, 0);
    feeLines.push(...feeLinesOf(line, fees.get(line.id), frozen, tasks));
    flatLines.push(...flatLinesOf(line, flat.get(line.id), frozen, tasks, input.count_defs));
    if (trips.has(line.id)) {
      const lineTrips = tripLinesOf(line, input.role, source.id, frozen, tasks);
      tripLines.push(...lineTrips.trips);
      if (lineTrips.gas) gasLines.push(lineTrips.gas);
    }
    if (quarters === 0) continue;
    invoiceLines.push({
      budget_line_id: line.id,
      budget_line_name: line.name,
      quarters,
      rate_cents: settings.rate_cents,
      amount_cents: lineAmountCents(quarters, settings.rate_cents),
    });
  }
  const totalCents = sumCents([
    ...invoiceLines.map((l) => l.amount_cents),
    ...flatLines.map((l) => l.amount_cents),
    ...feeLines.map((l) => l.amount_cents),
    ...tripLines.map((l) => l.amount_cents),
    ...gasLines.map((l) => l.amount_cents),
  ]);
  const totalQuarters = invoiceLines.reduce((sum, l) => sum + l.quarters, 0);

  const earlier = input.prior_invoices.filter((i) => i.source.id === source.id);
  // Timesheets track no not-to-exceed amount (decision 0031).
  const nte: NteStatus =
    input.role?.employment === 'employee'
      ? { state: 'none' }
      : nteStatus(source, settings, earlier, totalCents);
  const countsPeriod = sumCounts(frozen.map((e) => e.counts));
  const countsAllTime = sumCounts([...earlier.map((i) => i.counts_period), countsPeriod]);
  const hasValue = (id: string) =>
    (countsPeriod.values[id] ?? 0) !== 0 || (countsAllTime.values[id] ?? 0) !== 0;
  const role = input.role;

  const dates = frozen.map((e) => e.entry_date).sort();
  const { sequence, counter } = takeNumber(input.counter);
  const year = Number(input.invoice_date.slice(0, 4));

  return {
    ok: true,
    counter,
    entry_ids: frozen.map((e) => e.id),
    invoice: {
      id: input.id,
      number: formatInvoiceNumber(profile.initials, year, sequence),
      sequence,
      kind: role?.employment === 'employee' ? 'timesheet' : 'invoice',
      role: role
        ? {
            id: role.id,
            code: role.code,
            name: role.name,
            employment: role.employment,
            chw: role.chw,
          }
        : null,
      source: {
        id: source.id,
        code: source.code,
        name: source.name,
        version: source.version,
        certification_text: certificationText(source, role),
      },
      chw: {
        name: profile.name,
        initials: profile.initials,
        mailing_address: profile.mailing_address,
      },
      invoice_date: input.invoice_date,
      period_start: dates[0] ?? '',
      period_end: dates[dates.length - 1] ?? '',
      rate_cents: settings.rate_cents,
      entries: frozen,
      lines: invoiceLines,
      flat_lines: flatLines,
      fee_lines: feeLines,
      trip_lines: tripLines,
      gas_lines: gasLines,
      total_quarters: totalQuarters,
      unbilled_quarters: unbilledQuarters,
      total_cents: totalCents,
      counts_period: countsPeriod,
      counts_all_time: countsAllTime,
      count_defs: input.count_defs.filter((c) => hasValue(c.id)).map((c) => structuredClone(c)),
      nte,
      ...(input.signature && { signature: { ...input.signature } }),
      canonical_version: CANONICAL_VERSION,
      created_at: input.now,
      updated_at: input.now,
    },
  };
}

/**
 * One row per service-fee task of the line with fees above $0.00 this period: the fees of the
 * entries that checked the task, added up (decision 0043).
 */
function feeLinesOf(
  line: { id: string; name: string },
  fees: ReadonlyMap<string, { max_cents: number }> | undefined,
  frozen: readonly InvoiceEntry[],
  tasks: ReadonlyMap<string, { name: string }>,
): InvoiceFeeLine[] {
  const rows: InvoiceFeeLine[] = [];
  for (const [taskId, fee] of fees ?? []) {
    const amounts = frozen
      .filter((e) => e.budget_line_id === line.id && e.tasks.some((t) => t.task_id === taskId))
      .map((e) => e.fees?.[taskId] ?? 0)
      .filter((cents) => cents > 0);
    if (amounts.length === 0) continue;
    rows.push({
      budget_line_id: line.id,
      budget_line_name: line.name,
      task_id: taskId,
      task_name: tasks.get(taskId)?.name ?? '',
      entries: amounts.length,
      max_cents: fee.max_cents,
      amount_cents: sumCents(amounts),
    });
  }
  return rows;
}

/**
 * The line's trips (decision 0045): each entry with a trip-fee task is one trip, in the tier of
 * its miles. One row per task and tier with trips, in tier order, and one gas row with the gas
 * added up when any trip has gas. A trip with no miles bills nothing (Save needs them).
 */
function tripLinesOf(
  line: { id: string; name: string },
  role: Role | null,
  sourceId: string,
  frozen: readonly InvoiceEntry[],
  tasks: ReadonlyMap<string, { name: string }>,
): { trips: InvoiceTripLine[]; gas: InvoiceGasLine | null } {
  const byTier = new Map<string, InvoiceTripLine>();
  const gas: number[] = [];
  for (const e of frozen) {
    if (e.budget_line_id !== line.id) continue;
    const ids = e.tasks.map((t) => t.task_id);
    const trip = entryTrip(role, sourceId, line.id, ids, e.counts.values);
    if (trip.state !== 'trip') continue;
    const { tier } = trip;
    const key = `${trip.task_id}|${String(tier.from_miles)}`;
    const row = byTier.get(key) ?? {
      budget_line_id: line.id,
      budget_line_name: line.name,
      task_id: trip.task_id,
      task_name: tasks.get(trip.task_id)?.name ?? '',
      from_miles: tier.from_miles,
      to_miles: tier.to_miles ?? null,
      trips: 0,
      fee_cents: tier.fee_cents,
      amount_cents: 0,
    };
    row.trips += 1;
    row.amount_cents = sumCents([row.amount_cents, tier.fee_cents]);
    byTier.set(key, row);
    if (tier.gas_cents !== undefined) gas.push(tier.gas_cents);
  }
  const trips = [...byTier.values()].sort(
    (a, b) =>
      (a.task_id < b.task_id ? -1 : a.task_id > b.task_id ? 1 : 0) || a.from_miles - b.from_miles,
  );
  return {
    trips,
    gas:
      gas.length === 0
        ? null
        : { budget_line_id: line.id, budget_line_name: line.name, amount_cents: sumCents(gas) },
  };
}

/**
 * One row per flat-rate task of the line that has a count this period: the count summed over
 * the entries that checked the task, × the cents per unit (decision 0039).
 */
function flatLinesOf(
  line: { id: string; name: string },
  rates: ReadonlyMap<string, { count_id: string; cents_per_unit: number }> | undefined,
  frozen: readonly InvoiceEntry[],
  tasks: ReadonlyMap<string, { name: string }>,
  countDefs: readonly CountDef[],
): InvoiceFlatLine[] {
  const rows: InvoiceFlatLine[] = [];
  for (const [taskId, rate] of rates ?? []) {
    const def = countDefs.find((c) => c.id === rate.count_id);
    // Whole-step counts are kept in quarter-units here too, so every fee is worked out alike.
    const perUnit = def?.step === 'quarter' ? 1 : 4;
    const units = frozen
      .filter((e) => e.budget_line_id === line.id && e.tasks.some((t) => t.task_id === taskId))
      .reduce((n, e) => n + (e.counts.values[rate.count_id] ?? 0) * perUnit, 0);
    if (units === 0) continue;
    rows.push({
      budget_line_id: line.id,
      budget_line_name: line.name,
      task_id: taskId,
      task_name: tasks.get(taskId)?.name ?? '',
      count_id: rate.count_id,
      count_label: def?.label ?? rate.count_id,
      units_quarters: units,
      cents_per_unit: rate.cents_per_unit,
      amount_cents: flatAmountCents(units, rate.cents_per_unit),
    });
  }
  return rows;
}

/**
 * The certification the page prints: employees sign the employee text, others the contractor
 * text; a role may override either (decision 0031).
 */
export function certificationText(source: FundingSourceConfig, role: Role | null): string {
  if (role?.employment === 'employee') {
    return (
      role.employee_certification_text ??
      source.employee_certification_text ??
      source.certification_text
    );
  }
  return role?.certification_text ?? source.certification_text;
}

function nteStatus(
  source: FundingSourceConfig,
  settings: SourceSettings,
  earlier: readonly Invoice[],
  thisInvoiceCents: number,
): NteStatus {
  if (!source.has_nte) return { state: 'none' };
  if (settings.nte_cents === null) return { state: 'not_entered' };
  const billedBefore = sumCents(earlier.map((i) => i.total_cents));
  const remaining = settings.nte_cents - billedBefore - thisInvoiceCents;
  return {
    state: 'tracked',
    nte_cents: settings.nte_cents,
    billed_before_cents: billedBefore,
    this_invoice_cents: thisInvoiceCents,
    remaining_cents: remaining,
    over: remaining < 0,
  };
}

export type InvoiceResult =
  | { ok: true; invoice: Invoice; counter: InvoiceCounter; entry_ids: string[] }
  | ({ ok: false } & InvoiceProblem);

/** The finished invoice with its fingerprint. Storage saves it, locks entry_ids and stores counter in one transaction. */
export async function createInvoice(input: InvoiceInput): Promise<InvoiceResult> {
  const draft = buildInvoiceDraft(input);
  if (!draft.ok) return draft;
  const fingerprint = await fingerprintOf(draft.invoice);
  return { ...draft, invoice: { ...draft.invoice, fingerprint } };
}

/**
 * One row of an invoice's lines table: hours, a service fee (0043), a flat-rate fee (0039), the
 * trips of one tier or the gas reimbursement (0045).
 */
export type InvoiceRow =
  | { kind: 'hours'; line: InvoiceLine }
  | { kind: 'fee'; fee: InvoiceFeeLine }
  | { kind: 'flat'; flat: InvoiceFlatLine }
  | { kind: 'trip'; trip: InvoiceTripLine }
  | { kind: 'gas'; gas: InvoiceGasLine };

/**
 * The lines table in order: each budget line's hourly row, then its fee, flat-rate, trip and gas
 * rows. Lines with no billed hours follow, each with its other rows (decisions 0039, 0043, 0045).
 */
export function invoiceRows(
  invoice: Pick<Invoice, 'lines' | 'flat_lines' | 'fee_lines' | 'trip_lines' | 'gas_lines'>,
): InvoiceRow[] {
  const flat = invoice.flat_lines ?? [];
  const fee = invoice.fee_lines ?? [];
  const trip = invoice.trip_lines ?? [];
  const gas = invoice.gas_lines ?? [];
  const extras = (lineId: string): InvoiceRow[] => [
    ...fee
      .filter((f) => f.budget_line_id === lineId)
      .map((f): InvoiceRow => ({ kind: 'fee', fee: f })),
    ...flat
      .filter((f) => f.budget_line_id === lineId)
      .map((f): InvoiceRow => ({ kind: 'flat', flat: f })),
    ...trip
      .filter((t) => t.budget_line_id === lineId)
      .map((t): InvoiceRow => ({ kind: 'trip', trip: t })),
    ...gas
      .filter((g) => g.budget_line_id === lineId)
      .map((g): InvoiceRow => ({ kind: 'gas', gas: g })),
  ];
  const hourly = new Set(invoice.lines.map((l) => l.budget_line_id));
  const others = [
    ...new Set(
      [...fee, ...flat, ...trip, ...gas]
        .map((f) => f.budget_line_id)
        .filter((id) => !hourly.has(id)),
    ),
  ];
  return [
    ...invoice.lines.flatMap((line): InvoiceRow[] => [
      { kind: 'hours', line },
      ...extras(line.budget_line_id),
    ]),
    ...others.flatMap(extras),
  ];
}

/** "Leo's: Wednesday dinner service ×2", the fee row's name on the page and preview. */
export function feeRowName(fee: InvoiceFeeLine): string {
  return `${fee.budget_line_name}: ${fee.task_name} ×${String(fee.entries)}`;
}

/** "Community Care Work: Transportation service, 2 trips 1–30 mi", the trip row's name. */
export function tripRowName(trip: InvoiceTripLine): string {
  const tier = tierLabel({
    from_miles: trip.from_miles,
    ...(trip.to_miles !== null && { to_miles: trip.to_miles }),
  });
  const trips = `${String(trip.trips)} ${trip.trips === 1 ? 'trip' : 'trips'}`;
  return `${trip.budget_line_name}: ${trip.task_name}, ${trips} ${tier}`;
}

/** "Community Care Work: Gas reimbursement", the gas row's name: no tier (decision 0045). */
export function gasRowName(gas: InvoiceGasLine): string {
  return `${gas.budget_line_name}: Gas reimbursement`;
}

/** "Eat Local Network: 2.5 LEHRs reset", the flat row's name on the page and preview. */
export function flatRowName(flat: InvoiceFlatLine): string {
  return `${flat.budget_line_name}: ${quarterUnitsText(flat.units_quarters)} ${flat.count_label}`;
}

/**
 * "2.50 hrs of LEHR reset tracked, not billed (paid as listed above)", or "" when every hour is
 * billed (decision 0039).
 */
export function unbilledNote(invoice: Pick<Invoice, 'entries' | 'unbilled_quarters'>): string {
  const quarters = invoice.unbilled_quarters ?? 0;
  if (quarters === 0) return '';
  const names = [
    ...new Set(
      invoice.entries.flatMap((e) =>
        e.tasks.filter((t) => t.billed === false).map((t) => t.task_name),
      ),
    ),
  ];
  return `${formatQuarters(quarters)} hrs of ${names.join(', ')} tracked, not billed (paid as listed above)`;
}

/**
 * A lines-table row as the page and the preview show it: name, hours (hourly rows only), the
 * rate column and the amount. A fee row's rate reads "up to $200.00" (decisions 0039, 0043).
 */
export function invoiceRowCells(row: InvoiceRow): {
  name: string;
  quarters: number | null;
  rate: string;
  amount_cents: number;
} {
  if (row.kind === 'hours') {
    return {
      name: row.line.budget_line_name,
      quarters: row.line.quarters,
      rate: formatDollars(row.line.rate_cents),
      amount_cents: row.line.amount_cents,
    };
  }
  if (row.kind === 'fee') {
    return {
      name: feeRowName(row.fee),
      quarters: null,
      rate: `up to ${formatDollars(row.fee.max_cents)}`,
      amount_cents: row.fee.amount_cents,
    };
  }
  if (row.kind === 'trip') {
    return {
      name: tripRowName(row.trip),
      quarters: null,
      rate: formatDollars(row.trip.fee_cents),
      amount_cents: row.trip.amount_cents,
    };
  }
  if (row.kind === 'gas') {
    return {
      name: gasRowName(row.gas),
      quarters: null,
      rate: '',
      amount_cents: row.gas.amount_cents,
    };
  }
  return {
    name: flatRowName(row.flat),
    quarters: null,
    rate: formatDollars(row.flat.cents_per_unit),
    amount_cents: row.flat.amount_cents,
  };
}
