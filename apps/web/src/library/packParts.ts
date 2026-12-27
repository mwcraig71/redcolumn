import { DEFAULT_STYLES, type Assembly, type MarkupStyle, type MarkupType, type TakeoffTemplate } from '@nb/markup';
import type { ToolChestItem } from '../workspace/profiles';

/** What the packs built in code (`seedPacks.ts`, `bridgePacks.ts`) are put together from. */

const slug = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

/** An assembly with ids from its name (and its items' names), under `prefix`. */
export function stable(prefix: string, a: Assembly): Assembly {
  const id = `${prefix}-${slug(a.name)}`;
  const used = new Set<string>();
  return {
    ...a,
    id,
    items: a.items.map((i) => {
      let itemId = `${id}-${slug(i.name)}`;
      for (let n = 2; used.has(itemId); n++) itemId = `${id}-${slug(i.name)}-${n}`;
      used.add(itemId);
      return { ...i, id: itemId };
    }),
  };
}

export const style = (type: MarkupType, stroke: string, fill: string | null = null): MarkupStyle => ({ ...DEFAULT_STYLES[type], stroke, ...(fill ? { fill, fillOpacity: 0.25 } : {}) });

export const tool = (type: MarkupType, label: string, s: MarkupStyle): ToolChestItem => ({ id: '', type, label, subject: label, style: s });

/** A template for `assembly`, measured with `tool` and drawn in `s`. */
export const template = (id: string, name: string, toolType: MarkupType, assembly: Assembly, s: MarkupStyle, layer: string): TakeoffTemplate => ({
  id,
  name,
  tool: toolType,
  preset: { subject: name, layer, style: s },
  assemblyId: assembly.id,
});

export const AUTHOR = 'redcolumn';
