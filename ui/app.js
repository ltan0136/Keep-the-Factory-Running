(function () {
  'use strict';
  const M = FactoryModel,
    E = FactoryEngine,
    Bridge = FactoryBridge;
  const $ = (s) => document.querySelector(s);
  const nf = (n) => Number(n).toLocaleString('zh-CN', { maximumFractionDigits: 2 });
  const pct = (n) => (n === null ? '—' : (n * 100).toFixed(1).replace(/\.0$/, '') + '%');
  const esc = (v) =>
    String(v).replace(
      /[&<>"']/g,
      (k) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[k],
    );
  const paths = {
    home: 'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
    box: 'M3 7l9-5 9 5v10l-9 5-9-5zM3 7l9 5 9-5M12 12v10M7.5 4.5l9 5',
    list: 'M5 4h14v17H5zM9 2h6v4H9zM9 11h6M9 15h6',
    chart: 'M3 3v18h18M8 16v-5m5 5V5m5 11v-8',
    shield: 'M12 2l8 3v6q0 7-8 11-8-4-8-11V5zM8 12l3 3 5-6',
    layers: 'M2 7l10-5 10 5-10 5zM2 12l10 5 10-5M2 17l10 5 10-5',
    link: 'M13 6l2-2a4 4 0 0 1 6 6l-4 4a4 4 0 0 1-6 0M11 18l-2 2a4 4 0 0 1-6-6l4-4a4 4 0 0 1 6 0',
    out: 'M12 3v12m-5-5 5 5 5-5M4 15v6h16v-6',
    set: 'M3 6h5m4 0h9M3 12h11m4 0h3M3 18h3m4 0h11M8 4h4v4H8zM14 10h4v4h-4zM6 16h4v4H6z',
    clock: 'M12 2a10 10 0 1 1 0 20 10 10 0 1 1 0-20M12 6v6l4 2',
    goal: 'M12 3a9 9 0 1 0 9 9M12 8a4 4 0 1 0 4 4M12 12l9-9m-4 0h4v4',
    cost: 'M3 6h16v14H3zM3 6l13-4v4m5 5h-7v5h7z',
    flow: 'M3 8h16l-5-5m7 13H5l5 5',
    bolt: 'M14 2L4 14h7l-1 8 10-13h-7z',
    next: 'M5 5l10 7-10 7zM19 5v14',
    reset: 'M3 10a9 9 0 1 1 1 7M3 4v6h6',
    open: 'M6 18L18 6m-9 0h9v9',
    x: 'M5 5l14 14M5 19L19 5',
    right: 'M9 6l6 6-6 6',
    info: 'M12 2a10 10 0 1 0 0 20 10 10 0 1 0 0-20M12 11v5m0-9v1',
    status: 'M2 12h5l4-9 4 18 3-9h4',
    factory: 'M3 20V9l6 4V9l6 4 1-10h4l1 17H3zM7 16v1m4-1v1m4-1v1',
    ai: 'M11 3l2.4 6.6L20 12l-6.6 2.4L11 21l-2.4-6.6L2 12l6.6-2.4zM19 2v5m-2.5-2.5h5',
    warn: 'M12 3L2 21h20zM12 9v4m0 3v1',
    check: 'M4 13l5 5L20 6',
    plus: 'M4 12h16M12 4v16',
    play: 'M6 4l13 8-13 8z',
    pause: 'M6 5h3v14H6zm9 0h3v14h-3z',
  };
  function icon(n, z = 17) {
    return `<svg width="${z}" height="${z}" viewBox="0 0 24 24" aria-hidden="true" fill="${['play', 'pause'].includes(n) ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="${paths[n]}"/></svg>`;
  }
  const title = ['运行总览', '订单与产能', '策略评测', '网安联动', '平台架构', '联合接单'];
  const tabs = ['home', 'list', 'chart', 'shield', 'layers', 'link'];
  const subtitles = ['多厂协同仿真', '生产追溯', '决策对照实验', '安全与恢复', '能力与边界'];
  const colors = ['#8294ac', '#097d77', '#265cf6'];
  const labelMap = {
    breakdown: '设备故障',
    shortage: '零件供给延迟',
    urgent: '紧急插单',
    quality: '质量漂移',
    hold: '暂停发货',
    noise: '传感器误报',
  };
  let page = document.body.hasAttribute('data-room') || location.hash === '#network' ? 5 : 0,
    policy = 'predictive',
    config = M.preset(),
    snapshot = null,
    runs = E.compare(config),
    step = 12;
  let interval = null,
    notice = null,
    fileMode = '',
    fast = false;
  const current = () => runs[policy].frames[step - 1];
  const scenario = () => M.presets[config.name]?.[0] || '自定义实验';
  const button = (action, content, cl = '') =>
    `<button type="button" data-act="${action}" class="${cl}">${content}</button>`;
  const tag = (txt, c = '') => `<span class="tag ${c}">${txt}</span>`;
  const titleBox = (txt, right = '', ico = '') =>
    `<div class="section-title"><h2>${ico ? icon(ico, 18) : ''}${txt}</h2>${right}</div>`;
  function select(id, options, value, label) {
    return `<select id="${id}" aria-label="${label}">${Object.entries(options)
      .map(([v, t]) => `<option value="${v}" ${value === v ? 'selected' : ''}>${t}</option>`)
      .join('')}</select>`;
  }
  function shell() {
    $('#bar').innerHTML = `<div class="shell">
      <div class="brand" title="Kingfisher · 翠鸟小工程师">
        <span class="wordmark" role="img" aria-label="Kingfisher">
          <img width="50" height="50" alt="" />
          <span aria-hidden="true">ing<span>fisher</span></span>
        </span>
        <b>Keep the Factory Running<small>Industrial AI Simulator</small></b>
      </div>
      <nav>${tabs.map((k, i) => button('page:' + i, icon(k) + title[i], page === i ? 'active' : '')).join('')}</nav>
      <div class="mode"><i></i>${page === 5 ? '协作模拟' : snapshot ? '离线联动' : '本地仿真'}</div></div>`;
    // 复用页签图标，离线版只需嵌入一份图像。
    $('.brand img').src = $('link[rel="icon"]').href;
    if (page === 5) {
      $('#heading').innerHTML = FactoryNetworkUI.heading();
      return;
    }
    const opts = Object.fromEntries(Object.entries(M.presets).map(([k, p]) => [k, p[0]]));
    if (config.name === 'custom') opts.custom = '自定义实验';
    $('#heading').innerHTML =
      `<div class="page-title"><h1>${title[page]}</h1><span>${subtitles[page]} <em> / </em> 第 01 班</span></div>
     <div class="actions">${select('preset', opts, config.name, '场景')}${select('policy', M.policies, policy, '调度策略')}
      ${button('settings', icon('set') + '参数设置')}${button('export', icon('out') + '导出', 'primary')}</div>`;
  }
  function linePath(vals, w, h, max, lo = 0) {
    return vals
      .map(
        (v, i) =>
          (i ? 'L' : 'M') +
          ((i * w) / Math.max(1, vals.length - 1)).toFixed(1) +
          ',' +
          (h - ((v - lo) * h) / Math.max(0.000001, max - lo)).toFixed(1),
      )
      .join(' ');
  }
  function spark(key, i) {
    const vals = runs[policy].frames.slice(0, step).map((f) => f.metrics[key] ?? 0);
    const p = linePath([0, ...vals], 86, 28, Math.max(1, ...vals));
    return `<svg class="spark" viewBox="-2 -3 90 36" aria-hidden="true"><defs><linearGradient id="sp${i}" x2="0" y2="1"><stop stop-color="currentColor" stop-opacity=".2"/><stop offset="1" stop-color="currentColor" stop-opacity="0"/></linearGradient></defs><path d="${p}V32H0Z" fill="url(#sp${i})"/><path d="${p}" stroke="currentColor" fill="none" stroke-width="2" stroke-linejoin="round"/></svg>`;
  }
  function metrics(f) {
    const m = f.metrics;
    return (
      '<div class="metrics">' +
      [
        [
          'box',
          '合格交付',
          nf(m.delivered),
          '件',
          `已下达 ${m.demand} 件 · 完成 ${m.completed} 单`,
          'delivered',
        ],
        ['goal', '到期准交率', pct(m.onTime), '', `${m.due} 单到期 · ${m.late} 单逾期`, 'onTime'],
        ['flow', '跨厂转单', m.diverted, '件', `本时段调整 ${f.diverted} 件`, 'diverted'],
        ['cost', '累计生产成本', '¥' + nf(m.cost), '', `模拟用电 ${nf(m.energy)} kWh`, 'cost'],
      ]
        .map(
          ([ico, name, val, unit, desc, key], i) =>
            `<article class="metric m${i}"><div>${icon(ico, 17)}${name}</div><strong>${val}<small>${unit}</small></strong><p>${desc}</p>${spark(key, i)}</article>`,
        )
        .join('') +
      '</div>'
    );
  }
  function timebar() {
    const clocks = [0, 4, 8, 12, 16, 20, 24];
    const marker = runs[policy].frames.filter((f) =>
      f.log.some((l) => ['risk', 'repair', 'hold'].includes(l.type)),
    );
    return `<section class="timebar"><div class="transport">
      ${button('reset', icon('reset', 16), 'ico" title="回到第一时段" aria-label="回到第一时段')}
      ${button('play', icon(interval ? 'pause' : 'play', 18), 'circle" aria-label="' + (interval ? '暂停' : '播放'))}
      ${button('next', icon('next', 16), 'ico" title="下一时段" aria-label="下一时段')}
      <b>${M.clock(step)}</b><small>${step} / 24</small></div>
      <div class="scrub"><div class="track"><input type="range" aria-label="班次回放" id="time" min="1" max="24" value="${step}" style="--fill:${(100 * (step - 1)) / 23}%">
      ${marker.map((f) => `<i style="left:${(100 * f.t) / 23}%"></i>`).join('')}</div>
      <div class="clocks">${clocks.map((t) => `<span>${M.clock(t || 1)}</span>`).join('')}</div></div>
      ${button('speed', fast ? '3×' : '1×', 'speed')}</section>`;
  }
  function network(f) {
    const loc = { A: [5, 97], B: [310, 97], C: [615, 97] };
    const links = [
      ['B', 'M176 197 L286 142 L402 197', f.plants.B.used],
      ['C', 'M176 214 L322 283 L543 283 L713 200', f.plants.C.used],
    ];
    const city = (id) => {
      const p = f.plants[id],
        [x, y] = loc[id],
        s = M.plants[id];
      const warn = p.blocked || p.status !== '运行中',
        status = p.blocked ? '发货受限' : p.status;
      const col = warn ? '#b65712' : '#047561',
        bg = warn ? '#ffedda' : '#dff6ee';
      return `<g class="plant" role="button" tabindex="0" aria-label="查看 ${id} 厂" data-act="plant:${id}" transform="translate(${x},0)">
       <rect x="11" y="13" width="218" height="72" rx="10" fill="white" filter="url(#lift)"/>
       <rect class="hover" x="11" y="13" width="218" height="72" rx="10" fill="none" stroke="#d6e1f0"/>
       <rect x="23" y="26" width="23" height="23" rx="5" fill="${id === 'C' ? '#038b80' : '#245ce4'}"/>
       <text x="34.5" y="43" text-anchor="middle" fill="white" font-size="15" font-weight="800">${id}</text>
       <text x="54" y="43" font-size="16" font-weight="700" fill="#182e48">${s.name}</text>
       <text x="214" y="42" text-anchor="end" font-size="13" fill="#6a7b93">${s.location}</text>
       <rect x="23" y="56" width="68" height="21" rx="5" fill="${bg}"/>
       <text x="57" y="71" fill="${col}" text-anchor="middle" font-size="13">${status}</text>
       <text x="214" y="71" text-anchor="end" font-size="14" font-weight="600" fill="#355173">${p.used} / ${p.capacity} 件</text>
       <path d="M120 85v35" stroke="#8da5c9" stroke-dasharray="4 3"/>
       <g transform="translate(0,${y})">${FactoryArt.site(id)}</g></g>`;
    };
    return `<div class="map"><svg class="mapdraw" viewBox="0 0 860 317" role="group" aria-label="三座工厂本时段运行状态">
     <defs><pattern id="grid" width="64" height="32" patternUnits="userSpaceOnUse"><path d="M0 16 32 0 64 16 32 32Z" stroke="#e0e9f5" fill="none" stroke-width=".85"/></pattern>
     <filter id="lift" x="-20%" y="-25%" width="140%" height="165%"><feDropShadow dx="0" dy="3" stdDeviation="4" flood-color="#5074a0" flood-opacity=".09"/></filter></defs>
     <rect width="860" height="317" fill="url(#grid)"/>
     ${links
       .map(
         ([
           id,
           d,
           q,
         ]) => `<path d="${d}" fill="none" stroke="white" stroke-width="14" stroke-linejoin="round"/>
     <path d="${d}" fill="none" stroke="#d6e3f3" stroke-width="9" stroke-linejoin="round"/>
     <path d="${d}" fill="none" stroke="${!q ? '#a7b7ce' : id === 'B' ? '#245cf2' : '#009c86'}" stroke-width="2.8" stroke-dasharray="8 7" class="${q ? 'moving' : ''}"/>`,
       )
       .join('')}
     ${['A', 'B', 'C'].map(city).join('')}
     ${[
       ['B', 275, 157],
       ['C', 430, 283],
     ]
       .map(
         ([id, x, y]) =>
           `<g transform="translate(${x} ${y})"><rect x="-40" y="-13" width="80" height="26" rx="13" stroke="#cedcec" fill="white"/><text text-anchor="middle" y="5" font-size="14" font-weight="700" fill="${id === 'B' ? '#235ce1' : '#00796c'}">${f.plants[id].used} 件 → ${id}</text></g>`,
       )
       .join('')}
     </svg><div class="map-mobile">${Object.values(f.plants)
       .map((p) =>
         button(
           'plant:' + p.id,
           `<svg viewBox="0 0 240 164">${FactoryArt.site(p.id)}</svg><span><b>${p.id} · ${M.plants[p.id].name}</b>${p.used} / ${p.capacity} 件</span>${tag(p.blocked ? '发货受限' : p.status, p.blocked || p.status !== '运行中' ? 'orange' : 'green')}`,
         ),
       )
       .join('')}</div></div>`;
  }
  const logs = () =>
    runs[policy].frames
      .slice(0, step)
      .flatMap((f) => f.log)
      .reverse();
  function historyView(n) {
    return `<div class="feed">${logs()
      .slice(0, n)
      .map(
        (l) =>
          `<div class="row ${l.type}"><div class="pin">${icon({ route: 'flow', risk: 'warn', hold: 'shield', repair: 'status', good: 'check', info: 'box' }[l.type], 15)}</div><div><b>${l.title}</b><p>${esc(l.detail)}</p></div><time>${M.clock(l.t)}</time></div>`,
      )
      .join('')}</div>`;
  }
  function table(head, rows) {
    return `<div class="scroll"><table><thead><tr>${head.map((t) => `<th>${t}</th>`).join('')}</tr></thead><tbody>${rows.map((row) => `<tr>${row.map((x) => `<td>${x}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
  }
  function orders(f, limit = Infinity) {
    const list = f.orders
      .slice()
      .sort((a, b) => Number(!!a.completed) - Number(!!b.completed) || a.due - b.due);
    return table(
      ['订单编号', '产品', '交期', '已交付 / 订购', '暂存', '状态'],
      list.slice(0, limit).map((o) => {
        let state = o.completed
          ? o.completed <= o.due
            ? tag('准时完成', 'green')
            : tag('逾期完成', 'orange')
          : o.due <= step
            ? tag('已逾期', 'red')
            : o.held.B + o.held.C
              ? tag('待发货', 'orange')
              : tag('生产中', 'blue');
        return [
          button('order:' + o.id, o.id, 'link') + (o.priority === 3 ? ' ' + tag('急', 'orange') : ''),
          M.products[o.product].name,
          M.clock(o.due),
          `<b>${o.delivered}</b> / ${o.qty}`,
          o.held.B + o.held.C,
          state,
        ];
      }),
    );
  }
  function notes(f) {
    return FactoryAdvisor.inspect(f)
      .map(
        (n) =>
          `<div class="note">${tag(n.domain, 'blue')}<b>${n.title}</b><p>${n.body}</p><small>${n.evidence}</small></div>`,
      )
      .join('');
  }
  function overview(f) {
    return (
      metrics(f) +
      `<div class="split"><article class="network">
      ${titleBox('三厂协作网络', `<span class="muted">${M.clock(f.t)} – ${M.clock(f.time)}　·　当期投入 / 产能</span>`)}
      ${network(f)}
      <div class="under"><span>可用零件 <b>${f.stock}</b> 件</span><span>在途补料 <b>${f.transit}</b> 件</span><span>成品暂存 <b>${f.metrics.held}</b> 件</span>${button('page:1', '查看产能 ' + icon('right', 13), 'link')}</div>
      ${timebar()}</article>
      <article class="events">${titleBox('运行事件', button('events', '全部 ' + icon('right', 14), 'link'))}
      ${historyView(4)}
      <div class="focus">${button('advice', icon('ai', 19) + `<span>决策助手<b>${FactoryAdvisor.inspect(f)[0].title}</b></span>` + icon('right', 16), 'assistant')}</div></article>
      </div><div class="split lower"><article>${titleBox('订单追踪', button('page:1', '所有订单 ' + icon('right', 14), 'link'))}${orders(f, 4)}</article>
      <article>${titleBox('策略对比', button('page:2', '查看评测 ' + icon('right', 14), 'link'))}
        <div class="compact"><p>当前累计交付 · 件</p>${Object.keys(M.policies)
          .map((k, i) => {
            const v = runs[k].frames[step - 1].metrics.delivered;
            return `<div class="meter"><div>${M.policies[k]}<b>${v}</b></div><progress style="--color:${colors[i]}" max="${f.metrics.demand}" value="${v}"></progress></div>`;
          })
          .join('')}</div></article></div>`
    );
  }
  function production(f) {
    return `<article>${timebar()}</article><div class="tri">${Object.values(f.plants)
      .map(
        (p) => `<article class="site-summary">
      ${titleBox(p.id + ' · ' + M.plants[p.id].name, tag(p.blocked ? '发货受限' : p.status, p.blocked || p.status !== '运行中' ? 'orange' : 'green'))}
      <div class="site-detail"><svg viewBox="0 0 240 164">${FactoryArt.site(p.id)}</svg>
      <div>本时段投入 <strong>${p.used} / ${p.capacity}</strong>${button('plant:' + p.id, '设备详情 ' + icon('open', 13), 'link')}</div></div>
      <div class="strips">${runs[policy].frames.map((r, j) => `<button data-act="step:${j + 1}" title="${M.clock(r.t)} · ${j < step ? r.plants[p.id].used + ' 件' : '未回放'}" style="--h:${j < step ? (r.plants[p.id].used / Math.max(1, r.plants[p.id].capacity)) * 100 : 0}%"></button>`).join('')}</div>
       </article>`,
      )
      .join('')}</div>
       <article>${titleBox('已下达订单', button('new', icon('plus', 15) + '追加订单', 'primary'))}${orders(f)}</article>
       <article>${titleBox('当期生产分配', tag(M.clock(f.t) + ' – ' + M.clock(step)))}
       ${
         f.assignments.length
           ? table(
               ['订单', '原定工厂', '分配至', '装配', '合格', '拦截'],
               f.assignments.map((a) => [
                 a.orderId,
                 f.orders.find((o) => o.id === a.orderId).home,
                 a.site,
                 a.qty,
                 a.qty - a.rejected,
                 a.rejected,
               ]),
             )
           : '<p class="pad">本时段没有可执行的装配分配。</p>'
       }</article>`;
  }
  function graph() {
    const frames = Object.values(runs);
    const max = Math.ceil(frames[0].metrics.demand / 50) * 50;
    return `<svg viewBox="0 0 800 232" class="graph" role="img" aria-label="不同策略的累计交付曲线">
      ${[0, 1, 2, 3, 4].map((i) => `<path d="M48 ${18 + i * 46}h728" stroke="#e3eaf3"/><text x="37" y="${23 + i * 46}" text-anchor="end">${(max * (4 - i)) / 4}</text>`).join('')}
      ${[0, 4, 8, 12, 16, 20, 24].map((i) => `<text x="${48 + (728 * i) / 24}" y="226" text-anchor="middle">${M.clock(i)}</text>`).join('')}
      ${frames.map((r, i) => `<path transform="translate(48 18)" d="${linePath([0, ...r.frames.map((f) => f.metrics.delivered)], 728, 184, max)}" stroke="${colors[i]}" stroke-width="${5 - i}" fill="none" stroke-linejoin="round"/>`).join('')}</svg>`;
  }
  function evaluation() {
    const h = FactoryHealth.metrics,
      r = runs.predictive.metrics,
      b = runs.flow.metrics;
    const diff = (x) => (x > 0 ? '+' + x : '' + x);
    return `<article>${titleBox('企业经营 · 现金流与扩产', tag('多日推演', 'blue'))}
      <div class="compact"><p>面对订单波动，保持现状、按日租用产能，还是投资新产线？三组公司从同一市场出发，只根据历史经营结果决策。</p>
      <form id="companyForm"><div class="fields">
      ${input('days', '天数', 30, 1, 90)}${input('initialCash', '期初现金（元）', 52000, 0, 10000000)}
      ${input('price', '交付单价（元）', 62, 0, 10000)}${input('capacity', 'C 厂初始半小时产能', 4, 0, 20)}
      </div><button type="submit" class="primary">对比经营策略</button></form>
      <p>采用当前调度策略、种子与发货限制。每日随机抽取预设班次及订单量，独立于上方单班设置。交付两天后回款，每笔迟交扣 ¥320，开班至少需要 ¥16,000。</p>
      <div id="business" aria-live="polite"></div></div></article>
      <article>${titleBox('全班策略对照', tag('相同输入 · 种子 ' + config.seed, 'blue'))}
      ${table(
        ['调度策略', '合格交付', '准交率', '累计成本', '每交付件成本', '停机', '报废', '暂存', '用电'],
        Object.values(runs).map((run, i) => {
          const m = run.metrics;
          return [
            `<i class="dot" style="background:${colors[i]}"></i><b>${M.policies[run.policy]}</b>`,
            m.delivered + ' / ' + m.demand,
            pct(m.onTime),
            '¥' + nf(m.cost),
            m.perUnit === null ? '—' : '¥' + m.perUnit,
            m.downtime + ' min',
            m.scrap,
            m.held,
            m.energy + ' kWh',
          ];
        }),
      )}
      <div class="finding">${icon('info')} <span>相对动态调度，加入预测维护后交付 ${diff(r.delivered - b.delivered)} 件，准时完成 ${diff(b.late - r.late)} 单，停机 ${diff(r.downtime - b.downtime)} 分钟，成本变化 ¥${diff(r.cost - b.cost)}。模拟结果仅用于比较假设。</span></div></article>
      <div class="split"><article>${titleBox('累计交付曲线', tag('全班 · 件'))}${graph()}</article>
      <article>${titleBox('设备预警模型', tag('合成测试', 'orange'))}<div class="compact"><h3>逻辑回归 · B 厂</h3><p>用最近的温度与振动预测短期异常。${h.samples} 条独立合成测试轨迹。</p><div class="scores"><div><strong>${pct(h.recall)}</strong>召回率</div><div><strong>${pct(h.precision)}</strong>精确率</div><div><strong>${h.falsePositives}</strong>误报</div></div><p>切换到「传感器误报」，观察不必要的检修造成的成本。</p></div></article></div>
      <article>${titleBox('场景压力测试', button('suite', icon('chart') + '运行 63 个班次', 'primary'))}
        <div id="suite"><p class="pad">7 个预设场景 × 3 个种子 × 3 种策略。保留当前网安快照，使用预设产能与订单。结果按场景显示各策略的平均交付量。</p></div></article>
      <article>${titleBox('评测口径')}<div class="explain"><p>所有策略共用订单、物料、设备扰动和随机数。固定分厂只走原定工艺路线，动态调度每半小时使用最小费用最大流分配。预测策略在此基础上允许提前检修。</p><p>模型分数达到严重阈值可触发一次 60 分钟检修。仿真假定该检修可以避免本次故障，此假设会直接影响收益。准交率按到期订单是否足量交付计算，同一时段的交付发生在时段末。</p><p>模拟成本包含初始零件、加工、装配、切换、报废和维修。单位交付成本包含尚未交付的在制投入，不是利润。订单调度只优化当期可生产数量和分配代价。</p></div></article>`;
  }
  function company(options) {
    const { strategies, compare } = FactoryCompany;
    const { results } = compare({ ...options, seed: config.seed, policy, snapshot });
    const money = (v) => '¥' + nf(v);
    $('#business').innerHTML = table(
      ['经营策略', '准交单数', '交付件数', '投资与租金', '最低现金', '停工天数', '期末现金', '应收', '资金净增'],
      results.map((r) => [
        strategies[r.strategy], r.onTime + ' / ' + r.orders, r.delivered,
        money(r.investmentAndRent), money(r.lowestCash), r.stoppedDays,
        money(r.cash), money(r.receivable), money(r.net),
      ]),
    ) + '<p>资金净增 = 期末现金 + 应收 − 期初现金。扩产费用当期全额扣除。租用每天 ¥650，新产线 ¥7,200，三天后投产，均最多增加 4 件半小时产能。</p>' +
      results.map((r) => `<details><summary>${strategies[r.strategy]} · 每日账本</summary>${table(
        ['日', '决策', 'C 产能', '准交', '交付', '开票', '回款', '生产费', '迟交扣款', '投资与租金', '现金', '应收'],
        r.ledger.map((d) => [
          d.day, d.operating ? (d.action === 'hold' ? '—' : strategies[d.action]) : '资金不足',
          d.capacity, d.orders - d.late + '/' + d.orders, d.delivered, money(d.invoiced),
          money(d.collected), money(d.cost), money(d.penalty), money(d.capital),
          money(d.cash), money(d.receivable),
        ]),
      )}</details>`).join('');
  }
  function runSuite() {
    const results = E.suite([17, 42, 113], snapshot);
    $('#suite').innerHTML = table(
      ['预设场景', ...Object.values(M.policies), '预测相对动态 · 成本差'],
      Object.keys(M.presets).map((k) => {
        const mean = (p, field) =>
          results.filter((v) => v.policy === p && v.name === k).reduce((a, v) => a + v[field], 0) / 3;
        return [
          M.presets[k][0],
          ...Object.keys(M.policies).map((p) => nf(mean(p, 'delivered')) + ' 件'),
          '¥' + nf(mean('predictive', 'cost') - mean('flow', 'cost')),
        ];
      }),
    );
  }
  function security(f) {
    const link = runs[policy].link;
    return `<article>${titleBox('Containment Is All You Need', tag(snapshot ? '已导入离线快照' : '独立模式', snapshot ? 'orange' : 'green'), 'shield')}
       <div class="explain"><h3>${link ? esc(link.summary) : '未加载外部限制'}</h3>
       <p>只读解析网安项目的物流演练终报。映射到本地虚拟仓库，仅影响本次推演中的成品发货。不会发送网络请求、创建运单或改变对方系统。</p>
       <div class="buttons">${button('bridge', icon('link') + '导入演练 JSON', 'primary')}${button('example', '载入模拟快照')}${snapshot ? button('unlink', '移除外部快照') : ''}</div></div></article>
       <article>${titleBox('发货限制与影响', tag('截至 ' + M.clock(step)))}${table(
         ['虚拟仓库', '映射', '外部限制', '本时段状态', '暂存', '已发货'],
         ['B', 'C'].map((id, i) => {
           const p = f.plants[id];
           return [
             'depot-L0' + (i + 1),
             id + ' 厂',
             esc(link?.restrictions.find((r) => r.site === id)?.reason || '无'),
             tag(p.blocked ? '暂停发货' : '可以发货', p.blocked ? 'orange' : 'green'),
             p.held,
             p.shipped,
           ];
         }),
       )}<div class="pad">外部快照在本次班次内持续生效。移除快照会重算模拟班次，不会解除源系统的真实限制。场景自带的本地发货限制仍独立生效。</div>
       ${timebar()}</article><article>${titleBox('业务侧复核建议')}${notes(f)}</article>`;
  }
  const platform = [
    [
      '工业世界模型',
      '1 个班次、24 个时段，订单、物料、产线、库存和设备扰动都可回放。',
      '工厂数据校准、长期物理演化与因果推演。',
      0,
    ],
    [
      '工业智能体',
      '只读规则助手根据设备、交期、产能和安全状态整理证据。',
      '大模型工具调用、跨部门协商与人工审批。',
      'advice',
    ],
    [
      '自主决策',
      '固定分厂、动态最小费用最大流、预警触发的维护策略。',
      '多班次约束规划、维修资源和计划稳定性。',
      2,
    ],
    [
      '研发与设计',
      '四个产品定义和工艺资格约束，支持自定义需求。',
      '工程图、材料、产品设计与可制造性验证。',
      1,
    ],
    [
      '工业执行',
      '虚拟加工、在途、装配、模拟质检、报废与发货。',
      '真实视觉检测、MES 只读适配和机器人数据。',
      1,
    ],
    ['产业协作', '三厂联合分配、转单、备用产能和订单追溯。', '企业独立经营、隐私约束、报价与履约协商。', 0],
    [
      'AI 评测',
      '按同一场景比较三种策略，支持多种子试验和失败案例。',
      '保留未知工况、历史回放和外部模型评测。',
      2,
    ],
    [
      '安全与韧性',
      '导入现有网安项目的模拟终报，按仓限制发货并核算影响。',
      '在线授权、回执对账和人工接管。',
      3,
    ],
  ];
  function architecture() {
    return `<article class="vision"><div>KEEP THE FACTORY RUNNING　/　V0.1</div><h2>从一项需求到多厂协同交付</h2>
     <p>验证工厂在信息有限、资源受限和异常发生时如何重新组织生产。当前版本按集中式调度运行，使用合成工业数据。</p></article>
      <div class="grid4">${platform.map(([name, a, b, index], i) => `<article class="platform"><div>0${i + 1}　/　${i === 3 ? '产品约束' : '仿真实现'}</div><h2>${name}</h2><p>${a}</p><small>后续方向</small><p>${b}</p>${button(index === 'advice' ? 'advice' : 'page:' + index, '打开模块 ' + icon('open', 15), 'link')}</article>`).join('')}</div>`;
  }
  function draw(rebuild = true) {
    if (rebuild) shell();
    $('#content').innerHTML =
      (snapshot && page !== 3 && page !== 5
        ? `<div class="alert">${icon('shield')} ${runs[policy].link.summary} ${button('page:3', '查看', 'link')}</div>`
        : '') + [overview, production, evaluation, security, architecture, FactoryNetworkUI.render][page](current());
  }
  function stop() {
    clearInterval(interval);
    interval = null;
  }
  function seek(value) {
    step = Math.max(1, Math.min(M.steps, Number(value)));
    if (step === M.steps) stop();
    draw(false);
  }
  function reload(input = config, link = snapshot, msg = '') {
    const next = E.compare(input, link);
    stop();
    runs = next;
    config = runs.fixed.config;
    snapshot = link;
    $('#sheet').close();
    draw();
    if (msg) toast(msg);
  }
  function toast(text) {
    clearTimeout(notice);
    $('#toast').textContent = text;
    $('#toast').classList.add('show');
    notice = setTimeout(() => $('#toast').classList.remove('show'), 4500);
  }
  function modal(name, html) {
    const play = !!interval;
    stop();
    if (play) draw(false);
    const el = $('#sheet');
    el.innerHTML =
      titleBox(name, button('close', icon('x', 20), 'ico" aria-label="关闭')) +
      `<div class="sheet-content">${html}</div>`;
    if (!el.open) el.showModal();
  }
  const input = (id, label, value, min, max) =>
    `<label>${label}<input id="${id}" type="number" min="${min}" max="${max}" value="${value}" required></label>`;
  function settings() {
    modal(
      '仿真参数',
      `<form id="settings"><p>每个时段 30 分钟。更新参数后，三种策略将从班次开始重新计算。</p>
     <div class="fields">${input('seed', '随机种子', config.seed, 1, 999999)}${input('volume', '基础订单规模 (%)', config.volume, 50, 160)}
     ${input('reserve', 'C 厂产能 (件/时段)', config.reserve, 0, 20)}
     ${input('duration', '故障持续 (时段)', config.duration, 1, 6)}
     <label>扰动基准时间${select('start', Object.fromEntries(Array.from({ length: 14 }, (_, i) => [i + 5, M.clock(i + 5)])), String(config.start), '扰动基准时间')}</label></div>
     <h3>启用扰动</h3><div class="checks">${Object.entries(labelMap)
       .map(
         ([key, t]) =>
           `<label><input type="checkbox" name="event" value="${key}" ${config.events.includes(key) ? 'checked' : ''}>${t}</label>`,
       )
       .join('')}</div>
     <p>相对基准时间：供料延迟提前 2 小时，加急单提前 30 分钟，发货暂停延后 30 分钟，质量漂移延后 90 分钟。误报和故障互斥。</p>
     <div class="buttons"><button type="submit" class="primary">应用并重算</button>${button('import', '导入实验包')}${button('resetConfig', '重置场景')}</div>
     </form>`,
    );
  }
  function newOrder() {
    modal(
      '追加模拟订单',
      `<form id="orderForm"><p>订单进入三组对照试验。已添加 ${config.extra.length} / 8 笔，可重置场景清除。</p>
      <div class="fields"><label>产品${select('product', Object.fromEntries(Object.entries(M.products).map(([k, p]) => [k, p.name + ' · ' + p.eligible.join('/')])), 'M', '产品')}</label>
      ${input('qty', '件数', 20, 1, 150)}
      <label>下达${select('release', Object.fromEntries(Array.from({ length: 24 }, (_, i) => [i, M.clock(i)])), String(step - 1), '下达时间')}</label>
      <label>交期${select('due', Object.fromEntries(Array.from({ length: 24 }, (_, i) => [i + 1, M.clock(i + 1)])), String(Math.min(24, step + 4)), '截止时间')}</label>
      <label>优先级${select('priority', { 1: '普通', 2: '优先', 3: '加急' }, '2', '优先级')}</label></div><div class="buttons"><button type="submit" value="preview">试算交期</button><button type="submit" value="add" class="primary">新增并重算</button></div><div id="offer" aria-live="polite"></div></form>`,
    );
  }
  function preview(order) {
    const { suggestedDue, options } = FactoryCommitments.quote(config, order, policy, snapshot);
    const requested = options[0];
    const r = requested.resources;
    const alternative = suggestedDue !== null && suggestedDue !== order.due;
    const verdict = suggestedDue === null ? '本班次暂无合适交期' :
      alternative ? '建议改至 ' + M.clock(suggestedDue) : '原交期可行';
    const rows = options.filter((o) => o === requested || o.due === suggestedDue);
    $('#offer').innerHTML = `
      <h3>接单试算 · ${M.policies[policy]}</h3>
      ${tag(verdict, alternative || suggestedDue === null ? 'orange' : 'green')}
      <p>下达时，已知订单中截至 ${M.clock(order.due)} 仍需装配 ${r.demand.material} 件，可用零件最多 ${r.capacity.material} 件。${r.shortfall ? `计入工艺与产能限制，至少缺 ${r.shortfall} 件。` : '资源上界未显示缺口，仍需核对回放。'}</p>
      ${table(['交期', '新单完成', '受影响原单', '班次成本变化'], rows.map((o) => [
        M.clock(o.due), o.completed === null ? '未完成' : M.clock(o.completed),
        o.displaced.length + ' 单', '¥' + nf(o.costDelta),
      ]))}
      ${requested.displaced.length ? '<p>原交期影响 ' + requested.displaced.join('、') + '</p>' : ''}
      <p>表格按整班场景回放。建议取新单准交且原单不新增逾期、不加重延误、不减少交付的最早可选交期。尚未下单。</p>
      ${alternative ? button('adopt:' + suggestedDue, '填入建议交期') : ''}`;
  }
  function plant(id) {
    const f = current(),
      p = f.plants[id],
      s = M.plants[id];
    modal(
      id + ' · ' + s.name,
      `<svg class="hero-plant" viewBox="0 0 240 164">${FactoryArt.site(id)}</svg>
      <h3>${s.location} · ${s.role}　${tag(p.status)} ${p.blocked ? tag('发货受限', 'orange') : ''}</h3>
      <p>${M.clock(f.t)} – ${M.clock(f.time)}　投入 ${p.used} / ${p.capacity} 件，合格 ${p.good} 件，报废 ${p.scrap} 件。</p>
      ${
        id === 'A'
          ? `<p>在途 ${f.transit} 件，下个时段进入共享零件库存。</p>`
          : `<p>工艺资格：${Object.values(M.products)
              .filter((x) => x.eligible.includes(id))
              .map((x) => x.name)
              .join('、')}。当前发货 ${p.shipped} 件，暂存 ${p.held} 件。</p>`
      }
      ${id === 'B' ? `<h3>设备监测</h3><p>${f.sensor.vibration} mm/s · ${f.sensor.temperature} °C · 风险分 ${pct(f.sensor.risk)}</p><p>${f.sensor.explanation}</p>` : ''}
      <h3>本班运行记录</h3>${table(
        ['时段开始', '投入', '合格', '状态'],
        runs[policy].frames
          .slice(0, step)
          .reverse()
          .map((g) => [M.clock(g.t), g.plants[id].used, g.plants[id].good, g.plants[id].status]),
      )}`,
    );
  }
  function trace(id) {
    const o = current().orders.find((x) => x.id === id);
    const rows = runs[policy].frames
      .slice(0, step)
      .flatMap((f) =>
        f.assignments
          .filter((a) => a.orderId === id)
          .map((a) => [M.clock(f.t), a.site, a.qty, a.qty - a.rejected, a.rejected]),
      );
    modal(
      '生产追溯 · ' + id,
      `<h3>${M.products[o.product].name} · ${o.qty} 件</h3><p>${M.clock(o.release)} 下达，${M.clock(o.due)} 交期，${o.completed ? M.clock(o.completed) + ' 完成' : '尚未完成'}。原定 ${o.home} 厂。</p><p>已交付 ${o.delivered} 件 · B 暂存 ${o.held.B} 件 · C 暂存 ${o.held.C} 件 · 待产 ${E.remaining(o)} 件。</p>` +
        (rows.length
          ? table(['时段开始', '工厂', '投入', '合格', '报废'], rows)
          : '<p>暂未分配生产资源。</p>'),
    );
  }
  function download() {
    // 导出时只保留适配器实际使用的模拟字段。原始文件中的无关内容不外传。
    const payload = {
      format: 'kfr/v1',
      config,
      snapshot: snapshot ? Bridge.compact(snapshot) : null,
      policy,
      step,
      runs,
    };
    const url = URL.createObjectURL(
      new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' }),
    );
    const a = document.createElement('a');
    a.href = url;
    a.download = 'KFR-' + config.name + '-' + config.seed + '.json';
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 3000);
    toast('已生成场景、三组轨迹与评测结果');
  }
  function action(name, v) {
    switch (name) {
      case 'page':
        stop();
        page = +v;
        draw();
        window.scrollTo(0, 0);
        break;
      case 'step':
        stop();
        seek(v);
        break;
      case 'reset':
        stop();
        seek(1);
        break;
      case 'speed':
        fast = !fast;
        if (interval) {
          stop();
          action('play');
        } else draw(false);
        break;
      case 'play':
        if (interval) stop();
        else {
          if (step === M.steps) step = 1;
          interval = setInterval(() => seek(step + 1), fast ? 500 : 1500);
        }
        draw(false);
        break;
      case 'next':
        stop();
        seek(step + 1);
        break;
      case 'settings':
        settings();
        break;
      case 'new':
        newOrder();
        break;
      case 'adopt':
        $('#due').value = v;
        $('#offer').replaceChildren();
        $('#due').focus();
        break;
      case 'order':
        trace(v);
        break;
      case 'plant':
        plant(v);
        break;
      case 'resetConfig':
        reload(M.preset(), snapshot, '已重置班次参数，保留外部联动状态');
        break;
      case 'export':
        download();
        break;
      case 'import':
      case 'bridge':
        fileMode = name;
        $('#upload').value = '';
        $('#upload').click();
        break;
      case 'events':
        modal('班次事件 · 截至 ' + M.clock(step), historyView(Infinity));
        break;
      case 'advice':
        modal(
          '决策助手 · 规则分析',
          `<p>只读取截至 ${M.clock(step)} 的模拟观测，建议不会触发操作。</p>` + notes(current()),
        );
        break;
      case 'example':
        reload(config, Bridge.example, '已加载模拟终报');
        break;
      case 'unlink':
        reload(config, null, '已在独立模式重新计算');
        break;
      case 'close':
        $('#sheet').close();
        break;
      case 'suite':
        runSuite();
        break;
    }
  }
  document.addEventListener('click', (ev) => {
    const el = ev.target.closest('[data-act]');
    if (el) action(...el.dataset.act.split(':'));
    if (ev.target === $('#sheet') && ev.clientX < ev.target.getBoundingClientRect().left) ev.target.close();
  });
  document.addEventListener('keydown', (e) => {
    if (e.target.matches('.plant') && ['Enter', ' '].includes(e.key)) {
      e.preventDefault();
      action(...e.target.dataset.act.split(':'));
    }
  });
  document.addEventListener('change', (e) => {
    const el = e.target;
    if (el.id === 'preset') reload(M.preset(el.value));
    if (el.id === 'policy') {
      stop();
      policy = el.value;
      draw(false);
    }
    if (el.id === 'time') {
      stop();
      seek(el.value);
      $('#time').focus({ preventScroll: true });
    }
    if (el.name === 'event' && el.checked && ['noise', 'breakdown'].includes(el.value))
      $(`[value="${el.value === 'noise' ? 'breakdown' : 'noise'}"][name="event"]`).checked = false;
  });
  document.addEventListener('input', (e) => {
    if (e.target.closest('#companyForm')) $('#business').replaceChildren();
    if (e.target.closest('#orderForm')) $('#offer').replaceChildren();
    if (e.target.id === 'time') {
      stop();
      $('.transport b').textContent = M.clock(+e.target.value);
      e.target.style.setProperty('--fill', (100 * (e.target.value - 1)) / 23 + '%');
    }
  });
  function error(message) {
    if ($('#sheet').open) {
      $('#sheet .error')?.remove();
      $('#sheet .sheet-content').insertAdjacentHTML('beforeend', `<p class="error">${esc(message)}</p>`);
    } else toast(message);
  }
  document.addEventListener('submit', (ev) => {
    ev.preventDefault();
    const n = (id) => Number($('#' + id).value);
    try {
      if (ev.target.id === 'companyForm')
        return company({ days: n('days'), initialCash: n('initialCash'), price: n('price'), reserve: n('capacity') });
      if (ev.target.id === 'settings')
        reload({
          ...config,
          ...Object.fromEntries(['seed', 'reserve', 'start', 'duration', 'volume'].map((k) => [k, n(k)])),
          events: new FormData(ev.target).getAll('event'),
        });
      else if (ev.target.id === 'orderForm') {
        if (n('due') <= n('release')) throw new Error('交期必须晚于下达时间');
        $('#sheet .error')?.remove();
        const order = {
          product: $('#product').value,
          qty: n('qty'),
          priority: n('priority'),
          release: n('release'),
          due: n('due'),
        };
        if (ev.submitter?.value === 'preview') return preview(order);
        reload(
          { ...config, extra: [...config.extra, order] },
          snapshot,
          '订单已加入全部三组实验',
        );
      }
    } catch (err) {
      error(err.message);
    }
  });
  $('#upload').addEventListener('change', async (ev) => {
    const file = ev.target.files[0];
    if (!file) return;
    const target = fileMode;
    try {
      if (file.size > 4 * 1024 * 1024) throw new Error('文件超过 4 MB');
      const doc = JSON.parse((await file.text()).replace(/^\uFEFF/, ''));
      if (target === 'bridge') reload(config, Bridge.compact(doc), '网安快照已应用');
      else {
        if (doc?.format !== 'kfr/v1' || !doc.config || !Object.hasOwn(doc, 'snapshot'))
          throw new Error('请选择 kfr/v1 实验包');
        if (snapshot && JSON.stringify(snapshot) !== JSON.stringify(doc.snapshot))
          throw new Error('当前已联动。切换快照前请先在网安联动页移除现有快照。');
        const source = doc.snapshot === null ? null : Bridge.compact(doc.snapshot);
        const next = E.compare(doc.config, source);
        if (typeof doc.policy === 'string' && Object.hasOwn(M.policies, doc.policy)) policy = doc.policy;
        if (Number.isInteger(doc.step) && doc.step >= 1 && doc.step <= 24) step = doc.step;
        reload(next.fixed.config, source, '实验已从输入重新计算');
      }
    } catch (err) {
      error('未更改当前实验。' + (err instanceof SyntaxError ? 'JSON 无法解析。' : err.message));
    }
  });
  draw();
})();
