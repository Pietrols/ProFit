import type { Config } from '../config.js';

export type PageInfo = Pick<
  Config,
  'PUBLISHER_NAME' | 'SUPPORT_EMAIL' | 'COACH_PROVIDER_NAME' | 'COACH_BASE_URL' | 'COACH_MODEL'
>;

export const escapeHtml = (text: string) =>
  text.replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!,
  );

export function contact({ SUPPORT_EMAIL }: PageInfo): string {
  if (!SUPPORT_EMAIL) return 'the person who runs your ProFit server';
  const email = escapeHtml(SUPPORT_EMAIL);
  return `<a href="mailto:${email}">${email}</a>`;
}

// A plain page that reads well on a phone, in light and dark. No scripts, fonts or images.
export const page = (title: string, body: string) => `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(title)}</title>
<style>
:root { color-scheme: light dark; --bg: #f3eee6; --text: #231c16; --soft: #6b5d50; --link: #2f6f62; }
@media (prefers-color-scheme: dark) { :root { --bg: #16120f; --text: #f3eee6; --soft: #b5a798; --link: #6fbfae; } }
body { margin: 0 auto; max-width: 40rem; padding: 2rem 1.25rem 4rem; background: var(--bg); color: var(--text); font: 1.05rem/1.6 system-ui, sans-serif; }
h1 { line-height: 1.2; } h2 { margin-top: 2rem; font-size: 1.2rem; }
a { color: var(--link); } .soft { color: var(--soft); } li { margin: 0.35rem 0; }
</style>
</head>
<body>
${body}
</body>
</html>
`;
