# ANUSA SRC Decisions Register

A searchable public register of motions passed by the ANUSA Student
Representative Council.

**Live:** https://anusadecisions.github.io/

> **General Secretary?** You don't need anything on this page. The
> [step-by-step guide](https://anusadecisions.github.io/guide/) shows how to
> add each meeting, fix a mistake and hand over, with pictures. Everything
> below is technical notes for anyone changing how the register works.

## Scope

The register records **motions the SRC passed**, in their amended form where
applicable. It deliberately does not include:

- unsuccessful motions (failed, lapsed, withdrawn);
- the amendment process, or debate;
- decisions of other ANUSA bodies — the Executive, General Meetings,
  Departments, Clubs Committee. It is therefore **not** a record of all ANUSA
  policy.

The official minutes are the authoritative record. Every entry links to the
page it came from, and the site says so in its disclaimer.

## Running it

```bash
npm install
npm run dev      # local dev server
npm run build    # production build -> dist/
npm run check    # lint data/ against the conventions below
```

Node 22.13+ (CI pins 24). `dist/` is generated and not tracked.

## Layout

```
index.html                     page shell, all CSS
src/main.js                    routing, list rendering, search
src/data.js                    loads data/ via import.meta.glob; escaping
src/routes.js                  hash URL helpers shared by the views
src/views/detail.js            single decision
src/views/meeting.js           meeting summary
data/decisions/<year>/<date>/  one file per motion, plus _meeting.js
tools/minutes-converter.html   minutes -> data files (standalone page, published as it is)
tools/check-data.mjs           `npm run check`
tools/test-converter.mjs       `npm run test:converter` (needs the minutes PDFs)
tools/CONVERTER-NOTES.md       how the converter parses, and its known gaps
guide/                         the General Secretary's guide and its pictures (published as it is)
editor/                        Constitution and Regulations editor (built elsewhere; see below)
404.html                       shown by Pages for an address that doesn't exist
assets/anusa-logo.png          ANUSA wordmark, inlined at build time
```

## Data model

Each motion is one file, `data/decisions/<year>/<YYYY-MM-DD>/<id>.js`:

```js
export default {
  "id": "7.5",                  // as numbered in the minutes
  "title": "…",
  "contentWarning": "…",        // optional — see below
  "preamble": "…",              // markdown; may be "" if the motion has none
  "fullText": "…",              // markdown; the resolution AS PASSED
  "mover": "…",
  "seconder": "…",
  "minutesPage": 12,            // page in the linked PDF
  "type": "Motion",
  "status": "Passed",           // always Passed; the register holds nothing else
  "bloc": "bloc-7.3-7.4-7.5"    // optional — see below
};
```

And one `_meeting.js` per meeting:

```js
export default {
  "name": "SRC 4, 2026",
  "date": "2026-05-13",
  "location": "Marie Reay 5.02 and Zoom",
  "duration": "6:15 pm – 8:32 pm",
  "minutesUrl": "https://anusa.com.au/…/Minutes-ANUSA-SRC-4-2026-1-1.pdf",
  "motions": ["6.1", "6.2", "6.3"]
};
```

`motions` lists the ids in the folder, on one line. The converter writes it.
`npm run check` fails if the folder's motion files don't match it, which
catches files left out of an upload or left over from an earlier one. So
removing a motion by hand means deleting its file and taking its id out of
this list. The site ignores the field, and a meeting without one still loads.

Nothing needs registering — `src/data.js` globs the directory, and meetings sort
newest-first by folder date. Once the folders span more than one year, the
list puts each year under a heading that folds away. Every year but the newest
starts folded; a search, or opening a motion, unfolds what it needs.

## Conventions

These are load-bearing. Breaking them produces output that looks fine locally
and is wrong in public.

**Record the text as passed.** Where an amendment altered a motion, store the
amended wording — not what was originally moved. The amendment itself is not
recorded.

**Content warnings go in `contentWarning`, never left inside the preamble.**
The preamble renders collapsed behind a disclosure, so a warning left in it
would sit behind a click. The field renders in a callout under the title.
Strip only the warning; definitional notes that happen to sit alongside it
(abbreviations, terminology definitions) belong in the preamble, set in
italics as its first paragraph. Warnings are written in sentence case with a
full stop: "CW: SASH" becomes `SASH.`.

**Clubs affiliation lists are markdown lists.** The minutes print a table
under "Clubs Approved for Affiliation"; the register drops that heading, ends
the lead sentence with a colon, and lists each club with `- `.

**Sub-points must be real nested markdown lists, indented in steps of four.**
Write every level as `1.` and let CSS supply the markers — level 1 renders
`1.`, level 2 `a.`, level 3 `i.`, level 4 `1.`, matching the minutes. Three-space
steps put a child on its parent's content column and nesting silently stops at
the third level.

```
1. Top-level action point
    1. renders as "a."
        1. renders as "i."
```

**`bloc` links motions voted upon together.** Give every member the same
string; the detail view lists the others automatically. Members share mover,
seconder and outcome.

**Transcribe verbatim.** Source typos stay (`wellbelling`, `responce`,
`Harrassment` in a title). Bare URLs stay full-length. The register must not
diverge from the minutes it links to.

## Adding a meeting

1. Open the converter and drop in the minutes PDF. It is published at
   <https://anusadecisions.github.io/tools/minutes-converter.html>, or open
   `tools/minutes-converter.html` directly in a browser (no build step). The
   PDF is read in the browser and is not uploaded anywhere. A saved draft
   belongs to the address it was started at, so pick one and stay with it.
   Keep the `.docx` to hand if there is one: the PDF can lack hyperlinks the
   document had.
2. **Answer the questions at the top of the Review step.** Anything the
   minutes leave unclear is asked there, in one list, in plain words: whether a
   motion passed when no outcome is recorded, who a first-name-only mover is
   (type the name in the question), whether a note should move out of a content
   warning, where stray lines belong, and which link is the published minutes
   (looked up on anusa.com.au; if they aren't published yet, wait until they
   are, because CI won't deploy a meeting with an empty `minutesUrl`). Each question quotes the minutes it is about and links to the
   page. Export stays blocked until every question has an answer, and any
   answer can be changed later, which undoes its edit. If the heading's year
   and the meeting's date disagree, it asks which is right: minutes typed over
   last year's often keep last year's heading.
   **Amendments that clearly passed are applied without asking** and listed
   under "Applied for you" with a word-by-word preview and an Undo. That covers
   the wordings it knows: "Strike action item 5 and replace with …", "Strike
   all and replace with as below", "Replace all instances of … with …", "Amend
   action point 6(a) to read …", "Add … between … and …", adding or removing
   the last point. It asks first when the outcome isn't clear or when applying
   it renumbers other points, and for a wording it doesn't know it gives you
   the text to edit in the question itself. Check each applied change: the
   register records the motion as passed.
3. Review the fields anyway, then export. Only passed motions are exported.
4. Drop the files into `data/decisions/<year>/<date>/`.
5. Verify against the source before pushing — see below.

The converter is a helper, not an authority. Everything it emits needs review.

### Testing the converter

After changing the converter, run it headlessly over a folder of minutes PDFs
(they aren't in the repo) and compare with what's in `data/`:

```bash
npm run test:converter -- ~/Downloads/minutes
```

It answers each question with its first choice and reports, per meeting, how
many fields match `data/` exactly, with the differences. Some differences are
expected: `data/` holds edits the PDF alone doesn't support (link text the PDF
lacks, full names the minutes never give). Watch the total, and read the diffs.
`--verbose` lists the questions too. A PDF is tested when its name has "SRC",
the meeting number and the year, with spaces or hyphens (`ANUSA-SRC-3-2027-Minutes.pdf`);
any other PDF in the folder is listed as skipped.

## Verifying

Run `npm run check` first. It catches the structural mistakes: a file that
doesn't load, an id that doesn't match its file name, a status other than
Passed, list indentation that isn't in steps of four, a one-member bloc, an
empty `minutesUrl`. It also catches a meeting carried over from last year's
template: a name whose year isn't the meeting's (`SRC 1, 2026` dated 2027), and
two meetings with the same name or the same `minutesUrl`. It warns when the
minutes file name gives a different year or SRC number.

It also catches what goes wrong when uploading through GitHub's web pages: the
zip or the whole folder uploaded instead of the files, a second download
renamed `5.1 (1).js`, files in the wrong folder, `__MACOSX`, a lost `.js`
ending, misspelt field names, an unquoted id, meetings whose SRC numbers don't
increase with their dates, and edits that break a file (with the line number
and likely cause). Its messages are written for the General Secretary, so they
say what to do, not just what's wrong. On GitHub it also reports each problem
as an annotation on the run's summary page. CI runs it and will not deploy
while it reports errors.
It can't tell whether the text is right, so the rest is still by hand.

Worth doing before anything goes public:

- every motion's text matches the minutes, paragraph for paragraph;
- amendments are applied, and applied to the preamble too where they said so;
- content warnings extracted;
- movers, seconders, page numbers, bloc groupings;
- `minutesUrl` resolves (200) and page numbers point at the right motions.

## The Constitution and Regulations editor (`editor/`)

`editor/` is a separate tool published beside the register, at
https://anusadecisions.github.io/editor/ (its guide is at `editor/guide.html`).
It is the General Secretary's editor for the ANUSA Constitution and
Regulations. It holds no Constitution or Regulations: it opens a backup file
the General Secretary chooses, and keeps their work in their own browser.

Do not edit the two files in `editor/` here. They are built in the
`anusa-constitution-and-regulations` repository and copied in with
`tools/publish-pages.sh` from that repository.

## Deployment

Push to `main`. GitHub Actions runs `npm run check`, builds, and publishes to
Pages (`.github/workflows/deploy.yml`). A failed check stops the deploy and the
live site stays as it was. Pages serves with `cache-control: max-age=600`,
so a change can take ten minutes to appear — hard-refresh before concluding
something is broken.

This is a GitHub **user site**, so the repository must stay named exactly
`anusadecisions.github.io` — renaming it moves the site to a subpath. In the
repo's Pages settings, Source must be set to **GitHub Actions**, not a branch.

The build inlines everything into a single `dist/index.html`, including the
logo, so the page has no external dependencies beyond Google Fonts.

The build also copies the converter, the guide, the editor and `404.html` into
`dist/`, unchanged (`STATIC` in `vite.config.js`). The register does not link
to the converter or the guide and both carry a `noindex` tag, but anyone with
the address can open them. CI does not run the converter test (it needs the minutes PDFs), so run
`npm run test:converter` before pushing a converter change.

### Once a year

Nobody technical looks after this day to day, so check it at each handover:

- Open the latest run on the Actions page. If it shows a deprecation warning,
  raise the `@v` numbers in `.github/workflows/deploy.yml` to the versions the
  warning names. Node 24 is supported until April 2028; raise `node-version`
  before then.
- `npm audit` should report 0 vulnerabilities. The lockfile pins everything, so
  nothing here changes until someone runs `npm update`, but a new advisory can
  still appear against a pinned version. `npm audit --omit=dev` shows whether
  it reaches the published site: only `marked` does. The rest (Vite, jsdom,
  pdf.js) builds or tests the site and is never served.
- A re-run of an old Actions run redeploys that old commit. To publish the
  current files again, use **Run workflow** on the Build & Deploy page.

### The account

The repository belongs to one GitHub user account, `anusadecisions`, which
each General Secretary hands to the next (the guide covers the handover). It
is not an organisation, so that account is the only way in, and the password
changes at every handover.

How far to guard against losing that one way in is each General Secretary's
call. The options, from least to most work:

- a second email address on the account that ANUSA controls, so a change to
  the General Secretary's address can't lock everyone out;
- a second person or role ANUSA trusts as a collaborator with admin rights on
  the repository;
- two-factor sign-in, with the recovery codes kept where ANUSA staff can
  reach them and not only with the General Secretary of the day;
- moving the repository to a GitHub organisation, which removes the single
  point of failure. A user site's address comes from the account's name, so
  the organisation would need the name `anusadecisions`, or the site's
  address changes.

## Routing

Hash-based (`#/m/<date>`, `#/d/<date>/<id>`) because Pages serves no rewrites —
a real path would 404 on refresh or on a shared link. Browser back/forward work,
and every decision has a citable URL:

```
https://anusadecisions.github.io/#/d/2026-02-25/7.5
```

## Gotchas

- `.gitignore` carries a blanket `*.png` with a `!assets/*.png` exception. A new
  image outside `assets/` will be silently skipped — local builds inline it from
  disk and look correct while CI ships a broken reference. The guide's pictures
  are `.jpg` for this reason.
- Two motions can share a title across meetings ("Dysfunction on Campus",
  "Clubs Affiliation"), so match on id, not title.
- Motion numbers follow the agenda item Motions on Notice sat under, which
  moves: `7.x` at SRC 1–3, `6.x` at SRC 4 and 6, `5.x` at SRC 5 and 7. Follow
  the minutes rather than normalising.
