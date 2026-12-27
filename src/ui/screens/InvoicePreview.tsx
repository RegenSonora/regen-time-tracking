// Invoice preview (SPEC §6, §9, wireframe Invoice): what the invoice will say, then Apply
// signature and "Create invoice files", which locks the entries (decision 0046). It lists pay by GL
// account and class, as page 1 will (decision 0049). Employees preview a timesheet, with their
// gross wages and no contract limit (decisions 0031, 0049).
import { useState } from 'preact/hooks';
import {
  buildInvoiceDraft,
  coding,
  countsByPeriod,
  countText,
  formatDollars,
  formatQuarters,
  hoursNote,
  invoiceCounts,
  totalLabel,
  uninvoicedEntries,
  usableSignature,
  type NteStatus,
} from '../../core';
import { invoicePageCount } from '../../files';
import { dateRange, longDate } from '../../files/text';
import { COUNT_DEFS } from '../../roles';
import { phoneNow } from '../../storage';
import { ErrorText, Page, SignatureStamp, Warning } from '../components';
import { plural, shortDateLabel } from '../format';
import { invoiceRoleFor, useApp } from '../store';

function ContractLimit({ nte }: { nte: NteStatus }) {
  const { actions } = useApp();
  if (nte.state === 'none') return null;
  if (nte.state === 'not_entered') {
    return (
      <>
        <h2 class="sec">Contract limit</h2>
        <Warning>Enter your not-to-exceed amount in Settings.</Warning>
        <button
          type="button"
          class="txt txt-left"
          onClick={() => {
            actions.push('settings');
          }}
        >
          Open Settings
        </button>
      </>
    );
  }
  const rows: [string, number][] = [
    ['Not-to-exceed', nte.nte_cents],
    ['Billed before', nte.billed_before_cents],
    ['This invoice', nte.this_invoice_cents],
  ];
  const over = Math.min(nte.this_invoice_cents, -nte.remaining_cents);
  return (
    <>
      <h2 class="sec">Contract limit</h2>
      <div class={nte.over ? 'card nte nte-over' : 'card nte'}>
        {nte.over && (
          <>
            <p class="nte-title">Over the contract limit</p>
            <p class="nte-text">
              This invoice is {formatDollars(over)} over your not-to-exceed amount. You can still
              create it. The office decides whether to pay.
            </p>
          </>
        )}
        <dl class="nte-rows">
          {rows.map(([label, cents]) => (
            <div key={label} class="nte-row">
              <dt>{label}</dt>
              <dd>{formatDollars(cents)}</dd>
            </div>
          ))}
          <div class="nte-row nte-row-total">
            <dt>Remaining</dt>
            <dd>{formatDollars(nte.remaining_cents)}</dd>
          </div>
        </dl>
      </div>
    </>
  );
}

export function InvoicePreview() {
  const { data, selectedSource, actions } = useApp();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  /** When Apply signature was tapped; null until then (decision 0046). */
  const [signedAt, setSignedAt] = useState<string | null>(null);
  const source = selectedSource;
  const profile = data.profile;
  if (!source || !profile) return null;
  // The hours that go next keep the role they were logged with (roles plan R7).
  const next = invoiceRoleFor(data, source.id);
  const role = next.role;
  const employee = role?.employment === 'employee';
  const noun = employee ? 'timesheet' : 'invoice';
  const title = employee ? 'New timesheet' : 'New invoice';

  const settings = data.settings.find((s) => s.source_id === source.id);
  const now = phoneNow();
  const draft = settings
    ? buildInvoiceDraft({
        id: 'preview',
        now,
        invoice_date: now.slice(0, 10),
        source,
        settings,
        profile,
        role,
        ...(next.entry_role_id === undefined ? {} : { entry_role_id: next.entry_role_id }),
        count_defs: COUNT_DEFS,
        counter: data.counter,
        entries: data.entries,
        prior_invoices: data.invoices,
      })
    : null;

  if (!draft?.ok) {
    const reason = draft ? draft.reason : 'no_rate';
    return (
      <Page title={title} back aside={<span class="bar-code">{source.code}</span>}>
        <p class="empty">
          {reason === 'no_entries'
            ? `No ${source.code} entries waiting to be ${employee ? 'submitted' : 'invoiced'}.`
            : `This ${noun} can't be made yet. Check your details and rate in Settings.`}
        </p>
      </Page>
    );
  }

  const invoice = draft.invoice;
  const dates = new Set(invoice.entries.map((e) => e.entry_date)).size;
  // The draft has no fingerprint yet; any stands in, since every one is the same length.
  const pages = invoicePageCount({ ...invoice, fingerprint: '0'.repeat(64) }, source);
  const pay = coding(invoice);
  const count = invoice.entries.length;
  const later = uninvoicedEntries(data.entries, source.id).length - count;
  // Only counts with a value this period, highest first, as page 1 lists them (decisions 0029,
  // 0049).
  const counts = countsByPeriod(
    invoiceCounts(invoice.count_defs, invoice.counts_period, invoice.counts_all_time),
  ).map((c) => ({
    label: c.label,
    value: countText(c.period, {
      ...(c.unit !== null && { unit: c.unit }),
      ...(c.step && { step: c.step }),
    }),
  }));

  const signature = usableSignature(profile);
  const create = async () => {
    if (busy || signedAt === null) return;
    setBusy(true);
    setProblem(null);
    const result = await actions.createInvoice(source.id, signedAt);
    // On success this screen is replaced; only a problem comes back here. Past midnight the
    // signature is taken back, so the next tap dates it today (decision 0046).
    setProblem(result?.text ?? null);
    if (result?.reapply) setSignedAt(null);
    setBusy(false);
  };

  return (
    <Page
      title={title}
      back
      aside={<span class="bar-code">{source.code}</span>}
      footer={
        <>
          {/* Next to the button, so it's seen where the person tapped. */}
          {problem && <ErrorText>{problem}</ErrorText>}
          {!signature ? (
            // Phones set up before decision 0046 adopt a signature first. Gray, but a real button
            // that opens Settings, so screen readers announce what it does.
            <button
              type="button"
              class="btn btn-gated"
              onClick={() => {
                actions.push('settings');
              }}
            >
              Add signature in Settings
            </button>
          ) : signedAt === null ? (
            <button
              type="button"
              class="btn"
              onClick={() => {
                setSignedAt(phoneNow());
              }}
            >
              Apply signature
            </button>
          ) : (
            <>
              <div class="card sig-card-plain">
                <SignatureStamp
                  text={signature.text}
                  detail={`Signed ${longDate(signedAt.slice(0, 10))}`}
                />
              </div>
              <button
                type="button"
                class="btn"
                aria-disabled={busy ? 'true' : undefined}
                onClick={() => void create()}
              >
                {busy ? 'Creating files…' : `Create ${noun} files`}
              </button>
              {!busy && (
                <button
                  type="button"
                  class="txt"
                  onClick={() => {
                    setSignedAt(null);
                  }}
                >
                  Undo signature
                </button>
              )}
            </>
          )}
          <p class="foot-note">
            {signature
              ? `These ${plural(count, 'entry', 'entries')} will be locked.`
              : `Your signature goes on every ${noun}. Adopt it once in Settings.`}
          </p>
          {later > 0 && (
            <p class="foot-note">
              {plural(later, 'more entry waits', 'more entries wait')} under your new role. Make{' '}
              {later === 1 ? 'it' : 'them'} next.
            </p>
          )}
        </>
      }
    >
      <dl class="card kv">
        <div class="kv-row">
          <dt>{employee ? 'Timesheet #' : 'Invoice #'}</dt>
          <dd>{invoice.number}</dd>
        </div>
        <div class="kv-row">
          <dt>{employee ? 'Date' : 'Invoice date'}</dt>
          <dd>{longDate(invoice.invoice_date)}</dd>
        </div>
        <div class="kv-row">
          <dt>Period</dt>
          <dd>{dateRange(invoice.period_start, invoice.period_end)}</dd>
        </div>
        <div class="kv-row">
          <dt>Entries</dt>
          <dd>
            {count} on {plural(dates, 'date', 'dates')} ({plural(pages, 'PDF page', 'PDF pages')})
          </dd>
        </div>
        <div class="kv-row">
          <dt>{employee ? 'Pay rate' : 'Rate'}</dt>
          <dd>{formatDollars(invoice.rate_cents)} / hr</dd>
        </div>
      </dl>

      <h2 class="sec">Pay by GL account and class</h2>
      <p class="hint">
        The office uses these to record your pay. It fills in any that say “Office to code”.
      </p>
      <table class="card lines">
        <caption class="sr-only">
          Hours and amount by GL account and class, {shortDateLabel(invoice.period_start)} to{' '}
          {shortDateLabel(invoice.period_end)}
        </caption>
        <thead class="sr-only">
          <tr>
            <th scope="col">GL account and class</th>
            <th scope="col">Hours</th>
            <th scope="col">Amount</th>
          </tr>
        </thead>
        <tbody>
          {pay.rows.map((row, i) => (
            <tr key={String(i)}>
              <th scope="row">
                {row.gl_account === null && row.class === null ? (
                  <span class="code-main">Office to code</span>
                ) : (
                  <>
                    <span class="code-main">{row.gl_account ?? 'GL account: office to code'}</span>
                    <span class="code-sub">{row.class ?? 'Class: office to code'}</span>
                  </>
                )}
                {row.blank_for !== null && <span class="code-sub">For: {row.blank_for}</span>}
              </th>
              <td class="lines-hours">{formatQuarters(row.quarters)} hrs</td>
              <td class="lines-amount">{formatDollars(row.amount_cents)}</td>
            </tr>
          ))}
          <tr class="lines-total">
            <th scope="row">{totalLabel(invoice)}</th>
            <td class="lines-hours">{formatQuarters(pay.quarters)} hrs</td>
            <td class="lines-amount">{formatDollars(pay.amount_cents)}</td>
          </tr>
        </tbody>
      </table>

      {hoursNote(pay) && <p class="hint">{hoursNote(pay)}.</p>}

      {!employee && <ContractLimit nte={invoice.nte} />}

      <h2 class="sec">Counts this period</h2>
      {counts.length === 0 ? (
        <p class="hint">None this period.</p>
      ) : (
        <dl class="card kv">
          {counts.map((c) => (
            <div key={c.label} class="kv-row">
              <dt>{c.label}</dt>
              <dd>{c.value}</dd>
            </div>
          ))}
        </dl>
      )}
    </Page>
  );
}
