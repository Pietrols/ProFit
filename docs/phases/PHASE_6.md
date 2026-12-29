# Phase 6: Progression, streaks, reminders

**Done when:** a full session suggests a heavier next target with its reason; a missed day breaks
only a real streak.

## The model

| Where | New fields |
|---|---|
| `plan_exercises` | `targetWeightKg` (nullable), `progression` (nullable JSON: `rule`, `step`, `repMin`, `repMax`) |
| session snapshot exercise | `targetWeightKg`, so a later plan edit never rewrites a workout |
| `habit_logs` (new, synced) | `date`, `targetIds`, `doneIds`; id derived from user and date |

Rules: `weight` adds a step of load when every set hits its reps. `range` climbs from `repMin` to
`repMax`, then adds a step of load and starts the range again. `time` adds seconds. No rule means
no suggestions. Reminder settings and dismissed suggestions stay on the phone.

## Pure functions (tested)

```
readExposure(exposure, rule):
  fewer finished sets than planned -> miss
  any set under its own target, or lighter than the planned load -> miss
  otherwise hit

suggestNext(plan exercise, exposures newest first):
  no rule, no target for the rule, or no exposures -> nothing
  ignore "easier today" sessions: they neither move you up nor count against you
  plan targets differ from the newest exposure's -> nothing (already applied, or edited by hand)
  hit  -> next target for the rule, with the numbers that earned it
  three misses in a row at the same target -> about 10 percent lighter
  miss -> repeat, saying which set fell short
  top of a rep range with no load to add -> say so, change nothing

trainingStreak(plan, days, completed dates, today, days per week):
  weekly plan -> walk back over planned training days; each needs a workout on its date
    today never breaks a streak until it is over
    the weekly schedule is only enforced from the day it last changed
  before that, and for cycle plans -> workouts chain while the gap stays within the allowance
  planned and recorded rest days never break it and never add to it
habitStreak(logs, today): consecutive finished days ending today or yesterday

planReminders(settings, state, now): the exact notifications for the next seven days
```

Seven days is deliberate. Every reason to cancel a reminder (training, logging a meal) happens in
the app, and opening the app plans the next seven days again. Someone who stops opening ProFit
stops hearing from it after a week.

## Screens

- Workout summary and Home: "Next time" card with the suggestion, its reason, Use this and Not now.
- Plan day editor: target weight, rule, step and rep range per exercise.
- Home: tick off habit exercises, streaks shown on the Progress tile.
- You > Reminders: a switch and time for each reminder, plus the alert status.

## Not in this phase

Charts (Phase 8), coach check-ins (Phase 10), push notifications from the server.

## Summary, 29 December 2026

Built as planned. The done-when scenario was run in the real web export: a full Push session with
every set on target suggested 62.5 kg after 60 kg with its reason, and Home moved on to Pull.
Streak rules are covered by calendar-day tests, including missed days, rest days, schedule changes
and month ends. Decisions: D61 to D63.

**Needs a real phone:** reminder delivery, tapping a reminder, and permission prompts. These are in
`docs/PHONE_TEST.md`.
