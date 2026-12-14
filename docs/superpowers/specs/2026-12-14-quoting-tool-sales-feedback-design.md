# Quoting tool: Dec 11 sales feedback build spec

Date: 2026-12-14
Owner: Fred
Source: Dec 11 quoting tool test meetings with Lindsay, Matt and Christian
Repos:
- Quoting tool (Permit Guide): `fedserrano96-ai/minio-quoting-tool`. Live (`PG_MODE=live`). Push to `main` deploys production.
- Readiness Assessment: `MiniOffice-POds/minio-site-readiness` (this repo). It keeps verbatim copies of the quoting tool's `pricing.js` and `result.js` in `vendor/`.

## Goal

Fix what sales hit when they tested the tool on real calls. That covers who sends and receives the quote, permit prices, the rule that a bath forces a flat pack with a building permit, and a new dry kitchenette. The Readiness Assessment has to price exactly what the quoting tool quotes, so it changes with it.

## Decisions (Fred, 2026-12-14)

| # | Decision |
|---|---|
| D1 | The signed-in sales rep sends the PandaDoc and is its registered rep. The client is the only signer. The rep also gets the document as a CC recipient, never as a signer. orders@minioffice.co stays as CC. fred@ is never added. Reps: Matt = matt@minioffice.co, Lindsay = pods@minioffice.co. |
| D2 | Permit package: **$1,500** for an electrical permit only, **$11,920** for a building permit. $11,920 is Chris's original price from before commit 4ac19f6. The $5,000 "Interior finish after inspection" line stays on top of the electrical permit. |
| D3 | A bath (1/2 or 3/4) forces a flat pack kit, on-site assembly, a building permit and a concrete slab, at any size. |
| D4 | The client picks the six finish colors in the PandaDoc (no change). After sending, the rep edits the document if needed. |
| D5 | The size threshold stays as it is now: over 200 sq ft means a building permit, everywhere. The permitting engine is not used. The California 120 sq ft item is dropped. |
| D6 | A kitchenette triggers a permit only when it has plumbing. A new **dry kitchenette** (no sink, power only) is added at **$2,000**. |
| D7 | Every pricing or result-logic change lands in both repos. |

## Changes

### 1. Sender and recipients (quoting tool)

**Today:** `api/_lib/pandadoc.js` adds two signers: the Client and a "Sales Rep" recipient, which is fred@ for every region (`config.pandadoc.reps`). It asks PandaDoc to send as `fred@`. When PandaDoc rejects that, it silently retries with no sender, so orders@ (the API key's owner) sends and is CC'd. On Dec 11 both quotes checked were sent by orders@, with Fred as a signer.

**Change:**
- Recipients:
  - the Client, as the only signer
  - the signed-in rep, as CC (no role, so no fields and no signature)
  - orders@ stays as CC, because PandaDoc adds the API key owner automatically
  - fred@ is removed from every path, including the `PANDADOC_REP_*` defaults
- Sender: the signed-in rep's email (see change 2), so the rep is the document's registered sender and owner. If nobody is signed in (a client using the tool on the website), send with no `sender`, so orders@ sends and there is no rep CC.
- Remove the silent retry without `sender`. If PandaDoc rejects the rep as sender:
  - the document stays in draft,
  - the rep sees "Quote created but not sent: <reason>" with the PandaDoc link,
  - Sales Chat gets the same message.
- Remove `config.pandadoc.reps`, `repFallback` and the `rep === c.email` swap.

**Template fields owned by the "Sales Rep" role.** `LeadTime` and `DeckStepColor` are assigned to the Sales Rep role today. Before building:
1. In test mode, create a quote with no Sales Rep recipient and send it.
2. If PandaDoc sends it and the two values show to the client, nothing else changes.
3. If PandaDoc refuses, or the values come out blank: in all 8 templates, replace the two dropdowns with variables `[LeadTime]` and `[DeckStepColor]`, filled from `tokens`. Then remove the Sales Rep role from the templates. Check first whether manual quotes (the quote builder skill) use the same templates, and update that flow too.

**Prerequisite:** Matt and Lindsay must be members of the PandaDoc workspace. Confirm the API key can send on their behalf: the Dec 11 test sending as fred@ appears to have been rejected.

**Acceptance:**
- A quote made by a signed-in Lindsay has exactly one signer (the client) and two CCs (pods@ and orders@).
- Its `sent_by` is pods@.
- No email reaches fred@.
- The same holds for Matt with matt@.

### 2. Rep sign-in (quoting tool)

Needed for D1 and for usage tracking (a Monday action item).

- Add "Sign in with Google" to the tool, limited to @minioffice.co accounts. Use Google Identity Services as a script tag, so no npm dependency.
- The server checks the Google ID token on every `/api/quote` call and maps the email to a rep, using a `REPS` env var: `email → { name, zohoOwnerId, clickupUserId }`. An unknown email gets "Not a sales rep account".
- With a rep signed in:
  - the PandaDoc is sent as that rep,
  - the Zoho lead owner is that rep,
  - the Zoho note says "Quoted by <rep> on a call",
  - the ClickUp task in "Self-Serve Tools Leads" is assigned to that rep, which is how usage per rep is tracked,
  - no Sales Chat message is posted (see change 2b).
- Without sign-in, the website flow stays as it is: lead owner by region, sent by orders@.
- Usage tracking: log `rep` in the existing `permit-guide` console event and in the Zoho note. Tool-sent and manual quotes can then be counted per rep.

**Open:** where the sign-in button lives. Recommendation: a small "Rep sign-in" link in the footer, so clients on the website never see a login wall.

### 2b. Sales Chat alert off for now; ClickUp tasks stay (quoting tool)

Reps run the tool themselves on calls, so they don't need a Sales Chat alert telling them to follow up. The ClickUp task stays, because it is how usage per rep is tracked.

- **Sales Chat:** turn off `postSalesChat` in `api/quote.js`.
  - Control it with an env var switch, `SALES_CHAT_NOTIFY`, default off.
  - Keep the code for the public-facing launch, when clients quote themselves and sales needs the alert.
  - In rep mode it stays off even after the public launch turns the switch on.
- **ClickUp task:** `ensureCustomerTask` keeps creating one task per customer in "Self-Serve Tools Leads", with a comment for each repeat quote.
  - In rep mode the task is assigned to the signed-in rep, with "Quoted by <rep>" in the task details. That needs each rep's ClickUp user id in `REPS`.
  - Usage per rep is a filter on that list by assignee.
  - Without sign-in the task is unassigned, as now.
- With Sales Chat off, the Zoho note keeps the task link and doesn't mention Sales Chat.
- The Stripe webhook's Sales Chat message for a paid Perfect Fit Assessment ($1,500) is not part of this change. Confirm whether it stays (O7).

**Acceptance:**
- A quote sent by a signed-in Lindsay creates or updates a task assigned to Lindsay.
- Nothing is posted to Sales Chat.

### 3. Permit package prices (both repos)

**`pricing.js` (quoting tool):**
- Replace `permitPackage: 9000` with `permitElectrical: 1500, permitBuilding: 11920`.
- Use `hasBuildingPermit()` to pick between them.
- Local requirements (`LOCAL_REQS`) still add on top.
- Multi-pod quotes keep "quoted after we talk to your city", with the range built from the new unit price.
- Line description: electrical says "Electrical permit: permit package and project management…". Building keeps the current wording.
- `CLAUDE.md` there says to recapture `tests/scenarios.json` when totals move on purpose, and to say so in the commit message. Do that.

**PandaDoc:** fixes item 10 in the meeting notes (the $9,000 catalog item). This needs change 6 to confirm the root cause.

**Readiness:**
- Re-vendor `vendor/permit-guide-pricing.js` from the new commit, with its header comment naming the commit.
- Rerun `scripts/build-nationwide-zips.mjs`.
- Recheck the verdict ranges (`src/assessment/core/verdict-range.ts` tests).
- Recheck the hard-coded typical prices in `src/assessment/ui/copy.ts` (`twelve: { permitted: 53000, diy: 39000 }` and the rest), which come from PR #7. **Merge or close PR #7 first**, then base this work on `main`.

**Acceptance:**
- An electrical-only Sixteen shows Plans and permit $1,500 plus Interior finish $5,000.
- A Sixteen with a 3/4 bath shows $11,920.
- Readiness shows the same numbers for the same inputs.

### 4. A bath forces flat pack, on-site assembly and a building permit (both repos)

**Today:** in `app.js` check-next, only a pod **over 200 sq ft** with plumbing goes to R0 (on-site assembly, kit). Under 200 sq ft, a bath pod goes through the access questions and can end up prebuilt (R1, R4, R7) with a building permit. Matt saw this in testing.

**Change:**
- In the permitted branch, any 1/2 or 3/4 bath, or a wet kitchenette, sends the pod straight to R0 at any size:
  - kit, assembled on site, concrete slab, building permit at $11,920
  - no access questions and no trailer probe
- "Keep it" on the plumbing flag (the permit check) leads to the same place. This covers the meeting item "keeping the permit sets on-site assembly".
- Under the current rules, the electrical-only path (no plumbing, 200 sq ft or less) stays prebuilt with interior finish after inspection.
- The DIY branch is unchanged. Plumbing still sends the client to "go fully permitted" (now R0) or "remove the plumbing".

**Files:**
- Quoting tool:
  - `app.js` check-next and the plumbing-flag keep button
  - `result.js`: its comment block lists the three places that must stay in step
  - the pricing comment on `hasBuildingPermit()`, which keeps working because R0 is a kit result
- Readiness: re-vendor `vendor/permit-guide-result.js`. `resultFor` returns `'R0'` for permitted + plumbing at any size.

**Acceptance:**
- A Twelve with a 1/2 bath, permitted, quotes as a flat pack kit with on-site assembly, a slab and $11,920, with no access questions.
- The PandaDoc uses the Twelve FLAT PACK template.

### 5. Dry kitchenette (both repos)

**Product** (2026 Product Guidelines, slide 44):
- dark wood cabinets with shelves, no sink
- convection microwave with air fry
- 19" two-door fridge-freezer
- power only, one outlet; no water, no drain

**Price:** $2,000. This is Fred's number, roughly what the dry kitchenette adds to the Sixteen BnB.

**Quoting tool:**
- `pricing.js`: add `'Dry kitchenette': 2000` to `PRICE.extras`. It is **not** in `PLUMBING`, so:
  - no building permit,
  - no plumbing hookup,
  - no slab, unless something else requires one.
- Lead-time score: count it like the kitchenette (1).
- Power: 30A unless there is also a bath (see open item O3).
- `index.html` extras step: add a "Dry kitchenette" checkbox under "Kitchenette", with the sub-line "No sink, so no plumbing". The two kitchenettes are mutually exclusive, the same way as the two baths.
- **Suggested swap:** on the permit check (`prepCheck`), when the only plumbing item is the kitchenette (no bath), the plumbing flag offers three buttons:
  - "Keep it" (goes to R0, per change 4)
  - "Swap for a dry kitchenette (no plumbing, no building permit)"
  - "Remove it"
- The DIY plumbing blocker (`s-diy-permit` / "With plumbing, this pod needs a permit") offers the same swap when the kitchenette is the only plumbing.
- `api/quote.js`:
  - add it to `EXTRAS`
  - `clientNeeds` text: "a dry kitchenette"
  - PandaDoc line: name "Dry kitchenette", description "Cabinets, convection microwave with air fry and a 19 in fridge-freezer. No sink, no plumbing."
  - `config.js`: `extraSku['Dry kitchenette']` stays unset until a catalog item exists. The line goes in without a SKU, which the code already supports.
- Permit intro copy (`index.html` cases 2 and 3): "with no bath or kitchenette" becomes "with no bath or kitchenette sink". Show this copy change to Fred before it ships.

**Readiness:**
- `InsideItem` adds `'dryKitchenette'`. `questions-copy.ts` adds the option "A kitchenette without a sink".
- `kitchenette` and `dryKitchenette` are mutually exclusive, like the two baths (`recommend()` throws if both are picked).
- `handoff.ts` maps it to `'Dry kitchenette'`.
- `rules.ts` amps: a dry kitchenette alone stays 30A (pending O3).
- `copy.ts`: no plumber line for it.
- When the client picks the regular kitchenette with no bath, the result screen suggests the dry kitchenette as the no-permit option. The copy is a draft for Fred.

**Acceptance:**
- A Sixteen with a dry kitchenette, permitted, quotes the electrical path: prebuilt, $1,500 permit, $5,000 interior finish, dry kitchenette $2,000, no plumbing hookup.
- With a wet kitchenette and no bath, the tool offers the swap.

### 6. Quotes stuck in draft (quoting tool)

**Today:** on Dec 11 the "Matt Test" quote (2 × Sixteen, 3/4 bath, ZIP 91304) stayed in draft. The tool created it and moved the color fields to the client, but failed before or during loading the prices (`PUT /quotes`). So the document still holds the **template's sample items**: 3 × kit, assembly, $120,300. That is also the likely source of the stray $9,000 catalog item. The error is only in the Vercel function logs.

**Change:**
1. Read the Vercel logs for that call (Dec 11 around 19:50 UTC) and find the actual error before changing code.
2. Fix the root cause.
3. Whenever loading the prices fails, delete the draft, or tag it `failed`. Never leave a document with template prices where a rep might send it.
4. Show the rep "Quote not sent: <reason>". It is already returned in `warnings`; make it visible on the end screen in rep mode.

**Prerequisite:** Vercel access for this session, or Fred pastes the log lines.

### 7. Custom-size lead time (both repos)

Custom sizes always show **9+ weeks**, for prebuilt and kit, with no extras adjustment.
- `leadTime()` returns option `'9+ Weeks'` and text `'9+ weeks'` for any custom model.
- The PandaDoc `LeadTime` dropdown already has "9+ Weeks".
- Re-vendor into Readiness.

### 8. Small interface fixes (quoting tool)

- **Back button on phones:** the pinned Back/Next bar (`#nav-back`) sits under the video call tiles. Make Back a high-contrast button and keep it inside the safe area. Check at 375 px wide.
- **HOA email:** the `hoa-call` mailto gets a prefilled body. The body asks for drawings and specs for the pod the client is configuring. Copy is a draft for Fred.
- **Quote arrival message** (tentative in the notes): after sending, show "Your quote is on its way to <email>. It usually arrives within a few minutes."

### 9. PandaDoc templates (by hand, all 8)

- **$0 in the header:** PandaDoc reports `subtotal: 0` on every tool quote while `total` is correct. The header most likely shows the subtotal. Point it at the total.
- **Payer:** set the Client role as payer, so payment works after signing.
- **"Prepared for" on the cover** reads like "Alecx ,,,,". The cover strings name, street, city and state together with commas. The tool leaves street, city and state empty when the client didn't give them, so only the commas show.
  - Fix in code: `api/quote.js` sends one `Client.PreparedFor` token holding the name, plus the address joined only from the parts that exist.
  - Fix in the templates: the cover uses that single token instead of the four tokens with commas.
- **Remove the highlighting.** The templates highlight the texts a rep replaces by hand when building a manual quote. Tool quotes fill those texts automatically, so clients see the highlight. Remove it in the templates. If manual quotes still need it (see O2), the tool removes it instead, or the manual and tool templates split.
- Add the flat pack kit explainer to the FLAT PACK templates.
- The "Permit note" heading has to sit next to the `[PermitNote]` variable, which the tool always fills.

## Not code (tracked, not part of this build)

- ClickUp bug-report task tagging Matt, Chris, Peter and Lindsay.
- Sales chat update post.
- Permitting landing page.
- The PandaDoc plan allows 50 API sends. Going to 100% of calls will hit it; Fred to check the plan.
- Shipping not calculating from the Zoho address applies to manual quotes, not this tool.

## Build order

1. Prerequisites:
   - Vercel logs (change 6)
   - PandaDoc test of a quote with no Sales Rep recipient (change 1)
   - confirm Matt and Lindsay can be senders
2. Change 6 (draft bug), which blocks reps on every call, and change 2b (Sales Chat off), which is a small change reps notice now.
3. Changes 3, 4, 5 and 7 in `pricing.js`, `result.js` and `app.js` on one branch. Then `npm test`, recapture scenarios, PR.
4. Changes 1 and 2 (sign-in, sender, recipients) on a second branch and PR.
5. Change 8.
6. Readiness: once PR #7 is settled, re-vendor both files from the merged quoting tool commit. Then add the dry kitchenette option, update prices and tests, PR.
7. Change 9 (templates), in PandaDoc by Fred or with the PandaDoc connector after approval.

## Testing

- Quoting tool: `npm test`, plus new scenarios:
  - electrical-only Sixteen
  - Twelve with a 1/2 bath
  - Sixteen with a dry kitchenette
  - custom 20 x 10 lead time
- Then one end-to-end quote in test mode to an @minioffice.co address, checking in PandaDoc:
  - recipients
  - sender
  - prices
  - lead time
  - total in the header
- Readiness: `npm test` and the build. The verdict-range tests must match the quoting tool's totals for the same inputs.
- Production stays live, so every change goes through a PR, not straight to `main`.

## Open items

- **O1:** where the rep sign-in link lives. Recommendation: footer link.
- **O2:** whether manual quotes share the 8 templates. This matters if the Sales Rep role is removed.
- **O3:** does a dry kitchenette need 50A? Assumed 30A without a bath (microwave and fridge on one outlet). Confirm with ops.
- **O4:** resolved. Custom is 9+ weeks for both builds.
- **O6:** done 2026-12-14.
  - 6 test quotes archived in PandaDoc (Dec 1, 2, 10 and 11).
  - 3 test leads deleted in Zoho: Matt Test, Lindsay (pods@), Fred Serrano (Test tag).
  - Rorye Scott (real client) kept.
  - Future tests need a test lead again; the old Fred Serrano lead is gone.
- **O7:** keep the Sales Chat message when a client pays the $1,500 Perfect Fit Assessment (Stripe webhook)?
- **O5:** PandaDoc catalog item for the dry kitchenette (suggested SKU `MO-EX-KITCH-DRY`). Fred creates it, then the SKU goes into `config.js`.
