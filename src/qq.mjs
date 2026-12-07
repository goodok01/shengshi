const toplistUrl = 'https://y.qq.com/n/ryqq_v2/toplist/';
const chartUrl = toplistUrl + '5';

export const qqSource = Object.freeze({
  id: 'qq',
  name: 'QQ 音乐',
  title: '内地榜',
  sourceUrl: chartUrl,
  feedUrl: chartUrl,
});

export const qqBoards = Object.freeze([
  { boardKey: 'qq-62', title: '飙升榜', category: '趋势', growthMetric: 'day-over-day', growthLabel: '完整播放日环比' },
  { boardKey: 'qq-4', title: '流行指数榜', category: '趋势', growthMetric: 'week-over-week', growthLabel: '完整播放周环比', periodLabel: '日更' },
  { boardKey: 'qq-27', title: '新歌榜', category: '新发行', periodLabel: '日榜' },
  { boardKey: 'qq-58', title: '说唱榜', category: '曲风' },
  {
    boardKey: 'qq-60', title: '抖音热歌榜', category: '趋势', periodLabel: '周四更新',
    scopeLabel: 'QQ 音乐抖音热歌榜',
    scopeNote: '参考公开市场信息选取抖音热门歌曲，按这些歌曲在 QQ 音乐内的播放热度排名。',
  },
].map(board => {
  const url = toplistUrl + board.boardKey.slice('qq-'.length);
  return Object.freeze({ ...qqSource, ...board, sourceUrl: url, feedUrl: url });
}));

export const qqUserAgent = 'Mozilla/5.0 (compatible; ShengshiMusicCharts/1.0)';

const ldScript = /<script\b[^>]*\btype\s*=\s*["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script\s*>/gi;
const songUrl = /^https:\/\/y\.qq\.com\/n\/ryqq_v2\/songDetail\/([a-zA-Z0-9]{14})$/;
const artistUrl = /^https:\/\/y\.qq\.com\/n\/ryqq_v2\/singer\/([a-zA-Z0-9]{14})$/;
const growthRow = /<div class="songlist__number(?: [^"]*)?">\s*(\d+)\s*<\/div>\s*<div class="songlist__rank">\s*<i class="icon_rank_popular"><\/i>\s*([+-]?\d+(?:\.\d+)?)%\s*<\/div>.{0,4000}?href="\/n\/ryqq_v2\/songDetail\/([a-zA-Z0-9]{14})"/gs;

function cleanText(value) {
  return typeof value === 'string' ? value.trim() : '';
}

function isoTimestamp(value) {
  const timestamp = Date.parse(cleanText(value));
  return Number.isFinite(timestamp) ? new Date(timestamp).toISOString() : null;
}

function isoDate(value) {
  const date = cleanText(value);
  return /^\d{4}-\d{2}-\d{2}$/.test(date) && isoTimestamp(date)?.slice(0, 10) === date ? date : null;
}

function findChart(html, chartUrl) {
  for (const [, source] of html.matchAll(ldScript)) {
    let data;
    try {
      data = JSON.parse(source);
    } catch {
      continue;
    }
    const graph = Array.isArray(data?.['@graph']) ? data['@graph'] : [data];
    const chart = graph.find((node) => node?.['@type'] === 'ItemList' && node.url === chartUrl);
    if (chart) return chart;
  }
  return null;
}

export function parseQQ(html, fetchedAt, source = qqSource) {
  const chart = typeof html === 'string' ? findChart(html, source.sourceUrl) : null;
  const sourceDate = isoDate(chart?.dateModified);
  const fetchedAtIso = isoTimestamp(fetchedAt);
  const rows = chart?.itemListElement;
  if (chart?.name !== source.title || !Array.isArray(rows) || !rows.length || !sourceDate || !fetchedAtIso) {
    throw new Error(`QQ 音乐${source.title}结构化数据无效`);
  }

  const ids = new Set();
  const growthByRank = source.growthMetric
    ? new Map(Array.from(html.matchAll(growthRow), ([, rank, value, id]) => [Number(rank), { id, value: Number(value) }]))
    : new Map();
  const tracks = [...rows].sort((a, b) => a?.position - b?.position).map((row, index) => {
    const song = row?.item;
    const rank = index + 1;
    const title = cleanText(song?.name);
    const url = cleanText(song?.url);
    const id = url.match(songUrl)?.[1];
    if (row?.position !== rank || song?.['@type'] !== 'MusicRecording' || !title || !id || ids.has(id)) {
      throw new Error(`QQ 音乐${source.title}第 ${rank} 名的曲目信息无效`);
    }
    ids.add(id);

    const credits = Array.isArray(song.byArtist) ? song.byArtist : [song.byArtist];
    const artists = credits.map((credit) => {
      const name = cleanText(credit?.name);
      const url = cleanText(credit?.url);
      const id = url.match(artistUrl)?.[1];
      if (!name || !id) throw new Error(`QQ 音乐${source.title}第 ${rank} 名的艺人信息无效`);
      return { id, name, url };
    });
    const primaryArtist = artists[0];
    if (!primaryArtist) throw new Error(`QQ 音乐${source.title}第 ${rank} 名缺少艺人署名`);
    const growth = growthByRank.get(rank);

    return {
      id,
      rank,
      title,
      artist: artists.map(({ name }) => name).join(' / '),
      artistId: primaryArtist.id,
      artistUrl: primaryArtist.url,
      artists,
      releaseDate: isoDate(song.datePublished),
      url,
      genre: cleanText(song.genre) || null,
      ...(growth?.id === id && Number.isFinite(growth.value) ? { growthPct: growth.value } : {}),
    };
  });

  const { id, name, title, sourceUrl, boardKey, category, periodLabel, scopeLabel, scopeNote, growthMetric, growthLabel } = source;
  const updatedAt = isoTimestamp(`${sourceDate}T00:00:00+08:00`);
  const board = { id, name, title, sourceUrl, sourceDate, updatedAt, fetchedAt: fetchedAtIso, tracks };
  if (boardKey) {
    const count = chart.numberOfItems;
    const totalTracks = Number.isSafeInteger(count) && count >= tracks.length ? count : null;
    return {
      ...board, boardKey, category, totalTracks,
      ...(periodLabel ? { periodLabel } : {}),
      ...(scopeLabel ? { scopeLabel, scopeNote } : {}),
      ...(growthMetric ? { growthMetric, growthLabel } : {}),
    };
  }
  return board;
}
