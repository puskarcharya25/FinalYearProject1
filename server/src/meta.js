import { createHmac, timingSafeEqual } from 'node:crypto';

// Talks to Meta: WhatsApp Cloud API, Messenger Platform and Instagram API with Instagram Login.
export class MetaError extends Error {}

export function createMeta({ version, appSecrets }, { fetch = globalThis.fetch } = {}) {
  const facebook = `https://graph.facebook.com/${version}`;
  const instagram = `https://graph.instagram.com/${version}`;

  async function call(url, token, { method = 'GET', body } = {}) {
    let res;
    try {
      res = await fetch(url, {
        method,
        headers: { Authorization: `Bearer ${token}`, ...(body && { 'Content-Type': 'application/json' }) },
        body: body && JSON.stringify(body),
        signal: AbortSignal.timeout(10_000),
      });
    } catch {
      throw new MetaError('Could not reach Meta. Check your internet connection and try again.');
    }
    const data = await res.json().catch(() => ({}));
    if (!res.ok || data.error) throw new MetaError(data.error?.message ?? `Meta answered with status ${res.status}.`);
    return data;
  }

  return {
    ready: appSecrets.length > 0,

    isSigned(rawBody, header) {
      if (typeof header !== 'string') return false;
      const given = Buffer.from(header);
      return appSecrets.some((secret) => {
        const expected = Buffer.from(`sha256=${createHmac('sha256', secret).update(rawBody).digest('hex')}`);
        return given.length === expected.length && timingSafeEqual(given, expected);
      });
    },

    // Checks the token, turns on message notifications and returns who it belongs to.
    async connect({ type, token, phoneNumberId, businessAccountId }) {
      if (type === 'whatsapp') {
        const phone = await call(`${facebook}/${phoneNumberId}?fields=display_phone_number,verified_name`, token);
        await call(`${facebook}/${businessAccountId}/subscribed_apps`, token, { method: 'POST' });
        return { externalId: phoneNumberId, name: [phone.verified_name, phone.display_phone_number].filter(Boolean).join(', ') };
      }
      if (type === 'messenger') {
        // Only a Page has a category, so a personal token fails here.
        const page = await call(`${facebook}/me?fields=id,name,category`, token);
        await call(`${facebook}/${page.id}/subscribed_apps?subscribed_fields=messages`, token, { method: 'POST' });
        return { externalId: page.id, name: page.name };
      }
      const account = await call(`${instagram}/me?fields=user_id,username`, token);
      await call(`${instagram}/me/subscribed_apps?subscribed_fields=messages`, token, { method: 'POST' });
      return { externalId: String(account.user_id), name: `@${account.username}` };
    },

    async customerName(type, token, customerId) {
      const person = type === 'messenger'
        ? await call(`${facebook}/${customerId}?fields=first_name,last_name`, token)
        : await call(`${instagram}/${customerId}?fields=name,username`, token);
      return person.name || [person.first_name, person.last_name].filter(Boolean).join(' ') || person.username || null;
    },

    async send({ type, externalId, token, to, text }) {
      if (type === 'whatsapp') {
        const sent = await call(`${facebook}/${externalId}/messages`, token, {
          method: 'POST',
          body: { messaging_product: 'whatsapp', recipient_type: 'individual', to, type: 'text', text: { body: text } },
        });
        return sent.messages?.[0]?.id ?? null;
      }
      const base = type === 'messenger' ? facebook : instagram;
      const sent = await call(`${base}/${externalId}/messages`, token, {
        method: 'POST',
        body: { recipient: { id: to }, message: { text }, ...(type === 'messenger' && { messaging_type: 'RESPONSE' }) },
      });
      return sent.message_id ?? null;
    },
  };
}

// Turns any of Meta's three webhook formats into one list of customer messages.
export function readWebhook(payload) {
  const found = [];
  for (const entry of payload?.entry ?? []) {
    if (payload.object === 'whatsapp_business_account') {
      for (const { field, value } of entry.changes ?? []) {
        if (field !== 'messages') continue;
        for (const m of value.messages ?? []) {
          found.push({
            type: 'whatsapp', channelId: value.metadata?.phone_number_id, customerId: m.from, messageId: m.id,
            name: value.contacts?.find((c) => c.wa_id === m.from)?.profile?.name,
            text: m.text?.body, kind: m.type, at: Number(m.timestamp) * 1000,
          });
        }
      }
    } else if (payload.object === 'page' || payload.object === 'instagram') {
      for (const event of entry.messaging ?? []) {
        // An echo is a copy of something the business sent.
        if (!event.message || event.message.is_echo || event.message.is_deleted) continue;
        found.push({
          type: payload.object === 'page' ? 'messenger' : 'instagram',
          channelId: entry.id, customerId: event.sender?.id, messageId: event.message.mid,
          text: event.message.text, kind: event.message.attachments?.[0]?.type, at: Number(event.timestamp),
        });
      }
    }
  }
  return found.filter((m) => m.channelId && m.customerId && m.messageId);
}
