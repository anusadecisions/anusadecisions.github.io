import { meetingMeta, marked, esc } from '../data.js';
import { decisionHash, meetingHash, isPlainClick } from '../routes.js';

export function renderDetail(d, meetingDate, { onMeetingClick, onDecisionClick, decisions = [] }) {
  const meta = meetingMeta[meetingDate] || {};
  const blocSiblings = d.bloc ? decisions.filter(x => x.bloc === d.bloc && x.id !== d.id) : [];

  const fullTextHtml = d.fullText ? marked.parse(d.fullText) : '';
  const preambleHtml = d.preamble ? marked.parse(d.preamble) : '';
  // Only a web address may become the source link.
  const minutesUrl = /^https?:\/\//i.test(meta.minutesUrl || '') ? meta.minutesUrl : '';
  const page = Number.isInteger(d.minutesPage) ? d.minutesPage : 0;

  const el = document.createElement('div');
  el.className = 'detail-content';
  el.innerHTML = `
    <div class="detail-header">
      <div class="detail-id">${esc(d.id)}</div>
      <h1 class="detail-title" tabindex="-1">${esc(d.title)}</h1>
      ${blocSiblings.length ? `
      <div class="bloc-notice">
        Voted upon en bloc with ${blocSiblings.map(s => `<a class="bloc-link js-bloc-link" href="${esc(decisionHash(meetingDate, s.id))}" data-id="${esc(s.id)}">${esc(s.id)} ${esc(s.title)}</a>`).join(', ')}
      </div>` : ''}
    </div>

    ${d.contentWarning ? `
    <div class="content-warning" role="note">
      <span class="content-warning-label">Content warning</span>
      <span class="content-warning-text">${esc(d.contentWarning)}</span>
    </div>` : ''}

    <div class="detail-meta-grid">
      <div class="meta-item">
        <div class="meta-label">Meeting</div>
        <div class="meta-value"><a class="meeting-info-link js-meeting-link" href="${esc(meetingHash(meetingDate))}">${esc(meta.name || meetingDate)} <span aria-hidden="true">↗</span></a></div>
      </div>
      <div class="meta-item"><div class="meta-label">Mover</div><div class="meta-value">${esc(d.mover) || '—'}</div></div>
      <div class="meta-item"><div class="meta-label">Seconder</div><div class="meta-value">${esc(d.seconder) || '—'}</div></div>
      ${minutesUrl && page ? `
      <div class="meta-item meta-item-full">
        <div class="meta-label">Source</div>
        <div class="meta-value">
          <a href="${esc(minutesUrl)}#page=${page}" target="_blank" rel="noopener" class="minutes-page-link">
            View in official minutes — from p.${page} <span aria-hidden="true">↗</span>
          </a>
        </div>
      </div>` : ''}
    </div>

    ${fullTextHtml ? `
    <div class="detail-section">
      <h2 class="detail-section-title">Resolution</h2>
      <div class="markdown-body">${fullTextHtml}</div>
    </div>` : ''}

    ${preambleHtml ? `
    <details class="detail-section more-info">
      <summary class="detail-section-title">Preamble</summary>
      <div class="markdown-body">${preambleHtml}</div>
    </details>` : ''}

    `;

  el.querySelector('.js-meeting-link')?.addEventListener('click', (e) => {
    if (!isPlainClick(e)) return;
    e.preventDefault();
    onMeetingClick(meetingDate);
  });
  el.querySelectorAll('.js-bloc-link').forEach(link => {
    link.addEventListener('click', (e) => {
      if (!isPlainClick(e)) return;
      const sibling = decisions.find(x => x.id === link.dataset.id);
      if (!sibling) return;
      e.preventDefault();
      onDecisionClick(sibling, meetingDate);
    });
  });
  return el;
}
