import { describe, it, expect } from 'vitest';
import { questionCopy, PANEL_EXPLAINER } from '../../src/assessment/ui/questions-copy';
import { QUESTION_ORDER } from '../../src/assessment/core/questions';
import type { QuestionId } from '../../src/assessment/core/types';

const ALL: QuestionId[] = QUESTION_ORDER;
// About you questions are about the client: no how-to-measure steps, and only whoUses has a "not sure" choice.
const ABOUT_YOU: QuestionId[] = ['whoUses', 'when', 'otherQuote', 'mustGetRight', 'accessNotes']; // accessNotes: free text, nothing to measure

describe('question copy', () => {
  it('every visible question has copy, steps and an "I\'m not sure" option (except zip)', () => {
    for (const id of ALL) {
      const c = questionCopy(id, 'sixteen');
      expect(c.title.length).toBeGreaterThan(0);
      if (ABOUT_YOU.includes(id)) {
        expect(c.steps, id).toEqual([]);
        if (id === 'whoUses') expect(c.options.at(-1)).toEqual({ value: 'unsure', label: 'Not sure yet' });
        continue;
      }
      if (id !== 'budget') expect(c.steps.length).toBeGreaterThan(0);
      if (id === 'budget') expect(c.options.at(-1)).toEqual({ value: 'unsure', label: 'Not sure yet' });
      else if (id !== 'zip') expect(c.options.at(-1)).toEqual({ value: 'unsure', label: "I'm not sure" });
    }
  });

  it('keeps each steps list to 2-4 steps (zip has one), each starting with a verb-like word and ending in a full stop', () => {
    for (const id of ALL) {
      const { steps } = questionCopy(id, 'sixteen');
      if (id === 'budget' || ABOUT_YOU.includes(id)) expect(steps).toEqual([]); // nothing to measure
      else if (id === 'zip') expect(steps.length).toBe(1);
      else {
        expect(steps.length).toBeGreaterThanOrEqual(2);
        expect(steps.length).toBeLessThanOrEqual(4);
      }
      for (const s of steps) expect(s).toMatch(/^[A-Z][a-z]+ .*[.?]$/);
    }
  });

  it('accessNotes is a free-text question', () => {
    const c = questionCopy('accessNotes', 'sixteen');
    expect(c.kind).toBe('text');
    expect(c.options).toEqual([]);
    expect(c.title).toBe('Anything else we should know?');
  });

  it('the surface question says "Grass or lawn" and states no unconfirmed fact', () => {
    const c = questionCopy('surface', 'sixteen');
    expect(c.options[0]).toEqual({ value: 'grass', label: 'Grass or lawn' });
    expect(c.help).not.toMatch(/is fine/i);
  });

  it('option values match the Answers types', () => {
    const values = (id: QuestionId) => questionCopy(id, 'sixteen').options.map((o) => o.value);
    expect(values('budget')).toEqual(['yes', 'stretch', 'over', 'unsure']);
    expect(values('whoUses')).toEqual(['me', 'partner', 'clients', 'family', 'unsure']);
    expect(values('when')).toEqual(['asap', '1to3', '3to6', 'later', 'exploring']);
    expect(values('otherQuote')).toEqual(['yes', 'no']);
    expect(values('pathGround')).toEqual(['solid', 'soft', 'shortSteps', 'steep', 'unsure']);
    expect(values('turn')).toEqual(['none', 'roomy', 'tight', 'unsure']);
    expect(values('removable')).toEqual(['fence', 'other', 'no', 'unsure']);
    expect(values('panelRoute')).toEqual(['soft', 'hard', 'both', 'unsure']);
  });

  it('exact titles and labels the spec fixes', () => {
    expect(questionCopy('removable', 'sixteen').title).toBe('Could everything that makes it narrow or tight come down and go back up?');
    expect(questionCopy('panelRoute', 'sixteen').title).toBe("What's between the panel and the spot?");
    expect(questionCopy('turn', 'sixteen').title).toBe('Does the pod have to go around a tight corner on the way in?');
    expect(questionCopy('pathGround', 'sixteen').title).toBe("What's the ground like on the way in?");
    expect(questionCopy('pathGround', 'sixteen').title).not.toMatch(/underfoot/i);
    expect(questionCopy('pathGround', 'sixteen').options[0]!.label).toBe('Solid, flat or a gentle slope (under about 10°)');
    expect(questionCopy('pathGround', 'sixteen').options[2]!.label).toBe('A few short steps (under 1.5 ft)');
    expect(questionCopy('turn', 'twelve').options[1]!.label).toContain('20 ft');
    expect(questionCopy('turn', 'sixteen').options[1]!.label).toContain('24 ft');
    expect(questionCopy('turn', 'station').options[1]!.label).toContain('24 ft');
  });

  it('the inside help only says a plumber connects a bathroom', () => {
    const help = questionCopy('inside', 'sixteen').help;
    expect(help).toMatch(/licensed plumber/);
    expect(help).not.toMatch(/\bft\b|feet|house/i);
  });

  it('no longer has water-distance or door copy', () => {
    for (const id of ['waterDistance', 'door']) {
      expect(() => questionCopy(id as QuestionId, 'sixteen')).toThrow(/unknown question/);
    }
  });

  it('help never points at the old "To check" list', () => {
    for (const id of ALL) expect(questionCopy(id, 'sixteen').help).not.toContain('"To check"');
  });

  it('panel explainer covers what, looks and where', () => {
    expect(PANEL_EXPLAINER.title).toBe("What's an electrical panel?");
    const t = PANEL_EXPLAINER.paragraphs.join(' ');
    for (const w of ['garage', 'basement', 'meter', 'electrician']) expect(t).toContain(w);
  });

  it('no forbidden topics in any client copy', () => {
    const blob = JSON.stringify([...ALL.map((id) => questionCopy(id, 'station')), PANEL_EXPLAINER]).toLowerCase();
    for (const w of ['permit', 'septic', 'amperage', 'internet']) expect(blob).not.toContain(w);
    expect(blob).not.toMatch(/\bamps?\b|\b(30|50) ?a\b/);
  });
});
