/**
 * Citation guard: no source, no item.
 *
 * The agent proposes items and cites sources by id. The sources themselves (type, title, link,
 * date, sensitivity label) come from the Work IQ retrieval, never from the model's text. That
 * makes three checks possible in code:
 *
 *   no_source       the item cites nothing
 *   unknown_source  the item cites an id that was never retrieved (an invented citation); the
 *                   whole item is dropped, because an item built on one invented source cannot
 *                   be trusted on the others
 *   outside_window  every source is older than the look-back window
 *   untrusted_link  a source link is not https on an allowed Microsoft 365 host
 *
 * Dropped items never reach the summary, the review or the pack. They are counted and become a
 * plain gap: "2 possible items had no source I could show you and were left out."
 */

export const DEFAULT_ALLOWED_HOSTS = Object.freeze([
  'contoso.sharepoint.com',
  'contoso-my.sharepoint.com',
  'outlook.office.com',
  'teams.microsoft.com',
]);

export const SOURCE_TYPES = Object.freeze(['email', 'meeting', 'chat', 'file']);

export function isAllowedLink(url, allowedHosts = DEFAULT_ALLOWED_HOSTS) {
  try {
    const u = new URL(url);
    return u.protocol === 'https:' && allowedHosts.includes(u.hostname.toLowerCase()) && !u.username && !u.password;
  } catch {
    return false;
  }
}

/** Index sources by id. Duplicate ids are a retrieval error, not something to guess around. */
export function indexSources(sources) {
  const byId = new Map();
  for (const s of sources ?? []) {
    if (!s?.id) throw new TypeError('Every source needs an id');
    if (byId.has(s.id)) throw new TypeError(`Duplicate source id ${s.id}`);
    byId.set(s.id, s);
  }
  return byId;
}

/**
 * @param {object[]} items  Proposed items (validated against the extraction schema).
 * @param {Map<string, object>} sourcesById
 * @param {{ windowFrom?: string, allowedHosts?: string[] }} [options]
 * @returns {{ kept: object[], dropped: Array<{ id: string, kind: string, reason: string }> }}
 */
export function applyCitationGuard(items, sourcesById, { windowFrom, allowedHosts = DEFAULT_ALLOWED_HOSTS } = {}) {
  const kept = [];
  const dropped = [];
  for (const item of items ?? []) {
    const ids = [...new Set(item.sourceIds ?? [])];
    let reason = null;
    if (ids.length === 0) reason = 'no_source';
    else if (ids.some((id) => !sourcesById.has(id))) reason = 'unknown_source';
    else {
      const sources = ids.map((id) => sourcesById.get(id));
      if (sources.some((s) => !isAllowedLink(s.url, allowedHosts))) reason = 'untrusted_link';
      else if (windowFrom && sources.every((s) => !s.date || s.date < windowFrom)) reason = 'outside_window';
    }
    if (reason) dropped.push({ id: item.id, kind: item.kind, reason });
    else kept.push({ ...item, sourceIds: ids });
  }
  return { kept, dropped };
}

export const DROP_REASON_TEXT = Object.freeze({
  no_source: 'had no source I could show you',
  unknown_source: 'cited a source that was not in what I read',
  outside_window: 'only had sources older than the look-back window',
  untrusted_link: 'had a link outside Microsoft 365',
});
