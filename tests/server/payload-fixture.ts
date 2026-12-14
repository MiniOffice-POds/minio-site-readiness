// Shared by the Zoho, plan email and submit tests: a plan submission, and a fake Zoho.
import { vi } from 'vitest';
import type { SubmissionPayload } from '../../src/server/airtable-fields';
import { priceRecommendation } from '../../src/assessment/core/pricing';
import { lookupLocation } from '../../src/assessment/core/location';
import type { Recommendation } from '../../src/assessment/core/types';

export const REC_ID = 'recABCDEFGHIJKLMN';

export function samplePayload(overrides: Partial<SubmissionPayload> = {}): SubmissionPayload {
  const location = lookupLocation('98101');
  if (!location) throw new Error('test setup: no location for 98101');
  const recommendation: Recommendation = {
    model: 'sixteen', method: 'shedMule', craneFrom: null, base: 'gravel',
    methodReason: null, baseReason: null, bathroom: 'none', kitchenette: false, dryKitchenette: false, amps: 30, door: 'standard',
    ramps: false, takeDown: null, hardSurface: false, toCheck: [], notes: [],
  };
  const answers = { zip: '98101', panelDistance: '25to50' as const };
  return {
    contact: { email: 'pat@minioffice.co', firstName: 'Pat', phone: '555-0100' },
    ctaHistory: ['design'],
    snapshot: {
      model: 'sixteen', rotation: 90, yardW: 40, yardD: 30, lot: { shape: 'rect' }, podX: 20, podY: 15,
      podUse: 'guest', qty: 1, objects: [],
    },
    answers, recommendation,
    cost: priceRecommendation(recommendation, location, answers),
    lead: { minWeeks: 8, maxWeeks: 10 },
    location,
    readable: {
      answers: 'ZIP: 98101', toCheck: 'Panel distance', costNotes: 'Estimate only',
      method: 'Shed mule', base: 'Gravel pad', leadTime: '8 to 10 weeks',
    },
    ...overrides,
  };
}

export const ZOHO_ENV = {
  ZOHO_CLIENT_ID: 'cid', ZOHO_CLIENT_SECRET: 'secret', ZOHO_REFRESH_TOKEN: 'refresh',
  ZOHO_MODE: 'test', TEST_ALLOWED_EMAILS: '',
  ZOHO_MAIL_FROM_EMAIL: 'plans@minioffice.co', ZOHO_MAIL_FROM_NAME: 'Mini·O',
  SITE_URL: 'https://readiness.example.test',
};

export interface ZohoCall { method: string; url: string; body: unknown }

export function isZohoUrl(url: string): boolean {
  return url.startsWith('https://www.zohoapis.com/') || url.startsWith('https://accounts.zoho.com/');
}

/** A fake Zoho. `existingLeadId` makes the email search find a lead; `fail: 'create'` makes lead creation answer 500. */
export function fakeZoho(opts: { existingLeadId?: string; fail?: 'create'; mailBody?: unknown } = {}) {
  const calls: ZohoCall[] = [];
  const json = (status: number, body: unknown) => ({ ok: status >= 200 && status < 300, status, json: async () => body });
  const fn = vi.fn(async (url: string, init?: { method?: string; body?: unknown }) => {
    const raw = typeof init?.body === 'string' ? init.body : undefined;
    calls.push({
      method: init?.method ?? 'GET', url,
      body: raw && !url.includes('/oauth/') ? JSON.parse(raw) : raw,
    });
    if (url.includes('/oauth/v2/token')) return json(200, { access_token: 'tok', expires_in: 3600 });
    if (url.includes('/Leads/search')) {
      if (opts.existingLeadId) return json(200, { data: [{ id: opts.existingLeadId }] });
      return { ok: true, status: 204, json: async () => { throw new Error('no body'); } };
    }
    if (url.endsWith('/Leads')) {
      return opts.fail === 'create'
        ? json(500, { message: 'boom' })
        : json(201, { data: [{ code: 'SUCCESS', details: { id: 'lead1' } }] });
    }
    if (url.endsWith('/Notes')) return json(201, { data: [{ code: 'SUCCESS' }] });
    if (url.endsWith('/actions/send_mail')) {
      return json(200, opts.mailBody ?? { data: [{ code: 'SUCCESS', details: { message_id: 'm1' }, status: 'success' }] });
    }
    throw new Error(`unexpected Zoho call: ${url}`);
  });
  const only = (re: RegExp) => calls.filter((c) => re.test(c.url) && !c.url.includes('/oauth/'));
  return { fn: fn as unknown as typeof fetch, calls, only };
}
