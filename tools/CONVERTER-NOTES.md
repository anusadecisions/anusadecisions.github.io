# Minutes converter: field test and improvements

**Tested on:** 17 Nov 2026, against all seven 2026 SRC minutes PDFs.

**How it's scored:** `npm run test:converter -- <folder>` answers every review
question with its first (recommended) choice and compares the export with
`data/`, field by field (774 fields across 7 meetings).

| | Fields identical to `data/` |
|---|---|
| Before | 615 / 774 (79%) |
| After | 746 / 774 (96%) |

All 28 remaining differences are in SRC 1–4. Most come from `data/` itself:
hand edits the PDF doesn't support, or small slips in `data/`. Both are listed
below. SRC 5–7 match exactly, but those drafts were themselves made with the
converter, so that's a consistency check rather than an independent one.

## Amendments

Before, the converter detected no amendments at all, and the text it exported
was the motion as moved, not as passed. Now:

- **Headings found.** "Foreshadowed / Proposed amendment to Motion X #N",
  "Amendment to Motion X - #N" and "Amendment from floor to motion X - #N".
- **Mover and seconder** read from the amendment block.
- **Outcome read from the debate, sentence by sentence.** It understands:
  - "Amendment passes", "Vote on amendment fails";
  - "taken as friendly", "becomes the substantive" (where "not taken as
    friendly" isn't an outcome);
  - outcomes that refer to an amendment by number later on: "Amendment 2 is
    friendly …", "Amendment 1 fails";
  - "Both amendments taken as friendly".

  Speeches ("Against (Katie): …") are ignored.
- **Instructions applied automatically**, with a word-level preview to accept:

  | Instruction | Example |
  |---|---|
  | Strike and replace an item | "Strike action item 5 and replace with “…”" |
  | Reword an item or sub-item | "Amend action point 6 to read …", "Amend action point 6(a) to read …" |
  | Add an item at the end | "Add action point 4 that reads “…”" |
  | Insert between two words | "Add “, Bruce Pan, …,” between “Ellwood” and “and”" |
  | Remove the last item | "Remove the last action point" |
  | Replace a term throughout | "Replace all instances/uses of “A” (, “B”) with “C”" (title only when the instruction mentions it; preamble only when it names only the preamble) |
  | Replace one passage | "Replace in the preamble, “A” with “B”" (nested quotes allowed) |
  | Add a note to the preamble | "Add to the preamble, after the content warning, “…”" |

  Targeted edits are applied before global replacements, so a "replace all"
  can't consume the words a later instruction quotes.
- **Hand edits.** Anything else ("Strike all and replace with as below",
  inserting mid-list, which would need renumbering) is shown to the reviewer to
  apply by hand.
- **Amendments printed under the wrong motion.** In a bloc debate an amendment
  can appear under a different motion from the one it amends ("to Motion 6.3"
  printed under 6.11). If its instructions fit the named motion, it's moved
  there.

Across SRC 1–7, every amendment's outcome is now read correctly. Every passed
amendment applies automatically except one: SRC 1 7.8's "strike all and
replace". Two applied amendments still differ from `data/`, because `data/`
smoothed the literal result:

- SRC 1 7.5 reads "women people" where `data/` has "women".
- SRC 2 7.4: `data/` adds a full stop that isn't in the minutes.

## Questions instead of guesses

Anything uncertain becomes a question on the motion's card. Export is blocked
until every question has an answer, and a changed answer undoes its edit. The
questions are:

- **No outcome recorded.** For example SRC 1 7.3: "Did it pass?"
- **An amendment to apply,** with the preview, or to apply by hand.
- **An amendment whose outcome is unclear,** or contradicted in the minutes.
- **A mover or seconder given only as a first name** ("Liv", "Carter"),
  offering the full names found in the minutes or confirmed in earlier
  conversions.
- **A content warning that runs on** into a definition, offering to move the
  rest to the preamble.
- **Lines printed under the motion that landed in no field.** Procedural notes
  such as "cedes the chair" and conflicts of interest are ignored.
- **The minutes URL.** The converter searches ANUSA's WordPress media
  library and offers the published PDF's URL. If the minutes aren't up yet, it
  says so and asks you to hold off publishing.
- **A meeting close time that wasn't found.**

## Parsing fixes

- State is reset between PDFs. Loading a second file used to append to the
  first.
- Content warnings above "Preamble" (CW:, TW:, Trigger warning:, Content
  Warning:) were dropped. They're now put in `contentWarning`, in the
  register's style.
- Titles that wrap onto a third line are no longer cut off.
- Lead-in lines before the action list ("The ANUSA SRC:", "The ANUSA SRC
  resolves:", "In the Financial Policy Appendix 1: …") are kept.
- Subheadings in action lists (**Overarching**, **Action Points — …**) are
  kept and set in bold.
- Outcomes are detected for blocs ("Blocced motions pass", "Motions en bloc
  pass (6.2 and 6.6)") and for a bare "Passes." or "Passed.". A bare one is
  ignored when it belongs to a procedural motion.
- Bloc ranges are expanded ("6.14-6.16" includes 6.15), and "Bloc …"
  separator lines no longer leak into the motion text.
- Combined headings ("Motion 7.3: … & Motion 7.4: … & Motion 7.5: …") are
  split at each Preamble, with the right page for each motion.
- Paragraph breaks are detected where the previous line finishes a sentence
  short of the margin. These Google Docs PDFs have no gap between paragraphs,
  and none across page breaks.
- Links whose text wraps across lines are merged back into one link, including
  a URL whose last characters wrapped onto the next line.
- "-" bullet lists and the clubs table become markdown lists.
- The close time is read from "Meeting closes at …" as well as "closed at",
  and a close time with no am/pm after a pm start is read as pm.

## Remaining differences that are the converter's

- **Hyperlinks the PDF doesn't have.** SRC 4 6.7 and 6.8 link text that the
  PDF prints as plain text. Only the `.docx` has those links.
- **Names the minutes never give in full.** For example "Katie" in SRC 2 and
  "Liv" in SRC 3–4. These are asked about. Names confirmed at export are
  remembered in that browser for next time.
- **SRC 3 7.10's "●" bullets.** They become a `-` list, where `data/` kept the
  "●" characters as text.

## Problems in `data/` found along the way

These are in addition to the three already raised (SRC 1 7.3's outcome, SRC 4
6.5's link text, SRC 3 7.5's note):

- **SRC 3 7.1:** the preamble's numbered list ("…the ANU: 1. During the tender
  process…") lost its numbers.
- **SRC 4 6.9:** the em dashes in the subheadings are hyphens in the minutes.
- **SRC 1 7.11:** the preamble is missing a paragraph break after
  "…cannot be overstated."
- **SRC 1 7.2, SRC 2 7.7 and SRC 2 7.8:** stray spaces inside or next to the
  link brackets.

## Not done

- **Reading the `.docx`.** It would bring back the hyperlinks.
- **Inserting or removing items mid-list.** That needs renumbering and is left
  to the reviewer.
