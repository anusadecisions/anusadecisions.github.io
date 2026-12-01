import { marked } from 'marked';

// Everything in data/ is transcribed from minutes, so none of it is trusted as
// HTML. esc() is for values dropped into templates; the marked hooks below do
// the same job for markdown fields.
const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const esc = (value) => String(value ?? '').replace(/[&<>"']/g, c => ESC[c]);

const SAFE_HREF = /^(?:https?:|mailto:|#)/i;

marked.use({
  breaks: true,
  // Raw HTML in a motion is shown as the text it is ("<18 years" stays
  // readable) rather than handed to the browser.
  renderer: {
    html: (token) => {
      const text = esc(token.raw ?? token.text);
      return token.block ? `<p>${text.trim()}</p>\n` : text;
    },
  },
  // Links and images keep only web, mail and in-page targets.
  walkTokens(token) {
    if ((token.type === 'link' || token.type === 'image') && !SAFE_HREF.test(String(token.href).trim())) {
      token.href = '';
    }
  },
});

const modules = import.meta.glob('../data/decisions/*/*/*.js', { eager: true });
const meetingModules = import.meta.glob('../data/decisions/*/*/_meeting.js', { eager: true });

// { "2025-02-26": { name, date, location, duration, minutesUrl } }
// No prototype, so a link to "#/m/constructor" finds nothing, as it should.
export const meetingMeta = Object.create(null);
for (const [path, mod] of Object.entries(meetingModules)) {
  const meetingDate = path.split('/')[4];
  meetingMeta[meetingDate] = mod.default;
}

// { year: { meetingDate: [decisions] } }
const _byMeeting = Object.create(null);
for (const [path, mod] of Object.entries(modules)) {
  if (path.includes('/_meeting.js')) continue;
  const parts = path.split('/');
  const year = parts[3];
  const meeting = parts[4];
  _byMeeting[year] ||= Object.create(null);
  _byMeeting[year][meeting] ||= [];
  _byMeeting[year][meeting].push(mod.default);
}

// Returns [{ meeting, decisions[] }] sorted newest-first
export function allGroups() {
  const entries = [];
  for (const year of Object.keys(_byMeeting).sort().reverse()) {
    for (const meeting of Object.keys(_byMeeting[year]).sort().reverse()) {
      // Numeric-aware, so 7.2 sorts before 7.10, and an unnumbered id such as
      // the converter's "OB.1" (Other Business) still sorts, after the rest.
      const sorted = [..._byMeeting[year][meeting]].sort((a, b) =>
        String(a.id).localeCompare(String(b.id), 'en', { numeric: true }));
      entries.push({ meeting, decisions: sorted });
    }
  }
  return entries;
}

export function badge(text, cls) {
  return `<span class="badge ${cls}">${esc(text)}</span>`;
}

export { marked };
