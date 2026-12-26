# HOMEBASE: product refinement and visual redesign

The work continues inside the existing Android app. Nothing is rebuilt, no sign-in, database, payments, Passport or AI are added, and the example data stays on the device.

## What I found in the current app

- Only admins can create a responsibility (the "New responsibility" button and the rule behind it are both admin-only).
- Only admins can add to the agreement, and each addition changes it straight away. No proposals, no kept history of earlier versions.
- Responsibilities are single dated tasks. There is no repeating template.
- Offers have a title and an optional reward, but no description, deadline, renegotiation or disputed state.
- Promises know three states: open, kept, overdue.
- Admins can clear a household's whole activity history, which contradicts "admins must not rewrite historical records".
- The look is built on a green "front door" band, a clay tile and cards.

## Part A: visual redesign

**Colour and shape**
- Replace every colour token with your palette, in the one central place the app already reads colours from. No colour is written into a screen.
- Coral appears only on human moments: appreciation hearts, thank-yous, "waiting for you" markers.
- Two contrast adjustments, keeping your hex values as the base: secondary text #718096 is used at 15pt and above (a slightly deeper tone for smaller labels), and coral and warning are never used as text on white, only as marks beside dark text.
- A matching dark appearance derived from the same navy family, since the app follows the phone's light/dark setting.
- Corners tightened (buttons 10, panels 14), buttons become rounded rectangles instead of pills, shadows reduced to hairline borders.
- Structure from type, spacing and dividers: sections sit directly on the page; a panel is used only where something is one object (an offer, a proposal).
- The existing display font (Gabarito) stays for headings and numerals. No new dependencies.
- App icon and the Home photo are redone in the new palette.

**Screens**
- **Today**: editorial header (date, house name and number, one sentence about the day in ink navy type, no colour band). Then "Yours today", "Waiting for your answer" (suggested responsibilities, proposals, offer confirmations), "Your promises", "Around the house", and one small appreciation line. No statistics or meters.
- **Responsibilities**: week strip with clear selected day and a dot for days with something due; rows show the person, a repeat mark with its rhythm ("Every Tue and Fri"), and status; finished rows fade back with a quiet tick; "Suggested" rows show Accept / Not now for the person asked.
- **Offers**: each offer reads as a small agreement: task, "In return", "By" date, and the two people with what each owes. Distinct treatments for Open, Accepted, Task done, Reward outstanding, Settled, Renegotiating, Disputed. Accepting opens a short confirmation that restates the terms.
- **Agreement**: numbered clauses as readable text, version and who has approved at the top, "Proposals" above the clauses, and a "Previous versions" screen.
- **Home**: household header, members with availability, recent activity and appreciation, then settings.
- **Member profile, household list, settings, add sheet, empty states**: restyled to match.

## Part B: behaviour

1. **Responsibilities for every adult.** Any active member can add one. For yourself it is agreed at once. For someone else it is a suggestion that they accept or decline; until accepted it is not on their list and cannot be ticked. You can ask to hand over or move your own; a hand-over needs the other person's acceptance.
2. **Repeating responsibilities.** A reusable template (daily, weekly, chosen weekdays, every N days or weeks) kept separately from the dated tasks it produces. Tasks are produced by one rule keyed on template and day, so reopening the app or a new day can never create a duplicate. Finished tasks stay in history even if the template ends.
3. **Availability.** Each member can set Limited / Usual / More for the household, plus a temporary change with an end date. No reason field of any kind. Shown beside names when choosing who to suggest. Never totalled, compared or ranked.
4. **Agreement proposals.** Any member proposes a new clause or a change to one. Others approve or reject. When approved, a new version is created, the previous version is kept in full, and every approval and rejection is retained. Admins lose direct editing. A note states it is a shared understanding, not a legal contract.
5. **Offers.** Add description, optional deadline, and dates for acceptance, task completion, reward delivery and receipt. After acceptance the terms are locked. Either party can ask to renegotiate; new terms apply only when the other agrees. The recipient can answer "Received" or "Not received"; "Not received" or a refused renegotiation leads to Disputed, which both can resolve together.
6. **Promises.** States: Open, Kept, Overdue, Renegotiation requested, Renegotiated, Missed, Disputed. Neutral wording, shown as plain history, no labels on a person and no totals of misses.
7. **Permissions.** Admin and Member remain, several admins allowed. Admins: membership, name, number, invite code. Admins cannot edit finished records, accepted offers or the agreement. "Clear this household's activity" is removed; "Restore example data" remains as a device-level demo tool.

## Decisions I will make unless you say otherwise

- **Approving a proposal:** every other active member must approve (works for a couple and a flat-share). One rejection closes it; the proposer can submit a revised one. Alternative: majority.
- **Offer acceptance, promises and responsibilities** keep their current navigation: the five tabs and the single add sheet stay.

## Technical details

Data model (`expo/lib/homebase/types.ts`), state version 1 to 2, storage key bumped so the new examples load:
- `Template { id, householdId, title, symbol, assigneeId, proposedBy, status: proposed|agreed|declined|ended, repeat: {kind: daily|weekly|weekdays|interval, weekdays?, every?, unit?}, startDay, endDay? }`
- `Task` gains `templateId?`, `proposedBy`, `status: proposed|agreed|declined`, `change?: {kind: handover|move, toId?, day?, requestedAt}`
- `Membership` gains `availability?`, `adjustment?: {level, until}`
- `Proposal { id, householdId, fromId, kind: add|change, clauseId?, title, body, createdAt, votes[{userId, approve, at}], status: open|approved|rejected|withdrawn, resultVersion? }`
- `Agreement` gains `history[{version, clauses, adoptedAt, proposalId?, signatures}]`
- `Offer` gains `description?`, `deadline?`, `takenAt?`, `renegotiation?: {byId, title, reward, deadline, at}`, `receiptRefusedAt?`, `disputedAt?`, `resolvedAt?`
- `Commitment` gains `renegotiation?: {due, at}`, `renegotiatedAt?`, `missedAt?`, `disputedAt?`

Files:
- Rules: `logic.ts` (new: `proposeTask`, `answerTask`, `requestTaskChange`, `answerTaskChange`, `proposeTemplate`, `answerTemplate`, `endTemplate`, `occursOn`, `materialise`, `setAvailability`, `proposeClause`, `voteProposal`, `withdrawProposal`, offer renegotiation/dispute functions, commitment state functions; removed: admin gates on `addTask`/`addClause`, `clearActivity`). `store.ts` calls `materialise` on load and on day change only. `seed.ts`, `hooks.ts`, `format.ts` updated.
- Tokens: `global.css`, `lib/theme.ts`, `lib/radius.ts`, `tailwind.config.ts`.
- Shared parts: `components/hb/ui.tsx` (page header, status mark, person line, section rule; the tile/door pieces replaced), `components/ui/Button.tsx`, `Card.tsx`, `components/native/EmptyState*.tsx`, `floating-tab-bar.web.tsx`.
- Screens: all five tab screens, `member/[id].tsx`, `admin.tsx`, `households.tsx`, `add.tsx` (new kinds: repeat options, suggest who, proposal, offer description/deadline, renegotiate, availability). New: `agreement/history.tsx`, `agreement/proposal/[id].tsx`, `offers/[id].tsx`.
- `assets/icon.png`, `assets/door.jpg`; `AGENTS.md` rule for templates vs instances.

Tests (`logic.test.ts`, updated and extended):
- a non-admin member creates a personal responsibility, and suggests one to another member, who must accept
- a recurring template for someone else produces nothing until they accept
- generating twice for the same day, and across reopen and a new day, yields no duplicates; history survives ending a template
- any member proposes; approval by all others creates a new version; the old version and votes are retained; an admin cannot edit directly; the proposer's own vote does not count twice
- offer: locked terms, mutual renegotiation, delivery then receipt, "not received" leads to disputed, admin cannot alter an accepted offer
- all seven promise states
- availability stores no free text and produces no ranking
- household isolation, role changes, last admin, leaving, rejoining and switching households still hold; an admin cannot change finished records

Checks before finishing: unit tests, type check, lint, then every screen and flow driven in Quick view at phone size in light and dark, including switching households.
