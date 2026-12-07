export const appleSource = Object.freeze({
  id: 'apple',
  name: 'Apple Music',
  title: '中国内地热门歌曲',
  sourceUrl: 'https://music.apple.com/cn/new/top-charts/songs',
  feedUrl: 'https://rss.marketingtools.apple.com/api/v2/cn/music/most-played/50/songs.json',
});

function cleanText(value) {
  return typeof value === 'string' ? value.trim() : '';
}

function appleId(value) {
  const id = Number.isSafeInteger(value) ? String(value) : cleanText(value);
  return /^[1-9]\d*$/.test(id) ? id : null;
}

function appleMusicUrl(value) {
  const match = cleanText(value).match(/^https:\/\/music\.apple\.com\/cn\/\S+$/);
  return match?.[0] ?? null;
}

function isoTimestamp(value) {
  const timestamp = Date.parse(cleanText(value));
  return Number.isFinite(timestamp) ? new Date(timestamp).toISOString() : null;
}

function isoDate(value) {
  const date = cleanText(value);
  return /^\d{4}-\d{2}-\d{2}$/.test(date) && isoTimestamp(date)?.slice(0, 10) === date ? date : null;
}

export function parseApple(raw, fetchedAt) {
  const feed = raw?.feed;
  const updatedAt = isoTimestamp(feed?.updated);
  const fetchedAtIso = isoTimestamp(fetchedAt);
  if (feed?.country !== 'cn' || !Array.isArray(feed.results) || !feed.results.length || !updatedAt || !fetchedAtIso) {
    throw new Error('Apple Music 中国内地榜单数据格式无效');
  }

  const ids = new Set();
  const tracks = feed.results.map((song, index) => {
    const id = appleId(song?.id);
    const rank = index + 1;
    const title = cleanText(song?.name);
    const artist = cleanText(song?.artistName);
    const url = appleMusicUrl(song?.url);
    if (!id || ids.has(id) || !title || !artist || !url) {
      throw new Error(`Apple Music 榜单第 ${rank} 名的曲目信息无效`);
    }
    ids.add(id);

    const genres = Array.isArray(song.genres)
      ? [...new Set(song.genres.filter(item => appleId(item?.genreId) !== '34').map(item => cleanText(item?.name)).filter(Boolean))]
      : [];
    return {
      id,
      rank,
      title,
      artist,
      artistId: appleId(song.artistId),
      artistUrl: appleMusicUrl(song.artistUrl),
      releaseDate: isoDate(song.releaseDate),
      url,
      genre: genres[0] ?? null,
      genres,
    };
  });

  const { id, name, title, sourceUrl } = appleSource;
  return { id, name, title, sourceUrl, updatedAt, fetchedAt: fetchedAtIso, tracks };
}
