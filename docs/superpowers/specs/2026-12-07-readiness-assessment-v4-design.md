# Readiness Assessment v4: design

Date: 2026-12-07
Owner: Fred Serrano (Mini·O)
Status: draft for review
Builds on: `2026-10-30-readiness-assessment-v3-design.md` (live since 2026-10-30).
Anything this document doesn't change stays as v3 describes it.
Source: the Dec 7 feedback meeting with Peter (notes in Fred's Downloads,
"Meeting Notes - Dec 7.md").

## 1. Intent

Peter liked v3's direction. His feedback asks for two things:

1. **Qualify the lead better.** Show a ballpark price early, check it against
   the client's budget, and ask a few "who, why, when" questions before the
   site questions. Peter's order for the future combined quiz is: qualify the
   person, then check the site, then quote, then permits.
2. **Fix what the demo showed.** A pod mismatch bug, the pod order, the power
   spec, a few questions and drawings, and the yard planner.

**v4 does not quote.** Chris's Permit Guide
(https://minio-permit-guide.vercel.app) already configures the pod (size,
custom size, extras), checks permits and gives an itemized turnkey quote with
a deposit. The two tools overlap a little, but they must not do the same job
(Fred, 2026-12-07).

| | Readiness Assessment (this) | Permit Guide (Chris) |
|---|---|---|
| Job | "Will it work at my place, and what do I need to do?" | "What exactly am I buying, what permits, and what does it cost?" |
| Price | One all-in range per model, early on | Itemized turnkey quote, deposit |
| Covers | Yard plan, getting it there, base, power, water readiness, who does what, spec sheets, qualifying questions | Pod size, custom size, extras, permits and HOA, quote |

The assessment hands off to the Permit Guide through "Get my quote".

## 2. Goals

1. Show an all-in price range for the client's model right after the yard
   planner, and ask whether it fits their budget.
2. Ask a short "About you" group before the site questions.
3. Fix the demo bugs and apply the agreed question, drawing and planner
   changes (§6, §7).
4. Power: 30A by default, 50A only with a bathroom and/or a kitchenette.
5. End on Your plan as v3 does, without a price, and send the client on to the
   Permit Guide or a call.

## 3. Non-goals and anti-goals

- **No full or itemized price anywhere in the client's view.** The live cost
  line on the card, the breakdown and the end price all go away (Fred,
  2026-12-07). The meeting item "make the itemized breakdown the default" is
  dropped for this reason.
- **Not in this tool** (they belong to the Permit Guide): custom size entry,
  priced extras, the per-customer shipping calculator, and the PandaDoc quote.
- **Financing** (loan, HELOC, leasing) is left out of v4. Neither tool has it,
  and the meeting left it open.
- **Lead and quote automation** (Airtable → Zoho → PandaDoc, the daily lead
  sweep, linking Typeform submissions) is a separate project. v4 changes
  nothing outside this repo and its Airtable submission.
- **Not this repo:** launching Chris's quiz and the in-stock Twelve campaign.
- All of v3 §3 still holds: no permits, sewer vs. septic, HOA or panel-size
  questions, and no door question.
- **Anti-goal:** the range must not read as a quote or a promise. It is a
  ballpark to help the client decide if they're in the right place.

## 4. Constraints

All of v3 §4 still applies (TypeScript, npm, esbuild, Vitest, internal
numbers stay internal, "Mini·O arranges", lead-time phrasing). In addition:

- **Stored state:** the answers change shape, so the storage key moves to
  `minio-assessment-v4`.
- **Price sources:** the range must agree with the quote the client sees
  next, so it is built from the Permit Guide's pricing engine
  (`pricing.js` in https://github.com/fedserrano96-ai/minio-quoting-tool,
  Chris's numbers). Its prebuilt pod prices match the sale column of the
  sheet's "Draft" tab (Fred: "build from the sheet"): Twelve $28,450,
  Sixteen $33,900, Station $61,500. The Draft tab's other Station figure,
  $55,500, is the Station *kit* price, so there's no conflict. The Draft
  tab's cost and margin columns are never copied anywhere.
- **Two repos:** v4 changes this repo and the Permit Guide repo (§13). The
  Permit Guide's own rules apply there (its `CLAUDE.md`): it keeps
  `PG_MODE=test`, Chris's prices and formulas stay unchanged, `npm test`
  runs after any change, and no build step or dependencies are added.
- **The yard planner** is plain JavaScript inside `index.html`. v4 keeps it
  there and keeps its style. Moving it to TypeScript is not part of v4.
- **Release:** one release, through a PR with a Netlify deploy preview
  (Fred chose one release over shipping the fixes first).
- `permitting-engine/` is not touched.

## 5. The new flow

```
Yard planner  →  Price range + budget  →  About you  →  site questions (v3)  →  Your plan  →  Permit Guide / call
   screen 1         new screen               new group     changed (§6)            no price
```

### 5.1 Price range screen

This is a new screen between the yard planner and the first question. It
shows:

- the model the client placed, with its photo
- **one all-in range**, e.g. "Most Sixteen projects land between $39,000 and
  $53,000, delivered and hooked up."
- one plain line saying what's in it (the pod, delivery, a base and a power
  hookup) and that the exact price comes in their quote
- **"Does this fit your budget?"**: Yes / It's a stretch / It's more than I
  planned / Not sure yet

Every answer continues to About you. None blocks. "It's a stretch" and "more
than I planned" add a line to the rep list ("Talk through budget and options,
e.g. a smaller pod"). When the client placed a Sixteen or a Station and
answers "more than I planned", the screen also shows the Twelve's range
underneath with "Switch to the Twelve", which uses the existing model switch.
*(My call: it's the one budget lever this tool can offer without quoting.)*

**How the range is built** *(Fred: "build from the sheet")*. For each model,
nationwide, before the ZIP is known, a small script runs the Permit Guide's
`pricing.js` (prebuilt pod, no extras, one pod) over every ZIP3 it ships to,
for the shed mule and crane delivery results, with its standard site work.

- low and high = the lowest and highest totals across those runs, leaving
  out "to be quoted" ZIPs
- both are rounded to the nearest $1,000
- the script writes the three ranges into this repo as constants, with the
  date and the Permit Guide commit they came from, and a test checks that
  the constants match a fresh run *(My call: the range can never drift from
  the quote without a test failing.)*

Kits, plumbing, extras and permits are left out of the range. The line under
the range says that some yards and setups cost more. *(My call.)*

Rough check for the Sixteen with this repo's own figures: $33,900 + about
$1,000–$8,750 shipping + $3,000–$4,945 gravel pad + $1,500–$5,600 power ≈
$39k–$53k, close to Peter's "Sixteen ~$40–50k". The real figures come from
the script, and Fred reviews all three before launch.

### 5.2 About you

This is a new group, "About you", asked before "Your pod". It has the same
one-question-at-a-time format, with "I'm not sure" where it makes sense.

| # | Question | Answers |
|---|---|---|
| A1 | Who will use it most? | Just me / Me and a partner / Clients or visitors / Family or guests / Not sure yet |
| A2 | When would you like it in place? | As soon as possible / In 1–3 months / In 3–6 months / Later than that / Just exploring |
| A3 | Have you gotten a quote from another company? | Yes / Not yet |
| A4 | What's the one thing we must get right? | Optional free text, with a "Skip" button |

- **A2 replaces both the "urgency" and "lead time" items** from the meeting.
  Lead times (4–9 weeks, plus 2 with a bathroom) fit inside "1–3 months", so
  only "As soon as possible" triggers the timing line: Your plan adds "Our
  build time is about N–M weeks after we receive payment. We'll talk through
  timing on the call." (the `leadTime()` range, or one number when it isn't
  a range). The rep list gets "Timing: client wants it as soon as possible".
  *(My call.)*
- A3 = Yes adds "Has another quote" to the rep list.
- A4's text goes to the rep, not into any rule.
- The planner's existing "What will you use it for?" (office / studio / guest
  / other) stays. A1 asks who, not what for.

## 6. Changes to the site questions

### 6.1 "What will the pod have inside?" (replaces the bathroom question)

Multi-select: Bathroom (half bath) / Bathroom with shower / Kitchenette /
None of these / Not sure. The two bathroom answers can't both be chosen.

- The bathroom answer works exactly as v3's bathroom question did (Water
  step, +2 weeks of lead time, the Twelve-with-shower note).
- **Power (Fred, 2026-12-07):** 30A by default; 50A when the pod has a
  bathroom, a kitchenette, or both. "Not sure" stays at 50A and goes on the
  rep list. *(My call: a 30A hookup that turns out too small is the costlier
  mistake.)* The Power step and the power spec sheet show the amperage.
- The kitchenette changes nothing else (no price, no plumbing line). Its
  details belong to the Permit Guide.

### 6.2 Base: grass or dirt can skip the gravel pad

When the existing-base answer is "none" and the ground is flat, a new
question asks what the spot is now: grass or lawn / dirt / something else.
For grass or dirt, the recommendation is **no gravel pad**. The Base step
then says what the pod sits on instead. The steep-ground rule (raised base)
is unchanged.

### 6.3 Wording and free text

- **"What's the way in like underfoot?"** is reworded. *(Builder drafts, Fred
  reviews. Suggestion: "What's the ground like on the way in?")* The answers
  stay the same.
- **Optional free text:** one "Anything else we should know?" box at the end
  of the "Getting it there" group, with a Skip button. *(My call: one box per
  group is lighter than one per question. The meeting asked for it on the
  access questions.)* The text goes to the rep.

### 6.4 Buttons only at the end

"Get my quote", "Let's talk" and "Save my plan" leave the card and appear
only on Your plan, each still going through the name-and-email step.
"Get my quote" now hands the client to the Permit Guide with their answers
(§13) instead of linking to minioffice.co/quote.

### 6.5 Your plan and the card without a price

- The card keeps the headline, model, method, the change message and the rep
  list. It loses the cost line, the breakdown and the CTAs.
- Your plan keeps the headline, the walk-through, the rep list and the lead
  time. It loses the cost line, the side items and the breakdown.
- The print summary loses the price the same way.
- **The itemized estimate is still computed and sent to Airtable** for the
  rep. It is never shown to the client. *(My call: sales gets a starting
  number for free, and `pricing.ts` stays as it is.)*

### 6.6 Photo or video request

Your plan shows an optional section, above the buttons and not as a pop-up:
"Got a minute? Photos or a short video of the way in and the spot help us
confirm your plan faster." Skipping it changes nothing and it never blocks
the buttons. Its answer is saved with whichever button the client clicks.
*(My call: "Get my quote" and "Let's talk" leave the page right after the
save, so a prompt shown after them would never be seen.)* How the files
reach sales is open item 3.

## 7. Drawings and explainers

- **Overhead clearance drawings:** cleaned up to v3 §7's style (numbered
  callouts, model-specific dimension, brand colours).
- **Power connection options:** an illustrated explainer in the Power step's
  help section showing the two ways to connect from the power sheet: an
  outdoor RV-style outlet plus a cord, or a buried hardwired line.
- **Base options:** a small visual explainer in the base step's help showing
  a gravel pad, a concrete slab, an existing deck and a raised base, plus
  "right on the ground" from §6.2.
- **Kit explainer:** shown only when the recommendation is a kit. It has a
  picture of the kit, the largest piece, and the smallest opening it needs
  to get through (the 3 ft regular door, `KIT_ACCESS_FT`).
- All new drawings are inline SVG in `drawings.ts`, as in v3. Fred reviews
  them.

## 8. Fixes

1. **Pod mismatch bug.** In the demo, the Sixteen was selected and the plan
   said Station. Reading the code turned up no path that swaps the model.
   The likely cause is fix 2: on desktop, the second card is the Station,
   so a click meant for the Sixteen picks the Station. Try to reproduce it
   through "Edit yard", "Switch to" and a reload first. If none of them
   reproduce it, fix 2 closes it. If one does, fix it and add a test that
   fails without the fix.
2. **Pod order.** Both pickers list the pods smallest first: Twelve, Sixteen,
   Station. The phone tabs already do. The desktop sidebar has Twelve,
   Station, Sixteen.
3. **Power spec sheet** (`contractor/power.html`). The amperage comes from
   the link (30A or 50A per §6.1) instead of always saying 50A. The panel
   line "Some homes need a panel upgrade" stays.
4. **Yard planner objects.** Every yard object can be resized by dragging
   (and with width/depth inputs on phones). The pool and patio defaults are
   corrected.

## 9. The yard planner: house and property shape

- **House:** a new "House" object, placed by default along the top edge of
  the yard, drawn distinctly from the yard items. It can be dragged and
  resized like the other objects. The clearance rule counts it like any
  other object.
- **Property shape:** two shapes, a rectangle (today) and an L-shape. The
  L-shape is the rectangle with a notch cut from one corner: the client
  picks the corner, and sets the notch's width and depth (default: half the
  yard each way) with inputs and by dragging. The overall width and depth
  inputs stay. *(My call: a free-draw outline is much more work in the
  planner's code and harder on a phone. A "corner lot" is still a rectangle,
  so it isn't a separate shape.)* The clearance rule uses the shape's edges
  instead of the rectangle's, in both copies (`minClearance` in `rules.ts`
  and the planner's own check in `index.html`). The house and the pod stay
  inside the lot shape.
- The snapshot carries the house and the shape, so the planner restores them
  and Airtable gets them.

## 10. Lead capture and Airtable

As v3 §8, plus:

- `Answers` (readable text) gains: the budget answer, A1–A4, what's inside,
  the base surface, the free-text box and the photo answer.
- `To Check` gains the new rep-list lines (§5.1, §5.2, §6.1).
- `Assessment Version` becomes `v4`.
- **No new Airtable fields.** *(My call: launching needs no table changes,
  and the automation project can add structured fields when it maps
  Airtable to Zoho.)*

## 11. Open items (need an answer from sales or ops)

1. *(Settled: $55,500 is the Station kit, $61,500 the prebuilt. See §4.)*
2. **30A connection hardware:** what inlet and cord go with a 30A pod? Today's
   sheet names the 50A twist-lock inlet (SS2-50R) and a NEMA 14-50P cord.
   The 30A version of the sheet can't name parts until ops confirms them.
3. **Photos and video:** where should they go? Options: upload into the
   Airtable record (needs a file-size limit and a storage step), or a
   "text or email them to us" line with sales' number and address.
4. **Grass or dirt base:** what does the pod sit on instead of a gravel pad
   (e.g. leveling blocks), and does that cost anything?
5. **Kit explainer:** the largest kit piece's size, and a kit photo.
6. **Pool and patio defaults:** which sizes are right? *(If not answered:
   pool 15 × 30 ft, patio 12 × 12 ft.)*
7. v3 open items 3–4 still stand (shed mule limits, the v2 launch items).

## 12. Left to the builder

- All copy for the new screen, the new questions, help text, rep-list lines
  and the photo prompt, from the facts here. Fred reviews every string.
- The drawings, within §7.
- The price range screen's layout, matching the look of the planner and the
  card.
- Tests: the range for every model (low, high, rounding, match with a fresh
  `pricing.js` run), the handoff link for every answer mapping in §13, the
  30A/50A rule for every "inside" combination, the grass/dirt base rule, the
  A2 timing line, the rep-list additions, the mismatch bug, and that no
  client-facing view shows a price other than the range.

## 13. Handoff to the Permit Guide

Fred chose a handoff with prefill (2026-12-07) and owns the Permit Guide repo
(https://github.com/fedserrano96-ai/minio-quoting-tool), so both sides are
built in v4.

**Goal:** the client never feels they started a second quiz. Nothing they
already answered is asked again, the Permit Guide opens with "Picking up
where you left off", and the lead is safe in Airtable before they leave.

### 13.1 What the client gets for finishing the assessment

1. **Your plan** on screen (v3, without the price).
2. **Their plan by email** the moment they give their email through any
   button: the headline, the steps with who does each, the spec sheet links,
   the lead time and a "Continue to your quote" link that reopens the
   handoff (§13.3). *(My call: it gives them something to keep and forward
   to their electrician, and a way back if they drop off.)* It's sent through
   Zoho (open item 8, settled).
3. **A one-click next step**: "Get my quote" (primary
   unless the rep list leads, as in v3) or "Let's talk".

### 13.2 Order of events on "Get my quote"

1. Name and email (as today), then the Airtable save. The lead is now safe.
2. The browser opens the Permit Guide with the handoff link (§13.3), in the
   same tab.
3. The Permit Guide reads the link, fills in what it knows, and starts at
   the first question it still needs.

### 13.3 The handoff link

`https://minio-permit-guide.vercel.app/?from=readiness&rid=<Airtable record id>&...answers`

- **No name, email or phone in the link.** The Permit Guide gets them
  server-side: a new small endpoint (e.g. `GET /api/handoff?rid=…`) reads the
  Airtable record and returns only the first name and email, to prefill the
  "Send my quote" form. It needs an Airtable token in the Permit Guide's
  Vercel env vars. *(My call.)*
- `rid` also goes into the Zoho lead note that `/api/quote` writes, so sales
  sees both tools' answers on one lead.
- The answers carried, and what the Permit Guide does with each:

| Assessment | Link value | Permit Guide |
|---|---|---|
| Model (after any switch) | `model=Twelve\|Sixteen\|Station Pod` | Skips "Which pod?" (shows it as chosen, changeable) |
| ZIP | `zip=` | Skips the ZIP screen |
| What's inside | `extras=1/2 bath,3/4 bath,Kitchenette` | Pre-ticks those extras; the extras screen still shows (AC, solar etc.) |
| Path width, truck access | `clearance=yes\|no` | Skips "Enough room to get it through?" |
| Tight turn | `turns=yes\|no` | Skips "Any tight 90° turns?" |
| Power lines | `power=yes\|no` | Skips the power lines question |
| Street distance | `distance=yes\|no` | Skips "More than 150 ft from the street?" |

- An answer the client gave as "I'm not sure", or a question the assessment
  didn't ask (branching), is left out of the link, so the Permit Guide asks
  it as it does today.
- The Permit Guide keeps its own questions the assessment never asks: how
  to handle permits, HOA, quantity, custom size, extras, lot size and the
  permit check.
- A link with bad or unknown values is ignored value by value. The Permit
  Guide never fails because of the link.

### 13.4 Making it feel like one process

- The Permit Guide's header shows "Step 2 of 2: Design and price your pod"
  when `from=readiness` is present, and a "Picking up where you left off"
  line with the model, ZIP and delivery method.
- Both tools already share the look (the Permit Guide's styles were borrowed
  from the Site Readiness Assessment). Copy in both is checked so the same
  things have the same names.

### 13.5 Shared names for later

The link's field names and values are the start of a shared vocabulary for
Peter's combined quiz. They're written down once, in a short
`docs/handoff-fields.md` in both repos.

## 14. Open items added by the handoff

8. *(Settled, Fred 2026-12-07: **Zoho**.)* On every save, the assessment's
   submit function also finds or creates the Zoho lead by email, reusing the
   Permit Guide's Zoho client (`api/_lib/zoho.js`) and its owner rule (test:
   Fred; live: Matt West, Lindsay East by closest factory). It adds a note
   with the readable answers and the rep list. On the first save it sends
   the plan email (§13.1) from that lead, so it comes from a Mini·O address
   and is logged on the lead. If the client later asks for a quote, the
   Permit Guide finds the same lead by email, so there's no duplicate.
   - **To confirm in planning:** that Zoho CRM's API can send an email
     from a lead record, and which extra scope the refresh token needs. If
     it can't, the fallback is a Zoho workflow rule that sends a template
     when an assessment lead is created, with the plan in a few custom lead
     fields.
   - **Test mode** works as in the Permit Guide: until Fred switches to
     live, Zoho leads go to Fred, are tagged Test, and emails only go to
     @minioffice.co addresses.
   - A Zoho failure doesn't lose the lead: the Airtable save stays first
     and its result decides success. A Zoho error is recorded in the
     Airtable record and shown in the function log. It is not hidden.
   - Airtable is unchanged and still gets every submission.
9. *(Settled, Fred 2026-12-07: **delivery is unchanged** by a bathroom or
   kitchenette.)* Today the Permit Guide's permit check sends any pod that
   keeps plumbing on the permitted path straight to "kit, assembled on site"
   (result R0, in `app.js` at `check-next`). v4 changes that branch: with
   plumbing kept, the client still goes through the delivery questions (or
   their prefilled answers) and lands on the same result a pod without
   plumbing would (shed mule, crane or trailer). The permit lines stay as
   they are. Only the flow in `app.js` changes, not `pricing.js`'s numbers
   or formulas. Expected quote totals for plumbing cases move (prebuilt
   instead of kit pricing, and the existing "Interior finish after
   inspection" line applies). `tests/scenarios.json` is recaptured, and the
   commit message says so. The ">200 sq ft" branch is not changed.

## 15. Move hosting from Netlify to Vercel

Fred, 2026-12-07: the assessment moves to Vercel, where the Permit Guide
already lives (Vercel team "MiniOffice Projects").

- `netlify/functions/submit.ts` and `geocode.js` become Vercel functions
  under `api/`. Their behaviour doesn't change. `SUBMIT_URL` in `app.ts`
  points at the new path.
- `netlify.toml` is replaced by `vercel.json` (build command, output, the
  `X-Frame-Options` and `X-Content-Type-Options` headers), plus a
  `.vercelignore` that keeps the internal material out of the deploy, as the
  Netlify build command does today (`permitting-engine/research`, docs,
  tests, specs).
- The Airtable env vars move to the new Vercel project.
- **The old address keeps working:** readinesstestminio.netlify.app
  redirects to the new Vercel address (a one-line Netlify redirect), so
  existing links and bookmarks don't break. The Netlify site is retired
  only once Fred confirms nothing links to it.
- Pull requests get Vercel preview URLs, which replace Netlify deploy
  previews in the launch check.
- The move is the first task of the v4 build, done and checked on a preview
  before the feature work starts. *(My call: if something breaks, it's
  clearly the hosting and not v4.)*
