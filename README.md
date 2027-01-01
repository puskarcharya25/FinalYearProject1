# FinalYearProject1

**Optimus** is a shared inbox for businesses that talk to customers on WhatsApp, Instagram and Messenger.

## What it does

- **Accounts:** sign up, log in, Continue with Google, and reset a forgotten password
- **Contacts:** everyone who messaged you, with search, notes, conversations and tickets
- **Tickets:** priority, due date, contact and owner. A customer complaint opens one automatically
- **Channels:** connect WhatsApp, Instagram and Messenger through Meta's APIs and webhooks
- **Knowledge and Shop:** the business details, answers and products that Optimus may use
- **Assistant:** answers easy questions in English and romanised Nepali, and passes the rest to a person
- **Analytics:** live numbers from PostgreSQL through Socket.IO

Still to come: the Inbox, where people read and answer messages themselves, and inviting teammates.

| Layer | Technology |
|---|---|
| Frontend | React, Tailwind CSS, Vite |
| Backend | Node.js, Express, Socket.IO |
| Database | PostgreSQL |
| AI | Python, scikit-learn |
| Integration | Meta Graph API and webhooks |

## Run it

You need Node.js 22.12 or newer, PostgreSQL 13 or newer, and Python 3.10 or newer.

1. Install the packages:

   ```sh
   npm install
   ```

2. Copy `server/.env.example` to `server/.env`.

3. Start a database. With Docker:

   ```sh
   docker compose up -d
   ```

   Without Docker, if PostgreSQL is already running on your computer:

   ```sh
   npm run db:setup
   ```

   If you already have a database called `optimus` from another project, change the name at the end of `DATABASE_URL` first, for example to `optimus_inbox`.

4. Install the assistant. You only do this once:

   ```sh
   npm run ai:setup
   ```

5. Start the app, then open http://localhost:5173:

   ```sh
   npm run dev
   ```

The tables are created on the first start. A new account has no conversations, so open **Analytics** and use **Add sample data** to see it filled in.

## Set up Continue with Google

Google needs to know your app before it lets people log in with it.

1. Open the [Google Cloud Console](https://console.cloud.google.com/) and create a project.
2. Set up the OAuth consent screen: choose **External**, then add an app name and your email. While the app is in testing, add each Gmail address that will log in as a test user.
3. Create an **OAuth client ID** of type **Web application**.
4. Under **Authorized redirect URIs**, add exactly:

   ```
   http://localhost:5173/api/auth/google/callback
   ```

5. Put the client ID and client secret in `server/.env` as `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`, then restart the app.

Never commit `server/.env`. Git already ignores it.

If someone signed up with a password and later uses Google with the same email, the app asks for their password once before connecting the two. Emails are not verified at sign-up, so this stops anyone from joining an account that isn't theirs.

## How the assistant decides

The code is in `ai/model.py` (understanding) and `server/src/assistant.js` (rules).

1. A logistic regression classifier, trained on `ai/data/intents.csv`, says what the customer wants: price, delivery, a complaint and so on.
2. TF-IDF and cosine similarity find the closest question among your own answers and products.
3. Complaints, and people asking for a person, go to your team. A complaint also opens a ticket.
4. If a question is close enough, Optimus sends your answer word for word. Otherwise it says someone will reply, once.

It never writes answers of its own. `npm run ai:test` runs its tests and measures the classifier with 5-fold cross-validation. The training file holds 210 example messages written for this project, not real customer messages, so add real ones to `intents.csv` and measure again before relying on the numbers.

## Connect real channels

You need an app at [developers.facebook.com](https://developers.facebook.com/apps) with WhatsApp, Messenger or Instagram added, and a public HTTPS address for this server. While developing, a tunnel to port 4000 works, for example `cloudflared tunnel --url http://localhost:4000`.

1. In `server/.env`, set `META_APP_SECRET` (and `INSTAGRAM_APP_SECRET` if you use Instagram) and set `PUBLIC_URL` to the public address. Restart.
2. Open **Channels** in Optimus. Copy the callback URL and verify token into Webhooks in your Meta app, and subscribe to `messages`.
3. Choose **Connect** for a channel and paste the values it asks for.

Until Meta has reviewed your app, it can only exchange messages with people who have a role in the app or are added as testers. Tokens can expire. If a reply fails, the reason is shown on the Channels page.

## Password reset emails

Set `SMTP_URL` and `MAIL_FROM` in `server/.env`. Without them, the reset link is printed in the terminal, but only when the app runs on your own computer.

## Tests

The tests empty their database, so they use a separate one whose name ends in `_test`.

```sh
docker compose exec db createdb -U optimus optimus_test
npm test
```

Set `TEST_DATABASE_URL` to use a different database.

## Production

Set `APP_URL` in `server/.env` to your public HTTPS address, set `ENCRYPTION_KEY` and keep a copy of it (without it, channels must be connected again), and add `<APP_URL>/api/auth/google/callback` to the redirect URIs in Google. Then run `npm run build` and `npm start`: the server hosts both the website and the API. Run the assistant beside it with `npm run ai`.

## Folders

```
client/src/pages        One file for each screen
client/src/components   Shared interface pieces
server/src/routes       The API, one file for each section
server/src/google.js    Google sign-in
server/src/messages.js  Receives customer messages and replies
server/src/meta.js      WhatsApp, Instagram and Messenger
server/src/schema.sql   Database tables
ai                      The Python assistant
server/test             Tests
```
