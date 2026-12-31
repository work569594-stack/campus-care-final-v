import type { GoogleAuthStatus } from '../src/types/campus.ts';

export interface VerifiedGooglePayload {
  sub: string;
  email: string;
  emailVerified: boolean;
  hostedDomain: string | null;
  name: string | null;
  picture: string | null;
}

export interface GoogleConfig {
  clientId: string;
  clientSecret: string;
  workspaceDomain: string;
}

export function getGoogleConfig(): GoogleConfig {
  return {
    clientId: (process.env.GOOGLE_CLIENT_ID ?? '').trim(),
    clientSecret: (process.env.GOOGLE_CLIENT_SECRET ?? '').trim(),
    workspaceDomain: (process.env.GOOGLE_WORKSPACE_DOMAIN ?? '').trim().toLowerCase(),
  };
}

export function getGoogleAuthStatus(): GoogleAuthStatus {
  const cfg = getGoogleConfig();
  return {
    configured: Boolean(cfg.clientId),
    domainConfigured: Boolean(cfg.workspaceDomain),
    clientId: cfg.clientId || null,
    // Do NOT expose a guessed domain; only return if explicitly configured by operator
    workspaceDomainLabel: cfg.workspaceDomain || null,
  };
}

/**
 * Verifies a Google ID Token directly with Google's official tokeninfo endpoint.
 * Checks: issuer, audience (GOOGLE_CLIENT_ID), expiry, email verification, and
 * exact hosted domain (`hd`) claim against GOOGLE_WORKSPACE_DOMAIN when configured.
 */
export async function verifyGoogleIdToken(idToken: string): Promise<VerifiedGooglePayload> {
  const cfg = getGoogleConfig();
  if (!cfg.clientId) {
    throw new Error(
      'Google Workspace sign-in is not yet configured on this server. Please ask the administrator to set GOOGLE_CLIENT_ID and GOOGLE_WORKSPACE_DOMAIN.',
    );
  }
  if (!idToken || typeof idToken !== 'string' || idToken.length < 40) {
    throw new Error('Invalid Google authentication token.');
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8000);
  let res: Response;
  try {
    res = await fetch(
      `https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(idToken)}`,
      { method: 'GET', signal: controller.signal },
    );
  } catch {
    throw new Error('Unable to reach Google authentication servers. Please try again.');
  } finally {
    clearTimeout(timeout);
  }

  if (!res.ok) {
    throw new Error('Google sign-in token could not be verified or has expired.');
  }

  const data = (await res.json()) as Record<string, string | undefined>;
  const iss = data.iss ?? '';
  const aud = data.aud ?? '';
  const exp = Number(data.exp ?? '0');
  const emailVerified = data.email_verified === 'true';
  const sub = (data.sub ?? '').trim();
  const email = (data.email ?? '').trim().toLowerCase();
  const hostedDomain = (data.hd ?? '').trim().toLowerCase() || null;

  if (iss !== 'https://accounts.google.com' && iss !== 'accounts.google.com') {
    throw new Error('Invalid Google token issuer.');
  }
  if (aud !== cfg.clientId) {
    throw new Error('Google token audience mismatch.');
  }
  if (!Number.isFinite(exp) || exp * 1000 <= Date.now()) {
    throw new Error('Google sign-in token has expired. Please try again.');
  }
  if (!sub || !email) {
    throw new Error('Google token is missing required account claims.');
  }
  if (!emailVerified) {
    throw new Error('Your Google account email must be verified before signing in.');
  }

  if (cfg.workspaceDomain) {
    if (!hostedDomain || hostedDomain !== cfg.workspaceDomain) {
      throw new Error(
        `Access restricted to authorized Google Workspace accounts (${cfg.workspaceDomain}).`,
      );
    }
    if (!email.endsWith(`@${cfg.workspaceDomain}`)) {
      throw new Error(
        `Access restricted to authorized institutional email accounts (${cfg.workspaceDomain}).`,
      );
    }
  } else {
    // Require a hosted Workspace domain claim even if the operator hasn't pinned one yet
    // when strictly configured; if workspaceDomain is unset, reject personal consumer accounts
    // to avoid opening institutional registration accidentally.
    throw new Error(
      'Institutional Google Workspace domain restriction (GOOGLE_WORKSPACE_DOMAIN) has not been configured yet by the administrator.',
    );
  }

  return {
    sub,
    email,
    emailVerified,
    hostedDomain,
    name: data.name?.trim() || null,
    picture: data.picture?.trim() || null,
  };
}
