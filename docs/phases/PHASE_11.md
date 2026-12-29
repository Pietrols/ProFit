# Phase 11: hardening and release

**Done when:** a release build is installed by testers from Google Play closed testing. That last part
needs Peter's Play Console, signing and testers, so this branch prepares everything up to it.

## Built here

| Part | How |
|---|---|
| Error reporting | The phone keeps an unexpected error, then sends its type, code location and app version to our own server log. No outside service, no user text |
| Crash-safe sync | Tests that stop the app at every point of a sync run and check nothing is lost or doubled |
| Data export | `GET /me/export`: everything we hold, as one JSON file plus photos, saved to a folder the user picks |
| Account deletion | `DELETE /me`: rows, photos and sessions on the server, then everything for that account on the phone. A web page explains it for people without the app |
| Report and block | Report a share, a person or a coach answer; block a person. Google Play asks for both before the app can be listed |
| Request limits | Sign-in attempts per address and requests per person, counted in memory |
| Photo clean-up | A daily script removes files and rows nothing points to |
| Privacy policy | Served by the backend at `/privacy`, linked from sign-in, You and the coach |
| Release checks | A production build stops if the server address is missing or developer sign-in is on |
| Server | Dockerfile, compose file with automatic HTTPS, nightly backup and a restore that is written down |

## Report and block

SPEC section 5 puts moderation tools in v2. Google Play's rules do not wait: an app with user content
needs reporting and blocking inside the app, and an app with AI answers needs a way to flag one. So the
smallest honest version comes forward, and the review queue stays in v2:

- `reports` keeps who reported, what, a reason and an optional note.
- `blocks` hides two people from each other everywhere: feed, profiles, shares and photos. It also ends
  follows both ways.
- Peter handles reports with a script on the server: list, hide a share, close.
- Community rules are shown, and accepted, when a profile is made public.

## Needs Peter

App name and package id (locked at the first Play upload), a support email, the AI provider, the
server and its domain, signing, the Play Console, testers, and the real-phone checks in
`docs/PHONE_TEST.md`.

## Summary, 29 December 2026

Everything in the table above is built, with no new dependency. Two accounts went through it in a browser
against the real backend and PostgreSQL: agree to the rules, share, report, block and unblock, save a copy,
delete the account, see its share disappear for the other person, and sign in again to an empty app. The
sync test stops the app at every database call, with the last request sent and not sent; it was checked by
planting two bugs, and it caught both. The built server ran in production mode without developer tools,
and the backup and restore scripts put deleted data back. Decisions: D76 to D80.

**Not tested:** the Docker images (they could not be downloaded here), the folder picker and photo export on
a phone, a crash report from a real crash, and every line of `docs/PHONE_TEST.md`.

**Not done, needs Peter:** 11.4 (name, package id, signing) and the closed test itself, so the phase's
done-when is not met yet. `docs/RELEASE.md` is the path to it.
