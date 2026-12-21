/**
 * The successor's "take over" view: a first-week plan, people to meet, open actions.
 *
 * Built only from what was published: the shared items and the manager's sections. Nothing the
 * leaver kept back can appear here, because it was never in the input. The plan is
 * deterministic, so two successors with the same pack get the same plan.
 */

import { sharedItems } from './review.js';

export function buildTakeover({ review, managerSections = {}, managerRole = 'your manager' }) {
  const shared = sharedItems(review);
  const actions = review.sharedTopActions;
  const people = shared.filter((i) => i.kind === 'relationship');
  const meetings = shared.filter((i) => i.kind === 'meeting');
  const files = shared.filter((i) => i.kind === 'file');
  const priorities = managerSections.priorities ?? [];

  const days = [
    {
      day: 'Day 1',
      tasks: [
        'Read the priorities and what to stop doing, written by your manager.',
        `Meet ${managerRole} to confirm priority 1${priorities[0] ? `: ${String(priorities[0]).replace(/[.\s]+$/, '')}` : ''}.`,
      ],
    },
    {
      day: 'Day 2',
      tasks: [
        ...actions.slice(0, 3).map((a) => `Pick up ${a.id}: ${a.title} (${a.rankReason}).`),
        ...(meetings[0] ? [`Join ${meetings[0].title}${meetings[0].cadence ? ` (${meetings[0].cadence})` : ''}.`] : []),
      ],
    },
    {
      day: 'Day 3',
      tasks: people.slice(0, 3).map((p) => `Introduce yourself to the ${p.title}.`),
    },
    {
      day: 'Day 4',
      tasks: [
        ...people.slice(3).map((p) => `Introduce yourself to the ${p.title}.`),
        ...files.slice(0, 3).map((f) => `Open ${f.title} and check you have access.`),
      ],
    },
    {
      day: 'Day 5',
      tasks: [
        ...(actions.length > 3 ? [`Agree dates for the other ${actions.length - 3} open actions.`] : []),
        `Go through the ${review.gaps.length} gap${review.gaps.length === 1 ? '' : 's'} with ${managerRole}.`,
      ],
    },
  ].map((d) => ({ ...d, tasks: d.tasks.length ? d.tasks : ['Catch up and read the pack sources.'] }));

  return {
    firstWeek: days,
    peopleToMeet: people.map((p) => ({ id: p.id, who: p.title, why: p.mode === 'full' ? p.detail : '', sourceIds: p.sourceIds })),
    openActions: actions.map((a) => ({ id: a.id, rank: a.rank, title: a.title, why: a.rankReason, overdue: a.overdue, sourceIds: a.sourceIds })),
    meetings: meetings.map((m) => ({ id: m.id, title: m.title, cadence: m.cadence ?? '', sourceIds: m.sourceIds })),
  };
}
