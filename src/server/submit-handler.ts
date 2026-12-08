// Submit logic, framework-free: keeps the Airtable PAT server-side.
// api/submit.ts adapts it to Vercel's (req, res).
// No recordId: creates one Airtable record. With recordId: updates that record.
import { buildFields, RECORD_ID_RE, type FieldValue } from './airtable-fields';
import type { SubmissionPayload } from './airtable-fields';
import { syncZoho } from './zoho';
import type { ZohoEnv } from './zoho-config';

const BASE_ID = 'appj87SHEgZafCMC2';
const TABLE = 'Submissions';
const TABLE_URL = `https://api.airtable.com/v0/${BASE_ID}/${encodeURIComponent(TABLE)}`;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export interface SubmitRequest { method: string; body: string | null }
export interface SubmitResponse { status: number; body: unknown }
export interface SubmitEnv extends ZohoEnv { AIRTABLE_PAT?: string }

function reply(status: number, body: unknown): SubmitResponse {
  return { status, body };
}

function airtableMessage(json: unknown): string {
  const error = (json as { error?: unknown } | null)?.error;
  if (typeof error === 'string') return error;
  const message = (error as { message?: unknown } | undefined)?.message;
  return typeof message === 'string' ? message : 'Airtable error';
}

// The Airtable save has already succeeded and decides the client's result. A Zoho failure (spec 14.8) is
// logged and appended to the record's Cost Notes so sales sees it; it never turns the save into an error.
async function syncZohoAndRecord(
  payload: SubmissionPayload,
  contact: SubmissionPayload['contact'],
  recordId: string,
  isCreate: boolean,
  costNotes: FieldValue | undefined,
  pat: string,
  env: SubmitEnv,
  fetchFn: typeof fetch,
): Promise<void> {
  const result = await syncZoho({ ...payload, contact }, recordId, isCreate, env, fetchFn);
  if (result.ok) return;
  console.error('Zoho sync failed:', result.error);
  const existing = typeof costNotes === 'string' && costNotes !== '' ? `${costNotes}
` : '';
  try {
    const res = await fetchFn(`${TABLE_URL}/${recordId}`, {
      method: 'PATCH',
      headers: { 'Authorization': `Bearer ${pat}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ fields: { 'Cost Notes': `${existing}Zoho error: ${result.error}` }, typecast: true }),
    });
    if (!res.ok) console.error(`Could not record the Zoho error on ${recordId} (Airtable status ${res.status})`);
  } catch (err) {
    console.error(`Could not record the Zoho error on ${recordId}:`, err);
  }
}

type AirtableRead = { json: unknown } | { response: SubmitResponse };

// An Airtable answer that is not JSON (an HTML 502 page, say) or not ok becomes the response to send back.
async function readAirtable(res: Response): Promise<AirtableRead> {
  let json: unknown;
  try {
    json = await res.json();
  } catch (err) {
    if (!(err instanceof SyntaxError)) throw err;
    console.error(`Airtable returned a body that is not JSON (status ${res.status})`);
    return { response: reply(res.ok ? 502 : res.status, { error: `Airtable returned an unexpected response (status ${res.status})` }) };
  }
  if (!res.ok) {
    console.error('Airtable error:', json);
    return { response: reply(res.status, { error: airtableMessage(json) }) };
  }
  return { json };
}

// On an update the record's own contact details are used for Zoho, never the ones in the request.
function storedContact(json: unknown, recordId: string): SubmissionPayload['contact'] | SubmitResponse {
  const fields = (json as { fields?: Record<string, unknown> } | null)?.fields ?? {};
  const email = fields['Email'];
  if (typeof email !== 'string' || !EMAIL_RE.test(email.trim())) {
    console.error(`Airtable record ${recordId} has no valid email`);
    return reply(502, { error: 'The saved plan has no valid email' });
  }
  const text = (v: unknown): string => (typeof v === 'string' ? v : '');
  return { email: email.trim(), firstName: text(fields['First Name']), phone: text(fields['Phone']) };
}

export async function handleSubmit(
  req: SubmitRequest,
  env: SubmitEnv,
  fetchFn: typeof fetch,
): Promise<SubmitResponse> {
  if (req.method === 'OPTIONS') {
    return reply(204, null);
  }
  if (req.method !== 'POST') {
    return reply(405, { error: 'Method not allowed' });
  }

  const pat = env.AIRTABLE_PAT;
  if (!pat) {
    console.error('AIRTABLE_PAT env var is not set');
    return reply(500, { error: 'Server misconfiguration' });
  }

  let data: unknown;
  try {
    data = JSON.parse(req.body ?? '');
  } catch {
    return reply(400, { error: 'Invalid JSON body' });
  }
  if (typeof data !== 'object' || data === null || Array.isArray(data)) {
    return reply(400, { error: 'Request body must be a JSON object' });
  }
  const payload = data as SubmissionPayload;

  const email = payload.contact?.email;
  if (typeof email !== 'string' || !EMAIL_RE.test(email.trim())) {
    return reply(400, { error: 'A valid email is required' });
  }
  if (payload.recordId !== undefined
      && (typeof payload.recordId !== 'string' || !RECORD_ID_RE.test(payload.recordId))) {
    return reply(400, { error: 'Invalid recordId' });
  }

  const isCreate = payload.recordId === undefined;
  let fields: Record<string, FieldValue>;
  try {
    fields = buildFields({ ...payload, contact: { ...payload.contact, email: email.trim() } }, isCreate);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    console.error('Invalid submission payload:', message);
    return reply(400, { error: `Invalid submission: ${message}` });
  }

  try {
    let contact: SubmissionPayload['contact'] = { ...payload.contact, email: email.trim() };
    if (!isCreate) {
      const got = await readAirtable(await fetchFn(`${TABLE_URL}/${payload.recordId}`, {
        method: 'GET',
        headers: { 'Authorization': `Bearer ${pat}` },
      }));
      if ('response' in got) return got.response;
      const stored = storedContact(got.json, payload.recordId!);
      if ('status' in stored) return stored;
      contact = stored;
    }

    const res = await fetchFn(isCreate ? TABLE_URL : `${TABLE_URL}/${payload.recordId}`, {
      method: isCreate ? 'POST' : 'PATCH',
      headers: { 'Authorization': `Bearer ${pat}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ fields, typecast: true }),
    });
    const saved = await readAirtable(res);
    if ('response' in saved) return saved.response;
    const recordId = (saved.json as { id: string }).id;
    await syncZohoAndRecord(payload, contact, recordId, isCreate, fields['Cost Notes'], pat, env, fetchFn);
    return reply(200, { id: recordId });
  } catch (err) {
    console.error('Fetch error:', err);
    return reply(500, { error: err instanceof Error ? err.message : String(err) });
  }
}
