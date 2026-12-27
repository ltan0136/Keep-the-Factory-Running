/* Offline coordination board. No model, service or account is required. */
(function (root) {
  'use strict';
  const M = FactoryModel,
    N = FactoryNetwork,
    $ = (s) => document.querySelector(s);
  const roles = { buyer: '需求方', dispatch: '调度方', quality: '质检方' };
  const label = (id) => roles[id] || id + ' 厂';
  const yuan = (n) => '¥' + n.toLocaleString('zh-CN');
  const panels = new Map();
  const live = document.body.hasAttribute('data-room');
  let connected = false,
    busy = false,
    changed = false;
  let status = '正在读取本机共享订单…';
  let state = N.create({ id: 'DEMO-36', groups: 1, product: 'M', qty: 36, budget: 1700, due: 4 });
  for (const [actor, site] of Object.entries(M.plants))
    state = N.apply(state, { actor, kind: 'offer', capacity: site.capacity, price: site.unitCost });
  panels.set(state.order.id, state);
  let role = 'buyer',
    creating = false;
  const option = (v, title, chosen) =>
    `<option value="${v}" ${v === chosen ? 'selected' : ''}>${title}</option>`;
  const deadline = (selected, from = 2) =>
    `<label>交期<select name="due">${Array.from({ length: M.steps - from + 1 }, (_, i) => option(from + i, M.clock(from + i), selected)).join('')}</select></label>`;
  const number = (name, title, value, min, max) =>
    `<label>${title}<input type="number" name="${name}" min="${min}" max="${max}" value="${value}" required></label>`;
  const button = (action, title, style = '') =>
    `<button type="button" class="${style}" data-net="${action}">${title}</button>`;
  const badge = (name, style = '') => `<span class="tag ${style}">${name}</span>`;
  function heading() {
    if (live)
      return `<div class="page-title"><h1>联合接单</h1><span>本机实时协作 <em> / </em> ${connected ? state.order.id : '连接中'}</span></div>
      <div class="actions" id="netBar">${button('refresh', '同步订单')}${connected ? button('save', '导出协作包', 'primary') : ''}</div>`;

    return `<div class="page-title"><h1>联合接单</h1><span>企业协作 <em> / </em> 独立演练</span></div>
      <div class="actions" id="netBar">
      <select id="netOrders" aria-label="选择联合订单">${[...panels.keys()].map((id) => option(id, id, state.order.id)).join('')}</select>
      ${button('new', creating ? '取消新建' : '新建订单')}${button('load', '接收协作包')}${button('save', '导出协作包', 'primary')}
      <input type="file" accept=".json,application/json" id="netFile" hidden></div>`;
  }
  function setup() {
    return `<article class="net-box"><h2>新建独立演练</h2><p>每组包含零件厂 A、主装配厂 B、柔性制造厂 C 各一家。每笔演练独立核算，不共用库存和排期。</p>
      <form data-network="new" class="net-fields">
      <label>产品<select name="product">${Object.entries(M.products)
        .map(([k, v]) => option(k, v.name, 'M'))
        .join('')}</select></label>
      ${number('qty', '数量（件）', 36, 1, 150)}${deadline(4)}${number('budget', '预算（元）', 1700, 1, 1000000)}${number('groups', '邀请厂组', 1, 1, 8)}
      <button class="primary">发起询价</button></form></article>`;
  }

  function positions(s, p) {
    if (s.delivered)
      return {
        message: s.at > s.order.due ? '已签收 · 超过原交期' : '已签收 · 原约按期',
        ok: true,
      };
    if (s.accepted === s.order.qty)
      return { message: '全部合格，等待签收', next: 'buyer', ok: true };
    if (s.contract) return { message: '各方已确认，可推进生产', next: 'dispatch', ok: true };
    if (p.pending && !p.remaining) return { message: '等待独立质检', next: 'quality' };
    if (p.feasible) {
      const next = p.required.find((r) => !s.signed.includes(r));
      return { message: `等待${label(next)}确认方案`, next };
    }
    if (p.budgetGap && !p.capacityGap)
      return { message: `超出预算 ${yuan(p.budgetGap)}`, next: 'buyer' };
    const next = N.members(s.order).find(
      (id) =>
        !s.offers[id] && (id[0] === 'A' || M.products[s.order.product].eligible.includes(id[0])),
    );
    return { message: `当前交期缺 ${p.capacityGap} 件`, next: next || 'buyer' };
  }
  function control(s, p, pos) {
    const all = [...Object.keys(roles), ...N.members(s.order)];
    let steps = '';
    if (!s.delivered) {
      if (p.feasible && !s.contract && p.required.includes(role) && !s.signed.includes(role))
        steps += button('sign', label(role) + '确认本版方案', 'primary');
      if (role === 'dispatch' && s.contract)
        steps += button('step', '执行至 ' + M.clock(s.at + 1), 'primary');
      if (role === 'buyer' && s.accepted === s.order.qty)
        steps += button('receive', '签收全部合格件', 'primary');
      if (!roles[role] && p.remaining) {
        const defaults = M.plants[role[0]];
        const bid = s.offers[role];
        steps += `<form data-network="offer" class="net-fields">${number('capacity', '每半小时可用量', bid?.capacity ?? defaults.capacity, 0, defaults.capacity)}${number('price', '单价（元）', bid?.price ?? defaults.unitCost, 1, 1000)}
          <button>${bid ? '更新报价' : '提交报价'}</button>${bid?.capacity ? button('pause', '报告停产') : ''}</form>`;
      }
      if (role === 'buyer' && p.remaining && s.at < M.steps) {
        const options = N.alternatives(s, p);
        if (options.length)
          steps += `<p>沿用报价和已有库存，假设待检件合格。${options.map((o) => `${M.clock(o.due)} 可交齐，总支出 ${yuan(o.total)}${o.extra ? '，需追加 ' + yuan(o.extra) : '，预算内'}。`).join('')}</p>`;
        steps += `<form data-network="amend" class="net-fields">${deadline(s.due, Math.max(2, s.at + 1))}${number('budget', '总预算（元）', s.budget, Math.max(1, s.spent), 1000000)}
          <button>更新条件</button></form>`;
      }
      if (role === 'quality' && p.pending) {
        const options = s.lots
          .map((l, i) =>
            l.rejected === null ? option(i, `#${i + 1} · ${label(l.actor)} · ${l.qty} 件`) : '',
          )
          .join('');
        steps += `<form data-network="inspect" class="net-fields"><label>待检批次<select name="lot">${options}</select></label>
          ${number('rejected', '不合格件数', 0, 0, s.lots.find((l) => l.rejected === null).qty)}<button class="primary">登记质检</button></form>`;
      }
      if (!steps)
        steps = live
          ? '<p>本席位暂无待办，等待其他参与方。</p>'
          : '<p>当前角色暂无待办，可切换到下一位参与方。</p>';
      if (!live && pos.next && pos.next !== role)
        steps += button('role:' + pos.next, '切换到' + label(pos.next), 'net-next');
    }
    return `<article class="net-box net-control"><div class="net-flex"><h2>协作席位</h2>
       <select id="netRole" aria-label="当前演练角色" ${live ? 'disabled' : ''}>${all.map((id) => option(id, label(id), role)).join('')}</select></div>
       <div class="net-current">${badge(pos.message, pos.ok ? 'green' : 'orange')}<span>第 ${s.events.length} 步</span></div>
       ${steps}<p class="net-note">${s.delivered ? '签收完成，仍可导出全部决策。' : '报价、条件变更或质检退回会撤销未执行的排程，保留已发生的成本和批次。'}</p></article>`;
  }

  function board(s, p) {
    const rows = s.contract || p.steps;
    const totals = {};
    for (const r of rows)
      for (const [actor, n] of Object.entries(r.make)) totals[actor] = (totals[actor] || 0) + n;
    const cards = N.members(s.order)
      .map((id) => {
        const bid = s.offers[id],
          site = M.plants[id[0]];
        const capable = id[0] === 'A' || M.products[s.order.product].eligible.includes(id[0]);
        const status = !capable
          ? '工艺不符'
          : !bid
            ? '待报价'
            : !bid.capacity
              ? '停产'
              : s.signed.includes(id)
                ? '已确认'
                : totals[id] && p.feasible
                  ? '待确认'
                  : '可用';
        return `<button class="net-plant ${role === id ? 'net-chosen' : ''}" data-net="role:${id}" ${live ? 'disabled' : ''}>
        <span class="net-flex"><b>${label(id)}</b>${badge(status, status === '已确认' ? 'green' : status === '停产' ? 'orange' : '')}</span>
        <svg viewBox="0 0 240 164" aria-hidden="true">${FactoryArt.site(id[0])}</svg>
        <strong>${site.name}</strong>
        <span>${bid ? `${bid.capacity} 件 / 半小时 · ${yuan(bid.price)} / 件` : '仅披露可承诺量与报价'}</span>
        <span>${totals[id] ? '余下分配 ' + totals[id] + ' 件' : '暂无余下分配'}</span>
        ${s.work.length ? `<span>已计费 ${yuan(s.work.reduce((n, r) => n + (r.charges[id] || 0), 0))}</span>` : ''}</button>`;
      })
      .join('');
    const signed = s.signed.map(label).join('、');
    return `<article class="net-box"><div class="net-flex"><h2>协作工厂</h2>${badge(s.contract ? '执行中' : s.delivered ? '已交付' : p.feasible ? '可承诺' : '待复核', p.feasible || s.delivered ? 'green' : '')}</div>
        <div class="net-plants">${cards}</div><p>${signed ? '本版已确认 · ' + signed : live ? '各厂从各自席位提交报价。' : '选择一家工厂，填写本单可用的产能和报价。'} 零件在下一时段可用。</p></article>`;
  }

  function rows(head, contents) {
    return `<div class="net-table"><table><thead><tr>${head.map((k) => '<th>' + k + '</th>').join('')}</tr></thead><tbody>${contents.map((row) => '<tr>' + row.map((c) => '<td>' + c + '</td>').join('') + '</tr>').join('')}</tbody></table></div>`;
  }
  function history(s, p) {
    const show = (r, parts) =>
      Object.entries(r.make)
        .filter(([k]) => (k[0] === 'A') === parts)
        .map(([k, n]) => k + ' × ' + n)
        .join(' · ') || '—';
    const schedule = [...s.work, ...(s.contract || p.steps)].map((r) => [
      M.clock(r.slot) + ' – ' + M.clock(r.slot + 1),
      show(r, true),
      show(r, false),
      yuan(r.cost),
      r.slot < s.at ? '已执行' : s.contract ? '已确认' : p.feasible ? '拟议' : '仅供估算',
    ]);
    const lots = s.lots.map((l, i) => [
      '#' + (i + 1),
      M.clock(l.slot + 1),
      label(l.actor),
      l.qty,
      l.rejected === null ? badge('待检', 'orange') : l.qty - l.rejected,
      l.rejected ?? '—',
    ]);
    const descriptions = { step: '推进半小时', sign: '确认方案', receive: '签收所有合格件' };
    const log = s.events.map((e, i) => {
      const detail =
        e.kind === 'offer'
          ? `承诺 ${e.capacity} 件 / 半小时 · 单价 ${yuan(e.price)}`
          : e.kind === 'inspect'
            ? `批次 #${e.lot + 1} · 不合格 ${e.rejected} 件`
            : e.kind === 'amend'
              ? `新交期 ${M.clock(e.due)} · 预算 ${yuan(e.budget)}`
              : descriptions[e.kind];
      return [i + 1, label(e.actor), detail];
    });
    return `<article><div class="section-title"><h2>生产与物料</h2>${badge('可用零件 ' + s.stock + ' 件')}</div>
      ${schedule.length ? rows(['时段', '零件供给', '装配投入', '费用', '状态'], schedule) : '<p class="net-empty">收到合适的供料与装配报价后显示排程。</p>'}</article>
      ${lots.length ? `<article><div class="section-title"><h2>质量追溯</h2>${live ? '' : button('role:quality', '进入质检席位')}</div>${rows(['批次', '完工', '装配方', '送检', '合格', '不合格'], lots)}</article>` : ''}
      <article><details><summary class="net-empty">协作记录 · ${log.length} 条</summary>${rows(['序号', '参与方', '决定'], log.reverse())}</details></article>`;
  }
  function render() {
    if (live && !connected)
      return `<section id="network"><article class="net-box" role="status" id="netNotice">${status}</article></section>`;
    const s = state,
      p = N.optimize(s),
      pos = positions(s, p);
    const steps = s.contract || p.steps;
    const total = s.spent + steps.reduce((n, r) => n + r.cost, 0);
    const metric = (name, value, note) =>
      `<div><span>${name}</span><b>${value}</b><small>${note}</small></div>`;
    return `<section id="network">
      <div id="netNotice" role="status" aria-live="polite"></div>
      ${creating ? setup() : ''}
      <article class="net-order">
        ${metric(M.products[s.order.product].name, s.order.qty + ' 件', '合格 ' + s.accepted + ' · 待检 ' + p.pending)}
        ${metric('当前模拟时间', M.clock(s.at), '交期 ' + M.clock(s.due) + ' · 原约 ' + M.clock(s.order.due))}
        ${metric(s.delivered ? '实际支出' : p.capacityGap ? '可排部分含已付' : '预计总支出', yuan(total), '已付 ' + yuan(s.spent) + ' / 预算 ' + yuan(s.budget))}
        ${metric(s.delivered ? '签收结果' : '剩余待排产', s.delivered ? (s.at > s.order.due ? '原约逾期' : '原约按期') : p.remaining + ' 件', s.delivered ? '签收 ' + M.clock(s.at) : '预算内可排 ' + p.affordable + ' 件')}
      </article>
      <div class="net-pair">${board(s, p)}${control(s, p, pos)}</div>
      ${
        live
          ? '<div class="net-help">本机演练 · 仅当前席位可以操作。其他团队的决定会同步到这里。编辑期间收到新版本，请先核对再提交。关闭服务前请导出留存。</div>'
          : `<details class="net-help"><summary>多人如何一起完成这笔订单？</summary>
        <p>需求方新建订单并导出协作包。各厂分别接收，选择自己的席位报价，再导出交还。调度方可依次接收同一版本的独立报价，分发汇总版，再收集需求方与入选工厂的确认。</p>
        <p>调度方推进生产，质检方逐批登记，需求方最终签收。执行期间由协调方依次传递最新版。每个协作包包含完整报价和记录，角色仅供模拟。刷新前请导出留存。</p>
        <p>快速试验可直接切换席位。先确认示例方案，执行到 09:00 后让 B 厂报告停产，再由质检方退回 1 件。需求方可将交期改为 11:00，预算调为 1,800 元，重新征集确认。</p>
      </details>`
      }
      ${history(s, p)}</section>`;
  }

  function redraw(note = '') {
    if (!$('#network')) return;
    $('#heading').innerHTML = heading();
    $('#content').innerHTML = render();
    $('#netNotice').textContent = note;
  }
  function update(s, actor = role, note = '') {
    state = s;
    panels.set(s.order.id, s);
    role = actor;
    creating = false;
    redraw(note);
  }
  async function sync(action, automatic = false) {
    if (!live) return;
    if (busy) {
      if (!automatic && $('#netNotice'))
        $('#netNotice').textContent = '正在同步，这次操作尚未提交，请核对后重试。';
      return;
    }
    busy = true;
    try {
      if (action) N.apply(state, { ...action, actor: role });
      const headers = { Authorization: 'Bearer ' + location.hash.slice(1) };
      if (automatic && connected) headers['If-None-Match'] = `"${state.events.length}"`;
      if (action) headers['Content-Type'] = 'application/json';
      const response = await fetch('/order', {
        method: action ? 'POST' : 'GET',
        headers,
        cache: 'no-store',
        redirect: 'error',
        signal: AbortSignal.timeout(4000),
        body: action ? JSON.stringify({ revision: state.events.length, action }) : undefined,
      });
      if (response.status === 304) return;
      if (!response.ok && response.status !== 409)
        throw Error(
          response.status === 403
            ? '请从终端打开有效的本机席位链接。'
            : '决定未被接受，请同步订单。',
        );
      const data = await response.json();
      if (automatic && (changed || document.activeElement?.closest('[data-network]'))) {
        $('#netNotice').textContent = '其他参与方已更新订单，请先同步并复核条件。';
        return;
      }
      const current = N.replay(data.packet);
      connected = true;
      changed = false;
      update(
        current,
        data.role,
        response.status === 409
          ? '订单刚刚更新，未应用这次操作。请复核最新条件。'
          : action
            ? '已提交到本机共享订单。'
            : '',
      );
    } catch (err) {
      status =
        err instanceof TypeError || err.name === 'TimeoutError'
          ? '暂时无法确认本机订单，请重新同步。'
          : err.message;
      if ($('#netNotice')) $('#netNotice').textContent = status;
    } finally {
      busy = false;
    }
  }
  if (live) {
    window.addEventListener('hashchange', () => location.reload());
    document.addEventListener('DOMContentLoaded', () => sync());
    document.addEventListener('input', (ev) => {
      if (ev.target.closest('[data-network]')) changed = true;
    });
    setInterval(() => {
      if ($('#network') && connected && !state.delivered) sync(null, true);
    }, 1800);
  }
  function perform(action) {
    if (live) return sync(action);
    try {
      update(N.apply(state, { ...action, actor: role }));
    } catch (err) {
      redraw(err.message);
    }
  }
  document.addEventListener('submit', (event) => {
    const form = event.target;
    if (!form.dataset.network) return;
    event.preventDefault();
    const data = Object.fromEntries(
      [...new FormData(form)].map(([k, v]) => [k, k === 'product' ? v : Number(v)]),
    );
    const kind = form.dataset.network;
    if (kind === 'new') {
      const id = 'JOINT-' + crypto.randomUUID().slice(0, 8);
      update(N.create({ id, ...data }), 'buyer', '订单已发布到本地演练，可导出给各厂报价。');
    } else perform({ kind, ...data });
  });
  document.addEventListener('click', (event) => {
    const el = event.target.closest('[data-net]');
    if (!el) return;
    const [act, id] = el.dataset.net.split(':');
    if (act === 'refresh') return sync();
    if (live && ['new', 'load', 'role'].includes(act)) return;
    if (act === 'new') {
      creating = !creating;
      redraw();
    } else if (act === 'role') {
      role = id;
      redraw();
    } else if (act === 'pause')
      perform({ kind: 'offer', capacity: 0, price: state.offers[role].price });
    else if (act === 'load') $('#netFile').click();
    else if (act === 'save') {
      const anchor = document.createElement('a');
      anchor.href = URL.createObjectURL(
        new Blob([JSON.stringify(N.packet(state), null, 2)], { type: 'application/json' }),
      );
      anchor.download = state.order.id + '-r' + state.events.length + '-' + role + '.json';
      anchor.click();
      setTimeout(() => URL.revokeObjectURL(anchor.href), 1000);
    } else perform({ kind: act });
  });
  document.addEventListener('change', async (event) => {
    const target = event.target;
    if (target.id === 'netRole') {
      role = target.value;
      redraw();
    }
    if (target.id === 'netOrders') update(panels.get(target.value), 'buyer');
    if (target.matches('[data-network="inspect"] select')) {
      const field = target.form.elements.rejected;
      field.max = state.lots[+target.value].qty;
      field.value = '0';
    }
    if (target.id !== 'netFile') return;
    const file = target.files[0];
    if (!file) return;
    try {
      if (file.size > 256 * 1024) throw Error('协作包不能超过 256 KB');
      const packet = JSON.parse(await file.text());
      const current = panels.get(packet?.order?.id);
      const next = current ? N.merge(current, packet) : N.replay(packet);
      update(
        next,
        'buyer',
        next === current ? '当前已包含这些记录。' : '已重新核对并接收协作记录。',
      );
    } catch (err) {
      redraw(
        '保留当前订单。' +
          (err instanceof SyntaxError || err instanceof TypeError
            ? '协作包格式有误。'
            : err.message),
      );
    }
  });
  root.FactoryNetworkUI = { heading, render };
})(globalThis);
