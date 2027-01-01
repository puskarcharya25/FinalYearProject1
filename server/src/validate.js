import { z } from 'zod';
import { HttpError } from './errors.js';

// Checks a request body. Problems come back as one message per field.
export function parse(schema, body) {
  const result = schema.safeParse(body ?? {});
  if (result.success) return result.data;
  const fields = {};
  for (const issue of result.error.issues) fields[issue.path[0]] ??= issue.message;
  throw new HttpError(400, 'Check the highlighted fields.', fields);
}

export const requiredText = (max, message) => z.string(message).trim()
  .min(1, message).max(max, `Use ${max} characters or fewer.`);
// Empty text is stored as null.
export const optionalText = (max) => z.string().trim().max(max, `Use ${max} characters or fewer.`)
  .nullish().transform((v) => v || null);
export const optionalId = z.uuid('Choose from the list.').or(z.literal('')).nullish().transform((v) => v || null);

// Rejects malformed ids before they reach the database.
export function checkId(req, res, next, id) {
  if (!z.uuid().safeParse(id).success) throw new HttpError(404, 'Not found.');
  next();
}

export const pageOffset = (query) => Math.min(Math.max(Number.parseInt(query.offset, 10) || 0, 0), 1_000_000);
// Makes % and _ in a search mean themselves.
export const likePattern = (text) => `%${String(text ?? '').trim().slice(0, 100).replace(/[\\%_]/g, '\\$&')}%`;

export const ownerOnly = (req, res, next) => {
  if (req.session.workspace.role !== 'owner') {
    throw new HttpError(403, 'Only the workspace owner can do this.');
  }
  next();
};
