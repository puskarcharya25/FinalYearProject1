import { Router } from 'express';
import { z } from 'zod';
import { HttpError } from '../errors.js';
import { checkId, likePattern, optionalText, pageOffset, parse, requiredText } from '../validate.js';

const PAGE = 50;
const schema = z.object({
  name: requiredText(80, 'Enter a name.'),
  phone: optionalText(30).refine((v) => !v || /^[+\d][\d\s()-]{5,}$/.test(v), 'Enter a valid phone number.'),
  email: optionalText(254).refine((v) => !v || z.email().safeParse(v).success, 'Enter a valid email address.'),
  notes: optionalText(2000),
});

export function contactRoutes({ pool, onChange }) {
  const router = Router();
  router.param('id', checkId);

  router.get('/', async (req, res) => {
    const { rows } = await pool.query(
      `SELECT c.id, c.name, c.phone, c.email, c.is_sample AS "isSample",
              (SELECT array_agg(DISTINCT channel) FROM conversations WHERE contact_id = c.id) AS channels,
              (SELECT max(last_message_at) FROM conversations WHERE contact_id = c.id) AS "lastMessageAt"
         FROM contacts c
        WHERE c.workspace_id = $1 AND (c.name ILIKE $2 OR c.phone ILIKE $2 OR c.email ILIKE $2)
        ORDER BY lower(c.name), c.id LIMIT $3 OFFSET $4`,
      [req.session.workspace.id, likePattern(req.query.search), PAGE + 1, pageOffset(req.query)]);
    res.json({ items: rows.slice(0, PAGE), hasMore: rows.length > PAGE });
  });

  router.post('/', async (req, res) => {
    const c = parse(schema, req.body);
    const { rows: [row] } = await pool.query(
      'INSERT INTO contacts (workspace_id, name, phone, email, notes) VALUES ($1, $2, $3, $4, $5) RETURNING id',
      [req.session.workspace.id, c.name, c.phone, c.email, c.notes]);
    res.status(201).json(row);
  });

  router.get('/:id', async (req, res) => {
    const { rows: [contact] } = await pool.query(
      `SELECT id, name, phone, email, notes, created_at AS "createdAt"
         FROM contacts WHERE id = $1 AND workspace_id = $2`, [req.params.id, req.session.workspace.id]);
    if (!contact) throw new HttpError(404, 'This contact no longer exists.');
    const [conversations, tickets] = await Promise.all([
      pool.query(
        `SELECT c.id, c.channel, c.status, c.last_message_at AS "lastMessageAt", last.body AS "lastMessage"
           FROM conversations c
           LEFT JOIN LATERAL (SELECT body FROM messages WHERE conversation_id = c.id
                               ORDER BY created_at DESC LIMIT 1) last ON true
          WHERE c.contact_id = $1 ORDER BY c.last_message_at DESC LIMIT 20`, [contact.id]),
      pool.query(
        `SELECT id, title, status, priority, created_at AS "createdAt"
           FROM tickets WHERE contact_id = $1 ORDER BY status DESC, created_at DESC LIMIT 20`, [contact.id]),
    ]);
    res.json({ ...contact, conversations: conversations.rows, tickets: tickets.rows });
  });

  router.put('/:id', async (req, res) => {
    const c = parse(schema, req.body);
    const { rowCount } = await pool.query(
      `UPDATE contacts SET name = $3, phone = $4, email = $5, notes = $6 WHERE id = $1 AND workspace_id = $2`,
      [req.params.id, req.session.workspace.id, c.name, c.phone, c.email, c.notes]);
    if (!rowCount) throw new HttpError(404, 'This contact no longer exists.');
    onChange?.(req.session.workspace.id);
    res.json({ ok: true });
  });

  router.delete('/:id', async (req, res) => {
    await pool.query('DELETE FROM contacts WHERE id = $1 AND workspace_id = $2', [req.params.id, req.session.workspace.id]);
    onChange?.(req.session.workspace.id);
    res.json({ ok: true });
  });
  return router;
}
