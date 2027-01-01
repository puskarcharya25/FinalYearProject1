// Example conversations, so a new workspace can see the dashboard at work.
// "in" is the customer, "out" is the team. Numbers are minutes after the first message.
const CONVERSATIONS = [
  { name: 'Aarati Gurung', channel: 'whatsapp', hoursAgo: 0.6, mine: false, lines: [['in', 0, 'Namaste, is the green kurta available in M?']] },
  { name: 'Bibek Tamang', channel: 'instagram', hoursAgo: 2, mine: true, lines: [['in', 0, 'Do you deliver to Pokhara?'], ['out', 6, 'Yes, it takes 2 to 3 days.'], ['in', 14, 'Great. Can I pay cash on delivery?']] },
  { name: 'Sunita Rai', channel: 'messenger', hoursAgo: 4, mine: true, lines: [['in', 0, 'What time do you close today?'], ['out', 9, 'We are open until 7 pm.']] },
  { name: 'Prakash Joshi', channel: 'whatsapp', hoursAgo: 7, mine: false, ticket: ['Wrong size delivered', 'high'], lines: [['in', 0, 'I ordered size 42 but received 40.'], ['in', 3, 'Order number is 1187.']] },
  { name: 'Manisha KC', channel: 'instagram', hoursAgo: 25, done: true, mine: true, lines: [['in', 0, 'Price of this bag please?'], ['out', 4, 'It is Rs 2,450.'], ['in', 8, 'I will take one.'], ['out', 12, 'Order placed, thank you!']] },
  { name: 'Roshan Magar', channel: 'whatsapp', hoursAgo: 29, mine: true, ticket: ['Refund not received', 'high'], lines: [['in', 0, 'My refund has not arrived yet.'], ['out', 18, 'I am checking with our accounts team.']] },
  { name: 'Kabita Thapa', channel: 'messenger', hoursAgo: 46, done: true, mine: true, lines: [['in', 0, 'Do you have gift wrapping?'], ['out', 11, 'We do, it is free over Rs 3,000.'], ['in', 20, 'Perfect.']] },
  { name: 'Dipesh Lama', channel: 'whatsapp', hoursAgo: 52, done: true, mine: true, lines: [['in', 0, 'Where is my parcel?'], ['out', 7, 'It left our Kathmandu store this morning.'], ['in', 10, 'Ok thanks'], ['in', 300, 'Received it.']] },
  { name: 'Nirmala Shahi', channel: 'instagram', hoursAgo: 73, mine: false, ticket: ['Restock request: blue shawl', 'low'], lines: [['in', 0, 'When will the blue shawl be back?'], ['out', 25, 'Next week. I will message you.']] },
  { name: 'Suman Bista', channel: 'whatsapp', hoursAgo: 78, done: true, mine: true, lines: [['in', 0, 'Can I change my delivery address?'], ['out', 5, 'Sure, send me the new one.'], ['in', 9, 'Lazimpat, near the French embassy.'], ['out', 12, 'Updated.']] },
  { name: 'Anjali Poudel', channel: 'messenger', hoursAgo: 98, done: true, mine: true, lines: [['in', 0, 'Is there a discount for bulk orders?'], ['out', 32, 'Yes, 10% for 10 pieces or more.']] },
  { name: 'Hari Adhikari', channel: 'whatsapp', hoursAgo: 102, done: true, mine: true, ticket: ['Invoice needed for order 1160', 'normal'], lines: [['in', 0, 'Please send a VAT bill.'], ['out', 15, 'Sent to your email.'], ['in', 22, 'Got it.']] },
  { name: 'Pooja Maharjan', channel: 'instagram', hoursAgo: 124, done: true, mine: true, lines: [['in', 0, 'Is this real leather?'], ['out', 8, 'Yes, full grain leather.'], ['in', 13, 'Can I see more photos?'], ['out', 17, 'Just sent them.'], ['in', 21, 'Beautiful, ordering now.']] },
];

export async function addSampleData(db, workspaceId, userId) {
  const now = Date.now();
  for (const c of CONVERSATIONS) {
    const start = now - c.hoursAgo * 3600_000;
    const at = (minutes) => new Date(start + minutes * 60_000);
    const { rows: [contact] } = await db.query(
      'INSERT INTO contacts (workspace_id, name, is_sample) VALUES ($1, $2, true) RETURNING id',
      [workspaceId, c.name],
    );
    const { rows: [conversation] } = await db.query(
      `INSERT INTO conversations
         (workspace_id, contact_id, channel, status, assigned_to, created_at, last_message_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING id`,
      [workspaceId, contact.id, c.channel, c.done ? 'resolved' : 'open',
        c.mine ? userId : null, at(0), at(c.lines.at(-1)[1])],
    );
    for (const [direction, minutes, body] of c.lines) {
      await db.query(
        'INSERT INTO messages (conversation_id, direction, body, created_at) VALUES ($1, $2, $3, $4)',
        [conversation.id, direction, body, at(minutes)],
      );
    }
    if (c.ticket) {
      await db.query(
        `INSERT INTO tickets (workspace_id, conversation_id, contact_id, title, priority, status, created_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7)`,
        [workspaceId, conversation.id, contact.id, ...c.ticket, c.done ? 'closed' : 'open', at(5)],
      );
    }
  }
}
