(() => {
  'use strict';

  const dayMs = 86_400_000;
  const shanghaiOffsetMs = 8 * 60 * 60 * 1000;
  const providerKey = /^(apple-[1-9]\d{0,15}|qq-[A-Za-z0-9]{14})$/;
  const eventTypes = new Set(['appearance', 'performance', 'endorsement', 'social', 'press', 'music-release']);
  const confirmedEvents = new Set(['aired', 'held', 'disclosed', 'published', 'posted', 'released', 'confirmed', 'completed']);
  const scheduledEvents = new Set(['announced', 'scheduled', 'cancelled']);
  const markets = new Set(['mainland', 'overseas', 'global']);
  const sourceStatuses = new Set(['live', 'cache', 'snapshot', 'empty', 'missing', 'unavailable']);
  const browserSources = new Map([['douyin', '抖音指数'], ['wechat', '微信指数'], ['weibo', '微博指数']]);
  const nativeMusic = new Map([
    ['complete_plays_daily', { days: 1, unit: '次' }],
    ['complete_plays_7d', { days: 7, unit: '次' }],
    ['complete_plays_30d', { days: 30, unit: '次', field: 'completePlays30d' }],
    ['listeners_7d', { days: 7, unit: '人', field: 'latestListeners7d' }],
    ['listeners_30d', { days: 30, unit: '人', field: 'latestListeners30d' }],
    ['top_track_share_30d', { days: 30, unit: '%', field: 'topTrackShare30d' }],
    ['new_release_share_30d', { days: 30, unit: '%', field: 'newReleaseShare30d' }],
    ['returning_listeners_30d', { days: 30, unit: '人', field: 'returningListeners30d' }],
    ['paid_buyers_30d', { days: 30, unit: '人', field: 'paidBuyers30d' }],
  ]);
  const byName = new Intl.Collator('zh-CN', { sensitivity: 'base', numeric: true });

  function list(value) {
    return Array.isArray(value) ? value : [];
  }

  function text(value) {
    return typeof value === 'string' ? value.trim() : '';
  }

  function timestamp(value) {
    if (typeof value === 'string' && !text(value)) return null;
    const millis = typeof value === 'number' ? value : value != null ? Date.parse(value) : NaN;
    return Number.isFinite(millis) && Math.abs(millis) <= 8.64e15 ? millis : null;
  }

  function day(value) {
    const millis = timestamp(value);
    if (millis === null) return null;
    if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
      return new Date(millis).toISOString().slice(0, 10) === value ? value : null;
    }
    return new Date(millis + shanghaiOffsetMs).toISOString().slice(0, 10);
  }

  function nameKey(value) {
    return text(value).normalize('NFKD').toLocaleLowerCase('zh-CN').replace(/[\p{M}\p{P}\s]/gu, '');
  }

  function rangeFor(period, now) {
    const end = day(now) ?? day(Date.now());
    const requested = /^\d{1,4}d?$/i.test(String(period)) ? Number.parseInt(period, 10) : NaN;
    const periodDays = period === 'all' ? null : requested > 0 ? requested : 30;
    const endTime = Date.parse(end);
    const start = periodDays === null ? null : new Date(endTime - (periodDays - 1) * dayMs).toISOString().slice(0, 10);
    const upcomingEnd = new Date(endTime + (periodDays ?? 90) * dayMs).toISOString().slice(0, 10);
    return { asOfDate: end, periodDays, dateRange: { start, end }, upcomingEnd };
  }

  function within(date, range) {
    return Boolean(date && date <= range.end && (!range.start || date >= range.start));
  }

  function evidenceLink(value) {
    try {
      const url = new URL(value);
      return url.protocol === 'https:' && !url.username && !url.password;
    } catch {
      return false;
    }
  }

  function linkedScope(artist, workspace) {
    const fromProfiles = list(artist?.profiles).map(profile => profile?.key);
    const fromCatalogues = list(workspace?.catalogs).map(profile => profile?.key);
    const keys = new Set([artist?.key, ...fromProfiles, ...fromCatalogues].filter(key => typeof key === 'string' && key));
    const platforms = new Set([...keys].filter(key => providerKey.test(key)).map(key => key.split('-')[0]));
    return { keys, platforms };
  }

  function matchedCredit(track, sourceId, keys) {
    if (Array.isArray(track.artistKeys)) return track.artistKeys.some(key => keys.has(key));
    const credits = list(track.artists);
    const ids = credits.length ? credits.map(credit => credit?.id) : [track.artistId];
    return ids.some(id => id != null && keys.has(sourceId + '-' + id));
  }

  function chartGroup(board, scope, range, fromHistory = false) {
    const sourceId = text(board?.sourceId ?? board?.id);
    const boardKey = text(board?.boardKey ?? board?.id);
    if (!scope.platforms.has(sourceId) || !boardKey || !Array.isArray(board.tracks)) return null;
    const fetchedAt = timestamp(board.fetchedAt);
    const sourceDate = day(board.sourceDate);
    const period = fromHistory ? day(board.period) : sourceId === 'qq' ? sourceDate : day(board.fetchedAt);
    if (fetchedAt === null || !within(period, range)) return null;
    const tracks = new Map();
    for (const track of board.tracks) {
      if (track?.id == null || !text(track.title) || !Number.isSafeInteger(track.rank) || track.rank < 1 ||
          !matchedCredit(track, sourceId, scope.keys)) continue;
      const previous = tracks.get(String(track.id));
      if (!previous || previous.rank > track.rank) tracks.set(String(track.id), track);
    }
    return {
      boardKey, sourceId, title: text(board.title), sourceUrl: board.sourceUrl ?? null,
      period, sourceDate, fetchedAt: new Date(fetchedAt).toISOString(),
      status: fromHistory ? 'observed' : text(board.status) || 'observed',
      growthLabel: board.growthLabel ?? null, tracks: [...tracks.values()].sort((a, b) => a.rank - b.rank),
      ...(Number.isSafeInteger(board.cadenceDays) && board.cadenceDays > 0 ? { cadenceDays: board.cadenceDays } : {}),
    };
  }

  function rankSeries(observations) {
    const groups = new Map();
    for (const row of observations) {
      const key = JSON.stringify(['rank', row.sourceId, row.boardKey, row.track.id]);
      if (!groups.has(key)) {
        groups.set(key, {
          id: key, kind: 'rank', label: row.title + ' · ' + row.track.title,
          ...(row.cadenceDays ? { cadenceDays: row.cadenceDays } : {}), points: [],
        });
      }
      groups.get(key).points.push({ date: row.period, value: row.track.rank, sourceUrl: row.sourceUrl, observedAt: row.fetchedAt });
    }
    return [...groups.values()].map(series => ({ ...series, points: series.points.reverse() }));
  }

  function chartSummary(boards, saved, scope, range) {
    const configured = list(boards).filter(board => board && text(board.boardKey ?? board.id));
    const boardIds = new Set(configured.map(board => text(board.boardKey ?? board.id)));
    const eligible = new Set(configured.filter(board => scope.platforms.has(text(board.sourceId ?? board.id)))
      .map(board => text(board.boardKey ?? board.id)));
    const merged = new Map();
    const captured = list(saved).map(board => chartGroup(board, scope, range, true)).filter(Boolean);
    const current = configured.map(board => chartGroup(board, scope, range)).filter(Boolean);
    for (const group of [...captured, ...current]) {
      const key = JSON.stringify([group.sourceId, group.boardKey, group.period]);
      const previous = merged.get(key);
      if (!previous || group.fetchedAt >= previous.fetchedAt) merged.set(key, group);
    }
    const covered = new Set([...merged.values()].filter(group => eligible.has(group.boardKey)).map(group => group.boardKey));
    const history = [...merged.values()].filter(group => group.tracks.length).sort((a, b) =>
      b.period.localeCompare(a.period) || b.fetchedAt.localeCompare(a.fetchedAt) || byName.compare(a.title, b.title));
    const observations = history.flatMap(({ tracks, ...group }) => tracks.map(track => ({ ...group, track })));
    const bestByBoard = new Map();
    for (const row of observations) {
      const key = JSON.stringify([row.sourceId, row.boardKey]);
      const previous = bestByBoard.get(key);
      if (!previous || row.track.rank < previous.track.rank) bestByBoard.set(key, row);
    }
    const tracks = new Set(observations.map(row => JSON.stringify([row.sourceId, String(row.track.id)])));
    const observed = covered.size > 0 || observations.length > 0;
    return {
      observations, history, series: rankSeries(observations),
      best: [...bestByBoard.values()].sort((a, b) => a.track.rank - b.track.rank),
      rankedCount: observed ? observations.length : null,
      trackCount: observed ? tracks.size : null,
      availableBoards: covered.size, totalBoards: boardIds.size, eligibleBoards: eligible.size, eligibleBoardKeys: [...eligible],
    };
  }

  function catalogueSummary(workspace) {
    return list(workspace?.catalogs).filter(catalogue => text(catalogue?.sourceId)).map(catalogue => {
      const songs = new Map();
      for (const [index, song] of list(catalogue.songs).entries()) {
        if (!text(song?.title)) continue;
        const key = song.id != null ? 'id:' + song.id : text(song.url) ? 'url:' + song.url : 'record:' + index;
        if (!songs.has(key)) songs.set(key, song);
      }
      const status = sourceStatuses.has(catalogue.status) ? catalogue.status : 'unavailable';
      const hasResponse = songs.size > 0 || status === 'empty' ||
        (['live', 'cache', 'snapshot'].includes(status) && Array.isArray(catalogue.songs));
      return { ...catalogue, status, songs: [...songs.values()], songCount: hasResponse ? songs.size : null };
    });
  }

  function eventDate(record) {
    for (const [field, basis] of [
      ['date', 'source'], ['eventDate', 'event'], ['airDate', 'air'], ['releaseDate', 'release'],
      ['postDate', 'post'], ['publishedAt', 'publication'], ['announcedAt', 'announcement'],
    ]) {
      const date = day(record[field]);
      if (date) return { date, dateBasis: text(record.dateBasis) || basis };
    }
    return { date: null, dateBasis: null };
  }

  function eventOccurrence(record, date, asOfDate, dateBasis) {
    if (record.status === 'cancelled') return 'cancelled';
    if (date > asOfDate) return 'scheduled';
    if (dateBasis !== 'announcement' && confirmedEvents.has(record.status)) return 'confirmed';
    return 'unverified';
  }

  function exposureCounts(rows, known) {
    const base = known ? 0 : null;
    const byType = Object.fromEntries([...eventTypes].map(type => [type, base]));
    const confirmedByType = { ...byType };
    const counts = { total: known ? rows.length : null, confirmed: base, scheduled: base, unverified: base, cancelled: base, byType, confirmedByType };
    for (const row of rows) {
      counts[row.occurrence]++;
      byType[row.type]++;
      if (row.occurrence === 'confirmed') confirmedByType[row.type]++;
    }
    return counts;
  }

  function exposureTimeline(events, end, known) {
    const [year, month, date] = end.split('-').map(Number);
    const priorMonthSize = new Date(Date.UTC(year - 1, month, 0)).getUTCDate();
    const start = new Date(Date.UTC(year - 1, month - 1, Math.min(date, priorMonthSize) + 1)).toISOString().slice(0, 10);
    const rows = events.filter(row => row.date <= end && (row.dateEnd ?? row.date) >= start && evidenceLink(row.sourceUrl));
    const byMonth = new Map();
    for (const row of rows) {
      const month = (row.date < start ? start : row.date).slice(0, 7);
      if (!byMonth.has(month)) byMonth.set(month, []);
      byMonth.get(month).push(row);
    }

    const months = [];
    const years = new Map();
    const firstMonth = new Date(start.slice(0, 7) + '-01');
    const cursor = new Date(end.slice(0, 7) + '-01');
    while (cursor >= firstMonth) {
      const month = cursor.toISOString().slice(0, 7);
      const year = month.slice(0, 4);
      const rawStart = month + '-01';
      const rawEnd = new Date(Date.UTC(cursor.getUTCFullYear(), cursor.getUTCMonth() + 1, 0)).toISOString().slice(0, 10);
      const rows = byMonth.get(month) ?? [];
      const entry = {
        month, year, start: rawStart < start ? start : rawStart, end: rawEnd > end ? end : rawEnd,
        rows, counts: exposureCounts(rows, known),
      };
      months.push(entry);
      if (!years.has(year)) years.set(year, []);
      years.get(year).push(entry);
      cursor.setUTCMonth(cursor.getUTCMonth() - 1);
    }
    return {
      dateRange: { start, end }, months, rows,
      years: [...years].map(([year, months]) => ({ year, months, counts: exposureCounts(months.flatMap(month => month.rows), known) })),
      counts: exposureCounts(rows, known), availability: known ? rows.length ? 'available' : 'empty' : 'unavailable',
    };
  }

  function eventSummary(evidence, keys, range, upcomingEnd) {
    const source = Array.isArray(evidence) ? evidence : evidence?.activities;
    const unique = new Map();
    const archiveCutoff = new Date(Date.parse(range.end) - 89 * dayMs).toISOString().slice(0, 10);
    for (const record of list(source)) {
      if (!record || !eventTypes.has(record.type) || !text(record.title) ||
          !keys.has(text(record.artistKey)) || !evidenceLink(record.sourceUrl)) continue;
      const { date, dateBasis } = eventDate(record);
      const dateEnd = day(record.dateEnd) ?? date;
      if (!date || date > upcomingEnd || dateEnd < date) continue;
      if (date > range.end && !scheduledEvents.has(record.status)) continue;
      const identity = JSON.stringify([record.type, date, dateEnd, text(record.title), record.sourceUrl ?? null]);
      const occurrence = eventOccurrence(record, date, range.end, dateBasis);
      const previous = unique.get(identity);
      if (!previous || (previous.occurrence === 'unverified' && occurrence !== 'unverified')) {
        const market = markets.has(record.market) ? record.market : null;
        unique.set(identity, { ...record, date, dateBasis, dateEnd: dateEnd !== date ? dateEnd : null, occurrence, market });
      }
    }
    const mostRecentFirst = (a, b) => b.date.localeCompare(a.date) || byName.compare(a.title, b.title);
    const all = [...unique.values()].sort(mostRecentFirst);
    const rows = all.filter(row => row.date <= range.end && (!range.start || (row.dateEnd ?? row.date) >= range.start)).sort(mostRecentFirst);
    const archive = range.start ? all.filter(row => (row.dateEnd ?? row.date) < archiveCutoff).sort(mostRecentFirst) : [];
    const upcoming = all.filter(row => row.date > range.end).sort((a, b) => a.date.localeCompare(b.date) || byName.compare(a.title, b.title));
    const known = Array.isArray(source);
    const counts = Object.fromEntries([...eventTypes].map(type => [type, known ? 0 : null]));
    counts.total = known ? rows.length : null;
    for (const row of rows) counts[row.type]++;
    const timeline = rows => exposureTimeline(rows, range.end, known);
    const exposureByMarket = {
      world: timeline(all.filter(row => row.market !== null)),
      mainland: timeline(all.filter(row => row.market === 'mainland')),
      overseas: timeline(all.filter(row => row.market === 'overseas')),
      global: timeline(all.filter(row => row.market === 'global')),
      unclassified: timeline(all.filter(row => row.market === null)),
    };
    return { rows, upcoming, archive, counts, last: rows[0] ?? null, exposure: timeline(all), exposureByMarket };
  }

  function metricSummary(metrics, workspace, keys, range) {
    const rows = new Map();
    for (const row of list(workspace?.observations).filter(row => ['wikimedia', 'listenbrainz'].includes(row?.providerId))) {
      if (!row || !Number.isFinite(row.value) || !text(row.metricName) ||
          (row.entityKey && !keys.has(row.entityKey))) continue;
      const end = timestamp(row.windowEnd);
      const endDate = nativeMusic.has(row.metricCode) && end !== null ? day(end - 1) : day(row.windowEnd);
      const date = row.providerId === 'wikimedia' ? day(row.date) : endDate ?? day(row.observedAt) ?? day(row.date) ?? day(row.windowStart);
      if (!within(date, range)) continue;
      const market = row.providerId === 'listenbrainz' ? 'global' : markets.has(row.market) ? row.market : null;
      const origin = row.providerId === 'listenbrainz' ? 'community' : row.providerId === 'wikimedia' ? 'public'
        : row.origin ?? 'authorized';
      const identity = row.id || JSON.stringify([
        row.providerId, row.metricCode || row.metricName, row.unit, row.sourceUrl, row.platform, row.dimension, market,
        row.observedAt, row.windowStart, row.windowEnd, date,
      ]);
      const previous = rows.get(identity);
      if (!previous || (timestamp(row.observedAt) ?? 0) > (timestamp(previous.observedAt) ?? 0)) {
        rows.set(identity, { ...row, date, market, origin });
      }
    }
    return [...rows.values()].sort((a, b) => b.date.localeCompare(a.date) ||
      (timestamp(b.observedAt) ?? 0) - (timestamp(a.observedAt) ?? 0) || byName.compare(a.metricName, b.metricName));
  }

  function nativeMusicWindow(row, keys) {
    const metric = nativeMusic.get(row.metricCode);
    if (!metric || row.origin !== 'authorized' || row.market !== 'mainland' || row.dimension !== 'music' ||
        !keys.has(row.entityKey) || !text(row.providerId) || !text(row.platform) || !evidenceLink(row.sourceUrl) ||
        row.unit !== metric.unit || row.value < 0 || (metric.unit === '%' ? row.value > 100 : !Number.isSafeInteger(row.value))) return false;
    const start = timestamp(row.windowStart);
    const end = timestamp(row.windowEnd);
    const observed = timestamp(row.observedAt);
    if (start === null || end === null || observed === null || observed < end || end - start !== metric.days * dayMs ||
        (start + shanghaiOffsetMs) % dayMs !== 0) return false;
    return true;
  }

  function rollingPlays(daily) {
    const windows = [];
    for (let index = 6; index < daily.length; index++) {
      const first = daily[index - 6];
      const last = daily[index];
      if (timestamp(last.windowEnd) - timestamp(first.windowStart) !== 7 * dayMs) continue;
      const days = daily.slice(index - 6, index + 1);
      const value = days.reduce((sum, row) => sum + row.value, 0);
      if (!Number.isSafeInteger(value)) continue;
      windows.push({
        ...last, id: undefined, value, metricCode: 'complete_plays_7d', metricName: '7 日完整播放次数',
        windowStart: first.windowStart, observedAt: days.map(row => row.observedAt).sort().at(-1),
        derived: true, sourceUrls: [...new Set(days.map(row => row.sourceUrl))],
      });
    }
    return windows;
  }

  function summarizeNativePlatform(rows, range) {
    const ordered = [...rows].sort((a, b) => a.date.localeCompare(b.date));
    const current = ordered.filter(row => within(row.date, range));
    if (!current.length) return null;
    const { providerId, platform, entityKey } = current[0];
    const kpis = { providerId, platform, entityKey };
    for (const [code, { field }] of nativeMusic) {
      if (field) kpis[field] = current.findLast(row => row.metricCode === code) ?? null;
    }
    const daily = ordered.filter(row => row.metricCode === 'complete_plays_daily');
    const native = ordered.filter(row => row.metricCode === 'complete_plays_7d');
    const derived = rollingPlays(daily);
    const nativeLatest = native.findLast(row => within(row.date, range));
    const derivedLatest = derived.findLast(row => within(row.date, range));
    const latest = !nativeLatest || (derivedLatest && derivedLatest.date > nativeLatest.date) ? derivedLatest : nativeLatest;
    const comparable = latest ? (latest.derived ? derived : native) : [];
    const previous = latest ? comparable.find(row => timestamp(row.windowEnd) === timestamp(latest.windowStart)) : null;
    const delta = latest && previous ? latest.value - previous.value : null;
    return {
      ...kpis, completePlays7d: latest ?? null, previousCompletePlays7d: previous ?? null,
      completePlays7dDelta: delta, completePlays7dDeltaPct: delta !== null && previous.value > 0 ? delta / previous.value * 100 : null,
    };
  }

  function coreMusicSummary(metrics, keys, range) {
    const revisions = new Map();
    for (const row of metrics) {
      if (!nativeMusicWindow(row, keys)) continue;
      const identity = JSON.stringify([row.providerId, row.platform, row.entityKey, row.metricCode, row.unit, timestamp(row.windowStart)]);
      const previous = revisions.get(identity);
      if (!previous || timestamp(previous.observedAt) < timestamp(row.observedAt)) revisions.set(identity, row);
    }
    const byPlatform = new Map();
    for (const row of revisions.values()) {
      const identity = JSON.stringify([row.providerId, row.platform, row.entityKey]);
      if (!byPlatform.has(identity)) byPlatform.set(identity, []);
      byPlatform.get(identity).push(row);
    }
    const observations = [...revisions.values()].filter(row => within(row.date, range));
    const platforms = [...byPlatform.values()].map(rows => summarizeNativePlatform(rows, range)).filter(Boolean);
    const series = [...byPlatform].flatMap(([identity, rows]) => {
      const points = rows.filter(row => row.metricCode === 'complete_plays_daily' && within(row.date, range))
        .sort((a, b) => a.date.localeCompare(b.date))
        .map(row => ({ date: row.date, value: row.value, sourceUrl: row.sourceUrl, observedAt: row.observedAt, unit: row.unit }));
      return points.length ? [{ id: 'plays:' + identity, label: rows[0].platform + ' · 完整播放次数', kind: 'plays', cadenceDays: 1, points }] : [];
    });
    return { observations, series, platforms, availability: observations.length ? 'available' : 'unavailable' };
  }

  function build({ artist, workspace, boards, evidence, metrics, socialRecords, period, now } = {}) {
    const { asOfDate, periodDays, dateRange, upcomingEnd } = rangeFor(period, now);
    const scope = linkedScope(artist, workspace);
    const charts = chartSummary(boards, workspace?.history, scope, dateRange);
    const catalogues = catalogueSummary(workspace);
    const events = eventSummary(evidence, scope.keys, dateRange, upcomingEnd);
    const allMetrics = metricSummary(metrics, workspace, scope.keys, { start: null, end: dateRange.end });
    const authorised = allMetrics.filter(row => within(row.date, dateRange));
    const coreMusic = coreMusicSummary(allMetrics, scope.keys, dateRange);
    const imported = [];
    const attention = [...imported, ...authorised.filter(row => row.market === 'mainland' && row.dimension === 'social')]
      .sort((a, b) => b.date.localeCompare(a.date));
    const domesticMetrics = authorised.filter(row => row.market === 'mainland' && row.dimension !== 'social');
    const publicPageviews = authorised.filter(row => row.providerId === 'wikimedia' && row.market === 'global');
    const overseasMetrics = authorised.filter(row => row.providerId !== 'wikimedia' && (row.market === 'overseas' || row.market === 'global'));
    const knownBoardTimes = list(boards).map(board => timestamp(board?.fetchedAt)).filter(value => value !== null);
    const latestBoardAt = knownBoardTimes.length ? new Date(Math.max(...knownBoardTimes)).toISOString() : null;
    const coverage = {
      latestBoardAt, linkedPlatforms: [...scope.platforms],
      liveBoards: list(boards).filter(board => board?.status === 'live' && timestamp(board.fetchedAt) !== null).length,
      snapshotBoards: list(boards).filter(board => board?.status === 'snapshot' && timestamp(board.fetchedAt) !== null).length,
      history: Array.isArray(workspace?.history) ? (workspace.history.length ? 'available' : 'empty') : 'unavailable',
      catalogues: catalogues.some(row => row.songCount !== null) ? 'available'
        : workspace?.loading ? 'loading' : catalogues.length ? 'unavailable' : 'unlinked',
      metrics: authorised.length ? 'available' : 'empty',
      evidence: events.counts.total === null ? 'unavailable' : events.rows.length ? 'available' : 'empty',
      attention: attention.length ? 'available' : 'empty',
      unclassifiedMetrics: authorised.filter(row => !row.market),
    };
    return {
      asOfDate, periodDays, dateRange, charts, catalogues, events, coreMusic,
      exposureTimeline: events.exposure, exposureByMarket: events.exposureByMarket,
      domesticMetrics, attention, overseasMetrics, publicPageviews, coverage,
    };
  }

  window.SHENGSHI_ARTIST_OVERVIEW = { build };
})();
