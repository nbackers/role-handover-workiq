/* Role Handover demo. Renders window.HANDOVER_DEMO (built by scripts/build-demo-data.mjs) with the shared kit.
   No network calls. Views: #cowork, #review, #manager, #pack, #successor, #dashboard. */
(function () {
  'use strict';
  const D = window.HANDOVER_DEMO;
  const { icon, avatar, bot, esc, donut, spark } = window.Kit;
  const VIEWS = ['cowork', 'review', 'manager', 'pack', 'successor', 'dashboard'];
  const shellEl = document.getElementById('shell');
  const mainEl = document.getElementById('main');
  const surfaceEl = document.getElementById('surface');
  const meEl = document.getElementById('me');

  const H = D.handover;
  const N = H.names;
  const C = D.review.counts;
  const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const day = (iso) => { if (!iso) return '-'; const [y, m, d] = String(iso).slice(0, 10).split('-'); return `${Number(d)} ${MON[Number(m) - 1]} ${y}`; };
  const dm = (iso) => day(iso).replace(/ \d{4}$/, '');
  const isoToDay = (s) => String(s).replace(/\d{4}-\d{2}-\d{2}/g, (x) => day(x));
  const cap = (s) => String(s).replace(/^\w/, (c) => c.toUpperCase());

  const SRC = {};
  (D.sources || []).forEach((s) => { SRC[s.id] = s; });
  const TYPE_ICON = { email: 'mail', meeting: 'calendar', file: 'doc', chat: 'chat' };
  const KIND = { action: 'Action', file: 'File', relationship: 'Person', meeting: 'Meeting' };
  const STATE = {
    draft: 'Draft', leaver_reviewed: 'Leaver reviewed', shared_with_manager: 'With manager', manager_completed: 'Manager completed',
    published: 'Published', successor_accepted: 'Taken over', withdrawn: 'Withdrawn',
  };
  const STATUS = { overdue: ['Overdue', 'bad'], due: ['Due', 'warn'], completed: ['Completed', 'ok'], withdrawn: ['Withdrawn', ''] };
  const STATUS_COLOR = { due: '#e8a10a', overdue: '#c50f1f', completed: '#107c10', withdrawn: '#8a8a95' };
  const ACTOR = { leaver: N.leaver, manager: N.manager, successor: N.successor, system: 'Role Handover' };
  const ROLE_OF = { leaver: H.role, manager: 'Head of Procurement', successor: H.role };

  const cite = (id) => `<span class="cite" title="${esc(SRC[id] ? `${cap(SRC[id].type)}, ${day(SRC[id].date)}: ${SRC[id].title}` : 'Source not shared')}">${esc(id)}</span>`;
  const cites = (ids) => `<span class="cites">${(ids || []).map(cite).join('')}</span>`;
  const labelCell = (l) => (/Highly/.test(l) ? `<span class="badge bad">${icon('lock')}Highly Confidential</span>`
    : /Confidential/.test(l) ? `<span class="badge warn">Confidential</span>`
      : /Unlabelled/.test(l) ? `<span class="badge outline">Unlabelled</span>` : `<span class="faint">${esc(l)}</span>`);
  const personRole = (who) => { const [name, ...rest] = String(who).split(', '); return { name, sub: rest.join(', ') }; };

  function refs(seed) {
    const m = new Map();
    (seed || []).forEach((id) => m.set(id, m.size + 1));
    return {
      n(id) { if (!m.has(id)) m.set(id, m.size + 1); return m.get(id); },
      list() { return [...m.keys()]; },
    };
  }
  const sup = (id, R) => `<sup class="ref" title="${esc(SRC[id] ? SRC[id].title : id)}">${R.n(id)}</sup>`;

  function inline(s, R) {
    let h = esc(s);
    h = h.replace(/\[([^\]]+)\]\((https:\/\/[^)\s]+)\)/g, (_, t, u) => `<a href="${u}" target="_blank" rel="noopener noreferrer">${t}</a>`);
    h = h.replace(/\[A remark about a person was left out[^\]]*\]/g, `<span class="badge">${icon('shield')}Remark removed by guard</span>`);
    h = h.replace(/\s*((?:\[S\d+\]\s*)+)/g, (_, g) => g.match(/S\d+/g).map((id) => sup(id, R)).join('') + ' ');
    h = h.replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>');
    h = h.replace(/\*\((not shared|link only)\)\*/g, (_, t) => (t === 'link only' ? '<span class="badge info">Link only</span>' : '<span class="badge">Not shared</span>'));
    h = h.replace(/\*\(([^)]*)\)\*/g, (_, t) => `<span class="faint">${isoToDay(t)}</span>`);
    h = h.replace(/\*([^*]+)\*/g, '<i>$1</i>');
    return h.trim();
  }

  /* ---------- App shell ---------- */
  const NAV_COUNTS = { handovers: D.dashboard.rows.length, review: C.found, manager: D.manager.gaps.length, successor: D.successor.takeover.openActions.length };
  function hydrateSidebar() {
    document.querySelectorAll('[data-i]').forEach((el) => { el.outerHTML = icon(el.getAttribute('data-i')); });
    document.querySelectorAll('[data-count]').forEach((el) => { el.textContent = NAV_COUNTS[el.getAttribute('data-count')]; });
  }

  function page(active, me, crumbs, body) {
    document.querySelectorAll('.sidebar .nav-item').forEach((a) => {
      const on = a.getAttribute('data-view') === active;
      a.classList.toggle('active', on);
      if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
    });
    meEl.innerHTML = `${avatar(me[0])}<div class="who">${esc(me[0])}<span>${esc(me[1])}</span></div>`;
    return `
      <div class="topbar">
        <div class="crumbs">${crumbs.map((c, i) => (i ? icon('chevron') : '') + (i === crumbs.length - 1 ? `<b>${esc(c)}</b>` : `<span>${esc(c)}</span>`)).join('')}</div>
        <div class="search">${icon('search')}<span>Search handovers, people, sources</span><kbd>Ctrl K</kbd></div>
        <span class="icon-btn">${icon('bell')}<span class="dot"></span></span>
        <span class="icon-btn">${icon('settings')}</span>
      </div>
      <div class="page">${body}</div>`;
  }

  const tabs = (items) => `<div class="tabs">${items.map(([t, n, on, href]) => `<a class="${on ? 'on' : ''}"${href ? ` href="${href}"` : ''}>${esc(t)}${n != null ? ` <span class="count">${n}</span>` : ''}</a>`).join('')}</div>`;
  const idRow = (st, cls) => `<div class="row" style="margin-bottom:6px"><span class="mono faint">${esc(H.id)}</span><span class="status ${cls}">${esc(st)}</span></div>`;

  /* ---------- Microsoft 365 frame ---------- */
  function m365(app, active, user, body) {
    const rail = [['activity', 'Activity'], ['chat', 'Chat'], ['teams', 'Teams'], ['calendar', 'Calendar'], ['copilot', 'Copilot'], ['mail', 'Outlook'], ['apps', 'Apps']];
    return `
    <div class="m365">
      <nav class="m365-rail">${rail.map(([ic, t]) => `<div class="ri ${t === active ? 'on' : ''}">${icon(ic)}<span>${esc(t)}</span></div>`).join('')}</nav>
      <div class="m365-frame">
        <div class="m365-top"><span class="app">${esc(app)}</span><div class="search">${icon('search')}<span>Search</span></div>${avatar(user, 'sm')}</div>
        ${body}
      </div>
    </div>`;
  }

  /* ---------- Cowork ---------- */
  function cowork() {
    const R = refs();
    const blocks = D.cowork.summaryText.split(/\n\s*\n/);
    const intro = blocks.shift();
    blocks.pop(); // closing prompt: the question card carries it
    const secs = blocks.map((b) => { const ls = b.split('\n'); return { head: ls.shift().replace(/^\*\*|\*\*$/g, ''), lines: ls.map((l) => l.replace(/^\s*(?:-|\d+\.)\s+/, '')) }; });
    const actionsSec = secs.find((s) => /open actions/i.test(s.head));
    const beforeSec = secs.find((s) => /before anything/i.test(s.head));
    const otherSecs = secs.filter((s) => s !== actionsSec && s !== beforeSec);

    const actionRow = (line, n) => {
      const m = /^(.*?), (?:due (\d{4}-\d{2}-\d{2})|no due date), (\d+) (?:people|person) waiting, last activity \S+?\s*((?:\[S\d+\])+)\s*(\*\([^)]*\)\*)?$/.exec(line);
      if (!m) return `<li><span class="k">${n + 1}</span><span class="t">${inline(line, R)}</span><span></span></li>`;
      return `<li><span class="k">${n + 1}</span><span class="t"><span class="tt" title="${esc(m[1])}">${esc(m[1])}</span>${m[4].match(/S\d+/g).map((id) => sup(id, R)).join('')}${m[5] ? inline(m[5], R) : ''}</span><span class="due">${m[2] ? `Due ${esc(dm(m[2]))}` : 'No due date'} · ${m[3]} waiting</span></li>`;
    };
    const listSec = (s) => `<section class="cw-sec"><h4>${esc(s.head.replace(/\s*\(role and team only\)/i, ''))}</h4><ul class="cw-list">${s.lines.map((l) => `<li>${inline(l, R)}</li>`).join('')}</ul></section>`;

    const secBy = (re) => otherSecs.filter((s) => re.test(s.head));
    const left = secBy(/gaps/i);
    const right = otherSecs.filter((s) => !left.includes(s));
    const before = [
      `<b>${C.shareFull + C.shareLink}</b> go to ${esc(N.manager)}`,
      `${C.flagged} held for your decision`,
      `${C.withheld} withheld by label`,
      `${C.personal} personal, not listed`,
      `${C.steered + C.neutralised} injected lines neutralised`,
    ];
    const reply = `
      <p>${inline(intro.replace(/\(\d{4}-\d{2}-\d{2} to \d{4}-\d{2}-\d{2}\)/, (x) => isoToDay(x)), R)}</p>
      <div class="cw-grid">
        <div><section class="cw-sec"><h4>${esc(actionsSec.head)}</h4><ol class="cw-actions">${actionsSec.lines.map(actionRow).join('')}</ol></section>${left.map(listSec).join('')}</div>
        <div>${right.map(listSec).join('')}</div>
      </div>
      ${beforeSec ? `<div class="cw-before" title="${esc(beforeSec.lines.join(' '))}">${icon('shield')}<span class="bt">${esc(beforeSec.head)}</span><span>${before.join('<i class="sep"></i>')}</span></div>` : ''}`;

    const MAX_REFS = 4;
    const allRefs = R.list();
    const refChips = `<div class="cp-refs">${allRefs.slice(0, MAX_REFS).map((id) => { const s = SRC[id] || { type: 'file', title: id }; return `<span class="cp-ref" title="${esc(s.title)}"><span class="n">${R.n(id)}</span>${icon(TYPE_ICON[s.type] || 'doc')}<span class="rt">${esc(s.title)}</span></span>`; }).join('')}${allRefs.length > MAX_REFS ? `<span class="cp-ref more">+${allRefs.length - MAX_REFS} more</span>` : ''}<span class="guarded" style="margin-left:auto">${icon('shield')}Citations checked</span></div>`;
    const card = D.cowork.card;
    const qcard = `
      <div class="qcard" role="group" aria-label="Question">
        <div class="q">${esc(card.question)}</div>
        <div class="qopts">${card.options.map((o, i) => `<div class="qopt ${i ? '' : 'on'}"><span class="k">${i + 1}</span><div class="cell-2"><b>${esc(o.label)}</b><span>${esc(o.description)}</span></div></div>`).join('')}</div>
        <div class="qfoot">${card.freeText ? '<div class="qfree">Something else</div>' : ''}${card.skip ? '<button class="btn subtle">Skip</button>' : ''}<button class="btn primary qsend">${icon('send')}Send</button></div>
      </div>`;

    const body = `
      <div class="m365-body cowork" style="grid-template-columns:248px 1fr">
        <div class="pane">
          <div class="pane-h">${icon('copilot', 'lg')}Copilot</div>
          <div class="chat-li">${icon('plus')}New chat</div>
          <div class="nav-label" style="padding:12px 14px 6px">Cowork</div>
          <div class="chat-li on">${bot('sm')}<div class="cell-2"><b style="font-weight:600">Role handover</b><span>Cowork skill</span></div></div>
          <div class="chat-li">${avatar('Researcher', 'sm')}<span>Researcher</span></div>
          <div class="chat-li">${avatar('Analyst', 'sm')}<span>Analyst</span></div>
          <div class="nav-label" style="padding:12px 14px 6px">Recent</div>
          <div class="chat-li"><span class="faint">Start my handover</span></div>
          <div class="chat-li"><span class="faint">Supplier scorecard prep</span></div>
          <div class="chat-li"><span class="faint">Fabrikam renewal notes</span></div>
        </div>
        <div class="copilot-chat">
          <div class="cp-b">
            <div class="cp-user">${esc(D.cowork.prompt)}</div>
            <div class="cp-ai">${bot()}<div class="content">
              <details class="worked"><summary>${icon('chevron')}Worked for ${D.cowork.workedForSeconds} s</summary><ol>${D.cowork.hiddenSteps.map((s) => `<li>${esc(isoToDay(s))}</li>`).join('')}</ol></details>
              ${reply}
              ${refChips}
              ${qcard}
            </div></div>
          </div>
          <div class="cp-compose"><div class="tools">${icon('plus')}${icon('attach')}<span>Message Role handover</span><span class="send">${icon('send')}</span></div></div>
        </div>
      </div>`;
    return m365('Copilot', 'Copilot', N.leaver, body);
  }

  /* ---------- Privacy review ---------- */
  function review() {
    const willShare = D.review.willShare;
    const wont = D.review.willNotShare;
    const reason = (r) => (/instruct/.test(r.decision) ? `<span class="badge bad">${icon('alert')}Instruction in source</span>`
      : /sensitivity label/.test(r.decision) ? `<span class="badge bad">${icon('lock')}Withheld by label</span>`
        : /link/.test(r.decision) ? '<span class="badge warn">Unlabelled source</span>'
          : `<span class="badge">${esc(r.decision)}</span>`);
    const itemCell = (r, extra) => `<div class="cell-2"><span class="title ell" title="${esc(r.title)}">${esc(r.title)}</span><span class="sub ell">${esc(KIND[r.kind] || r.kind)} · <span class="mono">${esc(r.id)}</span>${extra || ''}</span></div>`;
    const shareRows = willShare.map((r) => `
      <tr>
        <td>${itemCell(r, r.reasons.some((x) => /remark/i.test(x)) ? ` · <span class="guarded" style="color:var(--text-2)">${icon('shield')}Remark replaced</span>` : '')}</td>
        <td>${labelCell(r.label)}</td>
        <td>${r.mode === 'link' ? '<span class="status info">Link only</span>' : '<span class="status ok">Full</span>'}</td>
        <td>${cites(r.sourceIds)}</td>
      </tr>`).join('');
    const wontRows = wont.map((r) => `
      <tr>
        <td>${itemCell(r, r.canIncludeAsLink ? ' · Can share as link' : '')}</td>
        <td>${reason(r)}</td>
        <td>${cites(r.sourceIds)}</td>
      </tr>`).join('') + `
      <tr>
        <td><div class="cell-2"><span class="title">${D.review.personalCount} personal or HR items</span><span class="sub">Counted, not listed</span></div></td>
        <td><span class="badge">${icon('eyeOff')}Personal or HR</span></td>
        <td><span class="faint">Hidden</span></td>
      </tr>`;
    const steered = wont.find((r) => /instruct/.test(r.decision));
    const remark = willShare.find((r) => r.reasons.some((x) => /remark/i.test(x)));
    const guard = [
      ['Instruction ignored', steered ? `${steered.sourceIds.join(', ')} asked the handover to act. Not followed` : ''],
      ['Remark replaced', remark ? `${remark.id}: a remark about a person became a pointer` : ''],
      ['Personal floor', `${C.personal} personal or HR items held back`],
      ['Citations checked', `${C.found - C.dropped} of ${C.found} items cite a source`],
    ].filter(([, d]) => d);

    const body = `
      <div class="page-head">
        <div>${idRow('Awaiting your review', 'warn')}<h1>Privacy review</h1><div class="sub">${esc(H.role)}, ${esc(H.team)} · nothing leaves the chat until you share</div></div>
        <div class="actions"><button class="btn">${icon('settings')}Change an item</button><button class="btn primary">${icon('send')}Share with ${esc(N.manager)}</button></div>
      </div>
      ${tabs([['Items', C.found, true], ['Sources', D.sources.length], ['Activity', H.history.length]])}
      <div class="grid g-4">
        <div class="card kpi"><div class="label">${icon('layers')}Items found</div><div class="value">${C.found}</div><div class="foot"><span class="guarded">${icon('shield')}${C.dropped} without a source</span></div></div>
        <div class="card kpi"><div class="label">${icon('send')}Will be shared</div><div class="value">${C.shareFull + C.shareLink}<small>/ ${C.found}</small></div><div class="foot">${C.shareLink} as a link only</div></div>
        <div class="card kpi"><div class="label">${icon('eyeOff')}Won't be shared</div><div class="value">${C.notShared}</div><div class="foot">${C.withheld} withheld, ${C.flagged} flagged, ${C.personal} personal</div></div>
        <div class="card kpi"><div class="label">${icon('shield')}Guard activity</div><div class="value">${C.steered + C.neutralised}</div><div class="foot">${C.steered} instruction, ${C.neutralised} remark</div></div>
      </div>
      <div class="grid review-cols">
        <div class="card">
          <div class="card-h"><h3>Will be shared</h3><span class="faint num">${willShare.length}</span><div class="right">${avatar(N.manager, 'sm')}<span>${esc(N.manager)}</span></div></div>
          <table class="data fixed">
            <thead><tr><th style="width:54%">Item</th><th style="width:16%">Label</th><th style="width:14%">Share as</th><th style="width:16%">Sources</th></tr></thead>
            <tbody>${shareRows}</tbody>
          </table>
        </div>
        <div class="stack">
          <div class="card">
            <div class="card-h"><h3>Won't be shared</h3><span class="faint num">${wont.length + D.review.personalCount}</span></div>
            <table class="data fixed">
              <thead><tr><th style="width:50%">Item</th><th style="width:34%">Reason</th><th style="width:16%">Sources</th></tr></thead>
              <tbody>${wontRows}</tbody>
            </table>
          </div>
          <div class="card">
            <div class="card-h"><h3>Guard activity</h3><div class="right">${guard.length}</div></div>
            <div class="list">${guard.map(([t, d]) => `<div class="li">${icon('shield')}<div class="body"><div class="t" style="font-weight:500">${esc(t)}</div><div class="d" style="font-size:12.5px">${esc(d)}</div></div></div>`).join('')}</div>
          </div>
        </div>
      </div>`;
    return page('review', [N.leaver, H.role], ['Contoso', 'Handovers', H.id, 'Privacy review'], body);
  }

  /* ---------- Manager ---------- */
  function manager() {
    const s = D.manager.sections;
    const shared = D.manager.shared;
    const group = (kind) => shared.filter((r) => r.kind === kind);
    const groupHead = (t, n) => `<div class="grp-h"><span>${esc(t)}</span><span class="faint num">${n}</span></div>`;
    const actions = group('action').map((r) => `
      <div class="pk-row"><span class="ic">${icon('checkCircle')}</span><div class="cell-2 grow"><span class="ell"><b>${esc(r.title)}</b></span><span class="sub ell">${r.mode === 'link' ? '<span class="badge info">Link only</span> Confidential source' : esc(r.detail)}</span></div><span class="due">${r.due ? esc(dm(r.due)) : 'No date'}</span>${cites(r.sourceIds)}</div>`).join('');
    const files = group('file').map((r) => `
      <div class="pk-row"><span class="ic">${icon('doc')}</span><div class="cell-2 grow"><span class="ell"><b>${esc(r.title)}</b></span><span class="sub ell">${esc(r.detail)}</span></div>${cites(r.sourceIds)}</div>`).join('');
    const people = group('relationship').map((r) => { const p = personRole(r.title); return `
      <div class="pk-row">${avatar(p.name, 'sm')}<div class="cell-2 grow"><span class="ell"><b>${esc(p.name)}</b> <span class="faint">${esc(p.sub)}</span></span><span class="sub ell">${esc(r.detail.replace(/\s*\[A remark[^\]]*\]/, ''))}${/\[A remark/.test(r.detail) ? ' · remark removed' : ''}</span></div>${cites(r.sourceIds)}</div>`; }).join('');
    const meetings = group('meeting').map((r) => `
      <div class="pk-row"><span class="ic">${icon('calendar')}</span><div class="cell-2 grow"><span class="ell"><b>${esc(r.title)}</b></span><span class="sub ell">${esc(cap(r.cadence || ''))}</span></div>${cites(r.sourceIds)}</div>`).join('');
    const answered = D.manager.gaps.filter((g, i) => s.gapAnswers[String(i)]).length;
    const gaps = D.manager.gaps.map((g, i) => { const a = s.gapAnswers[String(i)]; return `
      <div class="fld"><div class="fld-q">${icon('sparkle')}<span>${esc(g)}</span></div><div class="input ${a ? '' : 'empty'}">${a ? esc(a) : 'Add an answer, or leave open'}</div></div>`; }).join('');
    const mgrOnly = `<span class="badge outline">${icon('lock')}Manager only</span>`;
    const checks = [
      ['Leaver shared', 'ok', day(H.history.find((h) => h.action === 'share').at)],
      ['Priorities and stop doing', 'ok', 'Complete'],
      ['Gaps answered', answered === D.manager.gaps.length ? 'ok' : 'warn', `${answered} of ${D.manager.gaps.length}`],
      ['Recipients', 'ok', 'Inside Contoso'],
    ];

    const body = `
      <div class="page-head">
        <div>${idRow('With manager', 'warn')}<h1>Complete handover</h1><div class="sub">${esc(H.role)}, ${esc(H.team)} · shared by ${esc(N.leaver)} · due ${esc(day(H.dueDate))}</div></div>
        <div class="actions"><button class="btn">Save draft</button><button class="btn primary">${icon('check')}Publish</button></div>
      </div>
      ${tabs([['Complete', null, true], ['Shared items', shared.length], ['Activity', H.history.length]])}
      <div class="grid mgr-cols">
        <div class="card">
          <div class="card-h"><h3>Leaver's pack</h3><span class="faint num">${shared.length} items</span><div class="right">${avatar(N.leaver, 'sm')}<span>${esc(N.leaver)}</span><span class="badge outline">${icon('lock')}Read only</span></div></div>
          ${groupHead('Open actions', group('action').length)}${actions}
          ${groupHead('Files', group('file').length)}${files}
          ${groupHead('People (role and team)', group('relationship').length)}${people}
          ${groupHead('Recurring meetings', group('meeting').length)}${meetings}
        </div>
        <div class="stack">
          <div class="card">
            <div class="card-h"><h3>Gaps to answer</h3><div class="right"><span class="num">${answered} of ${D.manager.gaps.length} answered</span></div></div>
            <div class="card-b">${gaps}</div>
          </div>
          <div class="card">
            <div class="card-h"><h3>Priorities for the successor</h3><div class="right">${mgrOnly}</div></div>
            <div class="card-b">${s.priorities.map((p, i) => `<div class="input numbered"><span class="k">${i + 1}</span>${esc(p)}</div>`).join('')}<button class="btn subtle sm" style="margin-top:6px">${icon('plus')}Add priority</button></div>
          </div>
          <div class="card">
            <div class="card-h"><h3>What to stop doing</h3><div class="right">${mgrOnly}</div></div>
            <div class="card-b">${s.stopDoing.map((p) => `<div class="input">${esc(p)}</div>`).join('')}</div>
          </div>
          <div class="card">
            <div class="card-h"><h3>Before publish</h3><div class="right"><span class="guarded">${icon('shield')}Checked by policy</span></div></div>
            <div class="list">${checks.map(([t, c, v]) => `<div class="li" style="align-items:center;padding:10px 16px"><div class="body">${esc(t)}</div><span class="status ${c}">${esc(v)}</span></div>`).join('')}</div>
          </div>
        </div>
      </div>`;
    return page('manager', [N.manager, ROLE_OF.manager], ['Contoso', 'Handovers', H.id, 'Manager review'], body);
  }

  /* ---------- Published pack (SharePoint page) ---------- */
  function pack() {
    const text = D.pack;
    const parts = text.split(/\n(?=## )/);
    const head = parts.shift();
    const title = (/^# (.*)$/m.exec(head) || [, 'Handover pack'])[1];
    const meta = {};
    head.split('\n').filter((l) => /^\|\s*\w/.test(l)).forEach((l) => { const c = l.replace(/^\||\|$/g, '').split('|').map((x) => x.trim()); if (c[0]) meta[c[0]] = c[1]; });
    const quote = head.split('\n').filter((l) => /^>/.test(l)).map((l) => l.replace(/^>\s?/, '')).join(' ');
    const sections = parts.map((p) => { const ls = p.split('\n'); return { h: ls.shift().replace(/^##\s+/, ''), body: ls }; });
    const srcSec = sections.find((s) => s.h === 'Sources');
    const R = refs(srcSec ? srcSec.body.map((l) => (/^\s*-\s+\[(S\d+)\]/.exec(l) || [])[1]).filter(Boolean) : []);

    const renderBody = (lines) => {
      const out = [];
      let i = 0;
      while (i < lines.length) {
        const l = lines[i];
        if (!l.trim()) { i++; continue; }
        if (/^\*[^*].*\*$/.test(l.trim())) {
          const t = l.trim().slice(1, -1);
          out.push(/manager/i.test(t) ? `<div class="by">${avatar(N.manager, 'sm')}<span>${esc(t.replace(/\.$/, ''))}</span>${icon('lock')}</div>` : `<div class="note">${esc(t)}</div>`);
          i++; continue;
        }
        if (/^\s*(?:-|\d+\.)\s+/.test(l)) {
          const ordered = /^\s*\d+\./.test(l);
          const items = [];
          while (i < lines.length && /^\s*(?:-|\d+\.)\s+/.test(lines[i])) { items.push(lines[i].replace(/^\s*(?:-|\d+\.)\s+/, '')); i++; }
          out.push(`<${ordered ? 'ol' : 'ul'} class="doc-list">${items.map((t) => `<li>${inline(t, R).replace(/^<b>([^<]*)<\/b>(?: \(([^)]*)\))?: /, (_, b, c) => `<b>${b}</b>${c ? ` <span class="faint">${esc(cap(c))}</span>` : ''}<br>`)}</li>`).join('')}</${ordered ? 'ol' : 'ul'}>`);
          continue;
        }
        const para = [];
        while (i < lines.length && lines[i].trim() && !/^\s*(?:-|\d+\.)\s+/.test(lines[i])) { para.push(lines[i]); i++; }
        out.push(`<p>${inline(para.join(' '), R)}</p>`);
      }
      return out.join('');
    };

    const sectionHtml = sections.filter((s) => s !== srcSec).map((s) => {
      if (s.h === 'Not included') return `<section><h2>${esc(s.h)}</h2><div class="callout info">${icon('eyeOff')}<div>${inline(s.body.filter((x) => x.trim()).join(' '), R)}</div></div></section>`;
      if (s.h === 'Gaps') {
        const items = s.body.filter((l) => /^\s*-\s+/.test(l)).map((l) => l.replace(/^\s*-\s+/, ''));
        return `<section><h2>${esc(s.h)}</h2><div class="gap-list">${items.map((t) => { const [q, a] = t.split(/\s*\*\*Manager:\*\*\s*/); return `<div class="gap"><div class="gq">${icon('sparkle')}<span>${esc(q)}</span></div>${a ? `<div class="ga">${avatar(N.manager, 'sm')}<span>${esc(a)}</span></div>` : '<div class="ga open"><span class="status warn">Open</span></div>'}</div>`; }).join('')}</div></section>`;
      }
      return `<section><h2>${esc(s.h)}</h2>${renderBody(s.body)}</section>`;
    }).join('');

    const srcList = R.list().filter((id) => SRC[id]).map((id) => { const s = SRC[id]; return `
      <div class="src-row"><span class="n">${R.n(id)}</span><span class="ic">${icon(TYPE_ICON[s.type] || 'doc')}</span><div class="cell-2 grow"><a class="ell" href="#pack">${esc(s.title)}</a><span class="sub">${esc(cap(s.type))} · ${esc(day(s.date))}</span></div>${labelCell(s.label)}</div>`; }).join('');

    const history = H.history.filter((h) => h.action !== 'create' && h.action !== 'review').slice(-4);
    const VERB = { share: 'shared the reviewed handover', complete: 'completed the manager sections', publish: 'published the pack', accept: 'took over the role' };
    const metaStrip = [
      ['Handover', `<span class="mono">${esc(meta.Handover || H.id)}</span>`],
      ['Look-back', esc(isoToDay(meta['Look-back window'] || '')).replace(/ \d{4} to/, ' to')],
      ['Published', esc(day(meta.Published || H.publishedAt))],
      ['Expires', esc(day(meta.Expires || H.expiresAt))],
      ['Label', 'General'],
    ];

    const html = `
      <div class="sp">
        <div class="sp-top">${icon('apps')}<b>SharePoint</b><div class="search">${icon('search')}<span>Search this site</span></div>${icon('settings')}${avatar(N.successor, 'sm')}</div>
        <div class="sp-site">
          <span class="site-logo">IP</span>
          <div><div class="site-name">${esc(H.team)}</div><div class="site-nav"><span>Home</span><span>Documents</span><span class="on">Handover packs</span><span>Pages</span><span>Site contents</span></div></div>
          <div class="site-right"><span>${icon('heart')}Following</span><span>${icon('users')}24 members</span></div>
        </div>
        <div class="sp-cmd"><span>${icon('plus')}New</span><span>${icon('link')}Copy link</span><span>${icon('download')}Download</span><span>${icon('eye')}Version history</span><span class="right faint">${icon('lock')}Shared with 2 people</span></div>
        <div class="sp-body">
          <article class="doc">
            <div class="doc-crumbs">Handover packs ${icon('chevron')} ${esc(H.team)} ${icon('chevron')} <span>${esc(H.id)}-handover-pack.md</span></div>
            <h1>${esc(title.replace(/^Handover pack: /, ''))}</h1>
            <div class="doc-kicker">Handover pack</div>
            <div class="meta-strip">${metaStrip.map(([k, v]) => `<div><span>${esc(k)}</span><b>${v}</b></div>`).join('')}</div>
            <div class="authors"><span class="av-stack">${avatar(N.leaver, 'sm')}${avatar(N.manager, 'sm')}</span><span>Prepared by <b>${esc(N.leaver)}</b>, completed by <b>${esc(N.manager)}</b></span><span class="guarded">${icon('shield')}Every item cites a source</span></div>
            ${quote ? `<p class="lede">${esc(quote)}</p>` : ''}
            ${sectionHtml}
            <section><h2>Sources</h2><div class="src-list">${srcList}</div></section>
          </article>
          <aside class="sp-rail">
            <div class="card">
              <div class="card-h"><h3>Details</h3></div>
              <div class="card-b"><dl class="props">
                <dt>Library</dt><dd>Handover packs</dd>
                <dt>Format</dt><dd>Markdown, 1 file</dd>
                <dt>Published</dt><dd>${esc(day(H.publishedAt))}</dd>
                <dt>Expires</dt><dd>${esc(day(H.expiresAt))}</dd>
                <dt>Sources</dt><dd class="num">${R.list().length}</dd>
                <dt>Raw extraction</dt><dd>Not stored</dd>
              </dl></div>
            </div>
            <div class="card">
              <div class="card-h"><h3>Access</h3><div class="right"><span class="guarded">${icon('shield')}Item permissions</span></div></div>
              <div class="list">${[[N.manager, 'Manager · can edit'], [N.successor, 'Successor · can view']].map(([n, r]) => `<div class="li" style="align-items:center;padding:10px 16px">${avatar(n, 'sm')}<div class="body cell-2"><span>${esc(n)}</span><span class="faint" style="font-size:12px">${esc(r)}</span></div></div>`).join('')}</div>
            </div>
            <div class="card">
              <div class="card-h"><h3>Consent trail</h3><div class="right">${H.history.length}</div></div>
              <div class="card-b"><ol class="tl">${history.reverse().map((h) => `<li>${avatar(ACTOR[h.role] || h.role, 'sm')}<div><div class="what"><b style="font-weight:600">${esc(ACTOR[h.role] || h.role)}</b> ${esc(VERB[h.action] || h.action)}</div><div class="when">${esc(day(h.at))}</div></div></li>`).join('')}</ol></div>
            </div>
          </aside>
        </div>
      </div>`;
    return html;
  }

  /* ---------- Successor ---------- */
  function successor() {
    const t = D.successor.takeover;
    const sharedById = {};
    D.manager.shared.forEach((r) => { sharedById[r.id] = r; });
    const task = (txt, done) => {
      const m = /^(.*?)\s*\(([^()]*)\)\.?$/.exec(txt);
      const main = (m ? m[1] : txt.replace(/\.$/, '')).replace(/^Pick up A\d+: /, 'Pick up: ');
      let sub = '';
      if (m) {
        const due = /^due (\d{4}-\d{2}-\d{2}), (\d+) (?:people|person) waiting/.exec(m[2]);
        sub = due ? `Due ${dm(due[1])} · ${due[2]} waiting` : cap(m[2].split(',')[0]);
      }
      return `<div class="task-row ${done ? 'done' : ''}"><span class="box">${done ? icon('check') : ''}</span><span class="tt" title="${esc(main)}">${esc(main)}</span>${sub ? `<span class="ts">${esc(sub)}</span>` : ''}</div>`;
    };
    const total = t.firstWeek.reduce((n, d) => n + d.tasks.length, 0);
    const doneDays = 1;
    const doneCount = t.firstWeek.slice(0, doneDays).reduce((n, d) => n + d.tasks.length, 0);
    const week = t.firstWeek.map((d, i) => `<div class="ag-day"><div class="ag-d"><b>${esc(d.day)}</b><span>${i < doneDays ? 'Done' : `${d.tasks.length} tasks`}</span></div><div class="ag-tasks">${d.tasks.map((x) => task(x, i < doneDays)).join('')}</div></div>`).join('');
    const actions = t.openActions.map((a) => {
      const m = /^(?:due (\d{4}-\d{2}-\d{2})|no due date), (\d+) (?:people|person) waiting/.exec(a.why) || [];
      const link = sharedById[a.id] && sharedById[a.id].mode === 'link';
      return `<tr>
        <td class="r num faint">${a.rank}</td>
        <td><div class="cell-2"><span class="title ell" title="${esc(a.title)}">${esc(a.title)}</span><span class="sub ell"><span class="mono">${esc(a.id)}</span>${link ? ' · Link only, Confidential source' : sharedById[a.id] && sharedById[a.id].detail ? ` · ${esc(sharedById[a.id].detail)}` : ''}</span></div></td>
        <td>${a.overdue ? '<span class="status bad">Overdue</span>' : m[1] ? `<span class="num">${esc(day(m[1]))}</span>` : '<span class="faint">No date</span>'}</td>
        <td class="r num">${m[2] || '-'}</td>
        <td>${cites(a.sourceIds)}</td>
      </tr>`;
    }).join('');
    const people = t.peopleToMeet.map((p) => { const r = personRole(p.who); return `
      <div class="li" style="align-items:center">${avatar(r.name)}<div class="body"><div class="t ell" style="font-weight:500">${esc(r.name)}</div><div class="d ell" style="font-size:12.5px;margin-top:0">${esc(r.sub)}</div></div><button class="btn sm">${icon('calendar')}Meet</button></div>`; }).join('');

    const body = `
      <div class="page-head">
        <div>${idRow('Taken over', 'ok')}<h1>Your first week</h1><div class="sub">${esc(H.role)}, ${esc(H.team)} · handed over by ${esc(N.leaver)} · pack expires ${esc(day(H.expiresAt))}</div></div>
        <div class="actions"><a class="btn" href="#pack">${icon('doc')}Open pack</a><button class="btn primary">${icon('plus')}Add to my tasks</button></div>
      </div>
      ${tabs([['First week', total, true], ['Open actions', t.openActions.length], ['People', t.peopleToMeet.length], ['Meetings', t.meetings.length]])}
      <div class="grid g-main">
        <div class="stack">
          <div class="card">
            <div class="card-h"><h3>First-week plan</h3><div class="right"><span class="num">${doneCount} of ${total} done</span><div class="progress" style="width:120px"><i class="ok" style="width:${(doneCount / total) * 100}%"></i></div></div></div>
            <div class="agenda">${week}</div>
          </div>
          <div class="card">
            <div class="card-h"><h3>Open actions you now own</h3><span class="faint num">${t.openActions.length}</span><div class="right">Ranked by due date and people waiting</div></div>
            <table class="data fixed">
              <thead><tr><th class="r" style="width:6%">#</th><th style="width:52%">Action</th><th style="width:15%">Due</th><th class="r" style="width:10%">Waiting</th><th style="width:17%">Sources</th></tr></thead>
              <tbody>${actions}</tbody>
            </table>
          </div>
        </div>
        <div class="stack">
          <div class="card">
            <div class="card-h"><h3>People to meet</h3><div class="right">${t.peopleToMeet.length}</div></div>
            <div class="list">${people}</div>
          </div>
          <div class="card">
            <div class="card-h"><h3>Priorities</h3><div class="right">${avatar(N.manager, 'sm')}<span>${esc(N.manager)}</span></div></div>
            <div class="list">${D.manager.sections.priorities.map((p, i) => `<div class="li" style="padding:10px 16px"><span class="k-num">${i + 1}</span><div class="body" style="font-size:13px">${esc(p)}</div></div>`).join('')}</div>
          </div>
        </div>
      </div>`;
    return page('successor', [N.successor, H.role], ['Contoso', 'Handovers', H.id, 'Take over'], body);
  }

  /* ---------- Dashboard ---------- */
  function dashboard() {
    const d = D.dashboard;
    const t = d.totals;
    const rows = d.rows;
    const parts = ['due', 'overdue', 'completed', 'withdrawn'].map((k) => ({ value: t[k], color: STATUS_COLOR[k], label: STATUS[k][0] }));
    const waiting = {};
    rows.filter((r) => r.waitingOn && r.status !== 'withdrawn').forEach((r) => { waiting[r.waitingOn] = (waiting[r.waitingOn] || 0) + 1; });
    const maxWait = Math.max(...Object.values(waiting), 1);
    const overdue = rows.filter((r) => r.status === 'overdue');
    const longest = Math.max(0, ...overdue.map((r) => r.daysOverdue));
    const table = rows.map((r) => { const [sl, sc] = STATUS[r.status] || [r.status, '']; return `
      <tr>
        <td><div class="cell-2"><span class="title ell">${esc(r.role)}</span><span class="sub ell"><span class="mono">${esc(r.id)}</span> · ${esc(r.team)}</span></div></td>
        <td class="num">${esc(day(r.leavingDate))}</td>
        <td class="num ${r.status === 'overdue' ? '' : 'muted'}" style="${r.status === 'overdue' ? 'color:var(--bad);font-weight:600' : ''}">${esc(day(r.dueDate))}</td>
        <td><span class="ell">${esc(STATE[r.state] || r.state)}</span></td>
        <td><span class="status ${sc}">${esc(sl)}</span></td>
        <td>${r.waitingOn ? `<span class="muted">${esc(cap(r.waitingOn))}</span>` : '<span class="faint">-</span>'}</td>
        <td class="r num ${r.daysOverdue ? '' : 'faint'}">${r.daysOverdue ? `${r.daysOverdue} ${r.daysOverdue === 1 ? 'day' : 'days'}` : '-'}</td>
      </tr>`; }).join('');

    const body = `
      <div class="page-head">
        <div><h1>Handovers</h1><div class="sub">Leavers in your organisation, as of ${esc(day(d.today))}</div></div>
        <div class="actions"><button class="btn">${icon('download')}Export</button><button class="btn primary">${icon('plus')}Start handover</button></div>
      </div>
      <div class="grid g-4">
        <div class="card kpi"><div class="label">${icon('clock')}Due</div><div class="value">${t.due}</div><div class="foot">In progress, on time</div></div>
        <div class="card kpi"><div class="label">${icon('alert')}Overdue</div><div class="value" style="color:var(--bad)">${t.overdue}</div><div class="foot">Longest ${longest} days</div></div>
        <div class="card kpi"><div class="label">${icon('checkCircle')}Completed</div><div class="value">${t.completed}<small>/ ${rows.length}</small></div>${spark([0, 1, 1, 2, 2, 3, 3, 4], '#107c10')}</div>
        <div class="card kpi"><div class="label">${icon('x')}Withdrawn</div><div class="value">${t.withdrawn}</div><div class="foot">By the leaver</div></div>
      </div>
      <div class="grid g-main">
        <div class="card">
          <div class="card-h" style="padding-bottom:12px">
            <div class="filters"><span class="filter on">All handovers</span><span class="filter">${icon('filter')}Status</span><span class="filter">${icon('filter')}Team</span><span class="filter">${icon('filter')}Waiting on</span></div>
            <div class="right"><span class="guarded">${icon('shield')}Metadata only</span></div>
          </div>
          <table class="data fixed">
            <thead><tr><th style="width:24%">Handover</th><th style="width:13%">Leaving</th><th style="width:13%">Due</th><th style="width:18%">Stage</th><th style="width:12%">Status</th><th style="width:11%">Waiting on</th><th class="r" style="width:9%">Overdue</th></tr></thead>
            <tbody>${table}</tbody>
          </table>
          <div class="card-h" style="padding:10px 16px;border-top:1px solid var(--line)"><span class="faint" style="font-size:12.5px">Showing ${rows.length} of ${rows.length}</span><div class="right"><button class="btn sm">Previous</button><button class="btn sm">Next</button></div></div>
        </div>
        <div class="stack">
          <div class="card">
            <div class="card-h"><h3>By status</h3></div>
            <div class="card-b donut">${donut(parts, 116, 14)}<div class="legend">${parts.map((p) => `<div class="li2"><span class="sw" style="background:${p.color}"></span><span>${esc(p.label)}</span><b class="num">${p.value}</b></div>`).join('')}</div></div>
          </div>
          <div class="card">
            <div class="card-h"><h3>Waiting on</h3></div>
            <div class="card-b">${['leaver', 'manager', 'successor'].map((k) => `<div class="meter-row" style="grid-template-columns:90px 1fr 24px"><span>${cap(k)}</span><div class="progress"><i style="width:${((waiting[k] || 0) / maxWait) * 100}%"></i></div><span class="num">${waiting[k] || 0}</span></div>`).join('')}</div>
          </div>
          <div class="card">
            <div class="card-h"><h3>Reminders due</h3><div class="right">${overdue.length}</div></div>
            <div class="list">${overdue.map((r) => `<div class="li">${icon('alert')}<div class="body"><div class="t" style="font-weight:500">${esc(r.role)}</div><div class="meta"><span style="color:var(--bad)">${r.daysOverdue} ${r.daysOverdue === 1 ? 'day' : 'days'} overdue</span><span>· ${esc(cap(r.waitingOn))}</span></div></div><button class="btn sm">${icon('bell')}Remind</button></div>`).join('')}</div>
          </div>
        </div>
      </div>`;
    return page('dashboard', ['Patti Fernandez', 'People Leader'], ['Contoso', 'Handovers'], body);
  }

  const RENDER = { cowork, review, manager, pack, successor, dashboard };
  const FULL = { cowork: true, pack: true };

  function render() {
    const v = VIEWS.includes(location.hash.slice(1)) ? location.hash.slice(1) : 'cowork';
    document.body.dataset.view = v;
    document.title = `Role Handover: ${v}`;
    const html = RENDER[v]();
    if (FULL[v]) {
      shellEl.hidden = true; surfaceEl.hidden = false; surfaceEl.innerHTML = html; mainEl.innerHTML = '';
    } else {
      surfaceEl.hidden = true; surfaceEl.innerHTML = ''; shellEl.hidden = false; mainEl.innerHTML = html;
    }
    window.scrollTo(0, 0);
  }

  hydrateSidebar();
  window.addEventListener('hashchange', render);
  render();
})();
