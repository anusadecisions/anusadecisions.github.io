// Regression test for tools/minutes-converter.html.
//
//   npm run test:converter -- ~/Downloads/minutes
//
// Runs the converter's own script headlessly (jsdom + pdf.js 4.4.168, the
// version the page loads) on every PDF in the folder whose name has "SRC",
// a meeting number and a year ("ANUSA SRC 3 2027 - Minutes.pdf", or the
// website's "Minutes-ANUSA-SRC-3-2027.pdf"). Other PDFs are listed as skipped.
// For each one it answers each review question with its suggested choice (a
// question that needs typing gets its fallback), and compares the export with
// the matching folder in data/.
// Meetings with no folder in data/ are converted and their questions listed.
//
// Some differences are expected: data/ holds hand edits the minutes don't
// support on their own (link text the PDF lacks, full names the minutes never
// give). Watch the totals move, and read the diffs, when changing the parser.
import fs from 'fs';
import path from 'path';
import { createRequire } from 'module';
import { fileURLToPath, pathToFileURL } from 'url';
import { JSDOM } from 'jsdom';

const require = createRequire(import.meta.url);
const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
pdfjs.GlobalWorkerOptions.workerSrc = require.resolve('pdfjs-dist/legacy/build/pdf.worker.mjs');

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');
const pdfDir = process.argv[2];
const verbose = process.argv.includes('--verbose');
if (!pdfDir) {
  console.error('Usage: npm run test:converter -- <folder of minutes PDFs> [--verbose]');
  process.exit(1);
}

const html = fs.readFileSync(path.join(here, 'minutes-converter.html'), 'utf8');
const script = html.match(/<script type="module">([\s\S]*?)<\/script>/)[1]
  .replace(/^import \* as pdfjsLib from .*$/m, 'const pdfjsLib = window.__pdfjs;')
  .replace(/^pdfjsLib\.GlobalWorkerOptions\.workerSrc = .*$/m, '');

const FIELDS = ['title', 'contentWarning', 'preamble', 'fullText', 'mover', 'seconder', 'minutesPage', 'status', 'bloc'];
const pdfs = fs.readdirSync(pdfDir).filter(f => /\.pdf$/i.test(f))
  .map(f => ({ f, m: f.match(/SRC[\s_-]*(\d+)[\s_-]+(20\d{2})(?!\d)/i) }));
const files = pdfs.filter(x => x.m).sort((a, b) => a.m[2] - b.m[2] || a.m[1] - b.m[1]);
const skipped = pdfs.filter(x => !x.m).map(x => x.f);
if (!files.length) { console.error(`No PDFs named like "SRC 3 2027" or "SRC-3-2027" in ${pdfDir}`); process.exit(1); }
// Say so, or a file that was meant to be tested looks like it passed.
if (skipped.length) console.log(`Skipped ${skipped.length} PDF${skipped.length === 1 ? '' : 's'} with no "SRC <number> <year>" in the name: ${skipped.join(', ')}`);

let sumSame = 0, sumTotal = 0;
for (const { f } of files) {
  const dom = new JSDOM(html.replace(/<script[\s\S]*?<\/script>/g, ''), { url: 'http://localhost/', runScripts: 'outside-only' });
  const w = dom.window;
  w.__pdfjs = { ...pdfjs, getDocument: opts => pdfjs.getDocument({ ...opts, verbosity: 0 }) };
  w.alert = () => {};
  w.eval(script + '\nwindow.__handleFile = handleFile;');
  const buf = fs.readFileSync(path.join(pdfDir, f));
  await w.__handleFile({ name: f, type: 'application/pdf', arrayBuffer: async () => buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength) });

  const s = w.state;
  // Amendments that clearly passed are applied without asking; the rest of
  // the list is what a reviewer would be asked.
  const applied = s.motions.reduce((n, m) => n + (m.questions || []).filter(q => q.auto).length, 0);
  const questions = [
    ...(s.meeting.questions || []).map(q => `meeting: ${q.text}`),
    ...s.motions.flatMap(m => (m.questions || []).filter(q => q.answer == null).map(q => `${m.id}: ${q.text}`)),
  ];
  w.__answerAll();
  const out = w.__exportMotions();

  const goldDir = path.join(root, 'data', 'decisions', (s.meeting.date || '').slice(0, 4), s.meeting.date || '-');
  console.log(`\n${s.meeting.name || f}  (${s.meeting.date}, ${s.motions.length} motions, ${questions.length} question${questions.length === 1 ? '' : 's'}, ${applied} amendment${applied === 1 ? '' : 's'} applied)`);
  if (verbose) for (const q of questions) console.log(`  ? ${q}`);
  if (!fs.existsSync(goldDir)) { console.log('  no data/ folder for this meeting: nothing to compare'); w.close(); continue; }

  const gold = [];
  for (const g of fs.readdirSync(goldDir)) if (g !== '_meeting.js') gold.push((await import(pathToFileURL(path.join(goldDir, g)))).default);
  let same = 0, total = 0;
  const diffs = [];
  for (const g of gold) {
    const t = out.find(o => o.id === g.id);
    if (!t) { diffs.push(`${g.id}: in data/ but not exported`); total += FIELDS.length; continue; }
    for (const k of FIELDS) {
      total++;
      const a = String(g[k] ?? ''), b = String(t[k] ?? '');
      if (a === b) { same++; continue; }
      let i = 0; while (i < a.length && a[i] === b[i]) i++;
      const show = x => JSON.stringify(x.slice(Math.max(0, i - 30), i + 50));
      diffs.push(`${g.id}.${k}: data ${show(a)}\n${' '.repeat(g.id.length + k.length + 3)}conv ${show(b)}`);
    }
  }
  for (const t of out) if (!gold.find(g => g.id === t.id)) diffs.push(`${t.id}: exported but not in data/`);
  sumSame += same; sumTotal += total;
  console.log(`  ${same}/${total} fields identical to data/`);
  for (const d of diffs) console.log(`  - ${d}`);
  w.close();
}
if (sumTotal) console.log(`\nTotal: ${sumSame}/${sumTotal} fields identical`);
