# Phase 9: Community

**Done when:** a second account finds a shared plan, copies it, and the copy stays unchanged when the
author edits.

Online only. Nothing here goes through the sync engine or is stored on the phone.

## Privacy

- Every profile starts private. A private person cannot be found, opened, followed or listed.
- Sharing needs a public profile, and the app asks before making it public.
- Going private hides every share at once. Copies other people made are theirs and stay.
- A shared plan never includes target weights, logs, body weight, meals or email.
- The share screen shows exactly what will be public before it is sent.

## The model (backend only)

| Table | Fields |
|---|---|
| `community_profiles` | user, isPublic (default false), showGoal, bio (160), photoId |
| `shares` | id (made on the phone, so a retry never posts twice), author, kind (`plan`, `workout`), title, note (280), content, createdAt |
| `share_media` | share, media id: photos a share makes readable |
| `share_likes`, `follows` | one row per pair |

`content` is a self-contained bundle: days, exercises, and any custom exercises they need. A single
workout is a bundle with one day. It is a frozen snapshot: editing the plan never changes a share.

## API (all behind sign-in)

```
GET/PUT  /community/profile            my own public profile
GET      /community/people/:id         a public person and their shares
PUT/DEL  /community/people/:id/follow
GET      /community/feed               scope=everyone|following, q, kind, cursor
POST     /community/shares             GET, DELETE /community/shares/:id
PUT/DEL  /community/shares/:id/like
GET      /media/:id                    now also readable through a visible share or public profile
```

## Pure functions (tested)

```
toBundle(plan, days, exercises, custom exercises): built-in ids stay, custom ones become refs
fromBundle(bundle, new ids): plan, day, exercise and custom exercise rows, all with fresh ids
```

## Not in this phase

Comments, groups, leaderboards, and moderation tools (SPEC section 5).

## Summary, 29 December 2026

Built as planned. The done-when check ran against the real backend, PostgreSQL and web export with two
accounts in separate browsers: James shared a plan, Mary found, liked and copied it, James stopped
sharing, the share disappeared and Mary's copy stayed. Privacy, photo access, paging, limits and
retries are covered in `community.test.ts`. Decisions: D69 to D71.

**Needs a real phone:** choosing a profile photo and copying a custom exercise that has a photo.
