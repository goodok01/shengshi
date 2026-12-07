export const tvScheduleAttribution = Object.freeze({
  name: 'TVmaze',
  url: 'https://www.tvmaze.com/',
  documentationUrl: 'https://www.tvmaze.com/api#webstreaming-schedule',
  license: 'CC BY-SA 4.0',
  licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0/',
  changes: '筛选中国内地流媒体排期，并整理字段。',
});

const endpoint = 'https://api.tvmaze.com/schedule/web';
const dayMs = 24 * 60 * 60_000;
const chinaOffset = 8 * 60 * 60_000;
const ttl = 60 * 60_000;
const retryMs = 60_000;
const maxBytes = 1024 * 1024;
const maxRows = 250;
const memory = new Map();
const channels = new Map([
  ['Tencent QQ', { label: '腾讯视频', hosts: ['v.qq.com'] }],
  ['Youku', { label: '优酷', hosts: ['v.youku.com', 'www.youku.com', 'youku.com'] }],
  ['Mango TV', { label: '芒果TV', hosts: ['www.mgtv.com', 'mgtv.com'] }],
  ['Migu Video', { label: '咪咕视频', hosts: ['www.miguvideo.com', 'miguvideo.com'] }],
  ['Bilibili', { label: '哔哩哔哩', hosts: ['www.bilibili.com', 'bilibili.com'] }],
  ['iQIYI', { label: '爱奇艺', hosts: ['www.iqiyi.com', 'iqiyi.com'] }],
]);

function chinaDate(now) {
  return new Date(now + chinaOffset).toISOString().slice(0, 10);
}

function cleanText(value, max) {
  const text = typeof value === 'string' ? value.trim() : '';
  return text && text.length <= max && !/[\u0000-\u001f\u007f]/.test(text) ? text : '';
}

function httpsUrl(value) {
  try {
    const url = new URL(cleanText(value, 2500));
    return url.protocol === 'https:' && !url.username && !url.password && !url.port ? url : null;
  } catch {
    return null;
  }
}

function showLink(show, channel, knownChannel) {
  const url = httpsUrl(show.officialSite);
  if (!url) return null;
  const channelHost = httpsUrl(channel.officialSite)?.hostname;
  const allowed = knownChannel ? knownChannel.hosts.includes(url.hostname) : channelHost === url.hostname;
  return allowed ? url.href : null;
}

function normalizeEpisode(row, date) {
  const show = row?._embedded?.show;
  const channel = show?.webChannel;
  const name = cleanText(channel?.name, 100);
  const title = cleanText(show?.name, 240);
  const episodeId = row?.id;
  if (channel?.country?.code !== 'CN' || row.airdate !== date || !name || !title ||
      !Number.isSafeInteger(episodeId) || episodeId < 1) return null;

  const knownChannel = channels.get(name);
  const tvmazeLink = httpsUrl(row.url);
  const source = `https://www.tvmaze.com/episodes/${episodeId}`;
  const sourceUrl = tvmazeLink?.origin === 'https://www.tvmaze.com' && tvmazeLink.pathname.startsWith(`/episodes/${episodeId}/`)
    ? tvmazeLink.href : source;
  const episodeTitle = cleanText(row.name, 240).replace(/^Episode ([1-9]\d*)$/, '第 $1 集');
  const timestamp = typeof row.airstamp === 'string' ? Date.parse(row.airstamp) : NaN;
  return {
    id: `tvmaze-${episodeId}`,
    title,
    ...(episodeTitle ? { episodeTitle } : {}),
    date,
    scheduledAt: Number.isFinite(timestamp) ? new Date(timestamp).toISOString() : null,
    channel: knownChannel?.label ?? name,
    region: 'CN',
    sourceUrl,
    officialUrl: showLink(show, channel, knownChannel),
  };
}

async function responseJson(response) {
  const type = response.headers.get('content-type')?.split(';')[0].trim().toLowerCase();
  if (!response.ok || type !== 'application/json' || !response.body || Number(response.headers.get('content-length')) > maxBytes) {
    await response.body?.cancel().catch(() => {});
    throw new Error('TVmaze schedule unavailable');
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder('utf-8', { fatal: true });
  let bytes = 0;
  let body = '';
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) return JSON.parse(body + decoder.decode());
      bytes += value.byteLength;
      if (bytes > maxBytes) throw new Error('TVmaze response exceeds permitted size');
      body += decoder.decode(value, { stream: true });
    }
  } catch (error) {
    await reader.cancel().catch(() => {});
    throw error;
  } finally {
    reader.releaseLock();
  }
}

function remembered(entry, now) {
  const old = entry?.data;
  if (!old || now - old.fetchedAt > dayMs) return { status: 'unavailable', data: null };
  return { status: now - old.fetchedAt < ttl ? 'live' : 'stale', data: old };
}

async function daySchedule(date, { context, origin }, now) {
  const existing = memory.get(date);
  const old = remembered(existing, now);
  if (old.status === 'live' || (existing && (existing.pending || now - existing.failedAt < retryMs))) return old;

  const cache = globalThis.caches?.default;
  const cacheKey = cache && origin ? new Request(new URL(`/internal/tvmaze-schedule/${date}`, origin)) : null;
  const entry = existing ?? { data: null, failedAt: 0 };
  entry.pending = true;
  memory.set(date, entry);

  try {
    if (cacheKey) {
      try {
        const cached = await cache.match(cacheKey);
        if (cached) {
          const record = await cached.json();
          if (Number.isFinite(record.fetchedAt) && now - record.fetchedAt < ttl && Array.isArray(record.programs)) {
            entry.data = record;
            return { status: 'live', data: record };
          }
        }
      } catch {
        // The public source can still be read when the edge cache is unavailable.
      }
    }

    const url = new URL(endpoint);
    url.search = new URLSearchParams({ country: 'CN', date }).toString();
    const response = await fetch(url, {
      headers: { accept: 'application/json', 'user-agent': 'ShengshiMusicCharts/1.0 (CN program schedule)' },
      redirect: 'manual',
      signal: AbortSignal.timeout(6000),
    });
    const rows = await responseJson(response);
    if (!Array.isArray(rows) || rows.length > maxRows) throw new Error('Unexpected TVmaze schedule response');
    const programs = rows.map(row => normalizeEpisode(row, date)).filter(Boolean);
    if (rows.length && !programs.length) throw new Error('TVmaze schedule contains no valid CN rows');
    const data = { fetchedAt: Date.now(), programs };
    entry.data = data;
    if (cacheKey && typeof context?.waitUntil === 'function') {
      const stored = Response.json(data, { headers: { 'cache-control': `public, max-age=${ttl / 1000}` } });
      context.waitUntil(cache.put(cacheKey, stored).catch(() => {}));
    }
    return { status: 'live', data };
  } catch {
    entry.failedAt = Date.now();
    return old;
  } finally {
    entry.pending = false;
  }
}

export async function loadDomesticSchedule({ context, origin } = {}) {
  const now = Date.now();
  const dates = Array.from({ length: 3 }, (_, index) => chinaDate(now - index * dayMs));
  for (const date of memory.keys()) {
    if (!dates.includes(date)) memory.delete(date);
  }
  const results = await Promise.all(dates.map(date => daySchedule(date, { context, origin }, now)));
  const successful = results.filter(result => result.data);
  const latestFetch = Math.max(0, ...successful.map(result => result.data.fetchedAt));
  const unique = new Map(successful.flatMap(result => result.data.programs).map(program => [program.id, program]));
  const programs = [...unique.values()]
    .sort((a, b) => b.date.localeCompare(a.date) || (a.scheduledAt || '').localeCompare(b.scheduledAt || '') || a.id.localeCompare(b.id))
    .map(program => ({
      ...program,
      status: (program.scheduledAt ? Date.parse(program.scheduledAt) <= now : program.date < dates[0]) ? 'past' : 'scheduled',
    }));

  const status = results.every(result => result.status === 'live') ? 'live'
    : results.some(result => result.status === 'live') ? 'partial'
      : successful.length ? 'stale' : 'unavailable';
  return { status, fetchedAt: latestFetch ? new Date(latestFetch).toISOString() : null, programs, attribution: tvScheduleAttribution };
}
