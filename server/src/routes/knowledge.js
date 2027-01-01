import { Router } from 'express';
import { z } from 'zod';
import { HttpError } from '../errors.js';
import { checkId, optionalText, parse, requiredText } from '../validate.js';

const LIMIT = 300;
const profileSchema = z.object({
  hours: optionalText(500), address: optionalText(500), delivery: optionalText(500), payment: optionalText(500),
});
const faqSchema = z.object({
  question: requiredText(200, 'Enter a question.'),
  answer: requiredText(1000, 'Enter an answer.'),
});

export function knowledgeRoutes({ pool }) {
  const router = Router();
  router.param('id', checkId);

  router.get('/', async (req, res) => {
    const [profile, faqs] = await Promise.all([
      pool.query('SELECT hours, address, delivery, payment FROM business_profiles WHERE workspace_id = $1', [req.session.workspace.id]),
      pool.query('SELECT id, question, answer FROM faqs WHERE workspace_id = $1 ORDER BY created_at, id', [req.session.workspace.id]),
    ]);
    res.json({ profile: profile.rows[0] ?? {}, faqs: faqs.rows });
  });

  router.put('/profile', async (req, res) => {
    const p = parse(profileSchema, req.body);
    await pool.query(
      `INSERT INTO business_profiles (workspace_id, hours, address, delivery, payment) VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT (workspace_id) DO UPDATE
         SET hours = EXCLUDED.hours, address = EXCLUDED.address, delivery = EXCLUDED.delivery, payment = EXCLUDED.payment`,
      [req.session.workspace.id, p.hours, p.address, p.delivery, p.payment]);
    res.json({ ok: true });
  });

  router.post('/faqs', async (req, res) => {
    const f = parse(faqSchema, req.body);
    const { rows: [row] } = await pool.query(
      `INSERT INTO faqs (workspace_id, question, answer)
       SELECT $1, $2, $3 WHERE (SELECT count(*) FROM faqs WHERE workspace_id = $1) < $4 RETURNING id`,
      [req.session.workspace.id, f.question, f.answer, LIMIT]);
    if (!row) throw new HttpError(409, `You can save up to ${LIMIT} questions. Delete one to add another.`);
    res.status(201).json(row);
  });

  router.put('/faqs/:id', async (req, res) => {
    const f = parse(faqSchema, req.body);
    const { rowCount } = await pool.query(
      'UPDATE faqs SET question = $3, answer = $4 WHERE id = $1 AND workspace_id = $2',
      [req.params.id, req.session.workspace.id, f.question, f.answer]);
    if (!rowCount) throw new HttpError(404, 'This question no longer exists.');
    res.json({ ok: true });
  });

  router.delete('/faqs/:id', async (req, res) => {
    await pool.query('DELETE FROM faqs WHERE id = $1 AND workspace_id = $2', [req.params.id, req.session.workspace.id]);
    res.json({ ok: true });
  });
  return router;
}
