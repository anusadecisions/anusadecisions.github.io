# Minutes converter: field test and improvements

**Tested on:** 17 Nov 2026, against all seven 2026 SRC minutes PDFs.

**How it's scored:** `npm run test:converter -- <folder>` answers every review
question with its first (recommended) choice and compares the export with
`data/`, field by field (774 fields across 7 meetings).

| | Fields identical to `data/` |
|---|---|
| Before | 615 / 774 (79%) |
| After | 746 / 774 (96%) |
| After the amendment work of 18 Nov | 748 / 774 (97%) |

All 26 remaining differences are in SRC 1–4. Most come from `data/` itself:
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
- **Applied without asking** when the amendment clearly passed (or was taken
  as friendly) and every instruction applies cleanly. The change is listed
  under "Applied for you" with a word-level preview and an Undo, which turns it
  back into a question. The converter still asks first when the outcome is
  missing or contradicted, or when applying it renumbers other points.
- **Instructions it can apply:**

  | Instruction | Example |
  |---|---|
  | Strike and replace an item | "Strike action item 5 and replace with “…”" |
  | Reword an item or sub-item | "Amend action point 6 to read …", "Amend action point 6(a) to read …" |
  | Add an item at the end | "Add action point 4 that reads “…”" |
  | Insert between two words | "Add “, Bruce Pan, …,” between “Ellwood” and “and”" |
  | Remove the last item | "Remove the last action point" |
  | Add or remove an item mid-list | "Add action point 2 that reads “…”", "Strike action point 3": later points are renumbered, and the reviewer is asked to confirm |
  | Replace the whole motion | "Strike all and replace with as below": the replacement printed after the Mover line becomes the preamble and text |
  | Replace a term throughout | "Replace all instances/uses of “A” (, “B”) with “C”" (title only when the instruction mentions it; preamble only when it names only the preamble) |
  | Replace one passage | "Replace in the preamble, “A” with “B”" (nested quotes allowed) |
  | Add a note to the preamble | "Add to the preamble, after the content warning, “…”" |

  Targeted edits are applied before global replacements, so a "replace all"
  can't consume the words a later instruction quotes.
- **A note on the content-warning line.** "Replace in the preamble, “A” with
  “B”" where A is printed on the warning line: A leaves the warning and B
  becomes a note at the top of the preamble.
- **Hand edits.** For a wording it doesn't know, the question holds the
  preamble and motion text to edit in place. If only some instructions apply,
  those are applied and the reviewer is asked to finish the rest.
- **Where an amendment's text ends.** At its Mover line, or, when none is
  printed (a friendly amendment), at its outcome or the first speech, so the
  debate that follows is no longer read as part of the amendment.
- **Amendments printed under the wrong motion.** In a bloc debate an amendment
  can appear under a different motion from the one it amends ("to Motion 6.3"
  printed under 6.11). If its instructions fit the named motion and not the
  one it is printed under, it's moved there. If they fit both (SRC 1 7.8's
  whole replacement, headed "to Motion 7.9"), the heading is taken as the slip.

Across SRC 1–7, every amendment's outcome is read correctly and every passed
amendment applies automatically. Two applied amendments still differ from
`data/`, because `data/` smoothed the literal result:

- SRC 1 7.5 reads "women people" where `data/` has "women".
- SRC 2 7.4: `data/` adds a full stop that isn't in the minutes.

## Questions instead of guesses

Anything uncertain becomes a question. All of them sit in one list at the top
of the Review step, in the order of the minutes, each with the lines it is
about, links to the page and the motion, and buttons that do what they say.
Where an answer needs typing (a name, a link, a closing time) the box is in
the question. Answering moves on to the next open question. Export is blocked
until every question has an answer, and a changed answer undoes its edit. Over
SRC 1–7 the reviewer is asked 14 questions, down from 24, because clear
amendments no longer ask (plus the minutes link, once per meeting). The
questions are:

- **No outcome recorded.** For example SRC 1 7.3: "Did it pass?"
- **An amendment whose outcome is unclear,** or contradicted in the minutes.
- **An amendment that needs a hand:** one that renumbers points, or whose
  wording isn't known.
- **A mover or seconder given only as a first name** ("Liv", "Carter"),
  offering the full names found in the minutes or confirmed in earlier
  conversions.
- **A content warning that runs on** into a definition, offering to move the
  rest to the preamble.
- **Lines printed under the motion that landed in no field,** with buttons to
  add them to the preamble or the motion text, or leave them out. Procedural
  notes such as "cedes the chair" and conflicts of interest are ignored.
- **The minutes URL.** The converter searches ANUSA's WordPress media
  library and offers the published PDF's URL, with its upload date. A file
  whose name gives a year must give the meeting's year. A file whose name
  gives none ("ANUSA-SRC-3-Minutes.pdf") must have been uploaded after the
  meeting and within about 11 months, so last year's SRC 7 uploaded in
  January isn't offered for this year's. If the minutes aren't up yet, it says
  so; the link can be added to `_meeting.js` later. The lookup runs again when
  the meeting's name or date is corrected, and a link already accepted is
  dropped if its file name gives a different SRC number or year.
- **A gap in the numbering.** When there's a Motion 5.1 and a 5.3 but no
  heading for 5.2, it asks whether 5.2 is in the minutes. A heading typed
  differently ("Motion 5.2 Title", "Motion 5.2a: …") isn't recognised, and
  this is what stops its motion being left out without a word.
- **"Passes as amended" with no amendment found.** The amendment's heading
  wasn't recognised, so the text may be the original wording. The question
  holds the text boxes to correct it.
- **A heading from another year.** When the heading's year and the meeting's
  date disagree, it asks which is right. When the heading can't be read as
  "SRC n, yyyy", it asks for the name.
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
  remembered in that browser for later meetings of the same year only, since
  the council changes every year; names found in the minutes are offered
  first. (A list saved before this change counts as 2026.)
- **SRC 3 7.10's "●" bullets.** They become a `-` list, where `data/` kept the
  "●" characters as text.

## Problems in `data/` found along the way

These are in addition to the three already raised (SRC 1 7.3's outcome, SRC 4
6.5's link text, SRC 3 7.5's note):

- **SRC 3 7.1:** the preamble's numbered list ("…the ANU: 1. During the tender
  process…") lost its numbers.
- **SRC 4 6.9:** the em dashes in the subheadings are hyphens in the minutes
  (since fixed in `data/`).
- **SRC 1 7.11:** the preamble is missing a paragraph break after
  "…cannot be overstated."
- **SRC 1 7.2, SRC 2 7.7 and SRC 2 7.8:** stray spaces inside or next to the
  link brackets.

## What the converter is strict about

A second audit in December 2026 found ways unusual minutes could go wrong
without a question. These rules came from it; change them with care.

- **An outcome is a line of its own.** "Motion passes." counts only when the
  line starts with a capital and doesn't run on from a full-width line above,
  so a speech that wraps to "motion passes, ANUSA will be able to…" doesn't.
  The search stops at the next "Item N:" or "Meeting closed", so a report
  attached after the last motion can't supply an outcome.
- **A speech runs to the end of its paragraph.** "If this amendment passes we
  save…" in the third sentence of a speech is not the amendment's outcome.
  Inside a speech only a whole sentence that is nothing but the verdict counts
  ("Amendment passes.").
- **"TW" and "CW" count only as words of their own,** in any case. "Two weeks
  ago…" and "CWA members…" are preamble.
- **An empty "Mover:" or "Seconder:" stays empty** and is asked about. It
  doesn't take the next line as the name.
- **A heading is "Motion 5.1" then a colon or a dash** (hyphen, en or em).
  Anything else is caught by the numbering-gap question. "Motion: Title" with
  no number is an Other Business motion (`OB.1`), unless the numbered motion
  above it hasn't begun its text yet (no numbered point, "Motion" marker,
  mover, verdict or next agenda item), where it is the label of that motion's
  text.
- **An outcome that names a motion is that motion's.** "Motion 5.2 was
  withdrawn." printed under Motion 5.1 says nothing about 5.1. A line that
  names motions counts only as a bare verdict ("Motion 5.3 passes. Motion 5.4
  fails."), sentence by sentence.
- **Only a heading that says "foreshadowed procedural motion" is skipped.**
- **A failed procedural to move motions en bloc makes no bloc,** and a bloc
  left with one exported motion is dropped at export.
- **Amendment headings** may be "Amendment to Motion 5.1 #1", "Amendment 1 to
  Motion 5.1", "Friendly amendment to Motion 5.1" or "Amendment #1", with or
  without a colon. A bare "Amendment #1" is a heading only the first time the
  minutes use that number.
- **"Add … between … and … in point 2"** looks in point 2 only, and a "$" in
  the new words is kept as typed.
- **Lists nest four deep.** "v." after "iv." and "x." after "ix." are roman
  numerals; "1." under a roman point is a fourth level; a wrapped line that
  happens to start with a number ("2027. This will…") stays in its sentence,
  but a slip in the numbering (1, 2, 4) is still a list. A number straight
  after a subheading is a main item.
- **Export checks what GitHub's check would refuse:** an empty title, text,
  mover or seconder, a missing page number, and a name whose year isn't the
  date's.

## Known parsing gaps

Found by the independent audits in November and December 2026, and not fixed:

- **SRC 1 7.6:** a paragraph break across pages 16–17 is missed. The line ends
  at 87% of the margin and the paragraph test needs a line shorter than 85%.
  Raising the test to 88% fixes it, but by 90% a false break appears in SRC 3
  7.4, so any value that fixes this one is fitted to these minutes. Left at
  85%.
- **A wrapped line that starts with a small number** ("…for the whole of
  Semester / 2. Further funding…") becomes a new point. A list with a slip in
  its numbering (1, 2, 2, 3) looks the same, so neither can be told apart
  from the text alone.

Both are caught by reading the motion against the minutes before exporting,
which the guide asks for.

Closed since: SRC 1 7.1 (a policy quoted in a new paragraph inside a point)
and SRC 4 6.9 (a line of its own between two sub-points, "with the purpose
of"). A new paragraph inside a point keeps its line break, and so does a line
that follows a sub-point ending in a semicolon, unless it is a lone "and" or
"or".

## Not done

- **Reading the `.docx`.** It would bring back the hyperlinks.
- **Cross-references after renumbering.** When an amendment renumbers points,
  text elsewhere that cites a point by number ("action three (3)") is not
  updated. The reviewer is told which points moved.
