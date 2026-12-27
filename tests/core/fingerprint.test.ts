import { describe, expect, it } from 'vitest';
import { canonicalJson } from '../../src/core/canonical';
import {
  CANONICAL_VERSION,
  canonicalForm,
  canonicalFormV1,
  canonicalFormV2,
  canonicalFormV3,
  canonicalFormV4,
  canonicalFormV5,
  canonicalFormV6,
  canonicalFormV7,
  canonicalFormV8,
  fingerprintOf,
  sha256Hex,
  shortFingerprint,
  verifyFingerprint,
} from '../../src/core/fingerprint';
import type { Invoice } from '../../src/core/types';
import type { StoredRecord } from '../../src/storage/types';
import { v2ToV3, v3ToV4, v4ToV5 } from '../../src/storage/upgrades';
import { must } from './fixtures/wireframe-sample';
import goldenV1 from './golden/fingerprint-v1.json';
import goldenV2 from './golden/fingerprint-v2.json';
import goldenV3 from './golden/fingerprint-v3.json';
import goldenV4 from './golden/fingerprint-v4.json';
import goldenV5 from './golden/fingerprint-v5.json';
import goldenV6 from './golden/fingerprint-v6.json';
import goldenV7 from './golden/fingerprint-v7.json';
import goldenV8 from './golden/fingerprint-v8.json';

// Pinned forever (CLAUDE.md rule 8). If a test here fails, the canonical form changed:
// add a new canonical version instead of editing this file.
interface Golden {
  name: string;
  invoice: Invoice;
  canonical: string;
  fingerprint: string;
}

type StoredGolden = Omit<Golden, 'invoice'> & { invoice: StoredRecord };

/** v1 golden invoices were stored as data v2: one task per entry, five fixed counts. */
const storedV1 = goldenV1 as unknown as StoredGolden[];
/** v2 golden invoices were stored as data v3: five fixed counts. */
const storedV2 = goldenV2 as unknown as StoredGolden[];

/** The golden invoice as this release stores it, after every data upgrade. */
const upgrade = (c: StoredGolden, from: 2 | 3 | 4): Golden => {
  let snapshot = { invoices: [c.invoice] };
  if (from === 2) snapshot = { invoices: v2ToV3(snapshot)['invoices'] ?? [] };
  if (from <= 3) snapshot = { invoices: v3ToV4(snapshot)['invoices'] ?? [] };
  return { ...c, invoice: must(v4ToV5(snapshot)['invoices']?.[0]) as unknown as Invoice };
};

const cases: Golden[] = storedV1.map((c) => upgrade(c, 2));
const casesV2: Golden[] = storedV2.map((c) => upgrade(c, 3));
/** v3 golden invoices were stored as data v4: no breaks. */
const casesV3: Golden[] = (goldenV3 as unknown as StoredGolden[]).map((c) => upgrade(c, 4));
/** v4 golden invoices are stored as data v5. */
const casesV4 = goldenV4 as unknown as Golden[];
/** v5 golden invoices: flat-rate rows (decision 0039). */
const casesV5 = goldenV5 as unknown as Golden[];
/** v6 golden invoices: service fees (decision 0043). */
const casesV6 = goldenV6 as unknown as Golden[];
/** v7 golden invoices: trip fees and gas (decision 0045). */
const casesV7 = goldenV7 as unknown as Golden[];
/** v8 golden invoices: GL account and class on each task share (decision 0049). */
const casesV8 = goldenV8 as unknown as Golden[];

describe('canonicalJson', () => {
  it('sorts keys at every level and drops whitespace', () => {
    expect(canonicalJson({ b: 1, a: { d: [3, { z: 0, y: null }], c: true } })).toBe(
      '{"a":{"c":true,"d":[3,{"y":null,"z":0}]},"b":1}',
    );
  });

  it('is the same whatever order keys were added in', () => {
    expect(canonicalJson({ x: 1, y: 2 })).toBe(canonicalJson({ y: 2, x: 1 }));
  });

  it('orders keys by UTF-16 code units', () => {
    expect(canonicalJson({ b: 1, B: 2, é: 3, a: 4 })).toBe('{"B":2,"a":4,"b":1,"é":3}');
  });

  it('escapes strings as JSON does and keeps other characters as UTF-8', () => {
    expect(canonicalJson('a"b\\c\n\u0007é😀')).toBe('"a\\"b\\\\c\\n\\u0007é😀"');
  });

  it('allows safe integers only', () => {
    for (const bad of [1.5, Number.NaN, Infinity, -0, 2 ** 53]) {
      expect(() => canonicalJson({ n: bad }), String(bad)).toThrow();
    }
    expect(canonicalJson([-5, 0, Number.MAX_SAFE_INTEGER])).toBe('[-5,0,9007199254740991]');
  });

  it('rejects undefined and non-plain values', () => {
    for (const bad of [
      undefined,
      { u: undefined },
      new Date(0),
      new Map(),
      1n,
      () => 1,
      Symbol('s'),
    ]) {
      expect(() => canonicalJson(bad)).toThrow();
    }
  });
});

describe('fingerprint v1 golden files, after the data v3 upgrade', () => {
  it('new invoices use canonical version 8 (decision 0049)', () => {
    expect(CANONICAL_VERSION).toBe(8);
  });

  it('the upgrade turns each entry into a single task share', () => {
    const entry = must(must(cases[0]).invoice.entries[0]);
    expect(entry).not.toHaveProperty('task_id');
    expect(entry.tasks).toEqual([
      { task_id: 'outreach', task_name: 'Outreach', core_competency: 'Outreach', quarters: 2 },
    ]);
  });

  it('v1 refuses an entry with more than one task', () => {
    const copy = structuredClone(must(cases[0]).invoice);
    must(copy.entries[0]).tasks.push({
      task_id: 'advocacy',
      task_name: 'Advocacy',
      core_competency: 'Advocacy',
      quarters: 0,
    });
    expect(() => canonicalFormV1(copy)).toThrow(RangeError);
  });

  it.each(cases.map((c) => [c.name, c] as const))('%s: canonical form is unchanged', (_, c) => {
    expect(canonicalFormV1(c.invoice)).toBe(c.canonical);
    expect(canonicalForm(c.invoice)).toBe(c.canonical);
  });

  it.each(cases.map((c) => [c.name, c] as const))('%s: fingerprint is unchanged', async (_, c) => {
    expect(await sha256Hex(c.canonical)).toBe(c.fingerprint);
    expect(await fingerprintOf(c.invoice)).toBe(c.fingerprint);
    expect(await verifyFingerprint(c.invoice)).toBe(true);
  });

  it('matches an independent SHA-256', async () => {
    // FIPS 180-2 test vector.
    expect(await sha256Hex('abc')).toBe(
      'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
    );
  });
});

describe('fingerprint v2 golden files (decision 0024)', () => {
  it.each(casesV2.map((c) => [c.name, c] as const))('%s: canonical form is unchanged', (_, c) => {
    expect(c.invoice.canonical_version).toBe(2);
    expect(canonicalFormV2(c.invoice)).toBe(c.canonical);
    expect(canonicalForm(c.invoice)).toBe(c.canonical);
  });

  it.each(casesV2.map((c) => [c.name, c] as const))(
    '%s: fingerprint is unchanged',
    async (_, c) => {
      expect(await sha256Hex(c.canonical)).toBe(c.fingerprint);
      expect(await verifyFingerprint(c.invoice)).toBe(true);
    },
  );

  it('changes when a task share moves between tasks', async () => {
    const base = must(casesV2[0]).invoice;
    const copy = structuredClone(base);
    const [a, b] = must(copy.entries[7]).tasks;
    must(a).quarters -= 1;
    must(b).quarters += 1;
    expect(await fingerprintOf(copy)).not.toBe(base.fingerprint);
  });
});

describe('what the fingerprint covers', () => {
  const base = must(cases[0]).invoice;

  async function changes(edit: (copy: Invoice) => void) {
    const copy = structuredClone(base);
    edit(copy);
    return (await fingerprintOf(copy)) !== base.fingerprint;
  }

  it('changes when any billed fact changes', async () => {
    const edits: ((i: Invoice) => void)[] = [
      (i) => (i.number = 'CC-2026-005'),
      (i) => (i.invoice_date = '2026-11-01'),
      (i) => (i.chw.name = 'Carmen Cruz-Lopez'),
      (i) => (i.rate_cents = 2001),
      (i) => (i.total_cents += 1),
      (i) => (must(i.lines[0]).quarters += 1),
      (i) => (must(i.entries[0]).stop = '2026-10-20T10:31:13-07:00'),
      (i) => (must(i.entries[0]).notes = 'Library table.'),
      (i) => {
        const values = must(i.entries[0]).counts.values;
        values['contacts'] = (values['contacts'] ?? 0) + 1;
      },
      (i) => must(i.entries[0]).counts.other.push({ label: 'Food boxes', value: 1 }),
      (i) => i.entries.reverse(),
      (i) => (i.source.version = 2),
    ];
    for (const edit of edits) expect(await changes(edit)).toBe(true);
  });

  it('does not change with the NTE, all-time counts, certification text or timestamps', async () => {
    const edits: ((i: Invoice) => void)[] = [
      (i) => (i.nte = { state: 'not_entered' }),
      (i) => (i.counts_all_time.values['contacts'] = 99),
      (i) => (i.source.certification_text = 'x'),
      (i) => (i.updated_at = '2030-01-01T00:00:00-07:00'),
    ];
    for (const edit of edits) expect(await changes(edit)).toBe(false);
  });

  it('refuses an unknown canonical version', () => {
    expect(() => canonicalForm({ ...base, canonical_version: 9 })).toThrow();
  });
});

describe('shortFingerprint', () => {
  it('prints the first 8 hex characters as XXXX-XXXX', () => {
    expect(shortFingerprint(`3f9a21c7${'0'.repeat(56)}`)).toBe('3F9A-21C7');
  });

  it('rejects anything that is not a full fingerprint', () => {
    expect(() => shortFingerprint('3f9a21c7')).toThrow();
    expect(() => shortFingerprint('G'.repeat(64))).toThrow();
  });
});

describe('fingerprint v3 golden files (roles plan R5)', () => {
  it.each(casesV3.map((c) => [c.name, c] as const))('%s: canonical form is unchanged', (_, c) => {
    expect(c.invoice.canonical_version).toBe(3);
    expect(canonicalFormV3(c.invoice)).toBe(c.canonical);
    expect(canonicalForm(c.invoice)).toBe(c.canonical);
  });

  it.each(casesV3.map((c) => [c.name, c] as const))(
    '%s: fingerprint is unchanged',
    async (_, c) => {
      expect(await sha256Hex(c.canonical)).toBe(c.fingerprint);
      expect(await verifyFingerprint(c.invoice)).toBe(true);
    },
  );

  it('changes with the kind, role, certification text or a count by id', async () => {
    const base = must(casesV3[0]).invoice;
    const edits: ((i: Invoice) => void)[] = [
      (i) => (i.kind = 'invoice'),
      (i) => (i.role = null),
      (i) => {
        if (i.role) i.role.employment = 'contractor';
      },
      (i) => (i.source.certification_text = 'x'),
      (i) => (must(i.entries[7]).counts.values['client_goals_achieved'] = 2),
      (i) => (must(i.entries[0]).counts.values['trees_planted'] = 1),
    ];
    for (const edit of edits) {
      const copy = structuredClone(base);
      edit(copy);
      expect(await fingerprintOf(copy)).not.toBe(base.fingerprint);
    }
  });

  it('ignores a count stored as 0, so a value set back to 0 seals the same', async () => {
    const base = must(casesV3[0]).invoice;
    const copy = structuredClone(base);
    must(copy.entries[0]).counts.values['trees_planted'] = 0;
    expect(await fingerprintOf(copy)).toBe(base.fingerprint);
  });

  it('never reads breaks, so the data v5 upgrade leaves v3 invoices verifying', async () => {
    const base = must(casesV3[0]).invoice;
    expect(base.entries.every((e) => e.breaks.length === 0)).toBe(true);
    const copy = structuredClone(base);
    must(copy.entries[0]).breaks.push({
      start: '2026-10-20T10:10:00-07:00',
      stop: '2026-10-20T10:15:00-07:00',
    });
    expect(await fingerprintOf(copy)).toBe(base.fingerprint);
  });
});

describe('fingerprint v4 golden files (decision 0037)', () => {
  it.each(casesV4.map((c) => [c.name, c] as const))('%s: canonical form is unchanged', (_, c) => {
    expect(c.invoice.canonical_version).toBe(4);
    expect(canonicalFormV4(c.invoice)).toBe(c.canonical);
    expect(canonicalForm(c.invoice)).toBe(c.canonical);
  });

  it.each(casesV4.map((c) => [c.name, c] as const))(
    '%s: fingerprint is unchanged',
    async (_, c) => {
      expect(await sha256Hex(c.canonical)).toBe(c.fingerprint);
      expect(await verifyFingerprint(c.invoice)).toBe(true);
    },
  );

  it("is form v3 plus each entry's breaks", () => {
    const c = must(casesV4[0]);
    const v3 = JSON.parse(canonicalFormV3(c.invoice)) as { v: number; entries: object[] };
    const v4 = JSON.parse(c.canonical) as { v: number; entries: { breaks?: unknown }[] };
    expect(v4.v).toBe(4);
    const withoutBreaks = v4.entries.map((e) => {
      const copy = { ...e };
      delete copy.breaks;
      return copy;
    });
    expect(withoutBreaks).toEqual(v3.entries);
    expect(must(v4.entries[0]).breaks).toEqual([
      { start: '2026-10-20T10:10:00-07:00', stop: '2026-10-20T10:15:00-07:00' },
    ]);
  });

  it('changes when a break is added, moved or removed', async () => {
    const base = must(casesV4[0]).invoice;
    const edits: ((i: Invoice) => void)[] = [
      (i) => (must(i.entries[0]).breaks = []),
      (i) => (must(must(i.entries[0]).breaks[0]).stop = '2026-10-20T10:16:00-07:00'),
      (i) =>
        must(i.entries[1]).breaks.push({
          start: '2026-10-21T13:10:00-07:00',
          stop: '2026-10-21T13:12:00-07:00',
        }),
    ];
    for (const edit of edits) {
      const copy = structuredClone(base);
      edit(copy);
      expect(await fingerprintOf(copy)).not.toBe(base.fingerprint);
    }
  });
});

describe('fingerprint v5 golden files (decision 0039)', () => {
  it.each(casesV5.map((c) => [c.name, c] as const))('%s: canonical form is unchanged', (_, c) => {
    expect(c.invoice.canonical_version).toBe(5);
    expect(canonicalFormV5(c.invoice)).toBe(c.canonical);
    expect(canonicalForm(c.invoice)).toBe(c.canonical);
  });

  it.each(casesV5.map((c) => [c.name, c] as const))(
    '%s: fingerprint is unchanged',
    async (_, c) => {
      expect(await sha256Hex(c.canonical)).toBe(c.fingerprint);
      expect(await verifyFingerprint(c.invoice)).toBe(true);
    },
  );

  it('is form v4 plus billed flags, flat rows and unbilled hours', () => {
    const c = must(casesV5[0]);
    const v4 = JSON.parse(canonicalFormV4(c.invoice)) as Record<string, unknown> & {
      entries: { tasks: Record<string, unknown>[] }[];
    };
    const v5 = JSON.parse(c.canonical) as Record<string, unknown> & {
      entries: { tasks: Record<string, unknown>[] }[];
    };
    expect(v5['v']).toBe(5);
    expect(v5['unbilled_quarters']).toBe(10);
    expect(v5['flat_lines']).toEqual(c.invoice.flat_lines);
    expect(v5.entries.map((e) => e.tasks.map((t) => t['billed']))).toEqual([
      [false, true],
      [false],
      [true],
    ]);
    const stripped = v5.entries.map((e) => ({
      ...e,
      tasks: e.tasks.map((t) => {
        const copy = { ...t };
        delete copy['billed'];
        return copy;
      }),
    }));
    expect(stripped).toEqual(v4.entries);
  });

  it('a v4 invoice with no flat rows still verifies: v4 never reads them', async () => {
    const c = must(casesV4[0]);
    expect(c.invoice.flat_lines).toBeUndefined();
    expect(await verifyFingerprint(c.invoice)).toBe(true);
  });

  it('changes when a flat row, a billed flag or the unbilled hours change', async () => {
    const base = must(casesV5[0]).invoice;
    const edits: ((i: Invoice) => void)[] = [
      (i) => (must(i.flat_lines?.[0]).units_quarters = 11),
      (i) => (must(i.flat_lines?.[0]).cents_per_unit = 14400),
      (i) => (i.flat_lines = []),
      (i) => delete must(must(i.entries[0]).tasks[0]).billed,
      (i) => (i.unbilled_quarters = 9),
    ];
    for (const edit of edits) {
      const copy = structuredClone(base);
      edit(copy);
      expect(await fingerprintOf(copy)).not.toBe(base.fingerprint);
    }
  });
});

describe('fingerprint v6 golden files (decision 0043)', () => {
  it.each(casesV6.map((c) => [c.name, c] as const))('%s: canonical form is unchanged', (_, c) => {
    expect(c.invoice.canonical_version).toBe(6);
    expect(canonicalFormV6(c.invoice)).toBe(c.canonical);
    expect(canonicalForm(c.invoice)).toBe(c.canonical);
  });

  it.each(casesV6.map((c) => [c.name, c] as const))(
    '%s: fingerprint is unchanged',
    async (_, c) => {
      expect(await sha256Hex(c.canonical)).toBe(c.fingerprint);
      expect(await verifyFingerprint(c.invoice)).toBe(true);
    },
  );

  it("is form v5 plus each entry's fees and the fee rows", () => {
    const c = must(casesV6[0]);
    const v5 = JSON.parse(canonicalFormV5(c.invoice)) as Record<string, unknown> & {
      entries: Record<string, unknown>[];
    };
    const v6 = JSON.parse(c.canonical) as Record<string, unknown> & {
      entries: Record<string, unknown>[];
    };
    expect(v6['v']).toBe(6);
    expect(v6['fee_lines']).toEqual(c.invoice.fee_lines);
    expect(v6.entries.map((e) => e['fees'])).toEqual([
      { 'wednesday-dinner-service': 20000 },
      { 'full-moon-garden-party-event-support': 15000 },
      {},
    ]);
    const stripped = v6.entries.map((e) => {
      const copy = { ...e };
      delete copy['fees'];
      return copy;
    });
    expect(stripped).toEqual(v5.entries);
  });

  it('v5 invoices still verify: v5 never reads fees', async () => {
    const c = must(casesV5[0]);
    expect(c.invoice.fee_lines).toBeUndefined();
    expect(await verifyFingerprint(c.invoice)).toBe(true);
  });

  it("changes when an entry's fee or a fee row changes", async () => {
    const base = must(casesV6[0]).invoice;
    const edits: ((i: Invoice) => void)[] = [
      (i) => (must(i.entries[1]).fees = { 'full-moon-garden-party-event-support': 20000 }),
      (i) => (must(i.fee_lines?.[0]).amount_cents = 19000),
      (i) => (must(i.fee_lines?.[0]).entries = 2),
      (i) => (i.fee_lines = []),
    ];
    for (const edit of edits) {
      const copy = structuredClone(base);
      edit(copy);
      expect(await fingerprintOf(copy)).not.toBe(base.fingerprint);
    }
  });
});

describe('fingerprint v7 golden files (decision 0045)', () => {
  it.each(casesV7.map((c) => [c.name, c] as const))('%s: canonical form is unchanged', (_, c) => {
    expect(c.invoice.canonical_version).toBe(7);
    expect(canonicalFormV7(c.invoice)).toBe(c.canonical);
    expect(canonicalForm(c.invoice)).toBe(c.canonical);
  });

  it.each(casesV7.map((c) => [c.name, c] as const))(
    '%s: fingerprint is unchanged',
    async (_, c) => {
      expect(await sha256Hex(c.canonical)).toBe(c.fingerprint);
      expect(await verifyFingerprint(c.invoice)).toBe(true);
    },
  );

  it("is form v6 plus each entry's trip, the trip rows and the gas rows", () => {
    const c = must(casesV7[0]);
    type Form = Record<string, unknown> & { entries: Record<string, unknown>[] };
    const v6 = JSON.parse(canonicalFormV6(c.invoice)) as Form;
    const v7 = JSON.parse(c.canonical) as Form;
    expect(v7['v']).toBe(7);
    expect(v7['trip_lines']).toEqual(c.invoice.trip_lines);
    expect(v7['gas_lines']).toEqual(c.invoice.gas_lines);
    expect(v7.entries.map((e) => e['trip'])).toEqual([
      { task_id: 'transportation-service', fee_cents: 4000, gas_cents: 2000 },
      null,
      { task_id: 'transportation-service', fee_cents: 6000, gas_cents: 4000 },
      { task_id: 'transportation-service', fee_cents: 2000, gas_cents: 0 },
    ]);
    const stripped: Record<string, unknown> = {
      ...v7,
      v: 6,
      entries: v7.entries.map((e) => {
        const copy = { ...e };
        delete copy['trip'];
        return copy;
      }),
    };
    delete stripped['trip_lines'];
    delete stripped['gas_lines'];
    expect(stripped).toEqual(v6);
  });

  it('v6 invoices still verify: v6 never reads trips', async () => {
    const c = must(casesV6[0]);
    expect(c.invoice.trip_lines).toBeUndefined();
    expect(await verifyFingerprint(c.invoice)).toBe(true);
  });

  it('changes when a trip row or the gas row changes', async () => {
    const base = must(casesV7[0]).invoice;
    const edits: ((i: Invoice) => void)[] = [
      (i) => (must(i.trip_lines?.[0]).trips = 2),
      (i) => (must(i.trip_lines?.[1]).to_miles = 59),
      (i) => (must(i.trip_lines?.[2]).fee_cents = 6100),
      (i) => (must(i.gas_lines?.[0]).amount_cents = 4000),
      (i) => (i.gas_lines = []),
      (i) =>
        (must(i.entries[0]).trip = {
          task_id: 'transportation-service',
          fee_cents: 2000,
          gas_cents: 0,
        }),
      (i) => delete must(i.entries[0]).trip,
    ];
    for (const edit of edits) {
      const copy = structuredClone(base);
      edit(copy);
      expect(await fingerprintOf(copy)).not.toBe(base.fingerprint);
    }
  });
});

describe('fingerprint v8 golden files (decision 0049)', () => {
  it.each(casesV8.map((c) => [c.name, c] as const))('%s: canonical form is unchanged', (_, c) => {
    expect(c.invoice.canonical_version).toBe(8);
    expect(canonicalFormV8(c.invoice)).toBe(c.canonical);
    expect(canonicalForm(c.invoice)).toBe(c.canonical);
  });

  it.each(casesV8.map((c) => [c.name, c] as const))(
    '%s: fingerprint is unchanged',
    async (_, c) => {
      expect(await sha256Hex(c.canonical)).toBe(c.fingerprint);
      expect(await verifyFingerprint(c.invoice)).toBe(true);
    },
  );

  it("is form v7 plus each task share's codes and each trip's gas GL account", () => {
    type Share = Record<string, unknown>;
    type Entry = Record<string, unknown> & { tasks: Share[]; trip: Share | null };
    type Form = Record<string, unknown> & { entries: Entry[] };
    for (const c of casesV8) {
      const v7 = JSON.parse(canonicalFormV7(c.invoice)) as Form;
      const v8 = JSON.parse(c.canonical) as Form;
      expect(v8['v']).toBe(8);
      const without = (o: Share, ...keys: string[]) =>
        Object.fromEntries(Object.entries(o).filter(([k]) => !keys.includes(k)));
      const stripped = {
        ...v8,
        v: 7,
        entries: v8.entries.map((e) => ({
          ...e,
          tasks: e.tasks.map((t) => without(t, 'gl_account', 'class')),
          trip: e.trip && without(e.trip, 'gas_gl_account'),
        })),
      };
      expect(stripped).toEqual(v7);
      for (const e of v8.entries) {
        for (const t of e.tasks) {
          expect(t).toHaveProperty('gl_account');
          expect(t).toHaveProperty('class');
        }
        if (e.trip) expect(e.trip).toHaveProperty('gas_gl_account');
      }
    }
  });

  it('covers a blank code, a coded share and trip gas', () => {
    const shares = casesV8.flatMap((c) => c.invoice.entries.flatMap((e) => e.tasks));
    expect(shares.some((t) => t.gl_account === null)).toBe(true);
    expect(shares.some((t) => t.class === null)).toBe(true);
    expect(shares.some((t) => t.gl_account && t.class)).toBe(true);
    const trips = casesV8.flatMap((c) => c.invoice.entries.map((e) => e.trip));
    expect(trips.some((t) => t?.gas_gl_account === 'Fuel - transportation service')).toBe(true);
  });

  it('v7 invoices still verify: v7 never reads codes', async () => {
    const c = must(casesV7[0]);
    expect(must(c.invoice.entries[0]).tasks[0]).not.toHaveProperty('gl_account');
    expect(await verifyFingerprint(c.invoice)).toBe(true);
    // Codes added to a v7 record change nothing it seals.
    const coded = structuredClone(c.invoice);
    must(must(coded.entries[0]).tasks[0]).gl_account = 'Salaries';
    expect(await verifyFingerprint(coded)).toBe(true);
  });

  it('changes when a code changes', async () => {
    const base = must(casesV8[0]).invoice;
    const edits: ((i: Invoice) => void)[] = [
      (i) => (must(must(i.entries[0]).tasks[0]).gl_account = 'Salaries'),
      (i) => (must(must(i.entries[0]).tasks[0]).class = null),
    ];
    for (const edit of edits) {
      const copy = structuredClone(base);
      edit(copy);
      expect(await fingerprintOf(copy)).not.toBe(base.fingerprint);
    }
  });
});
