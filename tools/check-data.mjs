// Checks data/decisions against the conventions in the README.
//
//   npm run check
//
// Errors are things that publish wrongly (or not at all) and fail the run, so
// CI stops before deploying. Warnings are worth a look but don't fail it.
// This checks structure only: whether the text matches the minutes is still a
// job for a person.
//
// The people reading these messages are General Secretaries working in
// GitHub's web pages, not programmers. Each message says which file and what
// to do, in plain words. The mistakes it looks for are the ones that happen
// when uploading through the browser: the zip or the folder uploaded instead
// of the files, a second download renamed "5.1 (1).js", files dropped in the
// wrong folder, left-over files from an earlier upload, and slips while
// editing a file in the browser.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { marked } from 'marked';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const base = path.join(root, 'data', 'decisions');

const MOTION_KEYS = ['id', 'title', 'contentWarning', 'preamble', 'fullText', 'mover', 'seconder', 'minutesPage', 'type', 'status', 'bloc'];
const MOTION_REQUIRED = ['id', 'title', 'preamble', 'fullText', 'mover', 'seconder', 'minutesPage', 'type', 'status'];
const MEETING_KEYS = ['name', 'date', 'location', 'duration', 'minutesUrl', 'motions'];
const MEETING_REQUIRED = ['name', 'date', 'location', 'duration', 'minutesUrl'];
const INVISIBLE = new RegExp('[' + [0x200b, 0x200c, 0x200d, 0x200e, 0x200f, 0x2060, 0xfeff, 0xad].map(c => String.fromCharCode(c)).join('') + ']');

const errors = [];   // [where, message]
const warnings = [];
const err = (where, msg) => errors.push([where, msg]);
const warn = (where, msg) => warnings.push([where, msg]);
const rel = (...parts) => path.posix.join('data/decisions', ...parts);
// Dotfiles (.DS_Store and the like) are invisible in Finder and harmless.
const hidden = (name) => name.startsWith('.');

// Across all meetings: name or minutesUrl -> the meetings that use it.
const seenNames = new Map();
const seenUrls = new Map();
const meetingsByYear = new Map(); // year -> [{ date, num, where }]
let motionCount = 0;
let meetingCount = 0;

// Something that isn't a meeting's .js file, in a place it shouldn't be.
function strayEntry(where, entry, place) {
  const name = entry.name;
  if (name === '__MACOSX') return err(where, `delete this folder. Your computer added it when the zip was opened; it isn't part of the register.`);
  if (/\.zip$/i.test(name)) return err(where, `delete this zip file. Upload the files that are inside it instead (open the zip first).`);
  if (entry.isDirectory() && place === 'meeting') return err(where, `a folder has been uploaded inside the meeting's folder, probably by dragging the whole folder. Delete this folder, then upload the files that are in it.`);
  if (/\.js$/i.test(name) && place !== 'meeting') return err(where, `this file is in the wrong place. Each meeting's files go in their own folder named with the meeting's date, like ${rel('2027', '2027-03-24')}. Delete it and upload it into the meeting's folder.`);
  if (entry.isDirectory() && place === 'top' && /\d/.test(name)) return err(where, `a year folder's name must be the 4 digits of the year and nothing else, like 2027. This one is called "${name}". Delete it and upload the meeting again through the converter's link, which opens the right folder.`);
  if (entry.isDirectory()) return err(where, `this folder is in the wrong place. Meeting folders go inside a year folder, like ${rel('2027', '2027-03-24')}.`);
  return err(where, `delete this file. Only the converter's .js files belong here.`);
}

const top = fs.readdirSync(base, { withFileTypes: true }).filter(e => !hidden(e.name)).sort((a, b) => a.name.localeCompare(b.name));
for (const yearEntry of top) {
  const year = yearEntry.name;
  if (!yearEntry.isDirectory() || !/^\d{4}$/.test(year)) { strayEntry(rel(year), yearEntry, 'top'); continue; }

  const inYear = fs.readdirSync(path.join(base, year), { withFileTypes: true }).filter(e => !hidden(e.name)).sort((a, b) => a.name.localeCompare(b.name));
  for (const dateEntry of inYear) {
    const date = dateEntry.name;
    const folder = rel(year, date);
    if (!dateEntry.isDirectory()) { strayEntry(folder, dateEntry, 'year'); continue; }
    if (date === '__MACOSX') { strayEntry(folder, dateEntry, 'year'); continue; }
    meetingCount++;

    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || isNaN(Date.parse(date + 'T00:00:00Z')) || new Date(date + 'T00:00:00Z').toISOString().slice(0, 10) !== date) {
      err(folder, `the folder name must be the meeting's date written like 2027-03-24.`);
    } else if (!date.startsWith(`${year}-`)) {
      err(folder, `this meeting is in the ${year} folder, but its date is in ${date.slice(0, 4)}.`);
    }

    const entries = fs.readdirSync(path.join(base, year, date), { withFileTypes: true }).filter(e => !hidden(e.name)).sort((a, b) => a.name.localeCompare(b.name, 'en', { numeric: true }));
    const jsFiles = [];
    for (const e of entries) {
      const where = rel(year, date, e.name);
      if (e.isFile() && e.name.endsWith('.js')) {
        // "5.1 (1).js", "5.1 copy.js": a second download of the same file.
        if (/ \(\d+\)\.js$| copy\.js$/i.test(e.name)) { err(where, `this looks like a second copy from downloading the zip twice. Delete it.`); continue; }
        jsFiles.push(e.name);
      } else if (e.isFile() && /\.js$/i.test(e.name)) {
        err(where, `rename this file so it ends in lower-case ".js".`);
      } else if (e.isFile() && /^(?:_meeting|\d+(?:\.\d+)*)$/i.test(e.name)) {
        err(where, `this file has lost its ".js" ending. Rename it to "${e.name}.js".`);
      } else {
        strayEntry(where, e, 'meeting');
      }
    }

    if (!jsFiles.includes('_meeting.js')) {
      err(folder, `there's no _meeting.js in this folder. Every meeting needs one. If you uploaded a zip or a folder here, delete it and upload the files from inside it.`);
    }

    const motions = [];
    const unreadable = []; // there, but broken: already reported, so not "missing"
    let meeting = null;
    for (const file of jsFiles) {
      const where = rel(year, date, file);
      const data = await load(path.join(base, year, date, file), where);
      if (!data) { unreadable.push(file.replace(/\.js$/, '')); continue; }
      if (file === '_meeting.js') {
        meeting = data;
        checkMeeting(data, date, where);
        for (const [seen, v] of [[seenNames, data.name], [seenUrls, data.minutesUrl]]) {
          if (v) seen.set(v, [...(seen.get(v) || []), folder]);
        }
        const num = /^SRC (\d+), \d{4}$/.exec(data.name || '');
        if (num) {
          if (!meetingsByYear.has(year)) meetingsByYear.set(year, []);
          meetingsByYear.get(year).push({ date, num: +num[1], where });
        }
      } else if (!('id' in data) && 'name' in data && 'date' in data) {
        err(where, `this is the meeting's details file, but it has been renamed. Rename it to _meeting.js.`);
      } else {
        motionCount++;
        motions.push({ file, data });
        checkMotion(data, file, where);
      }
    }

    if (jsFiles.includes('_meeting.js') && !motions.length) {
      err(folder, `this meeting has no motion files. The register lists passed motions only, so if no motions passed at this meeting, delete this folder.`);
    }

    // The converter lists the motions it exported in _meeting.js. Files
    // missing from an upload, or left over from an earlier upload, show up
    // here and nowhere else.
    if (meeting && Array.isArray(meeting.motions)) {
      const listed = meeting.motions.map(String);
      const present = motions.map(m => m.file.replace(/\.js$/, ''));
      const missing = listed.filter(id => !present.includes(id) && !unreadable.includes(id));
      const extra = present.filter(id => !listed.includes(id));
      if (missing.length) err(folder, `${missing.map(id => `${id}.js`).join(', ')} ${missing.length === 1 ? 'is' : 'are'} missing. The converter exported ${missing.length === 1 ? 'it' : 'them'} but ${missing.length === 1 ? 'it wasn’t' : 'they weren’t'} uploaded. Upload ${missing.length === 1 ? 'it' : 'them'} into this folder. If you deleted ${missing.length === 1 ? 'it' : 'them'} on purpose, take ${missing.map(id => `"${id}"`).join(', ')} out of the "motions" list in _meeting.js too.`);
      if (extra.length) err(folder, `${extra.map(id => `${id}.js`).join(', ')} ${extra.length === 1 ? 'isn’t' : 'aren’t'} in this meeting's list of motions. If ${extra.length === 1 ? 'it is' : 'they are'} left over from an earlier upload, delete ${extra.length === 1 ? 'it' : 'them'}. If ${extra.length === 1 ? 'it belongs' : 'they belong'} here, add ${extra.map(id => `"${id}"`).join(', ')} to the "motions" list in _meeting.js.`);
    }

    checkBlocs(motions.map(m => m.data), folder);
  }
}

// Load one data file. A file that doesn't load is almost always an edit in
// GitHub's editor that broke the punctuation, so say where and how.
async function load(file, where) {
  try {
    const data = (await import(pathToFileURL(file).href)).default;
    if (!data || typeof data !== 'object') { err(where, `this file doesn't start with "export default {". Compare it with another file and put that line back.`); return null; }
    checkSource(fs.readFileSync(file, 'utf8'), where);
    return data;
  } catch (e) {
    err(where, `this file is broken, so it can't be read. ${diagnose(fs.readFileSync(file, 'utf8'))}`);
    return null;
  }
}

function diagnose(src) {
  const lines = src.split('\n');
  const at = (i, what) => `Line ${i + 1}: ${what}`;
  // Curly quotes where straight ones are needed, around a field name or value.
  for (let i = 0; i < lines.length; i++) {
    if (/^\s*[“”]|^\s*"?[A-Za-z]+[“”]\s*:|^\s*["“”]?[A-Za-z]+["“”]?\s*:\s*[“”]|[“”]\s*,?\s*$/.test(lines[i])) {
      return at(i, `a curly quote (“ or ”) has replaced a straight quote (") at the start or end of a value. Change it back to a straight " quote.`);
    }
  }
  // Each field should be one line: "name": "value",
  for (let i = 1; i < lines.length - 1; i++) {
    const t = lines[i].trim();
    if (!t || t === '};' || t === '}' || /^export default \{$/.test(t)) continue;
    if (/^"motions":/.test(t)) {
      if (!/^"motions":\s*\[\s*(?:"[^"]*"\s*,\s*)*(?:"[^"]*"\s*,?\s*)?\],?$/.test(t)) return at(i, `the "motions" line should look like "motions": ["5.1", "5.2"], with each number in straight " quotes and a comma between them.`);
      continue;
    }
    if (!/^"[A-Za-z]+":/.test(t)) {
      return at(i, `this line should start with a field name in quotes, like "title":. If you pressed Enter inside the text, join the line back on to the one above. To start a new paragraph or point inside the text, type \\n instead of pressing Enter.`);
    }
    const value = t.replace(/^"[A-Za-z]+":\s*/, '').replace(/,$/, '');
    if (/^"minutesPage":/.test(t) && !/^(?:\d+|"\d+")$/.test(value)) return at(i, `the page number should be digits only, with no quotes, like "minutesPage": 12,`);
    // Only the page number goes without quotes.
    if (!value.startsWith('"') && !/^-?\d+$/.test(value)) return at(i, `the text needs a straight " quote in front of it, straight after the colon and the space.`);
    if (value.startsWith('"')) {
      const inner = value.slice(1, value.endsWith('"') ? -1 : undefined);
      const next = (lines[i + 1] || '').trim();
      const continues = next && next !== '};' && next !== '}' && !/^"[A-Za-z]+":/.test(next);
      if ((!value.endsWith('"') || value.length < 2) && continues) return at(i, `the text breaks onto the next line. If you pressed Enter inside the text, join the lines back together. To start a new paragraph or point, type \\n instead of pressing Enter.`);
      if (!value.endsWith('"') || value.length < 2) return at(i, `the text needs a straight " quote at the end, followed by a comma.`);
      if (/(?<!\\)"/.test(inner)) return at(i, `there's a " quote inside the text. Write it as \\" or use curly quotes “ ”.`);
    }
    if (i < lines.length - 2 && !/,$/.test(t) && lines[i + 1].trim() !== '};' && lines[i + 1].trim() !== '}') {
      return at(i, `this line needs a comma at the end.`);
    }
  }
  try { JSON.parse(src.slice(src.indexOf('{'), src.lastIndexOf('}') + 1)); }
  catch (e) { return `${e.message.replace(/^JSON\.parse: /, '')}. Compare the file with another motion's file to find what's different.`; }
  return `Compare it with another motion's file to find what's different.`;
}

// Field names typed slightly wrong in the editor ("contentwarning", "Bloc").
function suggest(key, known) {
  const k = key.toLowerCase().replace(/[^a-z]/g, '');
  return known.find(x => x.toLowerCase() === k);
}

function checkMeeting(m, date, where) {
  for (const k of Object.keys(m)) {
    if (MEETING_KEYS.includes(k)) continue;
    const s = suggest(k, MEETING_KEYS);
    err(where, s ? `"${k}" should be spelt "${s}".` : `"${k}" isn't a field the register uses. Remove that line.`);
  }
  for (const k of MEETING_REQUIRED) if (typeof m[k] !== 'string') err(where, `"${k}" is missing. Add it back, in quotes.`);
  if ('motions' in m && !(Array.isArray(m.motions) && m.motions.every(x => typeof x === 'string'))) err(where, `"motions" should be a list like ["5.1", "5.2"].`);
  if (m.date !== date) err(where, `the date "${m.date}" doesn't match the folder's name, ${date}. They must be the same. If ${date} is right, change the date here back to "${date}". If the folder's date is wrong, put the minutes through the converter again with the right date, upload through its link, then delete this folder. The check fails until both are done.`);
  if (!m.name) err(where, 'the meeting has no name.');
  // Minutes typed over last year's keep last year's heading, and then link
  // to last year's file. Nothing else would notice.
  const named = /^SRC (\d+), (\d{4})$/.exec(m.name || '');
  const year = String(date).slice(0, 4);
  if (m.name && !named) warn(where, `the name "${m.name}" isn't written like "SRC 3, ${year}".`);
  if (named && named[2] !== year) err(where, `the name "${m.name}" says ${named[2]}, but the meeting is dated ${date}. Change the year in the name.`);
  const lastPart = String(m.minutesUrl || '').split('/').pop();
  let urlFile = lastPart;
  try { urlFile = decodeURIComponent(lastPart); } catch { /* a stray "%": compare the name as it is */ }
  const urlYear = urlFile.match(/20\d\d/);
  if (urlYear && urlYear[0] !== year) warn(where, `the minutes link is to a file that says ${urlYear[0]} ("${urlFile}"), but the meeting is dated ${date}. Check it's the right minutes.`);
  const urlNum = urlFile.match(/SRC[-_ ]?(\d+)/i);
  if (named && urlNum && urlNum[1] !== named[1]) warn(where, `the minutes link is to a file that says SRC ${urlNum[1]} ("${urlFile}"), but this is ${m.name}. Check it's the right minutes.`);
  if (!m.minutesUrl) err(where, 'minutesUrl is empty. Paste the link to the published minutes PDF between the quotes.');
  else if (!/^https:\/\/\S+$/.test(m.minutesUrl)) err(where, `minutesUrl should be a full web address starting https://. It is "${m.minutesUrl}".`);
  else if (m.minutesUrl.includes('#')) err(where, `minutesUrl should end where the file's name ends. Remove "${m.minutesUrl.slice(m.minutesUrl.indexOf('#'))}" from the end. The register adds each motion's page number by itself.`);
  if (!m.location) warn(where, 'the location is empty.');
  if (!/^\d{1,2}:\d{2} [ap]m – \d{1,2}:\d{2} [ap]m$/.test(m.duration || '')) warn(where, `the duration "${m.duration}" isn't written like "6:15 pm – 8:32 pm".`);
}

function checkMotion(d, file, where) {
  for (const k of Object.keys(d)) {
    if (MOTION_KEYS.includes(k)) continue;
    const s = suggest(k, MOTION_KEYS);
    err(where, s ? `"${k}" should be spelt "${s}". As it is, the site ignores it.` : `"${k}" isn't a field the register uses. Remove that line.`);
  }
  for (const k of MOTION_REQUIRED) if (!(k in d)) err(where, `"${k}" is missing. Copy that line from another motion's file and fill it in.`);
  if (typeof d.id !== 'string') err(where, `the id needs quotes around it, like "id": "${file.replace(/\.js$/, '')}".`);
  else if (`${d.id}.js` !== file) err(where, `the id "${d.id}" doesn't match the file's name. The file should be called ${d.id}.js. If this file is a second copy, delete it.`);
  if (d.status !== 'Passed') err(where, typeof d.status === 'string' && d.status.toLowerCase() === 'passed'
    ? `the status must be "Passed", with a capital P.`
    : `the status is "${d.status}". The register lists passed motions only, so it must be "Passed". If this motion didn't pass, delete the file.`);
  if (typeof d.minutesPage === 'string' && /^\d+$/.test(d.minutesPage)) err(where, `remove the quotes around the page number: "minutesPage": ${d.minutesPage},`);
  else if (!Number.isInteger(d.minutesPage) || d.minutesPage < 1) err(where, `minutesPage should be the page number in the minutes, like 12.`);
  for (const k of ['title', 'mover', 'seconder', 'fullText']) {
    if (typeof d[k] !== 'string' || !d[k].trim()) err(where, `"${k}" is empty.`);
  }
  if ('contentWarning' in d && !String(d.contentWarning).trim()) warn(where, 'contentWarning is there but empty. Remove the line if there is no content warning.');

  for (const k of ['title', 'contentWarning', 'preamble', 'fullText', 'mover', 'seconder', 'bloc']) {
    if (!(k in d)) continue;
    if (typeof d[k] !== 'string') { err(where, `"${k}" should be text in quotes.`); continue; }
    if (d[k] !== d[k].trim()) warn(where, `"${k}" has spaces at the start or end.`);
    if (INVISIBLE.test(d[k])) warn(where, `"${k}" contains an invisible character (zero-width space or soft hyphen).`);
  }

  for (const k of ['preamble', 'fullText']) {
    if (typeof d[k] !== 'string') continue;
    // Sub-points must be nested lists indented in steps of four (README).
    let prev = 0;
    d[k].split('\n').forEach((line, i) => {
      if (!line.trim()) return;
      const lead = line.match(/^\s*/)[0];
      // In GitHub's editor the whole text is one line, so "line 3" alone can't
      // be found. Quote the start of the part that's wrong as well.
      const at = `${k}, at "${line.trim().slice(0, 40)}"`;
      if (lead.includes('\t')) { err(where, `${at}: a tab is used for indenting. Use four spaces instead.`); prev = 0; return; }
      const indent = lead.length;
      if (indent % 4 !== 0) err(where, `${at}: a sub-point needs exactly four spaces before it (it has ${indent}).`);
      else if (indent > prev + 4) err(where, `${at}: this jumps ${indent - prev} spaces deeper than the line before. Each level of sub-point is four more spaces.`);
      if (indent > 0 && /^\s+(?:[a-z]|[ivx]+)\.\s/i.test(line)) warn(where, `${at}: write "1." for sub-points. The site letters them a, b, c by itself.`);
      prev = indent;
    });
    if (/<pre><code>/.test(marked.parse(d[k]))) err(where, `${k}: part of the text has too many spaces in front of it and would show as a grey box.`);
    const leftover = d[k].match(/^.*\b(?:CW|TW|content warning|trigger warning)\s*:.*$/im);
    if (leftover) warn(where, `${k} may still hold a content warning: "${leftover[0].trim().slice(0, 70)}". Content warnings go in their own "contentWarning" line.`);
    if (/<\/?[a-z][^>]*>/i.test(d[k].replace(/<https?:\/\/[^>\s]+>/gi, ''))) warn(where, `${k} contains an HTML tag. The site shows it as plain text.`);
  }
}

// Slips that still load, but publish something other than what was typed.
function checkSource(src, where) {
  // A single backslash before an ordinary letter vanishes: "AC\DC" shows as
  // "ACDC". The ones the files use on purpose are \n, \" and \\.
  const stray = src.replace(/\\\\/g, '').match(/\\([^n"'rtu\n])/);
  if (stray) err(where, `there's a backslash (\\) before "${stray[1]}". It would disappear on the register. If the text needs a backslash, type two (\\\\). Otherwise delete it.`);
  // The same field twice: only the last one is used, silently.
  const seen = new Set();
  for (const line of src.split('\n')) {
    const k = /^\s*"([A-Za-z]+)":/.exec(line)?.[1];
    if (!k) continue;
    if (seen.has(k)) { err(where, `"${k}" is in this file twice. Only the last one is used. Delete the one that's wrong.`); break; }
    seen.add(k);
  }
}

function checkBlocs(motions, folder) {
  const blocs = new Map();
  for (const d of motions) {
    // A bloc that isn't text has already been reported by checkMotion.
    if (!d.bloc || typeof d.bloc !== 'string') continue;
    if (!blocs.has(d.bloc)) blocs.set(d.bloc, []);
    blocs.get(d.bloc).push(d);
  }
  for (const [name, members] of blocs) {
    const ids = members.map(d => d.id);
    if (members.length < 2) err(folder, `bloc "${name}" has only one motion (${ids.join(', ')}). Either a file from the bloc is missing, or remove the "bloc" line.`);
    const named = name.replace(/^bloc-/, '').split('-');
    if (named.slice().sort().join() !== ids.slice().sort().join()) {
      warn(folder, `bloc "${name}" doesn't list its members (${ids.join(', ')}).`);
    }
    for (const k of ['mover', 'seconder']) {
      if (new Set(members.map(d => d[k])).size > 1) warn(folder, `bloc "${name}" members have different ${k}s.`);
    }
  }
}

for (const [what, seen] of [['name', seenNames], ['minutes link', seenUrls]]) {
  for (const [value, where] of seen) {
    if (where.length > 1) err(where.join(' and '), `these meetings have the same ${what} ("${value}"). Usually one was copied from the other. Fix the newer one.`);
  }
}

// A misread date sorts a meeting into the wrong place on the register.
for (const [year, list] of meetingsByYear) {
  list.sort((a, b) => a.date.localeCompare(b.date));
  for (let i = 1; i < list.length; i++) {
    if (list[i].num <= list[i - 1].num) {
      err(list[i].where, `SRC ${list[i].num} is dated ${list[i].date}, after SRC ${list[i - 1].num} (${list[i - 1].date}). One of the two dates is probably wrong.`);
    }
  }
}

// An empty register would publish as a blank page. Nobody means to do that.
if (!motionCount) err('data/decisions', `there are no motions at all, so the register would be empty. If a folder was deleted by mistake, ask someone comfortable with GitHub to bring it back from the history.`);

// On GitHub, also report each problem as an annotation, which shows on the
// run's summary page without opening the log.
const ci = process.env.GITHUB_ACTIONS === 'true';
const annotate = (kind, where, msg) => {
  const file = /\.js$/.test(where) ? ` file=${where}` : '';
  console.log(`::${kind}${file}::${where}: ${msg}`.replace(/%/g, '%25').replace(/\r?\n/g, '%0A'));
};

for (const [where, msg] of warnings) { console.log(`warning  ${where}: ${msg}`); if (ci) annotate('warning', where, msg); }
for (const [where, msg] of errors) { console.log(`error    ${where}: ${msg}`); if (ci) annotate('error', where, msg); }
console.log(`\n${motionCount} motions in ${meetingCount} meetings: ${errors.length} error${errors.length === 1 ? '' : 's'}, ${warnings.length} warning${warnings.length === 1 ? '' : 's'}.`);
if (errors.length) console.log('Nothing was published. Fix each error, then commit again. Help: https://anusadecisions.github.io/guide/#red-cross');
process.exit(errors.length ? 1 : 0);
