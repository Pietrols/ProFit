import { NUTRIENTS, type MealEntry, type NutrientKey, type Nutrients } from './model';

export type Portion = Nutrients & { quantity: number };
export type DayTotals = {
  amounts: Record<NutrientKey, number>;
  // Nutrients that at least one food did not list. Their totals are a minimum.
  incomplete: NutrientKey[];
};

export function dayTotals(entries: readonly Portion[]): DayTotals {
  const amounts = Object.fromEntries(NUTRIENTS.map(({ key }) => [key, 0])) as DayTotals['amounts'];
  const incomplete = new Set<NutrientKey>();
  for (const entry of entries)
    for (const { key } of NUTRIENTS) {
      const value = entry[key];
      if (value === null) incomplete.add(key);
      else amounts[key] += value * entry.quantity;
    }
  return { amounts, incomplete: [...incomplete] };
}

export type DayStatus = 'none' | 'inProgress' | 'onTarget' | 'close' | 'wellOff';
const ON_TARGET = 0.1;
const CLOSE = 0.2;

// Being under target says nothing until the day is over, so today is only "in progress".
export function dayStatus(
  kcal: number,
  logged: boolean,
  target: number | null,
  finished: boolean,
): DayStatus {
  if (!logged || target === null || target <= 0) return 'none';
  const off = (kcal - target) / target;
  if (Math.abs(off) <= ON_TARGET + 1e-9) return 'onTarget';
  if (off < 0 && !finished) return 'inProgress';
  return Math.abs(off) <= CLOSE + 1e-9 ? 'close' : 'wellOff';
}

export const STATUS_WORDS: Record<DayStatus, string> = {
  none: 'Nothing to compare yet',
  inProgress: 'Day in progress',
  onTarget: 'On target',
  close: 'Close to target',
  wellOff: 'Away from target',
};

export function remainingText(kcal: number, target: number): string {
  const left = Math.round(target - kcal);
  if (left === 0) return 'Exactly on target';
  return left > 0 ? `${left} kcal left` : `${-left} kcal over`;
}

export const groupByMeal = (entries: readonly MealEntry[]) => {
  const groups = new Map<MealEntry['meal'], MealEntry[]>();
  for (const entry of entries) groups.set(entry.meal, [...(groups.get(entry.meal) ?? []), entry]);
  return groups;
};
export const showAmount = (value: number) =>
  String(value >= 100 ? Math.round(value) : Math.round(value * 10) / 10);
