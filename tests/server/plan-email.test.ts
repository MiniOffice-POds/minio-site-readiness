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

  it('escapes the first name', () => {
    const evil = planEmail(samplePayload({ recordId: REC_ID, contact: { email: 'a@b.co', firstName: '<b>x</b>', phone: '' } }), SITE);
    expect(evil.html).not.toContain('<b>x</b>');
    expect(evil.html).toContain('&lt;b&gt;x&lt;/b&gt;');
  });

  it('throws without a record id', () => {
    expect(() => planEmail(samplePayload(), SITE)).toThrow(/record id/);
  });
});
