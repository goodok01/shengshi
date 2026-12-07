const ttlDays = 180;
const dayMs = 86_400_000;
const shanghaiOffsetMs = 8 * 60 * 60 * 1000;
const providerId = {
  apple: /^[1-9]\d{0,15}$/,
  qq: /^[A-Za-z0-9]{14}$/,
};
const providerArtist = /^(apple-[1-9]\d{0,15}|qq-[A-Za-z0-9]{14})$/;
const boardHosts = {
  apple: ['music.apple.com', 'rss.marketingtools.apple.com'],
  qq: ['y.qq.com'],
};

const upsert = `
  INSERT INTO chart_observations (
    board_key, period, source_id, title, source_url, source_date, fetched_at, growth_label, positions_json
  ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  ON CONFLICT (board_key, period) DO UPDATE SET
    source_id = excluded.source_id,
    title = excluded.title,
    source_url = excluded.source_url,
    source_date = excluded.source_date,
    fetched_at = excluded.fetched_at,
    growth_label = excluded.growth_label,
    positions_json = excluded.positions_json
  WHERE excluded.fetched_at > chart_observations.fetched_at
`;

const query = `
  WITH matches AS (
    SELECT DISTINCT board_key, period
    FROM chart_observation_artists
    WHERE artist_key IN (SELECT value FROM json_each(?))
  )
  SELECT value.board_key, value.period, value.source_id, value.title, value.source_url,
    value.source_date, value.fetched_at, value.growth_label, value.positions_json
  FROM matches
  JOIN chart_observations AS value USING (board_key, period)
  ORDER BY value.period DESC, value.fetched_at DESC, value.board_key
  LIMIT ?
`;

function cleanText(value) {
  return typeof value === 'string' && value.trim() ? value.trim() : null;
}

function officialUrl(value, hosts) {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && hosts.includes(url.hostname) && !url.port && !url.username && !url.password
      ? url.href : null;
  } catch {
    return null;
  }
}

function isoTimestamp(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}T/.test(value)) return null;
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) ? new Date(parsed).toISOString() : null;
}

function isoDay(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  return isoTimestamp(value + 'T00:00:00Z')?.slice(0, 10) === value ? value : null;
}

function shanghaiDay(timestamp) {
  return new Date(timestamp + shanghaiOffsetMs).toISOString().slice(0, 10);
}

function platformId(sourceId, value) {
  const id = typeof value === 'string' ? value : Number.isSafeInteger(value) ? String(value) : null;
  return id && providerId[sourceId].test(id) ? id : null;
}

function position(sourceId, track) {
  if (!track) return null;
  const id = platformId(sourceId, track.id);
  const title = cleanText(track.title);
  const url = officialUrl(track.url, [boardHosts[sourceId][0]]);
  if (!id || !title || !url || !Number.isSafeInteger(track.rank) || track.rank < 1) return null;

  const credits = Array.isArray(track.artists) && track.artists.length ? track.artists : [{ id: track.artistId }];
  const artistKeys = [...new Set(credits.map(credit => platformId(sourceId, credit?.id))
    .filter(Boolean).map(creditId => sourceId + '-' + creditId))];
  return {
    id, title, artist: cleanText(track.artist), url, rank: track.rank, artistKeys,
    ...(Number.isFinite(track.growthPct) ? { growthPct: track.growthPct } : {}),
  };
}

function observation(board) {
  if (!board || board.status !== 'live' || !Array.isArray(board.tracks)) return null;
  const sourceId = board.id;
  if (!Object.hasOwn(boardHosts, sourceId)) return null;
  const boardKey = board.boardKey ?? sourceId;
  const validBoardKey = sourceId === 'apple' ? boardKey === 'apple' : /^qq(?:-\d+)?$/.test(boardKey);
  const fetchedAt = isoTimestamp(board.fetchedAt);
  const sourceDate = isoDay(board.sourceDate);
  const period = sourceId === 'qq' ? sourceDate : fetchedAt && shanghaiDay(Date.parse(fetchedAt));
  const title = cleanText(board.title);
  const sourceUrl = officialUrl(board.sourceUrl, boardHosts[sourceId]);
  if (!validBoardKey || !period || !fetchedAt || !title || !sourceUrl) return null;

  const tracks = [...new Map(board.tracks.map(track => position(sourceId, track)).filter(Boolean)
    .map(track => [track.id, track])).values()].sort((a, b) => a.rank - b.rank);
  if (!tracks.length) return null;
  return { boardKey, period, sourceId, title, sourceUrl, sourceDate, fetchedAt, growthLabel: cleanText(board.growthLabel), tracks };
}

export async function saveChartObservations(db, { sources = [], boards = [] } = {}) {
  if (!db) return 0;
  const boundary = shanghaiDay(Date.now() - (ttlDays - 1) * dayMs);
  const observations = [...sources, ...boards].map(observation).filter(board => board && board.period >= boundary);
  if (!observations.length) return 0;

  const writes = observations.map(board => db.prepare(upsert).bind(
    board.boardKey, board.period, board.sourceId, board.title, board.sourceUrl, board.sourceDate,
    board.fetchedAt, board.growthLabel, JSON.stringify(board.tracks),
  ));
  const prune = db.prepare('DELETE FROM chart_observations WHERE period < ?').bind(boundary);
  const results = await db.batch([...writes, prune]);
  return results.slice(0, writes.length).reduce((sum, entry) => sum + (entry.meta?.changes ?? 0), 0);
}

export async function readArtistChartHistory(db, keys, { limit = 60 } = {}) {
  const verified = [...new Set((Array.isArray(keys) ? keys : [])
    .filter(key => typeof key === 'string' && providerArtist.test(key)))];
  if (!db || !verified.length) return [];

  const bounded = Number.isSafeInteger(limit) ? Math.max(1, Math.min(120, limit)) : 60;
  const requested = new Set(verified);
  const { results } = await db.prepare(query).bind(JSON.stringify(verified), bounded).all();
  return results.map(row => ({
    boardKey: row.board_key, sourceId: row.source_id, title: row.title, sourceUrl: row.source_url,
    period: row.period, sourceDate: row.source_date, fetchedAt: row.fetched_at, growthLabel: row.growth_label,
    tracks: JSON.parse(row.positions_json).filter(track => track.artistKeys.some(key => requested.has(key))),
  }));
}
