import { Router } from 'express';
import { transaction } from '../db.js';
import { HttpError } from '../errors.js';
import { addSampleData } from '../sample-data.js';
import { requireSession } from '../sessions.js';

const CHANNELS = ['whatsapp', 'instagram', 'messenger'];

async function loadDashboard(pool, { id, timezone }) {
  const [summary, firstReply, days, channels, recent, tickets] = await Promise.all([
    pool.query(
      `SELECT count(*)::int AS total,
              count(*) FILTER (WHERE status = 'open')::int AS open,
              count(*) FILTER (WHERE status = 'open' AND assigned_to IS NULL)::int AS unassigned,
              count(*) FILTER (WHERE status = 'open' AND last.direction = 'in')::int AS waiting,
              EXISTS (SELECT 1 FROM contacts WHERE workspace_id = $1 AND is_sample) AS has_sample
         FROM conversations c
         LEFT JOIN LATERAL (SELECT direction FROM messages WHERE conversation_id = c.id
                             ORDER BY created_at DESC LIMIT 1) last ON true
        WHERE c.workspace_id = $1`, [id]),
    pool.query(
      `SELECT round(avg(extract(epoch FROM reply.at - c.created_at)) / 60)::int AS minutes
         FROM conversations c
         JOIN LATERAL (SELECT min(created_at) AS at FROM messages
                        WHERE conversation_id = c.id AND direction = 'out') reply ON reply.at IS NOT NULL
        WHERE c.workspace_id = $1 AND c.created_at > now() - interval '7 days'`, [id]),
    pool.query(
      `SELECT to_char(day, 'YYYY-MM-DD') AS date,
              count(m.id) FILTER (WHERE m.direction = 'in')::int AS received,
              count(m.id) FILTER (WHERE m.direction = 'out')::int AS sent
         FROM generate_series((now() AT TIME ZONE $2)::date - 6, (now() AT TIME ZONE $2)::date, interval '1 day') day
         LEFT JOIN (SELECT m.id, m.direction, (m.created_at AT TIME ZONE $2)::date AS on_day
                      FROM messages m JOIN conversations c ON c.id = m.conversation_id
                     WHERE c.workspace_id = $1 AND m.created_at > now() - interval '8 days') m
                ON m.on_day = day::date
        GROUP BY day ORDER BY day`, [id, timezone]),
    pool.query(
      `SELECT channel, count(*)::int AS count FROM conversations
        WHERE workspace_id = $1 AND status = 'open' GROUP BY channel`, [id]),
    pool.query(
      `SELECT c.id, ct.name, c.channel, c.status, c.last_message_at AS "lastMessageAt",
              last.body AS "lastMessage", last.direction AS "lastDirection", u.name AS assignee
         FROM conversations c
         JOIN contacts ct ON ct.id = c.contact_id
         LEFT JOIN users u ON u.id = c.assigned_to
         LEFT JOIN LATERAL (SELECT body, direction FROM messages WHERE conversation_id = c.id
                             ORDER BY created_at DESC LIMIT 1) last ON true
        WHERE c.workspace_id = $1
        ORDER BY c.last_message_at DESC LIMIT 6`, [id]),
    pool.query(
      `SELECT t.id, t.title, t.priority, t.created_at AS "createdAt", ct.name AS contact,
              count(*) OVER ()::int AS total
         FROM tickets t
         LEFT JOIN conversations c ON c.id = t.conversation_id
         LEFT JOIN contacts ct ON ct.id = c.contact_id
        WHERE t.workspace_id = $1 AND t.status = 'open'
        ORDER BY array_position(ARRAY['high', 'normal', 'low'], t.priority), t.created_at
        LIMIT 5`, [id]),
  ]);

  const { total, has_sample: hasSample, ...counts } = summary.rows[0];
  const open = Object.fromEntries(channels.rows.map((r) => [r.channel, r.count]));
  return {
    isEmpty: total === 0,
    hasSample,
    stats: { ...counts, firstReplyMinutes: firstReply.rows[0].minutes },
    days: days.rows,
    channels: CHANNELS.map((channel) => ({ channel, count: open[channel] ?? 0 })),
    recent: recent.rows,
    tickets: { total: tickets.rows[0]?.total ?? 0, items: tickets.rows.map(({ total, ...t }) => t) },
  };
}

export function dashboardRoutes({ pool, onChange }) {
  const router = Router();
  router.use(requireSession(pool));

  const ownerOnly = (req, res, next) => {
    if (req.session.workspace.role !== 'owner') {
      throw new HttpError(403, 'Only the workspace owner can do this.');
    }
    next();
  };

  router.get('/', async (req, res) => {
    res.json(await loadDashboard(pool, req.session.workspace));
  });

  router.post('/sample', ownerOnly, async (req, res) => {
    const { user, workspace } = req.session;
    await transaction(pool, async (db) => {
      // The lock stops a double click from adding everything twice.
      await db.query('SELECT 1 FROM workspaces WHERE id = $1 FOR UPDATE', [workspace.id]);
      const { rowCount } = await db.query(
        'SELECT 1 FROM conversations WHERE workspace_id = $1 LIMIT 1', [workspace.id],
      );
      if (rowCount) throw new HttpError(409, 'This workspace already has conversations.');
      await addSampleData(db, workspace.id, user.id);
    });
    onChange?.(workspace.id);
    res.status(201).json({ ok: true });
  });

  // Removing the contacts also removes their conversations, messages and tickets.
  router.delete('/sample', ownerOnly, async (req, res) => {
    const { workspace } = req.session;
    await pool.query('DELETE FROM contacts WHERE workspace_id = $1 AND is_sample', [workspace.id]);
    onChange?.(workspace.id);
    res.json({ ok: true });
  });

  return router;
}
