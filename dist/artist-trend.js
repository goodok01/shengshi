(() => {
  'use strict';

  const dayMs = 86400000;
  const number = new Intl.NumberFormat('zh-CN');
  const compact = new Intl.NumberFormat('zh-CN', { notation: 'compact', maximumFractionDigits: 1 });
  const labels = { plays: '授权日播放量', rank: '原榜名次' };

  function escape(value) {
    return String(value ?? '').replace(/[&<>"']/g, character => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
    })[character]);
  }

  function sourceHref(value) {
    try {
      const url = new URL(value);
      return url.protocol === 'https:' && !url.username && !url.password ? url.href : '';
    } catch {
      return '';
    }
  }

  function dateTime(date) {
    if (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return NaN;
    const time = Date.parse(date);
    return Number.isFinite(time) && toDate(time) === date ? time : NaN;
  }

  function toDate(time) {
    return new Date(time).toISOString().slice(0, 10);
  }

  function prepareSeries(input) {
    const accepted = new Map();
    for (const item of Array.isArray(input) ? input : []) {
      if (!item || typeof item.id !== 'string' || !item.id || typeof item.label !== 'string' || !item.label ||
          !Object.hasOwn(labels, item.kind) || !Array.isArray(item.points) || accepted.has(item.id)) continue;
      const byDate = new Map();
      const conflicts = new Set();
      for (const point of item.points) {
        const time = dateTime(point?.date);
        const min = item.kind === 'rank' ? 1 : 0;
        if (!Number.isFinite(time) || !Number.isSafeInteger(point?.value) || point.value < min || conflicts.has(time)) continue;
        const prior = byDate.get(time);
        if (prior && prior.value !== point.value) {
          byDate.delete(time);
          conflicts.add(time);
        } else if (!prior) {
          byDate.set(time, { date: point.date, value: point.value, time, sourceUrl: sourceHref(point.sourceUrl ?? item.sourceUrl) });
        }
      }
      const points = [...byDate.values()].sort((a, b) => a.time - b.time);
      const cadenceDays = item.kind === 'plays' ? 1 :
        (Number.isInteger(item.cadenceDays) && item.cadenceDays > 0 ? item.cadenceDays : null);
      if (points.length) {
        accepted.set(item.id, { id: item.id, label: item.label, kind: item.kind, points, cadenceDays, dateBasis: item.dateBasis });
      }
    }
    return [...accepted.values()].sort((a, b) => Number(b.kind === 'plays') - Number(a.kind === 'plays'));
  }

  function prepareEvents(input) {
    return (Array.isArray(input) ? input : []).flatMap((event, index) => {
      const time = dateTime(event?.date);
      if (!Number.isFinite(time) || typeof event?.title !== 'string' || !event.title.trim()) return [];
      return [{
        id: event.id ?? String(index),
        title: event.title.trim(),
        date: event.date,
        type: typeof event.type === 'string' ? event.type.trim() : '',
        time,
        sourceUrl: sourceHref(event.sourceUrl),
      }];
    }).sort((a, b) => a.time - b.time);
  }

  function displayWindow(series, events, rangeDays) {
    const last = series.points.at(-1).time;
    const first = Math.max(series.points[0].time, last - (rangeDays - 1) * dayMs);
    const nearby = events.filter(event => event.time >= first - 7 * dayMs && event.time <= last + 7 * dayMs);
    let start = Math.min(first, nearby[0]?.time ?? first);
    let end = Math.max(last, nearby.at(-1)?.time ?? last);
    if (start === end) {
      start -= dayMs;
      end += dayMs;
    }
    return {
      start, end,
      points: series.points.filter(point => point.time >= first),
      events: nearby,
    };
  }

  function tickStep(value) {
    if (value <= 1) return 1;
    const magnitude = 10 ** Math.floor(Math.log10(value));
    const normalized = value / magnitude;
    return (normalized <= 1 ? 1 : normalized <= 2 ? 2 : normalized <= 5 ? 5 : 10) * magnitude;
  }

  function plotScale(kind, points) {
    const maxValue = points.reduce((previous, point) => Math.max(previous, point.value), 0);
    if (kind === 'rank') {
      const step = tickStep(maxValue / 4);
      const max = Math.max(4, Math.ceil(maxValue / step) * step);
      const ticks = [1];
      for (let rank = step === 1 ? 2 : step; rank <= max; rank += step) ticks.push(rank);
      return { y: rank => (rank - 1) / (max - 1) * 100, ticks };
    }
    const step = tickStep(maxValue / 4);
    const max = Math.max(step * 3, Math.ceil(maxValue / step) * step);
    const ticks = [];
    for (let value = max; value >= 0; value -= step) ticks.push(value);
    return { y: value => (1 - value / max) * 100, ticks };
  }

  function xTicks(start, end) {
    const days = Math.round((end - start) / dayMs);
    const intervals = Math.min(days, 4);
    return Array.from({ length: intervals + 1 }, (_, index) => start + Math.round(index * days / intervals) * dayMs);
  }

  function coords(value) {
    return Number(value.toFixed(3));
  }

  function shownValue(kind, value, short = false) {
    if (kind === 'rank') return '#' + number.format(value);
    return (short ? compact : number).format(value);
  }

  function markerGroups(events, x) {
    const byDate = new Map();
    for (const event of events) {
      const grouping = byDate.get(event.time);
      if (grouping) grouping.events.push(event);
      else byDate.set(event.time, { events: [event], x: coords(x(event.time)) });
    }
    const groups = [...byDate.values()];
    const lastX = [-100, -100, -100];
    for (const [index, group] of groups.entries()) {
      group.number = index + 1;
      group.lane = lastX.findIndex(position => group.x - position >= 10);
      if (group.lane >= 0) lastX[group.lane] = group.x;
    }
    return groups;
  }

  function eventLink(event, className, body, title) {
    const attributes = `class="${className}" data-artist-trend-event="${escape(event.id)}" title="${escape(title)}"`;
    return event.sourceUrl
      ? `<a ${attributes} href="${escape(event.sourceUrl)}" target="_blank" rel="noopener noreferrer">${body}</a>`
      : `<span ${attributes}>${body}</span>`;
  }

  function renderMarker(group) {
    const { events, x, lane, number } = group;
    if (lane < 0) return '';
    const visual = `<span aria-hidden="true">${number}</span><span class="artist-trend-sr">活动标记 ${number}，${escape(events[0].title)}</span>`;
    const marker = eventLink(events[0], 'artist-trend-marker', visual, events.map(event => event.title).join('、'));
    return `<div class="artist-trend-mark" style="--x:${x}%;--lane:${lane}">${marker}</div>`;
  }

  function renderPlot(series, view) {
    const x = time => (time - view.start) / (view.end - view.start) * 100;
    const scale = plotScale(series.kind, view.points);
    const points = view.points.map(point => ({ ...point, x: coords(x(point.time)), y: coords(scale.y(point.value)) }));
    const guides = scale.ticks.map(tick => {
      const y = coords(scale.y(tick));
      return `<div class="artist-trend-gridline" style="--y:${y}%"><span>${shownValue(series.kind, tick, true)}</span></div>`;
    }).join('');
    const lines = points.flatMap((point, i) => {
      const prior = points[i - 1];
      if (!prior || point.time - prior.time !== series.cadenceDays * dayMs) return [];
      const polygon = `polygon(${prior.x}% ${prior.y - .55}%,${point.x}% ${point.y - .55}%,${point.x}% ${point.y + .55}%,${prior.x}% ${prior.y + .55}%)`;
      return [`<div class="artist-trend-line" style="--shape:${polygon}"></div>`];
    }).join('');
    const dots = points.map(point =>
      `<span class="artist-trend-point" style="--x:${point.x}%;--y:${point.y}%" title="${point.date} · ${shownValue(series.kind, point.value)}"></span>`).join('');
    const eventGroups = markerGroups(view.events, x);
    const eventGuides = eventGroups.filter(group => group.lane >= 0).map(group =>
      `<span class="artist-trend-event-line" style="--x:${group.x}%"></span>`).join('');
    const ticks = xTicks(view.start, view.end).map(time => {
      const side = time === view.start ? ' is-first' : time === view.end ? ' is-last' : '';
      return `<time class="artist-trend-tick${side}" datetime="${toDate(time)}" style="--x:${coords(x(time))}%">${toDate(time).slice(5).replace('-', '/')}</time>`;
    }).join('');
    const dateRange = points.length > 1 ? `${points[0].date} 至 ${points.at(-1).date}` : points[0].date;
    const caption = `${view.points.length} 个有记录的日期 · ${dateRange}${series.dateBasis ? ' · ' + escape(series.dateBasis) : ''}`;
    return {
      plot: `<figure class="artist-trend-figure">
        <div class="artist-trend-area ${eventGroups.length ? 'has-events' : ''}">
          ${eventGroups.length ? `<div class="artist-trend-marks" aria-label="活动标记">${eventGroups.map(renderMarker).join('')}</div>` : ''}
          <div class="artist-trend-plot" aria-hidden="true">${guides}${eventGuides}${lines}${dots}</div>
          <div class="artist-trend-axis" aria-hidden="true">${ticks}</div>
        </div>
        <figcaption>${caption}${series.kind === 'rank' ? ' · 第 1 名在最上方' : ''}${points.length > 1 ? ' · 缺测区间留空' : ''}</figcaption>
      </figure>`,
      eventGroups,
    };
  }

  function renderTable(series, points) {
    return `<details class="artist-trend-details">
      <summary>查看趋势原始记录（${points.length}）</summary>
      <div class="artist-trend-table-scroll">
        <table class="rank-table artist-trend-table">
          <thead><tr><th scope="col">统计日期</th><th scope="col">${labels[series.kind]}</th><th scope="col">数据来源</th></tr></thead>
          <tbody>${[...points].reverse().map(point =>
            `<tr><td><time datetime="${point.date}">${point.date}</time></td><td>${shownValue(series.kind, point.value)}</td><td>
              ${point.sourceUrl ? `<a href="${escape(point.sourceUrl)}" rel="noopener noreferrer" target="_blank">查看来源</a>` : '—'}
            </td></tr>`).join('')}</tbody>
        </table>
      </div>
    </details>`;
  }

  function renderEvents(groups) {
    if (!groups.length) return '';
    return `<details class="artist-trend-details artist-trend-events">
      <summary>查看时间窗内活动（${groups.reduce((total, group) => total + group.events.length, 0)}）</summary>
      <ul>${groups.flatMap(group => group.events.map(event => {
        const body = `<time datetime="${event.date}">${event.date}</time>${event.type ? `<span class="artist-trend-event-type">${escape(event.type)}</span>` : ''}<span>${escape(event.title)}</span>`;
        return `<li>${group.lane >= 0 ? `<span class="artist-trend-event-number" aria-label="标记 ${group.number}">${group.number}</span>` : ''}
          ${eventLink(event, 'artist-trend-event-detail', body, event.title)}</li>`;
      })).join('')}</ul>
    </details>`;
  }

  function render({ series, events, selectedId = '', rangeDays = 90 } = {}) {
    const choices = prepareSeries(series);
    const selected = choices.find(item => item.id === selectedId) ?? choices[0];
    if (!selected) {
      return `<section class="panel artist-trend"><div class="artist-trend-heading"><h3>收听与榜单趋势</h3></div>
        <p class="artist-trend-empty" role="status">当前暂无授权日播放量或原榜名次观测。</p></section>`;
    }
    const wholeDays = Number.isInteger(rangeDays) ? Math.max(7, Math.min(rangeDays, 366)) : 90;
    const view = displayWindow(selected, prepareEvents(events), wholeDays);
    const { plot, eventGroups } = renderPlot(selected, view);
    const options = Object.entries(labels).map(([kind, label]) => {
      const group = choices.filter(item => item.kind === kind);
      if (!group.length) return '';
      return `<optgroup label="${label}">${group.map(item =>
        `<option value="${escape(item.id)}" ${item.id === selected.id ? 'selected' : ''}>${escape(item.label)}</option>`).join('')}</optgroup>`;
    }).join('');
    return `<section class="panel artist-trend" aria-label="${labels[selected.kind]}趋势">
      <div class="artist-trend-heading">
        <div><h3>${labels[selected.kind]}趋势</h3><p>${escape(selected.label)}</p></div>
        ${choices.length > 1 ? `<label class="artist-trend-select"><span>观测序列</span><select data-artist-trend-series>${options}</select></label>` : ''}
      </div>
      ${plot}
      ${renderEvents(eventGroups)}
      ${renderTable(selected, view.points)}
    </section>`;
  }

  window.SHENGSHI_ARTIST_TREND = { render };
})();
