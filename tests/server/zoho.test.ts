import { describe, it, expect, beforeEach } from 'vitest';
import { syncZoho, resetZohoTokenCache } from '../../src/server/zoho';
import { samplePayload, ZOHO_ENV, REC_ID, fakeZoho } from './payload-fixture';

beforeEach(() => resetZohoTokenCache());

type Body = { data: Record<string, unknown>[] };

describe('syncZoho', () => {
  it('create path: search miss, create lead owned by Fred and tagged Test, note, one email', async () => {
    const z = fakeZoho();
    const res = await syncZoho(samplePayload(), REC_ID, true, ZOHO_ENV, z.fn);
    expect(res).toEqual({ ok: true, leadId: 'lead1' });

    expect(z.only(/Leads\/search/)[0]!.url).toContain('email=pat%40minioffice.co');
    const lead = (z.only(/\/Leads$/)[0]!.body as Body).data[0]!;
    expect(lead['Owner']).toEqual({ id: '6200281000021607177' });
    expect(lead['Tag']).toEqual([{ name: 'Readiness Assessment' }, { name: 'Test' }]);
    expect(lead['Email']).toBe('pat@minioffice.co');
    expect(lead['First_Name']).toBe('Pat');

    const note = String((z.only(/\/Leads\/lead1\/Notes$/)[0]!.body as Body).data[0]!['Note_Content']);
    expect(note).toContain(REC_ID);
    expect(note).toContain('ZIP: 98101');
    expect(note).toContain('Panel distance');

    const mails = z.only(/send_mail$/);
    expect(mails).toHaveLength(1);
    expect(mails[0]!.url).toBe('https://www.zohoapis.com/crm/v7/Leads/lead1/actions/send_mail');
    const sent = (mails[0]!.body as Body).data[0]!;
    expect(sent['from']).toEqual({ user_name: 'Mini·O', email: 'plans@minioffice.co' });
    expect(sent['to']).toEqual([{ user_name: 'Pat', email: 'pat@minioffice.co' }]);
    expect(sent['mail_format']).toBe('html');
    expect(String(sent['content'])).toContain(`rid=${REC_ID}`);
  });

  it('writes the pod count on the new lead as a string, like the Permit Guide', async () => {
    const z = fakeZoho();
    const p = samplePayload();
    await syncZoho({ ...p, snapshot: { ...p.snapshot, qty: 3 } }, REC_ID, true, ZOHO_ENV, z.fn);
    const lead = (z.only(/\/Leads$/)[0]!.body as Body).data[0]!;
    expect(lead['Amount_of_Pods']).toBe('3');
  });

  it('update path: finds the existing lead, adds a note, sends no email', async () => {
    const z = fakeZoho({ existingLeadId: 'old9' });
    const res = await syncZoho(samplePayload({ recordId: REC_ID }), REC_ID, false, ZOHO_ENV, z.fn);
    expect(res).toEqual({ ok: true, leadId: 'old9' });
    expect(z.only(/\/Leads$/)).toHaveLength(0);
    expect(z.only(/\/Leads\/old9\/Notes$/)).toHaveLength(1);
    expect(z.only(/send_mail$/)).toHaveLength(0);
  });

  it('update path with no lead yet: creates it, still no email', async () => {
    const z = fakeZoho();
    const res = await syncZoho(samplePayload({ recordId: REC_ID }), REC_ID, false, ZOHO_ENV, z.fn);
    expect(res.ok).toBe(true);
    expect(z.only(/\/Leads$/)).toHaveLength(1);
    expect(z.only(/send_mail$/)).toHaveLength(0);
  });

  it('test mode, address not allowed: lead created and tagged Test, no email', async () => {
    const z = fakeZoho();
    const p = samplePayload({ contact: { email: 'pat@example.com', firstName: 'Pat', phone: '' } });
    const res = await syncZoho(p, REC_ID, true, ZOHO_ENV, z.fn);
    expect(res.ok).toBe(true);
    const lead = (z.only(/\/Leads$/)[0]!.body as Body).data[0]!;
    expect(lead['Tag']).toContainEqual({ name: 'Test' });
    expect(z.only(/send_mail$/)).toHaveLength(0);
  });

  it('test mode: an address on TEST_ALLOWED_EMAILS gets the email', async () => {
    const z = fakeZoho();
    const p = samplePayload({ contact: { email: 'Pat@Example.com', firstName: 'Pat', phone: '' } });
    await syncZoho(p, REC_ID, true, { ...ZOHO_ENV, TEST_ALLOWED_EMAILS: 'x@y.co, pat@example.com' }, z.fn);
    expect(z.only(/send_mail$/)).toHaveLength(1);
  });

  it('live mode: owner by factory (WA West, TN East, unknown West), no Test tag, any address emailed', async () => {
    const owners: Record<string, string> = {};
    for (const factory of ['WA', 'TN', null] as const) {
      resetZohoTokenCache();
      const z = fakeZoho();
      const base = samplePayload({ contact: { email: 'pat@example.com', firstName: 'Pat', phone: '' } });
      const p = { ...base, location: base.location && { ...base.location, factory } };
      await syncZoho(p, REC_ID, true, { ...ZOHO_ENV, ZOHO_MODE: 'live' }, z.fn);
      const lead = (z.only(/\/Leads$/)[0]!.body as Body).data[0]!;
      owners[String(factory)] = (lead['Owner'] as { id: string }).id;
      expect(lead['Tag']).toEqual([{ name: 'Readiness Assessment' }]);
      expect(z.only(/send_mail$/)).toHaveLength(1);
    }
    expect(owners['WA']).toBe('6200281000000458582');
    expect(owners['TN']).toBe('6200281000032954019');
    expect(owners['null']).toBe('6200281000000458582');
  });

  it('returns the Zoho error when a call fails, and makes no retry', async () => {
    const z = fakeZoho({ fail: 'create' });
    const res = await syncZoho(samplePayload(), REC_ID, true, ZOHO_ENV, z.fn);
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.error).toMatch(/500.*boom/);
    expect(z.only(/\/Leads$/)).toHaveLength(1);
    expect(z.only(/send_mail$/)).toHaveLength(0);
  });

  it('treats a non-SUCCESS code in a 200 send_mail body as a failure, with the code and message', async () => {
    const z = fakeZoho({ mailBody: { data: [{ code: 'NO_PERMISSION', message: 'no permission to send', status: 'error' }] } });
    const res = await syncZoho(samplePayload(), REC_ID, true, ZOHO_ENV, z.fn);
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.error).toMatch(/NO_PERMISSION.*no permission to send/);
    expect(z.only(/send_mail$/)).toHaveLength(1);
  });

  it.each(['ZOHO_MAIL_FROM_EMAIL', 'ZOHO_MAIL_FROM_NAME', 'SITE_URL'] as const)(
    'a missing %s is an error once an email is due',
    async (name) => {
      const z = fakeZoho();
      const res = await syncZoho(samplePayload(), REC_ID, true, { ...ZOHO_ENV, [name]: undefined }, z.fn);
      expect(res.ok).toBe(false);
      if (!res.ok) expect(res.error).toContain(name);
      expect(z.only(/send_mail$/)).toHaveLength(0);
    },
  );

  it('a missing mail address is no error when no email is due', async () => {
    const z = fakeZoho({ existingLeadId: 'old9' });
    const res = await syncZoho(samplePayload(), REC_ID, false, { ...ZOHO_ENV, ZOHO_MAIL_FROM_EMAIL: undefined }, z.fn);
    expect(res.ok).toBe(true);
  });

  it('reports missing credentials as an error without calling Zoho', async () => {
    const z = fakeZoho();
    const res = await syncZoho(samplePayload(), REC_ID, true, { ...ZOHO_ENV, ZOHO_REFRESH_TOKEN: undefined }, z.fn);
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.error).toContain('ZOHO_REFRESH_TOKEN');
    expect(z.calls).toHaveLength(0);
  });

  const notJsonFor = (z: ReturnType<typeof fakeZoho>, part: string): typeof fetch =>
    ((url: string, init?: unknown) => url.includes(part)
      ? Promise.resolve({ ok: true, status: 200, json: async () => { throw new SyntaxError('Unexpected token <'); } })
      : (z.fn as unknown as (u: string, i?: unknown) => Promise<unknown>)(url, init)) as unknown as typeof fetch;

  it('a non-JSON 200 answer to the lead search is a recorded error with the status, and no new lead', async () => {
    const z = fakeZoho();
    const res = await syncZoho(samplePayload(), REC_ID, true, ZOHO_ENV, notJsonFor(z, '/Leads/search'));
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.error).toMatch(/not JSON.*200/);
    expect(z.only(/\/Leads$/)).toHaveLength(0);
    expect(z.only(/send_mail$/)).toHaveLength(0);
  });

  it('a non-JSON token answer is an error with the status', async () => {
    const z = fakeZoho();
    const res = await syncZoho(samplePayload(), REC_ID, true, ZOHO_ENV, notJsonFor(z, '/oauth/v2/token'));
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.error).toMatch(/not JSON.*200/);
  });

  it('a 204 answer to the lead search still means "no lead": one is created', async () => {
    const z = fakeZoho();
    const res = await syncZoho(samplePayload(), REC_ID, true, ZOHO_ENV, z.fn);
    expect(res.ok).toBe(true);
    expect(z.only(/\/Leads$/)).toHaveLength(1);
  });

  it('a URL or sentence in firstName never reaches the send_mail body; the email address is the name instead', async () => {
    const z = fakeZoho();
    const firstName = 'Visit http://evil.example/pay now';
    await syncZoho(samplePayload({ contact: { email: 'pat@minioffice.co', firstName, phone: '' } }), REC_ID, true, ZOHO_ENV, z.fn);
    const mail = z.only(/send_mail$/)[0]!;
    expect(JSON.stringify(mail.body)).not.toContain('evil');
    expect(((mail.body as Body).data[0]!['to'] as { user_name: string }[])[0]!.user_name).toBe('pat@minioffice.co');
  });

  it('a normal name with an accent, hyphen and apostrophe is used as the send_mail name', async () => {
    const z = fakeZoho();
    const firstName = "  María-José O'Neil ";
    await syncZoho(samplePayload({ contact: { email: 'pat@minioffice.co', firstName, phone: '' } }), REC_ID, true, ZOHO_ENV, z.fn);
    const to = ((z.only(/send_mail$/)[0]!.body as Body).data[0]!['to'] as { user_name: string }[])[0]!;
    expect(to.user_name).toBe("María-José O'Neil");
  });

  it('reuses one access token for the whole sync', async () => {
    const z = fakeZoho();
    await syncZoho(samplePayload(), REC_ID, true, ZOHO_ENV, z.fn);
    expect(z.calls.filter((c) => c.url.includes('/oauth/v2/token'))).toHaveLength(1);
  });
});
