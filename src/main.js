import { allGroups, meetingMeta, badge, esc } from './data.js';
import { renderDetail }  from './views/detail.js';
import { renderMeeting } from './views/meeting.js';
import { meetingHash, decisionHash, isPlainClick, safeDecode } from './routes.js';

// ── DOM refs ──────────────────────────────────────────────────────────────────
const listPanel    = document.getElementById('listPanel');
const detailPanel  = document.getElementById('detailPanel');
const detailBody   = document.getElementById('detailBody');
const backBtn      = document.getElementById('backBtn');
const filtersBar   = document.getElementById('filtersBar');
const searchInput  = document.getElementById('searchInput');
const searchClear  = document.getElementById('searchClear');
const searchWrap   = searchInput.closest('.search-wrap');
const skipBack     = document.getElementById('skipBack');

// Years the reader has folded away in the list.
// Every year but the newest starts folded, so the list opens on this year's
// meetings. Opening a motion or searching unfolds what's needed.
const foldedYears = new Set([...new Set(allGroups().map(g => String(g.meeting).slice(0, 4)))].slice(1));

// ── Navigation state ──────────────────────────────────────────────────────────
// Stack entries: { type: 'meeting'|'decision', meetingDate, decision? }
let navStack = [];

const currentView = () => navStack[navStack.length - 1] ?? null;
// The same test the stylesheet uses, so the two can't disagree.
const mobileQuery = window.matchMedia('(max-width: 640px)');
const isMobile    = () => mobileQuery.matches;

// ── Routing ───────────────────────────────────────────────────────────────────
// Hash routing (not paths) because GitHub Pages serves no rewrites: a real path
// would 404 on refresh or on a shared link. Each view gets a citable URL, and
// the whole nav stack rides along in history.state so back/forward restore the
// exact trail — including the in-app back button's label.

function hashFor(view) {
  if (!view) return '#/';
  return view.type === 'meeting'
    ? meetingHash(view.meetingDate)
    : decisionHash(view.meetingDate, view.decision.id);
}

// List rows are real links, so they can be focused, copied and opened in a
// new tab.
function linkTo(el, view) {
  el.href = hashFor(view);
  el.addEventListener('click', (e) => {
    if (!isPlainClick(e)) return;
    e.preventDefault();
    // A row opened from the keyboard (a click with no mouse press has detail
    // 0), or on a phone where the list is then hidden, takes focus to what it
    // opened. A mouse click leaves focus in the list, for browsing down it.
    navigateTo(view, { focus: e.detail === 0 || isMobile() });
  });
}

// Views hold a live decision object; history.state must stay serialisable.
const serializeStack = () =>
  navStack.map(v => ({ type: v.type, meetingDate: v.meetingDate, id: v.decision?.id }));

function hydrate(entry) {
  if (!entry) return null;
  if (entry.type === 'meeting') {
    return meetingMeta[entry.meetingDate]
      ? { type: 'meeting', meetingDate: entry.meetingDate }
      : null;
  }
  const group = allGroups().find(g => g.meeting === entry.meetingDate);
  const decision = group?.decisions.find(d => d.id === entry.id);
  return decision ? { type: 'decision', meetingDate: entry.meetingDate, decision } : null;
}

// A shared or refreshed URL has no history.state, so rebuild a stack from it.
function stackFromHash(hash) {
  const m = /^#\/m\/([^/]+)\/?$/.exec(hash);
  if (m) return [{ type: 'meeting', meetingDate: safeDecode(m[1]) }];
  const d = /^#\/d\/([^/]+)\/([^/]+)\/?$/.exec(hash);
  if (d) return [{ type: 'decision', meetingDate: safeDecode(d[1]), id: safeDecode(d[2]) }];
  return [];
}

const EMPTY_MESSAGE = 'Select a meeting or decision to view details.';
const MISSING_MESSAGE = 'Nothing in the register matches this link. It may have been mistyped, or the entry may have been renumbered.';

// Set when the URL asked for something the register doesn't hold, so the
// reader is told rather than left looking at an ordinary empty page.
let routeMissing = false;

function applyStack(entries) {
  navStack = entries.map(hydrate).filter(Boolean);
  // Anything other than the home route that hydrates to nothing is a dead link.
  routeMissing = !navStack.length && !/^#?\/?$/.test(location.hash);
  const view = currentView();
  if (view) {
    foldedYears.delete(String(view.meetingDate).slice(0, 4));
    _paint(view);
  } else {
    detailBody.innerHTML = '';
    const empty = document.createElement('div');
    empty.className = 'detail-empty';
    if (routeMissing) empty.setAttribute('role', 'status');
    empty.textContent = routeMissing ? MISSING_MESSAGE : EMPTY_MESSAGE;
    detailBody.appendChild(empty);
  }
  renderList();
  syncPanels();
  showActiveRow();
}

window.addEventListener('popstate', (e) => {
  applyStack(e.state?.stack ?? stackFromHash(location.hash));
  if (isMobile()) window.scrollTo(0, 0);
});

// ── Back button label ─────────────────────────────────────────────────────────
function updateBackBtn() {
  const prev = navStack[navStack.length - 2] ?? null;
  if (!prev) {
    backBtn.textContent = '← All decisions';
  } else if (prev.type === 'meeting') {
    const meta = meetingMeta[prev.meetingDate];
    backBtn.textContent = '← ' + (meta ? meta.name : prev.meetingDate);
  } else {
    backBtn.textContent = '← ' + prev.decision.id + ' ' + prev.decision.title;
  }
}

// ── Panel visibility ──────────────────────────────────────────────────────────
const SITE_TITLE = document.title;

// Each motion and meeting gets its own title, for tabs, bookmarks, history
// and screen readers.
function updateTitle() {
  const view = currentView();
  const name = view && (meetingMeta[view.meetingDate]?.name || view.meetingDate);
  document.title = !view ? SITE_TITLE
    : view.type === 'meeting' ? `${name} – ${SITE_TITLE}`
    : `${view.decision.id} ${view.decision.title} – ${name} – ${SITE_TITLE}`;
}

function syncPanels() {
  updateBackBtn();
  updateTitle();
  const hasView = navStack.length > 0;
  if (isMobile()) {
    listPanel.classList.toggle('mobile-hidden', hasView);
    detailPanel.classList.toggle('mobile-hidden', !hasView);
    filtersBar.classList.toggle('mobile-hidden', hasView);
  } else {
    listPanel.classList.remove('mobile-hidden');
    detailPanel.classList.remove('mobile-hidden');
    filtersBar.classList.remove('mobile-hidden');
  }
}

window.addEventListener('resize', syncPanels);

// ── Back button ───────────────────────────────────────────────────────────────
backBtn.addEventListener('click', () => {
  // Defer to real history so the browser's own back button stays in step.
  if ((history.state?.depth ?? 0) > 0) {
    history.back();
    return;
  }
  // Landed straight on a shared link — nothing of ours is behind, so go to the
  // list rather than navigating away from the site.
  history.pushState({ stack: [], depth: 0 }, '', '#/');
  applyStack([]);
  if (isMobile()) window.scrollTo(0, 0);
});

// ── Navigation ────────────────────────────────────────────────────────────────
function navigateTo(view, { focus = false } = {}) {
  navStack.push(view);
  // Opening something in a folded year unfolds it, so its row can be seen.
  foldedYears.delete(String(view.meetingDate).slice(0, 4));
  history.pushState(
    { stack: serializeStack(), depth: (history.state?.depth ?? 0) + 1 },
    '',
    hashFor(view),
  );
  _paint(view, focus);
  renderList();
  syncPanels();
  showActiveRow();
  if (isMobile()) window.scrollTo(0, 0);
}

// On a wide screen, a link straight to a motion (or to a bloc sibling) can
// leave its row far down the list. Bring it into view.
function showActiveRow() {
  if (isMobile()) return;
  listPanel.querySelector('[aria-current]')?.scrollIntoView({ block: 'nearest' });
}

function _paint(view, focus = false) {
  let node;
  if (view.type === 'meeting') {
    const groups = allGroups();
    const group  = groups.find(g => g.meeting === view.meetingDate);
    node = renderMeeting(view.meetingDate, group?.decisions ?? [], {
      onDecisionClick: (d, meetingDate) =>
        navigateTo({ type: 'decision', meetingDate, decision: d }),
    });
  } else {
    const group = allGroups().find(g => g.meeting === view.meetingDate);
    node = renderDetail(view.decision, view.meetingDate, {
      onMeetingClick: (meetingDate) =>
        navigateTo({ type: 'meeting', meetingDate }),
      onDecisionClick: (d, meetingDate) =>
        navigateTo({ type: 'decision', meetingDate, decision: d }),
      decisions: group?.decisions || [],
    });
  }
  // Links inside the detail view (bloc siblings, a meeting's motions) replace
  // the view they sit in; carry focus to the new view's title so keyboard and
  // screen-reader users land on what they just opened.
  const hadFocus = detailBody.contains(document.activeElement);
  detailBody.innerHTML = '';
  detailBody.appendChild(node);
  // Each view starts at its top, not where the last one was scrolled to.
  detailPanel.scrollTop = 0;
  if (hadFocus || focus) node.querySelector('.detail-title')?.focus({ preventScroll: true });
}

// For keyboard users: one step back from an opened motion to its row.
skipBack?.addEventListener('click', (e) => {
  e.preventDefault();
  (listPanel.querySelector('[aria-current]') || listPanel.querySelector('a, button:not(:disabled)'))?.focus();
});

// ── List rendering ────────────────────────────────────────────────────────────
// Search ignores case, accents ("facade" finds "façade"), punctuation and the
// comma in a number ("2500" finds "$2,500").
const normalise = (text) => text.toLowerCase()
  .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  .replace(/(\d),(?=\d{3}(?!\d))/g, '$1')
  .replace(/[-\W]+/g, ' ');

function getSearchTokens() {
  return normalise(searchInput.value).trim().split(/\s+/).filter(Boolean);
}

// The meeting's name is part of what each motion can be found by, so a search
// for "2027" or "SRC 1 2027" finds that meeting's motions.
const hayCache = new WeakMap();
function hayFor(d, meeting) {
  let hay = hayCache.get(d);
  if (!hay) {
    hay = ' ' + normalise([meetingMeta[meeting]?.name, d.id, d.title, d.contentWarning, d.mover, d.seconder,
      d.fullText, d.preamble, d.bloc ? 'en bloc' : ''].filter(Boolean).join(' ')) + ' ';
    hayCache.set(d, hay);
  }
  return hay;
}

function filterDecisions(decisions, meeting, tokens, phraseMode) {
  return decisions.filter(d => {
    if (!tokens.length) return true;
    const hay = hayFor(d, meeting);
    if (phraseMode) return hay.includes(' ' + tokens.join(' '));
    // Whole-word AND matching; the last term may be a prefix while typing.
    return tokens.every((t, i) =>
      i === tokens.length - 1 ? hay.includes(' ' + t) : hay.includes(' ' + t + ' '));
  });
}

function activeKeyFor(view) {
  if (!view) return null;
  return view.type === 'meeting'
    ? 'm/' + view.meetingDate
    : 'd/' + view.meetingDate + '/' + view.decision.id;
}

function renderList() {
  // The list is rebuilt wholesale, which would drop keyboard focus back to the
  // top of the page after every selection. Note it here and restore it below.
  const hadFocus = listPanel.contains(document.activeElement);
  listPanel.innerHTML = '';
  if (routeMissing) {
    const notice = document.createElement('div');
    notice.className = 'route-missing';
    notice.textContent = MISSING_MESSAGE;
    listPanel.appendChild(notice);
  }
  const groups = allGroups();
  const active = activeKeyFor(currentView());
  const tokens = getSearchTokens();
  // If the query appears anywhere as an exact consecutive phrase, show only
  // exact phrase matches; otherwise fall back to whole-word AND matching.
  const phraseMode = tokens.length > 1 &&
    groups.some(g => g.decisions.some(d => hayFor(d, g.meeting).includes(' ' + tokens.join(' '))));
  let anyResults = false;

  // Once the register spans more than one year, each year gets a heading that
  // folds its meetings away. A search shows every year.
  const yearOf = (meeting) => String(meeting).slice(0, 4);
  const years = new Map(); // year -> { meetings, motions } that match
  const shown = groups.map(g => ({ ...g, filtered: filterDecisions(g.decisions, g.meeting, tokens, phraseMode) }))
    .filter(g => g.filtered.length);
  for (const g of shown) {
    const y = years.get(yearOf(g.meeting)) || { meetings: 0, motions: 0 };
    y.meetings++; y.motions += g.filtered.length;
    years.set(yearOf(g.meeting), y);
  }
  const multiYear = new Set(groups.map(g => yearOf(g.meeting))).size > 1;
  let lastYear = null;

  for (const { meeting, filtered } of shown) {
    anyResults = true;
    const year = yearOf(meeting);
    const folded = multiYear && foldedYears.has(year) && !tokens.length;
    if (multiYear && year !== lastYear) {
      lastYear = year;
      const { meetings, motions } = years.get(year);
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'year-heading';
      btn.dataset.year = year;
      btn.setAttribute('aria-expanded', String(!folded));
      // A search shows every year, so there's nothing to fold or unfold.
      btn.disabled = tokens.length > 0;
      btn.innerHTML = `<span class="year-heading-name">${esc(year)}</span> <span class="year-heading-count">${meetings} meeting${meetings === 1 ? '' : 's'}, ${motions} motion${motions === 1 ? '' : 's'}</span><span class="year-heading-arrow" aria-hidden="true">›</span>`;
      btn.addEventListener('click', () => {
        if (foldedYears.has(year)) foldedYears.delete(year); else foldedYears.add(year);
        renderList();
        listPanel.querySelector(`.year-heading[data-year="${year}"]`)?.focus({ preventScroll: true });
      });
      listPanel.appendChild(btn);
    }
    if (folded) continue;

    const meta       = meetingMeta[meeting];
    const meetingKey = 'm/' + meeting;

    const heading = document.createElement('a');
    heading.className = 'meeting-heading' + (active === meetingKey ? ' active' : '');
    if (active === meetingKey) heading.setAttribute('aria-current', 'page');
    heading.innerHTML = `<span class="meeting-heading-name">${esc(meta ? meta.name : meeting)}</span><span class="meeting-heading-arrow" aria-hidden="true">›</span>`;
    linkTo(heading, { type: 'meeting', meetingDate: meeting });
    listPanel.appendChild(heading);

    for (const d of filtered) {
      const key = 'd/' + meeting + '/' + d.id;
      const row = document.createElement('a');
      row.className = 'decision-row' + (key === active ? ' active' : '');
      if (key === active) row.setAttribute('aria-current', 'page');
      row.innerHTML = `
        <span class="row-id">${esc(d.id)}</span>
        <span class="row-body">
          <span class="row-title">${esc(d.title)}</span>
          ${d.bloc ? `<span class="row-meta">${badge('En bloc', 'badge-bloc')}</span>` : ''}
        </span>`;
      linkTo(row, { type: 'decision', meetingDate: meeting, decision: d });
      listPanel.appendChild(row);
    }
  }

  if (!anyResults) {
    const none = document.createElement('div');
    none.className = 'no-results';
    none.textContent = 'No decisions match your search.';
    listPanel.appendChild(none);
  }

  if (hadFocus) listPanel.querySelector('[aria-current]')?.focus({ preventScroll: true });
}

// ── Home link ─────────────────────────────────────────────────────────────────
// Handled here rather than left to the href so the nav stack and history stay
// in step with the URL.
document.getElementById('homeLink')?.addEventListener('click', (e) => {
  e.preventDefault();
  // Already home — unless a dead link left its notice up, which home clears.
  if (!navStack.length && !routeMissing) return;
  history.pushState({ stack: [], depth: 0 }, '', '#/');
  applyStack([]);
  if (isMobile()) window.scrollTo(0, 0);
});

// ── Search ────────────────────────────────────────────────────────────────────
searchInput.addEventListener('input', () => {
  searchWrap.classList.toggle('has-value', searchInput.value.length > 0);
  renderList();
});
searchClear.addEventListener('click', () => {
  searchInput.value = '';
  searchWrap.classList.remove('has-value');
  searchInput.focus();
  renderList();
});

// ── Init ──────────────────────────────────────────────────────────────────────
// The page is parsed by the time a module script runs, so there's no need to
// wait for fonts and images to finish loading before showing the list.
function init() {
  const entries = stackFromHash(location.hash);
  // Anchor this entry so back/forward always have a base to return to.
  history.replaceState({ stack: entries, depth: 0 }, '', entries.length ? location.hash : '#/');
  applyStack(entries);
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
else init();
