import express, { Router } from 'express';
import { readWebhook } from '../meta.js';

export function webhookRoutes({ meta, vault, messages }) {
  const router = Router();

  // Meta calls this once, when the address is added in its dashboard.
  router.get('/meta', (req, res) => {
    const { 'hub.mode': mode, 'hub.verify_token': token, 'hub.challenge': challenge } = req.query;
    if (mode !== 'subscribe' || token !== vault.webhookToken) return res.sendStatus(403);
    res.type('text/plain').send(String(challenge ?? ''));
  });

  // The signature covers the exact bytes, so read the body before parsing it.
  router.post('/meta', express.raw({ type: () => true, limit: '3mb' }), async (req, res) => {
    if (!Buffer.isBuffer(req.body) || !meta.isSigned(req.body, req.headers['x-hub-signature-256'])) return res.sendStatus(401);
    let payload;
    try { payload = JSON.parse(req.body.toString('utf8')); } catch { return res.sendStatus(400); }
    const reply = await messages.receive(readWebhook(payload));
    res.sendStatus(200); // Meta waits for this, so answer customers afterwards
    await reply();
  });
  return router;
}
