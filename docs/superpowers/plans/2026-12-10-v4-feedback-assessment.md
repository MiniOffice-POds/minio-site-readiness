# Readiness Assessment: Dec 10 feedback Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A shorter assessment that opens on "starts at" plus the real average, asks the pod count once, and finishes on a verdict screen with a personal price range that matches what the Permit Guide will quote.

**Architecture:** The verdict range runs the Permit Guide's own code in the browser: the vendored `pricing.js` (with the new base flag) and the new `result.js`, bundled by esbuild. One function builds the handoff answers; both the link and the range read it, so they cannot drift. The finish screen becomes `verdict-view.ts`; the step-by-step plan moves inside it, collapsed.

**Tech Stack:** TypeScript, esbuild, Vitest (jsdom for UI), Vercel functions in `api/`, Airtable, Zoho. npm.

**Spec:** `docs/superpowers/specs/2026-12-10-readiness-v4-feedback-design.md` (sections 3, 4, 5, 8, 11). Read it first.

**Repo:** `C:\Users\fedse\Readiness Assessment`, branch `readiness-v4`. Never push.

**Depends on:** Permit Guide plan `docs/superpowers/plans/2026-12-10-v4-feedback-permit-guide.md`, Tasks 1 and 2, committed in `C:\Users\fedse\minio-quoting-tool` (branch `readiness-v4-handoff`). Task 1 here copies their files.

## Global Constraints

- TypeScript only for new code (vendored Permit Guide files stay plain JS, unedited, with a header line naming the source commit).
- Never put name, email or phone in a URL. The handoff carries the Airtable record id and non-personal answers only.
- Prices appear on two screens only: the opening price screen and the verdict. None in the card, plan steps, print view or email.
- Client copy: no em dashes. Every new or changed client string carries a `// DRAFT for Fred` comment.
- Averages (Fred's ClickUp orders, 2026-12-10), rounded to $1k: Twelve ~$36k (8 orders), Sixteen ~$49k (31), Station ~$83k (7). Starts at: Twelve $28,450, Sixteen $33,900, Station $61,500.
- Verdict figures round to the nearest $1,000.
- Bump both sessionStorage keys (`minio-assessment-v4` → `minio-assessment-v5` in `app.ts`, `minio-assessment-v4-planner` → `minio-assessment-v5-planner` in `index.html`): the stored shape changes and old state is never read.
- Raise errors explicitly; no silent fallbacks.
- Before each commit: `npm test` and `npm run build` pass. Before the last commit, also `npx tsc -p api` and `npx tsc -p src/server`.

## Review Focus

1. A client with the Twelve and "It's more than I planned" switches to the Twelve from the price screen: the card shows the Twelve's starts-at times the pod count, and the when/other-quote picks they already made survive.
2. A client who skipped the ZIP or entered a Canadian postal code: the verdict shows the nationwide spread or the "we'll confirm on a call" line, never `NaN`, `$0` or a thrown error.
3. A client with 3 pods: the opening price, the verdict range, the Airtable record, the Zoho lead and the Permit Guide link all say 3.
4. A client who answered "not sure" to a question that feeds clearance or turns: the range spans every answer the Permit Guide could still get, so the quote never lands outside it.
5. A client returning to a v4 session in the same tab: they start fresh at the planner, no error.

---

### Task 1: Vendor the Permit Guide's `result.js` and base-aware `pricing.js`

**Files:**
- Modify: `vendor/permit-guide-pricing.js` (replace with the Permit Guide's `pricing.js` at its Task 2 commit)
- Create: `vendor/permit-guide-result.js` (the Permit Guide's `result.js` at the same commit)
- Create: `vendor/permit-guide.d.ts`
- Modify: `tests/core/price-range.test.ts` only if the header-commit check reads the first line

**Interfaces:**
- Produces: `import { createPricing } from '../../../vendor/permit-guide-pricing.js'` and `import { resultFor } from '../../../vendor/permit-guide-result.js'` usable from `src/assessment/core/*.ts` and bundled by esbuild. `vendor/permit-guide.d.ts` declares:
  - `createPricing(answers: PricingAnswers, chosen: { extras: string[] }): { quoteLines(): { label: string; sub?: string; amount: number | string }[] }` with `PricingAnswers = { model: 'Twelve' | 'Sixteen' | 'Station Pod'; sqft: number; width: number; qty: number; extras: string[]; zip: string; result: string; branch: 'permitted' | 'diy'; base?: 'existing' | 'ground' }`
  - `resultFor(input: { branch: 'permitted' | 'diy'; sqft: number; extras: string[]; clearance: 'yes' | 'no'; turns: 'yes' | 'no'; power: 'yes' | 'no'; distance: 'yes' | 'no' }): string | null`

- [ ] **Step 1:** Copy both files. First line of each: `// Vendored from github.com/fedserrano96-ai/minio-quoting-tool, commit <sha> (<file>). Do not edit.`
- [ ] **Step 2:** Write `vendor/permit-guide.d.ts` (module declarations for both paths).
- [ ] **Step 3:** Add a smoke test `tests/core/vendor.test.ts`: `resultFor({ branch: 'diy', sqft: 160, extras: [], clearance: 'yes', turns: 'no', power: 'no', distance: 'no' })` is `'U1'`; the Sixteen pod line (`quoteLines()[0]`, permitted R1, ZIP `98103`) is `33900`.
- [ ] **Step 4:** `npm test` and `npm run build` pass (the bundle does not import the vendor yet; this proves the types and test path only).
- [ ] **Step 5: Commit** `chore(v4): vendor the Permit Guide result tree and base-aware pricing`.

### Task 2: Handoff answers in one place, plus `qty` and `base`

**Files:**
- Modify: `src/assessment/core/types.ts` (`PlannerSnapshot.qty`)
- Modify: `src/assessment/core/handoff.ts`
- Modify: `tests/core/handoff.test.ts`
- Modify: `docs/handoff-fields.md`

**Interfaces:**
- Consumes: `Recommendation.base` (`BaseKind`).
- Produces:
  - `PlannerSnapshot.qty: number` (integer 1..10).
  - `type YesNo = 'yes' | 'no'`.
  - `interface HandoffAnswers { model: ModelId; qty: number; zip: string | null; extras: string[]; clearance: YesNo | null; turns: YesNo | null; power: YesNo | null; distance: YesNo | null; base: 'existing' | 'ground' | null }` (extras use the Permit Guide names `'1/2 bath' | '3/4 bath' | 'Kitchenette'`).
  - `handoffAnswers(model: ModelId, qty: number, answers: Answers, base: BaseKind): HandoffAnswers`.
  - `handoffUrl(base: string, recordId: string, h: HandoffAnswers): string` (signature changes; it now only serialises `h`). `qty` is written only when above 1; `base` only when not null.

- [ ] **Step 1: Write the failing tests** in `tests/core/handoff.test.ts`: update existing calls to the new signature, then add: qty 3 writes `qty=3`; qty 1 writes no `qty`; `base` `'existing'` writes `base=existing`, `'ground'` writes `base=ground`, `'gravel'` and `'raised'` write no `base`; `handoffAnswers` returns `null` for each yes/no field the current tests say is left out.
- [ ] **Step 2:** `npx vitest run tests/core/handoff.test.ts`. Expected: FAIL.
- [ ] **Step 3:** Implement. Move the existing `clearance` / `turns` / power / distance logic into `handoffAnswers` unchanged. Add `qty: number` to `PlannerSnapshot`. Update `docs/handoff-fields.md` with `qty` (1 to 10, omitted at 1) and `base` (`existing` | `ground`).
- [ ] **Step 4:** `npm test`. Fix only the type errors in callers (`app.ts` calls `handoffUrl(PERMIT_GUIDE_URL, id, handoffAnswers(model, s.snapshot.qty, s.answers, rec.base))`; test fixtures in `tests/ui/fixtures.ts` and `tests/server/payload-fixture.ts` get `qty: 1`). All pass.
- [ ] **Step 5: Commit** `feat(v4): handoff answers in one place, with pod count and base`.

### Task 3: Verdict range

**Files:**
- Create: `src/assessment/core/verdict-range.ts`
- Create: `scripts/build-nationwide-zips.mjs` (replaces `scripts/build-price-ranges.mjs`)
- Delete: `scripts/build-price-ranges.mjs`, `src/assessment/core/price-range.ts`, `tests/core/price-range.test.ts`
- Create: `tests/core/verdict-range.test.ts`
- Modify: `package.json` (rename the script entry if one points at the old builder)

**Interfaces:**
- Consumes: `HandoffAnswers` (Task 2), `createPricing` and `resultFor` (Task 1).
- Produces:
  - `type VerdictRange = { kind: 'range'; low: number; high: number; zipKnown: boolean } | { kind: 'unpriced' }`
  - `verdictRange(h: HandoffAnswers): VerdictRange`
  - `MODEL_INPUTS: Record<ModelId, { model: 'Twelve' | 'Sixteen' | 'Station Pod'; sqft: number; width: number }>` = twelve `96 / 8`, sixteen `160 / 10`, station `300 / 10` (moved from `price-range.ts`).
  - `NATIONWIDE_ZIPS: Record<ModelId, string[]>` (GENERATED block, like the old `PRICE_RANGES`).

**The rule (spec 5.4), as an algorithm:**
1. Every yes/no field that is `null` takes both values: enumerate all combinations (at most 16).
2. For each combination: `total(branch)` prices `resultFor({ branch, sqft, extras, ...combo })` with `createPricing({ model, sqft, width, qty, extras, zip, result, branch, base }, { extras })`. Sum the numeric lines. The permit line (label `Plans and permit approval`) may be non-numeric when `qty > 1`: then price the same answers at `qty: 1`, read that permit amount as `unit`, and add `unit` for the low figure and `unit * qty` for the high figure. Any other non-numeric line, or a `null` permitted result, makes the whole verdict `{ kind: 'unpriced' }`.
3. `low` = min over combinations of (DIY total when `resultFor` gives a DIY result, else the permitted low total). `high` = max over combinations of the permitted high total.
4. `zip` null: run steps 1 to 3 for each ZIP in `NATIONWIDE_ZIPS[model]`; low = min, high = max, `zipKnown: false`.
5. Round both to the nearest 1000.

`NATIONWIDE_ZIPS[model]` holds the ZIPs (`NNN01`, one per ZIP3) that give the lowest and the highest total for that model across all 1000 ZIP3s. The generator picks them from the DIY U1 and permitted R1 scenarios at qty 1 with no extras, and writes the block plus the source commit and date.

- [ ] **Step 1: Write the failing tests** in `tests/core/verdict-range.test.ts`. `A` = `{ model: 'sixteen', qty: 1, zip: '98103', extras: [], clearance: 'yes', turns: 'no', power: null, distance: null, base: null }`. Totals are from the vendored engine (checked 2026-12-10):
  - `A` → `{ kind: 'range', low: 44000, high: 52000, zipKnown: true }` (DIY U1 $43,845; permitted R1 $51,845).
  - `A` + `extras: ['1/2 bath']` → low `84000`, high `84000` (DIY needs a permit; permitted R1 $83,723 both ends).
  - `A` + `qty: 2` → low `84000`, high `100000` (DIY U1 $83,700; permitted $93,700 + 2 × $3,000).
  - `A` + `base: 'ground'` → low `39000`, high `47000` (the $4,945 gravel pad is gone on both ends).
  - `A` + `extras: ['1/2 bath'], base: 'existing'` → low and high `84000` (the slab stays with a building permit).
  - `A` + `turns: null` → low `44000`, high `69000` (permitted R2/R3 $69,223 is the dearest answer the guide could still get).
  - `A` + `zip: '00000'` or any value that leaves a non-permit line unpriced → `{ kind: 'unpriced' }` (find one by trying a Canadian postal code such as `'V6B 1A1'`; if the engine prices it, use whatever input the engine leaves "To be quoted").
  - `A` + `zip: null` → `kind: 'range'`, `zipKnown: false`, `low <= 44000`, `high >= 52000`.
  - Nationwide parity (one test, may be slow, set a 60 s timeout): for each model × {DIY-qualifying, half bath} × qty {1, 2}, `verdictRange` with `zip: null` equals the min/max over all 1000 ZIP3s computed the long way in the test.
  - Speed: `verdictRange` for the Station with all four yes/no fields null and `zip: null` returns in under 200 ms.
- [ ] **Step 2:** `npx vitest run tests/core/verdict-range.test.ts`. Expected: FAIL.
- [ ] **Step 3:** Implement `verdict-range.ts` and the generator; run the generator once to fill `NATIONWIDE_ZIPS`. Delete the old range files. `rangeLine` in `copy.ts` and its test go too (`copy.ts` no longer imports `PRICE_RANGES`; Task 5 replaces the budget card that used it). If the nationwide parity test fails, store more ZIPs per model (the generator keeps adding the ZIP that breaks parity) rather than loosening the test.
- [ ] **Step 4:** `npm test`, `npm run build`. All pass.
- [ ] **Step 5: Commit** `feat(v4): verdict range priced by the Permit Guide's own engine`.

### Task 4: Pod count on the planner, in Airtable and in Zoho

**Files:**
- Modify: `index.html` (stepper markup near the model picker, styles, `planner.qty`, `buildSnapshot`, `restorePlanner`, storage key)
- Modify: `src/assessment/ui/app.ts` (storage key)
- Modify: `src/server/airtable-fields.ts` (`'Pod Count'`)
- Modify: `src/server/zoho.ts` (`Amount_of_Pods`)
- Modify: `tests/server/submit.test.ts`, `tests/server/zoho.test.ts`, `tests/ui/app.test.ts`

**Interfaces:**
- Consumes: `PlannerSnapshot.qty` (Task 2).
- Produces: Airtable field `Pod Count` (number) = `snapshot.qty`; Zoho lead field `Amount_of_Pods` = `String(snapshot.qty)` (the Permit Guide writes the same field the same way).

- [ ] **Step 1: Write the failing tests:** `buildFields` returns `'Pod Count': 3` for a payload with `qty: 3`; the Zoho lead body has `Amount_of_Pods: '3'`; `app.test.ts` reads and writes `minio-assessment-v5`.
- [ ] **Step 2:** `npm test`. Expected: those FAIL.
- [ ] **Step 3:** Implement. Planner stepper: label "How many pods?" (DRAFT for Fred), minus / count / plus buttons, 1 to 10, default 1, minus disabled at 1 and plus at 10, `aria-live` on the count. The drawing still shows one pod. `restorePlanner` throws if `s.qty` is not an integer 1..10 (old state cannot reach it: the key changed).
- [ ] **Step 4:** `npm test`, `npm run build`. Then the local preview (launch config for the assessment): the stepper works, Next carries the count (check `sessionStorage['minio-assessment-v5']` with `javascript_tool`).
- [ ] **Step 5: Commit** `feat(v4): pod count stepper, saved to Airtable and Zoho`.

### Task 5: Opening price screen, fewer questions, no counters

**Files:**
- Modify: `src/assessment/core/questions.ts`, `src/assessment/core/types.ts`, `src/assessment/core/rules.ts` (any `whoUses` / `mustGetRight` reads)
- Modify: `src/assessment/ui/question-view.ts`, `question-view.css`, `questions-copy.ts`, `copy.ts`, `print.ts`, `drawings.ts` (drop entries for removed ids)
- Modify: `src/assessment/ui/app.ts` (`onAnswer` stay rule)
- Modify: `index.html` (remove the `Step N of TOTAL` badge and its updater)
- Modify: the tests that reference removed ids (`tests/core/questions.test.ts`, `rules.test.ts`, `tests/ui/question-view.test.ts`, `questions-copy.test.ts`, `drawings.test.ts`, `app.test.ts`, `copy.test.ts`, `tests/server/submit.test.ts`)

**Interfaces:**
- Consumes: `createPricing` pod line for the parity test (Task 1), `PlannerSnapshot.qty` (Task 2).
- Produces:
  - `QUESTION_ORDER` = `budget, zip, inside, truckAccess, …` (no `whoUses`, `when`, `otherQuote`, `mustGetRight`).
  - `Answers` keeps `when` and `otherQuote` (answered on the budget screen); `whoUses` and `mustGetRight` are removed from the type.
  - `QuestionGroup` loses `'About you'`.
  - In `copy.ts`: `STARTS_AT: Record<ModelId, number>` = `{ twelve: 28450, sixteen: 33900, station: 61500 }`; `AVERAGE: Record<ModelId, number>` = `{ twelve: 36000, sixteen: 49000, station: 83000 }` with the ClickUp source comment; `startsAtLine(model: ModelId, qty: number): string` and `averageLine(model: ModelId, qty: number): string`.
  - `QuestionView` gains `qty: number`, `when?: Answers['when']`, `otherQuote?: Answers['otherQuote']`; loses `index` and `total`.

- [ ] **Step 1: Write the failing tests.**
  - `copy.test.ts`: `startsAtLine('sixteen', 1)` = `'The Sixteen starts at $33,900.'`; `startsAtLine('sixteen', 2)` = `'2 Sixteens start at $67,800.'`; `averageLine('sixteen', 1)` = `'Most Sixteen projects average around $49,000, delivered and set up.'`; `averageLine('sixteen', 2)` = `'For 2 pods, that is around $98,000, delivered and set up.'` (all DRAFT for Fred). Parity: `STARTS_AT[m]` equals the vendored engine's pod line for each model.
  - `question-view.test.ts`: the budget screen shows both lines, the title `Still interested?`, the four budget options, then `When do you want it?` with the five `when` options and `Have you gotten other quotes?` with the two `otherQuote` options; clicking a `when` option dispatches `minio:answer` `{ id: 'when', value }`; `Continue` is present only once `budget` has a value. No screen renders the text `Question` followed by a number.
  - `app.test.ts`: answering `budget`, `when` or `otherQuote` stays on the budget screen; `minio:next` from it goes to `zip`; "It's more than I planned" on the Sixteen still offers "Switch to the Twelve", whose lines use the Twelve's figures times the pod count.
  - `questions.test.ts`: `visibleQuestions({})` starts `['budget', 'zip', 'inside', …]`.
- [ ] **Step 2:** `npm test`. Expected: FAIL.
- [ ] **Step 3:** Implement. The progress line keeps the group label only (`Getting it there`). The budget screen keeps its "no drawing" layout. Delete the copy, drawings, print lines and rule reads for `whoUses` and `mustGetRight`; their Airtable columns stay and receive nothing. In `index.html`, delete the badge element, its CSS and the line that sets it.
- [ ] **Step 4:** `npm test`, `npm run build`; walk the opening screen in the local preview at a phone width (375) and desktop.
- [ ] **Step 5: Commit** `feat(v4): opening price screen with starts-at and average, two questions removed, no counters`.

### Task 6: Verdict screen replaces "Your plan"; no Save, no photo section

**Files:**
- Create: `src/assessment/ui/verdict-view.ts`, `verdict-view.css`, `src/assessment/ui/yard-drawing.ts`
- Modify: `src/assessment/ui/plan-view.ts` (export the step list and lead block; remove the headline, buttons, photo section, Save and Print)
- Modify: `src/assessment/ui/app.ts` (render the verdict at `'end'`; drop `photos`, `offerPrint`, the `save` paths)
- Modify: `src/assessment/ui/copy.ts` (verdict copy; delete `PHOTO_*`)
- Modify: `src/assessment/core/types.ts` (drop `photos`), `src/server/airtable-fields.ts` (`Cta = 'design' | 'talk'`), `src/assessment/ui/print.ts` (drop the photo line)
- Create: `tests/ui/verdict-view.test.ts`, `tests/ui/yard-drawing.test.ts`; modify `tests/ui/plan-view.test.ts`, `app.test.ts`, `print.test.ts`, `copy.test.ts`, `tests/server/submit.test.ts`

**Interfaces:**
- Consumes: `verdictRange` (Task 3), `handoffAnswers` (Task 2), `talkFirst(rec)` and `toCheckText(code)` (existing).
- Produces:
  - `yardSvg(snapshot: PlannerSnapshot): string` — a static SVG: the lot outline (rect or L), each object as a labelled box, the pod as a filled box at `podX, podY` turned by `rotation`. Built from numbers only (no client text in the markup), so it is safe for `innerHTML`.
  - `interface VerdictView { rec: Recommendation; lead: LeadTime; location: Location | null; snapshot: PlannerSnapshot; range: VerdictRange | null; saved: boolean }` (`range` is null when `rec.method === 'talk'`).
  - `renderVerdict(el: HTMLElement, view: VerdictView): void`, dispatching `minio:cta` (`'design' | 'talk'`) and `minio:back`.
  - `verdictHeadline(rec: Recommendation): string`; `verdictChecks(rec: Recommendation): string[]` (3 or 4); `rangeSentence(range: VerdictRange): string`.

- [ ] **Step 1: Write the failing tests** (`verdict-view.test.ts`, copy all DRAFT for Fred):
  - Headline: no `toCheck` → `Good news: The Sixteen works in your yard.`; two items → `Good news: The Sixteen can work in your yard, with 2 things to confirm.`; one → `…with 1 thing to confirm.`; method `talk` → `Your yard needs a closer look. Let's talk it through.` and no price line.
  - Checks: 3 or 4 items, always one for the fit (`Fits the space you drew`), one for the delivery method (reuse `METHOD_PHRASE`, e.g. `Delivered by truck and shed mule`), one for the base (`Your existing base works` / `Level ground, no pad needed` / `Sits on a gravel pad` / `Needs a raised base`), and one for power when `amps` is known (`30A power` or `50A power`).
  - `To confirm` lists `toCheckText(code)` for each code, and is absent when there are none.
  - Range: `{ kind: 'range', low: 44000, high: 52000, zipKnown: true }` → `Your project would likely run $44,000 to $52,000.`; low = high → `Your project would likely run about $84,000.`; `zipKnown: false` adds `Add your ZIP for a closer number.`; `unpriced` → `We'll confirm your price on a quick call.`
  - Buttons: `Get my full quote` primary and `Let's talk` secondary; reversed when `talkFirst(rec)`. No `Save my plan`, no `Print`, no photo buttons anywhere.
  - `saved: true` shows `Your plan is in your inbox.`
  - The step-by-step plan sits inside a closed `<details>` whose summary is `See your step-by-step plan`.
  - `yard-drawing.test.ts`: the SVG has one pod element, one element per object, an L-shaped outline for an L lot, and the pod's transform includes `rotate(90` when `rotation` is 90.
  - `app.test.ts`: at `'end'` the verdict renders with the range for the fixture answers; `minio:photos` and the `save` cta no longer exist; after a successful `design` submit the app navigates to the handoff URL with `qty` when above 1.
  - `submit.test.ts`: a payload with `ctaHistory: ['save']` is rejected the same way as any unknown cta.
- [ ] **Step 2:** `npm test`. Expected: FAIL.
- [ ] **Step 3:** Implement. `app.ts` computes `range` with `verdictRange(handoffAnswers(rec.model, s.snapshot.qty, s.answers, rec.base))` unless `rec.method === 'talk'`; `saved` is `s.recordId !== null`. The card, print view and email stay price-free (spec 5.4).
- [ ] **Step 4:** `npm test`, `npm run build`. In the local preview: walk to the end with truck access yes, ZIP 98103, the Sixteen; check the headline, drawing, checks, range and both buttons at 375 px and desktop; no console errors.
- [ ] **Step 5: Commit** `feat(v4): verdict screen with the personal range; Save and the photo section removed`.

### Task 7: Contact form copy

**Files:**
- Modify: `src/assessment/ui/lead-form.ts`
- Modify: `tests/ui/` lead-form coverage (in `app.test.ts` if there is no `lead-form.test.ts`)

- [ ] **Step 1: Write the failing test:** the form heading is `Where should we send your quote?`; directly under the email field there is `We only use this to send your plan and quote and follow up on your project. No newsletter, no spam.` (both DRAFT for Fred); the old `Save your plan` heading is gone.
- [ ] **Step 2:** Run it. Expected: FAIL.
- [ ] **Step 3:** Implement; replace `LEAD_LINE` with the new heading text where it was used.
- [ ] **Step 4:** `npm test`, `npm run build`.
- [ ] **Step 5: Commit** `feat(v4): contact form asks where to send the quote, with a no-newsletter line`.

### Task 8: Launch checklist and final checks

**Files:**
- Modify: `docs/superpowers/launch-checklist-readiness-v4.md`

- [ ] **Step 1:** Add Fred's items from spec section 11, each as a checkbox with where to do it:
  - Airtable: create `Pod Count` (Number, integer) in Submissions **before** deploying (Airtable rejects unknown fields).
  - Permit Guide env (Vercel, test first): `PERFECT_FIT_URL` (a Stripe test-mode link while `PG_MODE=test`), `PHOTO_FORM_URL`, `CLICKUP_API_TOKEN`, `CLICKUP_WORKSPACE_ID`, `CLICKUP_SALES_CHANNEL_ID` (a test channel first; Sales Chat is `2y90f-7354`), `STRIPE_WEBHOOK_SECRET`.
  - Stripe: a test-mode payment link for $1,500; a webhook to `https://<permit-guide-domain>/api/stripe-webhook` for `checkout.session.completed`; one test payment with `?client_reference_id=<a real rid>` and check the Sales Chat post and the Zoho note.
  - ClickUp Form: create it; check that someone with no ClickUp account can upload a photo and a video; check whether a field can be prefilled from the link.
  - Approve all DRAFT copy in both tools.
  - Tell Peter that "Who will use it most?" and "What must we get right?" are gone.
  - Tell Chris that quotes now drop the base ($3,450 to $6,900) for an existing base or level ground, except when a building permit applies.
  - Range check: for 3 real yards, the verdict range contains the Permit Guide quote for the same answers.
- [ ] **Step 2:** Run `npm test`, `npm run build`, `npx tsc -p api`, `npx tsc -p src/server`. All pass.
- [ ] **Step 3:** `grep -rn "—" src/assessment/ui/*.ts index.html` finds no new em dash in client copy.
- [ ] **Step 4: Commit** `docs(v4): launch checklist items for the Dec 10 changes`.
