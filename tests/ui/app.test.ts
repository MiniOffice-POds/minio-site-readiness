// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { createApp } from '../../src/assessment/ui/app';
import { questionCopy } from '../../src/assessment/ui/questions-copy';
import { averageLine, headline, startsAtLine, toCheckText, verdictHeadline } from '../../src/assessment/ui/copy';
import { pricesBlock } from '../../src/assessment/ui/verdict-view';
import { handoffAnswers } from '../../src/assessment/core/handoff';
import { verdictRange } from '../../src/assessment/core/verdict-range';
import { recommend, minClearance } from '../../src/assessment/core/rules';
import type { Answers, ModelId, PlannerSnapshot, QuestionId } from '../../src/assessment/core/types';

const snapshot: PlannerSnapshot = {
  model: 'sixteen', rotation: 0, yardW: 40, yardD: 30, lot: { shape: 'rect' }, podX: 20, podY: 15, podUse: 'office', qty: 1, objects: [],
};
const REC_ID = 'recAAAAAAAAAAAAAA';
const STORAGE_KEY = 'minio-assessment-v6';

function fakeStorage(): Storage {
  const map = new Map<string, string>();
  return {
    get length() { return map.size; },
    clear: () => map.clear(),
    getItem: (k: string) => map.get(k) ?? null,
    key: (i: number) => Array.from(map.keys())[i] ?? null,
    removeItem: (k: string) => { map.delete(k); },
    setItem: (k: string, v: string) => { map.set(k, v); },
  };
}

function reply(status: number, body: unknown): Response {
  return { ok: status >= 200 && status < 300, status, json: async () => body } as unknown as Response;
}

const flush = () => new Promise<void>((r) => setTimeout(r, 0));
const text = (el: Element) => (el.textContent ?? '').replace(/\s+/g, ' ');

function setup(over: { fetchFn?: typeof fetch; storage?: Storage } = {}) {
  document.body.replaceChildren();
  const root = document.createElement('div');
  document.body.append(root);
  const storage = over.storage ?? fakeStorage();
  const fetchFn = over.fetchFn ?? (vi.fn(async () => reply(200, { id: REC_ID })) as unknown as typeof fetch);
  const navigate = vi.fn();
  const app = createApp(root, { fetchFn, storage, navigate });
  return { root, storage, fetchFn: fetchFn as unknown as ReturnType<typeof vi.fn>, navigate, app };
}

function button(root: HTMLElement, label: string): HTMLButtonElement {
  const b = Array.from(root.querySelectorAll('button')).find((x) => x.textContent?.trim() === label);
  if (!b) throw new Error(`no button "${label}"`);
  return b;
}

/** The card's buttons (Switch to, Adjust in the yard planner). */
const cardButton = (root: HTMLElement, label: string) => button(root.querySelector<HTMLElement>('.mo-card')!, label);

/** The call-to-action buttons live on the verdict screen only. */
const planButton = (root: HTMLElement, label: string) => button(root.querySelector<HTMLElement>('.mo-verdict')!, label);

function choose(root: HTMLElement, id: QuestionId, value: string, model: ModelId = 'sixteen'): void {
  const label = questionCopy(id, model).options.find((o) => o.value === value)?.label;
  if (!label) throw new Error(`no option ${value} for ${id}`);
  // The price screen has three groups and two "Yes" buttons, so each choice is looked up in its own group.
  const group = root.querySelector<HTMLElement>(`[data-question="${id}"]`);
  if (!group) throw new Error(`no options for ${id} on screen`);
  button(group, label).click();
}

/** Ticks these options on the "What will the pod have inside?" question and presses Next. */
function chooseInside(root: HTMLElement, values: string[], model: ModelId = 'sixteen'): void {
  for (const value of values) {
    const label = questionCopy('inside', model).options.find((o) => o.value === value)?.label;
    if (!label) throw new Error(`no option ${value} for inside`);
    const box = Array.from(root.querySelectorAll<HTMLInputElement>('.mo-q__check input')).find((i) => i.parentElement?.textContent === label);
    if (!box) throw new Error(`no checkbox "${label}"`);
    box.click();
  }
  button(root, 'Next').click();
}

/** Picks when and other quotes on the price screen, then Continue. */
function aboutYou(root: HTMLElement, when = 'exploring'): void {
  choose(root, 'when', when);
  choose(root, 'otherQuote', 'no');
  button(root, 'Continue').click();
}

/** Answers the price screen, skips the ZIP and answers the bathroom question, so the next question is the truck one. */
function toTruck(root: HTMLElement): void {
  choose(root, 'budget', 'yes');
  aboutYou(root);
  button(root, 'Skip for now').click();
  chooseInside(root, ['none']);
}

/** The shortest way through: a truck reaches the spot, which already has a slab. */
const SHORT_ANSWERS: Answers = { inside: ['none'], truckAccess: 'yes', existingBase: 'slab', panelDistance: 'lt25', panelRoute: 'soft' };
function answerAll(root: HTMLElement): void {
  toTruck(root);
  choose(root, 'truckAccess', 'yes');
  choose(root, 'existingBase', 'slab');
  choose(root, 'panelDistance', 'lt25');
  choose(root, 'panelRoute', 'soft');
}

/** Skips every question still open (the Next event moves on without an answer) until the verdict shows. */
function skipToPlan(root: HTMLElement): void {
  for (let i = 0; i < 40 && root.querySelector('.mo-verdict') === null; i++) {
    root.dispatchEvent(new CustomEvent('minio:next', { bubbles: true }));
  }
  if (root.querySelector('.mo-verdict') === null) throw new Error('test setup: the verdict never showed');
}

const qTitle = (root: HTMLElement) => text(root.querySelector('.mo-q__title')!);

function fillLeadForm(root: HTMLElement, email: string): void {
  const input = root.querySelector<HTMLInputElement>('input[type="email"]');
  if (!input) throw new Error('lead form is not showing');
  input.value = email;
  button(root, 'Continue').click();
}

const body = (fetchFn: ReturnType<typeof vi.fn>, call = 0) =>
  JSON.parse((fetchFn.mock.calls[call]![1] as RequestInit).body as string);

beforeEach(() => { document.body.replaceChildren(); });

describe('createApp', () => {
  it('start shows the starting card and the budget question', () => {
    const { root, app } = setup();
    app.start(snapshot);
    expect(text(root.querySelector('.mo-card')!)).toContain(headline(recommend(snapshot, {})));
    expect(text(root.querySelector('.mo-q')!)).toContain('Still interested?');
    expect(text(root.querySelector('.mo-q')!)).toContain(startsAtLine('sixteen', 1));
    expect(text(root)).not.toMatch(/Question \d/);
  });

  it('"more than I planned" on a Sixteen stays to show the Twelve, and Switch moves on to a Twelve card', () => {
    const { root, app, storage } = setup();
    app.start(snapshot);
    choose(root, 'budget', 'over');
    expect(qTitle(root)).toBe(questionCopy('budget', 'sixteen').title);
    expect(text(root)).toContain(startsAtLine('twelve', 1));
    expect(text(root)).toContain(averageLine('twelve', 1));
    button(root.querySelector<HTMLElement>('.mo-q')!, 'Switch to the Twelve').click();
    expect(text(root.querySelector('.mo-card')!)).toContain('The Twelve');
    expect(text(root.querySelector('.mo-q')!)).toContain(startsAtLine('twelve', 1));
    expect(JSON.parse(storage.getItem(STORAGE_KEY)!).answers.budget).toBe('over');
    button(root, 'Continue').click();
    expect(qTitle(root)).toBe(questionCopy('zip', 'twelve').title);
  });

  it('the Switch to the Twelve offer uses the Twelve figures times the pod count', () => {
    const { root, app } = setup();
    app.start({ ...snapshot, qty: 2 });
    expect(text(root.querySelector('.mo-q')!)).toContain('2 Sixteens start at $67,800.');
    choose(root, 'budget', 'over');
    const offer = text(root.querySelector('.mo-q__range--offer')!);
    expect(offer).toContain('2 Twelves start at $56,900.');
    expect(offer).toContain('For 2 pods, that is around $106,000 with our permit package, or $78,000 without it.');
  });

  it('answering budget, when or other quotes stays on the price screen; Continue goes to the ZIP', () => {
    for (const [value, listed] of [['yes', false], ['stretch', true], ['over', true], ['unsure', false]] as const) {
      const { root, app } = setup();
      app.start({ ...snapshot, model: 'twelve' });
      choose(root, 'budget', value, 'twelve');
      expect(qTitle(root), value).toBe(questionCopy('budget', 'twelve').title);
      expect(text(root.querySelector('.mo-card')!).includes(toCheckText('budget')), value).toBe(listed);
    }
    const { root, app, storage } = setup();
    app.start(snapshot);
    choose(root, 'when', 'asap');
    expect(qTitle(root)).toBe(questionCopy('budget', 'sixteen').title);
    choose(root, 'otherQuote', 'yes');
    expect(qTitle(root)).toBe(questionCopy('budget', 'sixteen').title);
    choose(root, 'budget', 'yes');
    expect(qTitle(root)).toBe(questionCopy('budget', 'sixteen').title);
    expect(JSON.parse(storage.getItem(STORAGE_KEY)!).answers).toEqual({ when: 'asap', otherQuote: 'yes', budget: 'yes' });
    root.dispatchEvent(new CustomEvent('minio:next', { bubbles: true }));
    expect(qTitle(root)).toBe(questionCopy('zip', 'sixteen').title);
  });

  it('Continue on the price screen with nothing picked goes to the ZIP and leaves the budget unanswered', () => {
    const { root, app, storage } = setup();
    app.start(snapshot);
    button(root, 'Continue').click();
    expect(qTitle(root)).toBe(questionCopy('zip', 'sixteen').title);
    const answers = JSON.parse(storage.getItem(STORAGE_KEY)!).answers;
    expect(answers).toEqual({});
    expect('budget' in answers).toBe(false);
    // An unanswered budget is skipped like any other question: no budget check for the rep.
    expect(text(root.querySelector('.mo-card')!).includes(toCheckText('budget'))).toBe(false);
  });

  it('a pick on the price screen keeps focus on the button pressed, not the title', () => {
    const { root, app } = setup();
    app.start(snapshot);
    choose(root, 'otherQuote', 'no');
    expect(document.activeElement).toBe(root.querySelector('[data-question="otherQuote"] [aria-pressed="true"]'));
    choose(root, 'budget', 'stretch');
    expect(document.activeElement).toBe(root.querySelector('[data-question="budget"] [aria-pressed="true"]'));
  });

  it('the when and quote picks survive a switch to the Twelve', () => {
    const { root, app, storage } = setup();
    app.start(snapshot);
    choose(root, 'when', '1to3');
    choose(root, 'otherQuote', 'no');
    choose(root, 'budget', 'over');
    button(root.querySelector<HTMLElement>('.mo-q')!, 'Switch to the Twelve').click();
    expect(JSON.parse(storage.getItem(STORAGE_KEY)!).answers).toEqual({ when: '1to3', otherQuote: 'no', budget: 'over' });
    expect(root.querySelector('[data-question="when"] [aria-pressed="true"]')!.textContent).toBe('In 1 to 3 months');
    expect(root.querySelector('[data-question="otherQuote"] [aria-pressed="true"]')!.textContent).toBe('Not yet');
  });

  it('moves focus to the new question title', () => {
    const { root, app } = setup();
    app.start(snapshot);
    expect(document.activeElement).toBe(root.querySelector('.mo-q__title'));
  });

  it('answering advances to the next visible question and updates the card', () => {
    const { root, app } = setup();
    app.start(snapshot);
    choose(root, 'budget', 'yes');
    expect(text(root.querySelector('.mo-q__progress')!)).toBe('Your price range');
    aboutYou(root);
    expect(text(root.querySelector('.mo-q')!)).toContain("What's the ZIP code where the pod is going?");
    button(root, 'Skip for now').click();
    expect(text(root.querySelector('.mo-q')!)).toContain('What will the pod have inside?');
    expect(text(root.querySelector('.mo-q__progress')!)).toBe('Your pod');
    chooseInside(root, ['none']);
    expect(text(root.querySelector('.mo-q')!)).toContain('Can a truck drive right up to the spot?');
    choose(root, 'truckAccess', 'no');
    const card = text(root.querySelector('.mo-card')!);
    expect(card).toContain('truck + shed mule');
    expect(card).toContain('Changed: truck + shed mule delivery');
    expect(text(root.querySelector('.mo-q')!)).toContain('How wide is the narrowest point');
    expect(document.activeElement).toBe(root.querySelector('.mo-q__title'));
  });

  it('Back on the first question asks the page to return to the yard planner', () => {
    const { root, app } = setup();
    app.start(snapshot);
    const heard = vi.fn();
    document.addEventListener('minio:edit-yard', heard);
    button(root, 'Back').click();
    document.removeEventListener('minio:edit-yard', heard);
    expect(heard).toHaveBeenCalledTimes(1);
  });

  it('Back on a later question returns to the previous one', () => {
    const { root, app } = setup();
    app.start(snapshot);
    choose(root, 'budget', 'yes');
    aboutYou(root);
    button(root, 'Skip for now').click();
    button(root, 'Back').click();
    expect(text(root.querySelector('.mo-q')!)).toContain("What's the ZIP code");
  });

  it('first CTA opens the lead form, then submits and navigates', async () => {
    const { root, app, fetchFn, navigate, storage } = setup();
    app.start(snapshot);
    skipToPlan(root);
    planButton(root, 'Get my full quote').click();
    expect(text(root)).not.toContain('pick up where you left off');
    expect(root.querySelector('input[type="email"]')).not.toBeNull();
    fillLeadForm(root, 'sam@example.com');
    await flush();
    expect(fetchFn).toHaveBeenCalledTimes(1);
    expect(fetchFn.mock.calls[0]![0]).toBe('/api/submit');
    const sent = body(fetchFn);
    expect(sent.recordId).toBeUndefined();
    expect(sent.contact.email).toBe('sam@example.com');
    expect(sent.ctaHistory).toEqual(['design']);
    expect(navigate).toHaveBeenCalledTimes(1);
    const url = new URL(navigate.mock.calls[0]![0] as string);
    expect(url.origin + url.pathname).toBe('https://minio-permit-guide.vercel.app/');
    expect(url.searchParams.get('from')).toBe('readiness');
    expect(url.searchParams.get('rid')).toBe(REC_ID);
    expect(url.searchParams.get('model')).toBe('Sixteen');
    expect(url.href).not.toContain('sam');
    expect(url.href).not.toContain('example.com');
    expect(JSON.parse(storage.getItem(STORAGE_KEY)!).recordId).toBe(REC_ID);
  });

  it('the handoff link follows a model switch and carries the answers', async () => {
    const { root, app, navigate } = setup();
    app.start(snapshot);
    choose(root, 'budget', 'over');
    button(root.querySelector<HTMLElement>('.mo-q')!, 'Switch to the Twelve').click();
    root.dispatchEvent(new CustomEvent('minio:answer', { detail: { id: 'zip', value: '98101' }, bubbles: true }));
    skipToPlan(root);
    planButton(root, 'Get my full quote').click();
    fillLeadForm(root, 'sam@example.com');
    await flush();
    const url = new URL(navigate.mock.calls[0]![0] as string);
    expect(url.searchParams.get('model')).toBe('Twelve');
    expect(url.searchParams.get('zip')).toBe('98101');
  });

  it('a later Get my full quote after restore() updates the record and hands off with the stored id', async () => {
    const first = setup();
    first.app.start(snapshot);
    skipToPlan(first.root);
    planButton(first.root, "Let's talk").click();
    fillLeadForm(first.root, 'sam@example.com');
    await flush();

    const second = setup({ storage: first.storage });
    second.app.restore();
    planButton(second.root, 'Get my full quote').click();
    await flush();
    expect(second.fetchFn).toHaveBeenCalledTimes(1);
    expect(body(second.fetchFn).recordId).toBe(REC_ID);
    expect(body(second.fetchFn).ctaHistory).toEqual(['talk', 'design']);
    expect(new URL(second.navigate.mock.calls[0]![0] as string).searchParams.get('rid')).toBe(REC_ID);
  });

  it('keeps the record id when start() runs while a submit is in flight', async () => {
    let resolve!: (r: Response) => void;
    const pending = new Promise<Response>((r) => { resolve = r; });
    const fetchFn = vi.fn()
      .mockImplementationOnce(() => pending)
      .mockImplementationOnce(async () => reply(200, { id: REC_ID })) as unknown as typeof fetch;
    const { root, app, fetchFn: spy } = setup({ fetchFn });
    app.start(snapshot);
    skipToPlan(root);
    planButton(root, 'Get my full quote').click();
    fillLeadForm(root, 'sam@example.com');
    app.start({ ...snapshot, model: 'twelve' }); // client went to the planner and back
    resolve(reply(200, { id: REC_ID }));
    await flush();
    skipToPlan(root);
    planButton(root, "Let's talk").click();
    await flush();
    expect(spy).toHaveBeenCalledTimes(2);
    expect(body(spy, 1).recordId).toBe(REC_ID);
    expect(body(spy, 1).ctaHistory).toEqual(['design', 'talk']);
  });

  it('lead form asks where to send the quote and says there is no newsletter', () => {
    const { root, app } = setup();
    app.start(snapshot);
    skipToPlan(root);
    planButton(root, 'Get my full quote').click();
    expect(text(root.querySelector('.mo-lead__title')!)).toBe('Where should we send your quote?');
    expect(text(root)).not.toContain('Save your plan');
    const privacy = root.querySelector<HTMLElement>('#mo-lead-email-privacy')!;
    expect(text(privacy)).toBe(
      'We only use this to send your plan and quote and follow up on your project. No newsletter, no spam.',
    );
    const email = root.querySelector<HTMLInputElement>('input[type="email"]')!;
    expect(email.getAttribute('aria-describedby')).toContain('mo-lead-email-privacy');
    expect(email.parentElement!.nextElementSibling).toBe(privacy);
  });

  it('rejects an invalid email without sending anything', async () => {
    const { root, app, fetchFn } = setup();
    app.start(snapshot);
    skipToPlan(root);
    planButton(root, 'Get my full quote').click();
    fillLeadForm(root, 'not-an-email');
    await flush();
    expect(fetchFn).not.toHaveBeenCalled();
    expect(text(root)).toContain('valid email');
  });

  it('later CTA updates the same record without the form', async () => {
    const { root, app, fetchFn, navigate } = setup();
    app.start(snapshot);
    skipToPlan(root);
    planButton(root, 'Get my full quote').click();
    fillLeadForm(root, 'sam@example.com');
    await flush();
    planButton(root, "Let's talk").click();
    expect(root.querySelector('input[type="email"]')).toBeNull();
    await flush();
    expect(fetchFn).toHaveBeenCalledTimes(2);
    const sent = body(fetchFn, 1);
    expect(sent.recordId).toBe(REC_ID);
    expect(sent.ctaHistory).toEqual(['design', 'talk']);
    expect(navigate).toHaveBeenLastCalledWith('https://minioffice.co/lets-talk');
  });

  it('ignores a second click while a submit is in flight', async () => {
    let resolve!: (r: Response) => void;
    const pending = new Promise<Response>((r) => { resolve = r; });
    const { root, app, fetchFn, navigate } = setup({ fetchFn: vi.fn(() => pending) as unknown as typeof fetch });
    app.start(snapshot);
    skipToPlan(root);
    planButton(root, 'Get my full quote').click();
    fillLeadForm(root, 'sam@example.com');
    // The form and the saving screen replace Your plan, so the second and third clicks arrive as events.
    const click = (cta: string) => root.dispatchEvent(new CustomEvent('minio:cta', { detail: cta, bubbles: true }));
    click('talk');
    click('design');
    expect(fetchFn).toHaveBeenCalledTimes(1);
    resolve(reply(200, { id: REC_ID }));
    await flush();
    expect(fetchFn).toHaveBeenCalledTimes(1);
    expect(navigate).toHaveBeenCalledTimes(1);
    expect(new URL(navigate.mock.calls[0]![0] as string).searchParams.get('rid')).toBe(REC_ID);
  });

  it('failure shows the server message, Try again and Continue without saving', async () => {
    const fetchFn = vi.fn()
      .mockResolvedValueOnce(reply(422, { error: 'Field "Cost Low" cannot accept that value' }))
      .mockResolvedValueOnce(reply(200, { id: REC_ID })) as unknown as typeof fetch;
    const { root, app, navigate } = setup({ fetchFn });
    app.start(snapshot);
    skipToPlan(root);
    planButton(root, 'Get my full quote').click();
    fillLeadForm(root, 'sam@example.com');
    await flush();
    expect(text(root)).toContain('Field "Cost Low" cannot accept that value');
    expect(navigate).not.toHaveBeenCalled();
    button(root, 'Try again').click();
    await flush();
    expect(fetchFn).toHaveBeenCalledTimes(2);
    expect(new URL(navigate.mock.calls[0]![0] as string).searchParams.get('rid')).toBe(REC_ID);
  });

  it('Continue without saving a quote request opens the Permit Guide with no record id', async () => {
    const fetchFn = vi.fn(async () => reply(422, { error: 'Nope' })) as unknown as typeof fetch;
    const { root, app, navigate } = setup({ fetchFn });
    app.start(snapshot);
    skipToPlan(root);
    planButton(root, 'Get my full quote').click();
    fillLeadForm(root, 'sam@example.com');
    await flush();
    button(root, 'Continue without saving').click();
    expect(navigate).toHaveBeenCalledWith('https://minio-permit-guide.vercel.app/');
  });

  it('Continue without saving navigates', async () => {
    const fetchFn = vi.fn(async () => reply(422, { error: 'Nope' })) as unknown as typeof fetch;
    const { root, app, navigate } = setup({ fetchFn });
    app.start(snapshot);
    skipToPlan(root);
    planButton(root, "Let's talk").click();
    fillLeadForm(root, 'sam@example.com');
    await flush();
    expect(text(root)).toContain('Nope');
    button(root, 'Continue without saving').click();
    expect(navigate).toHaveBeenCalledWith('https://minioffice.co/lets-talk');
  });

  it('failure with no message in the body falls back to the status', async () => {
    const fetchFn = vi.fn(async () => reply(500, null)) as unknown as typeof fetch;
    const { root, app } = setup({ fetchFn });
    app.start(snapshot);
    skipToPlan(root);
    planButton(root, 'Get my full quote').click();
    fillLeadForm(root, 'sam@example.com');
    await flush();
    expect(text(root)).toContain('Server error 500');
  });

  it('shows the network error when fetch itself fails', async () => {
    const fetchFn = vi.fn(async () => { throw new Error('Failed to fetch'); }) as unknown as typeof fetch;
    const { root, app } = setup({ fetchFn });
    app.start(snapshot);
    skipToPlan(root);
    planButton(root, 'Get my full quote').click();
    fillLeadForm(root, 'sam@example.com');
    await flush();
    expect(text(root)).toContain('Failed to fetch');
    expect(Array.from(root.querySelectorAll('button')).some((b) => b.textContent === 'Try again')).toBe(true);
  });

  it('restores screen 2 and record id from storage', async () => {
    const first = setup();
    first.app.start(snapshot);
    toTruck(first.root);
    choose(first.root, 'truckAccess', 'no');
    skipToPlan(first.root);
    planButton(first.root, 'Get my full quote').click();
    fillLeadForm(first.root, 'sam@example.com');
    await flush();

    const second = setup({ storage: first.storage });
    expect(second.app.restore()).toEqual(snapshot);
    expect(second.root.querySelector('.mo-verdict')).not.toBeNull();
    expect(text(second.root.querySelector('.mo-card')!)).toContain('truck + shed mule');
    planButton(second.root, "Let's talk").click();
    await flush();
    expect(second.fetchFn).toHaveBeenCalledTimes(1);
    expect(body(second.fetchFn).recordId).toBe(REC_ID);
    expect(body(second.fetchFn).contact.email).toBe('sam@example.com');
  });

  it('restore returns null when nothing is stored', () => {
    const { app } = setup();
    expect(app.restore()).toBeNull();
  });

  it('start with a new snapshot keeps answers and clears the model override', () => {
    const first = setup();
    first.app.start(snapshot);
    toTruck(first.root);
    choose(first.root, 'truckAccess', 'no');
    first.root.dispatchEvent(new CustomEvent('minio:switch-model', { detail: 'station' }));
    expect(text(first.root.querySelector('.mo-card')!)).toContain('The Station');

    const second = setup({ storage: first.storage });
    second.app.start({ ...snapshot, model: 'twelve' });
    const card = text(second.root.querySelector('.mo-card')!);
    expect(card).toContain('The Twelve');
    expect(card).toContain('truck + shed mule');
    expect(text(second.root.querySelector('.mo-q')!)).toContain('Still interested?');
    const stored = JSON.parse(second.storage.getItem(STORAGE_KEY)!);
    expect(stored.answers.truckAccess).toBe('no');
    expect(stored.modelOverride).toBeUndefined();
  });

  it('storage errors are not swallowed', () => {
    const storage = fakeStorage();
    const { root, app } = setup({ storage });
    app.start(snapshot);
    storage.setItem = () => { throw new Error('quota exceeded'); };
    const errors: string[] = [];
    const onError = (e: ErrorEvent) => { e.preventDefault(); errors.push(e.message); };
    window.addEventListener('error', onError);
    choose(root, 'budget', 'yes');
    window.removeEventListener('error', onError);
    expect(errors.some((m) => m.includes('quota exceeded'))).toBe(true);
  });

  it('the end shows the verdict, with the range for these answers', () => {
    const { root, app } = setup();
    app.start(snapshot);
    answerAll(root);
    expect(root.querySelector('.mo-q')).toBeNull();
    const verdict = root.querySelector<HTMLElement>('.mo-app__panel .mo-verdict')!;
    const rec = recommend(snapshot, SHORT_ANSWERS);
    expect(verdict.querySelector('h2')!.textContent).toBe(verdictHeadline(rec));
    expect(document.activeElement).toBe(verdict.querySelector('h2'));
    expect(text(verdict)).toContain(toCheckText('baseSlab'));
    const range = verdictRange(handoffAnswers(rec.model, 1, SHORT_ANSWERS, rec.base));
    expect(range.kind).toBe('prices');
    expect(verdict.querySelector('.mo-verdict__range')!.textContent).toBe(pricesBlock(range).textContent);
    expect(verdict.querySelector('.mo-verdict__yard svg [data-pod]')).not.toBeNull();
    expect(Array.from(verdict.querySelectorAll('button')).map((b) => b.textContent))
      .toEqual(["Let's talk", 'Get my full quote', 'Back']);
    expect(verdict.querySelector('.mo-verdict__saved')).toBeNull();
  });

  it('the verdict shows no range for a talk recommendation', () => {
    const { root, app } = setup();
    app.start(snapshot);
    for (const [id, value] of Object.entries({ truckAccess: 'no', overhead: 'other', powerLines: 'yes', kitAccess: 'no' })) {
      root.dispatchEvent(new CustomEvent('minio:answer', { detail: { id, value }, bubbles: true }));
    }
    skipToPlan(root);
    expect(root.querySelector('.mo-verdict h2')!.textContent).toBe("Your yard needs a closer look. Let's talk it through.");
    expect(root.querySelector('.mo-verdict__range')).toBeNull();
  });

  it('Back from the verdict returns to the last question', () => {
    const { root, app } = setup();
    app.start(snapshot);
    answerAll(root);
    button(root.querySelector<HTMLElement>('.mo-verdict')!, 'Back').click();
    expect(qTitle(root)).toBe(questionCopy('panelRoute', 'sixteen').title);
  });

  it('there is no save cta and no photo event any more', async () => {
    const { root, app, fetchFn } = setup();
    app.start(snapshot);
    answerAll(root);
    expect(text(root)).not.toMatch(/Save my plan|Print/);
    expect(() => root.dispatchEvent(new CustomEvent('minio:photos', { detail: 'willSend', bubbles: true }))).not.toThrow();
    expect(root.querySelector('.mo-verdict')).not.toBeNull();
    // A stray 'save' cta is refused before anything is sent.
    const errors: string[] = [];
    const onError = (e: ErrorEvent) => { e.preventDefault(); errors.push(e.message); };
    window.addEventListener('error', onError);
    root.dispatchEvent(new CustomEvent('minio:cta', { detail: 'save', bubbles: true }));
    window.removeEventListener('error', onError);
    expect(errors.some((m) => m.includes('Unknown cta: save'))).toBe(true);
    await flush();
    expect(fetchFn).not.toHaveBeenCalled();
  });

  it('says the plan is in the inbox once the record is saved', async () => {
    const first = setup();
    first.app.start(snapshot);
    skipToPlan(first.root);
    planButton(first.root, "Let's talk").click();
    fillLeadForm(first.root, 'sam@example.com');
    await flush();
    const second = setup({ storage: first.storage });
    second.app.restore();
    expect(second.root.querySelector('.mo-verdict__saved')!.textContent).toBe('Your plan is in your inbox.');
  });

  it('the handoff URL always carries qty: 1 for one pod, 3 after setting 3', async () => {
    for (const qty of [1, 3]) {
      const { root, app, navigate } = setup();
      app.start({ ...snapshot, qty });
      skipToPlan(root);
      planButton(root, 'Get my full quote').click();
      fillLeadForm(root, 'sam@example.com');
      await flush();
      expect(new URL(navigate.mock.calls[0]![0] as string).searchParams.get('qty')).toBe(String(qty));
    }
  });

  it('changing an earlier answer after the end panel recomputes and stays consistent', () => {
    const { root, app } = setup();
    app.start(snapshot);
    answerAll(root);
    for (let i = 0; i < 4; i++) button(root.querySelector<HTMLElement>('.mo-app__panel')!, 'Back').click(); // route, panel, base, truck
    expect(text(root.querySelector('.mo-q')!)).toContain('Can a truck drive right up to the spot?');
    choose(root, 'truckAccess', 'no');
    expect(text(root.querySelector('.mo-q')!)).toContain('How wide is the narrowest point');
    expect(text(root.querySelector('.mo-card')!)).toContain('truck + shed mule');
    expect(root.querySelector('.mo-verdict')).toBeNull();
  });

  it('sends readable text for the answers, to-check list and lead time', async () => {
    const { root, app, fetchFn } = setup();
    app.start(snapshot);
    toTruck(root);
    choose(root, 'truckAccess', 'unsure');
    skipToPlan(root);
    planButton(root, "Let's talk").click();
    fillLeadForm(root, 'sam@example.com');
    await flush();
    const sent = body(fetchFn);
    expect(sent.readable.answers).toBe([
      `${questionCopy('budget', 'sixteen').title}: Yes`,
      `${questionCopy('when', 'sixteen').title}: Just exploring`,
      `${questionCopy('otherQuote', 'sixteen').title}: Not yet`,
      `${questionCopy('inside', 'sixteen').title}: None of these`,
      `${questionCopy('truckAccess', 'sixteen').title}: I'm not sure`,
    ].join('\n'));
    expect(sent.readable.toCheck).toContain(toCheckText('truckAccess'));
    expect(sent.readable.method).toBe('tilt trailer');
    expect(sent.readable.base).toBe('gravel pad');
    expect(sent.readable.leadTime).toContain('after we receive payment');
    expect(sent.snapshot).toEqual(snapshot);
  });

  it('switching the model changes the card and is sent as the pod model', async () => {
    const { root, app, fetchFn } = setup();
    app.start({ ...snapshot, model: 'twelve' });
    root.dispatchEvent(new CustomEvent('minio:switch-model', { detail: 'sixteen', bubbles: true }));
    expect(text(root.querySelector('.mo-card')!)).toContain('The Sixteen');
    skipToPlan(root);
    planButton(root, 'Get my full quote').click();
    fillLeadForm(root, 'sam@example.com');
    await flush();
    expect(body(fetchFn).snapshot.model).toBe('sixteen');
    expect(body(fetchFn).recommendation.model).toBe('sixteen');
  });

  it('a CTA from the phone bar closes the open details sheet so the form is not hidden behind it', () => {
    const { root, app } = setup();
    app.start(snapshot);
    answerAll(root);
    const card = root.querySelector<HTMLElement>('.mo-card')!;
    root.querySelector<HTMLButtonElement>('.mo-card__toggle')!.click();
    expect(card.dataset.open).toBe('true');
    planButton(root, 'Get my full quote').click();
    expect(card.dataset.open).toBe('false');
    expect(root.querySelector('.mo-card__toggle')!.getAttribute('aria-expanded')).toBe('false');
    expect(root.querySelector('input[type="email"]')).not.toBeNull();
  });

  it('start() closes the open details sheet', () => {
    const { root, app } = setup();
    app.start(snapshot);
    root.querySelector<HTMLButtonElement>('.mo-card__toggle')!.click();
    app.start(snapshot);
    expect(root.querySelector<HTMLElement>('.mo-card')!.dataset.open).toBe('false');
  });

  it('the details sheet stays open while answering', () => {
    const { root, app } = setup();
    app.start(snapshot);
    root.querySelector<HTMLButtonElement>('.mo-card__toggle')!.click();
    toTruck(root);
    choose(root, 'truckAccess', 'no');
    expect(root.querySelector<HTMLElement>('.mo-card')!.dataset.open).toBe('true');
  });

  it("I'm not sure stays on the question with the help open and a Next button", () => {
    const { root, app, storage } = setup();
    app.start(snapshot);
    toTruck(root);
    choose(root, 'truckAccess', 'unsure');
    const q = root.querySelector('.mo-q')!;
    expect(text(q)).toContain('Can a truck drive right up to the spot?');
    expect(q.querySelector('details')!.open).toBe(true);
    expect(JSON.parse(storage.getItem(STORAGE_KEY)!).answers.truckAccess).toBe('unsure');
    expect(text(root.querySelector('.mo-card')!)).toContain(toCheckText('truckAccess'));
    button(root, 'Next').click();
    expect(text(root.querySelector('.mo-q')!)).toContain('How wide is the narrowest point');
  });

  it('an answered question shows Next, which moves on without changing the answer', () => {
    const { root, app, storage } = setup();
    app.start(snapshot);
    toTruck(root);
    choose(root, 'truckAccess', 'no');
    button(root, 'Back').click();
    button(root, 'Next').click();
    expect(text(root.querySelector('.mo-q')!)).toContain('How wide is the narrowest point');
    expect(JSON.parse(storage.getItem(STORAGE_KEY)!).answers.truckAccess).toBe('no');
  });

  it('the panel question links the power spec with the standard door', () => {
    const storage = fakeStorage();
    storage.setItem(STORAGE_KEY, JSON.stringify({
      snapshot: { ...snapshot, model: 'station' },
      answers: { inside: ['none'], truckAccess: 'yes', existingBase: 'slab' },
      currentId: 'panelDistance', contact: { email: '', firstName: '', phone: '' }, recordId: null, ctaHistory: [],
    }));
    const { root, app } = setup({ storage });
    app.restore();
    expect(root.querySelector('.mo-q details a')!.getAttribute('href'))
      .toBe('contractor/power.html?model=station&door=standard&amps=30');
  });

  it('Review Focus 2: a v2 session is ignored', () => {
    const storage = fakeStorage();
    storage.setItem('minio-assessment-v2', JSON.stringify({ snapshot, answers: { door: 'flipped' }, currentId: 'door' }));
    const { app } = setup({ storage });
    expect(app.restore()).toBeNull();
  });

  it('a minio-assessment-v3 session is ignored', () => {
    const storage = fakeStorage();
    storage.setItem('minio-assessment-v3', JSON.stringify({ snapshot, answers: { truckAccess: 'yes' }, currentId: 'truckAccess' }));
    const { app } = setup({ storage });
    expect(app.restore()).toBeNull();
  });

  it('a minio-assessment-v4 session is ignored', () => {
    const storage = fakeStorage();
    storage.setItem('minio-assessment-v4', JSON.stringify({
      snapshot, answers: { truckAccess: 'yes' }, currentId: 'truckAccess',
      contact: { email: '', firstName: '', phone: '' }, recordId: null, ctaHistory: [],
    }));
    const { app } = setup({ storage });
    expect(app.restore()).toBeNull();
  });

  it('a minio-assessment-v5 session is ignored', () => {
    const storage = fakeStorage();
    storage.setItem('minio-assessment-v5', JSON.stringify({
      snapshot, answers: { truckAccess: 'yes', photos: 'skip' }, currentId: 'end',
      contact: { email: 'a@b.co', firstName: '', phone: '' }, recordId: null, ctaHistory: ['save'],
    }));
    const { app } = setup({ storage });
    expect(app.restore()).toBeNull();
  });

  it('exposes the same minClearance function the plan card uses, for the planner toast', () => {
    const { app } = setup();
    expect(app.minClearance).toBe(minClearance);
    const l: PlannerSnapshot = { ...snapshot, lot: { shape: 'L', notchCorner: 'tr', notchW: 20, notchD: 15 }, podX: 30, podY: 21 };
    expect(app.minClearance(l)).toBe(1);
  });

  it('the stored snapshot carries the lot and restore() returns it', () => {
    const { app, storage } = setup();
    const l: PlannerSnapshot = { ...snapshot, lot: { shape: 'L', notchCorner: 'bl', notchW: 10, notchD: 8 } };
    app.start(l);
    expect(JSON.parse(storage.getItem(STORAGE_KEY)!).snapshot.lot).toEqual(l.lot);
    expect(app.restore()!.lot).toEqual(l.lot);
  });

  it('switching to a model with different clearances clears the path width and overhead answers', () => {
    const { root, app, storage } = setup();
    app.start(snapshot);
    toTruck(root);
    choose(root, 'truckAccess', 'no');
    choose(root, 'pathWidth', 'wide');
    choose(root, 'turn', 'none');
    choose(root, 'overhead', 'clear');
    root.dispatchEvent(new CustomEvent('minio:switch-model', { detail: 'station', bubbles: true }));
    const answers = JSON.parse(storage.getItem(STORAGE_KEY)!).answers;
    expect(answers.pathWidth).toBeUndefined();
    expect(answers.overhead).toBeUndefined();
    expect(answers.truckAccess).toBe('no');
    // The client was on pathGround; the cleared questions come first, so they are asked again.
    expect(qTitle(root)).toBe(questionCopy('pathWidth', 'station').title);
  });

  it('switching model while on a question the cleared answers hid goes back to the path width question', () => {
    const { root, app } = setup();
    app.start(snapshot);
    toTruck(root);
    choose(root, 'truckAccess', 'no');
    choose(root, 'pathWidth', 'narrow');
    choose(root, 'turn', 'none');
    choose(root, 'removable', 'no');
    choose(root, 'overhead', 'clear');
    choose(root, 'pathGround', 'solid');
    expect(text(root.querySelector('.mo-q')!)).toContain('power lines');
    root.dispatchEvent(new CustomEvent('minio:switch-model', { detail: 'station', bubbles: true }));
    expect(text(root.querySelector('.mo-q')!)).toContain('How wide is the narrowest point');
  });

  it('what is inside: Next stores the selection as an array and "not sure" goes on the rep list', async () => {
    const { root, app, storage, fetchFn } = setup();
    app.start(snapshot);
    choose(root, 'budget', 'yes');
    aboutYou(root);
    button(root, 'Skip for now').click();
    chooseInside(root, ['half', 'kitchenette']);
    expect(JSON.parse(storage.getItem(STORAGE_KEY)!).answers.inside).toEqual(['half', 'kitchenette']);
    expect(qTitle(root)).toBe(questionCopy('truckAccess', 'sixteen').title);
    button(root, 'Back').click();
    expect(qTitle(root)).toBe(questionCopy('inside', 'sixteen').title);
    button(root, 'Next').click(); // the stored selection is still ticked
    choose(root, 'truckAccess', 'yes');
    choose(root, 'existingBase', 'slab');
    expect(root.querySelector<HTMLAnchorElement>('.mo-q details a')!.getAttribute('href'))
      .toBe('contractor/power.html?model=sixteen&door=standard&amps=50');
    choose(root, 'panelDistance', 'lt25');
    choose(root, 'panelRoute', 'soft');
    skipToPlan(root);
    planButton(root, "Let's talk").click();
    fillLeadForm(root, 'sam@example.com');
    await flush();
    const sent = body(fetchFn);
    expect(sent.answers.inside).toEqual(['half', 'kitchenette']);
    expect(sent.readable.answers).toContain(`${questionCopy('inside', 'sixteen').title}: ${questionCopy('inside', 'sixteen').options[0]!.label}, A kitchenette`);
    expect(sent.recommendation.amps).toBe(50);
  });

  it('what is inside: "not sure" shows the check text and 50A', () => {
    const { root, app } = setup();
    app.start(snapshot);
    choose(root, 'budget', 'yes');
    aboutYou(root);
    button(root, 'Skip for now').click();
    chooseInside(root, ['unsure']);
    expect(text(root.querySelector('.mo-card')!)).toContain(toCheckText('inside'));
  });

  it('Review Focus 3: switching model while on removable lands on a visible question', () => {
    const { root, app } = setup();
    app.start({ ...snapshot, model: 'twelve' });
    choose(root, 'budget', 'yes', 'twelve');
    aboutYou(root);
    button(root, 'Skip for now').click();
    chooseInside(root, ['none'], 'twelve');
    choose(root, 'truckAccess', 'no', 'twelve');
    choose(root, 'pathWidth', 'narrow', 'twelve');
    expect(qTitle(root)).toBe(questionCopy('turn', 'twelve').title);
    choose(root, 'turn', 'none', 'twelve');
    expect(qTitle(root)).toBe(questionCopy('removable', 'twelve').title);
    root.dispatchEvent(new CustomEvent('minio:switch-model', { detail: 'sixteen', bubbles: true }));
    expect(qTitle(root)).toBe(questionCopy('pathWidth', 'sixteen').title);
  });

  it('switching model on a visible question with pathWidth hidden stays on that question', () => {
    // A truck reaches the spot, so pathWidth is not asked (the stored pathWidth answer is stale).
    // The client is on existingBase, which stays visible, so the switch must not move them to pathWidth.
    const storage = fakeStorage();
    storage.setItem(STORAGE_KEY, JSON.stringify({
      snapshot: { ...snapshot, model: 'twelve' },
      answers: { inside: ['none'], truckAccess: 'yes', pathWidth: 'narrow' },
      currentId: 'existingBase', contact: { email: '', firstName: '', phone: '' }, recordId: null, ctaHistory: [],
    }));
    const { root, app } = setup({ storage });
    app.restore();
    expect(qTitle(root)).toBe(questionCopy('existingBase', 'twelve').title);
    root.dispatchEvent(new CustomEvent('minio:switch-model', { detail: 'sixteen', bubbles: true }));
    expect(qTitle(root)).toBe(questionCopy('existingBase', 'sixteen').title);
  });

  it('switching model from the end panel clears the turn answer and asks the earliest cleared question', () => {
    const { root, app, storage } = setup();
    app.start({ ...snapshot, model: 'twelve' });
    choose(root, 'budget', 'yes', 'twelve');
    aboutYou(root);
    button(root, 'Skip for now').click();
    chooseInside(root, ['shower'], 'twelve');
    choose(root, 'truckAccess', 'no', 'twelve');
    choose(root, 'pathWidth', 'wide', 'twelve');
    choose(root, 'turn', 'roomy', 'twelve');
    choose(root, 'overhead', 'clear', 'twelve');
    choose(root, 'pathGround', 'solid', 'twelve');
    button(root, 'Skip').click(); // the optional access notes
    choose(root, 'existingBase', 'slab', 'twelve');
    choose(root, 'panelDistance', 'lt25', 'twelve');
    choose(root, 'panelRoute', 'soft', 'twelve');
    expect(root.querySelector('.mo-verdict')).not.toBeNull();
    expect(text(root)).toContain('A turn with plenty of room');

    cardButton(root, 'Switch to the Sixteen').click();

    const answers = JSON.parse(storage.getItem(STORAGE_KEY)!).answers;
    expect(answers.turn).toBeUndefined();
    expect(answers.pathWidth).toBeUndefined();
    expect(answers.truckAccess).toBe('no');
    expect(root.querySelector('.mo-verdict')).toBeNull();
    expect(qTitle(root)).toBe(questionCopy('pathWidth', 'sixteen').title);
    // The readable answers (what the print summary and the lead record show) carry no turn line.
    expect(text(root.querySelector('.print-summary')!)).not.toContain(questionCopy('turn', 'sixteen').title);
  });

  it('switching model before any model-relative answer exists stays on the current question', () => {
    const { root, app, storage } = setup();
    app.start({ ...snapshot, model: 'twelve' });
    choose(root, 'budget', 'yes', 'twelve');
    aboutYou(root);
    button(root, 'Skip for now').click();
    chooseInside(root, ['shower'], 'twelve');
    expect(qTitle(root)).toBe(questionCopy('truckAccess', 'twelve').title);
    cardButton(root, 'Switch to the Sixteen').click();
    expect(qTitle(root)).toBe(questionCopy('truckAccess', 'sixteen').title);
    expect(JSON.parse(storage.getItem(STORAGE_KEY)!).answers).toEqual({ budget: 'yes', when: 'exploring', otherQuote: 'no', inside: ['shower'] });
  });

  it('start() with a model of different clearances clears path width and overhead; the same model keeps them', () => {
    const first = setup();
    first.app.start(snapshot);
    toTruck(first.root);
    choose(first.root, 'truckAccess', 'no');
    choose(first.root, 'pathWidth', 'wide');
    choose(first.root, 'turn', 'none');
    choose(first.root, 'overhead', 'clear');

    const same = setup({ storage: first.storage });
    same.app.start(snapshot);
    let answers = JSON.parse(same.storage.getItem(STORAGE_KEY)!).answers;
    expect(answers.pathWidth).toBe('wide');
    expect(answers.overhead).toBe('clear');

    const other = setup({ storage: first.storage });
    other.app.start({ ...snapshot, model: 'twelve' });
    answers = JSON.parse(other.storage.getItem(STORAGE_KEY)!).answers;
    expect(answers.pathWidth).toBeUndefined();
    expect(answers.overhead).toBeUndefined();
    expect(answers.truckAccess).toBe('no');
  });

  it('keeps a print summary for the browser to print', () => {
    const { root, app } = setup();
    app.start(snapshot);
    toTruck(root);
    choose(root, 'truckAccess', 'unsure');
    const summary = root.querySelector('.print-summary');
    expect(summary).not.toBeNull();
    const t = text(summary!);
    expect(t).toContain(headline(recommend(snapshot, { inside: ['none'], truckAccess: 'unsure' })));
    expect(t).not.toMatch(/\$\d/);
    expect(t).toContain('Ready to ship about');
    expect(t).toContain("We'll check these with you on the call");
    expect(t).toContain(toCheckText('truckAccess'));
    expect(t).toContain("I'm not sure");
    const steps = Array.from(summary!.querySelectorAll('ol > li')).map((li) => li.firstChild!.textContent);
    expect(steps).toEqual(['Delivery', 'Base', 'Power']);
    expect(t).toContain('An electrician adds a 30-amp outdoor outlet near the pod');
  });

describe('when and other quotes in the app', () => {
  it('"as soon as possible" puts the timing note and the rep line on the card', () => {
    const { root, app } = setup();
    app.start(snapshot);
    choose(root, 'budget', 'yes');
    choose(root, 'when', 'asap');
    const card = text(root.querySelector('.mo-card')!);
    expect(card).toContain('Our build time is about');
    expect(card).toContain('after we receive payment');
    expect(card).toContain(toCheckText('timing'));
  });

  it('puts the quote line in the rep list sent to Airtable', async () => {
    const { root, app, fetchFn } = setup();
    app.start(snapshot);
    choose(root, 'budget', 'yes');
    choose(root, 'when', 'exploring');
    choose(root, 'otherQuote', 'yes');
    button(root, 'Continue').click();
    skipToPlan(root);
    planButton(root, 'Get my full quote').click();
    fillLeadForm(root, 'a@b.co');
    await flush();
    const sent = body(fetchFn);
    expect(sent.readable.toCheck).toContain('Has another quote');
    expect(sent.readable.toCheck).not.toContain('One thing to get right');
  });
});
});
