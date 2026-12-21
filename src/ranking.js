/**
 * Top-10 open actions, ranked by code, not by the model.
 *
 * A model asked for "the most important actions" gives a different order each time and tends
 * to favour whatever it read last. The order here is fixed and explainable:
 *
 *   1. due date, earliest first (overdue items come first because their dates are earliest);
 *      items with no due date come after every dated item
 *   2. recency: most recent activity first
 *   3. people waiting: more first
 *   4. id, so ties always break the same way
 */

export const DEFAULT_TOP = 10;

function compareNullableAsc(a, b) {
  if (a && b) return a < b ? -1 : a > b ? 1 : 0;
  if (a) return -1;
  if (b) return 1;
  return 0;
}

function compareNullableDesc(a, b) {
  if (a && b) return a > b ? -1 : a < b ? 1 : 0;
  if (a) return -1;
  if (b) return 1;
  return 0;
}

export function compareActions(a, b) {
  return (
    compareNullableAsc(a.due ?? null, b.due ?? null) ||
    compareNullableDesc(a.lastActivity ?? null, b.lastActivity ?? null) ||
    (b.peopleWaiting ?? 0) - (a.peopleWaiting ?? 0) ||
    (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)
  );
}

/**
 * @param {object[]} items  Any items; only kind 'action' are ranked.
 * @param {{ today: string, top?: number }} options
 * @returns {object[]} ranked copies with rank, overdue and a one-line reason
 */
export function rankActions(items, { today, top = DEFAULT_TOP } = {}) {
  return (items ?? [])
    .filter((i) => i.kind === 'action')
    .slice()
    .sort(compareActions)
    .slice(0, top)
    .map((a, idx) => {
      const overdue = Boolean(a.due && today && a.due < today);
      const parts = [];
      parts.push(a.due ? `${overdue ? 'overdue since' : 'due'} ${a.due}` : 'no due date');
      if (a.peopleWaiting) parts.push(`${a.peopleWaiting} ${a.peopleWaiting === 1 ? 'person' : 'people'} waiting`);
      if (a.lastActivity) parts.push(`last activity ${a.lastActivity}`);
      return { ...a, rank: idx + 1, overdue, rankReason: parts.join(', ') };
    });
}
