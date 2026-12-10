import { describe, it, expect } from 'vitest';
import { planEmail } from '../../src/server/plan-email';
import { samplePayload, REC_ID } from './payload-fixture';
import { headline } from '../../src/assessment/ui/copy';

const SITE = 'https://readiness.example.test';

describe('planEmail', () => {
  const p = samplePayload({ recordId: REC_ID });
  const mail = planEmail(p, SITE);

  it('includes the headline, the steps, the spec sheet links and the lead time', () => {
    for (const part of [mail.html, mail.text]) {
      expect(part).toContain('Delivery');
      expect(part).toContain('Base');
      expect(part).toContain('Power');
      expect(part).toContain(`${SITE}/contractor/power.html?model=sixteen`);
      expect(part).toContain('8 to 10 weeks after we receive payment');
    }
    expect(mail.text).toContain(headline(p.recommendation));
  });

  it('links Continue to your quote with the record id, and no name, email or phone', () => {
    expect(mail.text).toContain('Continue to your quote: https://minio-permit-guide.vercel.app/?');
    expect(mail.text).toContain(`rid=${REC_ID}`);
    const href = /href="([^"]*rid=[^"]*)"/.exec(mail.html)?.[1];
    expect(href).toBeTruthy();
    expect(href).not.toContain('minioffice');
    expect(href).not.toContain('Pat');
    expect(href).not.toContain('555');
  });

  it('shows no dollar figure', () => {
    expect(mail.html).not.toMatch(/\$\d/);
    expect(mail.text).not.toMatch(/\$\d/);
  });

  it('has no em dash', () => {
    expect(mail.subject + mail.html + mail.text).not.toContain('—');
  });

  it('drops a first name with markup instead of printing it', () => {
    const evil = planEmail(samplePayload({ recordId: REC_ID, contact: { email: 'a@b.co', firstName: '<b>x</b>', phone: '' } }), SITE);
    expect(evil.html).not.toContain('<b>x</b>');
    expect(evil.html).toContain('<p>Hi there,</p>');
  });

  it('throws without a record id', () => {
    expect(() => planEmail(samplePayload(), SITE)).toThrow(/record id/);
  });
});

describe('planEmail greeting', () => {
  const withName = (firstName: string) => planEmail(
    samplePayload({ recordId: REC_ID, contact: { email: 'pat@minioffice.co', firstName, phone: '' } }), SITE,
  );

  it('greets a normal name, with accents, hyphen and apostrophe, as typed (trimmed)', () => {
    const m = withName("  María-José O'Neil ");
    expect(m.text.startsWith("Hi María-José O'Neil,")).toBe(true);
    expect(m.html).toContain("<p>Hi María-José O'Neil,</p>");
  });

  it.each([
    'Click http://evil.example/pay now',
    'Pat, your account is locked: call 555-0100',
    '<b>Pat</b>',
    'A'.repeat(41),
    '',
    '   ',
  ])('greets "Hi there," and never prints the unsafe name %j', (name) => {
    const m = withName(name);
    expect(m.text.startsWith('Hi there,')).toBe(true);
    expect(m.html).toContain('<p>Hi there,</p>');
    for (const part of [m.subject, m.html, m.text]) {
      expect(part).not.toContain('evil');
      expect(part).not.toContain('locked');
      expect(part).not.toContain('<b>');
    }
  });
});
