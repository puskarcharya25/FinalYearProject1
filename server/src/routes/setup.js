import { Router } from 'express';

// Which of the steps on the home page are finished.
export function setupRoutes({ pool }) {
  const router = Router();
  router.get('/', async (req, res) => {
    const { rows: [done] } = await pool.query(
      `SELECT EXISTS (SELECT 1 FROM channels WHERE workspace_id = $1) AS channels,
              EXISTS (SELECT 1 FROM faqs WHERE workspace_id = $1)
                OR EXISTS (SELECT 1 FROM business_profiles WHERE workspace_id = $1
                            AND COALESCE(hours, address, delivery, payment) IS NOT NULL) AS knowledge,
              EXISTS (SELECT 1 FROM assistant_settings WHERE workspace_id = $1 AND enabled) AS assistant,
              EXISTS (SELECT 1 FROM products WHERE workspace_id = $1) AS shop`,
      [req.session.workspace.id]);
    res.json(done);
  });
  return router;
}
