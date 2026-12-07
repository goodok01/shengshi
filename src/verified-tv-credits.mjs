const api = 'https://api.tvmaze.com';
const sourceName = 'TVmaze（CC BY-SA）';
const sourceUrl = 'https://www.tvmaze.com/api#person-guest-cast-credits';
const cachePath = '/internal/verified-tv-credits/v1';
const freshFor = 6 * 60 * 60 * 1000;
const usableFor = 7 * 24 * 60 * 60 * 1000;
const maxResponseBytes = 768 * 1024;
const latestCreditsPerArtist = 12;
const shanghaiDate = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Shanghai' });

const showId = 83208;
const showTitle = '密室大逃脱';
const officialShow = 'https://www.mgtv.com/h/328606.html';

// IDs verified against each TVmaze person and guest credit. Only this programme
// has been verified both against TVmaze and the mainland broadcaster's listings.
const identities = [
  { name: '周笔畅', id: 449848, providerName: 'Zhou Bi Chang' },
  { name: '白敬亭', id: 141953, providerName: 'Bai Jing Ting' },
  { name: '何炅', id: 167867, providerName: 'He Jiong' },
  { name: '王嘉尔', id: 86086, providerName: 'Jackson Wang' },
];

let cached;
let inFlight;

async function readJson(path, signal) {
  const response = await fetch(new URL(path, api), {
    headers: { accept: 'application/json' },
    redirect: 'error',
    signal,
  });
  if (!response.ok || !response.body || Number(response.headers.get('content-length')) > maxResponseBytes) {
    throw new Error(`TVmaze response unavailable (${response.status})`);
  }
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let bytes = 0;
  let json = '';
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > maxResponseBytes) {
        await reader.cancel();
        throw new Error('TVmaze response is too large');
      }
      json += decoder.decode(value, { stream: true });
    }
  } finally {
    reader.releaseLock();
  }
  return JSON.parse(json + decoder.decode());
}

function isDate(date) {
  if (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return false;
  const timestamp = Date.parse(date);
  return Number.isFinite(timestamp) && new Date(timestamp).toISOString().slice(0, 10) === date;
}

function episodeUrl(url, episodeId) {
  if (typeof url !== 'string') return null;
  if (!new RegExp(`^https://www\\.tvmaze\\.com/episodes/${episodeId}/[a-z0-9-]+$`).test(url)) return null;
  return url;
}

async function loadArtistCredits(identity, signal, checkedAt, today) {
  const rows = await readJson(`/people/${identity.id}/guestcastcredits?embed=episode`, signal);
  if (!Array.isArray(rows)) throw new Error('Invalid guest credit entries');
  const episodes = new Map();
  for (const row of rows) {
    const episode = row?._embedded?.episode;
    if (row?.self !== true || row.voice !== false || row._links?.character?.name !== identity.providerName ||
        episode?._links?.show?.href !== `${api}/shows/${showId}` || episode.type !== 'regular' ||
        !Number.isSafeInteger(episode.id) || episode.id <= 0 || !Number.isSafeInteger(episode.season) ||
        episode.season <= 0 || !isDate(episode.airdate) || episode.airdate > today ||
        (episode.airdate === today && !(Date.parse(episode.airstamp) <= Date.parse(checkedAt)))) continue;
    const url = episodeUrl(episode.url, episode.id);
    if (!url) continue;
    episodes.set(episode.id, { date: episode.airdate, season: episode.season, url });
  }
  return [...episodes.values()].sort((a, b) => b.date.localeCompare(a.date)).slice(0, latestCreditsPerArtist);
}

async function readSnapshot(previous) {
  const checkedAt = new Date().toISOString();
  const today = shanghaiDate.format(new Date(checkedAt));
  const signal = AbortSignal.timeout(5500);
  const [show, ...credits] = await Promise.allSettled([
    readJson(`/shows/${showId}`, signal),
    ...identities.map(identity => loadArtistCredits(identity, signal, checkedAt, today)),
  ]);
  if (show.status !== 'fulfilled') throw show.reason;
  if (show.value?.id !== showId || show.value?.webChannel?.name !== 'Mango TV' ||
      show.value.webChannel.country?.code !== 'CN') {
    throw new Error('TVmaze mainland broadcaster could not be verified');
  }
  const successful = credits.filter(result => result.status === 'fulfilled').length;
  if (!successful) throw new Error('TVmaze guest credits unavailable');
  const artists = Object.fromEntries(identities.map(({ id }, index) => {
    const result = credits[index];
    return [id, result.status === 'fulfilled' ? { fetchedAt: checkedAt, episodes: result.value } : previous?.artists[id] ?? null];
  }));
  return { status: successful === identities.length ? 'live' : 'mixed', checkedAt, artists };
}

function result(status, snapshot, artistRoster, checkedAt = snapshot?.checkedAt ?? null) {
  const names = new Map(artistRoster.map(({ name, key }) => [name, key]));
  const records = identities.flatMap(identity => {
    const key = names.get(identity.name);
    const credit = snapshot?.artists[identity.id];
    if (!key || !credit || Date.now() - Date.parse(credit.fetchedAt) >= usableFor) return [];
    return credit.episodes.map(episode => ({
      artistKey: key,
      artistName: identity.name,
      type: 'appearance',
      market: 'mainland',
      date: episode.date,
      title: `《${showTitle}》`,
      context: `芒果TV · 第 ${episode.season} 季 · 单集客串署名`,
      status: 'aired',
      sourceFetchedAt: credit.fetchedAt,
      sourceName,
      sourceUrl: episode.url,
      references: [
        { name: 'TVmaze 单集参演署名', url: `https://www.tvmaze.com/people/${identity.id}` },
        { name: '芒果TV 节目页', url: officialShow },
        { name: 'CC BY-SA 4.0', url: 'https://creativecommons.org/licenses/by-sa/4.0/' },
      ],
    }));
  });
  return { status, sourceUrl, checkedAt, records };
}

export async function loadVerifiedTvCredits({ artistRoster = [], context, origin } = {}) {
  const edge = globalThis.caches?.default;
  const cacheKey = edge && origin ? new Request(new URL(cachePath, origin)) : null;
  if (!cached && cacheKey) {
    try {
      cached = await edge.match(cacheKey).then(response => response?.json()) ?? cached;
    } catch { /* Local refresh remains available. */ }
  }
  const age = Date.now() - Date.parse(cached?.checkedAt);
  const previous = age >= 0 && age < usableFor ? cached : null;
  const refreshAfter = previous?.status === 'mixed' ? freshFor / 6 : freshFor;
  if (previous && age < refreshAfter) {
    return result(previous.status === 'mixed' ? 'mixed' : 'cache', previous, artistRoster);
  }
  inFlight ??= readSnapshot(previous).then(snapshot => {
    cached = snapshot;
    if (cacheKey) {
      const save = edge.put(cacheKey, new Response(JSON.stringify(snapshot), {
        headers: { 'content-type': 'application/json', 'cache-control': `public, max-age=${usableFor / 1000}` },
      })).catch(() => undefined);
      context?.waitUntil?.(save);
    }
    return snapshot;
  }).finally(() => { inFlight = undefined; });
  try {
    const snapshot = await inFlight;
    return result(snapshot.status, snapshot, artistRoster);
  } catch {
    return result(previous ? 'stale' : 'unavailable', previous, artistRoster, new Date().toISOString());
  }
}
