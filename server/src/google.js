import { CodeChallengeMethod, OAuth2Client } from 'google-auth-library';

// Wraps Google's sign-in. Returns null until both credentials are set.
export function createGoogle({ clientId, clientSecret }, appUrl) {
  if (!clientId || !clientSecret) return null;
  const client = new OAuth2Client({
    clientId,
    clientSecret,
    redirectUri: `${appUrl}/api/auth/google/callback`,
  });

  return {
    async begin(state, nonce) {
      const { codeVerifier, codeChallenge } = await client.generateCodeVerifierAsync();
      const url = client.generateAuthUrl({
        scope: ['openid', 'email', 'profile'],
        prompt: 'select_account',
        state,
        nonce,
        code_challenge: codeChallenge,
        code_challenge_method: CodeChallengeMethod.S256,
      });
      return { url, codeVerifier };
    },

    async finish(code, codeVerifier, nonce) {
      const { tokens } = await client.getToken({ code, codeVerifier });
      // Checks Google's signature, the expiry and that the token is for this app.
      const ticket = await client.verifyIdToken({ idToken: tokens.id_token, audience: clientId });
      const p = ticket.getPayload();
      if (p.nonce !== nonce) throw new Error('Google sign-in nonce did not match');
      return {
        sub: p.sub, email: p.email, emailVerified: p.email_verified === true,
        name: p.name, avatarUrl: p.picture,
      };
    },
  };
}
