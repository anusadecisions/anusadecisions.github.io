import { meetingMeta, badge, esc } from '../data.js';
import { decisionHash, isPlainClick } from '../routes.js';

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

export function renderMeeting(meetingDate, decisions, { onDecisionClick }) {
  const meta = meetingMeta[meetingDate] || {};
  // Only a web address may become the minutes link.
  const minutesUrl = /^https?:\/\//i.test(meta.minutesUrl || '') ? meta.minutesUrl : '';

  // "2026-09-30" reads better as "Wednesday 30 September 2026".
  const when = /^\d{4}-\d{2}-\d{2}$/.test(meta.date || '') ? new Date(meta.date + 'T00:00:00Z') : null;
  const dateText = when && !isNaN(when)
    ? `${DAYS[when.getUTCDay()]} ${when.getUTCDate()} ${MONTHS[when.getUTCMonth()]} ${when.getUTCFullYear()}`
    : meta.date;

  const el = document.createElement('div');
  el.className = 'detail-content';
  el.innerHTML = `
    <div class="detail-header">
      <div class="detail-id" style="text-transform:none;letter-spacing:0">Meeting</div>
      <h1 class="detail-title" tabindex="-1">${esc(meta.name || meetingDate)}</h1>
    </div>

    <div class="detail-meta-grid">
      <div class="meta-item"><div class="meta-label">Date</div><div class="meta-value">${esc(dateText) || '—'}</div></div>
      <div class="meta-item"><div class="meta-label">Location</div><div class="meta-value">${esc(meta.location) || '—'}</div></div>
      <div class="meta-item"><div class="meta-label">Duration</div><div class="meta-value">${esc(meta.duration) || '—'}</div></div>
    </div>

    ${minutesUrl ? `
    <div class="detail-section" style="padding:.75rem 1.25rem">
      <a href="${esc(minutesUrl)}" target="_blank" rel="noopener" class="minutes-link" style="font-size:.875rem">
        View official minutes <span aria-hidden="true">↗</span>
      </a>
    </div>` : ''}

    <div class="detail-section">
      <h2 class="detail-section-title">Motions passed (${decisions.length})</h2>
      <div class="meeting-motions-list">
        ${decisions.map(d => `
          <a class="meeting-motion-row js-motion-row" href="${esc(decisionHash(meetingDate, d.id))}" data-id="${esc(d.id)}">
            <span class="row-id" style="min-width:36px;flex-shrink:0">${esc(d.id)}</span>
            <span class="meeting-motion-title">${esc(d.title)}</span>
            ${d.bloc ? badge('En bloc', 'badge-bloc') : ''}
            <span class="meeting-motion-arrow" aria-hidden="true">→</span>
          </a>`).join('')}
      </div>
    </div>`;

  el.querySelectorAll('.js-motion-row').forEach(row => {
    row.addEventListener('click', (e) => {
      if (!isPlainClick(e)) return;
      const d = decisions.find(x => x.id === row.dataset.id);
      if (!d) return;
      e.preventDefault();
      onDecisionClick(d, meetingDate);
    });
  });

  return el;
}
