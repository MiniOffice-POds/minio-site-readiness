# Readiness v4: Permit Guide changes Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make the Permit Guide the second step after the Site Readiness Assessment: read the handoff link, skip what's already answered, prefill the email server-side, tie the Zoho lead to the assessment record, keep the delivery method unchanged when the pod has plumbing, and name the right amperage.

**Architecture:** Plain HTML/CSS/JS with Vercel Node functions, no build step and no dependencies (repo rule). A new pure `prefill.js` (the same UMD wrapper as `pricing.js`) parses the link and is unit-tested with Node. `app.js` applies the prefill by answering screens through the existing buttons, so all of Chris's branching is reused unchanged. A new `api/handoff.js` reads the Airtable record.

**Tech Stack:** Vanilla JS, Node 24 test scripts, Vercel functions, Airtable REST, Zoho CRM.

**Repo:** https://github.com/fedserrano96-ai/minio-quoting-tool. Work on a branch `readiness-v4-handoff` and open a PR. Pushing to `main` deploys production.

**Spec:** `docs/superpowers/specs/2026-12-07-readiness-assessment-v4-design.md` in the assessment repo (§13, §14.9). Read the repo's own `CLAUDE.md` and `README.md` first. The contract is `docs/handoff-fields.md`, written by the assessment plan's Task 12.

## Global Constraints

- Repo rules (from its `CLAUDE.md`):
  - no build step or dependencies
  - `pricing.js` numbers and formulas are unchanged
  - run `npm test` after touching `pricing.js`, and recapture `tests/scenarios.json` only if totals or captured text move on purpose (say so in the commit)
  - `PG_MODE` stays `test`
  - never commit secrets
  - copy is warm and direct, with no em dashes, and Fred sees it first
- No name, email or phone is read from the URL. The email comes only from `GET /api/handoff`.
- A bad, unknown or missing link value is ignored on its own. The guide must never fail or block because of the link.
- A bathroom or kitchenette never changes the delivery method (Fred, 2026-12-07).
- Power wording: 30A without a bathroom or kitchenette, 50A with either (Fred, 2026-12-07). The price stays the same.

## Review Focus

1. **A link with only some answers** (e.g. `clearance` present but `turns` missing). The guide must stop at the first unanswered screen and ask it normally. (Test in Task 1.)
2. **The client presses Back onto an auto-answered screen.** It shows with the prefilled choice visible and does not auto-advance again. (Browser check in Task 2.)
3. **An `rid` that doesn't exist, or Airtable being down.** The email field just stays empty and the quiz works. No error is shown to the client, and the function logs it. (Test in Task 3.)
4. **The client changes the prefilled pod** on the model screen. The later prefilled answers (clearance, turns) still apply, because they describe the yard, not the pod. The extras pre-tick only once. (Browser check in Task 2.)
5. **The guide opened without `from=readiness`** behaves exactly as today: no banner, no step label, no `/api/handoff` call. (Test in Task 1.)

---

### Task 1: Parse the handoff link

**Files:**
- Create: `prefill.js`, `tests/prefill.test.js`, `docs/handoff-fields.md` (copied verbatim from the assessment repo)
- Modify: `package.json` (`"test": "node tests/pricing.test.js && node tests/prefill.test.js"`), `index.html` (load `prefill.js` before `app.js`)

**Interfaces:**
- Produces: `parsePrefill(search: string) → null | { rid: string|null, model: 'Twelve'|'Sixteen'|'Station Pod'|null, zip: string|null, extras: string[], clearance: 'yes'|'no'|null, turns: 'yes'|'no'|null, power: 'yes'|'no'|null, distance: 'yes'|'no'|null }`. It returns `null` unless `from=readiness`.

- [ ] **Step 1: Write the failing tests** in `tests/prefill.test.js` using `node:assert`:
  - `parsePrefill('')` → `null`
  - `parsePrefill('?model=Sixteen')` → `null`
  - a full link parses every field
  - `model=Huge` → `model: null`; `zip=9810` → `zip: null`; `clearance=maybe` → `null`
  - `extras=1/2 bath,Sauna` → `['1/2 bath']`
  - `rid=bad` → `rid: null`; `rid=recABCDEFGHIJKLMN` is kept
  - `email=x@y.com` in the link does not appear anywhere in the result
- [ ] **Step 2: Run** `npm test`. Expected: FAIL.
- [ ] **Step 3: Implement `parsePrefill`.** Valid values: `zip` matches `^\d{5}$`, `rid` matches `^rec[A-Za-z0-9]{14}$`, and `extras` must be in `['1/2 bath','3/4 bath','Kitchenette']`.
- [ ] **Step 4: Run** `npm test`. Expected: PASS.
- [ ] **Step 5: Commit** with the message `feat: parse the Readiness Assessment handoff link`.

### Task 2: Apply the prefill in the quiz

**Files:**
- Modify: `app.js` (prefill state, auto-answer, banner, step label), `index.html` (banner element), `styles.css`

**Interfaces:**
- Consumes: `parsePrefill` (Task 1).

- [ ] **Step 1: Prefill state.** At start-up, `const pre = parsePrefill(location.search)`. If `pre.zip` is set, set `answers.zip = pre.zip` (`show()` already skips `s-zip` when `answers.zip` is set).
- [ ] **Step 2: Auto-answer screens in `afterShow(id)`.** Each screen is answered once, on the first forward visit only, never on Back:
  - `s-model`: click the `[data-model="<pre.model>"]` button
  - `s-extras`: tick the matching `#extras input[value]` boxes, without advancing (the client still sees AC, solar and so on)
  - `s-q-clearance`, `s-q-turns`, `s-q-power-a`, `s-q-power-b`, `s-q-distance-a`, `s-q-distance-b`: click the button whose `data-q` and `data-a` match the prefilled value

  Track the answered screen ids in a `Set`.
- [ ] **Step 3: Banner and step label.** When `pre` is not null, show the banner with "Picking up where you left off" and the model and ZIP, and set the header to "Step 2 of 2: Design and price your pod". Copy goes to Fred.
- [ ] **Step 4: Check in the browser** (local server or Vercel preview):
  - a full link lands on the first unanswered screen (the permit choice, then HOA)
  - Back onto an auto-answered screen stays put
  - changing the pod keeps the clearance and turns answers
  - no params at all behaves exactly as today

  Take screenshots for the PR.
- [ ] **Step 5: Run** `npm test`. Expected: PASS.
- [ ] **Step 6: Commit** with the message `feat: skip questions the Readiness Assessment already answered`.

### Task 3: Prefill the email server-side; tie the Zoho lead to the assessment

**Files:**
- Create: `api/handoff.js`, `tests/handoff.test.js`
- Modify: `api/_lib/config.js` (Airtable base `appj87SHEgZafCMC2`, table `Submissions`, `AIRTABLE_PAT` env), `app.js` (call `/api/handoff` when `pre.rid` is set; fill `#email-in-r`, `#email-in-u` and `#co-email`, and the first name in checkout if empty; send `rid` in the `/api/quote` body), `api/quote.js` (accept a valid `rid` and add a line `Readiness Assessment record: <rid>` to the Zoho note), `package.json` test script, `README.md` (new env var, handoff section)

**Interfaces:**
- Produces: `GET /api/handoff?rid=<rec…>`:
  - `200 { firstName, email }` when found
  - `404 {}` when not found
  - `400` for a bad rid
  - `502` when Airtable fails

  It never returns other fields. The pure part is `lookupHandoff(rid, env, fetchFn)`, exported for the test.

- [ ] **Step 1: Write the failing tests** with a mocked `fetchFn`:
  - a found record returns only `firstName` and `email`, even though the mocked record has `Phone` and `Answers`
  - a bad rid gives 400 and makes no fetch
  - an Airtable 404 gives 404
  - an Airtable 500 gives 502
- [ ] **Step 2: Run** `npm test`. Expected: FAIL.
- [ ] **Step 3: Implement it.** In `app.js`, a failed `/api/handoff` leaves the fields empty and logs to the console. It shows nothing to the client.
- [ ] **Step 4: Run** `npm test`. Expected: PASS. Fred adds `AIRTABLE_PAT` to the Vercel project. On the preview, use a real test `rid` and confirm the email is prefilled and the Zoho test lead's note has the rid line.
- [ ] **Step 5: Commit** with the message `feat: prefill the email from the assessment record; link the Zoho note to it`.

### Task 4: Plumbing keeps the delivery method; 30A/50A wording

**Files:**
- Modify: `app.js` (the `check-next` handler: drop the `if (wet) { showResult('R0', …) }` shortcut, so plumbing with no size flag continues to `s-q-clearance` like a dry pod; the `big` probe stays as it is), `pricing.js` (copy only: the electrical line's `sub` is `'30A pedestal, plug and cord'` unless `answers.extras` includes any of `PLUMBING`, in which case it stays `'50A pedestal, plug and cord'`)
- Test: `tests/pricing.test.js`, `tests/scenarios.json` only if captured text moves

- [ ] **Step 1: Write the failing test.** For `extras: []` the electrical line's `sub` starts with `30A`. For `['Kitchenette']` and `['1/2 bath']` it starts with `50A`. The electrical `amount` is identical in all three cases.
- [ ] **Step 2: Run** `npm test`. Expected: FAIL.
- [ ] **Step 3: Make the two changes.** If `scenarios.json` captures the `sub` text, recapture it and say so in the commit. Totals must not move, because `pricing.js` amounts don't change. The flow change lives in `app.js`, outside the pricing test.
- [ ] **Step 4: Run** `npm test`. Expected: PASS. In the browser: Sixteen + 1/2 bath on the permitted path → keep plumbing → it now asks the delivery questions and lands on a mule or crane result (not "Assembled on site"). The quote shows the permit lines and "Interior finish after inspection".
- [ ] **Step 5: Commit** with the message `fix: plumbing no longer forces on-site assembly; 30A unless bath or kitchenette`.
