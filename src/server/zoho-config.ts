// Zoho settings for the plan lead and email. Owner ids, test-mode rule and API defaults are copied from
// the Permit Guide's api/_lib/config.js (they are plain config there too). Secrets come from env vars only.
import type { Factory } from '../assessment/core/types';

export interface ZohoEnv {
  ZOHO_CLIENT_ID?: string;
  ZOHO_CLIENT_SECRET?: string;
  ZOHO_REFRESH_TOKEN?: string;
  /** 'live' sends leads to the reps and emails any client. Anything else is test mode. */
  ZOHO_MODE?: string;
  /** Comma-separated addresses that may receive the plan email in test mode, besides @minioffice.co. */
  TEST_ALLOWED_EMAILS?: string;
  /** The "from" of the plan email. Must be an address Zoho allows for sending. */
  ZOHO_MAIL_FROM_EMAIL?: string;
  ZOHO_MAIL_FROM_NAME?: string;
  /** Where this site is served, for the absolute spec-sheet links in the email. */
  SITE_URL?: string;
  ZOHO_ACCOUNTS_URL?: string;
  ZOHO_API_DOMAIN?: string;
  ZOHO_API_VERSION?: string;
}

// Lead owners. Test mode: Fred. Live: by closest factory (West = Matt, East = Lindsay).
export const ZOHO_OWNERS = {
  test: '6200281000021607177', // Fred
  west: '6200281000000458582', // Matt
  east: '6200281000032954019', // Lindsay
} as const;

const TEST_ALLOWED_DOMAIN = '@minioffice.co';

export type ZohoMode = 'test' | 'live';

export function zohoMode(env: ZohoEnv): ZohoMode {
  return (env.ZOHO_MODE ?? 'test').toLowerCase() === 'live' ? 'live' : 'test';
}

/** Test mode safety rail: the plan email only goes to @minioffice.co and the TEST_ALLOWED_EMAILS list. */
export function testModeAllows(env: ZohoEnv, email: string): boolean {
  const e = email.trim().toLowerCase();
  if (e.endsWith(TEST_ALLOWED_DOMAIN)) return true;
  return (env.TEST_ALLOWED_EMAILS ?? '').split(',').map((s) => s.trim().toLowerCase()).filter(Boolean).includes(e);
}

/** Test: Fred. Live: WA factory = West (Matt), TN = East (Lindsay), unknown = West. */
export function ownerId(mode: ZohoMode, factory: Factory | null | undefined): string {
  if (mode === 'test') return ZOHO_OWNERS.test;
  return factory === 'TN' ? ZOHO_OWNERS.east : ZOHO_OWNERS.west;
}

export interface ZohoConfig {
  clientId: string; clientSecret: string; refreshToken: string;
  accountsUrl: string; apiDomain: string; apiVersion: string;
}

/** Throws when the three credentials are not all set: a missing credential is an error, not a skip. */
export function zohoConfig(env: ZohoEnv): ZohoConfig {
  const { ZOHO_CLIENT_ID: clientId, ZOHO_CLIENT_SECRET: clientSecret, ZOHO_REFRESH_TOKEN: refreshToken } = env;
  if (!clientId || !clientSecret || !refreshToken) {
    throw new Error('Zoho is not configured (set ZOHO_CLIENT_ID, ZOHO_CLIENT_SECRET and ZOHO_REFRESH_TOKEN)');
  }
  return {
    clientId, clientSecret, refreshToken,
    accountsUrl: env.ZOHO_ACCOUNTS_URL || 'https://accounts.zoho.com',
    apiDomain: env.ZOHO_API_DOMAIN || 'https://www.zohoapis.com',
    apiVersion: env.ZOHO_API_VERSION || 'v7', // same default as the Permit Guide
  };
}
