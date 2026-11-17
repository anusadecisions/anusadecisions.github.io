// Hash routes. Kept apart from main.js so the views can build real hrefs
// without importing the router.

export const meetingHash  = (meetingDate) => `#/m/${encodeURIComponent(meetingDate)}`;
export const decisionHash = (meetingDate, id) =>
  `#/d/${encodeURIComponent(meetingDate)}/${encodeURIComponent(id)}`;

// A plain left click is handled in-app to keep the nav stack. Anything else
// (modifier keys, middle click) is left to the browser, so "open in new tab"
// works on every row.
export const isPlainClick = (e) =>
  !e.defaultPrevented && e.button === 0 && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey;

// decodeURIComponent throws on a mangled "%"; a bad link should fall through
// to "not found", not take the page down.
export function safeDecode(part) {
  try { return decodeURIComponent(part); } catch { return null; }
}
