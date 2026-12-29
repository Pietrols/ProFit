import { contact, page, type PageInfo } from './layout.js';

// Google Play asks for a public page that explains deletion to people who no longer have the app.
export const deleteAccountPage = (info: PageInfo) =>
  page(
    'Delete your ProFit account',
    `<h1>Delete your ProFit account</h1>
<h2>In the app</h2>
<ol>
<li>Open ProFit and go to <strong>You</strong>.</li>
<li>Choose <strong>Your data</strong>, then <strong>Delete my account</strong>.</li>
<li>Type DELETE and confirm.</li>
</ol>
<h2>Without the app</h2>
<p>Write to ${contact(info)} from the email address you sign in with, and ask for your ProFit account to
be deleted. We answer within 30 days.</p>
<h2>What is deleted</h2>
<p>Your account, profile, plans, workouts, weight, meals, photos, public profile, shared plans, likes
and follows. This cannot be undone. Copies of a plan that others already saved stay with them, without
your name. Backups that still hold your data are gone within 30 days.</p>
<p>To take a copy first, use <strong>Save a copy</strong> on the same screen.</p>
<p><a href="/privacy">Privacy policy</a></p>`,
  );
