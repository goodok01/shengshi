(() => {
  'use strict';

  const counts = new Intl.NumberFormat('zh-CN');
  const dates = new Intl.DateTimeFormat('zh-CN', {
    timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
  });
  const coverageCards = [
    { field: 'rosterCount', title: '指定名册', detail: '纳入名册的艺人', unit: '人' },
    { field: 'linkedCount', title: '已关联官方档案', detail: '已确认官方艺人标识的名册成员', unit: '人' },
    { field: 'candidateCount', title: '候选待确认', detail: '已取得候选档案、仍待核对身份', unit: '人' },
    { field: 'worksReadyCount', title: '已有数据', detail: '已有作品快照或已取数的艺人', unit: '人' },
    { field: 'queryableCount', title: '可在线查询', detail: '具备在线查询条件的名册成员', unit: '人' },
  ];
  const storageCard = { field: 'storedCount', title: '已存快照', detail: '服务端已保存真实资料的艺人', unit: '人' };
  const candidateStates = {
    loading: '正在查询候选档案',
    pending: '等待查询候选档案',
    live: '本次查询',
    cache: '缓存查询结果',
    snapshot: '历史查询快照',
    stale: '此前查询结果',
    available: '查询完成',
    ready: '待查询',
    empty: '本次没有匹配档案',
    missing: '本次未取得候选档案',
    not_found: '本次没有匹配档案',
    unavailable: '候选档案暂时无法查询',
    error: '候选档案暂时无法查询',
    failed: '候选档案暂时无法查询',
    invalid: '候选档案无法核验',
    unconfigured: '候选档案查询待配置',
  };
  const failureStates = new Set(['unavailable', 'error', 'failed', 'invalid']);
  const officialSources = new Map([
    ['music.apple.com', 'Apple Music 中国区'],
    ['itunes.apple.com', 'Apple Music 中国区'],
    ['y.qq.com', 'QQ 音乐'],
  ]);

  function escape(value) {
    const entities = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
    return String(value ?? '').replace(/[&<>"']/g, character => entities[character]);
  }

  function label(value) {
    return typeof value === 'string' ? value.trim() : '';
  }

  function validCount(value) {
    return Number.isSafeInteger(value) && value >= 0;
  }

  function timestamp(value) {
    const raw = label(value);
    const day = raw.slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day) ||
        (!/^\d{4}-\d{2}-\d{2}$/.test(raw) && !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?(?:Z|[+-]\d{2}:\d{2})$/.test(raw))) return '';
    const parsedDay = new Date(day);
    if (!Number.isFinite(parsedDay.getTime()) || parsedDay.toISOString().slice(0, 10) !== day) return '';
    if (raw === day) return `<time datetime="${day}">${day}</time>`;
    const parsed = new Date(raw);
    if (!Number.isFinite(parsed.getTime())) return '';
    return `<time datetime="${parsed.toISOString()}">${escape(dates.format(parsed))}（北京时间）</time>`;
  }

  function card(definition, summary, loading) {
    const value = summary?.[definition.field];
    const quantity = validCount(value)
      ? `<strong class="library-coverage-count">${counts.format(value)}</strong><span>${definition.unit}</span>`
      : `<span class="library-coverage-unknown">${loading ? '读取中' : '暂无数据'}</span>`;
    return `<li class="library-coverage-card">
      <h3>${definition.title}</h3>
      <div class="library-coverage-value">${quantity}</div>
      <p>${definition.detail}</p>
    </li>`;
  }

  function render(summary, { loading = false } = {}) {
    const checked = timestamp(summary?.checkedAt);
    const refreshed = timestamp(summary?.lastRefreshAt);
    const extras = [
      validCount(summary?.resolvedCount) ? `身份已解析 ${counts.format(summary.resolvedCount)} 人` : '',
      validCount(summary?.undiscoveredCount) ? `尚未取得候选 ${counts.format(summary.undiscoveredCount)} 人` : '',
      summary?.dbAvailable === false ? '快照库当前不可用' : '',
    ].filter(Boolean);
    const definitions = summary?.dbAvailable === true ? [...coverageCards, storageCard] : coverageCards;
    return `<section class="panel library-coverage" aria-label="名册数据覆盖">
      <header class="panel-head library-coverage-head">
        <h2>名册数据覆盖</h2>
        ${checked || refreshed ? `<div class="library-coverage-times">${checked ? `<span>核验于 ${checked}</span>` : ''}${refreshed ? `<span>最近刷新 ${refreshed}</span>` : ''}</div>` : ''}
      </header>
      ${loading ? '<p class="library-coverage-notice" role="status">正在读取名册覆盖情况…</p>' : ''}
      <ul class="library-coverage-grid">${definitions.map(definition => card(definition, summary, loading)).join('')}</ul>
      ${extras.length ? `<p class="library-coverage-notice">${extras.join(' · ')}</p>` : ''}
    </section>`;
  }

  function officialProfile(candidate) {
    for (const raw of [candidate?.officialUrl, candidate?.sourceUrl, candidate?.url]) {
      try {
        const url = new URL(label(raw));
        if (url.protocol !== 'https:' || url.username || url.password || url.port || !officialSources.has(url.hostname) ||
            [...url.searchParams.keys()].some(key => /(?:token|key|secret|passw|authorization|credential|signature)/i.test(key))) continue;
        const apple = url.hostname !== 'y.qq.com';
        if (apple ? !/\/artist(?:\/|$)/i.test(url.pathname) :
          !(/\/singer(?:\/|Detail(?:\/|\.|$)|$)/i.test(url.pathname) || url.searchParams.has('singermid'))) continue;
        return { url: url.href, source: officialSources.get(url.hostname) };
      } catch {
        continue;
      }
    }
    return null;
  }

  function renderCandidates({ key, candidates, status, fetchedAt } = {}) {
    const resultStatus = label(status).toLowerCase();
    const matched = new Map();
    for (const candidate of Array.isArray(candidates) ? candidates : []) {
      const name = label(candidate?.name) || label(candidate?.title) || label(candidate?.artistName);
      const official = officialProfile(candidate);
      if (!name || !official || matched.has(official.url)) continue;
      matched.set(official.url, { candidate, name, ...official });
    }
    const rows = [...matched.values()].map(({ candidate, name, url, source }) => {
      const note = label(candidate.genre) || label(candidate.description);
      const key = /^(?:apple-[1-9]\d{0,15}|qq-[A-Za-z0-9]{14})$/.test(candidate.key) ? candidate.key : '';
      const inspect = key ? `<a class="text-button" href="#/artist/${key}">站内查询</a>` : '';
      return `<li class="library-candidate">
        <div><h3>${escape(name)}</h3><p>${escape(source)}${note ? ` · ${escape(note)}` : ''}</p></div>
        <span class="library-candidate-links">${inspect}<a class="text-button" href="${escape(url)}" target="_blank" rel="noopener noreferrer" aria-label="在 ${escape(source)} 查看 ${escape(name)}">查看官方档案</a></span>
      </li>`;
    });
    const fetched = timestamp(fetchedAt);
    const statusLabel = Object.hasOwn(candidateStates, resultStatus)
      ? candidateStates[resultStatus]
      : rows.length ? '已取得候选档案' : '暂无候选档案';
    const retry = failureStates.has(resultStatus) && label(key);
    return `<section class="panel library-candidates" aria-label="平台候选档案">
      <header class="panel-head library-coverage-head">
        <div><h2>平台候选档案</h2>${rows.length ? '<p>候选可单独查询。档案仍需通过平台资料核对身份。</p>' : ''}</div>
        ${retry ? `<button type="button" class="button" data-action="refresh-candidates" data-id="${escape(key)}">重试查询</button>` : ''}
      </header>
      <p class="library-coverage-notice" role="status">${statusLabel}${fetched ? ` · 查询于 ${fetched}` : ''}</p>
      ${rows.length ? `<ul class="library-candidate-list">${rows.join('')}</ul>` : ''}
    </section>`;
  }

  window.SHENGSHI_LIBRARY_COVERAGE = { render, renderCandidates };
})();
