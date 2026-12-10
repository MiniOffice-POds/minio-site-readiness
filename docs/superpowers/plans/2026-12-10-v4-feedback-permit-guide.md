# Permit Guide: Dec 10 feedback (v4 companion) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make the Permit Guide skip everything the Readiness Assessment already asked, honour the assessment's base answer, end with "Send me this quote" / "Let's talk" plus the Stripe Perfect Fit and photo links, and tell Sales Chat when a PandaDoc goes out or a Perfect Fit is paid.

**Architecture:** Vanilla JS, no build, no dependencies. A new pure `result.js` mirrors the page's result tree so the assessment can price exactly what the guide will. `pricing.js` gains one input (`answers.base`). Two new server pieces: `api/links.js` (serves the Stripe and ClickUp Form URLs from env) and `api/stripe-webhook.js`; a shared `api/_lib/clickup.js` posts to Sales Chat.

**Tech Stack:** Plain browser JS (UMD modules like `pricing.js` / `prefill.js`), Vercel Node functions (CommonJS), Node `crypto`, `node:assert` tests run by `npm test`.

**Spec:** `docs/superpowers/specs/2026-12-10-readiness-v4-feedback-design.md` in the Readiness Assessment repo (sections 6, 7, 8, 9, 11). Read it first.

**Repo:** `C:\Users\fedse\minio-quoting-tool`, branch `readiness-v4-handoff` (head `ea09b0e` at plan time). Commit on this branch. Never push.

## Global Constraints

- No build step, no npm dependencies, no new packages. Node 24 runtime.
- `PG_MODE` stays `test`. Never commit a secret, token, key or live URL that is not already public in this plan.
- Client copy: no em dashes. Every new client-facing string gets a `// DRAFT copy for Fred` comment (or `<!-- DRAFT copy for Fred -->` in HTML).
- Never put a name, email, phone or address in a URL. The only id in a link is the Airtable record id (`rid`, `/^rec[A-Za-z0-9]{14}$/`).
- Do not change any number or formula in `pricing.js` except the base flag in Task 2 (Fred asked for it, 2026-12-10).
- Raise errors explicitly. A failed Sales Chat post is logged with `console.error` and reported, never silently dropped, and never fails the client's quote.
- Bump the `?v=` query on every script tag in `index.html` whose file changed (currently `pricing.js?v=3`, `prefill.js?v=1`, `app.js?v=5`; add `result.js?v=1` only if `index.html` loads it).
- Run `npm test` before every commit; all suites pass.

## Review Focus

1. A client arriving with `base=ground` and a bath on the permitted branch: the quote must still carry the concrete slab (building permit), on the page and in `/api/quote`'s recompute.
2. A forged or replayed Stripe webhook (bad signature, old timestamp, wrong secret): 400, nothing posted, nothing written to Zoho.
3. A Perfect Fit payment from someone who never took the assessment (no `client_reference_id`) or whose email has no Zoho lead: Sales Chat still gets a message that says so.
4. The page with `from=readiness` and `qty=3` but the client presses Back from `s-extras`: they must reach a sensible screen (the model screen or `s-start`), not a blank or a loop.
5. Sales Chat env vars missing in test mode: `/api/quote` still succeeds and returns a warning; the webhook still returns 200 for a verified event and logs the missing config.

---

### Task 1: `result.js`, the guide's result tree as a pure function

**Files:**
- Create: `result.js`
- Create: `tests/result.test.js`
- Modify: `package.json` (add the test to `npm test`)

**Interfaces:**
- Produces: `resultFor(input)` where `input = { branch: 'permitted' | 'diy', sqft: number, extras: string[], clearance: 'yes'|'no', turns: 'yes'|'no', power: 'yes'|'no', distance: 'yes'|'no' }`. Returns a result code string (`'R0'`..`'R7'`, `'U1'`, `'U2'`) or `null` when the DIY branch would send the client to `s-diy-permit` (no DIY price). Never returns `'T1'`: the trailer is a client choice the assessment never makes. Exported the same UMD way as `prefill.js` (`module.exports = { resultFor }` or `root.resultFor`). The assessment vendors this file in its own plan.

- [ ] **Step 1: Write the failing test** `tests/result.test.js` with a table, derived from `index.html` (`s-q-clearance` .. `s-q-distance-b`, `data-result` attributes), `app.js` `check-next` (big pods) and `app.js` `evaluate()` (DIY):

```js
const assert = require('assert');
const { resultFor } = require('../result.js');
const base = { sqft: 160, extras: [], clearance: 'yes', turns: 'no', power: 'no', distance: 'no' };
const P = (o) => resultFor({ ...base, branch: 'permitted', ...o });
const D = (o) => resultFor({ ...base, branch: 'diy', ...o });
// Permitted, 200 sq ft or less
assert.strictEqual(P({}), 'R1');
assert.strictEqual(P({ turns: 'yes', power: 'yes' }), 'R2');
assert.strictEqual(P({ turns: 'yes', distance: 'yes' }), 'R3');
assert.strictEqual(P({ turns: 'yes' }), 'R4');
assert.strictEqual(P({ clearance: 'no', power: 'yes' }), 'R5');
assert.strictEqual(P({ clearance: 'no', distance: 'yes' }), 'R6');
assert.strictEqual(P({ clearance: 'no' }), 'R7');
assert.strictEqual(P({ extras: ['1/2 bath'] }), 'R1');            // plumbing does not change the tree
// Permitted, over 200 sq ft: always on-site assembly (trailer is never assumed)
assert.strictEqual(P({ sqft: 300 }), 'R0');
assert.strictEqual(P({ sqft: 300, clearance: 'no', power: 'yes' }), 'R0');
// DIY
assert.strictEqual(D({}), 'U1');
assert.strictEqual(D({ turns: 'yes' }), 'U2');
assert.strictEqual(D({ turns: 'yes', power: 'yes' }), null);
assert.strictEqual(D({ turns: 'yes', distance: 'yes' }), null);
assert.strictEqual(D({ sqft: 300, turns: 'yes' }), null);          // heavy: over 250 sq ft
assert.strictEqual(D({ sqft: 300 }), 'U1');
assert.strictEqual(D({ clearance: 'no' }), 'U2');
assert.strictEqual(D({ clearance: 'no', power: 'yes' }), null);
assert.strictEqual(D({ extras: ['Kitchenette'] }), null);          // DIY with plumbing needs a permit
assert.throws(() => resultFor({ ...base, branch: 'permitted', turns: undefined }), /turns/);
console.log('ok   result tree');
```

- [ ] **Step 2: Run** `node tests/result.test.js`. Expected: FAIL, `Cannot find module '../result.js'`.
- [ ] **Step 3: Implement `resultFor` in `result.js`.** Plumbing = any of `'1/2 bath'`, `'3/4 bath'`, `'Kitchenette'`. Throw `Error('resultFor: missing <key>')` when any of the four yes/no inputs is not `'yes'`/`'no'`, or `branch`/`sqft` is missing. A header comment says it mirrors `index.html`'s permitted tree, `check-next`'s big-pod rule and `evaluate()`, and that a change to either must change both.
- [ ] **Step 4: Add** `node tests/result.test.js` to the `test` script in `package.json`; run `npm test`. Expected: all pass.
- [ ] **Step 5: Commit** `feat: result.js mirrors the guide's result tree for the assessment`.

### Task 2: Base flag (`base=existing|ground`) drops the foundation unless a building permit applies

**Files:**
- Modify: `pricing.js` (`siteWorkLines`)
- Modify: `prefill.js` (parse `base`)
- Modify: `app.js` (set `answers.base` from the link; result-card chip)
- Modify: `api/quote.js` (`sanitize` keeps `base`)
- Modify: `tests/scenarios.json`, `tests/prefill.test.js`, `tests/handoff.test.js` (or a new sanitize test in it)
- Modify: `index.html` (version bumps)

**Interfaces:**
- Consumes: link param `base` from the assessment, value `existing` or `ground` only.
- Produces: `answers.base` (`'existing' | 'ground' | undefined`) read by `pricing.js`; `parsePrefill(...).base` (`'existing' | 'ground' | null`).

- [ ] **Step 1: Write the failing tests.**
  - `tests/prefill.test.js`: `parsePrefill('?from=readiness&base=ground').base === 'ground'`; `'existing'` likewise; `base=gravel`, `base=raised`, `base=` and a missing `base` give `null`.
  - `tests/scenarios.json`: add two scenarios captured from the engine (compute the expected lines and total by running the engine once, then check by hand that the Foundation line is gone or present as stated):
    - `diy_sixteen_ground_no_pad`: Sixteen, 160 sq ft, width 10, qty 1, no extras, ZIP `98103`, result `U1`, branch `diy`, `base: 'ground'`. Expected: no Foundation line (neither included nor optional); electrical hookup still `$1,500`.
    - `permitted_sixteen_half_bath_existing_base_keeps_slab`: same as the existing `permitted_sixteen_half_bath_prebuilt` scenario plus `base: 'existing'`. Expected: identical lines and total to that scenario (`$83,723`), slab `$12,903` still present.
  - In `tests/handoff.test.js`, a `sanitize` test: `answers.base` of `'ground'` and `'existing'` survive, `'gravel'` and `'x'` become `undefined`.
- [ ] **Step 2: Run** `npm test`. Expected: the new cases FAIL.
- [ ] **Step 3: Implement.**
  - `pricing.js` `siteWorkLines`: skip the Foundation line when `(answers.base === 'existing' || answers.base === 'ground') && !hasBuildingPermit()`. Comment: `// Fred, 2026-12-10: no base charge for an existing base or level ground, except with a building permit (slab).`
  - `prefill.js`: `base: pick('base', ['existing', 'ground'])`.
  - `app.js`: after `if (pre && pre.zip) answers.zip = pre.zip;` add `if (pre && pre.base) answers.base = pre.base;`. In `renderCard`, when there is no foundation line and `answers.base` is set, push the chip `'Base: your existing base'` or `'Base: level ground, no pad needed'` (DRAFT copy for Fred).
  - `api/quote.js` `sanitize`: `base: ['existing', 'ground'].includes(a.base) ? a.base : undefined`.
  - Bump `pricing.js?v=4`, `prefill.js?v=2`, `app.js?v=6` in `index.html`.
- [ ] **Step 4: Run** `npm test`. Expected: all pass, including every existing scenario unchanged.
- [ ] **Step 5: Commit** `feat: no base charge for an existing base or level ground, slab stays with a building permit`.

### Task 3: Ask nothing twice

**Files:**
- Modify: `prefill.js` (parse `qty`)
- Modify: `app.js` (start screen, model, quantity, DIY ZIP and access prefill, step text)
- Modify: `index.html` (version bumps only, unless a hook id is needed)
- Modify: `tests/prefill.test.js`

**Interfaces:**
- Consumes: `parsePrefill(...).qty` (integer 1..10 or `null`; anything else, including `0`, `11`, `2.5`, `abc`, is `null`).

- [ ] **Step 1: Write the failing tests** in `tests/prefill.test.js`: `qty=3` gives `3`; `qty=1` and `qty=10` pass; `qty=0`, `qty=11`, `qty=2.5`, `qty=abc` and missing give `null`.
- [ ] **Step 2: Run** `npm test`. Expected: FAIL.
- [ ] **Step 3: Implement.**
  - `prefill.js`: parse `qty` as above.
  - `app.js`, with `pre` present:
    - The first screen is `s-start`, not `s-intro` (`show(pre ? 's-start' : 's-intro')` at the bottom). Back from `s-start` has nowhere to go; that is fine (it already has no Back button).
    - `s-model`: when `pre.model` is set, `s-model` is never painted. Do the model click before the screen activates (for example, intercept in `show()` when `id === 's-model'` and the model is not yet auto-answered: run the same `setModel` + next step as the button would, then `show('s-qty')` instead). Back from `s-qty` must still reach `s-model` so the client can change the pod.
    - `s-qty`: when `pre.qty` is set and `s-qty` has not been auto-answered, set `chosen.qty = answers.qty = pre.qty` and go to `s-extras` without painting `s-qty`. Mark it auto-answered (same `autoAnswered` Set). Back from `s-extras` reaches `s-qty` with the prefilled number shown.
    - DIY `s-lot`: when `answers.zip` is set, hide the ZIP input and drop it from `checkLot`'s condition; still require lot size.
    - DIY `s-access`: when `pre.turns` is set, pre-check the matching `turns` radio (width and height are still asked: the assessment has no numbers). `s-access2`: pre-check `power` and `distance` radios from `pre.power` / `pre.distance`. Pre-checked only, never auto-submitted, so the client sees and can change them. Run `checkAccess()` / `checkAccess2()` after pre-checking.
    - Remove the `PREFILL_STEP` line: with `pre`, `stepEl` shows the normal section text (`Step N of 4` stays as the guide's own progress; only the DRAFT "Step 2 of 2" text goes).
  - Bump `prefill.js` and `app.js` versions again if Task 2's bump is already committed.
- [ ] **Step 4: Run** `npm test`. Expected: pass. Then open `index.html?from=readiness&model=Sixteen&zip=98103&qty=2&extras=1/2%20bath&clearance=yes&turns=no` locally (the "Permit Guide (local clone)" launch config, port 8095) and confirm: lands on `s-start`; picking "by the books" goes HOA, then straight to `s-extras` with 1/2 bath ticked and the summary showing `2 × The Sixteen`; Back from `s-extras` shows `s-qty` at 2; Back again shows `s-model`. The DIY branch shows `s-lot` without a ZIP box.
- [ ] **Step 5: Commit** `feat: skip intro, model and quantity when the assessment already answered them`.

### Task 4: End screens: two buttons, Perfect Fit link, photo link; remove the fake checkout

**Files:**
- Create: `api/links.js`
- Modify: `index.html` (`s-result`, `s-diy-result`, `s-diy-permit`; remove `s-checkout` and `s-done`; version bumps)
- Modify: `app.js` (remove checkout, deposit and `rec-deposit` code; new button wiring; link fetch)
- Modify: `api/quote.js` (remove the `deposit` intent)
- Modify: `styles.css` (only what the new link rows need)
- Create: `tests/links.test.js`; modify `package.json`

**Interfaces:**
- Produces: `GET /api/links` → `200 { perfectFitUrl: string | null, photoFormUrl: string | null }`, `Cache-Control: no-store`. Reads env `PERFECT_FIT_URL` (must start with `https://book.stripe.com/` or `https://buy.stripe.com/`, else `null` and a `console.error`) and `PHOTO_FORM_URL` (must start with `https://forms.clickup.com/`, else `null` and a `console.error`). Export the pure `readLinks(env)` for the test.

- [ ] **Step 1: Write the failing test** `tests/links.test.js`:
  - `readLinks({ PERFECT_FIT_URL: 'https://book.stripe.com/test_abc', PHOTO_FORM_URL: 'https://forms.clickup.com/1/f/x' })` returns both.
  - `readLinks({})` returns `{ perfectFitUrl: null, photoFormUrl: null }`.
  - `readLinks({ PERFECT_FIT_URL: 'https://evil.example/x' })` returns `perfectFitUrl: null` and logs one error.
- [ ] **Step 2: Run** `node tests/links.test.js`. Expected: FAIL.
- [ ] **Step 3: Implement.**
  - `api/links.js` as specified; add the test to `npm test`.
  - `index.html`, in `s-result` and `s-diy-result`: the `cta-row` becomes a primary button `Send me this quote` (ids `send-r` / `send-u`) and a ghost link `Let's talk` (ids `call-r` / `call-u`, `href="https://minioffice.co/lets-talk"`, `target="_top"`). Remove the deposit paragraph under the row. Below the row, two quiet text links, hidden until filled: `<a id="pf-r" hidden>Ready to lock in your build slot? Reserve it with the $1,500 Perfect Fit.</a>` and `<a id="photos-r" hidden>Want our team to see your site before your call? Share photos or a video.</a>` (and `-u` twins). All DRAFT copy for Fred.
  - `s-diy-permit`: keep `Continue with a permit`; `call-p` becomes the same `Let's talk` link.
  - Delete `s-checkout` and `s-done` and every reference (`steps`, `SECTIONS`, `PROGRESS`, `openCheckout`, `co-*`, `checkout-back`, `again-d`, `call-d`, `showDebug`'s `done-debug` fallback, `deposit` and `rec-deposit` handlers, `navNext` deposit branches in `submitQuote`). `hoa-call` stays a mailto.
  - `app.js`: `send-r` / `send-u` scroll the matching email form into view and focus its email field (the form stays where it is and still posts intent `quote`). `call-*` no longer build a mailto. On load, `fetch('api/links')`; for each URL that is not null, set the `href` (`target="_blank"`, `rel="noopener"`) and unhide the two links. The Perfect Fit `href` gets `?client_reference_id=<rid>` appended when `pre && pre.rid` (use `URL` / `searchParams`, never string-pasting). A failed fetch leaves the links hidden and is logged with `console.error`.
  - `api/quote.js`: intent is always `quote`; delete the deposit-only validation, the `DEPOSIT PAID (simulated…)` text and the deposit PandaDoc subject/message.
  - Bump `app.js` and `styles.css?v=4` → `?v=5`.
- [ ] **Step 4: Run** `npm test`. Then on the local preview (port 8095) with a full quiz to `s-result`: two buttons only; `Send me this quote` focuses the email field; `Let's talk` points at minioffice.co/lets-talk; both quiet links stay hidden (no env locally); no console errors other than the expected `/api/links` fetch failure on a static server.
- [ ] **Step 5: Commit** `feat: quote screens end on Send me this quote and Let's talk, with Perfect Fit and photo links`.

### Task 5: Sales Chat notifications (PandaDoc sent, Perfect Fit paid)

**Files:**
- Create: `api/_lib/clickup.js`
- Create: `api/_lib/airtable.js`
- Create: `api/stripe-webhook.js`
- Modify: `api/quote.js` (post after PandaDoc)
- Modify: `api/_lib/config.js` (new env)
- Modify: `api/health.js` (report the new env names, never values)
- Create: `tests/notify.test.js`; modify `package.json`

**Interfaces:**
- Produces:
  - `clickup.configured(): boolean` (all three env set) and `clickup.postSalesChat(text, fetchFn = fetch): Promise<void>`. POST `https://api.clickup.com/api/v3/workspaces/{CLICKUP_WORKSPACE_ID}/chat/channels/{CLICKUP_SALES_CHANNEL_ID}/messages`, headers `Authorization: <CLICKUP_API_TOKEN>`, `Content-Type: application/json`, body `{ "type": "message", "content": text }`. Throws `Error('ClickUp returned <status>')` on a non-2xx. In test mode the text is prefixed `[TEST] `.
  - `airtable.getRecordSummary(rid, env, fetchFn): Promise<{ firstName, email, zip }>` reading `First Name`, `Email`, `ZIP` from the same base/table as `api/handoff.js` (`config.airtable`). Throws on a non-2xx or missing `AIRTABLE_PAT`. Server-side only; never returned to a browser.
  - `verifyStripeSignature(rawBody: string, header: string, secret: string, nowSec: number): boolean`. Header format `t=<unix>,v1=<hex>[,v1=...]`. Signed payload `t + '.' + rawBody`, HMAC-SHA256 hex with `secret`, compared with `crypto.timingSafeEqual` against each `v1`. Rejects when `|nowSec - t| > 300`. Exported from `api/stripe-webhook.js` with a pure `handleStripeEvent(event, deps)` for the test.
- Config: `CLICKUP_API_TOKEN`, `CLICKUP_WORKSPACE_ID`, `CLICKUP_SALES_CHANNEL_ID` (Sales Chat is `2y90f-7354`; in test mode Fred points it at a test channel), `STRIPE_WEBHOOK_SECRET`.

- [ ] **Step 1: Write the failing tests** `tests/notify.test.js` (inject `fetchFn` and a fixed `nowSec`; capture `console.error`):
  - `verifyStripeSignature`: a header built with the test secret over the body verifies; a changed body fails; a different secret fails; `t` 301 s old fails; a header with no `v1` fails.
  - `handleStripeEvent` for `checkout.session.completed` with `client_reference_id: 'recABCDEFGHIJKLMN'`, `customer_details: { name: 'Sam Lee', email: 'sam@x.com' }`, `id: 'cs_test_1'`, Airtable stub returning `{ firstName: 'Sam', email: 'sam@x.com', zip: '98103' }`, Zoho stub with a lead: posts one Sales Chat message containing `Sam`, `sam@x.com`, `98103`, `$1,500 Perfect Fit`, `Follow up ASAP`; adds one Zoho note containing `Perfect Fit paid, $1,500, Stripe cs_test_1`.
  - Same event with no `client_reference_id` and no Zoho lead: one Sales Chat message containing `No Zoho lead found for sam@x.com`; no Zoho note; no Airtable call.
  - ClickUp stub returning 500: `handleStripeEvent` resolves (no throw), logs `ClickUp notify failed`, and the Zoho note (when a lead exists) contains `ClickUp notify failed: ClickUp returned 500`.
  - Any other event type: no calls, resolves.
  - `api/quote.js` path: with PandaDoc and Zoho stubbed to succeed (follow the existing test style in `tests/handoff.test.js`), one Sales Chat post containing the first name, model × qty, ZIP, total and `PandaDoc sent`; with ClickUp unconfigured, the response is still `ok: true` and `warnings` includes `Sales Chat not connected`.
- [ ] **Step 2: Run** `npm test`. Expected: FAIL.
- [ ] **Step 3: Implement.**
  - `api/stripe-webhook.js` handler: POST only (405 otherwise). Read the raw body from the request stream (`for await (const c of req)`), never `req.body`. Missing `STRIPE_WEBHOOK_SECRET` → 500 and `console.error`. Bad signature → 400. Unparseable JSON → 400. Then `await handleStripeEvent(event, deps)` and return 200 `{ received: true }`.
  - `handleStripeEvent`: only `checkout.session.completed`. Name/email from the Airtable record when `client_reference_id` passes `isValidRid`, else from `customer_details`; ZIP from the record, else `customer_details.address.postal_code` when present. Message (DRAFT copy for Fred): `{Name} ({email}) just paid the $1,500 Perfect Fit. ZIP {zip}. Latest quote is in Zoho. Follow up ASAP.` plus ` No Zoho lead found for {email}.` when Zoho has none. Zoho: `findLeadByEmail(email)`; if found, `addNote(leadId, 'Perfect Fit paid', 'Perfect Fit paid, $1,500, Stripe ' + session.id + clickupFailure)`. Never creates a lead. Airtable or Zoho errors are logged with `console.error` and the Sales Chat message still goes out with what is known.
  - `api/quote.js`: after the PandaDoc step, when `out.pandadoc.id` exists and `clickup.configured()`, post (DRAFT copy for Fred): `{first name or email} just requested a quote: {qty} × {pod name}, ZIP {zip}, {total}. PandaDoc sent. Follow up ASAP. {Zoho lead URL if any}`. On failure push `'Sales Chat post failed: ' + e.message` into `warnings` and `console.error` it; when not configured push `'Sales Chat not connected yet (add CLICKUP_API_TOKEN, CLICKUP_WORKSPACE_ID, CLICKUP_SALES_CHANNEL_ID).'`.
  - `api/health.js`: include the four new names in what it reports (names only).
  - Add the webhook to `vercel.json` `functions` only if it needs a non-default setting (it does not).
- [ ] **Step 4: Run** `npm test`. Expected: all pass.
- [ ] **Step 5: Commit** `feat: Sales Chat messages when a PandaDoc goes out or a Perfect Fit is paid`.

### Task 6: Docs

**Files:**
- Modify: `docs/handoff-fields.md` (add `qty` and `base`)
- Modify: `README.md` (env list: `PERFECT_FIT_URL`, `PHOTO_FORM_URL`, `CLICKUP_API_TOKEN`, `CLICKUP_WORKSPACE_ID`, `CLICKUP_SALES_CHANNEL_ID`, `STRIPE_WEBHOOK_SECRET`; the Stripe webhook URL `/api/stripe-webhook` for `checkout.session.completed`)

- [ ] **Step 1:** Update both files. `handoff-fields.md`: `qty` integer 1 to 10, skips `s-qty`; `base` `existing` | `ground`, drops the foundation unless a building permit applies.
- [ ] **Step 2:** `npm test` passes; `grep -c "—"` on every changed client-facing file is 0.
- [ ] **Step 3: Commit** `docs: handoff fields qty and base; new env and Stripe webhook`.

## Live checks deferred to launch (go in the assessment's launch checklist)

- A Stripe test-mode payment through the test Perfect Fit link with a `client_reference_id` reaches `/api/stripe-webhook`, verifies, and posts to the test chat channel.
- The ClickUp chat endpoint, token type and message body above are accepted (adjust `postSalesChat` if ClickUp answers otherwise).
- The ClickUp Form accepts anonymous file uploads and (if supported) a prefilled rid field.
