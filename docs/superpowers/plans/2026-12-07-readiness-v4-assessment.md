# Readiness Assessment v4 (assessment repo) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ship v4 of the Site Readiness Assessment: hosted on Vercel, with an early all-in price range, an "About you" group, the agreed question, drawing and planner changes, no client-facing quote, a prefilled handoff to the Permit Guide, and Zoho lead creation plus a plan email.

**Architecture:** Same shape as v3. Pure rules and pricing live in `src/assessment/core`, DOM views in `src/assessment/ui`, the yard planner stays plain JS in `index.html`, and server code lives in `src/server` behind thin Vercel functions in `api/`. The price ranges are generated from a vendored copy of the Permit Guide's `pricing.js` by a script, and a test keeps them in sync.

**Tech Stack:** TypeScript, esbuild, Vitest (jsdom), Vercel Node functions, Airtable REST, Zoho CRM REST.

**Spec:** `docs/superpowers/specs/2026-12-07-readiness-assessment-v4-design.md` (read it with this plan; § numbers below refer to it). Companion plan for the other repo: `docs/superpowers/plans/2026-12-07-readiness-v4-permit-guide.md`.

## Global Constraints

- TypeScript over JavaScript for all new code in `src/` and `api/`. npm. No new runtime dependencies.
- Client-facing copy: plain English, no technical language, no em dashes. Never mention permits, sewer vs. septic, or on-site work because of a bathroom. Mini·O "arranges" and never "builds". Lead times read "about N weeks after we receive payment". Fred reviews every new string.
- No price is shown to the client anywhere except the §5.1 range screen.
- Internal numbers stay internal. The Draft tab's cost and margin columns are never copied anywhere.
- Power is 30A by default and 50A when the pod has a bathroom and/or a kitchenette. "Not sure" counts as 50A.
- A bathroom or kitchenette never changes the delivery method.
- No name, email or phone in any URL. The handoff link carries only the Airtable record id and non-personal answers.
- Errors are raised or shown, never swallowed. The one sanctioned case is §14.8: a Zoho failure after a successful Airtable save is recorded on the Airtable record and logged, and the client still sees success.
- Zoho test mode: until `ZOHO_MODE=live`, leads go to Fred and are tagged Test, and email only goes to `@minioffice.co` addresses.
- `permitting-engine/` is not touched.
- Storage key `minio-assessment-v4`. `Assessment Version` = `v4`. No new Airtable fields.
- Push to a branch and open a PR. The Vercel preview is the launch check. Never push to `main` directly.

## Review Focus

1. **Stale stored answers from v3 or a half-finished v4 session.** The storage key bump must make any old session start fresh, never throw on load. (Test in Task 11.)
2. **"I'm not sure" or skipped answers in the handoff link.** They must be left out of the link, never sent as `no`. (Test in Task 12.)
3. **The client switches model after answering** (budget screen "Switch to the Twelve" or the card's switch). The range, the amperage, the handoff `model` and the Airtable model must all follow the switched model. (Tests in Tasks 3 and 12.)
4. **The Zoho call fails or times out.** The client still sees success, the error is appended to the Airtable record's `Cost Notes`, and nothing is retried silently in a loop. (Test in Task 13.)
5. **Returning from the Permit Guide with the browser Back button.** Your plan must restore from storage with the record id intact, so a second button click updates the same Airtable record and Zoho lead instead of creating new ones. (Test in Task 12.)

---

### Task 1: Move hosting to Vercel

**Files:**
- Create: `api/submit.ts`, `api/geocode.js`, `vercel.json`, `.vercelignore`
- Create: `src/server/submit-handler.ts` (the logic now in `netlify/functions/submit.ts`, framework-free)
- Modify: `src/assessment/ui/app.ts:27` (`SUBMIT_URL = '/api/submit'`), `package.json` (`engines.node` → `"24.x"`, matching the Permit Guide)
- Replace: `netlify.toml` with a redirect-only config; delete `netlify/functions/`
- Test: `tests/server/submit.test.ts` (retarget to the new handler)

**Interfaces:**
- Produces: `handleSubmit(req: { method: string; body: string | null }, env: { AIRTABLE_PAT?: string }, fetchFn: typeof fetch): Promise<{ status: number; body: unknown }>` in `src/server/submit-handler.ts`. Task 13 extends it.

- [ ] **Step 1: Retarget the existing submit tests** to call `handleSubmit` instead of the Netlify `handler`, with `{ status, body }` in place of `{ statusCode, body: string }`. Keep every existing case.
- [ ] **Step 2: Run** `npx vitest run tests/server/submit.test.ts`. Expected: FAIL, because `submit-handler` doesn't exist yet.
- [ ] **Step 3: Move the logic** from `netlify/functions/submit.ts` into `handleSubmit`, unchanged apart from the signature. `api/submit.ts` is a thin `(req, res)` Vercel adapter that reads the raw body, calls `handleSubmit(…, process.env, fetch)` and writes the status and JSON. `api/geocode.js` adapts `permitting-engine/netlify/functions/geocode.js`'s `handler(event)` to `(req, res)` by passing `{ queryStringParameters: req.query }`.
- [ ] **Step 4: Write `vercel.json`:**
  - `buildCommand: "npm run build"`, `outputDirectory: "."`
  - the two headers from `netlify.toml` (`X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`)
  - a rewrite `/.netlify/functions/geocode` → `/api/geocode`, so `permitting-engine/` keeps working untouched

  Write `.vercelignore` listing what the Netlify build command strips: `permitting-engine/research`, `permitting-engine/docs`, `permitting-engine/tests`, `permitting-engine/CLAUDE.md`, `permitting-engine/README.md`, `permitting-engine/permitting_engine_data_model.md`, `site-readiness-spec.md`, `docs`, `tests`.
- [ ] **Step 5: Run** `npm test` and `npm run build`. Expected: all pass, build clean.
- [ ] **Step 6: Fred sets up the project (manual).** Fred creates the Vercel project in "MiniOffice Projects" from this repo, sets `AIRTABLE_PAT`, and gives the production URL. Push the branch and open the PR. On the preview: submit one lead with an `@minioffice.co` email and confirm the Airtable record. Load `permitting-engine/` and confirm a geocode call returns 200.
- [ ] **Step 7: Make `netlify.toml` redirect-only:** `[[redirects]] from = "/*" to = "<vercel production URL>/:splat" status = 301 force = true`, with `publish = "."` and no build command. Delete `netlify/functions/`.
- [ ] **Step 8: Commit** with the message `chore(v4): move hosting to Vercel; Netlify redirects`.

### Task 2: Pod order and the mismatch bug

**Files:**
- Modify: `index.html:1366-1385` (sidebar cards)
- Test: `tests/ui/app.test.ts`

- [ ] **Step 1: Reorder the sidebar cards** to Twelve, Sixteen, Station. The phone tabs are already in that order.
- [ ] **Step 2: Try to reproduce §8.1** in the browser preview. Place a Sixteen, then try three paths: (a) "Edit yard", pick another pod, Continue; (b) the card's "Switch to"; (c) reload on screen 2. Record what each shows.
- [ ] **Step 3: If one path reproduces it,** write a failing `app.test.ts` case named `keeps the planner model after <path>` that asserts `renderCard` shows "Sixteen". Then fix the cause in `app.ts`, run the test and confirm it passes. If none reproduces it, note in the commit that the order fix closes §8.1.
- [ ] **Step 4: Run** `npm test`. Expected: PASS.
- [ ] **Step 5: Commit** with the message `fix(v4): pods listed smallest first; <mismatch outcome>`.

### Task 3: Price ranges from the Permit Guide engine

**Files:**
- Create: `vendor/permit-guide-pricing.js` (verbatim copy of the Permit Guide's `pricing.js`, with a header comment giving the source commit)
- Create: `scripts/build-price-ranges.mjs`, `src/assessment/core/price-range.ts`
- Test: `tests/core/price-range.test.ts`

**Interfaces:**
- Produces: `PRICE_RANGES: Record<ModelId, { low: number; high: number }>`, `PRICE_RANGES_SOURCE: { commit: string; date: string }` and `computePriceRanges(createPricing: Function): Record<ModelId, { low: number; high: number }>` in `price-range.ts`. Tasks 4, 12 and 13 import `PRICE_RANGES`.

- [ ] **Step 1: Write the failing tests:**
  - `computePriceRanges(require('../../vendor/permit-guide-pricing.js').createPricing)` deep-equals `PRICE_RANGES`
  - every low and high is a multiple of 1000
  - `low < high` for each model
  - `PRICE_RANGES.sixteen.low` is between 35000 and 45000, and `.high` between 45000 and 60000 (the spec's sanity band)
- [ ] **Step 2: Run** `npx vitest run tests/core/price-range.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement `computePriceRanges`.** For each model (`Twelve`, `Sixteen`, `Station Pod`) and each ZIP3 `000`–`999`, run two scenarios, one with `result 'U1'` (mule) and one with `'U2'` (crane):

  `answers = { model, sqft, width, qty: 1, extras: [], zip: z3 + '01', result, branch: 'diy' }`, `chosen = { extras: [] }`

  Sum `quoteLines()` amounts. Skip a scenario if any line's amount is not a number ("To be quoted"). Take the min and max of the sums, then round each to the nearest 1000. The DIY branch carries no permit lines, which matches §5.1.
- [ ] **Step 4: Generate the constants.** `scripts/build-price-ranges.mjs` calls `computePriceRanges` and rewrites the `PRICE_RANGES` and `PRICE_RANGES_SOURCE` literals in `price-range.ts`. Run it with `node scripts/build-price-ranges.mjs`, then run the tests and confirm they PASS.
- [ ] **Step 5: Commit** with the message `feat(v4): all-in price ranges generated from the Permit Guide pricing engine`. Put the three ranges in the commit body for Fred to review.

### Task 4: Price range screen with the budget question

**Files:**
- Modify: `src/assessment/core/types.ts` (`Answers.budget?: 'yes' | 'stretch' | 'over' | 'unsure'`), `src/assessment/core/questions.ts` (`budget` first in `QUESTION_ORDER`, group `'Your price range'`), `src/assessment/core/rules.ts` (`toCheck` code `'budget'` for stretch/over)
- Modify: `src/assessment/ui/question-view.ts` (budget renders the range card above its options), `src/assessment/ui/questions-copy.ts`, `src/assessment/ui/copy.ts` (`toCheckText('budget')`)
- Test: `tests/core/questions.test.ts`, `tests/core/rules.test.ts`, `tests/ui/question-view.test.ts`

**Interfaces:**
- Consumes: `PRICE_RANGES` (Task 3).
- Produces: `rangeLine(model: ModelId): string` in `copy.ts`, e.g. `"Most Sixteen projects land between $39,000 and $53,000, delivered and hooked up."`

- [ ] **Step 1: Write the failing tests:**
  - `visibleQuestions({})[0] === 'budget'`
  - `recommend(s, { budget: 'over' }).toCheck` contains `'budget'`
  - `{ budget: 'yes' }` does not add it
  - the budget question view for a Sixteen shows `rangeLine('sixteen')`
  - answering `over` on a Sixteen or Station shows the Twelve's `rangeLine` and a "Switch to the Twelve" button that dispatches `minio:switch-model` with `'twelve'`
  - the Twelve shows no switch
- [ ] **Step 2: Run** the tests. Expected: FAIL.
- [ ] **Step 3: Implement it.** Option labels: Yes / It's a stretch / It's more than I planned / Not sure yet. Under the range: one line saying what's included (pod, delivery, a base and a power hookup), that some yards and setups cost more, and that the exact price comes in their quote. Rep line for `budget`: "Talk through budget and options, e.g. a smaller pod". Every answer moves on. None blocks.
- [ ] **Step 4: Run** `npm test`. Expected: PASS.
- [ ] **Step 5: Commit** with the message `feat(v4): price range screen and budget check`.

### Task 5: About you group

**Files:**
- Modify: `types.ts` (`whoUses?: 'me' | 'partner' | 'clients' | 'family' | 'unsure'`, `when?: 'asap' | '1to3' | '3to6' | 'later' | 'exploring'`, `otherQuote?: 'yes' | 'no'`, `mustGetRight?: string`), `questions.ts` (group `'About you'`, after `budget`, before `zip`), `rules.ts` (toCheck codes `'timing'` for `when === 'asap'` and `'otherQuote'` for `otherQuote === 'yes'`; `notes` code `'timing'` for asap)
- Modify: `question-view.ts` (a free-text kind: textarea, max 500 chars, a Skip button, Next), `questions-copy.ts`, `copy.ts`
- Test: `tests/core/rules.test.ts`, `tests/ui/question-view.test.ts`

**Interfaces:**
- Produces: `QuestionCopy.kind?: 'choice' | 'text' | 'multi'` (default `'choice'`). Tasks 6 and 8 use `'multi'` and `'text'`. `NoteCode` gains `'timing'`. `noteText('timing', lead: LeadTime)` returns "Our build time is about N to M weeks after we receive payment. We'll talk through timing on the call." (one number when min = max).

- [ ] **Step 1: Write the failing tests:**
  - `when: 'asap'` adds toCheck `'timing'` and note `'timing'`
  - `'1to3'` adds neither
  - `otherQuote: 'yes'` adds `'otherQuote'`
  - `mustGetRight` never changes `recommend()`'s method or base
  - the text view keeps what was typed when going back and forth, and Skip stores `''`
  - text is set with `textContent`, never parsed as HTML
- [ ] **Step 2: Run** the tests. Expected: FAIL.
- [ ] **Step 3: Implement it** with the §5.2 labels. Rep lines: "Timing: client wants it as soon as possible" and "Has another quote". The `mustGetRight` text goes to the rep list as `One thing to get right: "<text>"` when not empty.
- [ ] **Step 4: Run** `npm test`. Expected: PASS.
- [ ] **Step 5: Commit** with the message `feat(v4): About you questions`.

### Task 6: "What will the pod have inside?" and 30A/50A

**Files:**
- Modify: `types.ts` (replace `bathroom` in Answers with `inside?: InsideItem[]`, where `type InsideItem = 'half' | 'shower' | 'kitchenette' | 'none' | 'unsure'`; Recommendation gains `kitchenette: boolean` and `amps: 30 | 50`)
- Modify: `questions.ts` (`inside` replaces `bathroom` in place), `rules.ts`, `question-view.ts` (`'multi'` kind: checkboxes; `half` and `shower` exclusive; `none` and `unsure` clear the others), `questions-copy.ts`, `plan-copy.ts` (Power step names the amperage), `src/specs/values.ts` + `contractor/power.html` (amperage from `?amps=`)
- Test: `tests/core/rules.test.ts`, `tests/ui/question-view.test.ts`, `tests/specs/values.test.ts`, `tests/ui/plan-copy.test.ts`

**Interfaces:**
- Produces: `rec.bathroom` derived from `inside` (`'half' | 'shower' | 'none'`), `rec.kitchenette`, `rec.amps`. `specValues(model, door, amps: string | null)` returns `connection: '30A, 120V' | '50A, 240V'`. The power link becomes `contractor/power.html?model=…&door=standard&amps=30|50`.

- [ ] **Step 1: Write the failing tests** for the amps table:

  | `inside` | amps |
  |---|---|
  | `[]` | 30 |
  | `['none']` | 30 |
  | `['half']` | 50 |
  | `['shower']` | 50 |
  | `['kitchenette']` | 50 |
  | `['half','kitchenette']` | 50 |
  | `['unsure']` | 50, and toCheck has `'inside'` |

  Also: `['kitchenette']` leaves `rec.bathroom === 'none'` and no Water step. `['shower']` on a Twelve still adds `twelveHalfBathOnly`. Delivery `method` is identical for `['shower']` and `[]` given the same access answers. `specValues('sixteen', null, '30').connection === '30A, 120V'`.
- [ ] **Step 2: Run** the tests. Expected: FAIL.
- [ ] **Step 3: Implement it.** On the 30A sheet, the inlet and cord part numbers are shown as "Your Mini·O advisor confirms the parts" until §11 item 2 is answered. Don't invent part numbers. The pricing for the plumbing line and the bathroom lead time read `rec.bathroom` as before.
- [ ] **Step 4: Run** `npm test`. Expected: PASS.
- [ ] **Step 5: Commit** with the message `feat(v4): what's inside question; 30A default, 50A with bathroom or kitchenette`.

### Task 7: Grass or dirt skips the gravel pad

**Files:**
- Modify: `types.ts` (`surface?: 'grass' | 'dirt' | 'other' | 'unsure'`; `BaseKind` gains `'ground'`), `questions.ts` (`surface` after `groundFlat`, visible when `existingBase === 'none' && groundFlat === 'flat'`), `rules.ts` (`baseFor`), `pricing.ts` (base `'ground'` → `fixed('base', 0)`), `plan-copy.ts`, `questions-copy.ts`
- Test: `tests/core/rules.test.ts`, `tests/core/questions.test.ts`, `tests/core/pricing.test.ts`

- [ ] **Step 1: Write the failing tests:**
  - `{ existingBase: 'none', groundFlat: 'flat', surface: 'grass' }` → `base === 'ground'`; the same for `'dirt'`
  - `'other'` and `'unsure'` → `'gravel'`, and `'unsure'` adds toCheck `'surface'`
  - `groundFlat: 'steep'` → `'raised'` whatever `surface` is
  - `surface` is not visible when `groundFlat` isn't `'flat'`
  - the priced base line is 0 for `'ground'`
- [ ] **Step 2: Run** the tests. Expected: FAIL.
- [ ] **Step 3: Implement it.** The Base step copy for `'ground'` is a draft marked for Fred until §11 item 4 is answered.
- [ ] **Step 4: Run** `npm test`. Expected: PASS.
- [ ] **Step 5: Commit** with the message `feat(v4): grass or dirt on flat ground needs no gravel pad`.

### Task 8: Underfoot wording and access notes

**Files:**
- Modify: `questions-copy.ts` (`pathGround` title), `types.ts` (`accessNotes?: string`), `questions.ts` (`accessNotes` last in "Getting it there", visible when `truckAccess !== 'yes'`), `copy.ts`
- Test: `tests/core/questions.test.ts`, `tests/ui/questions-copy.test.ts`

- [ ] **Step 1: Write the failing tests:**
  - `accessNotes` is the last visible "Getting it there" id for `{ truckAccess: 'no' }` and is hidden for `'yes'`
  - its copy has `kind === 'text'`
  - the `pathGround` title no longer contains "underfoot"
- [ ] **Step 2: Run** the tests. Expected: FAIL.
- [ ] **Step 3: Implement it.** Use the title "What's the ground like on the way in?" (the spec's suggestion) for Fred to review. Non-empty notes go to the rep list as `Access note: "<text>"`.
- [ ] **Step 4: Run** `npm test`. Expected: PASS.
- [ ] **Step 5: Commit** with the message `feat(v4): reword the way-in ground question; optional access notes`.

### Task 9: No price in the client's view; buttons at the end; photo section

**Files:**
- Modify: `src/assessment/ui/card.ts` (remove the cost line, breakdown and `actions()`), `plan-view.ts` (remove `priceBlock` apart from lead time and coverage; label `Get my quote`; photo section above the buttons; timing note), `print.ts` (no price in the printed summary; `buildReadable` still returns `costNotes` for Airtable), `copy.ts`
- Test: `tests/ui/card.test.ts`, `tests/ui/plan-view.test.ts`, `tests/ui/copy.test.ts`

**Interfaces:**
- Produces: `Answers.photos?: 'willSend' | 'skip'`, set by the photo section's two buttons, "I'll send some" and "Skip". `Cta` stays `'design' | 'talk' | 'save'`. Only the label changes.

- [ ] **Step 1: Write the failing tests:**
  - no rendered card, plan or print text matches `/\$\d/` (with every v3 recommendation fixture)
  - the card has no buttons with the labels "Get my quote" or "Let's talk"
  - the plan's primary button reads "Get my quote" (or "Let's talk" when `talkFirst`)
  - the photo section renders above the buttons and its buttons set `photos` without leaving the plan
  - `notes` `'timing'` renders the lead-time line
  - `buildReadable(...).costNotes` is still non-empty for a range result
- [ ] **Step 2: Run** the tests. Expected: FAIL.
- [ ] **Step 3: Implement it.** The photo section's "how to send" line follows §11 item 3. Until that's answered, render the request and a line saying a Mini·O advisor will reply with where to send them.
- [ ] **Step 4: Run** `npm test`. Expected: PASS.
- [ ] **Step 5: Commit** with the message `feat(v4): no price in the client's view; buttons only on Your plan; photo request`.

### Task 10: Drawings and explainers

**Files:**
- Modify: `src/assessment/ui/drawings.ts`, `questions-copy.ts`, `plan-copy.ts` (kit explainer under Delivery when `method === 'kit'`)
- Test: `tests/ui/drawings.test.ts`

**Interfaces:**
- Produces: `overheadDrawing(model)` (redrawn), `powerOptionsDrawing(): string`, `baseOptionsDrawing(): string`, `kitDrawing(): string`. All are constant SVG strings, using the brand colours `#ED3648`, `#535266` and `#E3CDBF`, with numbered callouts matching the help steps.

- [ ] **Step 1: Write the failing tests:**
  - each new drawing parses as SVG, contains `#ED3648` and contains no `<script` or `href=`
  - `overheadDrawing('station')` contains "13 ft"
  - the power help includes `powerOptionsDrawing()` with two options (outlet and cord; buried line)
  - the base help includes the five options from §7
  - the kit explainer appears only for `method === 'kit'` and names the 3 ft opening from `KIT_ACCESS_FT`
- [ ] **Step 2: Run** the tests. Expected: FAIL.
- [ ] **Step 3: Draw them** in v3 §7's style. The kit's largest-piece size waits on §11 item 5. Leave that callout out until it's answered rather than guessing.
- [ ] **Step 4: Run** `npm test`. Expected: PASS. Then screenshot each drawing on the preview at phone width for Fred.
- [ ] **Step 5: Commit** with the message `feat(v4): overhead drawings cleaned up; power, base and kit explainers`.

### Task 11: Yard planner (house, L-shape, resizable objects) and v4 state

**Files:**
- Modify: `src/assessment/core/types.ts` (`PlannerSnapshot` gains `lot: { shape: 'rect' } | { shape: 'L'; notchCorner: 'tl' | 'tr' | 'bl' | 'br'; notchW: number; notchD: number }`; `'house'` is a valid `YardObject.type`)
- Modify: `rules.ts` (`minClearance` measures against the lot's edges, including the notch), `src/assessment/main.ts` (expose `minClearance` on `window.MiniOAssessment`), `app.ts` (`STORAGE_KEY = 'minio-assessment-v4'`)
- Modify: `index.html` (house object; L-shape controls; resize handles on the selected object plus W/D inputs on phones; pool default 15 × 30, patio 12 × 12 unless §11 item 6 says otherwise; `updateToast` calls `window.MiniOAssessment.minClearance` instead of its own copy; the snapshot and `restorePlanner` carry `lot`; the planner's own key moves to `minio-assessment-v4-planner`)
- Test: `tests/core/rules.test.ts`, `tests/ui/app.test.ts`

- [ ] **Step 1: Write the failing tests:**
  - an L lot with the notch at `tr` and the pod 1 ft below the notch gives `minClearance` 1
  - a pod inside the notch gives 0
  - a `'house'` object counts like any other object
  - a rectangle lot gives the v3 results unchanged
  - with `minio-assessment-v3` or malformed JSON in storage, `restore()` returns null and does not throw
- [ ] **Step 2: Run** the tests. Expected: FAIL.
- [ ] **Step 3: Implement it.** Keep the pod and house inside the lot when dragging (clamp to the L's two rectangles). The house is placed along the top edge by default and uses a distinct fill and label.
- [ ] **Step 4: Run** `npm test` and `npm run build`. Expected: PASS. Then on the preview, on desktop and at 375 px, place an L-lot, a house and a resized pool, and confirm the toast and the card agree on clearance.
- [ ] **Step 5: Commit** with the message `feat(v4): planner house, L-shaped lot, resizable objects; v4 storage`.

### Task 12: Airtable payload and the handoff to the Permit Guide

**Files:**
- Create: `docs/handoff-fields.md` (the contract from §13.3; also copied into the Permit Guide repo by the companion plan), `src/assessment/core/handoff.ts`
- Modify: `src/server/airtable-fields.ts` (`'Assessment Version': 'v4'`; `Bathroom` from `rec.bathroom`; drop `Door`), `print.ts` (`buildReadable` adds budget, About you, inside, surface, access notes, photos), `app.ts` (`CTA_URL.design` replaced by `handoffUrl(...)`)
- Test: `tests/core/handoff.test.ts`, `tests/server/submit.test.ts`, `tests/ui/app.test.ts`

**Interfaces:**
- Produces: `handoffUrl(base: string, recordId: string, model: ModelId, answers: Answers): string` and `PERMIT_GUIDE_URL = 'https://minio-permit-guide.vercel.app/'`.

  The link always carries `from=readiness`, `rid` and `model` (`Twelve | Sixteen | Station Pod`). It adds, when known:
  - `zip`
  - `extras` (comma list from `inside`: `half` → `1/2 bath`, `shower` → `3/4 bath`, `kitchenette` → `Kitchenette`)
  - `clearance`:
    - `yes` when `truckAccess === 'yes'`, or when (`pathWidth === 'wide'` or `removable` is `fence` or `other`) and `overhead === 'clear'`
    - `no` when (`pathWidth === 'narrow'` and not removable) or `overhead === 'other'`
  - `turns`: `yes` for `tight` and not removable; `no` for `none` or `roomy`
  - `power`: `yes`/`no` from `powerLines`
  - `distance`: `yes` for `over150`; `no` for `upTo100` or `100to150`

  Any other case, including `unsure`, a question that wasn't asked, or `overhead === 'branches'`, leaves the key out.

- [ ] **Step 1: Write the failing tests:**
  - one case per mapping row above, including that `unsure` omits the key
  - the URL never contains the email, first name or phone from `contact`
  - the `model` follows a `modelOverride`
  - `buildFields(...)['Assessment Version'] === 'v4'` and has no `Door` key
  - in `app.test.ts`: after a successful `design` submit, `deps.navigate` is called with a URL whose `rid` is the returned record id; after `restore()` with a stored `recordId`, a second CTA sends `recordId` (update, not create)
- [ ] **Step 2: Run** the tests. Expected: FAIL.
- [ ] **Step 3: Implement `handoff.ts`, the payload changes and the app wiring.** Write `docs/handoff-fields.md` with the table above, the value spellings, and "unknown keys and values are ignored".

  The Permit Guide's clearance question asks for 13 ft overhead for every model (`app.js`, `clearance-note`), while this repo's `MODELS` says 12 ft for the Twelve and the Sixteen. That's why `branches` is never sent as `yes`. Record this in `docs/handoff-fields.md` as an open item for Fred.
- [ ] **Step 4: Run** `npm test`. Expected: PASS.
- [ ] **Step 5: Commit** with the message `feat(v4): v4 submission and prefilled handoff link to the Permit Guide`.

### Task 13: Zoho lead and plan email

**Files:**
- Create: `src/server/zoho.ts` (a TypeScript port of the Permit Guide's `api/_lib/zoho.js`: token cache, `call`, `findLeadByEmail`, `createLead`, `addNote`, plus `sendPlanEmail`), `src/server/zoho-config.ts` (owners and mode, values copied from the Permit Guide's `api/_lib/config.js`), `src/server/plan-email.ts`
- Modify: `src/server/submit-handler.ts` (after the Airtable save: upsert the lead, add the note, send the email on create only; record the Zoho outcome)
- Test: `tests/server/zoho.test.ts`, `tests/server/submit.test.ts`, `tests/server/plan-email.test.ts`

**Interfaces:**
- Consumes: `handleSubmit` (Task 1), `SubmissionPayload` (Task 12).
- Produces: `syncZoho(p: SubmissionPayload, recordId: string, isCreate: boolean, env, fetchFn): Promise<{ ok: true; leadId: string } | { ok: false; error: string }>` and `planEmail(p: SubmissionPayload, siteUrl: string): { subject: string; html: string; text: string }`.
- Env: `ZOHO_CLIENT_ID`, `ZOHO_CLIENT_SECRET`, `ZOHO_REFRESH_TOKEN`, `ZOHO_MODE` (`test` default), `TEST_ALLOWED_EMAILS`, `SITE_URL`.

- [ ] **Step 1: Confirm before coding.** Check Zoho's API documentation for sending an email from a lead record. The endpoint and the OAuth scope it needs are unverified. If it exists: Fred regenerates the refresh token with that scope and adds the env vars to Vercel. If it doesn't: switch to the §14.8 fallback, which is a Zoho workflow rule plus custom lead fields `Plan Headline` and `Plan Link`. Tell Fred before going on, since the fallback changes this task's code.
- [ ] **Step 2: Write the failing tests** (Zoho calls go through a mocked `fetchFn`):
  - create path: search miss → create with owner Fred in test mode → note whose content includes the readable answers and `To Check` → email sent once
  - update path (`recordId` present): finds the existing lead, adds a note, sends no email
  - test mode with `pat@example.com`: lead created and tagged Test, **no email sent**
  - Zoho returns 500: `handleSubmit` still returns 200 with the Airtable id, and a follow-up PATCH appends `Zoho error: <message>` to the record's `Cost Notes` (the cost text stays)
  - `planEmail` includes the headline, the steps, the spec-sheet links, the lead time and the `Continue to your quote` handoff link, and no `$` figure
- [ ] **Step 3: Run** the tests. Expected: FAIL.
- [ ] **Step 4: Implement it.** Assign the live-mode owner the way the Permit Guide does (closest factory: West = Matt, East = Lindsay), using `location.factory` (`WA` → West, `TN` → East, unknown → West). Make no retries.
- [ ] **Step 5: Run** `npm test`. Expected: PASS. On the preview, submit with an `@minioffice.co` email and confirm: the Zoho lead is tagged Test and owned by Fred, the note is present, and one email arrives.
- [ ] **Step 6: Commit** with the message `feat(v4): create the Zoho lead and send the plan email on save`.

### Task 14: Launch check

**Files:**
- Create: `docs/superpowers/launch-checklist-readiness-v4.md`

- [ ] **Step 1: Run** `npm test` and `npm run build`. Expected: all pass, build clean.
- [ ] **Step 2: Write the checklist:**
  - Fred reviews every new string, the three ranges and the drawings
  - §11 items 2–6 are answered or knowingly launched without
  - Zoho stays in test mode until Fred flips it
  - a full run on the preview at desktop and 375 px, ending in the Permit Guide preview with prefill working (needs the companion plan's PR)
  - the old Netlify URL redirects
- [ ] **Step 3: Commit** with the message `docs(v4): launch checklist`.
