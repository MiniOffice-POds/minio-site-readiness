# Handoff fields: Site Readiness Assessment to Permit Guide

The "Get my quote" button opens the Permit Guide in the same tab, after the Airtable save:

`https://minio-permit-guide.vercel.app/?from=readiness&rid=<Airtable record id>&...answers`

Built by `handoffAnswers()` (the answers) and `handoffUrl()` (the link) in `src/assessment/core/handoff.ts`. This file is the contract; a copy lives in the Permit Guide repo.

## Rules

- **No name, email or phone in the link, ever.** The Permit Guide reads the first name and email from the Airtable record using `rid`.
- An answer the client gave as "I'm not sure", or a question the assessment didn't ask, is left out. The Permit Guide then asks it as it does today.
- A key is only sent when the matching question was shown for the client's answers. An old answer to a question that is no longer asked is ignored.
- **Unknown keys and values are ignored**, value by value. The Permit Guide must never fail because of the link.

## Fields

| Key | Values | Always sent | Meaning in the Permit Guide |
|---|---|---|---|
| `from` | `readiness` | yes | Shows "Step 2 of 2" and "Picking up where you left off" |
| `rid` | Airtable record id (`rec` plus 14 characters) | yes | Prefills first name and email server-side; goes into the Zoho lead note |
| `model` | `Twelve`, `Sixteen`, `Station Pod` | yes | Skips "Which pod?" (shown as chosen, changeable). Follows any model switch made in the assessment |
| `qty` | `1` to `10` | always sent, 1 to 10 | Sets the number of pods and skips the quantity screen |
| `zip` | ZIP or postal code as typed, trimmed | when known | Skips the ZIP screen |
| `extras` | comma list of `1/2 bath`, `3/4 bath`, `Kitchenette` (in that order) | when the client ticked any | Pre-ticks those extras; the extras screen still shows |
| `clearance` | `yes`, `no` | see below | Skips "Enough room to get it through?" |
| `turns` | `yes`, `no` | see below | Skips "Any tight 90° turns?" |
| `power` | `yes`, `no` | when answered yes or no | Skips the power lines question |
| `distance` | `yes`, `no` | when answered | Skips "More than 150 ft from the street?" |
| `base` | `existing`, `ground` | only for those two | Pre-answers the Permit Guide base question: an existing base, or level ground. Any other base sends nothing |

Assessment inside answers map to `extras`: half bath is `1/2 bath`, bath with shower is `3/4 bath`, kitchenette is `Kitchenette`. "None of these" and "Not sure" send nothing.

### clearance

- `yes` when a truck can drive up to the spot, or when the path is wide (or a narrow path the client can take out: a fence or something else) and the overhead is clear.
- `no` when the path is narrow and can't be taken out, or when something other than branches is overhead.
- Left out for anything else: "not sure", a question not asked, or branches overhead.

### turns

- `yes` for a tight turn that can't be taken out.
- `no` for no turn or a roomy turn.
- Left out for "not sure", a tight turn the client can take out, or a question not asked.

### power

`yes` or `no` from the power lines question. Left out for "not sure" or when it wasn't asked.

### distance

`yes` for more than 150 ft from the street. `no` for up to 100 ft or 100 to 150 ft. Left out for "not sure" or when it wasn't asked.

## Open items for Fred

1. **Overhead clearance for branches.** The Permit Guide's clearance question asks for 13 ft overhead for every model (`app.js`, `clearance-note`). This repo's `MODELS` says 12 ft for the Twelve and the Sixteen (13 ft for the Station). So "branches overhead" is never sent as `clearance=yes`: the assessment's answer could be true for 12 ft and false for 13 ft. Decide whether the two tools should use the same number.
2. **No record id.** If the client presses "Continue without saving" after the first save fails, there is no record id. The assessment then opens the plain Permit Guide address with no `from` or `rid`, and the Permit Guide asks everything.
