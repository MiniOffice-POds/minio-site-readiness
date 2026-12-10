# Readiness Assessment + Permit Guide: Dec 10 feedback (folded into v4)

Status: draft for Fred's review, 2026-12-10.
Builds on: `2026-12-07-readiness-assessment-v4-design.md` and `plans/2026-12-07-readiness-v4-permit-guide.md`.
Repos: this repo (branch `readiness-v4`) and `fedserrano96-ai/minio-quoting-tool` (clone `C:\Users\fedse\minio-quoting-tool`, branch `readiness-v4-handoff`).

## 1. Intent

Fred ran v4 end to end and found it too long, too pricey too early, and with too many exits. The two tools must feel like one journey: the assessment answers "will it work at my place?" and ends on a win; the Permit Guide prices it and closes (quote, call or paid Perfect Fit) without asking anything twice. The team must hear about hot leads (Perfect Fit paid, PandaDoc sent) the moment they happen.

## 2. Goals, non-goals, anti-goals

Goals
- First price a client sees is "starts at" plus an average, not a range that already includes site work.
- The opening (price + about you) is one screen, all optional. No "question N of M" or "step N of M" anywhere.
- The assessment ends on a verdict screen that feels like a result, with the client's own price range and two buttons.
- Any answer one tool already has with confidence is never asked again by the other. Extras are the only repeat, pre-ticked and editable.
- The Permit Guide ends with "Send me this quote" and "Let's talk", plus a real Stripe link for the $1,500 Perfect Fit and a quiet photo-sharing link.
- Sales Chat gets a message when a Perfect Fit is paid or a PandaDoc is sent.

Non-goals
- Placing several pods (or mixed models) in the yard planner. Pod count is a number; all pods are the same model.
- Uploading files to our own storage. Photos go through a ClickUp Form.
- Custom sizes in the assessment (the Permit Guide keeps them).
- Changing pricing.js numbers or formulas, except the base flag in 6.3, which Fred asked for.

Anti-goals (a failure even if it works)
- A client sees one number on the verdict screen and a clearly different one on the quote a minute later.
- Personal details (name, email, phone, address) in any URL, including the Stripe and ClickUp Form links.
- A notification failure that blocks or breaks the client's quote or payment, or that disappears silently.
- The finish screen reading like homework ("here are 6 more things to do").

## 3. Constraints

- All v4 constraints stand: TypeScript + npm in this repo; Permit Guide is vanilla JS, no build step, no dependencies; `PG_MODE` stays `test`; `ZOHO_MODE=test` until launch; no secrets in commits; client copy has no em dashes and Fred approves it before launch (mark new copy DRAFT).
- Fred's copy rules from v3 stand (no permits or sewer/septic talk because of a bathroom in the assessment, etc.).
- Never put PII in URLs. The only id that travels is the Airtable record id (`rid`).
- Ship as one release with the rest of v4 (Fred, 2026-12-10).

## 4. Approaches considered

| Decision | Options | Picked | Why |
|---|---|---|---|
| Photos | A. ClickUp Form · B. email link · C. upload to Vercel Blob | A (Fred) | No sign-in for the client, lands where the team works, nearly no code. Drive was rejected: anonymous upload needs a Google sign-in or a folder everyone can see. |
| Milestone | A. "You're ready" verdict · B. readiness score · C. downloadable site plan | A (Fred) | Feels like an answer; a score would be invented and a low one scares fine yards away. |
| Pod count | A. count stepper · B. place each pod | A (Fred) | Matches what the Permit Guide can price (same model × N, 5% multi-pod discount). |
| Release | A. fold into v4 · B. v4 now, this as v5 | A (Fred) | Clients never see the flow Fred already rejected; one launch checklist. |
| Notifications | A. Vercel functions post to ClickUp chat · B. Zapier · C. native Stripe/PandaDoc emails | A (Claude) | No extra paid tool, no new packages, message can carry the client's address. B adds a subscription outside the repo; C cannot post to Sales Chat. |
| Final price source | A. Permit Guide engine (vendored) · B. assessment's site-cost sheet (`core/pricing.ts`) | A (Claude) | Same engine the quote uses, so the verdict number and the quote agree. B prices only site costs from a different sheet. |

## 5. Readiness assessment changes (this repo)

### 5.1 Price screen (the opening)
- Replace the range card with two lines, per model, times the pod count when it is above 1:
  - "The {Model} starts at {pod price}." Pod price is the prebuilt price from the vendored engine: Twelve $28,450, Sixteen $33,900, Station $61,500.
  - "Most {Model} projects average around {average}, delivered and set up." Averages are Fred's ClickUp order data (2026-12-10), rounded to the nearest $1k: Twelve ~$36k (8 orders), Sixteen ~$49k (31), Station ~$83k (7). Hard-coded with that source noted in a comment.
- The question becomes "Still interested?" with the existing four answers (yes / stretch / over / not sure). "Over" on a bigger pod keeps today's "Switch to the Twelve" behaviour, using the Twelve's starts-at and average.
- On the same screen, below the price card, two optional tap questions: "When do you want it?" (existing `when` options) and "Have you gotten other quotes?" (existing `otherQuote` options). No Skip buttons needed: Continue works with nothing selected.
- Removed: `whoUses` and `mustGetRight` (open text). Their Airtable columns stay and are empty for new records.
- `PRICE_RANGES` and `scripts/build-price-ranges.mjs` are no longer shown to clients. The builder removes them or keeps them only if something else uses them.

### 5.2 Counters
- Remove "Question N of M" (`question-view.ts:217`; keep the group label, e.g. "Getting it there").
- Remove the planner's "Step N of TOTAL" badge (`index.html:1732`).
- In the Permit Guide, drop the DRAFT "Step 2 of 2: Design and price your pod" line; keep the "Picking up where you left off" banner.

### 5.3 Pod count
- A stepper on the yard planner, near the model picker: "How many pods?" 1 to 10, default 1. The drawing still shows one pod.
- Stored in answers and the Airtable record (new field, see 8), sent to Zoho as the pod count, and added to the handoff link as `qty`.

### 5.4 Verdict screen (replaces "Your plan" as the finish)
Shown after the last question.
- Headline by outcome (DRAFT copy, Fred approves):
  - No open items: "Good news: The {Model} works in your yard."
  - Open items: "Good news: The {Model} can work in your yard, with {n} thing(s) to confirm."
  - Delivery method `talk`: "Your yard needs a closer look. Let's talk it through." (no price, "Let's talk" primary).
- The client's yard drawing with the pod placed (reuse the planner's rendering).
- 3 to 4 green checks built from what we know: fits the space, delivery method (mule / tilt trailer / crane / kit), base, power. Open items listed under "To confirm" with one line each.
- The personal range: "Your project would likely run {low} to {high}." Rule: **the verdict prices what the Permit Guide would price for the same handoff answers** (model, qty, ZIP, extras, clearance, turns, power, distance). The builder ports the Permit Guide's result logic (which result R*/U*/T1 a set of answers lands on, today in `app.js`) into a pure function shared by both, or reproduces it with a parity test over the same combinations, and prices with the vendored engine. (Claude's calls, 2026-12-10, from the builder check:)
  - Low = the cheapest total the Permit Guide could show this client: the DIY branch if their answers qualify for a DIY price; otherwise the permitted branch with the lower bound of the permit line.
  - High = the permitted branch with the upper bound of the permit line. When the engine prices the permit as "quoted later" (qty above 1), use the "usually between X and Y" bounds the engine prints for that line.
  - A yard that only works as a kit (DIY gives no price) gets both ends from the permitted branch.
  - The assessment's own delivery method (`tiltTrailer`, `shedMule`, crane with `craneFrom`) does not set the price; the Permit Guide result does. Tilt trailer, mule and crane stay as wording in the green checks.
  - Base (Fred, 2026-12-10): when the assessment's base result is `existing` or `ground` (level grass or dirt), the foundation line is dropped, unless a building permit applies (bath or kitchenette on the permitted branch), where the slab stays. The Permit Guide does the same from the `base` handoff flag (6.3), so the verdict and the quote still agree. `gravel` and `raised` are priced as the engine does today.
  - Power answers feed the green checks only; the engine's $1,500 hookup stays.
  - If ZIP was skipped, show the model's nationwide spread instead and say "Add your ZIP for a closer number" (DRAFT).
  - Rounded to the nearest $1k.
- Two buttons: "Get my full quote" (primary, unless open items or `talk`, then "Let's talk" is primary, as today) and "Let's talk".
- A line that their plan is in their inbox, shown after a successful save.
- The existing step-by-step plan stays available below as a collapsed "See your step-by-step plan", not as the headline.
- Removed: "Save my plan" button and the "Got a minute? I'll send some / Skip" photo section.
- Price rule update: price appears only on the opening screen and the verdict screen. Still none in the card, plan steps, print view or email.

### 5.5 Contact form
- Opens from either button, as the save does today. Heading changes from "Save your plan" to something like "Where should we send your quote?" (DRAFT).
- Add a small line under the email field (DRAFT): "We only use this to send your plan and quote and follow up on your project. No newsletter, no spam."

## 6. Permit Guide changes (other repo)

### 6.1 Ask nothing twice
With `from=readiness`:
- Skip `s-intro`; land on `s-start` (by the books vs skip the paperwork).
- Go straight past `s-model` without it flashing on screen.
- Skip `s-qty` when `qty` is present (1 to 10).
- Keep skipping `s-zip` and the prefilled yard questions as today.
- DIY branch: `s-lot` stops asking for the ZIP when we have it (still asks lot size). `s-access` and `s-access2` are prefilled only where an assessment answer maps exactly; anything without an exact match is still asked.
- Still asked, because the assessment never asks them: by-the-books vs DIY, HOA, lot size, trailer, the `s-check` keep/remove choices.
- `s-extras` stays, pre-ticked from the assessment, editable. The existing "Remove it to simplify" advice on `s-check` is the "take out the bathroom" recommendation; no new logic.

### 6.3 No base charge when the client has one (Fred, 2026-12-10)
- New handoff flag `base=existing` or `base=ground`, sent only for those two assessment results.
- With the flag, the quote leaves out the foundation line (gravel pad) on the page, in `api/quote.js`'s server-side recompute and on the PandaDoc line items, except when a building permit applies: then the slab stays.
- Without the flag (gravel / raised results, or clients who never took the assessment) the foundation is priced as today.
- This is a deliberate change to the `pricing.js` formula, asked for by Fred. The page vs `/api/quote` parity check and a new scenario cover it. Chris is told.

### 6.2 End screens (`s-result`, `s-diy-result`, `s-diy-permit`)
- Buttons: "Send me this quote" (existing email form, creates and sends the PandaDoc) and "Let's talk" (opens `https://minioffice.co/lets-talk`, same as the assessment, replacing today's mailto).
- Below the buttons, a text-style link (DRAFT): "Ready to lock in your build slot? Reserve it with the $1,500 Perfect Fit." Opens the Perfect Fit payment link (live: `https://book.stripe.com/aFa14oa5E1Wv0ZaagJcwg01`; test mode uses a test link, see 7) with `client_reference_id={rid}` when a rid exists. No email or name in the link.
- Below that, a quiet link (DRAFT): "Want our team to see your site before your call? Share photos or a video." Opens the ClickUp Form with the rid in a field, if the form supports prefilling through the link (see 9).
- Removed: the fake `s-checkout` screen, the simulated `deposit` intent in `api/quote.js` ("DEPOSIT PAID (simulated…)"), the dead `rec-deposit` button, and "Quote another pod" stays as is.
- After paying, Stripe's own confirmation page shows (Fred can set a redirect in the Stripe dashboard later).

## 7. Notifications (Permit Guide, Vercel functions)

Both post to Sales Chat (ClickUp channel id `2y90f-7354`) through the ClickUp chat API, reading `CLICKUP_API_TOKEN`, `CLICKUP_WORKSPACE_ID` and `CLICKUP_SALES_CHANNEL_ID` from env. In test mode, point `CLICKUP_SALES_CHANNEL_ID` at a test channel or DM.

- **PandaDoc sent:** in `api/quote.js`, right after `createAndSend` succeeds, post: "{First name} just requested a quote: {model} × {qty}, {ZIP / address if known}, {total}. PandaDoc sent. Follow up ASAP." (DRAFT).
- **Perfect Fit paid:** new `api/stripe-webhook.js`. Receives Stripe's `checkout.session.completed`, verifies the `Stripe-Signature` header against `STRIPE_WEBHOOK_SECRET` with Node's `crypto` (no Stripe package), using the raw request body. Looks up the Airtable record by `client_reference_id` when present (name, address); otherwise uses the name and email Stripe collected. Posts: "{Name} ({email}) just paid the $1,500 Perfect Fit. {address if known}. Latest quote is in Zoho. Follow up ASAP." (DRAFT). Model and qty are left out on purpose: the Airtable record holds the assessment's values, which the client may have changed in the Permit Guide. Also adds a Zoho note on the lead found by email: "Perfect Fit paid, $1,500, Stripe {session id}". Fred assumed Zoho would get this; today nothing connects Stripe to Zoho. If no Zoho lead matches the email, it creates none: the Sales Chat post says "No Zoho lead found for {email}" so a rep handles it. (Claude's calls, 2026-12-10.)
- **Test mode:** the Stripe link comes from config switched by `PG_MODE`. In `test` it is a Stripe test-mode payment link Fred creates, so no real $1,500 can be taken before launch; the live link in 6.2 is used only in `live`. Each Vercel deployment's `STRIPE_WEBHOOK_SECRET` matches the mode of its Stripe webhook (test secret now, live secret at launch).
- Failure handling: a failed ClickUp post never fails the client's quote or the webhook's 200 to Stripe for an already-verified event. It is logged with `console.error` and written into the Zoho note ("ClickUp notify failed: {reason}"), so it is visible, not swallowed. A bad signature returns 400.

## 8. Data contract between the tools

Handoff link (assessment → Permit Guide), no PII: `from=readiness`, `rid`, `model`, `zip`, `qty` (new), `extras`, `clearance`, `turns`, `power`, `distance`, `base` (new, only `existing` or `ground`). `api/handoff.js` keeps returning only firstName and email for the rid.

Airtable: one new field for the pod count (Fred creates it; name agreed during planning). No other new fields.

## 9. To verify before relying on it

- ClickUp Form: that a public form accepts file uploads (photos and video) from someone with no ClickUp account, and whether a field can be prefilled from the link (for the rid). If prefill fails, the form asks for the client's name and email instead. If anonymous uploads fail, fall back to option B (email link with the rid in the subject). Fred creates the form; the plan includes a check step.
- Stripe payment links accept `client_reference_id` in the URL and return it in `checkout.session.completed` (documented Stripe behaviour; confirm on a test-mode link).
- ClickUp chat API endpoint and token type for posting to a channel.

## 10. Left to the builder

- Exact layout and styling of the verdict screen and the combined opening screen, within the existing design system.
- How the verdict screen reuses the planner drawing.
- Mapping assessment answers onto `s-access` / `s-access2` (exact matches only).
- File and function names, test structure.

## 11. Fred's setup (goes in the launch checklist)

- Create the ClickUp Form (list for submissions, fields: name, email, photos/video, rid) and send the public link.
- Add the Airtable pod-count field.
- Vercel env on the Permit Guide: `CLICKUP_API_TOKEN`, `CLICKUP_WORKSPACE_ID`, `CLICKUP_SALES_CHANNEL_ID`, `STRIPE_WEBHOOK_SECRET`.
- In Stripe test mode: create a test copy of the Perfect Fit payment link and send it.
- In Stripe: add a webhook endpoint for `checkout.session.completed` pointing at the Permit Guide's `/api/stripe-webhook`.
- Approve the DRAFT copy.
- Tell Peter which about-you questions were dropped (`whoUses`, `mustGetRight`).
- Tell Chris: quotes from assessment clients with an existing base or level ground drop the gravel pad ($3,450 to $6,900) unless a building permit applies.
