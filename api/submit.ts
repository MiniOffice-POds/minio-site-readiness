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
    { AIRTABLE_PAT: process.env.AIRTABLE_PAT },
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
