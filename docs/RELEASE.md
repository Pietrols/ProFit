# Release checklist for Google Play closed testing

Do it in this order: earlier steps are cheap to change, later ones are not. Google's rules were checked
on 29 December 2026 and change often, so trust the Play Console over this page.

## 1. Decide (Peter)

- [ ] **Name and package id.** The code has `ProFit` and `com.quanticengineering.profit`. The package id
  can never change after the first upload.
- [ ] **Account type.** Google tells developers of health apps to register as an **organisation**, and its
  health category page counts health and fitness apps. An organisation account needs a D-U-N-S number for
  the company, which can take a while: check this first. A **personal** account made after 13 November
  2023 needs a closed test with at least 12 testers opted in for 14 days in a row before the app can go
  public. Invite 15 or more, because someone always leaves.
- [ ] **Support email.** Shown publicly on the privacy page and in the store.
- [ ] **AI coach:** which provider, or launch without one (D72).
- [ ] **Read the privacy policy** (`backend/src/pages/privacy.ts`). It is written to match the code. It is
  not legal advice, and it makes promises in your name: 30 days of backups, an answer within 30 days,
  nobody under 13.
- [ ] **Read the community rules** (`mobile/src/features/community/rules.ts`) and decide who looks at
  reports, and how often.

## 2. Server

- [ ] Follow `docs/DEPLOY.md`: domain, HTTPS, backups, and one practice restore.

## 3. Phone

- [ ] Go through `docs/PHONE_TEST.md` on a preview build. Fix what fails before going on.

## 4. Build

- [ ] In the Expo dashboard, set these for the **production** environment. The build stops and says why
  if one is wrong:
  `EXPO_PUBLIC_API_URL` (https address of the server), `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID`.
- [ ] `cd mobile && eas build --platform android --profile production`. Let Expo create and keep the
  upload key, then download a copy with `eas credentials` and store it somewhere safe.
- [ ] After the first upload, copy the **app signing** SHA-1 from the Play Console (App integrity) into the
  Android client in Google Cloud. Google signs the app again with its own key, so without this step sign-in
  works in your builds and fails for every tester.

## 5. Play Console

- [ ] Create the app and fill in the listing from `docs/STORE_LISTING.md`.
- [ ] App content: privacy policy `https://YOUR_DOMAIN/privacy`, account deletion
  `https://YOUR_DOMAIN/delete-account`, Data safety, Health apps declaration, content rating (users
  share content, there is an AI), target age 13 and over, no ads.
- [ ] App access: reviewers need a way in. Give them a Google test account.
- [ ] Upload: `eas submit --platform android --profile production`, after giving Expo a Google service
  account key. It goes to closed testing as a draft, so nothing reaches testers until you release it.
- [ ] Add testers and send the opt-in link.

## 6. While testing

- [ ] Every day: `docker compose logs api | grep 'app error'` and the moderation list.
- [ ] Look at Android vitals in the Play Console: it shows crashes the app cannot report itself.
- [ ] Write down what testers say and what you changed. Google asks about it before production.

## Google's rules and where ProFit meets them

| Rule | Where |
|---|---|
| Accept rules before sharing | Public profile, with the community rules |
| Report content and people, block people | Shared plan and profile screens |
| Act on reports | `moderate.js`, see `docs/DEPLOY.md` |
| Report AI answers inside the app | Coach screen, Report the last answer |
| Delete the account in the app and on the web | Your data, and `/delete-account` |
| Health declaration and privacy policy | Step 5, and `/privacy` |

Sources: Play Console Help on testing for personal accounts (answer 14151465), user generated content
(9876937), AI-generated content (13985936), health apps (16679511, 13996367) and account types (13634885).
