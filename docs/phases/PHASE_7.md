# Phase 7: Nutrition

**Done when:** log a day of meals, see totals against the target and the day's colour on the calendar.

## The model

| Collection (synced) | Fields |
|---|---|
| `usual_foods` | name, serving (free text such as "1 plate" or "100 g"), nutrients for one serving |
| `meal_entries` | date, meal (`breakfast`, `lunch`, `dinner`, `snack`), name, serving, quantity, nutrients for one serving, usualFoodId (nullable), source (`manual`, `usual`, `estimate`), loggedAt |
| `water_days` | date, millilitres; one row per user and day |

Nutrients: kcal (required), protein, carbs, fat, fibre in grams, sodium in milligrams (all optional).
A missing nutrient is unknown, not zero, and a total built on unknowns says so.
A meal entry keeps its own copy of the food, so editing or deleting a usual food never changes a
day that was already logged.

The profile gains `nutritionDepth` (`simple`, `standard`, `detailed`) and `calorieTarget` (nullable
override).

## Pure functions (tested)

```
calorieTarget(profile, latest weight, this year):
  manual target set -> use it
  under 18 -> no target (see D65)
  birth year, height or weight missing -> no target, and say which are missing
  Mifflin-St Jeor x activity factor from training days, then the goal's adjustment, then the floor

macroTargets(target, weight, goal): protein by body weight, fat 30 percent, carbs the rest
dayTotals(entries): sums, and which nutrients are incomplete
dayStatus(kcal, target, finished):
  no entries or no target -> none
  within 10 percent -> on target; within 20 -> close; otherwise well off
  a day still in progress is never called under target
```

## Screens

Food tab (day, totals, meals), add or edit a food, usual foods, calendar, nutrition settings.
Detailed depth adds water, fibre and sodium.

## Not in this phase

Estimating from a food name (Phase 10), photos, barcodes. No outside food database is bundled.

## Summary, 29 December 2026

Built as planned, plus "same as the day before" for a repeated meal. The done-when scenario was run
in the real web export: a manual target, a new food kept as usual, a second meal from usual foods,
the day total against the target, and the day marked on the calendar. The formula is checked by hand
in `targets.test.ts`. Decisions: D64 to D66.

**For Peter to check:** whether the 1200 kcal floor and the goal percentages suit the gym.
