# Phase 10: AI coach

**Done when:** a coach plan uses only library exercises, applies only after approval, and the app runs
with the coach off.

## Provider

One adapter speaks the "chat completions" format that Groq, DeepSeek, Google Gemini, OpenAI,
OpenRouter and a self-hosted Ollama all accept. It uses Node's own `fetch`, so there is no SDK to
approve, and switching provider is three environment values. With none set, the coach is off for
everyone and the app says so. Prices compared in D72.

## Rules the code enforces, not just the prompt

| Rule | Where |
|---|---|
| Nothing is sent before the user turns the coach on, after reading what is shared | server refuses |
| Every plan exercise must exist in the library | checked against the bundled id list |
| The coach never sets a weight | the schema has no field for it; the app's progression does that |
| Changes only touch the user's own active plan | ids checked against their data |
| Nothing is applied without a tap | the server only returns proposals, the phone saves |
| A daily limit per person | counted in the database before the call |
| Model output is untrusted | Zod, then one retry with the problems listed, then a plain error |

## API (all behind sign-in)

```
GET  /coach/status      available, on or off, requests left today
POST /coach/ask         question and recent turns -> answer
POST /coach/plan        what the person wants -> a plan proposal
POST /coach/review      declined ideas -> up to five changes, each with its reason
POST /coach/estimate    food text -> nutrients for one serving
POST /coach/checkin     daily or weekly -> a short message
```

## What the coach sees

Goal, experience, training place, days per week, limits the user wrote, age in years, the active
plan, the last four weeks of workouts, average calories and protein of the last week, and the body
weight trend. Not the name, email, photos, notes or anyone else's data.

## On the phone

Chat (kept on the phone only), plan proposal shown with the same view as a shared plan, review cards
with Apply and No thanks, an Estimate button when adding food, and a check-in on Home. Declined ideas
are remembered and sent along so they are not proposed again.
