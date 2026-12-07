(() => {
  'use strict';

  const statuses = {
    live: '本次读取',
    cache: '缓存数据',
    ready: '已配置',
    available: '可查询',
    reference: '官方入口',
    mixed: '部分更新',
    verified: '已核验',
    snapshot: '存档快照',
    stale: '较早数据',
    unconfigured: '待配置',
    invalid: '配置待核对',
    unavailable: '暂不可用',
    empty: '查无结果',
    not_found: '查无结果',
  };
  const accessLabels = {
    public: '公开数据',
    official: '公开数据',
    open: '公开数据',
  };
  const programStatuses = {
    running: '播出中',
    ended: '已完结',
    'in development': '开发中',
    'to be determined': '待定',
    upcoming: '待播',
    announced: '已公布',
    scheduled: '已排期',
    released: '已上线',
  };
  const programKinds = {
    scripted: '剧集',
    variety: '综艺',
    reality: '真人秀',
    documentary: '纪录片',
    animation: '动画',
    talk: '访谈',
  };
  const dateFormat = new Intl.DateTimeFormat('zh-CN', { timeZone: 'Asia/Shanghai', dateStyle: 'medium', timeStyle: 'short' });
  const initialQuery = '走马上任';
  let activeRoot;
  let health = { data: null, pending: false, error: false };
  let search = { query: initialQuery, data: null, pending: false, error: false, controller: null };
  const schedulePageSize = 18;
  let schedule = { data: null, pending: false, error: false, date: '', channel: '', limit: schedulePageSize };
  const roots = new WeakSet();

  function text(value) {
    const entities = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
    return String(value ?? '').replace(/[&<>"']/g, character => entities[character]);
  }

  function label(value) {
    return typeof value === 'string' ? value.trim() : '';
  }

  function safeUrl(value) {
    if (!label(value)) return null;
    try {
      const url = new URL(value);
      if (url.protocol !== 'https:' || url.username || url.password ||
          [...url.searchParams.keys()].some(key => /(?:token|secret|passw|auth|credential|signature|[_-]?api[_-]?key|[_-]?access[_-]?key)/i.test(key))) return null;
      return url.href;
    } catch {
      return null;
    }
  }

  function link(value, title) {
    const url = safeUrl(value);
    return url ? `<a class="text-button" target="_blank" rel="noopener noreferrer" href="${text(url)}">${text(title)}</a>` : '';
  }

  function time(value) {
    if (!label(value)) return '';
    const parsed = new Date(value);
    if (!Number.isFinite(parsed.getTime())) return '';
    return `<time datetime="${text(parsed.toISOString())}">${text(dateFormat.format(parsed))}</time>`;
  }

  function simpleDate(value) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(label(value))) return '';
    const parsed = new Date(value);
    if (!Number.isFinite(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== value) return '';
    return `<time datetime="${text(value)}">${text(value)}</time>`;
  }

  function badge(status) {
    const normalized = label(status).toLowerCase();
    const known = Object.hasOwn(statuses, normalized) ? normalized : 'unknown';
    return `<span class="source-link-status" data-status="${known}">${statuses[known] || '待核实'}</span>`;
  }

  function access(value) {
    const stated = label(value).toLowerCase();
    return Object.hasOwn(accessLabels, stated) ? accessLabels[stated] : label(value);
  }

  function sourceChecks(checks) {
    if (!Array.isArray(checks)) return '';
    const rows = checks.slice(0, 8).flatMap(check => {
      if (!label(check?.title)) return [];
      const date = simpleDate(check.date);
      return [`<li>${link(check.sourceUrl, check.title) || text(check.title)}${date || ''}${badge(check.status)}</li>`];
    });
    return rows.length ? `<ul class="source-link-checks" aria-label="监测记录">${rows.join('')}</ul>` : '';
  }

  function sourceCard(source) {
    if (!source || !label(source.name)) return '';
    const scope = access(source.access);
    const last = time(source.lastFetchedAt);
    const checked = last ? '' : time(source.lastCheckedAt);
    const destination = link(source.officialUrl, '官方入口');
    const docs = safeUrl(source.documentationUrl) !== safeUrl(source.officialUrl) ? link(source.documentationUrl, '来源说明') : '';
    return `<li class="source-link-card">
      <header><h3>${text(source.name)}</h3>${badge(source.status)}</header>
      ${label(source.description) ? `<p>${text(source.description)}</p>` : ''}
      ${scope || last || checked ? `<p class="source-link-meta">${scope ? `<span>${text(scope)}</span>` : ''}${last ? `<span>数据读取于 ${last}</span>` : ''}${checked ? `<span>检查于 ${checked}</span>` : ''}</p>` : ''}
      ${destination || docs ? `<div class="source-link-actions">${destination}${docs}</div>` : ''}
      ${sourceChecks(source.checks)}
    </li>`;
  }

  function healthResult() {
    const cards = (health.data?.sources || []).map(sourceCard).filter(Boolean);
    const error = health.error ? '<p class="source-page-message" role="status">暂时无法读取来源状态，请刷新重试。</p>' : '';
    if (cards.length) return error + `<ul class="source-link-grid">${cards.join('')}</ul>`;
    return error || `<p class="source-page-message" role="status">${health.pending ? '正在读取数据来源…' : '暂无可显示的数据来源。'}</p>`;
  }

  function translated(value, labels) {
    const clean = label(value);
    const lower = clean.toLowerCase();
    return Object.hasOwn(labels, lower) ? labels[lower] : clean;
  }

  function programCard(program) {
    if (!program || !label(program.title)) return '';
    const aliases = Array.isArray(program.aliases)
      ? [...new Set(program.aliases.map(label).filter(alias => alias && alias !== label(program.title)))].slice(0, 6)
      : [];
    const details = [
      simpleDate(program.premiereDate),
      translated(program.status, programStatuses),
      translated(program.kind, programKinds),
      label(program.channel),
      label(program.region),
    ];
    const official = link(program.officialUrl, '查看官方页');
    const source = safeUrl(program.sourceUrl) !== safeUrl(program.officialUrl)
      ? link(program.sourceUrl, '查看节目来源') : '';
    return `<li class="program-result">
      <div><h3>${text(program.title)}</h3>
      ${aliases.length ? `<p class="program-aliases">别名　${text(aliases.join('、'))}</p>` : ''}
      <p class="source-link-meta">${details.map((detail, index) => detail
        ? `<span>${index === 0 ? `首播 ${detail}` : text(detail)}</span>` : '').join('')}</p></div>
      ${official || source ? `<div class="source-link-actions">${official}${source}</div>` : ''}
    </li>`;
  }

  function programResult() {
    if (search.pending) return '<p class="source-page-message" role="status">正在查询节目…</p>';
    if (!search.data) {
      return `<p class="source-page-message" role="status">${search.error ? '暂时无法查询节目，请稍后重试。' : '输入片名、综艺名称或别名。'}</p>`;
    }
    const programs = search.data.programs.map(programCard).filter(Boolean);
    const fetched = time(search.data.fetchedAt);
    const serviceError = search.error || ['unavailable', 'invalid'].includes(search.data.status);
    const emptyText = serviceError ? '暂时无法查询节目，请稍后重试。' : '当前数据来源没有找到匹配节目。';
    return `<div class="program-result-count" role="status">
      <span>${programs.length ? `${programs.length} 个匹配节目` : emptyText}</span>
      ${programs.length && label(search.data.status) ? badge(search.data.status) : ''}
      ${fetched ? `<span>读取于 ${fetched}</span>` : ''}
    </div>
    ${programs.length ? `<ul class="program-results">${programs.join('')}</ul>` : ''}`;
  }

  function attribution() {
    return `<p class="program-attribution">节目资料包括 ${link('https://www.tvmaze.com/', 'TVmaze')} 提供的数据。授权协议 ${link('https://creativecommons.org/licenses/by-sa/4.0/', 'CC BY-SA 4.0')}。</p>`;
  }

  function scheduleOptions(values, selected, initial) {
    return `<option value="">${initial}</option>${values.map(value =>
      `<option value="${text(value)}"${value === selected ? ' selected' : ''}>${text(value)}</option>`).join('')}`;
  }

  function scheduleFilters() {
    const rows = schedule.data?.programs ?? [];
    if (!rows.length) return '';
    const dates = [...new Set(rows.map(row => label(row.date)).filter(Boolean))].sort();
    const channels = [...new Set(rows.map(row => label(row.channel)).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'zh-CN'));
    return `<label><span>排期日期</span><select data-schedule-filter="date">${scheduleOptions(dates, schedule.date, '全部日期')}</select></label>
      <label><span>播出平台</span><select data-schedule-filter="channel">${scheduleOptions(channels, schedule.channel, '全部平台')}</select></label>`;
  }

  function scheduleResult() {
    const all = schedule.data?.programs ?? [];
    if (!all.length) {
      const message = schedule.pending ? '正在读取已知排期…' : schedule.error || schedule.data?.status === 'unavailable'
        ? '暂时无法读取排期，请刷新重试。' : '当前资料库没有可展示的排期。';
      return `<p class="source-page-message" role="status">${message}</p>`;
    }

    const matches = all.filter(row => (!schedule.date || row.date === schedule.date) &&
      (!schedule.channel || row.channel === schedule.channel));
    const shown = matches.slice(0, schedule.limit);
    const fetched = time(schedule.data.fetchedAt);
    const rows = shown.map(row => {
      const official = link(row.officialUrl, '官方页');
      const source = safeUrl(row.sourceUrl) !== safeUrl(row.officialUrl) ? link(row.sourceUrl, '节目资料') : '';
      return `<tr>
        <td>${simpleDate(row.date) || '—'}</td>
        <th scope="row">${text(row.title)}${label(row.episodeTitle) ? `<small>${text(row.episodeTitle)}</small>` : ''}</th>
        <td>${text(row.channel || '—')}</td>
        <td><div class="source-link-actions">${official}${source}</div></td>
      </tr>`;
    });

    return `<div class="program-result-count" role="status">
      <span>${matches.length ? `已显示 ${shown.length} / ${matches.length} 条排期` : '没有匹配的排期。'}</span>
      ${badge(schedule.data.status)}
      ${fetched ? `<span>读取于 ${fetched}</span>` : ''}
      ${schedule.error ? '<span>刷新未完成，仍显示上次读取结果。</span>' : ''}
    </div>
    ${rows.length ? `<div class="program-schedule-scroll" tabindex="0" role="region" aria-label="节目已知排期表">
      <table class="rank-table">
        <thead><tr><th scope="col">日期</th><th scope="col">节目 / 剧集</th><th scope="col">播出平台</th><th scope="col">来源</th></tr></thead>
        <tbody>${rows.join('')}</tbody>
      </table>
    </div>` : ''}
    ${matches.length > shown.length ? `<div class="program-schedule-more"><button type="button" class="button" data-schedule-more>再显示 ${Math.min(schedulePageSize, matches.length - shown.length)} 条</button></div>` : ''}`;
  }

  function render() {
    return `<div class="source-page-grid">
      <section class="panel source-page-panel" aria-labelledby="source-health-heading">
        <header class="panel-head source-page-heading">
          <div><h1 id="source-health-heading">数据来源状态</h1><p>查看各平台的读取状态和官方入口。</p></div>
          <button type="button" class="button" data-sources-refresh${health.pending ? ' disabled' : ''}>${health.pending ? '正在读取…' : '刷新状态'}</button>
        </header>
        <div data-sources-health aria-busy="${health.pending}">${healthResult()}</div>
      </section>
      <section class="panel source-page-panel" aria-labelledby="program-search-heading">
        <header class="panel-head"><div><h2 id="program-search-heading">节目查询</h2><p>查询节目名称、首播信息及来源。</p></div></header>
        <form class="program-search" data-program-form>
          <label><span>节目名称</span><input type="search" name="q" maxlength="120" value="${text(search.query)}" placeholder="例如 走马上任" required></label>
          <button type="submit" class="button primary">查询</button>
        </form>
        <div data-program-results aria-busy="${search.pending}">${programResult()}</div>
        ${attribution()}
      </section>
      <section class="panel source-page-panel" aria-labelledby="program-schedule-heading">
        <header class="panel-head source-page-heading">
          <div><h2 id="program-schedule-heading">已知排期</h2><p>查看资料库收录的播出计划。实际播出与参演信息以播出平台为准。</p></div>
          <button type="button" class="button" data-schedule-refresh${schedule.pending ? ' disabled' : ''}>${schedule.pending ? '正在读取…' : '刷新排期'}</button>
        </header>
        <div class="program-schedule-filters" data-schedule-filters>${scheduleFilters()}</div>
        <div data-schedule-results aria-busy="${schedule.pending}">${scheduleResult()}</div>
        ${attribution()}
      </section>
    </div>`;
  }

  function reflectHealth() {
    const pane = activeRoot?.querySelector('[data-sources-health]');
    if (!pane) return;
    pane.innerHTML = healthResult();
    pane.setAttribute('aria-busy', String(health.pending));
    const refresh = activeRoot.querySelector('[data-sources-refresh]');
    refresh.disabled = health.pending;
    refresh.textContent = health.pending ? '正在读取…' : '刷新状态';
  }

  function reflectSearch() {
    const pane = activeRoot?.querySelector('[data-program-results]');
    if (!pane) return;
    pane.innerHTML = programResult();
    pane.setAttribute('aria-busy', String(search.pending));
  }

  function reflectSchedule(updateFilters = false) {
    const pane = activeRoot?.querySelector('[data-schedule-results]');
    if (!pane) return;
    pane.innerHTML = scheduleResult();
    pane.setAttribute('aria-busy', String(schedule.pending));
    const refresh = activeRoot.querySelector('[data-schedule-refresh]');
    refresh.disabled = schedule.pending;
    refresh.textContent = schedule.pending ? '正在读取…' : '刷新排期';
    if (updateFilters) activeRoot.querySelector('[data-schedule-filters]').innerHTML = scheduleFilters();
  }

  async function fetchSchedule() {
    if (schedule.pending) return;
    schedule.pending = true;
    schedule.error = false;
    reflectSchedule();
    try {
      const response = await fetch('./api/program-schedule', { cache: 'no-store' });
      if (!response.ok) throw new Error('Schedule request failed.');
      const data = await response.json();
      if (!Array.isArray(data?.programs) || data.status === 'unavailable') throw new Error('Schedule unavailable.');
      const programs = data.programs.filter(row => label(row?.title) && simpleDate(row.date)).sort((a, b) =>
        a.date.localeCompare(b.date) || a.title.localeCompare(b.title, 'zh-CN'));
      schedule.data = { programs, status: data.status, fetchedAt: data.fetchedAt };
      if (!programs.some(row => row.date === schedule.date)) schedule.date = '';
      if (!programs.some(row => row.channel === schedule.channel)) schedule.channel = '';
    } catch {
      schedule.error = true;
    } finally {
      schedule.pending = false;
      reflectSchedule(true);
    }
  }

  async function fetchHealth() {
    if (health.pending) return;
    health = { ...health, pending: true, error: false };
    reflectHealth();
    try {
      const response = await fetch('./api/sources', { cache: 'no-store' });
      if (!response.ok) throw new Error('Sources request failed.');
      const data = await response.json();
      if (!Array.isArray(data?.sources)) throw new Error('Invalid sources.');
      health.data = {
        sources: data.sources,
      };
    } catch {
      health.error = true;
    } finally {
      health.pending = false;
      reflectHealth();
    }
  }

  async function fetchPrograms(query) {
    search.controller?.abort();
    const controller = new AbortController();
    search = { query, data: null, pending: true, error: false, controller };
    reflectSearch();
    try {
      const params = new URLSearchParams({ q: query });
      const response = await fetch('./api/programs?' + params, { signal: controller.signal });
      if (!response.ok) throw new Error('Programme query failed.');
      const data = await response.json();
      if (!Array.isArray(data?.programs)) throw new Error('Invalid programmes.');
      if (controller.signal.aborted) return;
      search.data = { status: data.status, fetchedAt: data.fetchedAt, programs: data.programs };
    } catch {
      if (controller.signal.aborted) return;
      search.error = true;
    } finally {
      if (!controller.signal.aborted) {
        search.pending = false;
        search.controller = null;
        reflectSearch();
      }
    }
  }

  function bind(root) {
    if (!root || roots.has(root)) return;
    roots.add(root);
    activeRoot = root;
    root.addEventListener('click', event => {
      if (event.target.closest('[data-sources-refresh]')) void fetchHealth();
      if (event.target.closest('[data-schedule-refresh]')) void fetchSchedule();
      if (event.target.closest('[data-schedule-more]')) {
        schedule.limit += schedulePageSize;
        reflectSchedule();
        const next = root.querySelector('[data-schedule-more]') ?? root.querySelector('.program-schedule-scroll');
        next?.focus({ preventScroll: true });
      }
    });
    root.addEventListener('change', event => {
      const filter = event.target.dataset.scheduleFilter;
      if (filter !== 'date' && filter !== 'channel') return;
      schedule[filter] = event.target.value;
      schedule.limit = schedulePageSize;
      reflectSchedule();
    });
    root.addEventListener('submit', event => {
      const form = event.target.closest('[data-program-form]');
      if (!form) return;
      event.preventDefault();
      const query = form.elements.q.value.trim();
      if (query && query.length <= 120) void fetchPrograms(query);
      else form.elements.q.focus();
    });

    if (!health.data && !health.pending && !health.error) void fetchHealth();
    if (!search.data && !search.pending && !search.error) void fetchPrograms(search.query);
    if (!schedule.data && !schedule.pending && !schedule.error) void fetchSchedule();
  }

  window.SHENGSHI_SOURCES = { render, bind };
})();
