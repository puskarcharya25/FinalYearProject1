# FinalYearProject1

**Optimus** is a shared inbox for businesses that talk to customers on WhatsApp, Instagram and Messenger.

## What works now

- Sign up, log in and log out with email and password
- Continue with Google
- A home page with setup steps. Sections that aren't built yet open a Coming soon page
- An analytics page that reads from PostgreSQL and updates live through Socket.IO

Still to come: connecting the Meta channels, the inbox, contacts and tickets pages, password reset, and the AI service (Python and scikit-learn).

| Layer | Technology |
|---|---|
| Frontend | React, Tailwind CSS, Vite |
| Backend | Node.js, Express, Socket.IO |
| Database | PostgreSQL |

## Run it

You need Node.js 22.12 or newer and PostgreSQL 13 or newer.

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

4. Start the app, then open http://localhost:5173:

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

## Tests

The tests empty their database, so they use a separate one whose name ends in `_test`.

```sh
docker compose exec db createdb -U optimus optimus_test
npm test
```

Set `TEST_DATABASE_URL` to use a different database.

## Production

Set `APP_URL` in `server/.env` to your public HTTPS address, and add `<APP_URL>/api/auth/google/callback` to the redirect URIs in Google. Then run `npm run build` and `npm start`: the server hosts both the website and the API.

## Folders

```
client/src/pages        Login, sign-up, home, analytics and coming soon screens
client/src/components   Shared interface pieces
server/src/routes       API for accounts and the dashboard
server/src/google.js    Google sign-in
server/src/schema.sql   Database tables
server/test             Tests
```
