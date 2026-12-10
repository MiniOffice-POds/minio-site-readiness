// Zoho CRM for the plan: find or create the lead, add a note with the readable answers, and send the
// plan email from the lead. A TypeScript port of the Permit Guide's api/_lib/zoho.js (token cache, call,
// findLeadByEmail, createLead, addNote), plus sendPlanEmail. No retries.
import { MODELS } from '../assessment/core/data';
import type { SubmissionPayload } from './airtable-fields';
import { planEmail, safeFirstName } from './plan-email';
import {
  ownerId, testModeAllows, zohoConfig, zohoMode, type ZohoConfig, type ZohoEnv,
} from './zoho-config';

interface CachedToken { key: string; token: string; exp: number }
let cached: CachedToken | null = null;

/** For tests: the token cache lives for the life of the function instance. */
export function resetZohoTokenCache(): void {
  cached = null;
}

/** A body that should be JSON but is not (an HTML error page, an empty 200) is an error with the status, never `{}`. */
async function readJson(r: Response, what: string): Promise<Json> {
  try {
    return (await r.json()) as Json;
  } catch (err) {
    if (!(err instanceof SyntaxError)) throw err;
    throw new Error(`Zoho ${what} answered with a body that is not JSON (status ${r.status})`);
  }
}

async function token(cfg: ZohoConfig, fetchFn: typeof fetch): Promise<string> {
  const key = `${cfg.accountsUrl}|${cfg.clientId}|${cfg.refreshToken}`;
  if (cached && cached.key === key && Date.now() < cached.exp) return cached.token;
  const body = new URLSearchParams({
    refresh_token: cfg.refreshToken, client_id: cfg.clientId, client_secret: cfg.clientSecret, grant_type: 'refresh_token',
  });
  const r = await fetchFn(`${cfg.accountsUrl}/oauth/v2/token`, { method: 'POST', body });
  const j = (await readJson(r, 'POST /oauth/v2/token')) as { access_token?: string; expires_in?: number; error?: string };
  if (!j.access_token) throw new Error(`Zoho auth failed: ${j.error ?? r.status}`);
  cached = { key, token: j.access_token, exp: Date.now() + ((j.expires_in ?? 3600) - 120) * 1000 };
  return cached.token;
}

type Json = Record<string, unknown>;

async function call(cfg: ZohoConfig, fetchFn: typeof fetch, method: string, path: string, payload?: unknown): Promise<Json> {
  const t = await token(cfg, fetchFn);
  const r = await fetchFn(`${cfg.apiDomain}/crm/${cfg.apiVersion}${path}`, {
    method,
    headers: { Authorization: `Zoho-oauthtoken ${t}`, 'Content-Type': 'application/json' },
    body: payload ? JSON.stringify(payload) : undefined,
  });
  if (r.status === 204) return {};
  const j = await readJson(r, `${method} ${path.split('?')[0]}`);
  if (!r.ok) throw new Error(`Zoho ${method} ${path.split('?')[0]} failed: ${r.status} ${JSON.stringify(j).slice(0, 300)}`);
  return j;
}

interface Row { code?: string; message?: string; details?: { id?: string } }
const firstRow = (j: Json): Row | undefined => (j['data'] as Row[] | undefined)?.[0];

async function findLeadByEmail(cfg: ZohoConfig, fetchFn: typeof fetch, email: string): Promise<string | null> {
  const j = await call(cfg, fetchFn, 'GET', `/Leads/search?email=${encodeURIComponent(email)}&fields=id,Full_Name,Owner`);
  return (j['data'] as { id?: string }[] | undefined)?.[0]?.id ?? null;
}

async function createLead(cfg: ZohoConfig, fetchFn: typeof fetch, lead: Json): Promise<string> {
  const j = await call(cfg, fetchFn, 'POST', '/Leads', { data: [lead], trigger: ['workflow'] });
  const row = firstRow(j);
  const id = row?.details?.id;
  if (!row || row.code !== 'SUCCESS' || !id) throw new Error(`Zoho create lead failed: ${JSON.stringify(row ?? j).slice(0, 300)}`);
  return id;
}

async function addNote(cfg: ZohoConfig, fetchFn: typeof fetch, leadId: string, title: string, content: string): Promise<void> {
  await call(cfg, fetchFn, 'POST', `/Leads/${leadId}/Notes`, {
    data: [{ Note_Title: title.slice(0, 120), Note_Content: content.slice(0, 31000) }],
  });
}

interface Mail { fromEmail: string; fromName: string; toEmail: string; toName: string; subject: string; html: string }

/** Sends from the lead record, so the email is logged on the lead. Zoho answers 200 with a per-row code. */
async function sendPlanEmail(cfg: ZohoConfig, fetchFn: typeof fetch, leadId: string, m: Mail): Promise<void> {
  const j = await call(cfg, fetchFn, 'POST', `/Leads/${leadId}/actions/send_mail`, {
    data: [{
      from: { user_name: m.fromName, email: m.fromEmail },
      to: [{ user_name: m.toName, email: m.toEmail }],
      subject: m.subject,
      content: m.html,
      mail_format: 'html',
    }],
  });
  const row = firstRow(j);
  if (!row || row.code !== 'SUCCESS') {
    throw new Error(`Zoho send email failed: ${row?.code ?? 'no result'} ${row?.message ?? JSON.stringify(j).slice(0, 300)}`.trim());
  }
}

function leadFor(p: SubmissionPayload, mode: 'test' | 'live'): Json {
  const email = p.contact.email;
  const model = MODELS[p.recommendation.model].name;
  const first = p.contact.firstName.trim();
  return {
    First_Name: first || undefined,
    Last_Name: email, // Zoho needs a last name and the assessment only asks for a first name (the Permit Guide does the same)
    Email: email,
    Phone: p.contact.phone.trim() || undefined,
    Zip_Code: p.answers.zip || undefined,
    Amount_of_Pods: String(p.snapshot.qty), // a string, as the Permit Guide writes it
    Country: p.location ? (p.location.country === 'CA' ? 'Canada' : 'United States') : undefined,
    Owner: { id: ownerId(mode, p.location?.factory) },
    Lead_Sourcing: 'Inbound',
    Lead_Type: ['B2C'],
    Description: `Readiness Assessment: The ${model}${mode === 'test' ? ' [TEST]' : ''}`,
    Tag: [{ name: 'Readiness Assessment' }].concat(mode === 'test' ? [{ name: 'Test' }] : []),
  };
}

function noteFor(p: SubmissionPayload, recordId: string): string {
  const r = p.readable;
  const parts = [
    `Airtable record: ${recordId}`,
    `Recommended: ${r.method}. Base: ${r.base}. Lead time: ${r.leadTime}`,
    `Answers\n${r.answers}`,
    `To check\n${r.toCheck}`,
  ];
  if (p.cost.mode !== 'talk') parts.push(`Cost notes\n${r.costNotes}`);
  return parts.join('\n\n');
}

/**
 * Finds or creates the lead, adds the note, and (only when `isCreate`, and the test-mode rule allows it)
 * sends the plan email. Never throws: any failure comes back as `{ ok: false, error }` for the caller to record.
 */
export async function syncZoho(
  p: SubmissionPayload,
  recordId: string,
  isCreate: boolean,
  env: ZohoEnv,
  fetchFn: typeof fetch,
): Promise<{ ok: true; leadId: string } | { ok: false; error: string }> {
  try {
    const cfg = zohoConfig(env);
    const mode = zohoMode(env);
    const email = p.contact.email;

    const leadId = (await findLeadByEmail(cfg, fetchFn, email)) ?? (await createLead(cfg, fetchFn, leadFor(p, mode)));
    await addNote(cfg, fetchFn, leadId, 'Readiness Assessment', noteFor(p, recordId));

    const emailDue = isCreate && (mode === 'live' || testModeAllows(env, email));
    if (emailDue) {
      const missing = (['ZOHO_MAIL_FROM_EMAIL', 'ZOHO_MAIL_FROM_NAME', 'SITE_URL'] as const).filter((k) => !env[k]);
      if (missing.length > 0) throw new Error(`Zoho plan email not sent: ${missing.join(', ')} not set`);
      const mail = planEmail({ ...p, recordId }, env.SITE_URL!);
      await sendPlanEmail(cfg, fetchFn, leadId, {
        fromEmail: env.ZOHO_MAIL_FROM_EMAIL!, fromName: env.ZOHO_MAIL_FROM_NAME!,
        toEmail: email, toName: safeFirstName(p.contact.firstName) ?? email,
        subject: mail.subject, html: mail.html,
      });
    }
    return { ok: true, leadId };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) };
  }
}
