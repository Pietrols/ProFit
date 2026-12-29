import { useEffect, useState } from 'react';
import { jsonSetting } from '@/lib/storage/jsonSetting';
import { kvStore } from '@/lib/storage/local';
import { DEFAULT_SETUP, validatePlateSetup, type PlateSetup, type PlateUnit } from './plates';

// The bar and plates belong to the gym, not to an account, so they stay on this phone.
const setups = jsonSetting(
  kvStore,
  'profit.plates',
  DEFAULT_SETUP,
  (value): value is Record<PlateUnit, PlateSetup> =>
    typeof value === 'object' &&
    value !== null &&
    (['kg', 'lb'] as const).every(
      (unit) =>
        validatePlateSetup((value as Record<string, unknown>)[unit]) === null &&
        (value as Record<PlateUnit, PlateSetup>)[unit].unit === unit,
    ),
);

export function usePlateSetup(unit: PlateUnit) {
  const [all, setAll] = useState<Record<PlateUnit, PlateSetup> | null>(null);
  useEffect(() => {
    let current = true;
    void setups.read().then(
      (value) => current && setAll(value),
      () => current && setAll(DEFAULT_SETUP),
    );
    return () => {
      current = false;
    };
  }, []);
  return {
    setup: all?.[unit] ?? null,
    async save(setup: PlateSetup) {
      const next = { ...(all ?? DEFAULT_SETUP), [unit]: setup };
      await setups.write(next);
      setAll(next);
    },
  };
}
