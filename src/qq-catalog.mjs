import { qqUserAgent } from './qq.mjs';
import { waitForQQSlot } from './qq-requests.mjs';

const origin = 'https://y.qq.com';
const artistPath = '/n/ryqq_v2/singer/';
const artistPattern = /^qq-([A-Za-z0-9]{14})$/;
const songPattern = /^\/n\/ryqq_v2\/songDetail\/([A-Za-z0-9]{14})$/;
const cacheAge = 30 * 60 * 1000;
const refreshAge = 2 * 60 * 1000;
const missAge = 5 * 60 * 1000;
const maxEntries = 128;
const maxPending = 4;
const cache = new Map();
const inFlight = new Map();

function text(value) {
  return typeof value === 'string' ? value.trim() : '';
}

function canonicalUrl(value) {
  try {
    const url = new URL(text(value));
    return url.origin === origin && !url.username && !url.password && !url.search && !url.hash ? url : null;
  } catch {
    return null;
  }
}

function releaseDate(value) {
  const date = text(value);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(Date.parse(date))) return null;
  return new Date(date).toISOString().slice(0, 10) === date ? date : null;
}

function recording(row, artistUrl) {
  const url = canonicalUrl(row?.url);
  const id = url?.pathname.match(songPattern)?.[1];
  const title = text(row?.name);
  if (row?.['@type'] !== 'MusicRecording' || !id || !title) return null;
  if (row.byArtist) {
    const credits = Array.isArray(row.byArtist) ? row.byArtist : [row.byArtist];
    const urls = credits.map(credit => canonicalUrl(credit?.url)?.href).filter(Boolean);
    if (urls.length && !urls.includes(artistUrl)) return null;
  }

  const date = releaseDate(row.datePublished);
  const album = text(row.inAlbum?.name);
  return { id, title, url: url.href, ...(date ? { releaseDate: date } : {}), ...(album ? { album } : {}) };
}

function artistGroup(html, sourceUrl) {
  const scripts = html.matchAll(/<script\b[^>]*\btype\s*=\s*["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script\s*>/gi);
  for (const [, value] of scripts) {
    let structured;
    try {
      structured = JSON.parse(value);
    } catch {
      continue;
    }
    const graph = Array.isArray(structured?.['@graph']) ? structured['@graph'] : [structured];
    const artist = graph.find(row => row?.['@type'] === 'MusicGroup' && canonicalUrl(row.url)?.href === sourceUrl && text(row.name));
    if (artist) return artist;
  }
  return null;
}

function empty(status, sourceUrl, fetchedAt = null) {
  return { artist: null, songs: [], status, fetchedAt, sourceUrl };
}

export function parseQQCatalog(html, key, fetchedAt) {
  const id = typeof key === 'string' ? key.match(artistPattern)?.[1] : null;
  if (!id) return empty('missing', null);
  const sourceUrl = origin + artistPath + id;
  const group = typeof html === 'string' ? artistGroup(html, sourceUrl) : null;
  if (!group) return { ...empty('unavailable', sourceUrl), diagnostic: 'unrecognized_artist_metadata' };

  const alternateName = text(group.alternateName);
  const genre = Array.isArray(group.genre) ? text(group.genre[0]) : text(group.genre);
  const artist = {
    key, name: text(group.name), sourceId: 'qq', url: sourceUrl,
    ...(alternateName ? { alternateName } : {}), ...(genre ? { genre } : {}),
  };
  const rows = Array.isArray(group.track) ? group.track : [];
  const songs = [...new Map(rows.map(row => recording(row, sourceUrl)).filter(Boolean).map(song => [song.id, song])).values()].slice(0, 25);
  return { artist, songs, status: songs.length ? 'live' : 'empty', fetchedAt, sourceUrl };
}

async function fetchCatalog(key, sourceUrl) {
  await waitForQQSlot();
  const response = await fetch(sourceUrl, {
    headers: { 'user-agent': qqUserAgent },
    redirect: 'manual',
    signal: AbortSignal.timeout(6500),
  });
  const fetchedAt = new Date().toISOString();
  if (response.status === 404 || response.status === 410) return empty('missing', sourceUrl, fetchedAt);
  if (!response.ok) return { ...empty('unavailable', sourceUrl), diagnostic: 'http_' + response.status };
  if (response.url && response.url !== sourceUrl) return { ...empty('unavailable', sourceUrl), diagnostic: 'unexpected_url' };
  return parseQQCatalog(await response.text(), key, fetchedAt);
}

function cachedResult(entry) {
  return entry.result.status === 'live' ? { ...entry.result, status: 'cache' } : entry.result;
}

export async function loadQQCatalog(key, { refresh = false } = {}) {
  const id = typeof key === 'string' ? key.match(artistPattern)?.[1] : null;
  if (!id) return empty('missing', null);

  const sourceUrl = origin + artistPath + id;
  const previous = cache.get(key);
  const age = Date.now() - (previous?.cachedAt ?? 0);
  if (previous && age < (previous.result.status === 'missing' ? missAge : refresh ? refreshAge : cacheAge)) {
    return cachedResult(previous);
  }
  if (inFlight.has(key)) return inFlight.get(key);
  if (inFlight.size >= maxPending) return previous ? cachedResult(previous) : empty('unavailable', sourceUrl);

  const promise = fetchCatalog(key, sourceUrl).catch(error => ({
    ...empty('unavailable', sourceUrl), diagnostic: error?.name === 'TimeoutError' ? 'timeout' : 'upstream_unavailable',
  })).then(result => {
    if (result.status === 'unavailable') return previous ? cachedResult(previous) : result;
    cache.delete(key);
    cache.set(key, { result, cachedAt: Date.now() });
    if (cache.size > maxEntries) cache.delete(cache.keys().next().value);
    return result;
  }).finally(() => inFlight.delete(key));
  inFlight.set(key, promise);
  return promise;
}
