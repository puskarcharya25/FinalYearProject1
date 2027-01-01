import { Router } from 'express';
import { z } from 'zod';
import { CARE_LEVELS, decide, loadKnowledge, loadSettings } from '../assistant.js';
import { HttpError } from '../errors.js';
import { ownerOnly, parse, requiredText } from '../validate.js';

const settingsSchema = z.object({
  enabled: z.boolean(),
  care: z.enum(Object.keys(CARE_LEVELS), 'Choose one.'),
  greeting: requiredText(500, 'Enter a greeting.'),
  handover: requiredText(500, 'Enter a message.'),
});
const testSchema = z.object({ message: requiredText(1000, 'Type a message first.') });

export function assistantRoutes({ pool, ai }) {
  const router = Router();

  router.get('/', async (req, res) => {
    const id = req.session.workspace.id;
    const [settings, knowledge, isUp, week] = await Promise.all([
      loadSettings(pool, id), loadKnowledge(pool, id), ai.isUp(),
      pool.query(
        `SELECT count(*) FILTER (WHERE m.sent_by = 'assistant')::int AS answered,
                count(*) FILTER (WHERE m.sent_by = 'handover')::int AS "handedOver"
           FROM messages m JOIN conversations c ON c.id = m.conversation_id
          WHERE c.workspace_id = $1 AND m.created_at > now() - interval '7 days'`, [id]),
    ]);
    res.json({ settings, answers: knowledge.length, isUp, week: week.rows[0] });
  });

  router.put('/', ownerOnly, async (req, res) => {
    const s = parse(settingsSchema, req.body);
    await pool.query(
      `INSERT INTO assistant_settings (workspace_id, enabled, care, greeting, handover) VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT (workspace_id) DO UPDATE
         SET enabled = EXCLUDED.enabled, care = EXCLUDED.care, greeting = EXCLUDED.greeting, handover = EXCLUDED.handover`,
      [req.session.workspace.id, s.enabled, s.care, s.greeting, s.handover]);
    res.json({ ok: true });
  });

  // Shows what Optimus would say. Nothing is sent or saved.
  router.post('/test', async (req, res) => {
    const { message } = parse(testSchema, req.body);
    const id = req.session.workspace.id;
    const [settings, knowledge] = await Promise.all([loadSettings(pool, id), loadKnowledge(pool, id)]);
    try {
      res.json(await decide({ ai, message, knowledge, settings }));
    } catch (err) {
      console.error('Assistant test failed:', err.message);
      throw new HttpError(503, 'The assistant service isn’t running. Run “npm run ai:setup” once, then restart the app.');
    }
  });
  return router;
}
