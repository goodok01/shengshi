import { artistRoster, artistDiscoverySeed, catalogSnapshots } from 'virtual:site-assets';
import { queryArtistData } from './artist-data.mjs';
import { searchArtists } from './catalog.mjs';
import { lookupOpenArtistCandidates, loadCommunityObservations } from './open-artist-sources.mjs';
import { readArtistChartHistory } from './chart-history.mjs';
import { loadWikimediaArtistObservations } from './wikimedia-artist.mjs';

const roster = new Map(artistRoster.map(artist => [artist.key, artist]));
const rosterByPlatform = new Map(artistRoster.flatMap(artist => artist.profiles.map(profile => [profile.key, artist])));
const platformId = /^(?:apple-[1-9]\d{0,15}|qq-[A-Za-z0-9]{14})$/;
const discoveryTtl = 24 * 60 * 60_000;
const retryTtl = 60_000;
const pending = new Map();

function age(value) {
  const elapsed = Date.now() - Date.parse(value);
  return Number.isFinite(elapsed) && elapsed >= 0 ? elapsed : Infinity;
}

function textKey(value) {
  return String(value ?? '').normalize('NFKD').toLocaleLowerCase('zh-CN').replace(/[\p{M}\p{P}\s]/gu, '');
}

function artistQuery(artist) {
  const longest = artist.name.match(/\p{Script=Han}+/gu)?.sort((a, b) => b.length - a.length)[0];
  return longest?.length >= 2 ? longest : artist.name;
}

function discoveredSource(source, artist) {
  const names = new Set([artist.name, ...artist.aliases].map(textKey));
  return source.artists.filter(row => names.has(textKey(row.name))).map(({ key, name, url, sourceId, genre }) =>
    ({ key, name, url, sourceId, genre }));
}

async function discover(artist, force) {
  const previous = artistDiscoverySeed[artist.key];
  if (previous && age(previous.fetchedAt) < (force ? retryTtl : discoveryTtl)) return previous;
  const [apple, open] = await Promise.allSettled([
    searchArtists(artistQuery(artist)),
    lookupOpenArtistCandidates(artistQuery(artist)),
  ]);
  const fromApple = apple.status === 'fulfilled' ? discoveredSource(apple.value, artist) : [];
  const fromOpen = open.status === 'fulfilled' && Array.isArray(open.value.candidates) ? open.value.candidates : [];
  const pool = new Map([...fromApple, ...fromOpen].map(item => [item.key, item]));
  const candidates = [...pool.values()].filter(item => platformId.test(item.key) &&
    !rosterByPlatform.has(item.key)).slice(0, 12);
  if (candidates.length) return { status: 'available', fetchedAt: new Date().toISOString(), candidates };
  if (previous?.candidates.length) return { ...previous, status: 'snapshot' };
  const checked = apple.status === 'fulfilled' && apple.value.available || open.status === 'fulfilled' && ['live', 'empty', 'available'].includes(open.value.status);
  return { status: checked ? 'empty' : 'unavailable', fetchedAt: checked ? new Date().toISOString() : null, candidates: [] };
}

export async function readArtistLibrary(key, options = {}) {
  const listed = roster.get(key);
  if (!listed && !platformId.test(key)) return null;
  if (pending.has(key)) return pending.get(key);
  const lookup = (async () => {
    const { db, ...publicOptions } = options;
    const platformKeys = listed ? listed.profiles.map(profile => profile.key) : [key];
    const [data, discovery, community, pageviews, history] = await Promise.all([
      queryArtistData(key, publicOptions),
      listed && !listed.profiles.length ? discover(listed, options.refresh) : null,
      Promise.all(platformKeys.map(loadCommunityObservations))
        .then(parts => parts.find(part => part.length) ?? []),
      loadWikimediaArtistObservations((listed ?? rosterByPlatform.get(key))?.name).catch(() => []),
      db ? readArtistChartHistory(db, platformKeys, { limit: 90 }).catch(() => []) : [],
    ]);
    return data ? {
      ...data, discovery, observations: [...community, ...pageviews], checkedAt: new Date().toISOString(),
      history,
    } : null;
  })().finally(() => pending.delete(key));
  pending.set(key, lookup);
  return lookup;
}

export function libraryCoverage() {
  const linked = artistRoster.filter(item => item.profiles.length);
  const candidateCount = artistRoster.filter(item =>
    !item.profiles.length && artistDiscoverySeed[item.key]?.candidates?.length).length;
  const worksReadyCount = linked.filter(item =>
    item.profiles.some(profile => catalogSnapshots[profile.key]?.songs?.length)).length;
  return {
    rosterCount: artistRoster.length, linkedCount: linked.length, resolvedCount: linked.length,
    candidateCount, undiscoveredCount: artistRoster.length - linked.length - candidateCount,
    queryableCount: linked.length + candidateCount, worksReadyCount,
  };
}
