(() => {
  'use strict';

  const platformNames = {
    qq: 'QQ 音乐', apple: 'Apple Music 中国区', musicbrainz: 'MusicBrainz', spotify: 'Spotify', youtube: 'YouTube',
    instagram: 'Instagram', listenbrainz: 'ListenBrainz', maoyan: '猫眼专业版',
    dengta: '灯塔专业版', tme: 'TME 音乐云图', yunhe: '云合数据',
  };
  const eventNames = {
    appearance: '节目与影视', performance: '现场演出', social: '社交动态',
    endorsement: '品牌合作', press: '媒体报道', 'music-release': '音乐发行',
  };
  const eventStatus = { aired: '已播出', held: '已举行', announced: '已公示', scheduled: '已排期', cancelled: '已取消', disclosed: '已披露' };
  const sourceStatus = {
    live: '本次读取', cache: '近期缓存', snapshot: '已保存快照',
    empty: '已查询，暂无作品', missing: '平台未返回档案', unavailable: '来源暂不可用',
  };
  const days = [7, 30, 90];
  const sections = [
    ['music', '音乐消费'], ['works', '作品与听众'], ['activity', '近一年曝光'],
    ['live', '现场需求'], ['attention', '社交热度'], ['international', '其他地区与全球资料'],
  ];
  const locale = window.SHENGSHI_I18N?.lang ?? 'zh-CN';
  const number = new Intl.NumberFormat(locale, { maximumFractionDigits: 4 });
  const beijingDay = new Intl.DateTimeFormat('sv-SE', {
    year: 'numeric', month: '2-digit', day: '2-digit', timeZone: 'Asia/Shanghai',
  });
  const beijing = new Intl.DateTimeFormat(locale, { dateStyle: 'short', timeStyle: 'short', timeZone: 'Asia/Shanghai' });

  function html(value) {
    const symbols = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
    return String(value ?? '').replace(/[&<>"']/g, symbol => symbols[symbol]);
  }

  function amount(value) {
    return Number.isFinite(value) ? number.format(value) : '—';
  }

  function timestamp(value) {
    if (!value || !Number.isFinite(Date.parse(value))) return '';
    const date = new Date(value);
    return `<time datetime="${date.toISOString()}">${html(beijing.format(date))}</time>`;
  }

  function link(value, label) {
    try {
      const url = new URL(value);
      if (url.protocol !== 'https:' || url.username || url.password || url.port ||
        [...url.searchParams.keys()].some(key => /token|secret|password|credential|authorization|signature/i.test(key))) return html(label);
      return `<a class="text-button" href="${html(url.href)}" target="_blank" rel="noopener noreferrer">${html(label)}</a>`;
    } catch {
      return html(label);
    }
  }

  function badge(value, tone = '') {
    return `<span class="onepage-badge"${tone ? ' data-status="' + html(tone) + '"' : ''}>${html(value)}</span>`;
  }

  function empty(text) {
    return `<p class="onepage-empty">${html(text)}</p>`;
  }

  function section(id, title, description, body) {
    return `<section id="artist-${id}" class="onepage-section" aria-labelledby="artist-heading-${id}" tabindex="-1">
      <div class="onepage-section-head"><div><h2 id="artist-heading-${id}">${html(title)}</h2><p>${html(description)}</p></div></div>
      ${body}</section>`;
  }

  function card(title, contents) {
    return `<div class="panel onepage-card"><h3>${html(title)}</h3>${contents}</div>`;
  }

  function kpi(label, value, detail, pending = false) {
    return `<div class="panel onepage-kpi"${pending ? ' data-state="pending"' : ''}><dt>${html(label)}</dt>
      <dd>${html(value)}</dd><dd class="onepage-kpi-detail">${html(detail)}</dd></div>`;
  }

  function coreValue(row) {
    return row ? amount(row.value) + (row.unit ? ' ' + row.unit : '') : '—';
  }

  function corePeriod(row) {
    return row ? (beijingDay.format(new Date(row.windowStart)) + ' 至 ' + row.date) : '公开来源暂无数值';
  }

  function panelKey(row) {
    return [row.providerId, row.platform, row.entityKey].join('|');
  }

  function eventId(row) {
    const value = [row.date, row.type, row.title, row.sourceUrl].join('|');
    let id = 2166136261;
    for (const character of value) id = Math.imul(id ^ character.codePointAt(0), 16777619);
    return 'artist-event-' + (id >>> 0).toString(36);
  }

  function scopeName(row) {
    if (row.market === 'overseas') return '海外';
    if (row.providerId === 'listenbrainz') return '全球自愿提交样本';
    if (row.market === 'global') return '全球';
    if (row.market === 'mainland') return '中国内地';
    return '地区未标注';
  }

  function rowsTable(labels, rows) {
    return `<div class="onepage-table-wrap" role="region" aria-label="${html(labels[0])}明细" tabindex="0"><table class="rank-table">
      <thead><tr>${labels.map(label => `<th scope="col">${html(label)}</th>`).join('')}</tr></thead>
      <tbody>${rows.map(row => `<tr>${row.map(value => `<td>${value}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
  }

  function countBadge(value, suffix) {
    return Number.isFinite(value) ? amount(value) + suffix : '暂无数据';
  }

  function measurementTime(item) {
    const start = timestamp(item.windowStart);
    const end = timestamp(item.windowEnd);
    if (start && end) return start + ' 至 ' + end;
    if (start) return '自 ' + start;
    if (end) return '截至 ' + end;
    return timestamp(item.observedAt) || html(item.date);
  }

  function metricRows(rows, { showMarket = false } = {}) {
    if (!rows.length) return '';
    const columnLabels = ['指标', '数值', '来源与时间', ...(showMarket ? ['地区'] : [])];
    return rowsTable(columnLabels, rows.slice(0, 16).map(item => {
      const period = measurementTime(item);
      const source = item.platform || platformNames[item.providerId] || item.sourceName || '来源';
      return [html(item.metricName), html(amount(item.value) + (item.unit ? ' ' + item.unit : '')),
        `${link(item.sourceUrl, source)}${period ? `<br><span class="onepage-note">${period}</span>` : ''}`,
        ...(showMarket ? [html(scopeName(item))] : [])];
    }));
  }

  function rankings(charts) {
    const observations = charts.observations;
    if (!observations.length) {
      return empty(charts.availableBoards
        ? '本期已收录的中国内地榜位内暂无该歌手的匹配记录。'
        : '本期还没有可用于核对的榜单数据。');
    }
    return rowsTable(['歌曲', '原榜与日期', '名次', '播放变化'], observations.slice(0, 12).map(row => {
      const track = row.track;
      const delta = Number.isFinite(track.growthPct) && row.growthLabel
        ? html(row.growthLabel + ' ' + (track.growthPct > 0 ? '+' : '') + amount(track.growthPct) + '%') : '—';
      return [
        '<span data-i18n-keep>' + link(track.url, track.title) + '</span>',
        `${link(row.sourceUrl, row.title)}<br><span class="onepage-note">${html(platformNames[row.sourceId] ?? row.sourceId)} · ${html(row.period ?? row.sourceDate)}${row.status === 'snapshot' ? ' · 快照' : ''}</span>`,
        `<strong>#${amount(track.rank)}</strong>`,
        delta,
      ];
    }));
  }

  function profilePlatform(item) {
    if (item.sourceId === 'apple' && (item.storefront || item.key?.startsWith('apple-global-'))) {
      const country = item.storefront ?? item.key.split('-')[2].toUpperCase();
      return 'Apple Music · ' + country;
    }
    return platformNames[item.sourceId] ?? item.sourceId;
  }

  function catalogue(catalogues, loading) {
    if (!catalogues.length) return empty(loading ? '正在查询已关联平台的曲库。' : '当前没有可列出的已关联曲库。');
    return catalogues.map(item => {
      const provider = profilePlatform({ ...item, storefront: item.storefront ?? item.artist?.storefront });
      const available = item.songs ?? [];
      return `<div class="onepage-catalogue">
        <div class="onepage-inline"><strong>${link(item.sourceUrl, provider)}</strong>${badge(sourceStatus[item.status] ?? '状态待核实', item.status)}</div>
        ${item.fetchedAt ? `<p class="onepage-note">获取于 ${timestamp(item.fetchedAt)}</p>` : ''}
        ${available.length ? `<ul class="onepage-list">${available.slice(0, 5).map(song =>
          `<li><span data-i18n-keep>${link(song.url, song.title)}</span>${song.releaseDate ? ` <small>${html(song.releaseDate)}</small>` : ''}</li>`).join('')}</ul>` : ''}
        ${available.length > 5 ? `<details><summary>更多作品（${amount(available.length - 5)}）</summary><ul class="onepage-list">
          ${available.slice(5).map(song => `<li><span data-i18n-keep>${link(song.url, song.title)}</span>${song.releaseDate ? ` <small>${html(song.releaseDate)}</small>` : ''}</li>`).join('')}</ul></details>` : ''}
      </div>`;
    }).join('');
  }

  function trend(charts) {
    const rows = charts.history.flatMap(board => (board.tracks ?? []).map(track => [
      html(board.period ?? board.sourceDate), link(board.sourceUrl, board.title), '<span data-i18n-keep>' + link(track.url, track.title) + '</span>', '第 ' + amount(track.rank) + ' 名',
    ])).slice(0, 40);
    if (!rows.length) return '';
    return `<details class="panel onepage-card onepage-history"><summary>查看窗口内已采集的榜单历史</summary>${rowsTable(['日期', '原榜', '歌曲', '名次'], rows)}</details>`;
  }

  function attentionRows(attention) {
    if (!attention.length) return empty('本期暂无可核验的抖音、微信或微博公开指数。');
    return rowsTable(['平台', '原始指标', '数据时间'], attention.slice(0, 12).map(item => [
      link(item.sourceUrl, item.sourceName || item.platform || platformNames[item.providerId] || item.sourceId)
        + (item.origin === 'imported' ? ' ' + badge('本地导入') : ''),
      html((item.metricName ? item.metricName + ' ' : '') + amount(item.value) + (item.unit ? ' ' + item.unit : '')),
      measurementTime(item),
    ]));
  }

  function activities(rows, fallback, { limit = 12, anchors = false } = {}) {
    if (!rows.length) return empty(fallback);
    return `<ol class="onepage-timeline">${rows.slice(0, limit).map(row => `<li${anchors ? ' id="' + eventId(row) + '" tabindex="-1"' : ''}>
      <div><time datetime="${html(row.date)}">${html(row.date)}</time>${row.dateEnd ? `<br><time datetime="${html(row.dateEnd)}">${html(row.dateEnd)}</time>` : ''}</div><div>
        <div class="onepage-inline">${badge(eventNames[row.type] ?? row.type)}${badge(scopeName(row))}
          ${row.occurrence === 'unverified' && row.status === 'announced' ? badge('曾公示 · 举行待核实')
            : row.status && eventStatus[row.status] ? badge(eventStatus[row.status]) : ''}
          ${row.role ? badge(row.role) : ''}<strong data-i18n-keep>${html(row.title)}</strong></div>
        ${row.context ? `<p>${html(row.context)}</p>` : ''}${row.workTitle ? `<p class="onepage-work-meta">关联作品 ${html(row.workTitle)}</p>` : ''}${link(row.sourceUrl, row.sourceName || '出处')}${row.origin === 'imported' ? ' ' + badge('本地导入') : ''}
        ${row.references?.map(reference => ' · ' + link(reference.url, reference.name)).join('') ?? ''}
      </div></li>`).join('')}</ol>`;
  }

  function articlePageviews(rows) {
    if (!rows.length) return '';
    const latest = rows[0];
    const first = rows.at(-1);
    const total = rows.reduce((sum, item) => sum + item.value, 0);
    const collectedAt = timestamp(latest.sourceFetchedAt);
    return card('中文维基百科条目阅读量', `<p class="onepage-note">
        ${html(first.date)} 至 ${html(latest.date)}（UTC） · ${rows.length} 个有数据的日期 · 共 ${amount(total)} 次
      </p><p class="onepage-note">全球读者访问该条目的次数。 ${link(latest.sourceUrl, '原始数据')}
      ${latest.sourceStatus === 'snapshot' ? ' · 采集快照' : ''}${collectedAt ? ' · 采集于 ' + collectedAt : ''}</p>
      <details class="onepage-history"><summary>查看逐日记录</summary>
      ${rowsTable(['UTC 日期', '阅读次数'], rows.map(row => [html(row.date), html(amount(row.value))]))}</details>`);
  }

  function overseas(rows, identities) {
    const publicLinks = new Map((identities ?? []).map(item => [item.platform, item]));
    const profiles = ['spotify', 'youtube', 'instagram'].map(id => {
      const item = publicLinks.get(id);
      const latest = rows.find(row => String(row.platform ?? row.providerId).toLowerCase() === id);
      return `<li><strong>${html(platformNames[id])}</strong>
        ${item ? link(item.url, '官方档案') + (item.evidenceUrl ? ' ' + link(item.evidenceUrl, '核验来源') : '') : '<span>档案待核对</span>'}
        ${latest ? badge('已有观测') : '<span>暂无已接入指标</span>'}</li>`;
    }).join('');
    return `<div class="onepage-overseas panel onepage-card"><ul class="onepage-overseas-profiles">${profiles}</ul>
      ${metricRows(rows, { showMarket: true })}</div>`;
  }

  function yearlyExposure(timeline, filter) {
    const groups = Object.entries(eventNames);
    const counts = Object.fromEntries(groups.map(([kind]) => [kind, timeline.rows.filter(row => row.type === kind).length]));
    const summary = `<dl class="onepage-exposure-grid">${groups.map(([kind, name]) =>
      `<div class="onepage-exposure-stat"><dt>${html(name)}</dt><dd>${counts[kind] || '—'}</dd></div>`).join('')}</dl>`;
    const filters = [['all', '全部'], ...groups].map(([kind, name]) =>
      `<button class="button" type="button" id="artist-exposure-${kind}" data-action="artist-exposure" data-id="${kind}"
        aria-pressed="${kind === filter}">${html(name)}</button>`).join('');
    const months = timeline.months.map(month => {
      const rows = month.rows.filter(row => filter === 'all' || row.type === filter);
      return { month: month.month, rows };
    }).filter(item => item.rows.length);
    const monthMarkup = months.map(({ month, rows }, index) =>
      `<details class="onepage-month" ${index === 0 ? 'open' : ''}>
        <summary><span class="onepage-month-label">${html(month)}</span><span>${amount(rows.length)} 条</span></summary>
        ${activities(rows, '', { limit: rows.length, anchors: true })}</details>`).join('');
    const scope = `<p class="onepage-note onepage-range-note">${html(timeline.dateRange.start)} 至 ${html(timeline.dateRange.end)} · 已收录公开记录</p>`;
    return scope + summary + '<div class="panel onepage-card"><div class="onepage-exposure-filters" role="group" aria-label="筛选曝光类型">' +
      filters + '</div>' + (monthMarkup || empty(timeline.availability === 'unavailable' ? '正在读取活动来源。' : '这个范围内暂无可核验的曝光记录。')) +
      '</div>';
  }

  function workingView(panel, rows) {
    const measures = panel ? [panel.topTrackShare30d, panel.newReleaseShare30d, panel.returningListeners30d, panel.paidBuyers30d].filter(Boolean) : [];
    return measures.length ? metricRows(measures) :
      empty(rows ? '曲库和榜单已提供部分作品证据。作品播放占比、回访与付费需要同口径的来源数据。'
        : '当前暂无可核验的作品结构、回访听众或付费数据。');
  }

  function render(model, { artist, followMarkup = '', candidatesMarkup = '', loading = false, overseasLinks = [],
    platform = '', trendId = '', exposureFilter = 'all' } = {}) {
    const { charts, events, catalogues, dateRange, periodDays, coreMusic, exposureTimeline } = model;
    const profiles = artist.profiles ?? (artist.url ? [{ url: artist.url, sourceId: artist.sourceId, key: artist.key, storefront: artist.storefront }] : []);
    const windows = days.map(day => `<button class="button" type="button" id="artist-period-${day}" data-action="artist-period" data-id="${day}" aria-pressed="${day === periodDays}">${day} 天</button>`).join('');
    const sources = profiles.map(item => link(item.url, profilePlatform(item))).join(' · ');
    const best = charts.best[0];
    const chartNote = charts.eligibleBoards
      ? '本期有观测 ' + charts.availableBoards + ' / ' + charts.eligibleBoards + ' 张关联平台榜单'
      : '已关联平台的榜单覆盖待核实';
    const douyinBoard = charts.eligibleBoardKeys.includes('qq-60');
    const exposureCount = exposureTimeline.rows.length;
    const panel = coreMusic.platforms.find(item => panelKey(item) === platform) ?? coreMusic.platforms[0];
    const selection = coreMusic.platforms.length > 1 ? `
      <label>听歌平台 <select id="artist-music-platform" data-artist-control="platform">${coreMusic.platforms.map(item =>
        `<option value="${html(panelKey(item))}" ${panel === item ? 'selected' : ''}>${html(item.platform || item.providerId)}</option>`).join('')}</select></label>`
      : panel ? '<p>听歌平台 ' + html(panel.platform || panel.providerId) + '</p>' : '';
    const delta = panel?.completePlays7dDelta;
    const change = Number.isFinite(delta) ? (delta > 0 ? '+' : '') + amount(delta) + ' 次'
      + (Number.isFinite(panel.completePlays7dDeltaPct) ? '（' + (panel.completePlays7dDeltaPct > 0 ? '+' : '') + amount(panel.completePlays7dDeltaPct) + '%）' : '')
      : '—';
    const controls = `<div class="onepage-primary-controls">${selection}
      <p class="onepage-note">${panel ? '听众与播放按来源的完整统计窗口展示。' : '当前榜单来源覆盖中国内地。歌手和作品档案可查全球公开目录。'}</p></div>`;
    const listeningCards = panel
      ? kpi('近 30 天去重听众', coreValue(panel.latestListeners30d), corePeriod(panel.latestListeners30d), !panel.latestListeners30d) +
        kpi('近 7 天完整播放', coreValue(panel.completePlays7d), corePeriod(panel.completePlays7d), !panel.completePlays7d) +
        kpi('较前 7 天播放变化', change, Number.isFinite(delta) ? '同源等长窗口' : '等待同口径对照数据', !Number.isFinite(delta))
      : kpi('本期上榜录音', countBadge(charts.trackCount, ' 条'), '按平台和录音标识计数', charts.trackCount === null) +
        kpi('最佳原榜名次', best ? '#' + amount(best.track.rank) : '—', best ? best.title + ' · ' + best.period : '暂无匹配榜位', !best) +
        kpi('有观测的关联榜单', countBadge(charts.eligibleBoards ? charts.availableBoards : null, ' 张'), chartNote, !charts.eligibleBoards);
    const metrics = `<dl class="onepage-kpis">${listeningCards}
      ${kpi('近一年曝光记录', exposureCount ? countBadge(exposureCount, ' 条') : '—', '按记录标注地区', !exposureCount)}</dl>`;
    const markers = exposureTimeline.rows.filter(row => row.market === 'mainland' && row.occurrence === 'confirmed')
      .map(row => ({ id: eventId(row), title: row.title, date: row.date, sourceUrl: row.sourceUrl, type: row.type }));
    const trendOptions = {
      series: [...coreMusic.series, ...charts.series], events: markers,
      rangeDays: periodDays, selectedId: trendId,
    };
    const trendContent = window.SHENGSHI_ARTIST_TREND?.render(trendOptions) || empty('本期暂无可绘制的同源趋势。');
    const fallback = `<div class="onepage-source-strip">
      <span>上榜录音 <strong>${html(countBadge(charts.trackCount, ' 条'))}</strong></span>
      <span>最佳原榜 ${best ? '<strong>#' + amount(best.track.rank) + '</strong> · ' + link(best.sourceUrl, best.title) : '<strong>—</strong>'}</span>
      <span>${html(chartNote)}</span></div>`;
    const chartSection = section('music', '音乐消费', '听众与播放沿用各平台口径。公开榜单保留原榜名次、日期与覆盖范围。',
      card('音乐走势', trendContent) +
      card('中国内地公开榜单', fallback + rankings(charts) + (douyinBoard
        ? '<p class="onepage-note onepage-source-links"><a class="text-button" href="https://y.qq.com/n/ryqq_v2/toplist/60" target="_blank" rel="noopener noreferrer">QQ 音乐抖音热歌榜</a>按抖音热门歌曲在 QQ 音乐内的播放热度排名，每周四更新。</p>' : '')) +
      trend(charts));
    const works = section('works', '作品与听众', '上榜或曲库返回记录按平台展示。作品贡献和听众沉淀采用同一来源的完整口径。',
      `<div class="onepage-two-column">${card('作品结构与付费', workingView(panel, charts.observations.length || catalogues.length))}
      ${card('平台返回作品', catalogue(catalogues, loading))}</div>`);
    const attention = section('attention', '社交热度', '抖音、微信、微博各自保留指数原值与数据时间。',
      card('中国内地平台信号', attentionRows(model.attention) +
        '<p class="onepage-note onepage-source-links"><a class="text-button" href="#/sources">查看公开数据来源</a></p>'));
    const exposure = section('activity', '近一年曝光', '按发生日期整理节目、演出、作品发行、社交、媒体和品牌动态。每条附出处。',
      yearlyExposure(exposureTimeline, exposureFilter));
    const liveMetrics = model.domesticMetrics.filter(row => row.dimension === 'live');
    const shows = exposureTimeline.rows.filter(row => row.type === 'performance');
    const upcoming = events.upcoming.filter(row => row.type === 'performance');
    const live = section('live', '现场需求', '按场次区分已公示与已举行。净售票、可售库存和入场数据按实际票务口径展示。',
      `<div class="onepage-two-column">${card('最近 12 个月的现场记录', activities(shows, '暂无收录的演出。'))}
      ${card('接下来 ' + periodDays + ' 天', activities(upcoming, '当前窗口暂无已公示场次。'))}</div>` +
      (liveMetrics.length ? card('票务观测', metricRows(liveMetrics)) : ''));
    const international = section('international', '其他地区与全球资料', '官方档案与全球样本保留各自统计范围。',
      overseas(model.overseasMetrics, overseasLinks) + articlePageviews(model.publicPageviews));
    return `<article class="artist-onepage">
      <div class="onepage-top"><p>全球歌手</p><button class="text-button" type="button" data-action="search" aria-haspopup="dialog">切换歌手</button></div>
      <header class="onepage-hero"><div class="onepage-heading">
        <span class="onepage-avatar" aria-hidden="true">${html(Array.from(artist.name || '')[0] ?? '♪')}</span>
        <div><h1 data-i18n-keep>${html(artist.name)}</h1><p>${artist.genre ? html(artist.genre) + (sources ? ' · ' : '') : ''}${sources || '平台身份待关联'}</p></div></div>
        <div class="onepage-controls">
          <div role="group" aria-label="音乐走势范围">${windows}</div>
          <div><button class="button" id="artist-refresh" type="button" data-action="artist-refresh" ${loading ? 'disabled' : ''}>${loading ? '正在读取…' : '刷新数据'}</button>${followMarkup}</div>
        </div>
      </header>
      ${controls}${metrics}
      <p class="onepage-note onepage-window">音乐观测窗口 ${html(dateRange.start)} 至 ${html(dateRange.end)}（北京时间）</p>
      <nav aria-label="歌手看板分区" class="onepage-nav">${sections.map(([id, label]) => `<button type="button" data-action="artist-jump" data-id="${id}">${label}</button>`).join('')}</nav>
      ${candidatesMarkup}${chartSection}${works}${exposure}${live}${attention}${international}
    </article>`;
  }

  window.SHENGSHI_ARTIST_ONEPAGE = { render };
})();
