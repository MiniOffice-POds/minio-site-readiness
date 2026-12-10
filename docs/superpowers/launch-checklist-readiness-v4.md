# Launch checklist: Site Readiness Assessment v4

For Fred. Grouped by who does it and when. Tick as you go. Items marked OPEN have no answer yet; nothing here is decided for you.

Rule for everything below: pushing the branch and opening any PR (this repo or the Permit Guide's) needs Fred's OK first. Merging to a main branch deploys production, so only do that on purpose.

Spec: `docs/superpowers/specs/2026-12-07-readiness-assessment-v4-design.md` (called "spec" below). Build: branch `readiness-v4`. At the last build check, `npm test` passed (522 tests) and `npm run build` was clean.

## 1. Fred reviews copy and decisions

Every new client-facing string is a draft until you read it.

- [ ] Read every new string in the assessment (new screen, questions, help text, rep-list lines, photo prompt, plan email). Rules: plain English, no em dashes, Mini·O "arranges" and never "builds", lead times read "about N weeks after we receive payment".
- [ ] Review the three price ranges: Twelve 37k to 51k, Sixteen 44k to 58k, Station 73k to 88k (`src/assessment/core/price-range.ts`; spec 5.1).
- [ ] Review the drawings: overhead, power cord, base, kit, house and L-shaped yard (spec 7, 9).
- [ ] Review the rep-facing line "Photos or video: will send some | skipped" in the Answers field.
- [ ] Review the plan email copy, all marked DRAFT (`src/server/plan-email.ts`).
- [ ] Review the "Grass or lawn" base option, its pill, reason text and surface help line "Grass or bare dirt is fine" (`copy.ts`; spec 6.2). All "ground" copy is a draft.
- [ ] Review the no-ZIP and out-of-coverage lines, reworded to drop any promise of "prices" because spec 6.4 shows none.
- [ ] Review the label "In 1 to 3 months" and the "like the ones at an RV site" line against the power sheet.
- [ ] OPEN, Fred copy decision: several "We'll check these with you on the call" items are written in the rep's voice but the client sees them on the card, the plan and the print view: "Timing: client wants it as soon as possible", "Has another quote" and "Talk through budget and options, e.g. a smaller pod" (`copy.ts`, around lines 99, 115 and 118). Either reword them so they read right to the client, or keep them only in the Airtable To Check list. Not decided.
- [ ] Kit delivery line "a local crew builds it on the spot" is old copy. It clashes with the "never builds" rule. Decide whether to change it.
- [ ] Look at the desktop sidebar once. The mismatch fix (spec 8.1) was closed by reasoning, not by reproducing the bug.
- [ ] Look at the planner: the pool default 15 x 30 ft fills the full depth of the default 40 x 30 ft yard; check that you are fine with that.
- [ ] Planner: check the notch drawing in all four corners, the resize dot, and that the size bar and the "Yard settings" pill don't collide at 375 px.
- [ ] Planner: changing the L-shape or notch moves objects inside the yard instead of blocking the change. Confirm that is what you want.

### Open items from spec 11 (answer, or launch knowingly without)

- [ ] OPEN, item 2: 30A inlet and cord parts. Today's sheet names the 50A twist-lock inlet (SS2-50R) and a NEMA 14-50P cord. The 30A sheet can't name parts until ops confirms them.
- [ ] OPEN, item 3: where photos and video go (Airtable upload, or a "text or email them to us" line). The assessment currently records only whether the client will send photos or skip.
- [ ] OPEN, item 4: what the pod sits on for a grass or dirt base, and whether it costs anything.
- [ ] OPEN, item 5: the largest kit piece's size, and a kit photo.
- [ ] OPEN, item 6: pool and patio default sizes. If unanswered, the build uses pool 15 x 30 ft and patio 12 x 12 ft.
- [ ] OPEN, item 7: shed mule limits and the v2 launch items still stand (see `docs/superpowers/launch-checklist-readiness-v2.md`).
- [ ] Item 1 ($55,500 Station kit, $61,500 prebuilt) is settled. No action.

### Open items from `docs/handoff-fields.md`

- [ ] OPEN: overhead clearance. The Permit Guide asks for 13 ft for every model. This repo says 12 ft for the Twelve and Sixteen, 13 ft for the Station. So "branches overhead" is never sent as `clearance=yes`. Decide whether both tools use the same number.
- [ ] OPEN: "Continue without saving" after a failed first save opens the plain Permit Guide with no prefill, so that client retypes answers. Decide whether that is acceptable.
- [ ] Also known: after a failed update, "Continue without saving" hands off the older record id, whose record holds the earlier answers.

## 2. Fred sets up Vercel and Zoho

### Vercel

- [ ] Create the Vercel project in the "MiniOffice Projects" team, linked to the repo (spec 15). `vercel.json` and `.vercelignore` are already in the branch.
- [ ] Set env var `AIRTABLE_PAT` (moves over from Netlify).
- [ ] Set `ZOHO_CLIENT_ID`, `ZOHO_CLIENT_SECRET`, `ZOHO_REFRESH_TOKEN`.
- [ ] Set `ZOHO_MAIL_FROM_EMAIL` and `ZOHO_MAIL_FROM_NAME` to an address Zoho allows to send from (the token user's primary or an org address).
- [ ] Set `SITE_URL` to the site's public origin. It builds the contractor sheet links in the email.
- [ ] Set `ZOHO_MODE=test`. Leave it on test until section 4.
- [ ] Set `TEST_ALLOWED_EMAILS` (optional comma list). Addresses ending @minioffice.co are always allowed in test mode.
- [ ] Optional: `ZOHO_ACCOUNTS_URL`, `ZOHO_API_DOMAIN`, `ZOHO_API_VERSION` (defaults: accounts.zoho.com, www.zohoapis.com, v7).

### Zoho

- [ ] Check which scopes the current Zoho refresh token has. It needs `ZohoCRM.send_mail.leads.CREATE` plus whatever the Permit Guide uses for leads and notes. If any is missing, regenerate the token with the full set and put it in `ZOHO_REFRESH_TOKEN`.
- [ ] Know the limits: 100 emails a day, and Zoho refuses the send if the lead has Email Opt Out. Both show up as a recorded Zoho error, with no special handling.

### Airtable

- [ ] Know that on a re-save (an update), the contact details on the Airtable record are no longer overwritten, and Zoho uses the email stored on the record. The record id travels in links and the forwarded plan email, so this stops anyone holding it from changing whose record it is. A client who needs to change their email has to be helped by a rep, who changes it on the record.
- [ ] Know that the Door column is now empty for v4 records. No new fields were added (spec 10). Nothing to change unless you want the column hidden.

### Permit Guide companion (separate repo)

- [ ] Ship `docs/superpowers/plans/2026-12-07-readiness-v4-permit-guide.md` as a PR in `fedserrano96-ai/minio-quoting-tool`. It must be live before the prefill end-to-end check in section 3.
- [ ] Pushing this branch and opening the PR need your OK (see the rule at the top). Merging to the Permit Guide's main deploys production.
- [ ] The work is on local branch `readiness-v4-handoff` in the Permit Guide clone (base 08d6a5b, head ea09b0e, not pushed).
- [ ] Approve the Permit Guide draft copy before it ships:
  - the banner "Picking up where you left off";
  - "Step 2 of 2: Design and price your pod";
  - the new how-text for a building permit on a prebuilt pod;
  - "30A" / "50A pedestal".
- [ ] Decide whether "Interior finish after inspection" should still say "once the electrical inspection passes" on pods that now carry a building permit (pricing.js, api/quote.js).
- [ ] Tell Chris that wet-pod totals moved. A bath or kitchenette no longer forces a kit. The pod stays prebuilt with a building permit, a slab and interior finish. Example: a Sixteen with a 1/2 bath went from $85,512 to $86,327 at ZIP 94110. Pods over 200 sq ft with a bath or kitchenette still go to the kit and are never offered the trailer.
- [ ] Ask Chris whether a custom pod that must ship as a kit but lands on a prebuilt result should carry the building permit. Today it is charged the electrical permit, and that was already true before this branch.
- [ ] Set `AIRTABLE_PAT` on the Permit Guide's Vercel project. Use a read-only token for this one base. Without it the name and email prefill returns 502, though the guide still works.
- [ ] Before go-live, add a rate limit on `/api/handoff`. Either copy `limited()` from `api/quote.js` or add a Vercel firewall rule.

## 3. Verify on a Vercel preview

### Hosting move (spec 15)

- [ ] The geocode rewrite works: `/.netlify/functions/geocode` reaches `/api/geocode` and the query string passes through.
- [ ] `api/geocode.js` finds `permitting-engine/...` at runtime (Vercel file tracing includes the `require`).
- [ ] `api/submit.ts` compiles on Vercel.
- [ ] A real browser submit reaches the function with the real body shape and saves to Airtable.
- [ ] The preview did not ship internal material (`.vercelignore`: docs, tests, permitting-engine research).
- [ ] `vercel.json` has `"outputDirectory": "."`, so the whole repo folder is the site root. Open `/node_modules/vitest/package.json`, `/src/` and `/vendor/` on the preview. None of them should be served. If any is, fix this before launch.

### Full run, desktop and 375 px

- [ ] Run the whole assessment on the preview at desktop width, from the price range screen to "Get my quote".
- [ ] Run it again at 375 px.
- [ ] Prefill check: first name and email from the record, model, ZIP, extras, clearance, turns, power, distance. The link goes to `PERMIT_GUIDE_URL`, which is hard-coded to production (`src/assessment/core/handoff.ts`, line 8). So the run does not end in a Permit Guide preview. This check needs either the Permit Guide changes live on production first, or `PERMIT_GUIDE_URL` temporarily pointed at the Permit Guide preview for the test. Which one is your call.
- [ ] No price shows anywhere except the range screen: not in the card, plan, print view or email.
- [ ] Browser check of drawings: label overlap in the base tiles, power cord and callout 1, kit callouts, overhead redraw at phone width.
- [ ] Browser check of the planner at 375 px: the size bar against the "Yard settings" pill, resize dot overlap on small objects, objects placed in an L-shaped notch (a large pool on a short L can land in the notch).
- [ ] Browser check that the card's mobile bottom padding (130 px in `card.css`) isn't stale.
- [ ] Check the Airtable record: Assessment Version is v4, the Answers field has a "Photos or video" line, To Check has the new rep-list lines.

### First live submit with an @minioffice.co email (ZOHO_MODE=test)

- [ ] Submit once with an @minioffice.co address.
- [ ] In Zoho, the lead exists, is tagged Test, and is owned by Fred.
- [ ] The note is on the lead (record id, method, base, lead time, answers, To Check).
- [ ] Exactly one plan email arrives, from the `ZOHO_MAIL_FROM_EMAIL` address, with working plan and sheet links.
- [ ] If Zoho refuses send_mail on v7, set `ZOHO_API_VERSION=v8` and redeploy. send_mail was verified against the v8 docs only and was never tested live.
- [ ] Submit with a non-minioffice.co address: lead and note are made, no email goes out.
- [ ] Re-save the same record: no second email.
- [ ] Previews without Zoho vars will show "Zoho error: Zoho is not configured" in Cost Notes on every save. That is expected there, and not a bug. Make sure the production project has the vars.

## 4. Go live

- [ ] Everything above is ticked, or consciously launched without (OPEN items stay open).
- [ ] Decide on abuse protection before flipping to live. The submit endpoint has no login and CORS is `*`. In live mode anyone can make Zoho email an arbitrary address and use up the 100 a day cap. Consider an origin check or a rate limit first. The server now limits the first name that goes into the email (letters, spaces, apostrophe, hyphen and period, 40 at most; anything else becomes "Hi there,"), so the endpoint can no longer carry a pasted sentence or link. It can still be made to email any address, so an origin check or rate limit is still OPEN before switching `ZOHO_MODE` to live.
- [ ] Look-alike domains on the test-mode allow list (`evilminioffice.co`, `minioffice.co.evil.com`, `sub.minioffice.co`) are refused, and `A@MINIOFFICE.CO` is allowed. Tests cover it (`tests/server/zoho-config.test.ts`). No action.
- [ ] Keep `ZOHO_MODE=test` until you decide. Nothing flips it for you.
- [ ] When ready, set `ZOHO_MODE=live` and redeploy. Leads then go to Matt West (West) or Lindsay East (East) and the Test tag stops.
- [ ] Merge `readiness-v4` to main only once the Vercel project is live. The branch deleted `netlify/functions/`, so Netlify can't serve submits after the merge.
- [ ] Point the production domain or URL at the Vercel project.

## 5. After launch

- [ ] Add the redirect in `netlify.toml` from readinesstestminio.netlify.app to the new Vercel URL (one line). Needs your Vercel URL. `netlify.toml` was left unchanged on purpose.
- [ ] Check that the old Netlify URL redirects, including bookmarks and deep links.
- [ ] Check where the old address is still linked (website, emails, ClickUp, PDFs). Retire the Netlify site only once nothing links to it.
- [ ] Watch the Vercel function logs for the first few real leads, and Cost Notes in Airtable for any "Zoho error".
- [ ] Spot check that a client who later asks for a quote lands on the same Zoho lead (no duplicate).

## 6. Dec 10 changes (feedback round)

Added after the v4 feedback build. Same rules as above: nothing here is switched on for you. The Permit Guide env variable names match its README.

### Before deploying

- [ ] Airtable: create `Pod Count` (Number, integer) in the Submissions table **before** deploying. Airtable rejects fields it does not know, so a save fails until this exists.

### Permit Guide env (Vercel, Permit Guide project, test first)

- [ ] `PERFECT_FIT_URL`: while `PG_MODE=test`, use a Stripe test-mode link (its path starts with `/test_`). With `PG_MODE=live`, a `/test_` link is rejected. A rejected link hides the button and logs which variable was rejected, so check the logs if the button is missing.
- [ ] `PHOTO_FORM_URL`: the ClickUp Form link (must start with `https://forms.clickup.com/`).
- [ ] `CLICKUP_API_TOKEN` and `CLICKUP_WORKSPACE_ID`.
- [ ] `CLICKUP_SALES_CHANNEL_ID`: use a test channel first. The real Sales Chat is `2y90f-7354`.
- [ ] `STRIPE_WEBHOOK_SECRET`: the signing secret of the webhook below. Without it `/api/stripe-webhook` returns 500.
- [ ] `AIRTABLE_PAT` on the Permit Guide is now used by both `/api/handoff` and `/api/stripe-webhook`. A read-only token for this one base is enough. Check it is set before testing the webhook.

### Stripe

- [ ] Create a test-mode payment link for $1,500 (the Perfect Fit) and put it in `PERFECT_FIT_URL`.
- [ ] Add a webhook to `https://<permit-guide-domain>/api/stripe-webhook` for `checkout.session.completed` (test mode first).
- [ ] Make one test payment with `?client_reference_id=<a real rid>` on the link. Check the Sales Chat post and the Zoho note.

### ClickUp

- [ ] Sales Chat endpoint: the code uses the v3 endpoint `workspaces/{id}/chat/channels/{id}/messages`. It is marked VERIFY AT LAUNCH. Post one test message to a test channel first. In test mode every message starts with `[TEST] `.
- [ ] Look at how the posted text renders. The message text is not escaped for markdown, so names or symbols could show oddly.
- [ ] Create the ClickUp Form. Check that someone with no ClickUp account can upload a photo and a video. Check whether a field can be prefilled from the link.

### Copy for Fred to approve

All DRAFT copy in both tools needs your OK. In particular:

- [ ] The extra caveat line under the opening prices: "Some yards and setups cost more. Your exact price comes in your quote."
- [ ] The Station plural "Stations".
- [ ] "Your plan is in your inbox." It shows whenever the Airtable record was saved, even if the email failed. Decide whether that is acceptable.
- [ ] "Saving your plan", and the "We couldn't save your plan" and "Continue without saving" screens, still use save wording.
- [ ] In the Permit Guide: the email form still says "pay the deposit right from it", the DIY s-lot heading, and the header still reads "Step N of 4".

### Tell people

- [ ] Tell Peter that "Who will use it most?" and "What must we get right?" are gone.
- [ ] Tell Chris that quotes now drop the base ($3,450 to $6,900) for an existing base or level ground, except when a building permit applies.
- [ ] Tell Chris also that on-site assembly results (R0, R2, R3, R5, R6) keep the slab line the same way: dropped for an existing base or level ground unless a building permit applies.
- [ ] Testers: the browser storage key changed to `minio-assessment-v6`. Clear sessionStorage before walking the preview, or old saved answers will interfere.

### Range check

- [ ] For 3 real yards, check that the verdict range contains the Permit Guide quote for the same answers.
- [ ] Width note: for clients with truck access but unknown access details, the verdict range can be wide. Example: Sixteen, ZIP 98103, existing slab gives $39,000 to $69,000. This happens because the Permit Guide's later questions (clearance, turns, power, distance) can land on several results. Fred decides whether that width is acceptable.

### Known

- "Continue without saving" after a failed submit opens the Permit Guide without a rid or qty, so the client is asked the pod count again. This was already the case before this round.

## Known gaps (not blockers, listed so nothing is a surprise)

- A malformed saved v4 session shows an error instead of starting fresh (raised on purpose).
- The planner's L-notch fields are not validated on restore (a corrupted value could give NaN).
- No test file covers the planner's inline logic.
- The old Door column stays empty for new records (you may delete it).
- Duplicate explainer block in `question-view.ts` and `plan-view.ts`.
