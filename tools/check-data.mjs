// Checks data/decisions against the conventions in the README.
//
//   npm run check
//
// Errors are things that publish wrongly (or not at all) and fail the run, so
// CI stops before deploying. Warnings are worth a look but don't fail it.
// This checks structure only: whether the text matches the minutes is still a
// job for a person.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { marked } from 'marked';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const base = path.join(root, 'data', 'decisions');

const MOTION_KEYS = ['id', 'title', 'contentWarning', 'preamble', 'fullText', 'mover', 'seconder', 'minutesPage', 'type', 'status', 'bloc'];
const MOTION_REQUIRED = ['id', 'title', 'preamble', 'fullText', 'mover', 'seconder', 'minutesPage', 'type', 'status'];
const MEETING_KEYS = ['name', 'date', 'location', 'duration', 'minutesUrl'];
const INVISIBLE = new RegExp('[' + [0x200b, 0x200c, 0x200d, 0x200e, 0x200f, 0x2060, 0xfeff, 0xad].map(c => String.fromCharCode(c)).join('') + ']');

const errors = [];
const warnings = [];
const visible = (name) => !name.startsWith('.');
// Across all meetings: name or minutesUrl -> the meetings that use it.
const seenNames = new Map();
const seenUrls = new Map();
let motionCount = 0;
let meetingCount = 0;

for (const year of fs.readdirSync(base).filter(visible).sort()) {
  for (const date of fs.readdirSync(path.join(base, year)).filter(visible).sort()) {
    const dir = path.join(base, year, date);
    if (!fs.statSync(dir).isDirectory()) continue;
    const rel = `${year}/${date}`;
    const err = (file, msg) => errors.push(`${rel}/${file}: ${msg}`);
    const warn = (file, msg) => warnings.push(`${rel}/${file}: ${msg}`);
    meetingCount++;

    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) errors.push(`${rel}: folder name is not YYYY-MM-DD`);
    else if (!date.startsWith(`${year}-`)) errors.push(`${rel}: meeting is filed under the wrong year`);

    const files = fs.readdirSync(dir).filter(visible).sort();
    if (!files.includes('_meeting.js')) errors.push(`${rel}: no _meeting.js`);

    const motions = [];
    for (const file of files) {
      if (!file.endsWith('.js')) { warn(file, 'not a .js file; the site ignores it'); continue; }
      let data;
      try { data = (await import(pathToFileURL(path.join(dir, file)).href)).default; }
      catch (e) { err(file, `does not load: ${e.message}`); continue; }
      if (!data || typeof data !== 'object') { err(file, 'has no default export object'); continue; }

      if (file === '_meeting.js') {
        checkMeeting(data, date, m => err(file, m), m => warn(file, m));
        for (const [seen, v] of [[seenNames, data.name], [seenUrls, data.minutesUrl]]) {
          if (v) seen.set(v, [...(seen.get(v) || []), rel]);
        }
      }
      else { motionCount++; motions.push(data); checkMotion(data, file, m => err(file, m), m => warn(file, m)); }
    }
    checkBlocs(motions, rel);
  }
}

function checkMeeting(m, date, err, warn) {
  for (const k of MEETING_KEYS) if (typeof m[k] !== 'string') err(`"${k}" is missing or not text`);
  for (const k of Object.keys(m)) if (!MEETING_KEYS.includes(k)) warn(`unknown field "${k}"`);
  if (m.date !== date) err(`date "${m.date}" does not match its folder`);
  if (!m.name) err('name is empty');
  // Minutes typed over last year's keep last year's heading, and then link
  // to last year's file. Nothing else would notice.
  const named = /^SRC (\d+), (\d{4})$/.exec(m.name || '');
  const year = String(date).slice(0, 4);
  if (m.name && !named) warn(`name "${m.name}" is not like "SRC 3, ${year}"`);
  if (named && named[2] !== year) err(`name "${m.name}" says ${named[2]}, but the meeting is dated ${date}`);
  const urlFile = decodeURIComponent(String(m.minutesUrl || '').split('/').pop());
  const urlYear = urlFile.match(/20\d\d/);
  if (urlYear && urlYear[0] !== year) warn(`minutesUrl file "${urlFile}" says ${urlYear[0]}, but the meeting is dated ${date}`);
  const urlNum = urlFile.match(/SRC[-_ ]?(\d+)/i);
  if (named && urlNum && urlNum[1] !== named[1]) warn(`minutesUrl file "${urlFile}" says SRC ${urlNum[1]}, but this is ${m.name}`);
  if (!m.minutesUrl) err('minutesUrl is empty, so no entry from this meeting links to its source');
  else if (!/^https:\/\/\S+$/.test(m.minutesUrl)) err(`minutesUrl is not an https link: ${m.minutesUrl}`);
  if (!m.location) warn('location is empty');
  if (!/^\d{1,2}:\d{2} [ap]m – \d{1,2}:\d{2} [ap]m$/.test(m.duration || '')) warn(`duration "${m.duration}" is not like "6:15 pm – 8:32 pm"`);
}

function checkMotion(d, file, err, warn) {
  for (const k of MOTION_REQUIRED) if (!(k in d)) err(`"${k}" is missing`);
  for (const k of Object.keys(d)) if (!MOTION_KEYS.includes(k)) warn(`unknown field "${k}"`);
  if (`${d.id}.js` !== file) err(`id "${d.id}" does not match the file name`);
  if (d.status !== 'Passed') err(`status is "${d.status}"; the register holds passed motions only`);
  if (!Number.isInteger(d.minutesPage) || d.minutesPage < 1) err(`minutesPage "${d.minutesPage}" is not a page number`);
  for (const k of ['title', 'mover', 'seconder', 'fullText']) {
    if (typeof d[k] !== 'string' || !d[k].trim()) err(`"${k}" is empty`);
  }
  if ('contentWarning' in d && !String(d.contentWarning).trim()) warn('contentWarning is present but empty');

  for (const k of ['title', 'contentWarning', 'preamble', 'fullText', 'mover', 'seconder', 'bloc']) {
    if (!(k in d)) continue;
    if (typeof d[k] !== 'string') { err(`"${k}" is not text`); continue; }
    if (d[k] !== d[k].trim()) warn(`"${k}" has leading or trailing whitespace`);
    if (INVISIBLE.test(d[k])) warn(`"${k}" contains an invisible character (zero-width or soft hyphen)`);
  }

  for (const k of ['preamble', 'fullText']) {
    if (typeof d[k] !== 'string') continue;
    // Sub-points must be nested lists indented in steps of four (README).
    let prev = 0;
    d[k].split('\n').forEach((line, i) => {
      if (!line.trim()) return;
      const indent = line.length - line.trimStart().length;
      if (indent % 4 !== 0) err(`${k} line ${i + 1} is indented ${indent} spaces, not a multiple of four`);
      else if (indent > prev + 4) err(`${k} line ${i + 1} jumps from ${prev} to ${indent} spaces of indent`);
      if (indent > 0 && /^\s+(?:[a-z]|[ivx]+)\.\s/i.test(line)) warn(`${k} line ${i + 1} types its own "a."/"i." marker; write "1." and let the site number it`);
      prev = indent;
    });
    if (/<pre><code>/.test(marked.parse(d[k]))) err(`${k} renders part of its text as a code block (over-indented line)`);
    const leftover = d[k].match(/^.*\b(?:CW|TW|content warning|trigger warning)\s*:.*$/im);
    if (leftover) warn(`${k} may still hold a content warning: "${leftover[0].trim().slice(0, 70)}"`);
    if (/<\/?[a-z][^>]*>/i.test(d[k])) warn(`${k} contains an HTML tag; the site shows it as plain text`);
  }
}

function checkBlocs(motions, rel) {
  const blocs = new Map();
  for (const d of motions) {
    if (!d.bloc) continue;
    if (!blocs.has(d.bloc)) blocs.set(d.bloc, []);
    blocs.get(d.bloc).push(d);
  }
  for (const [name, members] of blocs) {
    const ids = members.map(d => d.id);
    if (members.length < 2) errors.push(`${rel}: bloc "${name}" has a single member (${ids.join(', ')})`);
    const named = name.replace(/^bloc-/, '').split('-');
    if (named.slice().sort().join() !== ids.slice().sort().join()) {
      warnings.push(`${rel}: bloc "${name}" does not list its members (${ids.join(', ')})`);
    }
    for (const k of ['mover', 'seconder']) {
      if (new Set(members.map(d => d[k])).size > 1) warnings.push(`${rel}: bloc "${name}" members have different ${k}s`);
    }
  }
}

for (const [what, seen] of [['name', seenNames], ['minutesUrl', seenUrls]]) {
  for (const [value, where] of seen) {
    if (where.length > 1) errors.push(`${where.join(' and ')}: the same ${what} ("${value}")`);
  }
}

for (const w of warnings) console.log(`warning  ${w}`);
for (const e of errors) console.log(`error    ${e}`);
console.log(`\n${motionCount} motions in ${meetingCount} meetings: ${errors.length} error${errors.length === 1 ? '' : 's'}, ${warnings.length} warning${warnings.length === 1 ? '' : 's'}.`);
process.exit(errors.length ? 1 : 0);
