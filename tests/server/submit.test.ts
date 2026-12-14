import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { handleSubmit } from '../../src/server/submit-handler';
import { buildFields } from '../../src/server/airtable-fields';
import type { SubmissionPayload } from '../../src/server/airtable-fields';
import { priceRecommendation } from '../../src/assessment/core/pricing';
import { lookupLocation } from '../../src/assessment/core/location';
import type { Recommendation } from '../../src/assessment/core/types';
import { fakeZoho, isZohoUrl, ZOHO_ENV } from './payload-fixture';
import { resetZohoTokenCache } from '../../src/server/zoho';
import { buildReadable } from '../../src/assessment/ui/print';
import { questionCopy } from '../../src/assessment/ui/questions-copy';

const TABLE_URL = 'https://api.airtable.com/v0/appj87SHEgZafCMC2/Submissions';
const REC_ID = 'recABCDEFGHIJKLMN';

function payload(overrides: Partial<SubmissionPayload> = {}): SubmissionPayload {
  const location = lookupLocation('98101');
  if (!location) throw new Error('test setup: no location for 98101');
  const recommendation: Recommendation = {
    model: 'sixteen', method: 'shedMule', craneFrom: null, base: 'gravel',
    methodReason: null, baseReason: null, bathroom: 'none', kitchenette: false, dryKitchenette: false, amps: 30, door: 'standard',
    ramps: false, takeDown: null, hardSurface: false, toCheck: [], notes: [],
  };
  const answers = { zip: '98101', panelDistance: '25to50' as const };
  return {
    contact: { email: 'pat@example.com', firstName: 'Pat', phone: '555-0100' },
    ctaHistory: ['design'],
    snapshot: {
      model: 'sixteen', rotation: 90, yardW: 40, yardD: 30, lot: { shape: 'rect' }, podX: 20, podY: 15,
      podUse: 'guest', qty: 1, objects: [],
    },
    answers,
    recommendation,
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

function okResponse(id = REC_ID, stored: Record<string, string> = {}) {
  const fields = { 'Email': 'pat@example.com', 'First Name': 'Pat', 'Phone': '555-0100', ...stored };
  return { ok: true, status: 200, json: async () => ({ id, fields }) };
}

describe('submit handler', () => {
  const realFetch = globalThis.fetch;
  const realPat = process.env.AIRTABLE_PAT;
  let fetchMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    fetchMock = vi.fn();
    globalThis.fetch = fetchMock as unknown as typeof fetch;
    process.env.AIRTABLE_PAT = 'test-pat';
    zoho = fakeZoho();
    resetZohoTokenCache();
  });

  afterEach(() => {
    globalThis.fetch = realFetch;
    if (realPat === undefined) delete process.env.AIRTABLE_PAT;
    else process.env.AIRTABLE_PAT = realPat;
  });

  // Zoho calls go to a fake Zoho; every other call goes to fetchMock (Airtable).
  let zoho = fakeZoho();
  const routed = ((url: string, init?: unknown) =>
    isZohoUrl(url) ? (zoho.fn as unknown as (u: string, i?: unknown) => unknown)(url, init) : globalThis.fetch(url, init as RequestInit)) as unknown as typeof fetch;
  const call = (req: { method: string; body: string | null }) =>
    handleSubmit(req, { AIRTABLE_PAT: process.env.AIRTABLE_PAT, ...ZOHO_ENV }, routed);
  const post = (body: unknown) => call({ method: 'POST', body: JSON.stringify(body) });

  it('creates a record', async () => {
    fetchMock.mockResolvedValue(okResponse());
    const res = await post(payload());
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ id: REC_ID });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe(TABLE_URL);
    expect(init.method).toBe('POST');
    expect(init.headers.Authorization).toBe('Bearer test-pat');
    const sent = JSON.parse(init.body);
    expect(sent.typecast).toBe(true);
    expect(sent.fields['Submission Date']).toBeTruthy();
  });

  it('updates an existing record', async () => {
    fetchMock.mockResolvedValue(okResponse());
    const res = await post(payload({ recordId: REC_ID, ctaHistory: ['design', 'talk'] }));
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ id: REC_ID });
    expect(fetchMock).toHaveBeenCalledTimes(2);
    const [getUrl, getInit] = fetchMock.mock.calls[0];
    expect(getUrl).toBe(`${TABLE_URL}/${REC_ID}`);
    expect(getInit.method).toBe('GET');
    const [url, init] = fetchMock.mock.calls[1];
    expect(url).toBe(`${TABLE_URL}/${REC_ID}`);
    expect(init.method).toBe('PATCH');
    const sent = JSON.parse(init.body);
    expect(sent.fields).not.toHaveProperty('Submission Date');
    expect(sent.fields['Buttons Clicked']).toBe('design, talk');
  });

  it('syncs Zoho after the save: lead, note and the plan email with the new record id', async () => {
    fetchMock.mockResolvedValue(okResponse());
    const res = await post(payload({ contact: { email: 'pat@minioffice.co', firstName: 'Pat', phone: '' } }));
    expect(res.status).toBe(200);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(zoho.only(/\/Leads$/)).toHaveLength(1);
    expect(zoho.only(/\/Notes$/)).toHaveLength(1);
    const mails = zoho.only(/send_mail$/);
    expect(mails).toHaveLength(1);
    expect(JSON.stringify(mails[0]!.body)).toContain(`rid=${REC_ID}`);
  });

  it('an update adds a note to the Zoho lead and sends no email', async () => {
    fetchMock.mockResolvedValue(okResponse());
    zoho = fakeZoho({ existingLeadId: 'old9' });
    const res = await post(payload({ recordId: REC_ID }));
    expect(res.status).toBe(200);
    expect(zoho.only(/\/Leads\/old9\/Notes$/)).toHaveLength(1);
    expect(zoho.only(/send_mail$/)).toHaveLength(0);
  });

  it('an update with a different contact.email PATCHes no contact fields and searches Zoho by the stored email', async () => {
    fetchMock.mockResolvedValue(okResponse());
    zoho = fakeZoho({ existingLeadId: 'old9' });
    const p = payload({ recordId: REC_ID });
    const res = await post({ ...p, contact: { email: 'attacker@evil.example', firstName: 'Mallory', phone: '999' } });
    expect(res.status).toBe(200);
    const patch = fetchMock.mock.calls.find(([, init]) => init.method === 'PATCH')!;
    const fields = JSON.parse(patch[1].body).fields as Record<string, unknown>;
    for (const name of ['Email', 'First Name', 'Phone']) expect(fields).not.toHaveProperty(name);
    expect(fields['Buttons Clicked']).toBe('design');
    const search = zoho.only(/Leads\/search/)[0]!.url;
    expect(search).toContain('email=pat%40example.com');
    expect(search).not.toContain('evil');
  });

  it('an update whose Airtable read fails returns that error and changes nothing', async () => {
    fetchMock.mockResolvedValue({ ok: false, status: 404, json: async () => ({ error: { message: 'Record not found' } }) });
    const errorLog = vi.spyOn(console, 'error').mockImplementation(() => {});
    const res = await post(payload({ recordId: REC_ID }));
    expect(res.status).toBe(404);
    expect((res.body as { error: string }).error).toContain('Record not found');
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0][1].method).toBe('GET');
    expect(zoho.calls).toHaveLength(0);
    errorLog.mockRestore();
  });

  it('an update whose stored record has no valid email is an error, not a fallback to the payload', async () => {
    fetchMock.mockResolvedValue(okResponse(REC_ID, { Email: '' }));
    const errorLog = vi.spyOn(console, 'error').mockImplementation(() => {});
    const res = await post(payload({ recordId: REC_ID }));
    expect(res.status).toBe(502);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(zoho.calls).toHaveLength(0);
    errorLog.mockRestore();
  });

  it('test mode with pat@example.com: lead created, no email', async () => {
    fetchMock.mockResolvedValue(okResponse());
    const res = await post(payload());
    expect(res.status).toBe(200);
    expect(zoho.only(/\/Leads$/)).toHaveLength(1);
    expect(zoho.only(/send_mail$/)).toHaveLength(0);
  });

  it('a Zoho 500 still returns 200 with the id, and appends the error to Cost Notes', async () => {
    fetchMock.mockResolvedValue(okResponse());
    zoho = fakeZoho({ fail: 'create' });
    const errorLog = vi.spyOn(console, 'error').mockImplementation(() => {});
    const res = await post(payload());
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ id: REC_ID });
    expect(fetchMock).toHaveBeenCalledTimes(2);
    const [url, init] = fetchMock.mock.calls[1];
    expect(url).toBe(`${TABLE_URL}/${REC_ID}`);
    expect(init.method).toBe('PATCH');
    const costNotes = JSON.parse(init.body).fields['Cost Notes'] as string;
    expect(costNotes).toContain('Estimate only');
    expect(costNotes).toMatch(/Zoho error: .*500.*boom/);
    expect(errorLog).toHaveBeenCalled();
    errorLog.mockRestore();
  });

  it('a Zoho failure whose record update also fails is logged, and the client still gets 200', async () => {
    fetchMock.mockResolvedValueOnce(okResponse()).mockResolvedValueOnce({ ok: false, status: 422, json: async () => ({ error: { message: 'nope' } }) });
    zoho = fakeZoho({ fail: 'create' });
    const errorLog = vi.spyOn(console, 'error').mockImplementation(() => {});
    const res = await post(payload());
    expect(res.status).toBe(200);
    expect(errorLog.mock.calls.flat().join(' ')).toContain('Could not record the Zoho error');
    errorLog.mockRestore();
  });

  it('rejects a bad record id', async () => {
    const res = await post(payload({ recordId: 'rec123' }));
    expect(res.status).toBe(400);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  // 'save' was the "Save my plan" button, removed in v4: it is now an unknown cta like any other.
  it.each([['save'], ['bogus'], [42]])('rejects the unknown cta %j', async (cta) => {
    const res = await post({ ...payload(), ctaHistory: [cta] });
    expect(res.status).toBe(400);
    expect(res.body).toEqual({ error: `Invalid submission: Unknown cta: ${String(cta)}` });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('rejects a ctaHistory that is not a list', async () => {
    const res = await post({ ...payload(), ctaHistory: 'design' });
    expect(res.status).toBe(400);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('rejects a missing email', async () => {
    const p = payload();
    const res = await post({ ...p, contact: { ...p.contact, email: '' } });
    expect(res.status).toBe(400);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('rejects an invalid email', async () => {
    const p = payload();
    const res = await post({ ...p, contact: { ...p.contact, email: 'not-an-email' } });
    expect(res.status).toBe(400);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('rejects invalid JSON', async () => {
    const res = await call({ method: 'POST', body: '{nope' });
    expect(res.status).toBe(400);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('rejects an empty body', async () => {
    const res = await call({ method: 'POST', body: null });
    expect(res.status).toBe(400);
  });

  it('rejects a payload missing its plan data', async () => {
    const res = await post({ contact: { email: 'pat@example.com', firstName: '', phone: '' } });
    expect(res.status).toBe(400);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('answers OPTIONS with 204 and other methods with 405', async () => {
    expect((await call({ method: 'OPTIONS', body: null })).status).toBe(204);
    expect((await call({ method: 'GET', body: null })).status).toBe(405);
  });

  it('returns 500 when the token is missing', async () => {
    delete process.env.AIRTABLE_PAT;
    const res = await post(payload());
    expect(res.status).toBe(500);
    expect((res.body as { error: string }).error).toBe('Server misconfiguration');
  });

  it("returns Airtable's error message and status", async () => {
    fetchMock.mockResolvedValue({
      ok: false, status: 422,
      json: async () => ({ error: { type: 'UNKNOWN_FIELD_NAME', message: 'Unknown field name: "ZIP"' } }),
    });
    const res = await post(payload());
    expect(res.status).toBe(422);
    expect((res.body as { error: string }).error).toContain('Unknown field name');
  });

  it('returns a plain message when Airtable replies with something that is not JSON', async () => {
    fetchMock.mockResolvedValue({
      ok: false, status: 502,
      json: async () => { throw new SyntaxError('Unexpected token < in JSON at position 0'); },
    });
    const res = await post(payload());
    expect(res.status).toBe(502);
    expect((res.body as { error: string }).error).toBe('Airtable returned an unexpected response (status 502)');
  });
});

describe('buildFields', () => {
  it('maps fields', () => {
    const f = buildFields(payload(), true);
    expect(f['Email']).toBe('pat@example.com');
    expect(f['First Name']).toBe('Pat');
    expect(f['Phone']).toBe('555-0100');
    expect(f['Buttons Clicked']).toBe('design');
    expect(f['ZIP']).toBe('98101');
    expect(f['State']).toBe('Washington');
    expect(f['Price Region']).toBe('WA');
    expect(f['In Coverage']).toBe(true);
    expect(f['Pod Model']).toBe('The Sixteen');
    expect(f['Pod Use']).toBe('Guest Suite');
    expect(f['Yard Dimensions']).toBe('40 x 30 ft');
    expect(f['Pod Orientation']).toBe('90°');
    expect(f['Recommended Method']).toBe('Shed mule');
    expect(f['Base']).toBe('Gravel pad');
    expect(f['Cost Low']).toBe(7600);
    expect(f['Cost High']).toBe(10181);
    expect(f['Cost Notes']).toBe('Estimate only');
    expect(f['Shipping Estimate']).toBe(1100);
    expect(f['Lead Time']).toBe('8 to 10 weeks');
    expect(f['To Check']).toBe('Panel distance');
    expect(f['Answers']).toBe('ZIP: 98101');
    expect(JSON.parse(String(f['Planner Snapshot'])).yardW).toBe(40);
    expect(JSON.parse(String(f['Planner Snapshot'])).lot).toEqual({ shape: 'rect' });
    expect(f['Assessment Version']).toBe('v4');
    expect(f).not.toHaveProperty('Door');
    expect(f['Submission Date']).toBeTruthy();
    expect(f['Last Updated']).toBeTruthy();
  });

  it('writes the questions a client answered into Answers', () => {
    const p = payload();
    const answers = { zip: '98101', truckAccess: 'no' as const, turn: 'tight' as const };
    const readable = buildReadable({
      rec: p.recommendation, cost: p.cost, lead: p.lead, location: p.location, answers,
    });
    const f = buildFields({ ...p, answers, readable }, true);
    expect(String(f['Answers'])).toContain(questionCopy('turn', 'sixteen').title);
    expect(String(f['Answers'])).toContain('A tight turn');
  });

  it('puts a typed access note on the rep list, trimmed, and nothing for a blank one', () => {
    const p = payload();
    const toCheck = (accessNotes: string) => buildReadable({
      rec: p.recommendation, cost: p.cost, lead: p.lead, location: p.location, answers: { truckAccess: 'no', accessNotes },
    }).toCheck;
    expect(toCheck('  Gate is 30 inches wide  ').split('\n')).toContain('Access note: "Gate is 30 inches wide"');
    expect(toCheck('   ')).not.toContain('Access note');
    expect(toCheck('')).not.toContain('Access note');
  });

  it('leaves out a stale access note once the truck can reach the spot', () => {
    const p = payload();
    const readable = buildReadable({
      rec: p.recommendation, cost: p.cost, lead: p.lead, location: p.location,
      answers: { truckAccess: 'yes', accessNotes: 'x' },
    });
    expect(readable.toCheck).not.toContain('Access note');
    expect(readable.answers).not.toContain('x');
  });

  it('writes Bathroom from the recommendation', () => {
    const p = payload();
    expect(buildFields({ ...p, recommendation: { ...p.recommendation, bathroom: 'shower' } }, true)['Bathroom']).toBe('Shower');
    expect(buildFields(p, true)['Bathroom']).toBe('None');
  });

  const readableFor = (answers: SubmissionPayload['answers']) => {
    const p = payload();
    return buildReadable({ rec: p.recommendation, cost: p.cost, lead: p.lead, location: p.location, answers });
  };

  it('writes the price screen, inside and surface answers into Answers', () => {
    const lines = readableFor({
      budget: 'stretch', when: '1to3', otherQuote: 'yes',
      inside: ['half', 'kitchenette'], existingBase: 'none', groundFlat: 'flat', surface: 'grass',
    }).answers.split('\n');
    const copy = (id: 'budget' | 'when' | 'otherQuote' | 'inside' | 'surface') => questionCopy(id, 'sixteen');
    // when and other quotes are answered on the price screen, so they follow the budget.
    expect(lines.slice(0, 3)).toEqual([
      `${copy('budget').title}: It's a stretch`, `${copy('when').title}: In 1 to 3 months`, `${copy('otherQuote').title}: Yes`,
    ]);
    expect(lines).toContain(`${copy('inside').title}: A half bath (toilet and sink), A kitchenette with a sink`);
    expect(lines).toContain(`${copy('surface').title}: ${copy('surface').options.find((o) => o.value === 'grass')!.label}`);
    expect(lines.join('\n')).not.toContain('Photos');
  });

  it('writes a typed access note into Answers only while the question is asked', () => {
    const copy = questionCopy('accessNotes', 'sixteen');
    expect(readableFor({ truckAccess: 'no', accessNotes: 'Narrow gate' }).answers).toContain(`${copy.title}: Narrow gate`);
    expect(readableFor({ truckAccess: 'yes', accessNotes: 'Narrow gate' }).answers).not.toContain('Narrow gate');
  });

  it('trims free text and collapses whitespace runs in the readable answers', () => {
    const r = readableFor({ truckAccess: 'no', accessNotes: ' Gate\t is\n narrow  ' });
    expect(r.answers).toContain(`${questionCopy('accessNotes', 'sixteen').title}: Gate is narrow`);
    expect(r.toCheck).toContain('Access note: "Gate is narrow"');
  });

  it('gives whitespace-only free text no entry', () => {
    const r = readableFor({ accessNotes: '  \t ' });
    expect(r.answers).toBe('');
    expect(r.toCheck).toBe('');
  });

  it('leaves out the contact fields on update, and keeps them on create', () => {
    const update = buildFields(payload(), false);
    for (const name of ['Email', 'First Name', 'Phone']) expect(update).not.toHaveProperty(name);
    expect(update['Buttons Clicked']).toBe('design');
    for (const name of ['Email', 'First Name', 'Phone']) expect(buildFields(payload(), true)).toHaveProperty(name);
  });

  it('leaves out Submission Date on update', () => {
    expect(buildFields(payload(), false)).not.toHaveProperty('Submission Date');
  });

  it('talk mode omits the cost numbers', () => {
    const f = buildFields(payload({ cost: { mode: 'talk' } }), true);
    expect(f).not.toHaveProperty('Cost Low');
    expect(f).not.toHaveProperty('Cost High');
    expect(f).not.toHaveProperty('Shipping Estimate');
    expect(f['Cost Notes']).toBe("Let's talk");
  });

  it('talk mode on update clears the old cost numbers', () => {
    const f = buildFields(payload({ cost: { mode: 'talk' } }), false);
    expect(f['Cost Low']).toBeNull();
    expect(f['Cost High']).toBeNull();
    expect(f['Shipping Estimate']).toBeNull();
    expect(f['Cost Notes']).toBe("Let's talk");
  });

  it('no shipping line: omitted on create, cleared on update', () => {
    const p = payload();
    if (p.cost.mode !== 'range') throw new Error('test setup: expected a range');
    const cost = { ...p.cost, lines: p.cost.lines.filter((l) => l.id !== 'shipping') };
    expect(buildFields({ ...p, cost }, true)).not.toHaveProperty('Shipping Estimate');
    const update = buildFields({ ...p, cost }, false);
    expect(update['Shipping Estimate']).toBeNull();
    expect(update['Cost Low']).toBe(cost.low);
  });

  it('takes the ZIP from the answers only', () => {
    const f = buildFields(payload({ answers: {} }), true);
    expect(f['ZIP']).toBe('');
  });

  it('handles a missing location', () => {
    const f = buildFields(payload({ location: null, answers: {} }), true);
    expect(f['State']).toBe('');
    expect(f['Price Region']).toBe('');
    expect(f['In Coverage']).toBe(false);
    expect(f['ZIP']).toBe('');
  });

  it('labels the other pod uses and 0 degree orientation', () => {
    const p = payload();
    const f = buildFields({ ...p, snapshot: { ...p.snapshot, podUse: 'office', rotation: 0 } }, true);
    expect(f['Pod Use']).toBe('Office');
    expect(f['Pod Orientation']).toBe('0°');
  });

  it('writes the pod count', () => {
    const p = payload();
    expect(buildFields({ ...p, snapshot: { ...p.snapshot, qty: 3 } }, true)['Pod Count']).toBe(3);
    expect(buildFields(p, false)['Pod Count']).toBe(1);
  });

  it('throws on a pod count that is not a whole number from 1 to 10', () => {
    const p = payload();
    for (const qty of [0, 11, 2.5, NaN, -1]) {
      expect(() => buildFields({ ...p, snapshot: { ...p.snapshot, qty } }, true)).toThrow(`Invalid pod count: ${qty}`);
    }
    const missing: Partial<typeof p.snapshot> = { ...p.snapshot };
    delete missing.qty;
    expect(() => buildFields({ ...p, snapshot: missing as typeof p.snapshot }, true)).toThrow('Invalid pod count: undefined');
  });
});
