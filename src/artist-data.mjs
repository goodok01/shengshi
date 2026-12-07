import { artistDetails } from './catalog.mjs';
import { loadQQCatalog } from './qq-catalog.mjs';
import { artistRoster, catalogSnapshots } from 'virtual:site-assets';

const rosterByKey = new Map(artistRoster.map(item => [item.key, item]));
const verifiedByKey = new Map(artistRoster.flatMap(item => item.profiles.map(profile => [profile.key, profile])));
const loaders = new Map([['apple', artistDetails], ['qq', loadQQCatalog]]);
const memory = new Map();
const pending = new Map();
const freshMs = 10 * 60_000;
const refreshGapMs = 30_000;
const staleMs = 24 * 60 * 60_000;

function lookupTargets(key) {
  const listed = rosterByKey.get(key);
  if (listed) return listed.profiles;
  const type = /^(apple)-[1-9]\d{0,15}$/.test(key) ? 'apple' : /^qq-[a-zA-Z0-9]{14}$/.test(key) ? 'qq' : null;
  if (!type) return null;
  return [verifiedByKey.get(key) ?? { key, sourceId: type }];
}

function remember(key, value) {
  memory.delete(key);
  if (memory.size >= 128) memory.delete(memory.keys().next().value);
  memory.set(key, value);
}

function cachedResult(value, key) {
  return value?.artist?.key === key && Array.isArray(value.songs) && ['live', 'cache', 'empty'].includes(value.status) &&
    Number.isFinite(Date.parse(value.fetchedAt));
}

async function getPrior(key, edge, cacheKey) {
  let saved;
  if (edge && cacheKey) {
    try {
      saved = await edge.match(cacheKey).then(response => response?.json());
    } catch {
      // The live data source remains available.
    }
  }
  return [memory.get(key), saved].filter(value => cachedResult(value, key))
    .sort((a, b) => Date.parse(b.fetchedAt) - Date.parse(a.fetchedAt))[0];
}

function latestSnapshot(prior, keyed) {
  const valid = prior?.songs?.length && Date.now() - Date.parse(prior.fetchedAt) < staleMs ? prior : null;
  if (!keyed || Date.parse(valid?.fetchedAt) > Date.parse(keyed.fetchedAt)) return valid;
  return keyed;
}

function unavailable(profile, old) {
  return {
    artist: null, songs: [], fetchedAt: null, sourceUrl: profile.url ?? null,
    ...old, status: old ? 'snapshot' : 'unavailable',
  };
}

async function loadCatalogue(profile, { refresh, context, origin }) {
  const { key, sourceId } = profile;
  const edge = globalThis.caches?.default;
  const cacheKey = edge && origin ? new Request(new URL('/internal/artist-catalogue/v1/' + key, origin)) : null;
  const prior = await getPrior(key, edge, cacheKey);
  const age = Date.now() - Date.parse(prior?.fetchedAt);
  if (age >= 0 && age < (refresh ? refreshGapMs : freshMs)) {
    return { ...prior, status: prior.status === 'empty' ? 'empty' : 'cache' };
  }
  let request = pending.get(key);
  if (!request) {
    request = (async () => {
      let diagnostic;
      try {
        const value = await loaders.get(sourceId)(key, { refresh });
        if (cachedResult(value, key)) {
          remember(key, value);
          if (edge && cacheKey && context?.waitUntil) {
            try {
              const response = new Response(JSON.stringify(value), {
                headers: { 'content-type': 'application/json', 'cache-control': `public, max-age=${staleMs / 1000}` },
              });
              context.waitUntil(edge.put(cacheKey, response).catch(() => {}));
            } catch {
              // A successful provider read does not depend on persistence to the edge cache.
            }
          }
          return value;
        }
        if (value?.status === 'missing') return value;
        diagnostic = value?.diagnostic;
      } catch {
        // A source failure must not hide data from the other platform.
      }
      return { ...unavailable(profile, latestSnapshot(prior, catalogSnapshots[key])), ...(diagnostic ? { diagnostic } : {}) };
    })().finally(() => pending.delete(key));
    pending.set(key, request);
  }
  return request;
}

export async function queryArtistData(key, options = {}) {
  const targets = lookupTargets(key);
  if (!targets) return null;
  const catalogs = await Promise.all(targets.map(async profile => {
    const result = await loadCatalogue(profile, options);
    return {
      ...result,
      key: profile.key,
      sourceId: profile.sourceId,
      sourceUrl: result.sourceUrl ?? profile.url ?? null,
    };
  }));
  return { key, catalogs };
}
