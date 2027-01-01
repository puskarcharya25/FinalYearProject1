import { createCipheriv, createDecipheriv, createHmac, randomBytes } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const keyFile = fileURLToPath(new URL('../.secret-key', import.meta.url));

// ENCRYPTION_KEY in production; on your own computer a key file is made for you.
export function loadKey(fromEnv, { isLocal = true } = {}) {
  if (!fromEnv && !isLocal) throw new Error('Set ENCRYPTION_KEY in server/.env. Create one with: openssl rand -hex 32');
  const text = fromEnv || (existsSync(keyFile) ? readFileSync(keyFile, 'utf8').trim() : '');
  if (text) {
    const key = Buffer.from(text, 'hex');
    if (!/^[0-9a-f]{64}$/i.test(text)) throw new Error('ENCRYPTION_KEY must be 64 hexadecimal characters.');
    return key;
  }
  const key = randomBytes(32);
  writeFileSync(keyFile, key.toString('hex'), { mode: 0o600 });
  return key;
}

// Channel access tokens are encrypted, so a copy of the database does not reveal them.
export function createVault(key) {
  return {
    encrypt(text) {
      const iv = randomBytes(12);
      const cipher = createCipheriv('aes-256-gcm', key, iv);
      const data = Buffer.concat([cipher.update(text, 'utf8'), cipher.final()]);
      return Buffer.concat([iv, cipher.getAuthTag(), data]).toString('base64');
    },
    decrypt(stored) {
      const raw = Buffer.from(stored, 'base64');
      const decipher = createDecipheriv('aes-256-gcm', key, raw.subarray(0, 12), { authTagLength: 16 });
      decipher.setAuthTag(raw.subarray(12, 28));
      return Buffer.concat([decipher.update(raw.subarray(28)), decipher.final()]).toString('utf8');
    },
    // The word Meta must repeat when it first checks the webhook address.
    webhookToken: createHmac('sha256', key).update('meta-webhook').digest('hex').slice(0, 32),
  };
}
