(() => {
  'use strict';

  const language = window.SHENGSHI_I18N;
  const t = value => language?.t(value) ?? value;
  const localize = node => language?.translate(node);
  const main = document.querySelector('#main');
  const dialog = document.querySelector('#overlay-dialog');
  const sidebar = document.querySelector('#sidebar');
  const mobileOverlay = document.querySelector('.mobile-overlay');
  const watchCount = document.querySelector('#watch-count');
  const toast = document.querySelector('#toast');
  const titles = { overview: '市场总览', charts: '多维榜单', artists: '歌手库', watch: '我的关注', artist: '歌手看板', activity: '节目与商业动态', sources: '数据来源' };
  const dateTime = new Intl.DateTimeFormat(language?.lang ?? 'zh-CN', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Shanghai' });
  const storageKey = 'shengshi-public-watchlist-v1';
  const lastArtistKey = 'shengshi-public-last-artist-v1';
  const sourceHosts = { apple: 'music.apple.com', qq: 'y.qq.com' };
  const sourceNames = { apple: 'Apple Music', qq: 'QQ 音乐', musicbrainz: 'MusicBrainz' };
  const platformKeyPattern = /^(?:apple-[1-9]\d*|qq-[A-Za-z0-9]{14}|musicbrainz-[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}|apple-global-[a-z]{2}-[1-9]\d{0,15})$/;
  const globalKeyPattern = /^(?:musicbrainz-|apple-global-)/;
  const roster = window.SHENGSHI_ROSTER;
  const rosterByKey = new Map(roster.map(artist => [artist.key, artist]));
  const initialArtist = roster.find(artist => artist.name === '周深')?.key ?? roster[0]?.key;
  const rosterByPlatform = new Map(roster.flatMap(artist => artist.profiles.map(profile => [profile.key, artist])));
  const rosterPageSize = 24;
  const linkedRosterCount = roster.filter(artist => artist.profiles.length).length;
  const lookups = { directory: null, global: null };
  const state = {
    sources: [], boards: [], evidence: [], evidenceLoaded: false, metrics: [], evidenceStatus: 'idle', artists: new Map(), tracks: new Map(), watch: readWatchlist(),
    overviewSource: 'qq', directorySource: 'all', directoryQuery: '',
    directoryScope: 'catalog', directoryCoverage: 'all', rosterPage: 1,
    coverage: { summary: null, checkedAt: 0, loading: false, note: '' },
    catalog: new Map(), artistData: new Map(), artistView: new Map(), refreshing: false, chartFailure: false,
  };
  let dialogTrigger;
  let dialogMode;
  let toastTimer;

  function escape(text) {
    const entities = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
    return String(text ?? '').replace(/[&<>"']/g, character => entities[character]);
  }

  function icon(name) {
    return `<i class="ti ti-${name}" aria-hidden="true"></i>`;
  }

  function initializeLanguages() {
    if (!language) return;
    const { meta } = language;
    document.documentElement.lang = meta.lang;
    document.documentElement.dir = meta.dir;
    document.querySelectorAll('[data-site-brand]').forEach(label => { label.textContent = meta.brand; });
    document.querySelectorAll('[data-site-subtitle]').forEach(label => { label.textContent = meta.subtitle; });
    document.querySelector('[data-current-language]').textContent = meta.label;
    const menu = document.querySelector('#site-languages nav');
    for (const option of language.locales) {
      const anchor = document.createElement('a');
      anchor.textContent = option.label;
      anchor.hreflang = option.lang;
      anchor.lang = option.lang;
      anchor.dir = option.dir;
      anchor.dataset.locale = option.code;
      anchor.dataset.i18nKeep = '';
      if (option.code === meta.code) anchor.setAttribute('aria-current', 'page');
      menu.append(anchor);
    }
    updateLanguageLinks();
    localize(document.body);
    if (meta.code !== 'zh') {
      const rendering = new MutationObserver(records => {
        const additions = new Set(records.flatMap(record => [...record.addedNodes]));
        for (const node of additions) {
          if (node.isConnected && node.nodeType === Node.ELEMENT_NODE && node.closest('[data-sources-root], [data-activity-root]')) localize(node);
        }
      });
      rendering.observe(main, { childList: true, subtree: true });
    }
  }

  function updateLanguageLinks() {
    if (!language) return;
    for (const anchor of document.querySelectorAll('#site-languages a[data-locale]')) {
      const option = language.locales.find(item => item.code === anchor.dataset.locale);
      anchor.href = option.path + location.search + location.hash;
    }
  }

  function readWatchlist() {
    try {
      const records = JSON.parse(localStorage.getItem(storageKey) ?? '[]');
      return new Map(records.filter(item => typeof item?.name === 'string' &&
        (platformKeyPattern.test(item.key) || rosterByKey.has(item.key))).map(item => [item.key, item]));
    } catch {
      return new Map();
    }
  }

  function entryKey(source, id) {
    return `${source}-${id}`;
  }

  function acceptSources(sources, additional = []) {
    if (!Array.isArray(sources) || !sources.length || sources.some(source => !source.tracks?.length)) {
      throw new Error('Empty chart data');
    }
    const artists = new Map();
    const tracks = new Map();
    const boards = [...sources.map(source => ({ ...source, boardKey: source.id })), ...additional];
    for (const source of boards) {
      for (const track of source.tracks) {
        const record = { ...track, source };
        const key = entryKey(source.id, track.id);
        if (!tracks.has(key)) tracks.set(key, record);
        const credits = track.artists?.length ? track.artists : [{ id: track.artistId, name: track.artist, url: track.artistUrl }];
        for (const credit of credits) {
          if (!credit.id || !credit.name) continue;
          const key = entryKey(source.id, credit.id);
          const existing = artists.get(key);
          if (existing) {
            existing.tracks.push(record);
          } else {
            artists.set(key, { key, name: credit.name, sourceId: source.id, url: credit.url, tracks: [record] });
          }
        }
      }
    }
    for (const artist of artists.values()) artist.tracks.sort((a, b) => a.rank - b.rank);
    state.sources = sources;
    state.chartFailure = false;
    state.boards = boards;
    state.artists = artists;
    state.tracks = tracks;
  }

  function sourceById(id) {
    return state.sources.find(source => source.id === id);
  }

  function currentArtist(key) {
    const listed = rosterByKey.get(key);
    if (listed) {
      const tracks = listed.profiles.flatMap(profile => state.artists.get(profile.key)?.tracks ?? []);
      tracks.sort((a, b) => a.rank - b.rank);
      const apple = listed.profiles.find(profile => profile.sourceId === 'apple');
      return { ...listed, sourceId: 'roster', tracks, genre: state.catalog.get(apple?.key)?.genre };
    }
    const chartArtist = state.artists.get(key);
    const catalogArtist = state.catalog.get(key);
    if (chartArtist && catalogArtist) return { ...catalogArtist, ...chartArtist, url: chartArtist.url ?? catalogArtist.url };
    const linked = rosterByPlatform.get(key);
    const linkedProfile = linked?.profiles.find(profile => profile.key === key);
    const registered = linkedProfile ? { ...linkedProfile, name: linkedProfile.providerName || linked.name } : null;
    return chartArtist ?? catalogArtist ?? registered ?? state.watch.get(key);
  }

  function canonicalArtistKey(key) {
    return rosterByPlatform.get(key)?.key ?? key;
  }

  function watchKeys() {
    return new Set([...state.watch.keys()].map(canonicalArtistKey));
  }

  function defaultArtistKey() {
    try {
      const key = localStorage.getItem(lastArtistKey);
      if (rosterByKey.has(key) || platformKeyPattern.test(key)) return key;
    } catch {
      // The default artist is available when browser storage is disabled.
    }
    return initialArtist;
  }

  function route() {
    const [path, search = ''] = location.hash.startsWith('#/') ? location.hash.slice(2).split('?') : [];
    const [candidate, requestedKey] = path ? path.split('/') : [];
    const view = Object.hasOwn(titles, candidate) ? candidate : 'artist';
    const key = view === 'artist' ? canonicalArtistKey(requestedKey || defaultArtistKey()) : requestedKey;
    const params = new URLSearchParams(search);
    const period = Number(params.get('period'));
    return {
      view,
      key,
      filters: view === 'charts' ? chartFilters(params, key) : null,
      period: [7, 30, 90].includes(period) ? period : 30,
      artist: view === 'artist' ? currentArtist(key) : null,
      source: sourceById(view === 'overview' ? state.overviewSource : key) ?? state.sources[0],
    };
  }

  function sourceLink(source) {
    const hosts = source.id === 'apple' ? ['music.apple.com', 'rss.marketingtools.apple.com'] : [sourceHosts[source.id]];
    return externalLink(source.sourceUrl, '查看原榜', hosts);
  }

  function externalLink(value, label, hosts) {
    try {
      const url = new URL(value);
      if (url.protocol !== 'https:' || !hosts.includes(url.hostname) || url.username || url.password) return '';
      return `<a class="text-button" href="${escape(url.href)}" target="_blank" rel="noopener noreferrer">${escape(label)}</a>`;
    } catch {
      return '';
    }
  }

  function timeMarkup(value) {
    const timestamp = new Date(value);
    if (!value || !Number.isFinite(timestamp.getTime())) return '时间未知';
    return `<time datetime="${escape(timestamp.toISOString())}">${escape(dateTime.format(timestamp))}</time>`;
  }

  function sourceStatus(source) {
    const live = source.status === 'live';
    return `<span class="feed-status ${live ? 'is-live' : ''}">${live ? '官方来源' : '采集快照'}</span>`;
  }

  function sourceTime(source) {
    return `${source.id === 'qq' && source.updatedAt ? `<span>榜单更新于 ${escape(source.sourceDate || source.updatedAt.slice(0, 10))}</span>` : ''}
      <span>获取于 ${timeMarkup(source.fetchedAt)} <small>北京时间</small></span>`;
  }

  function pageHeading(title, description, actions = '') {
    return `<div class="page-heading"><div><h1>${escape(title)}</h1><p>${escape(description)}</p></div>
      ${actions ? `<div class="heading-actions">${actions}</div>` : ''}</div>`;
  }

  function refreshButton(busy = state.refreshing) {
    return `<button type="button" class="button" data-action="refresh" ${busy ? 'disabled' : ''}>${icon('activity')}${busy ? '正在获取…' : '刷新数据'}</button>`;
  }

  function exportButton() {
    return `<button type="button" class="button" data-action="export">${icon('download')}导出 CSV</button>`;
  }

  function metric(label, value, glyph, note) {
    return `<article class="metric">
      <div class="metric-label"><span class="metric-icon">${icon(glyph)}</span>${label}</div>
      <div class="metric-body"><strong class="metric-value">${value}</strong><small class="metric-note">${note}</small></div>
    </article>`;
  }

  function sourceTabs(current, action) {
    return `<div class="segment source-tabs" role="group" aria-label="榜单来源">${state.sources.map(source =>
      `<button type="button" data-action="${action}" data-id="${source.id}" aria-pressed="${source.id === current.id}">${escape(source.name)}</button>`).join('')}</div>`;
  }

  function feature(source) {
    const track = source.tracks[0];
    return `<section class="feature" aria-labelledby="feature-title">
      <div class="feature-label">${icon('flame')}${escape(source.name)} · ${escape(source.title)}</div>
      <h2 id="feature-title">《${escape(track.title)}》位列第 ${track.rank}</h2>
      <p>${escape(track.artist)}</p>
      <a class="feature-link" href="#/charts/${source.id}">查看榜单</a>
    </section>`;
  }

  function trackArtists(track, source, inDialog = false) {
    const credits = track.artists?.length ? track.artists : [{ id: track.artistId, name: track.artist }];
    return credits.map(credit => {
      const key = entryKey(source.id, credit.id);
      return state.artists.has(key)
        ? `<a href="#/artist/${key}" ${inDialog ? 'class="text-button" data-action="dialog-route"' : ''}>${escape(credit.name)}</a>`
        : escape(credit.name);
    }).join(' / ');
  }

  function trackTable(tracks, source, full) {
    const hasDates = full && tracks.some(track => track.releaseDate);
    return `<table class="rank-table chart-table" aria-label="${escape(source.name)}${escape(source.title)}">
      <thead><tr>
        <th scope="col">排名</th><th scope="col">歌曲与艺人</th>
        ${hasDates ? '<th scope="col" class="wide-column">发行日期</th>' : ''}
        <th scope="col" class="numeric">歌曲详情</th>
      </tr></thead><tbody>${tracks.map(track => {
        const key = entryKey(source.id, track.id);
        return `<tr><td><span class="rank-order ${track.rank <= 3 ? 'top' : ''}">${track.rank}</span></td>
          <td><div class="rank-track"><strong>${escape(track.title)}</strong><small>${trackArtists(track, source)}</small></div></td>
          ${hasDates ? `<td class="wide-column"><span class="release-date">${escape(track.releaseDate || '—')}</span></td>` : ''}
          <td class="numeric"><button type="button" class="text-button table-link" data-action="track" data-id="${key}" aria-label="查看${escape(track.title)}">查看</button></td></tr>`;
      }).join('')}</tbody></table>`;
  }

  function dataFooter() {
    return '<footer class="page-footer"><span>各项数据的来源与覆盖范围见页面标注</span><button type="button" class="text-button" data-action="method">查看数据口径</button></footer>';
  }

  function sourcesPanel() {
    return `<section class="panel source-panel" aria-labelledby="sources-title">
      <div class="panel-head"><div><h2 id="sources-title">数据来源</h2><p>更新方式与北京时间</p></div></div>
      <div class="source-list">${state.sources.map(source =>
        `<article class="source-item"><div class="source-item-heading"><h3>${escape(source.name)}</h3>${sourceStatus(source)}</div>
        <p>${escape(source.title)} · ${source.tracks.length} 首</p>
        <div class="source-times">${sourceTime(source)}</div><div class="source-links">
        <a class="text-button" href="#/charts/${source.id}">查看榜单</a>${sourceLink(source)}</div></article>`).join('')}<div class="source-reference">${externalLink('https://music.163.com/discover/toplist?id=3778678', '网易云音乐热歌榜原页', ['music.163.com'])}</div></div>
    </section>`;
  }

  function overview({ source }) {
    const artistCount = window.SHENGSHI_EXPLORER.buildExplorer([source]).artistCount;
    return `${pageHeading('市场总览', '查看中国内地公开音乐榜单与上榜艺人。', refreshButton() + exportButton())}
      ${feature(source)}
      <div class="metrics real-metrics" aria-label="当前榜单概况">
        ${metric('榜单歌曲', source.tracks.length, 'music', '首')}
        ${metric('上榜艺人', artistCount, 'users', '位')}
        ${metric('已接入榜单', state.boards.length, 'layers-linked', '张')}
      </div>
      <div class="analytics-grid">
        <section class="panel rank-card" aria-label="最新歌曲榜">
          <div class="panel-head"><div><h2>热门歌曲榜</h2><p>${escape(source.title)}</p></div>${sourceTabs(source, 'overview-source')}</div>
          ${trackTable(source.tracks.slice(0, 6), source, false)}
          <div class="rank-footer"><a href="#/charts/${source.id}">查看站内榜单</a></div>
        </section>
        ${sourcesPanel()}
      </div>${overviewComparison()}${coveragePanel()}${dataFooter()}`;
  }

  const filterDefaults = { view: 'songs', platform: 'all', board: 'all', genre: 'all', release: 'all', query: '', sort: 'rank', order: 'asc' };
  const releaseOptions = { all: '全部发行时间', '30d': '近 30 天发行', '365d': '近 365 天发行', unknown: '未提供发行时间' };
  const sortNames = { rank: '最佳原榜名次', coverage: '上榜榜单数', tracks: '上榜歌曲数', release: '发行日期', name: '名称' };

  function chartFilters(params, directBoard) {
    const platform = ['qq', 'apple'].includes(params.get('platform')) ? params.get('platform') : 'all';
    const boardInput = params.get('board') ?? directBoard;
    const board = state.boards.find(item => item.boardKey === boardInput && (platform === 'all' || platform === item.id));
    const view = params.get('view') === 'artists' ? 'artists' : 'songs';
    const sort = params.get('sort');
    return {
      view, platform, board: board?.boardKey ?? 'all',
      genre: params.get('genre')?.slice(0, 100) || 'all',
      release: Object.hasOwn(releaseOptions, params.get('release')) ? params.get('release') : 'all',
      query: params.get('query')?.slice(0, 80) || '',
      sort: Object.hasOwn(sortNames, sort) && (sort !== 'tracks' || view === 'artists') ? sort : 'rank',
      order: params.get('order') === 'desc' ? 'desc' : 'asc',
    };
  }

  function explorerHash(filters) {
    const params = new URLSearchParams(Object.entries(filters).filter(([key, value]) => value !== filterDefaults[key]));
    return '#/charts' + (params.size ? '?' + params : '');
  }

  function updateFilters(changes, focusId) {
    const filters = { ...route().filters, ...changes };
    history.replaceState(null, '', location.pathname + location.search + explorerHash(filters));
    if (Object.keys(changes).length === 1 && Object.hasOwn(changes, 'query')) {
      main.querySelector('#explorer-output').innerHTML = explorerOutput(filters);
    } else {
      render();
      if (focusId) document.getElementById(focusId)?.focus({ preventScroll: true });
    }
  }

  function explorerSelect(key, label, options, selected) {
    return `<label class="explorer-field"><span>${label}</span><select id="explorer-${key}" data-explorer-filter="${key}">${options.map(([value, title]) =>
      `<option value="${escape(value)}" ${value === selected ? 'selected' : ''}>${escape(title)}</option>`).join('')}</select></label>`;
  }

  function sortColumn(label, key, filters, classes = '') {
    const active = filters.sort === key;
    const direction = filters.order === 'asc' ? 'ascending' : 'descending';
    return `<th scope="col" class="${classes}" ${active ? `aria-sort="${direction}"` : ''}><button id="explorer-sort-${key}" type="button" class="sort-button" data-action="explorer-sort" data-id="${key}">
      ${label}<span aria-hidden="true">${active ? filters.order === 'asc' ? '↑' : '↓' : '↕'}</span></button></th>`;
  }

  function explorerOccurrence(row) {
    const best = row.occurrences[0];
    const link = externalLink(best.sourceUrl, best.title, [sourceHosts[row.sourceId]]);
    return `<span class="explorer-board-cell">${link || escape(best.title)}
      ${row.boardCount > 1 ? `<small>另有 ${row.boardCount - 1} 张榜单</small>` : ''}
      ${(row.growths ?? []).map(growth => `<small>QQ ${escape(growth.growthLabel)} ${growth.growthPct >= 0 ? '+' : ''}${growth.growthPct}%</small>`).join('')}</span>`;
  }

  function explorerOutput(filters) {
    const { rows, filteredBoards } = window.SHENGSHI_EXPLORER.buildExplorer(state.boards, filters);
    const isArtist = filters.view === 'artists';
    const active = ['platform', 'board', 'genre', 'release', 'query'].filter(key => filters[key] !== filterDefaults[key]).length;
    const status = `<div class="explorer-results"><p aria-live="polite"><span class="explorer-count">${rows.length}</span> 个${isArtist ? '艺人' : '歌曲'}平台条目 · 覆盖 ${filteredBoards.length} 张可选原榜</p>
      ${active ? `<button class="text-button" id="explorer-reset" type="button" data-action="explorer-reset">清除 ${active} 个筛选</button>` : ''}</div>`;
    if (!rows.length) return status + empty('search', '当前条件下没有上榜记录', '可调整筛选，或通过艺人库查询平台曲库档案。', '<a class="button" href="#/artists">前往歌手库</a>');
    return `${status}<div class="explorer-table-wrap" tabindex="0" role="region" aria-label="查询结果表格">
      <table class="rank-table chart-table explorer-table" aria-label="自定义${isArtist ? '艺人' : '歌曲'}榜">
      <thead><tr><th scope="col">序位</th>${sortColumn(isArtist ? '艺人' : '歌曲', 'name', filters)}
        ${sortColumn('最佳原榜名次', 'rank', filters, 'numeric')}${sortColumn('上榜榜单数', 'coverage', filters, 'numeric')}
        ${isArtist ? sortColumn('上榜歌曲数', 'tracks', filters, 'numeric') : sortColumn('发行日期', 'release', filters, 'numeric')}
        <th scope="col">原榜出处</th></tr></thead>
      <tbody>${rows.map((row, index) => {
        const label = isArtist ? `<a href="#/artist/${escape(row.key)}">${escape(row.title)}</a>`
          : `<button type="button" class="text-button" data-action="track" data-id="${escape(row.key)}">${escape(row.title)}</button>`;
        return `<tr><td><span class="rank-order">${index + 1}</span></td>
          <td><div class="rank-track"><strong>${label}</strong><small>${escape(sourceNames[row.sourceId])}${row.artist ? ' · ' + escape(row.artist) : ''}${row.genre ? ' · ' + escape(row.genre) : ''}</small></div></td>
          <td class="numeric">#${row.bestRank}</td><td class="numeric">${row.boardCount}</td>
          <td class="numeric">${isArtist ? row.trackCount : escape(row.releaseDate ?? '—')}</td><td>${explorerOccurrence(row)}</td></tr>`;
      }).join('')}</tbody></table></div>`;
  }

  function charts({ filters }) {
    const choices = state.boards.filter(board => filters.platform === 'all' || filters.platform === board.id);
    const { genres } = window.SHENGSHI_EXPLORER.buildExplorer(state.boards, filters);
    const sortNote = '最佳名次和上榜榜单数均按筛选结果计算。不同平台档案独立统计。';
    return `${pageHeading('多维榜单', '组合条件生成歌曲榜或艺人榜，点击列标题切换排序。', refreshButton() + exportButton())}
      <section class="panel full-panel" aria-label="多维榜单">
        <div class="explorer-toolbar">
          <div class="explorer-sources segment" role="group" aria-label="榜单对象">
            <button id="explorer-songs" type="button" data-action="explorer-view" data-id="songs" aria-pressed="${filters.view === 'songs'}">歌曲榜</button>
            <button id="explorer-artists" type="button" data-action="explorer-view" data-id="artists" aria-pressed="${filters.view === 'artists'}">艺人榜</button>
          </div>
          <div class="explorer-controls">
            <label class="explorer-field is-search"><span>关键词</span><span class="field">${icon('search')}<input type="search" id="explorer-query" maxlength="80" placeholder="歌曲或艺人名称" value="${escape(filters.query)}"></span></label>
            ${explorerSelect('platform', '平台', [['all','全部平台'], ...state.sources.map(source => [source.id,source.name])], filters.platform)}
            ${explorerSelect('board', '原榜', [['all','全部榜单'], ...choices.map(board => [board.boardKey, board.name + ' · ' + board.title])], filters.board)}
            ${explorerSelect('genre', '曲风', [['all','全部曲风'], ...genres.map(genre => [genre,genre]), ['unknown','原榜未提供']], filters.genre)}
            ${explorerSelect('release', '发行时间', Object.entries(releaseOptions), filters.release)}
          </div>
          <p class="explorer-note">${sortNote}</p>
        </div>
        <div id="explorer-output">${explorerOutput(filters)}</div>
      </section>
      <details class="panel explorer-origin"><summary>本次可用数据来源</summary><ul class="coverage-grid">
        ${choices.map(source => `<li class="coverage-item"><div class="coverage-item-head"><h3>${escape(source.name + ' · ' + source.title)}</h3>${sourceStatus(source)}</div>
          <div class="source-times">${sourceTime(source)}</div><p>${sourceLink(source)}</p></li>`).join('')}
      </ul></details>${dataFooter()}`;
  }

  function comparison(title, description, items) {
    const maximum = Math.max(1, ...items.map(item => item.value));
    return `<section class="panel"><div class="panel-head"><div><h2>${title}</h2><p>${description}</p></div></div><ul class="overview-bars">
      ${items.map(item => `<li class="overview-bar-row"><span class="overview-bar-label">${escape(item.label)}</span>
      <span class="overview-bar-track" aria-hidden="true"><span class="overview-bar-fill" style="--bar-size:${100 * item.value / maximum}%"></span></span><span class="overview-bar-value">${item.value}</span></li>`).join('')}</ul></section>`;
  }

  function overviewComparison() {
    const byBoard = state.boards.map(board => ({ label: board.title, value: board.tracks.length }));
    const byPlatform = state.sources.map(source => ({
      label: source.name,
      value: window.SHENGSHI_EXPLORER.buildExplorer(state.boards, { platform: source.id }).artistCount,
    }));
    return `<div class="overview-comparisons">${comparison('榜单覆盖', '各原榜当前可用的歌曲条目', byBoard)}
      ${comparison('艺人覆盖', '当前收录榜单中的独立平台艺人', byPlatform)}</div>`;
  }

  function coveragePanel() {
    const counts = window.SHENGSHI_ACTIVITY.counts(state.evidence);
    const areas = [
      ['音乐消费', '官方榜单与 QQ 完整播放日环比、周环比', '#/charts', '查看多维榜单'],
      ['节目露出', `已收录 ${counts.appearance} 条记录`, '#/activity', '查看活动记录'],
      ['现场演出', `已收录 ${counts.performance} 条记录`, '#/activity', '查看活动记录'],
      ['品牌合作', `已收录 ${counts.endorsement} 条记录`, '#/activity', '查看活动记录'],
      ['数据来源', '查看公开数据来源和当前读取状态', '#/sources', '进入数据来源'],
    ];
    return `<section class="panel coverage-panel"><div class="panel-head"><div><h2>艺人表现维度</h2><p>查看每类数据的来源与收录范围</p></div></div>
      <ul class="coverage-grid">${areas.map(([title, description, hash, label]) =>
        `<li class="coverage-item"><h3>${title}</h3><p>${description}</p><p><a class="text-button" href="${hash}">${label}</a></p></li>`).join('')}</ul></section>`;
  }

  function activity() {
    const loading = state.evidenceStatus === 'loading';
    const status = { loading: '正在读取公开节目与活动资料…', current: '已更新可用数据。各记录附可核查来源。', snapshot: '暂时未能读取最新数据，显示已有记录。' }[state.evidenceStatus];
    const actions = `<button class="button" type="button" data-action="evidence-refresh" ${loading ? 'disabled' : ''}>${icon('activity')}刷新记录</button>
      <a class="button" href="#/sources">数据来源</a>`;
    return `${pageHeading('节目与商业动态', '按艺人、日期和类别查找节目、演出及品牌合作记录。', actions)}
      ${status ? `<p class="activity-source-status" role="status">${status}</p>` : ''}
      <div data-activity-root>${window.SHENGSHI_ACTIVITY.render(state.evidence)}</div>${dataFooter()}`;
  }

  function sources() {
    return `<div data-sources-root>${window.SHENGSHI_SOURCES.render()}</div>${dataFooter()}`;
  }

  function followButton(artist, compact = false) {
    const added = watchKeys().has(canonicalArtistKey(artist.key));
    const label = added ? '取消关注' : '关注艺人';
    return `<button type="button" class="${compact ? 'icon-button' : 'button primary'} ${added ? 'saved' : ''}" data-action="follow" data-id="${artist.key}"
      aria-label="${label}：${escape(artist.name)}" aria-pressed="${added}" title="${label}">
      ${icon(added ? 'star-filled' : 'star')}${compact ? '' : added ? '已关注' : label}</button>`;
  }

  function avatar(artist) {
    const color = { apple: '#8e4539', qq: '#677c68', musicbrainz: '#67578c', roster: '#715043' }[artist.sourceId] ?? '#715043';
    return `<span class="avatar" aria-hidden="true" style="--avatar-color:${color}">${escape(Array.from(artist.name.trim())[0] || '♪')}</span>`;
  }

  function artistCards(artists) {
    return `<div class="artist-grid">${artists.map(artist => {
      const found = artist.tracks ? new Set(artist.tracks.map(track => entryKey(track.source.id, track.id))).size : 0;
      const profiles = artist.profiles;
      const sources = profiles?.map(profile => sourceNames[profile.sourceId]).join(' · ');
      const origin = profiles ? (sources || '已收录歌手') : sourceNames[artist.sourceId];
      const storefront = artist.storefront ? ' · ' + artist.storefront : '';
      const coverage = profiles ? `<span class="roster-status ${profiles.length ? 'is-linked' : ''}">${profiles.length ? '已关联平台' : '平台资料待核实'}</span>` : '';
      const note = found ? `<span>上榜 ${found} 首</span><span>最佳排名<b>#${artist.tracks[0].rank}</b></span>`
        : profiles ? coverage : '<span>当前收录榜单暂无上榜歌曲</span>';
      return `<article class="panel artist-card">
        <div class="artist-card-top"><a href="#/artist/${artist.key}" aria-label="查看${escape(artist.name)}">${avatar(artist)}</a>${followButton(artist, true)}</div>
        <div><h2><a data-i18n-keep href="#/artist/${artist.key}">${escape(artist.name)}</a></h2><p>${escape(origin + storefront)}${artist.genre ? ' · ' + escape(artist.genre) : ''}</p></div>
        <div class="artist-card-foot">${note}</div>
      </article>`;
    }).join('')}</div>`;
  }

  function empty(glyph, title, description, action = '') {
    return `<div class="panel empty">${icon(glyph)}<h2>${title}</h2><p>${description}</p>${action}</div>`;
  }

  function normalizedText(raw) {
    return raw.trim().toLocaleLowerCase('zh-CN');
  }

  function nameKey(raw) {
    return normalizedText(raw.normalize('NFKD')).replace(/[\p{M}\p{P}\s]/gu, '');
  }

  const rosterTerms = new Map(roster.map(artist => [artist.key, [artist.name, ...artist.aliases].map(nameKey)]));

  function rosterMatches(query, exact = false) {
    const term = nameKey(query);
    if (!term) return exact ? [] : [...roster];
    const matches = roster.filter(artist => rosterTerms.get(artist.key).some(label => exact ? label === term : label.includes(term)));
    const weight = artist => nameKey(artist.name) === term ? 0 : rosterTerms.get(artist.key).includes(term) ? 1 : 2;
    return matches.sort((a, b) => weight(a) - weight(b));
  }

  function matchedArtists(query, scope) {
    const term = nameKey(query);
    const fixed = rosterMatches(query);
    const registered = fixed.flatMap(artist => artist.profiles.map(profile => [profile.key, currentArtist(profile.key)]));
    const curated = [...state.artists.values()].filter(artist => nameKey(artist.name).includes(term));
    curated.sort((a, b) => (a.tracks?.[0]?.rank ?? Infinity) - (b.tracks?.[0]?.rank ?? Infinity));
    const catalog = lookups[scope]?.artists ?? [];
    const platformRows = new Map([...registered, ...[...curated, ...catalog].map(artist => [artist.key, currentArtist(artist.key)])]);
    const rows = [...platformRows.values()].sort((a, b) => Number(nameKey(b.name) === term) - Number(nameKey(a.name) === term));
    if (scope !== 'global') return rows;
    const fixedKeys = new Set(fixed.map(artist => artist.key));
    return [...fixed.map(artist => currentArtist(artist.key)), ...rows.filter(artist => !fixedKeys.has(canonicalArtistKey(artist.key)))];
  }

  function lookupMessage(scope) {
    const lookup = lookups[scope];
    if (!lookup) return '';
    const messages = {
      loading: '正在搜索全球歌手…',
      unavailable: lookup.artists.length ? '全球检索暂时无法读取，当前显示可用的公开档案。' : '全球检索暂时无法读取。',
      snapshot: '正在显示带日期的公开档案快照。',
    };
    return messages[lookup.status] ? `<p class="lookup-message" role="status">${messages[lookup.status]}</p>` : '';
  }

  function rosterResults() {
    const matches = rosterMatches(state.directoryQuery).filter(artist =>
      state.directoryCoverage === 'all' || Boolean(artist.profiles.length) === (state.directoryCoverage === 'linked'));
    const pages = Math.max(1, Math.ceil(matches.length / rosterPageSize));
    const page = Math.min(pages, Math.max(1, state.rosterPage));
    const start = (page - 1) * rosterPageSize;
    const visible = matches.slice(start, start + rosterPageSize).map(artist => currentArtist(artist.key));
    const pagination = pages === 1 ? '' : `<nav class="roster-page-nav" aria-label="指定名单分页">
      <button id="roster-previous" class="button" type="button" data-action="roster-page" data-id="previous" ${page <= 1 ? 'disabled' : ''}>上一页</button>
      <span>第 ${page} / ${pages} 页</span>
      <button id="roster-next" class="button" type="button" data-action="roster-page" data-id="next" ${page >= pages ? 'disabled' : ''}>下一页</button>
    </nav>`;
    const next = '<button type="button" class="button" data-action="directory-scope" data-id="catalog">搜索全球歌手</button>';
    return `<p class="roster-meta" aria-live="polite">名单共 ${roster.length} 位 · 符合条件 ${matches.length} 位${matches.length ? ` · 显示 ${start + 1}–${start + visible.length} 位` : ''}</p>
      ${visible.length ? artistCards(visible) + pagination : empty('search', '名单中没有匹配档案', '调整关键词，或到全球查询搜索更多歌手。', next)}`;
  }

  function directoryResults() {
    if (state.directoryScope === 'roster') return rosterResults();
    const query = normalizedText(state.directoryQuery);
    const matches = matchedArtists(query, 'directory').filter(artist => state.directorySource === 'all' || state.directorySource === artist.sourceId);
    const status = lookupMessage('directory');
    return `<p class="result-count" aria-live="polite">${matches.length} 个艺人平台档案</p>${status}
      ${matches.length ? artistCards(matches) : status ? '' : empty('search', '没有匹配的平台档案', state.directorySource === 'qq'
        ? 'QQ 音乐结果来自已关联档案和收录榜单。可切换至全部平台继续查询。'
        : '试试歌手的其他名称，或查看已收录歌手。')}`;
  }

  function rosterDashboard() {
    const coverage = state.coverage;
    const summary = coverage.summary ?? { rosterCount: roster.length, linkedCount: linkedRosterCount };
    return `<div class="library-roster-dashboard">${window.SHENGSHI_LIBRARY_COVERAGE.render(summary, { loading: coverage.loading && !coverage.summary })}
</div>`;
  }

  async function loadLibraryCoverage({ force = false } = {}) {
    const coverage = state.coverage;
    if (coverage.loading || (!force && Date.now() - coverage.checkedAt < 2 * 60_000)) return;
    coverage.loading = true;
    try {
      const response = await fetch('./api/library-coverage', { cache: 'no-store' });
      if (!response.ok) throw new Error('Coverage unavailable');
      const value = await response.json();
      if (!Number.isSafeInteger(value.rosterCount)) throw new Error('Invalid coverage');
      coverage.summary = value;
    } catch {
      if (!coverage.summary) coverage.note = '覆盖状态暂未读取，艺人名单仍可查询。';
    } finally {
      coverage.loading = false;
      coverage.checkedAt = Date.now();
      if (route().view === 'artists') render();
    }
  }

  function directory() {
    const fixed = state.directoryScope === 'roster';
    const choices = fixed ? [['all', '全部资料状态'], ['linked', '已关联平台'], ['pending', '平台资料待核实']]
      : [['all', '全部平台'], ...Object.entries(sourceNames)];
    const selected = fixed ? state.directoryCoverage : state.directorySource;
    return `${pageHeading('歌手库', '搜索全球歌手，查看公开档案、作品与榜单覆盖。')}
      ${fixed ? rosterDashboard() : ''}
      <div class="panel roster-toolbar">
        <div class="roster-scope segment" role="group" aria-label="歌手查询范围">
          <button type="button" id="directory-roster" data-action="directory-scope" data-id="roster" aria-pressed="${fixed}">指定名单</button>
          <button type="button" id="directory-catalog" data-action="directory-scope" data-id="catalog" aria-pressed="${!fixed}">全球查询</button>
        </div>
        <div class="roster-actions">
          <label class="field">${icon('search')}<input id="artist-query" type="search" placeholder="搜索姓名或别名" aria-label="搜索艺人姓名或别名" value="${escape(state.directoryQuery)}"></label>
          <label class="select-field"><select id="${fixed ? 'roster-coverage' : 'artist-source'}" aria-label="${fixed ? '平台资料状态' : '艺人来源'}">${choices.map(([id, label]) =>
            `<option value="${id}" ${id === selected ? 'selected' : ''}>${label}</option>`).join('')}</select>${icon('chevron-down')}</label>
        </div>
        ${fixed ? `<p class="roster-note">${linkedRosterCount} 位已关联平台档案。名单中的所有艺人都保留独立档案和关注入口。</p>` : ''}
      </div><div id="artist-results">${directoryResults()}</div>${dataFooter()}`;
  }

  function watchlist() {
    const watched = [...watchKeys()].map(currentArtist).filter(Boolean);
    return `${pageHeading('我的关注', '查看已关注的艺人。清单保存在当前浏览器。')}
      ${watched.length ? artistCards(watched) :
        empty('star', '还没有关注的艺人', '在艺人库点击星标，将艺人加入关注清单。', '<a class="button primary" href="#/artists">浏览歌手库</a>')}
      ${dataFooter()}`;
  }

  function artistScope(key) {
    const canonical = canonicalArtistKey(key);
    const registered = rosterByKey.get(canonical);
    return [...new Set([key, canonical, ...(registered?.profiles.map(profile => profile.key) ?? [])])];
  }

  function profile({ artist, key, period }) {
    const workspace = state.artistData.get(key);
    const directoryLink = '<a class="button" href="#/artists">前往歌手库</a>';
    if (!artist) {
      if (platformKeyPattern.test(key) && (!workspace || workspace.loading)) {
        return '<p role="status">正在获取艺人资料…</p>';
      }
      if (workspace?.catalogs.some(item => item.status === 'unavailable')) {
        const reload = '<button type="button" class="button" data-action="artist-refresh">重新查询</button>';
        return empty('users', '平台暂时无法提供艺人资料', '可重试查询或返回艺人库。', reload + directoryLink);
      }
      return empty('users', '找不到该艺人', '可通过艺人库重新查询。', directoryLink);
    }
    const scope = artistScope(artist.key);
    const registered = rosterByKey.get(artist.key);
    const candidatesMarkup = registered && !registered.profiles.length
      ? window.SHENGSHI_LIBRARY_COVERAGE.renderCandidates({
        key: artist.key, status: workspace?.loading ? 'loading' : workspace?.discovery?.status ?? 'pending',
        candidates: workspace?.discovery?.candidates ?? [], fetchedAt: workspace?.discovery?.fetchedAt,
      }) : '';
    const evidence = window.SHENGSHI_ACTIVITY.recordsFor(state.evidence, scope);
    const model = window.SHENGSHI_ARTIST_OVERVIEW.build({
      artist, workspace, boards: state.boards, period,
      evidence: state.evidenceLoaded || evidence.length ? evidence : null,
      metrics: state.metrics.filter(item => scope.includes(item.entityKey)),
    });
    return window.SHENGSHI_ARTIST_ONEPAGE.render(model, {
      artist, followMarkup: followButton(artist), candidatesMarkup,
      ...state.artistView.get(artist.key),
      loading: workspace?.loading || state.refreshing || state.evidenceStatus === 'loading',
      overseasLinks: registered ? window.SHENGSHI_ARTIST_OVERSEAS?.[registered.name] : [],
    });
  }

  function updateArtistView(changes, focusSelector) {
    const { view, key } = route();
    if (view !== 'artist' || !key) return;
    state.artistView.set(key, { ...state.artistView.get(key), ...changes });
    render();
    if (focusSelector) main.querySelector(focusSelector)?.focus({ preventScroll: true });
  }

  async function loadArtistData(key, { refresh = false } = {}) {
    if (!rosterByKey.has(key) && !platformKeyPattern.test(key)) return;
    const previous = state.artistData.get(key);
    if (previous?.loading || (!refresh && previous && Date.now() - previous.checkedAt < 5 * 60_000)) return;
    const workspace = { ...previous, catalogs: previous?.catalogs ?? [], loading: true, checkedAt: 0 };
    state.artistData.set(key, workspace);
    try {
      const suffix = refresh ? '?refresh=1' : '';
      const response = await fetch('./api/artist-data/' + key + suffix, { cache: 'no-store' }).catch(() => null);
      let data = response?.ok ? await response.json().catch(() => null) : null;
      const hasCurrentCatalogue = data?.catalogs?.some(row =>
        ['live', 'cache', 'empty'].includes(row.status) && row.artist);
      if (globalKeyPattern.test(key) && !hasCurrentCatalogue && window.SHENGSHI_GLOBAL_DIRECTORY) {
        const publicRead = await window.SHENGSHI_GLOBAL_DIRECTORY.details(key, { refresh }).catch(() => null);
        if (publicRead?.catalogs?.some(row => row.artist)) data = publicRead;
      }
      if (data?.key !== key || !Array.isArray(data.catalogs)) throw new Error('Artist data unavailable');
      workspace.catalogs = data.catalogs.map(catalog => {
        const old = previous?.catalogs.find(item => item.key === catalog.key);
        if (old?.songs?.length && ['snapshot', 'unavailable'].includes(catalog.status) &&
            Date.parse(old.fetchedAt) > (Date.parse(catalog.fetchedAt) || 0)) return { ...old, status: 'snapshot' };
        return catalog;
      });
      workspace.discovery = data.discovery;
      workspace.storage = data.storage;
      workspace.observations = data.observations;
      workspace.metrics = data.metrics;
      workspace.history = data.history;
      for (const catalog of workspace.catalogs) {
        if (validCatalogArtist(catalog.artist) && catalog.artist.key === catalog.key) {
          state.catalog.set(catalog.key, catalog.artist);
        }
      }
    } catch {
      const listed = rosterByKey.get(key);
      const targets = listed?.profiles ?? [{
        key, sourceId: key.startsWith('musicbrainz-') ? 'musicbrainz' : key.startsWith('apple-') ? 'apple' : 'qq', url: currentArtist(key)?.url,
      }];
      workspace.discovery = previous?.discovery?.candidates?.length ? { ...previous.discovery, status: 'snapshot' }
        : { status: 'unavailable', candidates: [] };
      workspace.catalogs = targets.map(target => {
        const old = workspace.catalogs.find(item => item.key === target.key);
        return old?.songs?.length ? { ...old, status: 'snapshot' } : {
          key: target.key, sourceId: target.sourceId, status: 'unavailable',
          fetchedAt: null, sourceUrl: target.url, songs: [],
        };
      });
    } finally {
      workspace.loading = false;
      workspace.checkedAt = Date.now();
      if (route().view === 'artist' && route().key === key) render();
    }
  }

  async function refreshArtistData() {
    const { key } = route();
    const pending = loadArtistData(key, { refresh: true });
    render();
    await Promise.all([pending, refreshData(false, { force: true }), loadEvidence()]);
    if (route().view === 'artist' && route().key === key) {
      main.querySelector('[data-action="artist-refresh"]')?.focus({ preventScroll: true });
    }
  }

  function render({ focus = false } = {}) {
    const current = route();
    const title = current.artist?.name ?? titles[current.view];
    const focusedId = main.contains(document.activeElement) ? document.activeElement.id : '';
    document.title = `${current.artist ? title : t(title)} · ${language?.meta?.brand ?? '声势'}`;
    updateLanguageLinks();
    if (current.artist) {
      try {
        localStorage.setItem(lastArtistKey, current.key);
      } catch {
        // Navigation still works when browser storage is disabled.
      }
    }
    document.querySelector('#crumb-current').textContent = current.artist ? title : t(title);
    document.querySelectorAll('[data-nav]').forEach(link => {
      const active = link.dataset.nav === current.view;
      if (active) link.setAttribute('aria-current', 'page');
      else link.removeAttribute('aria-current');
    });
    const watched = watchKeys().size;
    watchCount.textContent = watched;
    watchCount.hidden = !watched;
    if (!state.sources.length && ['overview', 'charts'].includes(current.view)) {
      main.setAttribute('aria-busy', String(!state.chartFailure));
      main.innerHTML = `<h1>${escape(title)}</h1>${state.chartFailure
        ? empty('activity', '榜单暂时无法载入', '稍后可重新获取数据。', refreshButton(false))
        : '<p role="status">正在载入公开榜单…</p>'}`;
      localize(main);
      if (focus) main.focus({ preventScroll: true });
      return;
    }
    const content = { overview, charts, artists: directory, watch: watchlist, artist: profile, activity, sources };
    if (current.view === 'artist') void loadArtistData(current.key);
    main.innerHTML = content[current.view](current);
    localize(main);
    main.setAttribute('aria-busy', 'false');
    if (current.view === 'artists') void loadLibraryCoverage();
    if (current.view === 'activity') window.SHENGSHI_ACTIVITY.bind(main.querySelector('[data-activity-root]'));
    if (current.view === 'sources') window.SHENGSHI_SOURCES.bind(main.querySelector('[data-sources-root]'));
    if (focus) {
      window.scrollTo(0, 0);
      main.focus({ preventScroll: true });
    } else if (focusedId) {
      document.getElementById(focusedId)?.focus({ preventScroll: true });
    }
  }

  function showDialog(title, body, mode, trigger) {
    if (!dialog.open) dialogTrigger = trigger instanceof HTMLElement ? trigger : document.activeElement;
    dialogMode = mode;
    dialog.innerHTML = `<div class="dialog-head"><h2 id="dialog-title">${escape(title)}</h2>
      <button type="button" class="icon-button" data-action="close-dialog" aria-label="关闭">${icon('x')}</button></div>
      <div class="dialog-body">${body}</div>`;
    localize(dialog);
    if (!dialog.open) dialog.showModal();
    (dialog.querySelector('input') ?? dialog.querySelector('[data-action="close-dialog"]')).focus();
  }

  function showMethods(trigger) {
    showDialog('数据口径', `<h3>音乐消费</h3>
      <p>上榜歌曲按平台和歌曲标识计数，各平台的同名曲目分别计数。名次和涨跌来自原榜。QQ 音乐各榜收录公开结构化数据前 20 名。Apple Music 中国区榜单按北京时间采集日记录。</p>
      <h3>社交、节目、演出与商业</h3><p>各平台指数保留原值。曝光时间线固定覆盖过去 12 个月，按记录发生日期和出处分组。演出公示、实际举行与售票数据分别标注。</p>
      <h3>海外参考</h3><p>官方艺人档案及公开的海外或全球观测独立展示，保留来源的统计范围。</p>
      <h3>更新时间</h3><p>按北京时间筛选，支持最近 7、30 或 90 天。曲库是平台返回的作品范围。来源暂不可用时会显示最近一次有效快照及其时间。</p>`, 'method', trigger);
  }

  function showTrack(key, trigger) {
    const track = state.tracks.get(key);
    if (!track) return;
    const source = track.source;
    const link = externalLink(track.url, '在原平台查看歌曲', [sourceHosts[source.id]]);
    const placements = state.boards.filter(board => board.id === source.id).flatMap(board => {
      const entry = board.tracks.find(item => item.id === track.id);
      if (!entry) return [];
      const growth = Number.isFinite(entry.growthPct) && board.growthLabel
        ? ` · ${escape(board.growthLabel)} ${entry.growthPct >= 0 ? '+' : ''}${entry.growthPct}%` : '';
      return [`<li><a class="text-button" href="#/charts/${board.boardKey}" data-action="dialog-route">${escape(board.title)}</a> · 第 ${entry.rank} 名${growth}</li>`];
    });
    showDialog(track.title, `<div class="track-overview"><span class="avatar track" aria-hidden="true">${icon('music')}</span>
      <div><strong>${trackArtists(track, source, true)}</strong><p>${escape(source.name)}</p></div></div>
      ${track.releaseDate ? `<p>发行日期 ${escape(track.releaseDate)}</p>` : ''}
      ${track.genre ? `<p>曲风 ${escape(track.genre)}</p>` : ''}
      ${placements.length ? `<h3>上榜记录</h3><ul class="track-placements">${placements.join('')}</ul>` : ''}
      <p class="source-meta">${sourceStatus(source)}${sourceTime(source)}</p>${link}`, 'track', trigger);
  }

  function searchResults() {
    const query = dialog.querySelector('#global-query').value.trim().toLocaleLowerCase('zh-CN');
    const results = dialog.querySelector('#global-results');
    const artists = matchedArtists(query, 'global');
    const tracks = query ? [...state.tracks.values()].filter(track =>
      [track.title, track.artist].some(value => value.toLocaleLowerCase('zh-CN').includes(query))) : [];
    results.innerHTML = artists.slice(0, query ? 5 : 4).map(artist =>
      `<a href="#/artist/${artist.key}" class="search-result" data-action="dialog-route">${avatar(artist)}
        <span><strong data-i18n-keep>${escape(artist.name)}</strong><small>${escape(artist.profiles ? '已收录歌手' : (sourceNames[artist.sourceId] || '平台档案'))}
        ${artist.storefront ? ' · ' + escape(artist.storefront) : ''}${artist.disambiguation ? ' · <span data-i18n-keep>' + escape(artist.disambiguation) + '</span>' : ''}</small></span><span class="search-type">歌手</span></a>`).join('')
      + tracks.slice(0, 8).map(track =>
        `<button type="button" class="search-result" data-action="track" data-id="${entryKey(track.source.id, track.id)}">
          <span class="avatar track" aria-hidden="true">${icon('music')}</span>
          <span><strong data-i18n-keep>${escape(track.title)}</strong><small><span data-i18n-keep>${escape(track.artist)}</span> · ${escape(track.source.name)}</small></span><span class="search-type">歌曲</span></button>`).join('');
    const status = lookupMessage('global');
    if (status) results.insertAdjacentHTML('beforeend', status);
    else if (!artists.length && !tracks.length) results.innerHTML = '<div class="empty">没有找到匹配的歌手或歌曲。</div>';
    localize(results);
  }

  function openSearch(trigger) {
    cancelLookup('global');
    showDialog('搜索歌手或歌曲', `<label class="field search-field">${icon('search')}<input type="search" id="global-query" placeholder="输入歌手或歌曲名称" aria-label="歌手或歌曲关键词" autocomplete="off"></label>
      <p class="search-scope">全球歌手来自公开音乐目录，歌曲搜索覆盖已收录榜单。</p>
      <div class="search-results" id="global-results" aria-live="polite"></div>`, 'search', trigger);
    searchResults();
  }

  function validCatalogArtist(artist) {
    return platformKeyPattern.test(artist?.key) && artist.key.startsWith(artist.sourceId + '-') &&
      typeof artist.name === 'string' && Boolean(artist.name.trim());
  }

  function updateSearchResults(scope) {
    if (scope === 'global') {
      if (dialogMode === 'search') searchResults();
    } else {
      const results = main.querySelector('#artist-results');
      if (results) {
        results.innerHTML = directoryResults();
        localize(results);
      }
    }
  }

  function cancelLookup(scope) {
    window.clearTimeout(lookups[scope]?.timer);
    lookups[scope]?.controller.abort();
    lookups[scope] = null;
  }

  function searchCatalog(scope, raw) {
    const query = normalizedText(raw);
    const shouldQuery = Array.from(query).length >= 2 && (scope !== 'directory' ||
      (state.directoryScope === 'catalog' && state.directorySource !== 'qq'));
    if (shouldQuery && lookups[scope]?.query === query) {
      updateSearchResults(scope);
      return;
    }
    cancelLookup(scope);
    if (!shouldQuery) {
      updateSearchResults(scope);
      return;
    }
    const controller = new AbortController();
    const lookup = { query, controller, artists: [], status: 'loading' };
    lookups[scope] = lookup;
    updateSearchResults(scope);
    lookup.timer = window.setTimeout(async () => {
      try {
        const options = { signal: controller.signal };
        const response = await fetch('./api/artists?' + new URLSearchParams({ q: query }), options).catch(() => null);
        let data = response?.ok ? await response.json().catch(() => null) : null;
        if (controller.signal.aborted) return;
        if ((!data?.available || data.status === 'snapshot') && window.SHENGSHI_GLOBAL_DIRECTORY) {
          const publicSearch = await window.SHENGSHI_GLOBAL_DIRECTORY.search(query, options).catch(() => null);
          if (publicSearch?.artists?.length || (!data?.artists?.length && publicSearch?.available)) data = publicSearch;
        }
        if (controller.signal.aborted) return;
        if (!Array.isArray(data?.artists)) throw new Error('Catalog unavailable');
        lookup.artists = data.artists.filter(validCatalogArtist);
        lookup.artists.forEach(artist => state.catalog.set(artist.key, artist));
        lookup.status = data.status === 'snapshot' ? 'snapshot' : data.available ? 'ready' : 'unavailable';
      } catch {
        if (!controller.signal.aborted) lookup.status = 'unavailable';
      }
      if (!controller.signal.aborted) updateSearchResults(scope);
    }, 500);
  }

  function flash(message) {
    toast.hidden = false;
    toast.textContent = t(message);
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => { toast.hidden = true; }, 3000);
  }

  function csvCell(value) {
    let text = String(value ?? '');
    if (/^[\t\r\n]|^\s*[=+\-@]/.test(text)) text = "'" + text;
    return '"' + text.replaceAll('"', '""') + '"';
  }

  function exportCSV(source) {
    if (!source) return;
    const columns = ['平台', '榜单', '排名', '歌曲', '艺人', '发行日期', '采集时间', '更新方式', '榜单来源', '歌曲链接'];
    const rows = source.tracks.map(track => [
      source.name, source.title, track.rank, track.title, track.artist, track.releaseDate, dateTime.format(new Date(source.fetchedAt)),
      source.status === 'live' ? '官方来源' : '采集快照', source.sourceUrl, track.url,
    ]);
    downloadCSV(`声势-${source.name}-${source.title}.csv`, [columns, ...rows]);
  }

  function exportExplorer(filters) {
    const { rows } = window.SHENGSHI_EXPLORER.buildExplorer(state.boards, filters);
    if (!rows.length) {
      flash('当前筛选没有可导出的记录。');
      return;
    }
    const headings = ['查询序位', '名称', '平台', '最佳原榜名次', '上榜榜单数', '上榜歌曲数',
      filters.view === 'artists' ? '最近上榜作品发行日期' : '发行日期', '曲风', '原榜与排名', '原榜播放增幅', '数据获取时间（北京时间）'];
    const boards = new Map(state.boards.map(board => [board.boardKey, board]));
    const items = rows.map((row, index) => [index + 1, row.title, sourceNames[row.sourceId], row.bestRank,
      row.boardCount, row.trackCount, row.releaseDate, row.genre,
      row.occurrences.map(item => item.title + ' #' + item.rank + ' ' + item.sourceUrl).join(' | '),
      row.occurrences.filter(item => Number.isFinite(item.growthPct)).map(item => item.title + ' ' + item.growthLabel + ' ' + item.growthPct + '%').join(' | '),
      [...new Set(row.occurrences.map(item => item.boardKey))].map(key => {
        const board = boards.get(key);
        return board ? board.title + ' ' + dateTime.format(new Date(board.fetchedAt)) + (board.status === 'snapshot' ? '（采集快照）' : '') : '';
      }).filter(Boolean).join(' | ')]);
    downloadCSV('声势-自定义' + (filters.view === 'artists' ? '艺人榜' : '歌曲榜') + '.csv', [headings, ...items]);
  }

  function downloadCSV(filename, rows) {
    const data = rows.map(row => row.map(csvCell).join(',')).join('\r\n');
    const url = URL.createObjectURL(new Blob(['\ufeff', data], { type: 'text/csv;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.append(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    flash('已导出 CSV');
  }

  function setMenu(open, restoreFocus = false) {
    sidebar.classList.toggle('is-open', open);
    mobileOverlay.hidden = !open;
    const button = document.querySelector('.hamburger');
    button.setAttribute('aria-expanded', String(open));
    button.setAttribute('aria-label', open ? '关闭导航' : '打开导航');
    if (open) sidebar.querySelector('.nav-list a').focus();
    else if (restoreFocus) button.focus();
  }

  function toggleFollow(key) {
    const artist = currentArtist(key);
    if (!artist) return;
    const canonical = canonicalArtistKey(key);
    const removing = [...state.watch.keys()].filter(saved => canonicalArtistKey(saved) === canonical);
    const following = removing.length > 0;
    if (following) removing.forEach(saved => state.watch.delete(saved));
    else {
      const record = currentArtist(canonical) ?? artist;
      state.watch.set(canonical, { key: canonical, name: record.name, sourceId: record.sourceId, url: record.url, genre: record.genre });
    }
    try {
      localStorage.setItem(storageKey, JSON.stringify([...state.watch.values()]));
      flash((following ? '已取消关注' : '已关注') + artist.name);
    } catch {
      flash('关注清单已更新，本次更改仅在当前页面有效。');
    }
    render();
    (main.querySelector(`[data-action="follow"][data-id="${key}"]`) ?? main).focus({ preventScroll: true });
  }

  function navigateTo(hash) {
    if (location.hash === hash) render({ focus: true });
    else location.hash = hash;
  }

  async function refreshData(manual = false, { force = manual } = {}) {
    if (state.refreshing) return;
    state.refreshing = true;
    const refresh = main.querySelector('[data-action="refresh"]');
    if (refresh) {
      refresh.disabled = true;
      refresh.innerHTML = icon('activity') + '正在获取…';
    }
    let message;
    try {
      const response = await fetch(force ? './api/charts?refresh=1' : './api/charts');
      if (!response.ok) throw new Error('Chart service unavailable');
      const latest = await response.json();
      function preserveRecent(source) {
        const previous = state.boards.find(board => board.boardKey === (source.boardKey ?? source.id));
        return source.status === 'snapshot' && previous?.fetchedAt > source.fetchedAt
          ? { ...previous, status: 'snapshot' } : source;
      }
      acceptSources(latest.sources.map(preserveRecent), (latest.boards ?? []).map(preserveRecent));
      const fallback = state.boards.filter(source => source.status === 'snapshot');
      message = fallback.length ? fallback.map(source => source.title).join('、') + ' 当前显示真实采集快照。' : '已获取官方榜单。';
    } catch {
      message = '暂时无法获取最新榜单。';
      if (!state.sources.length) {
        state.chartFailure = true;
        if (['overview', 'charts'].includes(route().view)) render();
      }
    } finally {
      state.refreshing = false;
      if (route().view === 'artist' || (state.sources.length && !['activity', 'sources'].includes(route().view))) render();
      if (dialogMode === 'search') searchResults();
      if (manual) {
        main.querySelector('[data-action="refresh"]')?.focus({ preventScroll: true });
        flash(message);
      }
    }
  }

  function renderEvidenceViews() {
    if (['overview', 'activity', 'artist'].includes(route().view)) render();
  }

  async function loadEvidence() {
    if (state.evidenceStatus === 'loading') return;
    const firstLoad = state.evidenceStatus === 'idle';
    state.evidenceStatus = 'loading';
    if (route().view === 'activity') render();
    if (firstLoad) {
      try {
        const snapshot = await fetch('./data/artist-evidence.json');
        if (snapshot.ok) {
          const records = await snapshot.json();
          if (Array.isArray(records)) {
            state.evidence = records;
            state.evidenceLoaded = true;
            renderEvidenceViews();
          }
        }
      } catch {
        // Public programme records remain available from the API.
      }
    }
    try {
      const response = await fetch('./api/activity');
      if (!response.ok) throw new Error('Activity sources unavailable');
      const data = await response.json();
      if (!Array.isArray(data.records)) throw new Error('Missing records');
      state.evidence = data.records;
      state.evidenceLoaded = true;
      state.metrics = Array.isArray(data.metrics) ? data.metrics : [];
      const fetched = data.sources?.some(source =>
        ['tvmaze', 'tvmaze-verified-credits', 'fujian-events'].includes(source.id) && ['live', 'cache', 'mixed'].includes(source.status));
      state.evidenceStatus = fetched ? 'current' : 'snapshot';
    } catch {
      state.evidenceStatus = 'snapshot';
    }
    renderEvidenceViews();
  }

  async function start() {
    initializeLanguages();
    render();
    void loadEvidence();
    try {
      const response = await fetch('./data/charts.json');
      if (!response.ok) throw new Error('Snapshot unavailable');
      const snapshot = await response.json();
      acceptSources(snapshot.sources, snapshot.boards ?? []);
      if (!['activity', 'sources'].includes(route().view)) render();
    } catch {
      // Allow the API to supply the first usable data if the initial snapshot fails.
    }
    await refreshData();
  }

  document.addEventListener('click', event => {
    if (event.target === mobileOverlay) setMenu(false, true);
    if (event.target === dialog) {
      const rect = dialog.getBoundingClientRect();
      if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) dialog.close();
    }
    if (event.target.closest('.nav-list a, .brand')) setMenu(false);
    const button = event.target.closest('[data-action]');
    if (!button) {
      const local = event.target.closest('a[href^="#"]');
      if (!local || event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      const hash = local.getAttribute('href');
      if (hash === '#main') {
        event.preventDefault();
        main.focus();
      } else if (hash.startsWith('#/')) {
        event.preventDefault();
        navigateTo(hash);
      }
      return;
    }
    const { action, id } = button.dataset;
    switch (action) {
      case 'overview-source':
        state.overviewSource = id;
        render();
        main.querySelector(`[data-action="overview-source"][data-id="${id}"]`)?.focus({ preventScroll: true });
        break;
      case 'explorer-view':
        updateFilters({ view: id, sort: 'rank', order: 'asc' }, 'explorer-' + id);
        break;
      case 'explorer-sort': {
        const { sort, order } = route().filters;
        updateFilters({ sort: id, order: sort === id ? (order === 'asc' ? 'desc' : 'asc') : (['coverage', 'tracks', 'release'].includes(id) ? 'desc' : 'asc') },
          'explorer-sort-' + id);
        break;
      }
      case 'explorer-reset':
        updateFilters({ platform: 'all', board: 'all', genre: 'all', release: 'all', query: '' }, 'explorer-query');
        break;
      case 'menu':
        setMenu(mobileOverlay.hidden, !mobileOverlay.hidden);
        break;
      case 'directory-scope':
        state.directoryScope = id;
        state.rosterPage = 1;
        render();
        document.getElementById('directory-' + id)?.focus({ preventScroll: true });
        searchCatalog('directory', state.directoryQuery);
        break;
      case 'roster-page':
        state.rosterPage += id === 'next' ? 1 : -1;
        updateSearchResults('directory');
        (main.querySelector(id === 'next' ? '#roster-next:not(:disabled)' : '#roster-previous:not(:disabled)') ?? main.querySelector('#artist-query'))?.focus({ preventScroll: true });
        break;
      case 'roster-catalog':
        state.directoryScope = 'catalog';
        state.directorySource = 'all';
        state.directoryQuery = rosterByKey.get(id)?.name ?? '';
        navigateTo('#/artists');
        searchCatalog('directory', state.directoryQuery);
        break;
      case 'search':
        openSearch(button);
        break;
      case 'method':
        showMethods(button);
        break;
      case 'track':
        showTrack(id, button);
        break;
      case 'close-dialog':
        dialog.close();
        break;
      case 'dialog-route':
        event.preventDefault();
        dialog.close();
        navigateTo(button.hash);
        break;
      case 'follow':
        toggleFollow(id);
        break;
      case 'refresh':
        void refreshData(true);
        break;
      case 'artist-period': {
        const { key } = route();
        if (key && ['7', '30', '90'].includes(id)) {
          const query = id === '30' ? '' : '?period=' + id;
          history.replaceState(null, '', location.pathname + location.search + '#/artist/' + key + query);
          render();
        }
        break;
      }
      case 'artist-exposure':
        if (['all', 'appearance', 'performance', 'endorsement', 'social', 'press', 'music-release'].includes(id)) {
          updateArtistView({ exposureFilter: id }, '#artist-exposure-' + id);
        }
        break;
      case 'artist-jump': {
        const section = document.getElementById('artist-' + id);
        section?.focus({ preventScroll: true });
        section?.scrollIntoView?.({ block: 'start' });
        break;
      }
      case 'artist-refresh':
      case 'refresh-candidates':
        void refreshArtistData();
        break;
      case 'evidence-refresh':
        void loadEvidence();
        break;
      case 'export':
        if (route().view === 'charts') exportExplorer(route().filters);
        else exportCSV(route().source);
        break;
    }
  });

  function handleSearchInput(event) {
    if (event.type === 'input' && event.isComposing) return;
    if (event.target.id === 'explorer-query') {
      updateFilters({ query: event.target.value }, 'explorer-query');
    }
    if (event.target.id === 'artist-query') {
      state.directoryQuery = event.target.value;
      state.rosterPage = 1;
      searchCatalog('directory', state.directoryQuery);
    }
    if (event.target.id === 'global-query' && dialogMode === 'search') searchCatalog('global', event.target.value);
  }

  document.addEventListener('input', handleSearchInput);
  document.addEventListener('compositionend', handleSearchInput);
  document.addEventListener('change', event => {
    if (main.contains(event.target) && event.target.matches('[data-artist-trend-series]')) {
      updateArtistView({ trendId: event.target.value }, '[data-artist-trend-series]');
      return;
    }
    if (main.contains(event.target) && event.target.dataset.artistControl === 'platform') {
      updateArtistView({ platform: event.target.value }, '#artist-music-platform');
      return;
    }
    const filter = event.target.dataset.explorerFilter;
    if (filter) {
      const changes = { [filter]: event.target.value };
      if (filter === 'platform') changes.board = 'all';
      if (filter === 'platform' || filter === 'board') changes.genre = 'all';
      updateFilters(changes, event.target.id);
    }
    if (event.target.id === 'roster-coverage') {
      state.directoryCoverage = event.target.value;
      state.rosterPage = 1;
      updateSearchResults('directory');
    }
    if (event.target.id === 'artist-source') {
      state.directorySource = event.target.value;
      searchCatalog('directory', state.directoryQuery);
    }
  });

  document.addEventListener('keydown', event => {
    if (event.isComposing || event.keyCode === 229) return;
    if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
      event.preventDefault();
      openSearch(document.querySelector('.search-trigger'));
    }
    if (event.key === 'Escape' && !dialog.open && !mobileOverlay.hidden) setMenu(false, true);
    if (dialogMode === 'search' && event.target.id === 'global-query' && ['Enter', 'ArrowDown'].includes(event.key)) {
      const match = dialog.querySelector('.search-result');
      if (!match) return;
      event.preventDefault();
      if (event.key === 'Enter') match.click();
      else match.focus();
    }
  });

  dialog.addEventListener('close', () => {
    cancelLookup('global');
    dialogMode = null;
    if (dialogTrigger?.isConnected) dialogTrigger.focus();
    dialogTrigger = null;
  });

  document.querySelector('.skip-link').addEventListener('click', event => {
    event.preventDefault();
    main.focus();
  });

  window.addEventListener('hashchange', () => render({ focus: true }));
  if (navigator.platform.includes('Mac')) document.querySelector('#search-shortcut').textContent = '⌘ K';
  void start();
  window.setInterval(() => {
    if (document.visibilityState !== 'visible') return;
    const { view } = route();
    if (['overview', 'charts', 'artist'].includes(view)) void refreshData();
    if (view === 'artist') void loadArtistData(route().key);
    if (view === 'artists') void loadLibraryCoverage();
    if (['overview', 'activity', 'artist'].includes(view)) void loadEvidence();
  }, 5 * 60 * 1000);
})();
