import { Router } from 'express';
import { deleteAccountPage } from '../pages/deleteAccount.js';
import type { PageInfo } from '../pages/layout.js';
import { privacyPage } from '../pages/privacy.js';

// The public web pages the app stores and the app itself link to.
export function pagesRouter(info: PageInfo): Router {
  const router = Router();
  const pages = { '/privacy': privacyPage(info), '/delete-account': deleteAccountPage(info) };
  for (const [path, html] of Object.entries(pages))
    router.get(path, (_req, res) => {
      res.set('Cache-Control', 'public, max-age=3600').type('html').send(html);
    });
  return router;
}
