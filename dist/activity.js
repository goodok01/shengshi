(() => {
  'use strict';

  const types = {
    appearance: '节目露出',
    performance: '现场演出',
    endorsement: '代言广告',
    social: '社交动态',
    press: '媒体报道',
    'music-release': '音乐发行',
  };
  const statuses = {
    aired: '已播出',
    held: '已举行',
    announced: '已公告',
    scheduled: '已排期',
    cancelled: '已取消',
    disclosed: '已披露',
  };
  const artistKeyPattern = /^[A-Za-z0-9][A-Za-z0-9_-]{0,79}$/;
  const artistRouteKeyPattern = /^(?:apple-[1-9]\d{0,15}|qq-[A-Za-z0-9]{14}|roster-[a-f0-9]{16}|musicbrainz-[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}|apple-global-[a-z]{2}-[1-9]\d{0,15})$/;
  const defaultFilters = { query: '', type: 'all', start: '', end: '', order: 'desc' };
  let filters = { ...defaultFilters };
  let view = 'details';
  let ranking = { column: 'total', order: 'desc' };
  let visibleSeeds = [];
  const boundRoots = new WeakSet();

  function clean(value) {
    return typeof value === 'string' ? value.trim() : '';
  }

  function text(value) {
    const entities = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
    return String(value ?? '').replace(/[&<>"']/g, character => entities[character]);
  }

  function validDate(value) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
    const parsed = new Date(value);
    return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
  }

  function sourceLink(value) {
    try {
      const url = new URL(value);
      return url.protocol === 'https:' && !url.username && !url.password ? url.href : null;
    } catch {
      return null;
    }
  }

  function enumValue(value, labels) {
    const supplied = clean(value);
    if (Object.hasOwn(labels, supplied)) return supplied;
    return Object.keys(labels).find(key => labels[key] === supplied) || '';
  }

  function normalize(item, origin) {
    if (!item || typeof item !== 'object') return null;
    const artistKey = clean(item.artistKey);
    const artistName = clean(item.artistName);
    const type = enumValue(item.type, types);
    const date = clean(item.date);
    const title = clean(item.title);
    const context = clean(item.context);
    const sourceName = clean(item.sourceName);
    const sourceUrl = sourceLink(item.sourceUrl);
    const dateEnd = clean(item.dateEnd);
    const status = enumValue(item.status, statuses);
    const market = ['mainland', 'overseas', 'global'].includes(item.market) ? item.market : null;

    if (!artistName || !type || !validDate(date) || !title || !sourceName || !sourceUrl ||
        (artistKey && !artistKeyPattern.test(artistKey)) ||
        (dateEnd && (!validDate(dateEnd) || dateEnd < date)) ||
        (clean(item.status) && !status) ||
        artistName.length > 80 || title.length > 240 || context.length > 400 ||
        sourceName.length > 100 || sourceUrl.length > 2500) return null;

    const references = Array.isArray(item.references) ? item.references.slice(0, 5).flatMap(reference => {
      const url = sourceLink(reference?.url);
      const name = clean(reference?.name);
      return url && name && url !== sourceUrl ? [{ url, name }] : [];
    }) : [];
    const sourceOrigin = origin === 'public' && item.providerId ? 'provider' : origin;
    return { artistKey, artistName, type, date, title, context, sourceName, sourceUrl, dateEnd, status, market, origin: sourceOrigin, references };
  }

  function recordIdentity(record) {
    return [record.artistKey || record.artistName, record.type, record.date, record.title, record.sourceUrl].join('\u001f');
  }

  function uniqueRecords(records) {
    const deduped = new Map();
    for (const record of records) {
      const key = recordIdentity(record);
      if (!deduped.has(key)) deduped.set(key, record);
    }
    return [...deduped.values()];
  }

  function collected(records) {
    const seeds = Array.isArray(records) ? records : records?.activities;
    const publicRecords = Array.isArray(seeds) ? seeds.map(item => normalize(item, 'public')).filter(Boolean) : [];
    return uniqueRecords(publicRecords);
  }

  function categories(records) {
    const counts = Object.fromEntries(Object.keys(types).map(type => [type, 0]));
    counts.total = records.length;
    for (const record of records) counts[record.type]++;
    return counts;
  }

  function counts(records) {
    return categories(collected(records));
  }

  function selectionOptions(values, current) {
    return Object.entries(values).map(([value, label]) =>
      `<option value="${text(value)}"${value === current ? ' selected' : ''}>${text(label)}</option>`).join('');
  }

  function normalSearch(value) {
    return value.normalize('NFKC').toLocaleLowerCase('zh-CN');
  }

  function artistLabel({ artistKey, artistName }) {
    return artistRouteKeyPattern.test(artistKey)
      ? `<a class="text-button" href="#/artist/${text(artistKey)}">${text(artistName)}</a>`
      : text(artistName);
  }

  function recordList(records) {
    return `<ul class="activity-list">${records.map(item => {
      const end = item.dateEnd && item.dateEnd !== item.date
        ? ` <span aria-label="至">至</span> <time datetime="${item.dateEnd}">${item.dateEnd}</time>` : '';
      return `<li class="activity-record">
        <div class="activity-record-date"><time datetime="${item.date}">${item.date}</time>${end}</div>
        <div class="activity-record-content">
          <div class="activity-labels">
            <span class="activity-type activity-type--${item.type}">${types[item.type]}</span>
            ${item.status ? `<span class="activity-status">${statuses[item.status]}</span>` : ''}
          </div>
          <strong>${text(item.title)}</strong>
          <div class="activity-record-meta">${artistLabel(item)}${item.context ? ' · ' + text(item.context) : ''}</div>
        </div>
        <div class="activity-record-source">
          <a class="text-button" href="${text(item.sourceUrl)}" target="_blank" rel="noopener noreferrer">${text(item.sourceName)}</a>
          <span>${'公开来源'}</span>
          ${item.references.map(reference => `<a class="text-button" href="${text(reference.url)}" target="_blank" rel="noopener noreferrer">${text(reference.name)}</a>`).join('')}
        </div>
      </li>`;
    }).join('')}</ul>`;
  }

  function sorted(records, order) {
    return records.slice().sort((a, b) => (order === 'asc' ? a.date.localeCompare(b.date) : b.date.localeCompare(a.date)) ||
      a.artistName.localeCompare(b.artistName, 'zh-CN') || a.title.localeCompare(b.title, 'zh-CN'));
  }

  function matches(records) {
    const query = normalSearch(filters.query.trim());
    return sorted(records.filter(record =>
      (filters.type === 'all' || record.type === filters.type) &&
      (!filters.start || (record.dateEnd || record.date) >= filters.start) &&
      (!filters.end || record.date <= filters.end) &&
      (!query || [record.artistName, record.artistKey, record.title, record.context, record.sourceName]
        .some(value => normalSearch(value).includes(query)))),
      filters.order);
  }

  function summary(records) {
    const tally = categories(records);
    return `<dl class="activity-summary" aria-label="记录条数">
      ${Object.keys(types).map(key => `<div><dt>${types[key]}</dt><dd>${tally[key]}</dd></div>`).join('')}
    </dl>`;
  }

  const rankingColumns = { ...types, total: '记录总数' };

  function artistRanking(records) {
    const artists = new Map();
    for (const record of records) {
      const identity = record.artistKey ? 'key:' + record.artistKey : 'name:' + normalSearch(record.artistName);
      if (!artists.has(identity)) {
        artists.set(identity, { identity, artistKey: record.artistKey, artistName: record.artistName, ...categories([]) });
      }
      const artist = artists.get(identity);
      artist[record.type]++;
      artist.total++;
    }
    const rows = [...artists.values()].sort((a, b) => {
      const difference = a[ranking.column] - b[ranking.column];
      return (ranking.order === 'asc' ? difference : -difference) ||
        a.artistName.localeCompare(b.artistName, 'zh-CN') || a.identity.localeCompare(b.identity);
    });
    const headers = Object.entries(rankingColumns).map(([key, label]) => {
      const active = ranking.column === key;
      const direction = ranking.order === 'asc';
      return `<th scope="col" class="numeric"${active ? ` aria-sort="${direction ? 'ascending' : 'descending'}"` : ''}>
        <button type="button" class="sort-button" data-activity-sort="${key}">${key === 'endorsement' ? '品牌合作' : label}
        <span aria-hidden="true">${active ? direction ? '↑' : '↓' : '↕'}</span></button></th>`;
    }).join('');
    return `<div class="activity-ranking" tabindex="0" role="region" aria-label="艺人已收录记录榜">
      <table class="rank-table">
        <thead><tr><th scope="col">艺人</th>${headers}</tr></thead>
        <tbody>${rows.map(artist => `<tr><th scope="row">${artistLabel(artist)}</th>${Object.keys(rankingColumns).map(key =>
          `<td class="numeric">${artist[key]}</td>`).join('')}</tr>`).join('')}</tbody>
      </table>
    </div>`;
  }

  function results(records) {
    const reverseDates = filters.start && filters.end && filters.start > filters.end;
    const shown = reverseDates ? [] : matches(records);
    return `${summary(shown)}<p class="activity-match-count" role="status">${reverseDates ? '开始日期需早于或等于结束日期。' : `符合条件 ${shown.length} 条`}</p>
      ${shown.length ? (view === 'ranking' ? artistRanking(shown) : recordList(shown)) : `<p class="activity-empty">${records.length ? '没有符合当前条件的记录。' : '活动记录将在收录公开来源后展示。'}</p>`}`;
  }

  function render(records) {
    visibleSeeds = records;
    return `<section class="panel activity-panel" aria-labelledby="activity-heading">
      <header class="panel-head activity-head">
        <div><h2 id="activity-heading">艺人活动记录</h2><p>看节目、演出、品牌、社交、媒体和发行的已收录记录。</p></div>
      </header>
      <div class="activity-filters">
        <label><span>活动或艺人</span><input type="search" data-activity-filter="query" value="${text(filters.query)}" placeholder="输入艺人或活动名"></label>
        <label><span>记录类型</span><select data-activity-filter="type">${selectionOptions({ all: '全部类型', ...types }, filters.type)}</select></label>
        <label><span>开始日期</span><input type="date" data-activity-filter="start" value="${text(filters.start)}"></label>
        <label><span>结束日期</span><input type="date" data-activity-filter="end" value="${text(filters.end)}"></label>
        <label class="activity-detail-order"><span>明细日期排序</span><select data-activity-filter="order">${selectionOptions({ desc: '最新在前', asc: '最早在前' }, filters.order)}</select></label>
        <button class="text-button activity-reset" type="button" data-activity-reset>清空筛选</button>
      </div>
      <div class="activity-view" role="group" aria-label="活动呈现方式">
        <button class="button" type="button" data-activity-view="details" aria-pressed="${view === 'details'}">记录明细</button>
        <button class="button" type="button" data-activity-view="ranking" aria-pressed="${view === 'ranking'}">艺人记录榜</button>
        <p>计数仅包括当前筛选下的已收录记录。</p>
      </div>
      <div data-activity-results>${results(collected(records))}</div>
      <p class="activity-footnote">每项活动可通过来源链接核查。</p>
    </section>`;
  }

  function recordsFor(records, key) {
    const keys = new Set(Array.isArray(key) ? key : [key]);
    return collected(records).filter(record => keys.has(record.artistKey));
  }

  function forArtist(records, key) {
    if (!key) return '';
    const found = sorted(recordsFor(records, key), 'desc');
    return `<section class="panel activity-panel activity-profile" aria-labelledby="activity-profile-heading">
      <header class="panel-head"><div><h2 id="activity-profile-heading">艺人活动</h2><p>已收录的公开记录。</p></div>
        <a class="text-button" href="#/activity">活动记录</a>
      </header>
      ${summary(found)}
      ${found.length ? recordList(found) : '<p class="activity-empty">暂无已收录的活动记录。</p>'}
    </section>`;
  }

  function refresh(root) {
    const pane = root.querySelector('[data-activity-results]');
    if (pane) pane.innerHTML = results(collected(visibleSeeds));
  }

  function bind(root) {
    if (!root || boundRoots.has(root)) return;
    boundRoots.add(root);

    function updateFilter(event) {
      const control = event.target;
      const key = control.dataset.activityFilter;
      if (Object.hasOwn(defaultFilters, key)) {
        filters[key] = control.value;
        refresh(root);
      }
    }

    root.addEventListener('input', updateFilter);
    root.addEventListener('change', updateFilter);
    root.addEventListener('click', event => {

      const viewButton = event.target.closest('[data-activity-view]');
      if (viewButton) {
        view = viewButton.dataset.activityView;
        for (const button of root.querySelectorAll('[data-activity-view]')) {
          button.setAttribute('aria-pressed', String(button.dataset.activityView === view));
        }
        refresh(root);
        return;
      }

      const sortButton = event.target.closest('[data-activity-sort]');
      if (sortButton) {
        const column = sortButton.dataset.activitySort;
        ranking = { column, order: column === ranking.column && ranking.order === 'desc' ? 'asc' : 'desc' };
        refresh(root);
        root.querySelector(`[data-activity-sort="${column}"]`)?.focus();
        return;
      }

      if (!event.target.closest('[data-activity-reset]')) return;
      filters = { ...defaultFilters };
      for (const control of root.querySelectorAll('[data-activity-filter]')) {
        control.value = filters[control.dataset.activityFilter];
      }
      refresh(root);
    });
  }

  window.SHENGSHI_ACTIVITY = { render, forArtist, recordsFor, bind, counts };
})();
