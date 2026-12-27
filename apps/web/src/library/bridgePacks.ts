import type { Assembly, AssemblyItem, AssemblyVariable, MarkupType, TakeoffTemplate } from '@nb/markup';
import type { ToolChestItem } from '../workspace/profiles';
import type { TradePack } from './pack';
import { AUTHOR, stable, style, template, tool } from './packParts';

/**
 * Two bridge packs in US customary units, for sheets with a feet scale and areas in square feet:
 * contract quantities (CY, LB, LF, SY, TON, EA) and AASHTO element quantities (SF, LF, EA).
 *
 * Contract quantities are neat, as a DOT pays them: no waste and no rounding. Sizes, rates and
 * weights are placeholders to be replaced from the plans; there are no prices.
 */

type MeasureTool = Extract<MarkupType, 'length' | 'polylength' | 'area' | 'count'>;

interface Entry {
  name: string;
  /** What to measure, and what to watch for. */
  notes: string;
  measure: MeasureTool;
  layer: string;
  color: string;
  variables?: AssemblyVariable[];
  /** Name, unit, formula. */
  items: [string, string, string][];
}

const ft = (name: string, value: number): AssemblyVariable => ({ name, value, unit: 'ft' });
const inch = (name: string, value: number): AssemblyVariable => ({ name, value, unit: 'in' });
const num = (name: string, value: number, unit?: string): AssemblyVariable => ({ name, value, ...(unit ? { unit } : {}) });

/** Cubic feet as cubic yards. */
const cy = (cubicFeet: string) => `(${cubicFeet}) / 27`;
/** Reinforcing steel in pounds, from cubic feet of concrete and the Rebar Rate in lb per CY. */
const rebar = (cubicFeet: string) => `(${cubicFeet}) / 27 * [Rebar Rate]`;
const rebarRate = (value: number) => num('Rebar Rate', value, 'lb/CY');
/** The measurement's own depth when it has one, else the named variable. */
const heightOr = (name: string) => `IF([Depth] > 0, [Depth], [${name}])`;

const SUPER = 'Bridge superstructure';
const SUB = 'Bridge substructure';
const SITE = 'Bridge site work';
const REPAIR = 'Bridge repair';

const DECK = '[Area] * [Deck Thickness] / 12';
const SLAB = '[Area] * [Slab Thickness] / 12';
const WALL = `[Length] * ${heightOr('Wall Height')} * [Wall Thickness]`;
const CAP = '[Length] * [Cap Width] * [Cap Depth]';
const COLUMN = '[Count] * 0.785398 * [Column Diameter] ^ 2 * [Column Height]';
const FOOTING = '[Area] * [Footing Thickness]';
/** The footing's plan grown by the working space on every side; exact for a footing with four square corners. */
const PIT = '([Area] + [Perimeter] * [Working Space] + 4 * [Working Space] ^ 2) * [Excavation Depth]';

const QUANTITIES: Entry[] = [
  {
    name: 'Bridge deck concrete',
    notes: 'Measure the deck out to out with Area. Haunches are added as a percent of the deck concrete.',
    measure: 'area',
    layer: SUPER,
    color: '#475569',
    variables: [inch('Deck Thickness', 8.5), num('Haunch Allowance', 5, '%'), rebarRate(250)],
    items: [
      ['Deck concrete', 'CY', `${cy(DECK)} * (1 + [Haunch Allowance] / 100)`],
      ['Reinforcing steel, coated', 'LB', rebar(DECK)],
    ],
  },
  { name: 'Bridge deck grooving', notes: 'Measure the grooved area with Area, between the gutter lines.', measure: 'area', layer: SUPER, color: '#64748b', items: [['Deck grooving', 'SY', '[Area] / 9']] },
  {
    name: 'Bridge deck concrete overlay',
    notes: 'Measure curb to curb with Area. Thickness is the average overlay thickness.',
    measure: 'area',
    layer: SUPER,
    color: '#0f766e',
    variables: [inch('Overlay Thickness', 1.5)],
    items: [
      ['Deck surface preparation', 'SY', '[Area] / 9'],
      ['Overlay concrete, furnish', 'CY', cy('[Area] * [Overlay Thickness] / 12')],
      ['Overlay concrete, place', 'SY', '[Area] / 9'],
    ],
  },
  {
    name: 'Bridge deck membrane and asphalt',
    notes: 'Measure curb to curb with Area. Asphalt Density is lb per cubic foot in place.',
    measure: 'area',
    layer: SUPER,
    color: '#1f2937',
    variables: [inch('Asphalt Thickness', 3), num('Asphalt Density', 145, 'lb/cf')],
    items: [
      ['Waterproofing membrane', 'SY', '[Area] / 9'],
      ['Asphalt concrete', 'TON', '[Area] * [Asphalt Thickness] / 12 * [Asphalt Density] / 2000'],
    ],
  },
  {
    name: 'Bridge prestressed concrete girder',
    notes: 'Measure one girder line with Length on the framing plan. Set Girder Lines to take off identical lines at once.',
    measure: 'polylength',
    layer: SUPER,
    color: '#2563eb',
    variables: [num('Girder Lines', 1)],
    items: [['Prestressed concrete girder', 'LF', '[Length] * [Girder Lines]']],
  },
  {
    name: 'Bridge steel girder',
    notes: 'Measure one girder line with Length on the framing plan. Girder Weight is the average of webs and flanges; Detail Allowance adds stiffeners, splices and bolts. Set Stud Spacing to 0 for a girder without studs.',
    measure: 'polylength',
    layer: SUPER,
    color: '#1d4ed8',
    variables: [num('Girder Lines', 1), num('Girder Weight', 250, 'lb/ft'), num('Detail Allowance', 10, '%'), num('Paint Perimeter', 14, 'sf/ft'), num('Studs per Row', 3), inch('Stud Spacing', 12)],
    items: [
      ['Structural steel', 'LB', '[Length] * [Girder Lines] * [Girder Weight] * (1 + [Detail Allowance] / 100)'],
      ['Steel coating', 'SF', '[Length] * [Girder Lines] * [Paint Perimeter]'],
      ['Shear studs', 'EA', 'IF([Stud Spacing] > 0, (FLOOR([Length] * 12 / MAX([Stud Spacing], 0.001) + 0.000001) + 1) * [Studs per Row] * [Girder Lines], 0)'],
    ],
  },
  { name: 'Bridge steel cross-frame or diaphragm', notes: 'Count the cross-frames or diaphragms on the framing plan.', measure: 'count', layer: SUPER, color: '#3b82f6', variables: [num('Weight Each', 350, 'lb')], items: [['Structural steel', 'LB', '[Count] * [Weight Each]']] },
  { name: 'Bridge bearing', notes: 'Count the bearings on the framing or bearing plan.', measure: 'count', layer: SUPER, color: '#dc2626', items: [['Bearings', 'EA', '[Count]']] },
  {
    name: 'Bridge concrete barrier or parapet',
    notes: 'Measure each barrier with Length. The barrier is counted in LF; its concrete and steel are listed for information, since many DOTs include them in the LF price.',
    measure: 'polylength',
    layer: SUPER,
    color: '#d97706',
    variables: [num('Barrier Section', 3, 'sf'), num('Barrier Rebar', 25, 'lb/ft')],
    items: [
      ['Concrete barrier', 'LF', '[Length]'],
      ['Barrier concrete (information)', 'CY', cy('[Length] * [Barrier Section]')],
      ['Barrier reinforcing (information)', 'LB', '[Length] * [Barrier Rebar]'],
    ],
  },
  { name: 'Bridge metal railing', notes: 'Measure the railing with Length.', measure: 'polylength', layer: SUPER, color: '#b45309', items: [['Metal railing', 'LF', '[Length]']] },
  { name: 'Bridge expansion joint', notes: 'Measure along the joint with Length, on the skew. Upturn is the extra length at each end.', measure: 'length', layer: SUPER, color: '#c026d3', variables: [ft('Upturn', 0)], items: [['Expansion joint', 'LF', '[Length] + 2 * [Upturn]']] },
  {
    name: 'Bridge approach slab',
    notes: 'Measure the slab with Area.',
    measure: 'area',
    layer: SUPER,
    color: '#78716c',
    variables: [inch('Slab Thickness', 12), rebarRate(150)],
    items: [
      ['Approach slab', 'SY', '[Area] / 9'],
      ['Approach slab concrete', 'CY', cy(SLAB)],
      ['Reinforcing steel', 'LB', rebar(SLAB)],
    ],
  },
  {
    name: 'Bridge abutment, wing wall or pier wall',
    notes: 'Measure along the wall with Length; give it a depth for the height in feet, or Wall Height is used. Take the footing off separately.',
    measure: 'polylength',
    layer: SUB,
    color: '#7c3aed',
    variables: [ft('Wall Height', 10), ft('Wall Thickness', 3), rebarRate(125)],
    items: [
      ['Substructure concrete', 'CY', cy(WALL)],
      ['Reinforcing steel', 'LB', rebar(WALL)],
    ],
  },
  {
    name: 'Bridge pier or bent cap',
    notes: 'Measure along the cap with Length. For a tapered cap, use its average depth.',
    measure: 'length',
    layer: SUB,
    color: '#6d28d9',
    variables: [ft('Cap Width', 4), ft('Cap Depth', 4), rebarRate(200)],
    items: [
      ['Substructure concrete', 'CY', cy(CAP)],
      ['Reinforcing steel', 'LB', rebar(CAP)],
    ],
  },
  {
    name: 'Bridge round column',
    notes: 'Count the columns. Column Height is from the top of footing or shaft to the bottom of cap.',
    measure: 'count',
    layer: SUB,
    color: '#8b5cf6',
    variables: [ft('Column Diameter', 4), ft('Column Height', 20), rebarRate(250)],
    items: [
      ['Substructure concrete', 'CY', cy(COLUMN)],
      ['Reinforcing steel', 'LB', rebar(COLUMN)],
    ],
  },
  {
    name: 'Bridge footing or pile cap',
    notes: 'Measure the footing plan with Area. Excavation adds the working space on every side, with vertical faces; Excavation Depth is from existing ground to the bottom of footing. Backfill takes off the footing only, not the wall or column above it.',
    measure: 'area',
    layer: SUB,
    color: '#a855f7',
    variables: [ft('Footing Thickness', 3), rebarRate(125), ft('Working Space', 1.5), ft('Excavation Depth', 6)],
    items: [
      ['Substructure concrete', 'CY', cy(FOOTING)],
      ['Reinforcing steel', 'LB', rebar(FOOTING)],
      ['Structure excavation', 'CY', cy(PIT)],
      ['Structure backfill', 'CY', cy(`${PIT} - ${FOOTING}`)],
    ],
  },
  {
    name: 'Bridge drilled shaft',
    notes: 'Count the shafts. Lengths are per shaft. The concrete is listed for information, since shafts are usually paid by the foot.',
    measure: 'count',
    layer: SUB,
    color: '#0891b2',
    variables: [ft('Shaft Diameter', 4), ft('Length in Soil', 40), ft('Length in Rock', 10), num('CSL Tubes', 4)],
    items: [
      ['Drilled shaft in soil', 'LF', '[Count] * [Length in Soil]'],
      ['Drilled shaft in rock', 'LF', '[Count] * [Length in Rock]'],
      ['CSL tubes', 'LF', '[Count] * [CSL Tubes] * ([Length in Soil] + [Length in Rock])'],
      ['Shaft concrete (information)', 'CY', cy('[Count] * 0.785398 * [Shaft Diameter] ^ 2 * ([Length in Soil] + [Length in Rock])')],
    ],
  },
  {
    name: 'Bridge driven pile',
    notes: 'Count the piles. Pile Length is the estimated length of one pile, from cutoff to tip.',
    measure: 'count',
    layer: SUB,
    color: '#0e7490',
    variables: [ft('Pile Length', 60), { name: 'Pile Points', value: 1, type: 'boolean' }],
    items: [
      ['Piles, furnish and drive', 'LF', '[Count] * [Pile Length]'],
      ['Piles', 'EA', '[Count]'],
      ['Pile points', 'EA', '[Count] * IF([Pile Points], 1, 0)'],
    ],
  },
  {
    name: 'Bridge riprap slope protection',
    notes: 'Measure with Area. On a plan view, give the measurement its slope so the true area is used. Riprap Weight is tons per cubic yard in place.',
    measure: 'area',
    layer: SITE,
    color: '#a16207',
    variables: [inch('Riprap Thickness', 24), num('Riprap Weight', 1.5, 'ton/CY')],
    items: [
      ['Riprap', 'TON', `${cy('[Area] * [Riprap Thickness] / 12')} * [Riprap Weight]`],
      ['Geotextile', 'SY', '[Area] / 9'],
    ],
  },
  {
    name: 'Bridge MSE wall',
    notes: 'Measure along the wall with Length; give it a depth for the average height in feet, or Wall Height is used.',
    measure: 'polylength',
    layer: SITE,
    color: '#65a30d',
    variables: [ft('Wall Height', 20)],
    items: [
      ['MSE wall', 'SF', `[Length] * ${heightOr('Wall Height')}`],
      ['Wall coping', 'LF', '[Length]'],
    ],
  },
  { name: 'Bridge removal', notes: 'Measure the existing deck out to out with Area.', measure: 'area', layer: SITE, color: '#991b1b', items: [['Removal of existing bridge', 'SF', '[Area]']] },
  {
    name: 'Bridge concrete spall repair',
    notes: 'Measure each repair with Area, on its sawcut outline.',
    measure: 'area',
    layer: REPAIR,
    color: '#ef4444',
    variables: [inch('Repair Depth', 4)],
    items: [
      ['Concrete repair, area', 'SF', '[Area]'],
      ['Concrete repair, volume', 'CF', '[Area] * [Repair Depth] / 12'],
    ],
  },
  { name: 'Bridge crack repair', notes: 'Trace each crack with Polylength.', measure: 'polylength', layer: REPAIR, color: '#f97316', items: [['Crack repair', 'LF', '[Length]']] },
];

const LINES = [num('Lines', 1)];
const ALONG = 'Measure one line with Length. Set Lines to take off identical lines at once.';

/** An element with one quantity: its area, its length (times the Lines variable, where it has one) or its count. */
function element(no: number, name: string, measure: MeasureTool, color: string, notes: string, variables: AssemblyVariable[] = []): Entry {
  const label = `${no} ${name}`;
  const lines = variables.some((v) => v.name === 'Lines');
  const [unit, formula] = measure === 'area' ? ['SF', '[Area]'] : measure === 'count' ? ['EA', '[Count]'] : ['LF', lines ? '[Length] * [Lines]' : '[Length]'];
  return { name: `Element ${label}`, notes, measure, layer: 'Bridge elements', color, variables, items: [[label, unit!, formula!]] };
}

const DECK_NOTES = 'Measure out to out with Area.';
const COUNT_NOTES = 'Count each one.';
const JOINT_NOTES = 'Measure along the joint with Length, on the skew.';
const RAIL_NOTES = 'Measure each railing with Length and add them up.';

/** Numbers, names and units follow the AASHTO element list; the common elements, not all of them. */
const ELEMENTS: Entry[] = [
  element(12, 'Reinforced Concrete Deck', 'area', '#475569', DECK_NOTES),
  element(13, 'Prestressed Concrete Deck', 'area', '#64748b', DECK_NOTES),
  element(31, 'Timber Deck', 'area', '#92400e', DECK_NOTES),
  element(38, 'Reinforced Concrete Slab', 'area', '#334155', DECK_NOTES),
  element(510, 'Wearing Surfaces', 'area', '#1f2937', 'Measure the surfaced area with Area, usually curb to curb.'),
  element(321, 'Reinforced Concrete Approach Slab', 'area', '#78716c', 'Measure each approach slab with Area.'),
  element(104, 'Prestressed Concrete Closed Web/Box Girder', 'polylength', '#0284c7', ALONG, LINES),
  element(107, 'Steel Open Girder/Beam', 'polylength', '#1d4ed8', ALONG, LINES),
  element(109, 'Prestressed Concrete Open Girder/Beam', 'polylength', '#2563eb', ALONG, LINES),
  element(110, 'Reinforced Concrete Open Girder/Beam', 'polylength', '#3b82f6', ALONG, LINES),
  element(111, 'Timber Open Girder/Beam', 'polylength', '#b45309', ALONG, LINES),
  element(113, 'Steel Stringer', 'polylength', '#4f46e5', ALONG, LINES),
  element(120, 'Steel Truss', 'polylength', '#4338ca', ALONG, LINES),
  element(152, 'Steel Floor Beam', 'polylength', '#6366f1', ALONG, LINES),
  {
    ...element(515, 'Steel Protective Coating', 'polylength', '#059669', 'Measure one coated member line with Length. Coated Perimeter is the painted surface per foot of member. Measure it separately from the member itself.', [num('Lines', 1), num('Coated Perimeter', 14, 'sf/ft')]),
    items: [['515 Steel Protective Coating', 'SF', '[Length] * [Lines] * [Coated Perimeter]']],
  },
  element(161, 'Steel Pin and Pin & Hanger Assembly', 'count', '#be123c', COUNT_NOTES),
  element(162, 'Steel Gusset Plate', 'count', '#e11d48', COUNT_NOTES),
  element(300, 'Strip Seal Expansion Joint', 'length', '#c026d3', JOINT_NOTES),
  element(301, 'Pourable Joint Seal', 'length', '#d946ef', JOINT_NOTES),
  element(302, 'Compression Joint Seal', 'length', '#a21caf', JOINT_NOTES),
  element(303, 'Assembly Joint with Seal', 'length', '#86198f', JOINT_NOTES),
  element(304, 'Open Expansion Joint', 'length', '#db2777', JOINT_NOTES),
  element(305, 'Assembly Joint without Seal', 'length', '#9d174d', JOINT_NOTES),
  element(310, 'Elastomeric Bearing', 'count', '#dc2626', COUNT_NOTES),
  element(311, 'Movable Bearing', 'count', '#ef4444', COUNT_NOTES),
  element(313, 'Fixed Bearing', 'count', '#b91c1c', COUNT_NOTES),
  element(314, 'Pot Bearing', 'count', '#991b1b', COUNT_NOTES),
  element(330, 'Metal Bridge Railing', 'polylength', '#d97706', RAIL_NOTES),
  element(331, 'Reinforced Concrete Bridge Railing', 'polylength', '#f59e0b', RAIL_NOTES),
  element(202, 'Steel Column', 'count', '#7c3aed', COUNT_NOTES),
  element(205, 'Reinforced Concrete Column', 'count', '#8b5cf6', COUNT_NOTES),
  element(210, 'Reinforced Concrete Pier Wall', 'length', '#6d28d9', 'Measure along the wall with Length, on the skew.'),
  element(215, 'Reinforced Concrete Abutment', 'polylength', '#5b21b6', 'Measure along the abutment with Length, on the skew. Check whether your agency adds the wing walls.'),
  element(220, 'Reinforced Concrete Pile Cap/Footing', 'length', '#a855f7', 'Measure along the cap or footing with Length.'),
  element(225, 'Steel Pile', 'count', '#0e7490', COUNT_NOTES),
  element(226, 'Prestressed Concrete Pile', 'count', '#0891b2', COUNT_NOTES),
  element(228, 'Timber Pile', 'count', '#a16207', COUNT_NOTES),
  element(231, 'Steel Pier Cap', 'length', '#0f766e', 'Measure along the cap with Length.'),
  element(234, 'Reinforced Concrete Pier Cap', 'length', '#14b8a6', 'Measure along the cap with Length.'),
  element(235, 'Timber Pier Cap', 'length', '#854d0e', 'Measure along the cap with Length.'),
  element(240, 'Steel Culvert', 'length', '#4d7c0f', 'Measure along the barrel with Length. Set Lines to the number of barrels.', LINES),
  element(241, 'Reinforced Concrete Culvert', 'length', '#65a30d', 'Measure along the barrel with Length. Set Lines to the number of barrels.', LINES),
];

const FEET_NOTE = 'Needs a feet scale with areas in square feet.';

/** Each entry as an assembly, a template that measures it, and a matching tool. */
function build(prefix: string, entries: readonly Entry[]): { assemblies: Assembly[]; templates: TakeoffTemplate[]; tools: ToolChestItem[] } {
  const assemblies: Assembly[] = [];
  const templates: TakeoffTemplate[] = [];
  const tools: ToolChestItem[] = [];
  for (const e of entries) {
    const items = e.items.map(([name, unit, formula]): AssemblyItem => ({ id: '', name, unit, formula }));
    const assembly = stable(prefix, { id: '', name: e.name, description: `${e.notes} ${FEET_NOTE}`, variables: e.variables ?? [], items });
    const look = style(e.measure, e.color, e.measure === 'area' ? e.color : null);
    assemblies.push(assembly);
    templates.push(template(assembly.id.replace(prefix, `${prefix}-tpl`), e.name, e.measure, assembly, look, e.layer));
    tools.push({ ...tool(e.measure, e.name, look), layer: e.layer });
  }
  return { assemblies, templates, tools };
}

export function bridgeQuantitiesPack(): TradePack {
  const { assemblies, templates, tools } = build('rc-bridge-us', QUANTITIES);
  return {
    name: 'Bridge quantities (US units)',
    trade: 'Bridges',
    description:
      'Bridge contract quantities in US units: deck, girders, bearings, barrier, joints, approach slabs, abutments, caps, columns, footings, shafts, piles, riprap, MSE wall, removal and repairs, in CY, LB, LF, SF, SY, TON and EA. Use it on sheets with a feet scale and areas in square feet. Quantities are neat, with no waste or prices. Sizes, rebar rates and steel weights are placeholders: set them from the plans.',
    author: AUTHOR,
    units: 'imperial',
    tags: ['bridge', 'deck', 'girder', 'substructure', 'DOT', 'highway', 'US units'],
    estimating: { assemblies, items: [], productLists: [], templates },
    toolSets: [{ id: '', name: 'Bridge quantities (US)', collapsed: false, view: 'detail', items: tools }],
    standards: [],
  };
}

export function bridgeElementsPack(): TradePack {
  const { assemblies, templates, tools } = build('rc-bridge-element', ELEMENTS);
  return {
    name: 'Bridge inspection elements (US units)',
    trade: 'Bridges',
    description:
      'Total quantities for the common AASHTO bridge elements in SF, LF and EA, by element number: decks, girders, joints, bearings, railings, columns, abutments, caps, piles and culverts. Use it on sheets with a feet scale and areas in square feet. It gives the total quantity only, not condition states. Check how your agency measures each element.',
    author: AUTHOR,
    units: 'imperial',
    tags: ['bridge', 'inspection', 'element', 'AASHTO', 'NBE', 'US units'],
    estimating: { assemblies, items: [], productLists: [], templates },
    toolSets: [{ id: '', name: 'Bridge elements (US)', collapsed: false, view: 'detail', items: tools }],
    standards: [],
  };
}
