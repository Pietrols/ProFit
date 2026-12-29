# Phase 8: Progress and celebrations

**Done when:** charts render real logged data in each range; a PR shows its badge.

## Charts

Drawn with plain React Native views, so there is no chart library to approve or keep updated. Each
chart is one series in the teal "progress" colour with one axis. Tapping shows a value, the newest
value is always written out, and a screen reader hears a one-line summary.

| Chart | Form | Value |
|---|---|---|
| Body weight | line | each weigh-in |
| Strength | line, one exercise | best estimated 1RM a day; best reps or time when there is no load |
| Training volume | bars | kilograms lifted |
| Workouts | bars | days trained |
| Food | bars, one nutrient | average per logged day |

Ranges: week (7 days), month (30 days), 3 months (13 weeks), year (12 calendar months).

## Pure functions (tested)

```
buckets(range, today): day, week or month slots ending today
bars(buckets, daily values, sum or mean): null where nothing was logged, never zero
line(points, from, to): position by date, so gaps in time look like gaps
scale(values, from zero?): round axis ends (1, 2, 2.5 or 5 times a power of ten)
milestones(state): every badge reached, by total workouts, workout streak and habit streak
nextCelebration(reached, seen): the biggest unseen one; a first run marks old ones as seen
```

Which charts show, the range and the seen celebrations stay on the phone.

## Summary, 29 December 2026

Built as planned. The done-when check used the real web export with 60 seeded workouts, 40 weigh-ins
and 33 days of meals: every chart was viewed at week, month, 3 months and year, and both lifts showed
their record badge. The weigh-in screen moved to its own page. Decisions: D67, D68.
