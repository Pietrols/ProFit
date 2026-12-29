import { contact, escapeHtml, page, type PageInfo } from './layout.js';

// Change this date whenever the text changes. The app links here from sign-in, You and the coach.
export const PRIVACY_UPDATED = '29 December 2026';

const coachSection = (info: PageInfo) =>
  info.COACH_BASE_URL && info.COACH_MODEL
    ? `<p>The coach is an AI and is off until you turn it on. When you use it, our server sends the
request to <strong>${escapeHtml(info.COACH_PROVIDER_NAME || 'an outside AI company')}</strong>, which
writes the answer. The request holds your goal, experience, training place, days per week, age in
years, the limits you wrote, your active plan, four weeks of workouts, average calories and protein,
your weight trend, and what you wrote to the coach. It does not hold your name, email, photos or
notes. We do not store the conversation: it stays on your phone. We keep a count of requests per day.
An answer you report is stored so that we can look at it.</p>`
    : '<p>This server has no AI coach, so nothing is sent to an AI company.</p>';

export const privacyPage = (info: PageInfo) =>
  page(
    'ProFit privacy policy',
    `<h1>ProFit privacy policy</h1>
<p class="soft">Last updated ${PRIVACY_UPDATED}</p>
<p>ProFit is a training and food log published by ${escapeHtml(info.PUBLISHER_NAME)}. We keep what the
app needs to work, we do not show ads, and we do not sell or rent your data to anyone.</p>

<h2>What we keep</h2>
<ul>
<li><strong>Your account:</strong> the name, email address, picture and account number Google gives us
when you sign in. We never see your Google password.</li>
<li><strong>Your profile:</strong> what you choose to fill in, such as goal, experience, birth year,
sex, height, days per week and any limits or injuries.</li>
<li><strong>Your log:</strong> plans, workouts, sets, body weight, meals, water, habits, exercises you
made, and photos you add to them.</li>
<li><strong>Community:</strong> your public profile, plans you share, likes, follows, people you
blocked and reports you send.</li>
<li><strong>Problems:</strong> when the app breaks, it sends the kind of error, the place in the code,
the app version and the type of phone. Not what was on your screen.</li>
</ul>
<p>Some of this is about your health. We use it only to show it back to you, to work out targets, and
for the coach if you turn it on.</p>

<h2>Where it is</h2>
<p>Your log is on your phone first, so the app works offline. A copy goes to our server over an
encrypted connection so that you can change phones. Backups of the server are kept for up to
30 days.</p>

<h2>Who can see it</h2>
<p>Your profile is private until you make it public. Then other signed-in people can see your name,
picture, what you wrote about yourself, your goal if you choose, and what you share. They never see
your email, weight, meals or workouts. The people who run the server can reach the data when they need
to fix a problem or act on a report.</p>

<h2>The AI coach</h2>
${coachSection(info)}

<h2>Your choices</h2>
<ul>
<li><strong>Take a copy:</strong> You, then Your data, saves everything we hold about you.</li>
<li><strong>Correct it:</strong> everything you entered can be edited in the app.</li>
<li><strong>Delete it:</strong> You, then Your data, deletes your account and data at once. Backups
that still hold it are gone within 30 days. <a href="/delete-account">More about deleting</a>.</li>
</ul>

<h2>Children</h2>
<p>ProFit is not for children under 13. If a child has an account, write to us and we will delete it.</p>

<h2>Contact</h2>
<p>Questions or requests: ${contact(info)}. If this policy changes, the
date at the top changes with it.</p>`,
  );
