import { Router } from 'express';
import { z } from 'zod';
import { HttpError } from '../errors.js';
import { checkId, parse, requiredText } from '../validate.js';

const LIMIT = 1000;
// An empty box must not silently become 0.
const number = (message) => z.union([z.number(), z.string().trim().min(1, message)], message).pipe(z.coerce.number(message));
const schema = z.object({
  name: requiredText(120, 'Enter a product name.'),
  price: number('Enter a price.').refine((v) => v >= 0 && v < 1e9, 'Enter a price of 0 or more.'),
  stock: number('Enter how many you have.').refine((v) => Number.isInteger(v) && v >= 0 && v < 1e9, 'Enter a whole number, 0 or more.'),
});

export function productRoutes({ pool }) {
  const router = Router();
  router.param('id', checkId);

  router.get('/', async (req, res) => {
    const { rows } = await pool.query(
      'SELECT id, name, price::float8 AS price, stock FROM products WHERE workspace_id = $1 ORDER BY lower(name), id',
      [req.session.workspace.id]);
    res.json({ items: rows });
  });

  router.post('/', async (req, res) => {
    const p = parse(schema, req.body);
    const { rows: [row] } = await pool.query(
      `INSERT INTO products (workspace_id, name, price, stock)
       SELECT $1, $2, $3, $4 WHERE (SELECT count(*) FROM products WHERE workspace_id = $1) < $5 RETURNING id`,
      [req.session.workspace.id, p.name, p.price, p.stock, LIMIT]);
    if (!row) throw new HttpError(409, `You can save up to ${LIMIT} products. Delete one to add another.`);
    res.status(201).json(row);
  });

  router.put('/:id', async (req, res) => {
    const p = parse(schema, req.body);
    const { rowCount } = await pool.query(
      'UPDATE products SET name = $3, price = $4, stock = $5 WHERE id = $1 AND workspace_id = $2',
      [req.params.id, req.session.workspace.id, p.name, p.price, p.stock]);
    if (!rowCount) throw new HttpError(404, 'This product no longer exists.');
    res.json({ ok: true });
  });

  router.delete('/:id', async (req, res) => {
    await pool.query('DELETE FROM products WHERE id = $1 AND workspace_id = $2', [req.params.id, req.session.workspace.id]);
    res.json({ ok: true });
  });
  return router;
}
