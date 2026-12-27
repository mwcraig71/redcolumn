import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Assembly, Markup } from '@nb/markup';
import type { Scale } from '@nb/measure';
import { assemblyProblems, markupQuantities } from '../assemblies/quantities';
import type { CellContext } from '../columns/listColumns';
import { bridgeElementsPack, bridgeQuantitiesPack } from './bridgePacks.ts';
import { parseTradePack, tradePackToJson } from './pack.ts';

/** One PDF point is one foot. */
const FEET: Scale = { metersPerPoint: 0.3048, unit: 'ft', feetInches: false, precision: 2, label: 'test' };

// Read back from the file, so what is tested is what someone adds.
const packs = [bridgeQuantitiesPack(), bridgeElementsPack()].map((p) => parseTradePack(tradePackToJson(p)));
const assemblies = packs.flatMap((p) => p.estimating.assemblies);
const templates = packs.flatMap((p) => p.estimating.templates);
const ctx = (list: Assembly[]): CellContext => ({ scaleOf: () => FEET, sheets: {}, statuses: [], columns: [], assemblies: list });

/** Drawn with the template's tool: a 100 ft line, a 100 x 40 ft area (4,000 sf), or 6 counted. */
const POINTS: Record<string, [number, number][]> = {
  length: [[0, 0], [100, 0]],
  polylength: [[0, 0], [60, 0], [100, 0]],
  area: [[0, 0], [100, 0], [100, 40], [0, 40]],
  count: [[0, 0], [1, 0], [2, 0], [3, 0], [4, 0], [5, 0]],
};

function takeoff(name: string, extra: Partial<Markup> = {}): Record<string, number> {
  const a = assemblies.find((x) => x.name === name);
  const t = templates.find((x) => x.assemblyId === a?.id);
  assert.ok(a && t, `${name} has an assembly and a template`);
  const m = { id: 'm', type: t.tool, pageIndex: 0, points: POINTS[t.tool], style: t.preset.style, status: 'none', author: 'me', createdAt: 0, modifiedAt: 0, assemblyId: a.id, ...extra } as Markup;
  const q = markupQuantities(m, [a], ctx([a]))!;
  return Object.fromEntries(q.items.map((r) => {
    assert.equal(r.error, undefined, `${name}: ${r.item.name}`);
    // Neat quantities: no waste, no rounding.
    assert.equal(r.rounded, r.base, `${name}: ${r.item.name}`);
    return [`${r.item.name} ${r.item.unit}`, r.base!];
  }));
}

function check(name: string, expected: Record<string, number>, extra: Partial<Markup> = {}) {
  const got = takeoff(name, extra);
  assert.deepEqual(Object.keys(got), Object.keys(expected), name);
  for (const [k, v] of Object.entries(expected)) assert.ok(Math.abs(got[k]! - v) <= Math.abs(v) * 1e-5 + 1e-6, `${name}: ${k} is ${got[k]}, expected ${v}`);
}

test('contract quantities match hand calculations', () => {
  // 4,000 sf x 8.5/12 ft = 2,833.333 cf = 104.93827 CY; +5% haunch; 250 lb/CY on the deck alone.
  check('Bridge deck concrete', { 'Deck concrete CY': 110.185185, 'Reinforcing steel, coated LB': 26234.5679 });
  check('Bridge deck grooving', { 'Deck grooving SY': 444.444444 });
  // 4,000 x 0.125 ft = 500 cf.
  check('Bridge deck concrete overlay', { 'Deck surface preparation SY': 444.444444, 'Overlay concrete, furnish CY': 18.518519, 'Overlay concrete, place SY': 444.444444 });
  // 4,000 x 0.25 ft x 145 lb = 145,000 lb.
  check('Bridge deck membrane and asphalt', { 'Waterproofing membrane SY': 444.444444, 'Asphalt concrete TON': 72.5 });
  check('Bridge prestressed concrete girder', { 'Prestressed concrete girder LF': 500 }, { assemblyInputs: { 'Girder Lines': 5 } });
  // 100 ft x 250 lb x 1.1; 100 x 14 sf; 101 rows of 3 studs.
  check('Bridge steel girder', { 'Structural steel LB': 27500, 'Steel coating SF': 1400, 'Shear studs EA': 303 });
  check('Bridge steel girder', { 'Structural steel LB': 27500, 'Steel coating SF': 1400, 'Shear studs EA': 0 }, { assemblyInputs: { 'Stud Spacing': 0 } });
  check('Bridge steel cross-frame or diaphragm', { 'Structural steel LB': 2100 });
  check('Bridge bearing', { 'Bearings EA': 6 });
  check('Bridge concrete barrier or parapet', { 'Concrete barrier LF': 100, 'Barrier concrete (information) CY': 11.111111, 'Barrier reinforcing (information) LB': 2500 });
  check('Bridge metal railing', { 'Metal railing LF': 100 });
  check('Bridge expansion joint', { 'Expansion joint LF': 101 }, { assemblyInputs: { Upturn: 0.5 } });
  // 4,000 cf = 148.148 CY at 150 lb.
  check('Bridge approach slab', { 'Approach slab SY': 444.444444, 'Approach slab concrete CY': 148.148148, 'Reinforcing steel LB': 22222.2222 });
  // 100 x 10 x 3 = 3,000 cf; with a drawn height of 12 ft, 3,600 cf.
  check('Bridge abutment, wing wall or pier wall', { 'Substructure concrete CY': 111.111111, 'Reinforcing steel LB': 13888.8889 });
  check('Bridge abutment, wing wall or pier wall', { 'Substructure concrete CY': 133.333333, 'Reinforcing steel LB': 16666.6667 }, { depth: 12 * 0.3048 });
  // 100 x 4 x 4 = 1,600 cf at 200 lb/CY.
  check('Bridge pier or bent cap', { 'Substructure concrete CY': 59.259259, 'Reinforcing steel LB': 11851.8519 });
  // 6 x pi x 2^2 x 20 = 1,507.9645 cf at 250 lb/CY.
  check('Bridge round column', { 'Substructure concrete CY': 55.850536, 'Reinforcing steel LB': 13962.634 });
  // Footing 12,000 cf; pit 103 x 43 x 6 = 26,574 cf; backfill 14,574 cf.
  check('Bridge footing or pile cap', { 'Substructure concrete CY': 444.444444, 'Reinforcing steel LB': 55555.5556, 'Structure excavation CY': 984.222222, 'Structure backfill CY': 539.777778 });
  // 6 shafts x 50 ft x pi x 2^2 = 3,769.911 cf.
  check('Bridge drilled shaft', { 'Drilled shaft in soil LF': 240, 'Drilled shaft in rock LF': 60, 'CSL tubes LF': 1200, 'Shaft concrete (information) CY': 139.62634 });
  check('Bridge driven pile', { 'Piles, furnish and drive LF': 360, 'Piles EA': 6, 'Pile points EA': 6 });
  check('Bridge driven pile', { 'Piles, furnish and drive LF': 360, 'Piles EA': 6, 'Pile points EA': 0 }, { assemblyInputs: { 'Pile Points': 0 } });
  // 8,000 cf = 296.2963 CY x 1.5.
  check('Bridge riprap slope protection', { 'Riprap TON': 444.444444, 'Geotextile SY': 444.444444 });
  check('Bridge MSE wall', { 'MSE wall SF': 2000, 'Wall coping LF': 100 });
  check('Bridge removal', { 'Removal of existing bridge SF': 4000 });
  check('Bridge concrete spall repair', { 'Concrete repair, area SF': 4000, 'Concrete repair, volume CF': 1333.333333 });
  check('Bridge crack repair', { 'Crack repair LF': 100 });
});

test('elements give their area, length or count, times the lines where they repeat', () => {
  const measured = { SF: 4000, LF: 100, EA: 6 } as Record<string, number>;
  for (const a of packs[1]!.estimating.assemblies) {
    const [item] = a.items;
    assert.equal(a.name, `Element ${item!.name}`);
    const expected = item!.name.startsWith('515 ') ? 1400 : measured[item!.unit]!;
    check(a.name, { [`${item!.name} ${item!.unit}`]: expected });
    if (a.variables.some((v) => v.name === 'Lines')) check(a.name, { [`${item!.name} ${item!.unit}`]: expected * 4 }, { assemblyInputs: { Lines: 4 } });
  }
});

test('every formula reads, and names and ids do not collide', () => {
  for (const a of assemblies) assert.deepEqual([...assemblyProblems(a, assemblies, [])], [], a.name);
  for (const list of [assemblies, templates]) {
    assert.equal(new Set(list.map((x) => x.id)).size, list.length);
    assert.equal(new Set(list.map((x) => x.name.toLowerCase())).size, list.length);
  }
  assert.equal(templates.length, assemblies.length);
  for (const p of packs) {
    assert.equal(p.units, 'imperial');
    assert.ok(p.estimating.assemblies.every((a) => a.items.every((i) => i.unitCost === undefined)));
  }
});
