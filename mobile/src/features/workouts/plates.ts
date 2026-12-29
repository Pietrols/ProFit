import { kgToLb, lbToKg } from '../weight/units';

// Which plates go on each side of the bar. Works in whole hundredths of a kilogram so 1.25 + 2.5
// never drifts, and tries exact combinations, because taking the biggest plate first misses some
// totals when a gym has only a few of each size.

export type PlateUnit = 'kg' | 'lb';
export type PlateStock = { size: number; pairs: number };
export type PlateSetup = {
  unit: PlateUnit;
  bar: number;
  collars: number; // Weight of both collars together.
  plates: PlateStock[];
};
export type PlateResult = {
  perSide: PlateStock[]; // Largest first; pairs is how many go on each side.
  total: number;
  shortfall: number; // Target minus total, never negative: a heavier load is never offered.
};

const SCALE = 100;
const units = (value: number) => Math.round(value * SCALE);
const plain = (value: number) => value / SCALE;

export const DEFAULT_SETUP: Record<PlateUnit, PlateSetup> = {
  kg: {
    unit: 'kg',
    bar: 20,
    collars: 0,
    plates: [
      { size: 25, pairs: 2 },
      { size: 20, pairs: 2 },
      { size: 15, pairs: 1 },
      { size: 10, pairs: 2 },
      { size: 5, pairs: 2 },
      { size: 2.5, pairs: 2 },
      { size: 1.25, pairs: 1 },
    ],
  },
  lb: {
    unit: 'lb',
    bar: 45,
    collars: 0,
    plates: [
      { size: 45, pairs: 4 },
      { size: 35, pairs: 1 },
      { size: 25, pairs: 2 },
      { size: 10, pairs: 2 },
      { size: 5, pairs: 2 },
      { size: 2.5, pairs: 2 },
    ],
  },
};

const bounded = (value: unknown, max: number): value is number =>
  typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= max;

export function validatePlateSetup(value: unknown): string | null {
  if (typeof value !== 'object' || value === null) return 'Check the bar and plates.';
  const setup = value as PlateSetup;
  if (setup.unit !== 'kg' && setup.unit !== 'lb') return 'Choose kg or lb.';
  if (!bounded(setup.bar, 100) || !bounded(setup.collars, 20))
    return 'The bar can weigh up to 100 and the collars up to 20.';
  if (!Array.isArray(setup.plates) || setup.plates.length > 12)
    return 'Keep the list to 12 plate sizes.';
  const sizes = new Set<number>();
  for (const plate of setup.plates) {
    if (!bounded(plate?.size, 100) || units(plate.size) < 1)
      return 'Plates must weigh more than 0 and up to 100.';
    if (!Number.isInteger(plate.pairs) || plate.pairs < 0 || plate.pairs > 20)
      return 'Enter 0 to 20 pairs for each plate.';
    if (sizes.has(units(plate.size))) return 'List each plate size once.';
    sizes.add(units(plate.size));
  }
  return null;
}

// The heaviest load that does not exceed the target. A target below the empty bar returns the
// empty bar and `belowBar`, so the screen can explain that the bar alone is already heavier.
export function loadPlates(target: number, setup: PlateSetup): PlateResult & { belowBar: boolean } {
  const error = validatePlateSetup(setup);
  if (error) throw new Error(error);
  if (!bounded(target, 5000)) throw new Error('Enter a weight to load.');
  const empty = units(setup.bar) + units(setup.collars);
  if (units(target) < empty)
    return { perSide: [], total: plain(empty), shortfall: 0, belowBar: true };
  const capacity = Math.floor((units(target) - empty) / 2);
  const stock = setup.plates.filter((plate) => plate.pairs > 0).sort((a, b) => b.size - a.size);

  // reached.get(w) is the easiest way to put w on one side.
  let reached = new Map<number, number[]>([[0, stock.map(() => 0)]]);
  stock.forEach((plate, index) => {
    const size = units(plate.size);
    const next = new Map(reached);
    for (const [weight, counts] of reached)
      for (let count = 1; count <= plate.pairs; count += 1) {
        const sum = weight + size * count;
        if (sum > capacity) break;
        const candidate = counts.map((value, i) => (i === index ? count : value));
        const existing = next.get(sum);
        if (!existing || easierToLoad(candidate, existing)) next.set(sum, candidate);
      }
    reached = next;
  });
  const best = Math.max(...reached.keys());
  const counts = reached.get(best)!;
  const total = empty + best * 2;
  return {
    perSide: stock.flatMap((plate, index) =>
      counts[index] ? [{ size: plate.size, pairs: counts[index]! }] : [],
    ),
    total: plain(total),
    shortfall: plain(units(target) - total),
    belowBar: false,
  };
}
const plateCount = (counts: number[]) => counts.reduce((sum, count) => sum + count, 0);
// Fewer plates first. For the same number, the pairing with the bigger plate, as lifters load it.
function easierToLoad(a: number[], b: number[]): boolean {
  if (plateCount(a) !== plateCount(b)) return plateCount(a) < plateCount(b);
  const index = a.findIndex((count, i) => count !== b[i]);
  return index >= 0 && a[index]! > b[index]!;
}

// A log in kg can be loaded from lb plates and the other way round.
export function convertPlateWeight(value: number, from: PlateUnit, to: PlateUnit): number {
  if (from === to) return value;
  return from === 'kg' ? kgToLb(value) : lbToKg(value);
}

export function describePlates(result: PlateResult, unit: PlateUnit): string {
  if (!result.perSide.length) return 'Empty bar';
  const plates = result.perSide.map(({ size, pairs }) => (pairs > 1 ? `${pairs} x ${size}` : size));
  return `${plates.join(' + ')} ${unit} on each side`;
}
