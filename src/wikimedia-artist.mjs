import pages from '../data/wikimedia-artist-pages.json' with { type: 'json' };
import saved from '../data/wikimedia-artist-snapshot.json' with { type: 'json' };

const pageviewsApi = 'https://wikimedia.org/api/rest_v1/metrics/pageviews/per-article/zh.wikipedia.org/all-access/user/';
const userAgent = 'ShengshiMusicCharts/1.0 (https://liuhe.ng/see; Chinese Wikipedia article pageviews)';
const day = 86_400_000;
const freshFor = 4 * 60 * 60 * 1000;
const retryAfterFailure = 10 * 60 * 1000;
const maxStaleAge = 7 * day;
const cache = new Map();
const inFlight = new Map();

const metric = Object.freeze({
  providerId: 'wikimedia',
  metricCode: 'article_pageviews',
  metricName: '中文维基百科词条日浏览量',
  unit: '次',
  market: 'global',
  dimension: 'social',
  platform: '中文维基百科',
});

function datePart(time) {
  return new Date(time).toISOString().slice(0, 10);
}

function apiDate(time) {
  return datePart(time).replaceAll('-', '') + '00';
}

function parseDate(timestamp) {
  if (typeof timestamp !== 'string' || !/^\d{8}00$/.test(timestamp)) return null;
  const date = `${timestamp.slice(0, 4)}-${timestamp.slice(4, 6)}-${timestamp.slice(6, 8)}`;
  const time = Date.parse(date);
  return Number.isFinite(time) && datePart(time) === date ? time : null;
}

async function dailyObservations({ article }) {
  const end = Math.floor(Date.now() / day) * day - day;
  // Include three earlier days so a delayed latest date can still yield a 90-day window.
  const start = end - 92 * day;
  const articlePath = article.replaceAll(' ', '_');
  const sourceUrl = `${pageviewsApi}${encodeURIComponent(articlePath)}/daily/${apiDate(start)}/${apiDate(end)}`;
  const response = await fetch(sourceUrl, {
    headers: { accept: 'application/json', 'user-agent': userAgent, 'api-user-agent': userAgent },
    redirect: 'error',
    signal: AbortSignal.timeout(6000),
  });
  if (response.status === 404) return [];
  if (!response.ok) throw new Error(`Wikimedia Analytics returned HTTP ${response.status}`);
  const { items } = await response.json();
  if (!Array.isArray(items)) throw new Error('Wikimedia Analytics returned invalid pageviews');

  const viewsByDay = new Map();
  for (const item of items) {
    if (item?.project !== 'zh.wikipedia' || item.article !== articlePath || item.granularity !== 'daily' ||
        item.access !== 'all-access' || item.agent !== 'user' || !Number.isSafeInteger(item.views) || item.views < 0) continue;
    const time = parseDate(item.timestamp);
    if (time === null || time < start || time > end) continue;
    if (viewsByDay.has(time) && viewsByDay.get(time) !== item.views) throw new Error('Wikimedia Analytics returned conflicting daily values');
    viewsByDay.set(time, item.views);
  }
  if (items.length && !viewsByDay.size) throw new Error('Wikimedia Analytics did not identify the expected article and date range');
  if (!viewsByDay.size) return [];

  const dates = [...viewsByDay.keys()].sort((first, second) => first - second);
  const firstDay = dates.at(-1) - 89 * day;
  const sourceFetchedAt = new Date().toISOString();
  return dates.filter(time => time >= firstDay).map(time => ({
    ...metric,
    value: viewsByDay.get(time),
    date: datePart(time),
    observedAt: new Date(time).toISOString(),
    sourceUrl, sourceStatus: 'live', sourceFetchedAt,
  }));
}

export function hasWikimediaArtist(name) {
  return typeof name === 'string' && Object.hasOwn(pages, name);
}

export async function loadWikimediaArtistObservations(name) {
  if (!hasWikimediaArtist(name)) return [];
  const page = pages[name];
  const snapshot = saved.artists[name];
  const stored = () => (snapshot?.days ?? []).map(([date, value]) => ({
    ...metric, date, value, observedAt: date + 'T00:00:00.000Z',
    sourceUrl: snapshot.sourceUrl, sourceStatus: 'snapshot', sourceFetchedAt: saved.savedAt,
  }));
  const previous = cache.get(page.qid);
  if (previous && Date.now() < previous.expiresAt) return previous.rows.length ? previous.rows : stored();
  if (inFlight.has(page.qid)) return inFlight.get(page.qid);

  const pending = dailyObservations(page).then(rows => {
    const now = Date.now();
    cache.set(page.qid, { rows, fetchedAt: now, expiresAt: now + (rows.length ? freshFor : retryAfterFailure) });
    return rows.length ? rows : stored();
  }).catch(() => {
    const now = Date.now();
    const valid = previous && now - previous.fetchedAt < maxStaleAge ? previous : { rows: [], fetchedAt: now };
    const rows = valid.rows.map(row => ({ ...row, sourceStatus: 'snapshot' }));
    cache.set(page.qid, { ...valid, rows, expiresAt: now + retryAfterFailure });
    return rows.length ? rows : stored();
  }).finally(() => inFlight.delete(page.qid));
  inFlight.set(page.qid, pending);
  return pending;
}
