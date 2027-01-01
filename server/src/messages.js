import { decide, loadKnowledge, loadSettings } from './assistant.js';
import { transaction } from './db.js';

const CHANNEL_NAMES = { whatsapp: 'WhatsApp', instagram: 'Instagram', messenger: 'Messenger' };

// Receives customer messages, saves them and lets the assistant answer.
export function createMessageHandler({ pool, meta, ai, vault, onChange }) {
  async function save(channel, m) {
    let name = m.name;
    if (!name && m.type !== 'whatsapp') {
      const known = await pool.query(
        'SELECT 1 FROM conversations WHERE channel_id = $1 AND customer_id = $2', [channel.id, m.customerId]);
      if (!known.rowCount) {
        name = await meta.customerName(m.type, vault.decrypt(channel.token), m.customerId).catch(() => null);
      }
    }
    const body = m.text?.trim().slice(0, 5000) || `[${m.kind ?? 'unsupported message'}]`;
    const at = new Date(Math.min(m.at || Date.now(), Date.now()));

    return transaction(pool, async (db) => {
      // Two quick messages from a new customer must not create two contacts.
      await db.query('SELECT pg_advisory_xact_lock(hashtextextended($1, 0))', [`${channel.id}:${m.customerId}`]);
      let { rows: [conversation] } = await db.query(
        'SELECT id FROM conversations WHERE channel_id = $1 AND customer_id = $2', [channel.id, m.customerId]);
      if (!conversation) {
        const contactId = await findOrAddContact(db, channel.workspace_id, m, name);
        ({ rows: [conversation] } = await db.query(
          `INSERT INTO conversations (workspace_id, contact_id, channel, channel_id, customer_id, created_at, last_message_at)
           VALUES ($1, $2, $3, $4, $5, $6, $6) RETURNING id`,
          [channel.workspace_id, contactId, m.type, channel.id, m.customerId, at]));
      }
      // Meta repeats a message when it is unsure it arrived. Keep only the first.
      const added = await db.query(
        `INSERT INTO messages (conversation_id, direction, body, external_id, created_at)
         VALUES ($1, 'in', $2, $3, $4) ON CONFLICT (external_id) DO NOTHING`,
        [conversation.id, body, m.messageId, at]);
      if (!added.rowCount) return null;
      await db.query(
        `UPDATE conversations SET status = 'open', last_message_at = GREATEST(last_message_at, $2) WHERE id = $1`,
        [conversation.id, at]);
      return conversation.id;
    });
  }

  async function findOrAddContact(db, workspaceId, m, name) {
    const phone = m.type === 'whatsapp' ? `+${m.customerId}` : null;
    if (phone) {
      // Match a saved 98XXXXXXXX with WhatsApp's 97798XXXXXXXX.
      const { rows: [same] } = await db.query(
        `SELECT id FROM contacts
          WHERE workspace_id = $1 AND length($2) >= 10
            AND right(regexp_replace(phone, '\\D', '', 'g'), 10) = right($2, 10)
          ORDER BY created_at LIMIT 1`, [workspaceId, m.customerId]);
      if (same) return same.id;
    }
    const { rows: [contact] } = await db.query(
      'INSERT INTO contacts (workspace_id, name, phone) VALUES ($1, $2, $3) RETURNING id',
      [workspaceId, (name || phone || `${CHANNEL_NAMES[m.type]} customer`).slice(0, 80), phone]);
    return contact.id;
  }

  async function answer(channel, conversationId, m) {
    const { rows: [conversation] } = await pool.query(
      'SELECT assigned_to, handed_over_at, contact_id FROM conversations WHERE id = $1', [conversationId]);
    // A person is already looking after this customer.
    if (!conversation || conversation.assigned_to) return;
    const settings = await loadSettings(pool, channel.workspace_id);
    if (!settings.enabled || !channel.auto_reply) return;

    const knowledge = await loadKnowledge(pool, channel.workspace_id);
    const result = await decide({ ai, message: m.text, knowledge, settings });

    if (result.needsTicket) {
      await pool.query(
        `INSERT INTO tickets (workspace_id, conversation_id, contact_id, title, details, priority)
         SELECT $1, $2, $3, $4, $5, 'high'
          WHERE NOT EXISTS (SELECT 1 FROM tickets WHERE conversation_id = $2 AND status = 'open')`,
        [channel.workspace_id, conversationId, conversation.contact_id,
          `Complaint: ${m.text}`.slice(0, 120), m.text.slice(0, 2000)]);
    }
    if (result.action === 'handover') {
      // Say "someone will reply" once, not after every message.
      const { rowCount: first } = await pool.query(
        `UPDATE conversations SET handed_over_at = now()
          WHERE id = $1 AND (handed_over_at IS NULL OR handed_over_at < now() - interval '12 hours')`,
        [conversationId]);
      if (!first) return;
    }
    const externalId = await meta.send({
      type: channel.type, externalId: channel.external_id, token: vault.decrypt(channel.token),
      to: m.customerId, text: result.text,
    });
    await pool.query(
      `INSERT INTO messages (conversation_id, direction, body, external_id, sent_by)
       VALUES ($1, 'out', $2, $3, $4) ON CONFLICT (external_id) DO NOTHING`,
      [conversationId, result.text, externalId, result.action === 'reply' ? 'assistant' : 'handover']);
    await pool.query('UPDATE conversations SET last_message_at = now() WHERE id = $1', [conversationId]);
  }

  return {
    // Saves everything first. Returns the work that can happen after Meta has its answer.
    async receive(messages) {
      const jobs = [];
      for (const m of messages) {
        const { rows: [channel] } = await pool.query(
          'SELECT * FROM channels WHERE type = $1 AND external_id = $2', [m.type, m.channelId]);
        if (!channel) continue;
        const conversationId = await save(channel, m);
        if (!conversationId) continue;
        onChange?.(channel.workspace_id);
        if (m.text?.trim()) jobs.push({ channel, conversationId, m });
      }
      return async () => {
        for (const { channel, conversationId, m } of jobs) {
          try {
            await answer(channel, conversationId, m);
            await pool.query('UPDATE channels SET last_error = NULL WHERE id = $1 AND last_error IS NOT NULL', [channel.id]);
          } catch (err) {
            // The message is saved, so a person can still answer it.
            console.error('Automatic reply failed:', err.message);
            await pool.query('UPDATE channels SET last_error = $2 WHERE id = $1', [channel.id, err.message.slice(0, 300)])
              .catch(() => {});
          }
          onChange?.(channel.workspace_id);
        }
      };
    },
  };
}
