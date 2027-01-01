import { Router } from 'express';
import { z } from 'zod';
import { HttpError } from '../errors.js';
import { checkId, likePattern, optionalId, optionalText, pageOffset, parse, requiredText } from '../validate.js';

const PAGE = 50;
const schema = z.object({
  title: requiredText(120, 'Enter a title.'),
  details: optionalText(2000),
  priority: z.enum(['low', 'normal', 'high'], 'Choose a priority.').default('normal'),
  status: z.enum(['open', 'closed'], 'Choose a status.').default('open'),
  dueOn: z.iso.date('Enter a valid date.').or(z.literal('')).nullish().transform((v) => v || null),
  contactId: optionalId,
  assigneeId: optionalId,
});

export function ticketRoutes({ pool, onChange }) {
  const router = Router();
  router.param('id', checkId);

  // People and contacts must belong to this workspace.
  async function checkLinks(workspaceId, t) {
    const { rows: [ok] } = await pool.query(
      `SELECT ($2::uuid IS NULL OR EXISTS (SELECT 1 FROM contacts WHERE id = $2 AND workspace_id = $1)) AS contact,
              ($3::uuid IS NULL OR EXISTS (SELECT 1 FROM workspace_members WHERE user_id = $3 AND workspace_id = $1)) AS assignee`,
      [workspaceId, t.contactId, t.assigneeId]);
    if (!ok.contact) throw new HttpError(400, 'Check the highlighted fields.', { contactId: 'Choose from the list.' });
    if (!ok.assignee) throw new HttpError(400, 'Check the highlighted fields.', { assigneeId: 'Choose from the list.' });
  }

  router.get('/', async (req, res) => {
    const status = ['open', 'closed'].includes(req.query.status) ? req.query.status : null;
    const priority = ['low', 'normal', 'high'].includes(req.query.priority) ? req.query.priority : null;
    const { rows } = await pool.query(
      `SELECT t.id, t.title, t.details, t.status, t.priority, to_char(t.due_on, 'YYYY-MM-DD') AS "dueOn",
              t.status = 'open' AND t.due_on < (now() AT TIME ZONE $7)::date AS overdue,
              t.created_at AS "createdAt", t.contact_id AS "contactId", c.name AS contact,
              t.assigned_to AS "assigneeId", u.name AS assignee
         FROM tickets t
         LEFT JOIN contacts c ON c.id = t.contact_id
         LEFT JOIN users u ON u.id = t.assigned_to
        WHERE t.workspace_id = $1 AND ($2::text IS NULL OR t.status = $2) AND ($3::text IS NULL OR t.priority = $3)
          AND (t.title ILIKE $4 OR c.name ILIKE $4)
        ORDER BY t.status DESC, array_position(ARRAY['high', 'normal', 'low'], t.priority),
                 t.due_on NULLS LAST, t.created_at DESC, t.id
        LIMIT $5 OFFSET $6`,
      [req.session.workspace.id, status, priority, likePattern(req.query.search), PAGE + 1,
        pageOffset(req.query), req.session.workspace.timezone]);
    res.json({ items: rows.slice(0, PAGE), hasMore: rows.length > PAGE });
  });

  router.get('/members', async (req, res) => {
    const { rows } = await pool.query(
      `SELECT u.id, u.name FROM workspace_members m JOIN users u ON u.id = m.user_id
        WHERE m.workspace_id = $1 ORDER BY lower(u.name)`, [req.session.workspace.id]);
    res.json({ items: rows });
  });

  router.post('/', async (req, res) => {
    const t = parse(schema, req.body);
    const workspaceId = req.session.workspace.id;
    await checkLinks(workspaceId, t);
    const { rows: [row] } = await pool.query(
      `INSERT INTO tickets (workspace_id, title, details, priority, status, due_on, contact_id, assigned_to)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING id`,
      [workspaceId, t.title, t.details, t.priority, t.status, t.dueOn, t.contactId, t.assigneeId]);
    onChange?.(workspaceId);
    res.status(201).json(row);
  });

  router.put('/:id', async (req, res) => {
    const t = parse(schema, req.body);
    const workspaceId = req.session.workspace.id;
    await checkLinks(workspaceId, t);
    const { rowCount } = await pool.query(
      `UPDATE tickets SET title = $3, details = $4, priority = $5, status = $6, due_on = $7, contact_id = $8, assigned_to = $9
        WHERE id = $1 AND workspace_id = $2`,
      [req.params.id, workspaceId, t.title, t.details, t.priority, t.status, t.dueOn, t.contactId, t.assigneeId]);
    if (!rowCount) throw new HttpError(404, 'This ticket no longer exists.');
    onChange?.(workspaceId);
    res.json({ ok: true });
  });

  router.delete('/:id', async (req, res) => {
    await pool.query('DELETE FROM tickets WHERE id = $1 AND workspace_id = $2', [req.params.id, req.session.workspace.id]);
    onChange?.(req.session.workspace.id);
    res.json({ ok: true });
  });
  return router;
}
