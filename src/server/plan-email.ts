// The plan email (spec 13.1): the headline, the steps with who does each, the spec sheet links, the lead
// time and a "Continue to your quote" link. Client-facing, so no price anywhere.
// DRAFT for Fred: every string in this file is new client-facing copy. Fred reviews it.
import { handoffAnswers, handoffUrl, PERMIT_GUIDE_URL } from '../assessment/core/handoff';
import { planSteps } from '../assessment/ui/plan-copy';
import { headline } from '../assessment/ui/copy';
import type { SubmissionPayload } from './airtable-fields';

export const PLAN_EMAIL_SUBJECT = 'Your Mini·O plan';
const INTRO = "Thanks for planning your pod with us. Here's your plan, so you have it to keep and to share with your electrician or contractor.";
const STEPS_TITLE = "What's involved";
const SHEETS_TITLE = 'Sheets for your contractor';
const CONTINUE_LABEL = 'Continue to your quote';
const OUTRO = "This plan is a starting point. We'll go over the details with you.";

// The first name comes from an open form and ends up in an email Mini·O sends, so only a plain name is used:
// letters, spaces, apostrophe, hyphen and period, 40 characters at most. Anything else is not used at all.
const SAFE_NAME_RE = /^[\p{L} '\-.]{1,40}$/u;

/** The trimmed first name when it is a plain name, otherwise null. Used in the greeting and as the send_mail name. */
export function safeFirstName(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const name = raw.trim();
  return SAFE_NAME_RE.test(name) ? name : null;
}

function escapeHtml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function leadTimeLine(p: SubmissionPayload): string | null {
  if (p.recommendation.method === 'talk') return null;
  const { minWeeks, maxWeeks } = p.lead;
  const weeks = minWeeks === maxWeeks ? `${minWeeks}` : `${minWeeks} to ${maxWeeks}`;
  return `Your pod is ready to ship about ${weeks} weeks after we receive payment.`;
}

/**
 * `p.recordId` must be the saved Airtable record's id: the "Continue to your quote" link carries it.
 * `siteUrl` is where the contractor sheets are served from.
 */
export function planEmail(p: SubmissionPayload, siteUrl: string): { subject: string; html: string; text: string } {
  if (p.recordId === undefined) throw new Error('planEmail needs the Airtable record id (p.recordId)');
  const rec = p.recommendation;
  const base = siteUrl.replace(/\/+$/, '');
  const steps = planSteps(rec, p.location);
  const sheets = steps.flatMap((s) => (s.link ? [{ label: s.link.label, href: `${base}/${s.link.href}` }] : []));
  const lead = leadTimeLine(p);
  const next = handoffUrl(PERMIT_GUIDE_URL, p.recordId, handoffAnswers(rec.model, p.snapshot.qty, p.answers, rec.base));
  const name = safeFirstName(p.contact.firstName);
  const greeting = name ? `Hi ${name},` : 'Hi there,';
  const head = headline(rec);

  const text = [
    greeting, '', INTRO, '', head, '',
    `${STEPS_TITLE}:`,
    ...steps.flatMap((s) => [`${s.title}`, ...s.lines.map((l) => `  ${l}`)]),
    ...(sheets.length ? ['', `${SHEETS_TITLE}:`, ...sheets.map((s) => `${s.label}: ${s.href}`)] : []),
    ...(lead ? ['', lead] : []),
    '', `${CONTINUE_LABEL}: ${next}`, '', OUTRO,
  ].join('\n');

  const html = [
    `<p>${escapeHtml(greeting)}</p>`,
    `<p>${escapeHtml(INTRO)}</p>`,
    `<h2>${escapeHtml(head)}</h2>`,
    `<h3>${escapeHtml(STEPS_TITLE)}</h3>`,
    ...steps.map((s) => `<p><strong>${escapeHtml(s.title)}</strong><br>${s.lines.map(escapeHtml).join('<br>')}</p>`),
    ...(sheets.length
      ? [`<h3>${escapeHtml(SHEETS_TITLE)}</h3>`,
         `<ul>${sheets.map((s) => `<li><a href="${escapeHtml(s.href)}">${escapeHtml(s.label)}</a></li>`).join('')}</ul>`]
      : []),
    ...(lead ? [`<p>${escapeHtml(lead)}</p>`] : []),
    `<p><a href="${escapeHtml(next)}">${escapeHtml(CONTINUE_LABEL)}</a></p>`,
    `<p>${escapeHtml(OUTRO)}</p>`,
  ].join('\n');

  return { subject: PLAN_EMAIL_SUBJECT, html, text };
}
