import nodemailer from 'nodemailer';

// Sends email through SMTP. Without it, messages are printed in the terminal,
// but only on your own computer. Elsewhere this returns null.
export function createMailer({ smtpUrl, from }, appUrl) {
  if (smtpUrl) {
    const transport = nodemailer.createTransport(smtpUrl);
    return { send: (message) => transport.sendMail({ from, ...message }) };
  }
  if (!['localhost', '127.0.0.1'].includes(new URL(appUrl).hostname)) return null;
  return {
    printsToTerminal: true,
    send: async ({ to, subject, text }) => console.log(`\n--- Email to ${to}: ${subject}\n${text}\n---\n`),
  };
}
