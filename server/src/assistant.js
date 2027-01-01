// Decides how to answer a customer. Python finds the meaning; the rules are here.

// How close a question must be before Optimus answers it.
export const CARE_LEVELS = { careful: 0.5, balanced: 0.36, eager: 0.26 };

export function createAi(url, { fetch = globalThis.fetch } = {}) {
  return {
    async analyze(message, entries) {
      const res = await fetch(`${url}/analyze`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message, entries }),
        signal: AbortSignal.timeout(8000),
      });
      if (!res.ok) throw new Error(`The assistant service answered ${res.status}`);
      return res.json();
    },
    async isUp() {
      try {
        return (await fetch(`${url}/health`, { signal: AbortSignal.timeout(1500) })).ok;
      } catch {
        return false;
      }
    },
  };
}

const rupees = (amount) => `Rs ${Number(amount).toLocaleString('en-IN', {
  minimumFractionDigits: Number.isInteger(Number(amount)) ? 0 : 2, maximumFractionDigits: 2,
})}`;

export function productAnswer({ name, price, stock }) {
  return `${name} is ${rupees(price)}. ${stock > 0 ? 'It is in stock.' : 'It is out of stock right now.'}`;
}

// Everything the business has taught Optimus, as one list of answers.
export async function loadKnowledge(pool, workspaceId) {
  const [profile, faqs, products] = await Promise.all([
    pool.query('SELECT * FROM business_profiles WHERE workspace_id = $1', [workspaceId]),
    pool.query('SELECT id, question, answer FROM faqs WHERE workspace_id = $1', [workspaceId]),
    pool.query('SELECT id, name, price, stock FROM products WHERE workspace_id = $1', [workspaceId]),
  ]);
  const about = profile.rows[0] ?? {};
  const topics = [
    ['hours', 'Opening hours, what time do you open and close?', about.hours],
    ['location', 'Where is your shop? Address and location', about.address],
    ['delivery', 'Do you deliver? Delivery time and charge', about.delivery],
    ['payment', 'How can I pay? Payment methods', about.payment],
  ].filter(([, , answer]) => answer);
  return [
    ...faqs.rows.map((f) => ({ id: f.id, kind: 'faq', question: f.question, answer: f.answer })),
    ...topics.map(([topic, question, answer]) => ({ id: topic, kind: 'profile', question, answer })),
    ...products.rows.map((p) => ({ id: p.id, kind: 'product', question: p.name, answer: productAnswer(p) })),
  ];
}

export async function loadSettings(pool, workspaceId) {
  const { rows: [row] } = await pool.query(
    `SELECT w.name AS "businessName", COALESCE(s.enabled, false) AS enabled,
            COALESCE(s.care, 'balanced') AS care, s.greeting, s.handover
       FROM workspaces w LEFT JOIN assistant_settings s ON s.workspace_id = w.id
      WHERE w.id = $1`, [workspaceId]);
  return {
    enabled: row.enabled,
    care: row.care,
    greeting: row.greeting ?? `Namaste! Welcome to ${row.businessName}. How can we help you?`,
    handover: row.handover ?? 'Thank you for your message. Someone from our team will reply soon.',
  };
}

// Returns { action: 'reply' | 'handover', text, reason, needsTicket }
export async function decide({ ai, message, knowledge, settings }) {
  const { intent, match } = await ai.analyze(
    message, knowledge.map(({ id, question }) => ({ id, question })),
  );
  const sure = (min) => intent.confidence >= min;
  const closest = match && knowledge.find((k) => k.id === match.id);
  const handover = (reason, needsTicket = false) => ({ action: 'handover', text: settings.handover, reason, needsTicket });
  const reply = (text, reason) => ({ action: 'reply', text, reason, needsTicket: false });

  if (intent.name === 'human' && sure(0.5)) return handover('The customer asked for a person.');
  // A complaint goes to a person unless the business wrote an answer for just that.
  if (intent.name === 'complaint' && sure(0.5) && !(closest?.kind === 'faq' && match.score >= 0.6)) {
    return handover('This sounds like a complaint.', true);
  }
  if (closest && match.score >= CARE_LEVELS[settings.care]) {
    return reply(closest.answer, `Matches “${closest.question}”.`);
  }
  const topic = sure(0.6) && knowledge.find((k) => k.kind === 'profile' && k.id === intent.name);
  if (topic) return reply(topic.answer, `A question about ${intent.name}.`);
  if (intent.name === 'greeting' && sure(0.5)) return reply(settings.greeting, 'A greeting.');
  if (intent.name === 'thanks' && sure(0.5)) return reply('You’re welcome!', 'A thank you.');
  return handover('No answer in Knowledge is close enough.');
}
