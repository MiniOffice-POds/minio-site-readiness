// Vercel function: POST /api/submit. Thin adapter over handleSubmit.
import { handleSubmit } from '../src/server/submit-handler';

interface VercelRequest { method?: string; body?: unknown }
interface VercelResponse {
  status(code: number): VercelResponse;
  setHeader(name: string, value: string): VercelResponse;
  send(body: string): VercelResponse;
  end(): VercelResponse;
}

// Vercel parses a JSON body into an object; anything else arrives as a string or nothing.
function rawBody(body: unknown): string | null {
  if (body === undefined || body === null) return null;
  return typeof body === 'string' ? body : JSON.stringify(body);
}

export default async function handler(req: VercelRequest, res: VercelResponse): Promise<void> {
  const result = await handleSubmit(
    { method: req.method ?? '', body: rawBody(req.body) },
    {
      AIRTABLE_PAT: process.env.AIRTABLE_PAT,
      ZOHO_CLIENT_ID: process.env.ZOHO_CLIENT_ID,
      ZOHO_CLIENT_SECRET: process.env.ZOHO_CLIENT_SECRET,
      ZOHO_REFRESH_TOKEN: process.env.ZOHO_REFRESH_TOKEN,
      ZOHO_MODE: process.env.ZOHO_MODE,
      TEST_ALLOWED_EMAILS: process.env.TEST_ALLOWED_EMAILS,
      ZOHO_MAIL_FROM_EMAIL: process.env.ZOHO_MAIL_FROM_EMAIL,
      ZOHO_MAIL_FROM_NAME: process.env.ZOHO_MAIL_FROM_NAME,
      SITE_URL: process.env.SITE_URL,
      ZOHO_ACCOUNTS_URL: process.env.ZOHO_ACCOUNTS_URL,
      ZOHO_API_DOMAIN: process.env.ZOHO_API_DOMAIN,
      ZOHO_API_VERSION: process.env.ZOHO_API_VERSION,
    },
    fetch,
  );
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  if (result.body === null) {
    res.status(result.status).end();
    return;
  }
  res.setHeader('Content-Type', 'application/json');
  res.status(result.status).send(JSON.stringify(result.body));
}
