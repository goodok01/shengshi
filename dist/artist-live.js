(() => {
  'use strict';

  const sourceNames = { apple: 'Apple Music 中国区', qq: 'QQ 音乐' };
  const metricSources = { apple: 'Apple Music', qq: 'QQ 音乐', tme: '腾讯音乐云图', maoyan: '猫眼专业版', dengta: '灯塔专业版', yunhe: '云合数据' };
  const states = {
    live: ['本次读取', '读取于'],
    cache: ['缓存结果', '原始读取于'],
    snapshot: ['已核验快照', '核验于'],
    empty: ['本次查无作品', '查询于'],
    missing: ['未取得平台档案', '查询于'],
    unavailable: ['来源暂不可用', '上次读取于'],
  };
  const emptyMessages = {
    live: '该来源本次未返回作品。',
    cache: '该缓存未包含作品。',
    snapshot: '该快照未包含作品。',
    empty: '平台已响应，当前查询未返回作品。',
    missing: '当前未取得可查询的平台艺人档案。',
    unavailable: '本次未能取得平台数据，可稍后刷新。',
  };
  const dateTimeFormat = new Intl.DateTimeFormat('zh-CN', {
    timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
  });
  const numberFormat = new Intl.NumberFormat('zh-CN', { maximumSignificantDigits: 12 });

  function escape(value) {
    const entities = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
    return String(value ?? '').replace(/[&<>"']/g, character => entities[character]);
  }

  function label(value) {
    return typeof value === 'string' ? value.trim() : '';
  }

  function external(value, title) {
    try {
      const url = new URL(value);
      if (url.protocol !== 'https:' || url.username || url.password ||
          [...url.searchParams.keys()].some(key => /(?:token|secret|passw|authorization|credential|signature|api[_-]?key|access[_-]?key)/i.test(key))) {
        return '';
      }
      return `<a class="text-button" href="${escape(url.href)}" target="_blank" rel="noopener noreferrer">${escape(title)}</a>`;
    } catch {
      return '';
    }
  }

  function dateText(value) {
    const date = label(value);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return '';
    const parsed = new Date(date);
    if (!Number.isFinite(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== date) return '';
    return `<time datetime="${date}">${date}</time>`;
  }

  function timestamp(value) {
    const input = label(value);
    const date = dateText(input);
    if (date) return date;
    if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?(?:Z|[+-]\d{2}:\d{2})$/.test(input) || !dateText(input.slice(0, 10))) return '';
    const parsed = new Date(input);
    if (!Number.isFinite(parsed.getTime())) return '';
    return `<time datetime="${parsed.toISOString()}">${escape(dateTimeFormat.format(parsed))}</time>（北京时间）`;
  }

  function songList(songs) {
    if (!Array.isArray(songs)) return '';
    const records = songs.flatMap(song => {
      const title = label(song?.title);
      if (!title) return [];
      const album = label(song.album);
      const date = dateText(song.releaseDate);
      return [`<li><span class="artist-live-song-title">${external(song.url, title) || escape(title)}</span>
        ${album || date ? `<span class="artist-live-song-meta">${album ? `<span>${escape(album)}</span>` : ''}${date ? `<span>发行 ${date}</span>` : ''}</span>` : ''}</li>`];
    });
    return records.length ? `<ul class="artist-live-songs" aria-label="平台返回的作品">${records.join('')}</ul>` : '';
  }

  function catalogMarkup(catalog) {
    const sourceId = label(catalog?.sourceId);
    if (!sourceId) return '';
    const source = Object.hasOwn(sourceNames, sourceId) ? sourceNames[sourceId] : sourceId;
    const status = Object.hasOwn(states, catalog.status) ? catalog.status : 'unavailable';
    const [statusLabel, timeLabel] = states[status];
    const stamp = timestamp(catalog.fetchedAt);
    const sourceLink = external(catalog.sourceUrl, '查看平台来源');
    const songs = songList(catalog.songs);
    return `<article class="artist-live-catalog">
      <header>
        <h3>${escape(source)}</h3>
        <span class="artist-live-status" data-status="${status}">${statusLabel}</span>
      </header>
      ${stamp || sourceLink ? `<p class="artist-live-source-meta">${stamp ? `<span>${timeLabel} ${stamp}</span>` : ''}${sourceLink}</p>` : ''}
      ${songs || `<p class="artist-live-note">${emptyMessages[status]}</p>`}
    </article>`;
  }

  function metricsMarkup(metrics) {
    if (!Array.isArray(metrics)) return '';
    const rows = metrics.flatMap(metric => {
      const name = label(metric?.metricName);
      const value = metric?.value;
      if (!name || (typeof value !== 'number' && !label(value)) || !Number.isFinite(Number(value))) return [];
      const providerId = label(metric.providerId);
      const provider = Object.hasOwn(metricSources, providerId) ? metricSources[providerId] : providerId;
      return [`<tr>
        <th scope="row">${escape(name)}</th>
        <td class="numeric">${escape(numberFormat.format(Number(value)))}${label(metric.unit) ? ` <span>${escape(metric.unit)}</span>` : ''}</td>
        <td>${timestamp(metric.observedAt) || '—'}</td>
        <td>${external(metric.sourceUrl, provider || '查看来源') || escape(provider) || '—'}</td>
      </tr>`];
    });
    if (!rows.length) return '';
    return `<section class="artist-live-metrics" aria-labelledby="artist-live-metrics-heading">
      <h3 id="artist-live-metrics-heading">授权指标</h3>
      <div class="artist-live-scroll" role="region" tabindex="0" aria-label="当前艺人授权指标">
        <table class="rank-table">
          <thead><tr><th scope="col">指标</th><th scope="col" class="numeric">数值</th><th scope="col">观测时间</th><th scope="col">来源</th></tr></thead>
          <tbody>${rows.join('')}</tbody>
        </table>
      </div>
    </section>`;
  }

  function render({ key, catalogs, loading, metrics, boardCount, boardTime, activityNote } = {}) {
    const entries = Array.isArray(catalogs) ? catalogs.map(catalogMarkup).filter(Boolean) : [];
    const boardStamp = timestamp(boardTime);
    const boardScope = Number.isSafeInteger(boardCount) && boardCount >= 0 ? `本站当前覆盖 ${boardCount} 份榜单` : '';
    const boardMeta = boardScope || boardStamp
      ? `<p>${boardScope ? `<span>${boardScope}</span>` : ''}${boardStamp ? `<span>榜单读取于 ${boardStamp}</span>` : ''}</p>` : '';
    const notes = label(activityNote);
    return `<section class="panel artist-live-panel" aria-labelledby="artist-live-heading">
      <header class="panel-head artist-live-head">
        <div><h2 id="artist-live-heading">作品与指标</h2></div>
        <button id="artist-refresh" class="button" type="button" data-action="artist-refresh" data-id="${escape(key)}"${loading ? ' disabled' : ''}>${loading ? '正在读取…' : '刷新艺人数据'}</button>
      </header>
      <div class="artist-live-scope">${boardMeta}${notes ? `<p>${escape(notes)}</p>` : ''}<p>累计播放量和粉丝数需平台授权。</p></div>
      ${loading ? '<p class="artist-live-note artist-live-loading" role="status">正在读取平台艺人数据…</p>' : ''}
      ${entries.length ? `<div class="artist-live-catalogs">${entries.join('')}</div>`
        : loading ? '' : '<p class="artist-live-note artist-live-loading">暂无可显示的平台查询结果。</p>'}
      ${metricsMarkup(metrics)}
    </section>`;
  }

  window.SHENGSHI_ARTIST_LIVE = { render };
})();
