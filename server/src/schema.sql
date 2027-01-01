-- Runs on every start, so each statement must be safe to repeat.

CREATE TABLE IF NOT EXISTS users (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name          text NOT NULL,
  email         text NOT NULL,
  password_hash text,            -- null for people who only use Google
  google_sub    text UNIQUE,     -- Google's permanent id for the account
  avatar_url    text,
  created_at    timestamptz NOT NULL DEFAULT now(),
  CHECK (password_hash IS NOT NULL OR google_sub IS NOT NULL)
);
CREATE UNIQUE INDEX IF NOT EXISTS users_email_key ON users (lower(email));

-- One business. Teammates share its conversations and tickets.
CREATE TABLE IF NOT EXISTS workspaces (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name       text NOT NULL,
  timezone   text NOT NULL DEFAULT 'Asia/Kathmandu',
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS workspace_members (
  workspace_id uuid NOT NULL REFERENCES workspaces ON DELETE CASCADE,
  user_id      uuid NOT NULL REFERENCES users ON DELETE CASCADE,
  role         text NOT NULL DEFAULT 'agent' CHECK (role IN ('owner', 'agent')),
  created_at   timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (workspace_id, user_id)
);
CREATE INDEX IF NOT EXISTS workspace_members_user ON workspace_members (user_id);

-- Only a hash of the cookie is stored, so a leaked table cannot sign anyone in.
CREATE TABLE IF NOT EXISTS sessions (
  token_hash text PRIMARY KEY,
  user_id    uuid NOT NULL REFERENCES users ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL
);
CREATE INDEX IF NOT EXISTS sessions_user ON sessions (user_id);

-- A Google account waiting for its owner to confirm an existing password.
CREATE TABLE IF NOT EXISTS pending_google_links (
  token_hash text PRIMARY KEY,
  user_id    uuid NOT NULL REFERENCES users ON DELETE CASCADE,
  google_sub text NOT NULL,
  avatar_url text,
  expires_at timestamptz NOT NULL
);

CREATE TABLE IF NOT EXISTS contacts (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL REFERENCES workspaces ON DELETE CASCADE,
  name         text NOT NULL,
  is_sample    boolean NOT NULL DEFAULT false,
  created_at   timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS contacts_workspace ON contacts (workspace_id);

CREATE TABLE IF NOT EXISTS conversations (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id    uuid NOT NULL REFERENCES workspaces ON DELETE CASCADE,
  contact_id      uuid NOT NULL REFERENCES contacts ON DELETE CASCADE,
  channel         text NOT NULL CHECK (channel IN ('whatsapp', 'instagram', 'messenger')),
  status          text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'resolved')),
  assigned_to     uuid REFERENCES users ON DELETE SET NULL,
  created_at      timestamptz NOT NULL DEFAULT now(),
  last_message_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS conversations_recent ON conversations (workspace_id, last_message_at DESC);
CREATE INDEX IF NOT EXISTS conversations_contact ON conversations (contact_id);

CREATE TABLE IF NOT EXISTS messages (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id uuid NOT NULL REFERENCES conversations ON DELETE CASCADE,
  direction       text NOT NULL CHECK (direction IN ('in', 'out')),
  body            text NOT NULL,
  created_at      timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS messages_conversation ON messages (conversation_id, created_at);

CREATE TABLE IF NOT EXISTS tickets (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id    uuid NOT NULL REFERENCES workspaces ON DELETE CASCADE,
  conversation_id uuid REFERENCES conversations ON DELETE CASCADE,
  title           text NOT NULL,
  status          text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'closed')),
  priority        text NOT NULL DEFAULT 'normal' CHECK (priority IN ('low', 'normal', 'high')),
  created_at      timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS tickets_workspace ON tickets (workspace_id, status);

-- Contacts, tickets and messages gained these columns after the first version.
ALTER TABLE contacts
  ADD COLUMN IF NOT EXISTS phone text,
  ADD COLUMN IF NOT EXISTS email text,
  ADD COLUMN IF NOT EXISTS notes text;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns
                  WHERE table_schema = current_schema() AND table_name = 'tickets' AND column_name = 'contact_id') THEN
    ALTER TABLE tickets ADD COLUMN contact_id uuid REFERENCES contacts ON DELETE CASCADE;
    UPDATE tickets t SET contact_id = c.contact_id FROM conversations c WHERE c.id = t.conversation_id;
  END IF;
END $$;
ALTER TABLE tickets
  ADD COLUMN IF NOT EXISTS details text,
  ADD COLUMN IF NOT EXISTS due_on date,
  ADD COLUMN IF NOT EXISTS assigned_to uuid REFERENCES users ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS tickets_contact ON tickets (contact_id);

CREATE TABLE IF NOT EXISTS password_resets (
  token_hash text PRIMARY KEY,
  user_id    uuid NOT NULL REFERENCES users ON DELETE CASCADE,
  expires_at timestamptz NOT NULL
);

-- A connected WhatsApp number, Instagram account or Facebook Page.
CREATE TABLE IF NOT EXISTS channels (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL REFERENCES workspaces ON DELETE CASCADE,
  type         text NOT NULL CHECK (type IN ('whatsapp', 'instagram', 'messenger')),
  external_id  text NOT NULL,    -- Meta's id for the number, account or Page
  name         text NOT NULL,
  token        text NOT NULL,    -- encrypted, see secrets.js
  auto_reply   boolean NOT NULL DEFAULT true,
  last_error   text,
  created_at   timestamptz NOT NULL DEFAULT now(),
  UNIQUE (type, external_id)
);
CREATE INDEX IF NOT EXISTS channels_workspace ON channels (workspace_id);

ALTER TABLE conversations
  ADD COLUMN IF NOT EXISTS channel_id uuid REFERENCES channels ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS customer_id text,
  ADD COLUMN IF NOT EXISTS handed_over_at timestamptz;
CREATE UNIQUE INDEX IF NOT EXISTS conversations_customer ON conversations (channel_id, customer_id);

ALTER TABLE messages
  ADD COLUMN IF NOT EXISTS external_id text,
  ADD COLUMN IF NOT EXISTS sent_by text CHECK (sent_by IN ('assistant', 'handover'));
CREATE UNIQUE INDEX IF NOT EXISTS messages_external ON messages (external_id);

-- What Optimus knows about a business.
CREATE TABLE IF NOT EXISTS business_profiles (
  workspace_id uuid PRIMARY KEY REFERENCES workspaces ON DELETE CASCADE,
  hours        text,
  address      text,
  delivery     text,
  payment      text
);
CREATE TABLE IF NOT EXISTS faqs (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL REFERENCES workspaces ON DELETE CASCADE,
  question     text NOT NULL,
  answer       text NOT NULL,
  created_at   timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS faqs_workspace ON faqs (workspace_id);

CREATE TABLE IF NOT EXISTS products (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL REFERENCES workspaces ON DELETE CASCADE,
  name         text NOT NULL,
  price        numeric(12, 2) NOT NULL CHECK (price >= 0),
  stock        integer NOT NULL DEFAULT 0 CHECK (stock >= 0),
  created_at   timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS products_workspace ON products (workspace_id);

CREATE TABLE IF NOT EXISTS assistant_settings (
  workspace_id uuid PRIMARY KEY REFERENCES workspaces ON DELETE CASCADE,
  enabled      boolean NOT NULL DEFAULT false,
  care         text NOT NULL DEFAULT 'balanced' CHECK (care IN ('careful', 'balanced', 'eager')),
  greeting     text,
  handover     text
);
