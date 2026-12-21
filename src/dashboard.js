/**
 * People-leader dashboard: handovers due, overdue and completed. Metadata only.
 *
 * The Handover Coordinator (Copilot Studio) shows HR and people leaders where handovers are,
 * not what is in them. Rows are built from an allow-list of fields; content never reaches the
 * dashboard because it is never in the stored record (retention.js) and never in this
 * function's output.
 */

const OPEN = ['draft', 'leaver_reviewed', 'shared_with_manager', 'manager_completed'];
const COMPLETED = ['published', 'successor_accepted'];

export const DASHBOARD_ROW_KEYS = Object.freeze(['id', 'role', 'team', 'leavingDate', 'dueDate', 'state', 'status', 'daysOverdue', 'waitingOn']);

const WAITING_ON = {
  draft: 'leaver',
  leaver_reviewed: 'leaver',
  shared_with_manager: 'manager',
  manager_completed: 'manager',
  published: 'successor',
  successor_accepted: null,
  withdrawn: null,
};

function daysBetween(a, b) {
  return Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86400000);
}

export function dashboardStatus(record, today) {
  if (record.state === 'withdrawn') return 'withdrawn';
  if (COMPLETED.includes(record.state)) return 'completed';
  if (OPEN.includes(record.state) && record.dueDate && record.dueDate < today) return 'overdue';
  return 'due';
}

/**
 * @param {object[]} records  Stored handover records.
 * @param {string} today  YYYY-MM-DD
 */
export function buildDashboard(records, today) {
  const rows = (records ?? []).map((r) => {
    const status = dashboardStatus(r, today);
    return {
      id: r.id,
      role: r.role,
      team: r.team,
      leavingDate: r.leavingDate,
      dueDate: r.dueDate,
      state: r.state,
      status,
      daysOverdue: status === 'overdue' ? daysBetween(r.dueDate, today) : 0,
      waitingOn: WAITING_ON[r.state] ?? null,
    };
  });
  const order = { overdue: 0, due: 1, completed: 2, withdrawn: 3 };
  rows.sort((a, b) => order[a.status] - order[b.status] || (a.dueDate < b.dueDate ? -1 : a.dueDate > b.dueDate ? 1 : 0) || (a.id < b.id ? -1 : 1));
  const totals = { due: 0, overdue: 0, completed: 0, withdrawn: 0 };
  for (const r of rows) totals[r.status] += 1;
  return { today, totals, rows };
}
