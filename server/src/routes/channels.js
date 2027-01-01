import { Router } from 'express';
import { z } from 'zod';
import { HttpError } from '../errors.js';
import { MetaError } from '../meta.js';
import { checkId, ownerOnly, parse, requiredText } from '../validate.js';

const metaId = (message) => requiredText(40, message).regex(/^\d+$/, 'This should only contain numbers.');
const token = requiredText(2000, 'Paste the access token.').regex(/^\S+$/, 'The token should not contain spaces.');
const schema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('whatsapp'), token,
    phoneNumberId: metaId('Enter the phone number ID.'),
    businessAccountId: metaId('Enter the WhatsApp Business Account ID.'),
  }),
  z.object({ type: z.literal('instagram'), token }),
  z.object({ type: z.literal('messenger'), token }),
], 'Choose a channel.');

export function channelRoutes({ pool, meta, vault, config }) {
  const router = Router();
  router.param('id', checkId);

  router.get('/', async (req, res) => {
    const { rows } = await pool.query(
      `SELECT id, type, name, auto_reply AS "autoReply", last_error AS "lastError", created_at AS "createdAt"
         FROM channels WHERE workspace_id = $1 ORDER BY created_at`, [req.session.workspace.id]);
    const isOwner = req.session.workspace.role === 'owner';
    res.json({
      items: rows,
      webhook: isOwner ? {
        ready: meta.ready,
        url: config.publicUrl ? `${config.publicUrl}/api/webhooks/meta` : null,
        verifyToken: vault.webhookToken,
      } : null,
    });
  });

  router.post('/', ownerOnly, async (req, res) => {
    const input = parse(schema, req.body);
    let account;
    try {
      account = await meta.connect(input);
    } catch (err) {
      if (!(err instanceof MetaError)) throw err;
      throw new HttpError(400, `Meta didn’t accept this: ${err.message}`);
    }
    // Connecting again replaces the token, but never takes an account from another workspace.
    const { rows: [row] } = await pool.query(
      `INSERT INTO channels (workspace_id, type, external_id, name, token) VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT (type, external_id) DO UPDATE
         SET name = EXCLUDED.name, token = EXCLUDED.token, last_error = NULL
         WHERE channels.workspace_id = EXCLUDED.workspace_id
       RETURNING id`,
      [req.session.workspace.id, input.type, account.externalId, account.name || input.type, vault.encrypt(input.token)]);
    if (!row) throw new HttpError(409, 'This account is already connected to another Optimus workspace.');
    res.status(201).json(row);
  });

  router.patch('/:id', ownerOnly, async (req, res) => {
    const { autoReply } = parse(z.object({ autoReply: z.boolean() }), req.body);
    await pool.query('UPDATE channels SET auto_reply = $3 WHERE id = $1 AND workspace_id = $2',
      [req.params.id, req.session.workspace.id, autoReply]);
    res.json({ ok: true });
  });

  router.delete('/:id', ownerOnly, async (req, res) => {
    await pool.query('DELETE FROM channels WHERE id = $1 AND workspace_id = $2', [req.params.id, req.session.workspace.id]);
    res.json({ ok: true });
  });
  return router;
}
