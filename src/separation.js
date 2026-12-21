/**
 * Separation: who may write which part of the pack, and when.
 *
 * The leaver's sections come from their own work and their review. The manager writes what only
 * a manager can: priorities for the successor, what to stop doing, and answers to the gaps. The
 * successor adds their own notes after publication. Nobody edits anybody else's section, and an
 * agent acting for one of them has that person's rights, no more.
 *
 * The three people must be different. A manager who is also the successor would be reviewing
 * their own inheritance; that needs another person.
 */

export const SECTION_OWNERS = Object.freeze({
  actions: 'leaver',
  files: 'leaver',
  relationships: 'leaver',
  meetings: 'leaver',
  gaps: 'leaver',
  priorities: 'manager',
  stopDoing: 'manager',
  gapAnswers: 'manager',
  successorNotes: 'successor',
});

/** States in which each role's sections are open for editing. */
export const EDIT_WINDOWS = Object.freeze({
  leaver: ['draft', 'leaver_reviewed'],
  manager: ['shared_with_manager', 'manager_completed'],
  successor: ['published', 'successor_accepted'],
});

export function checkDistinctPeople(people) {
  const ids = ['leaver', 'manager', 'successor'].map((r) => String(people?.[r] ?? '').toLowerCase());
  if (ids.some((v) => !v)) return { ok: false, code: 'missing_person' };
  if (new Set(ids).size !== 3) return { ok: false, code: 'same_person_in_two_roles' };
  return { ok: true };
}

export function roleOf(people, upn) {
  const id = String(upn ?? '').toLowerCase();
  return ['leaver', 'manager', 'successor'].find((r) => String(people?.[r] ?? '').toLowerCase() === id) ?? null;
}

export function canEdit(role, section, state) {
  const owner = SECTION_OWNERS[section];
  if (!owner) return { ok: false, code: 'unknown_section' };
  if (owner !== role) return { ok: false, code: 'not_section_owner' };
  if (state && !EDIT_WINDOWS[role].includes(state)) return { ok: false, code: 'section_closed' };
  return { ok: true };
}

/**
 * Apply an edit to the sections object, returning a new object. Never mutates.
 * @returns {{ ok: true, sections: object } | { ok: false, code: string }}
 */
export function applySectionEdit(sections, { role, section, value, state }) {
  const check = canEdit(role, section, state);
  if (!check.ok) return check;
  return { ok: true, sections: { ...sections, [section]: value } };
}
