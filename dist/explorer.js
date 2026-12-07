(() => {
  'use strict';

  const dayMs = 86_400_000;
  const shanghaiOffsetMs = 8 * 60 * 60 * 1000;
  const byName = new Intl.Collator('zh-CN', { sensitivity: 'base', numeric: true });
  const qqGrowthPeriods = new Map([
    ['qq-4', { growthMetric: 'week-over-week', growthLabel: '完整播放周环比' }],
    ['qq-62', { growthMetric: 'day-over-day', growthLabel: '完整播放日环比' }],
  ]);

  function searchText(value) {
    return typeof value === 'string' ? value.normalize('NFKC').trim().toLocaleLowerCase('zh-CN') : '';
  }

  function suppliedText(value) {
    return typeof value === 'string' && value.trim() ? value.trim() : null;
  }

  function platformKey(sourceId, id) {
    return id == null || id === '' ? null : sourceId + '-' + id;
  }

  function validDate(value) {
    if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
    const time = Date.parse(value);
    return Number.isFinite(time) && new Date(time).toISOString().slice(0, 10) === value ? value : null;
  }

  function matchesRelease(date, release, asOfDay) {
    if (release === 'unknown') return !date;
    const days = release === '30d' ? 30 : release === '365d' ? 365 : 0;
    if (!days) return true;
    const day = date ? Date.parse(date) : NaN;
    return day <= asOfDay && day >= asOfDay - (days - 1) * dayMs;
  }

  function trackGenres(track) {
    const tags = Array.isArray(track.genres) ? track.genres : [];
    return [...new Set([...tags, track.genre].map(tag => suppliedText(typeof tag === 'string' ? tag : tag?.name)).filter(Boolean))];
  }

  function trackCredits(track) {
    return Array.isArray(track.artists) && track.artists.length
      ? track.artists
      : [{ id: track.artistId, name: track.artist, url: track.artistUrl }];
  }

  function record(entry, occurrence, trackKey, releaseDate) {
    entry.bestRank = Math.min(entry.bestRank, occurrence.rank);
    entry.occurrences.push(occurrence);
    entry.boards.add(occurrence.boardKey);
    entry.tracks.add(trackKey);
    if (releaseDate && (!entry.releaseDate || releaseDate > entry.releaseDate)) entry.releaseDate = releaseDate;
  }

  function createRow(rows, base) {
    if (!rows.has(base.key)) {
      rows.set(base.key, {
        ...base,
        bestRank: Infinity,
        releaseDate: null,
        boards: new Set(),
        tracks: new Set(),
        occurrences: [],
      });
    }
    return rows.get(base.key);
  }

  function finishRow({ boards, tracks, occurrences, genreTags, ...row }) {
    occurrences.sort((a, b) => a.rank - b.rank || byName.compare(a.boardKey, b.boardKey));
    const genres = genreTags ? [...genreTags] : null;
    const growths = genres ? occurrences.filter(item => Number.isFinite(item.growthPct)) : [];
    const firstGrowth = growths[0];
    const growthIsUnambiguous = firstGrowth && growths.every(item =>
      item.growthMetric === firstGrowth.growthMetric && item.growthPct === firstGrowth.growthPct);
    return {
      ...row,
      boardCount: boards.size,
      trackCount: tracks.size,
      occurrences,
      ...(genres ? { genres, genre: genres.join('、') || null } : {}),
      ...(growths.length ? { growths } : {}),
      ...(growthIsUnambiguous ? {
        growthPct: firstGrowth.growthPct,
        growthMetric: firstGrowth.growthMetric,
        growthLabel: firstGrowth.growthLabel,
      } : {}),
    };
  }

  function sortRows(rows, sort, order) {
    const direction = order === 'desc' ? -1 : 1;
    const comparators = {
      rank: (a, b) => a.bestRank - b.bestRank,
      coverage: (a, b) => a.boardCount - b.boardCount,
      tracks: (a, b) => a.trackCount - b.trackCount,
      release: (a, b) => (a.releaseDate || '').localeCompare(b.releaseDate || ''),
      name: (a, b) => byName.compare(a.title, b.title),
    };
    const compare = Object.hasOwn(comparators, sort) ? comparators[sort] : comparators.rank;
    return rows.sort((a, b) => {
      if (sort === 'release' && Boolean(a.releaseDate) !== Boolean(b.releaseDate)) return a.releaseDate ? -1 : 1;
      return direction * compare(a, b) || a.bestRank - b.bestRank || byName.compare(a.title, b.title) || a.key.localeCompare(b.key);
    });
  }

  function buildExplorer(boards, filters) {
    const {
      view = 'songs', query = '', platform = 'all', board = 'all', genre = 'all',
      release = 'all', sort = 'rank', order = 'asc',
    } = filters ?? {};
    const term = searchText(query);
    const validBoards = (Array.isArray(boards) ? boards : []).filter(item => item?.id && Array.isArray(item.tracks));
    const filteredBoards = validBoards.filter(item =>
      (platform === 'all' || platform === item.id) && (board === 'all' || board === (item.boardKey ?? item.id)));
    const latest = validBoards.reduce((time, item) => {
      const fetched = Date.parse(item.fetchedAt);
      return Number.isFinite(fetched) ? Math.max(time, fetched) : time;
    }, -Infinity);
    const asOfDay = Math.floor((latest + shanghaiOffsetMs) / dayMs) * dayMs;
    const genres = new Set();
    const songs = new Map();
    const artists = new Map();

    for (const item of filteredBoards) {
      const sourceId = item.id;
      const boardKey = item.boardKey ?? sourceId;
      const growthPeriod = sourceId === 'qq' ? qqGrowthPeriods.get(boardKey) : null;
      for (const track of item.tracks) {
        if (!track) continue;
        const trackTitle = suppliedText(track.title);
        const trackKey = platformKey(sourceId, track.id);
        if (!trackKey || !trackTitle || !Number.isSafeInteger(track.rank) || track.rank < 1) continue;
        const tags = trackGenres(track);
        tags.forEach(tag => genres.add(tag));
        if (genre !== 'all' && (genre === 'unknown' ? tags.length : !tags.includes(genre))) continue;
        const releaseDate = validDate(track.releaseDate);
        if (!matchesRelease(releaseDate, release, asOfDay)) continue;

        const credits = trackCredits(track).filter(credit => suppliedText(credit?.name));
        const artistName = suppliedText(track.artist) ?? (credits.map(credit => credit.name).join(' / ') || null);
        const matchesCredit = credit => searchText(credit.name).includes(term);
        const matchedCredits = view === 'artists' && term ? credits.filter(matchesCredit) : credits;
        if (view === 'artists' && !matchedCredits.some(credit => platformKey(sourceId, credit.id))) continue;
        if (view !== 'artists' && term && !searchText(trackTitle).includes(term) &&
            !searchText(artistName).includes(term) && !credits.some(matchesCredit)) continue;

        const occurrence = { boardKey, title: item.title, rank: track.rank, sourceUrl: item.sourceUrl };
        if (growthPeriod && Number.isFinite(track.growthPct) &&
            (item.growthMetric == null || item.growthMetric === growthPeriod.growthMetric)) {
          Object.assign(occurrence, growthPeriod, { growthPct: track.growthPct });
        }
        const song = createRow(songs, {
          key: trackKey, id: track.id, title: trackTitle, artist: artistName, sourceId, url: track.url,
        });
        song.genreTags ??= new Set();
        tags.forEach(tag => song.genreTags.add(tag));
        if (!song.artist && artistName) song.artist = artistName;
        if (!song.url && track.url) song.url = track.url;
        record(song, occurrence, trackKey, releaseDate);

        for (const credit of matchedCredits) {
          const key = platformKey(sourceId, credit.id);
          const title = suppliedText(credit.name);
          if (!key || !title) continue;
          const artist = createRow(artists, { key, id: credit.id, title, sourceId, url: credit.url });
          if (!artist.url && credit.url) artist.url = credit.url;
          record(artist, { ...occurrence, trackId: track.id, trackTitle }, trackKey, releaseDate);
        }
      }
    }

    const rows = [...(view === 'artists' ? artists : songs).values()].map(finishRow);
    return {
      rows: sortRows(rows, sort, order),
      genres: [...genres].sort(byName.compare),
      filteredBoards,
      trackCount: songs.size,
      artistCount: artists.size,
    };
  }

  window.SHENGSHI_EXPLORER = { buildExplorer };
})();
