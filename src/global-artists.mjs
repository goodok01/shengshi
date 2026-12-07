const musicBrainz = 'https://musicbrainz.org';
const appleApi = 'https://itunes.apple.com';
const appleMusic = 'https://music.apple.com';
const userAgent = 'ShengshiPublicMusic/1.0 (https://liuhe.ng/see)';
const minute = 60_000;
const hour = 60 * minute;
const maxResponseBytes = 1024 * 1024;
const cacheLimit = 128;
const maxPending = 8;
const maxResults = 10;
const recordingLimit = 18;

const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
const mbKey = /^musicbrainz-([a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12})$/;
const appleKey = /^apple-global-([a-z]{2})-([1-9]\d{0,15})$/;
const appleId = /^[1-9]\d{0,15}$/;
const musicTypes = new Set(['Person', 'Group', 'Orchestra', 'Choir', 'Character']);
const storefronts = new Set(['AU', 'BR', 'CN', 'DE', 'ES', 'FR', 'GB', 'HK', 'IL', 'IN', 'JP', 'KR', 'MX', 'RU', 'SA', 'TH', 'TR', 'TW', 'US']);
const verifiedAt = '2026-12-07';
const referenceArtists = [
  ['159260351', 'Taylor Swift', 'Pop', ['泰勒·斯威夫特', '泰勒丝', '霉霉']],
  ['262836961', 'Adele', 'Pop', ['阿黛尔', '爱黛儿']],
  ['1419227', 'Beyoncé', 'Pop', ['碧昂丝', '碧昂斯']],
  ['271256', 'Drake', 'Hip-Hop/Rap', ['德雷克']],
  ['183313439', 'Ed Sheeran', 'Pop', ['艾德·希兰', '红发艾德']],
  ['1126808565', 'Bad Bunny', 'Urbano latino', ['坏痞兔']],
  ['883131348', 'BTS', 'K-Pop', ['防弹少年团', '방탄소년단']],
  ['479756766', 'The Weeknd', 'R&B/Soul', ['威肯', '威肯德']],
  ['73951471', 'Ayumi Hamasaki', 'J-Pop', ['浜崎あゆみ', '滨崎步', '濱崎步']],
  ['32940', 'Michael Jackson', 'Pop', ['迈克尔·杰克逊', '麥可傑克森']],
  ['889327', 'Shakira', 'Pop', ['夏奇拉']],
  ['63346553', 'Rihanna', 'Pop', ['蕾哈娜', '蕾哈娜·芬缇']],
].map(([id, name, genre, aliases]) => ({
  key: 'apple-global-us-' + id, name, genre, aliases, sourceId: 'apple', storefront: 'US',
  url: appleMusic + '/us/artist/' + id,
  status: 'snapshot', verifiedAt,
}));
const knownApple = new Map(referenceArtists.map(row => [row.key, row]));
const knownMusicBrainz = new Map([
  ['20244d07-534f-4eff-b4d4-930878889970', { name: 'Taylor Swift', type: 'Person', country: 'US' }],
  ['859d0860-d480-4efd-970c-c05d5f1776b8', { name: 'Beyoncé', type: 'Person', country: 'US' }],
]);

const mbQuota = { next: 0, retryAt: 0 };
const appleQuota = { times: [], retryAt: 0 };
const cachedValues = new Map();
const pending = new Map();
const identities = new Map();

function cleanText(value, length = 200) {
  if (typeof value !== 'string') return '';
  const text = value.trim();
  return text && text.length <= length && !/[\u0000-\u001f\u007f]/.test(text) ? text : '';
}

function normalized(value) {
  return value.normalize('NFKD').toLowerCase()
    .replace(/(\p{Script=Latin})\p{Mark}+/gu, '$1')
    .replace(/[\p{P}\s]/gu, '');
}

function searchTerm(value) {
  const term = cleanText(value, 80).normalize('NFKC').replace(/\s+/gu, ' ');
  return Array.from(term).length >= 2 && /\p{L}/u.test(term) ? term : '';
}

function catalogueId(value) {
  const id = Number.isSafeInteger(value) ? String(value) : value;
  return typeof id === 'string' && appleId.test(id) ? id : null;
}

function remember(map, key, value) {
  map.delete(key);
  map.set(key, value);
  if (map.size > cacheLimit) map.delete(map.keys().next().value);
}

function exactTokenList(row) {
  return [row.name, ...(row.aliases ?? [])].map(normalized).filter(Boolean);
}

function referenceMatches(term) {
  const needle = normalized(term);
  return referenceArtists.filter(row => exactTokenList(row).some(name => name.startsWith(needle)));
}

function localeStore(term) {
  const scripts = [
    [/\p{Script=Hiragana}|\p{Script=Katakana}/u, 'JP'],
    [/\p{Script=Hangul}/u, 'KR'],
    [/\p{Script=Han}/u, 'CN'],
    [/\p{Script=Thai}/u, 'TH'],
    [/\p{Script=Devanagari}/u, 'IN'],
    [/\p{Script=Arabic}/u, 'SA'],
    [/\p{Script=Hebrew}/u, 'IL'],
    [/\p{Script=Cyrillic}/u, 'RU'],
  ];
  return scripts.find(([script]) => script.test(term))?.[1] ?? 'US';
}

async function reserve(source) {
  const now = Date.now();
  if (source.retryAt > now) throw new Error('Public provider is cooling down');
  if (source === appleQuota) {
    source.times = source.times.filter(time => now - time < minute);
    if (source.times.length >= 8) throw new Error('Public catalogue request limit reached');
    source.times.push(now);
    return;
  }
  const slot = Math.max(now, source.next);
  if (slot - now > 2200) throw new Error('Public MusicBrainz queue is busy');
  source.next = slot + 1100;
  if (slot > now) await new Promise(resolve => setTimeout(resolve, slot - now));
  if (source.retryAt > Date.now()) throw new Error('Public provider is cooling down');
}

function cooldown(value) {
  const seconds = Number(value);
  if (value && Number.isFinite(seconds)) return Math.max(1100, Math.min(10 * minute, seconds * 1000));
  const later = Date.parse(value);
  return Number.isFinite(later) ? Math.max(1100, Math.min(10 * minute, later - Date.now())) : 20_000;
}

async function boundedJson(response) {
  const reader = response.body?.getReader();
  if (!reader) throw new Error('Public provider returned an empty body');
  const decoder = new TextDecoder('utf-8', { fatal: true });
  let length = 0;
  let text = '';
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) return JSON.parse(text + decoder.decode());
      length += value.byteLength;
      if (length > maxResponseBytes) throw new Error('Public provider response exceeded its limit');
      text += decoder.decode(value, { stream: true });
    }
  } catch (error) {
    await reader.cancel().catch(() => {});
    throw error;
  } finally {
    reader.releaseLock();
  }
}

async function upstream(origin, path, parameters, quota) {
  await reserve(quota);
  const query = Object.entries(parameters).map(([key, value]) => key + '=' + encodeURIComponent(value)).join('&');
  const url = new URL(path + '?' + query, origin);
  const response = await fetch(url, {
    headers: { accept: 'application/json', 'user-agent': userAgent },
    redirect: 'error',
    signal: AbortSignal.timeout(4400),
  });
  if (response.status === 429 || response.status === 503) quota.retryAt = Date.now() + cooldown(response.headers.get('retry-after'));
  if (!response.ok || Number(response.headers.get('content-length')) > maxResponseBytes) {
    await response.body?.cancel().catch(() => {});
    if (response.status === 404) return null;
    throw new Error('Public catalogue not available');
  }
  return boundedJson(response);
}

async function cached(key, ttl, staleFor, load, { refresh = false } = {}) {
  const previous = cachedValues.get(key);
  const age = Date.now() - (previous?.time ?? 0);
  if (previous && age < (refresh ? minute : previous.value ? ttl : 2 * minute)) {
    return { value: previous.value, fetchedAt: new Date(previous.time).toISOString(), status: 'cache' };
  }
  if (pending.has(key)) return pending.get(key);
  const fallback = previous && age < staleFor ?
    { value: previous.value, fetchedAt: new Date(previous.time).toISOString(), status: 'snapshot' } :
    { value: null, fetchedAt: null, status: 'unavailable' };
  if (pending.size >= maxPending) return fallback;
  const running = load().then(value => {
    const time = Date.now();
    remember(cachedValues, key, { value, time });
    return { value, fetchedAt: new Date(time).toISOString(), status: 'live' };
  }).catch(() => fallback).finally(() => pending.delete(key));
  pending.set(key, running);
  return running;
}

function musicBrainzArtist(row) {
  if (!row || typeof row.id !== 'string' || !uuid.test(row.id) || !musicTypes.has(row.type)) return null;
  const name = cleanText(row.name, 150);
  if (!name) return null;
  const disambiguation = cleanText(row.disambiguation);
  const country = /^[A-Z]{2}$/.test(row.country ?? '') ? row.country : null;
  const aliases = [...new Set((Array.isArray(row.aliases) ? row.aliases : [])
    .map(alias => cleanText(alias?.name, 150)).filter(Boolean))].slice(0, 18);
  return {
    key: 'musicbrainz-' + row.id, name, sourceId: 'musicbrainz',
    url: musicBrainz + '/artist/' + row.id,
    type: row.type,
    ...(country ? { country } : {}),
    ...(disambiguation ? { disambiguation } : {}),
    ...(aliases.length ? { aliases } : {}),
  };
}

function musicBrainzRecording(row, artist) {
  if (!row || typeof row.id !== 'string' || !uuid.test(row.id) || row.video === true ||
      !Array.isArray(row['artist-credit']) || !row['artist-credit'].some(credit => credit?.artist?.id === artist)) return null;
  const title = cleanText(row.title);
  if (!title) return null;
  const date = releaseDate(row['first-release-date']);
  const disambiguation = cleanText(row.disambiguation);
  return {
    id: row.id, title, url: musicBrainz + '/recording/' + row.id,
    ...(date ? { releaseDate: date } : {}),
    ...(disambiguation ? { disambiguation } : {}),
  };
}

function storeLink(raw, store, type, id) {
  try {
    const url = new URL(raw);
    if (url.origin !== appleMusic || url.username || url.password) return null;
    const segments = url.pathname.split('/');
    if (segments[1] !== store.toLowerCase() || ![4, 5].includes(segments.length)) return null;
    if (segments[2] === type && segments.at(-1) === id) return url.origin + url.pathname;
    if (type === 'song' && segments[2] === 'album' && catalogueId(segments.at(-1)) && url.searchParams.get('i') === id) {
      return url.origin + url.pathname + '?i=' + id;
    }
    return null;
  } catch {
    return null;
  }
}

function appleArtist(row, store) {
  const id = catalogueId(row?.artistId);
  const name = cleanText(row?.artistName, 150);
  const url = id && storeLink(row?.artistLinkUrl, store, 'artist', id);
  if (row?.wrapperType !== 'artist' || row.artistType !== 'Artist' || !name || !url) return null;
  return {
    key: 'apple-global-' + store.toLowerCase() + '-' + id, name, sourceId: 'apple',
    storefront: store, url,
    ...(cleanText(row.primaryGenreName, 80) ? { genre: cleanText(row.primaryGenreName, 80) } : {}),
  };
}

function releaseDate(value) {
  const date = typeof value === 'string' ? value.match(/^(\d{4})(?:-(0[1-9]|1[0-2])(?:-([0-2]\d|3[01]))?)?(?:T.*)?$/) : null;
  if (!date || date[1] === '0000') return null;
  const stamp = [date[1], date[2] ?? '01', date[3] ?? '01'].join('-');
  const parsed = new Date(stamp);
  if (!Number.isFinite(+parsed) || parsed.toISOString().slice(0, 10) !== stamp) return null;
  return [date[1], date[2], date[3]].filter(Boolean).join('-');
}

function appleRecording(row, artist, store) {
  const id = catalogueId(row?.trackId);
  const title = cleanText(row?.trackName);
  const url = id && storeLink(row?.trackViewUrl, store, 'song', id);
  if (row?.wrapperType !== 'track' || row.kind !== 'song' || catalogueId(row.artistId) !== artist || !title || !url) return null;
  const date = releaseDate(row.releaseDate);
  const album = cleanText(row.collectionName);
  return { id, title, url, ...(date ? { releaseDate: date } : {}), ...(album ? { album } : {}) };
}

function distinct(rows) {
  return [...new Map(rows.filter(Boolean).map(row => [row.key ?? row.id, row])).values()];
}

function withMetadata(result, rows) {
  const artistStatus = result.status === 'unavailable' ? 'unavailable' : result.status;
  return {
    artists: rows.map(row => {
      remember(identities, row.key, { value: row, fetchedAt: result.fetchedAt });
      return { ...row, sourceStatus: row.status ?? artistStatus };
    }),
    available: result.status === 'live' || result.status === 'cache',
    status: rows.length ? result.status : artistStatus === 'unavailable' ? 'unavailable' : 'empty',
    fetchedAt: result.fetchedAt,
  };
}

function prioritized(rows, term) {
  const needle = normalized(term);
  const score = row => {
    if (normalized(row.name) === needle) return 3;
    const aliases = exactTokenList(row);
    if (aliases.some(name => name === needle)) return 2;
    return aliases.some(name => name.includes(needle)) ? 1 : 0;
  };
  return [...rows].sort((a, b) => score(b) - score(a)).slice(0, maxResults);
}

export function isGlobalArtistKey(key) {
  if (typeof key !== 'string') return false;
  const store = key.match(appleKey)?.[1]?.toUpperCase();
  return mbKey.test(key) || storefronts.has(store);
}

export async function searchGlobalArtists(q) {
  const term = searchTerm(q);
  if (!term) return withMetadata({ status: 'empty', fetchedAt: null }, []);
  const literal = term.replace(/["\\]/g, '\\$&');
  const music = await cached('mb:search:' + term.toLowerCase(), 2 * hour, 24 * hour, async () => {
    const data = await upstream(musicBrainz, '/ws/2/artist', {
      query: 'artist:"' + literal + '" OR alias:"' + literal + '"', fmt: 'json', limit: '12',
    }, mbQuota);
    if (!Array.isArray(data?.artists)) throw new Error('Invalid MusicBrainz artist results');
    return distinct(data.artists.slice(0, 12).filter(row => Number(row.score) >= 60).map(musicBrainzArtist));
  });
  if (music.value?.length && music.status !== 'snapshot') return withMetadata(music, prioritized(music.value, term));

  const known = referenceMatches(term);
  const exact = known.find(row => exactTokenList(row).includes(normalized(term)));
  const store = exact?.storefront ?? localeStore(term);
  const search = exact?.name ?? term;
  const apple = await cached('apple:search:' + store + ':' + search.toLowerCase(), 2 * hour, 24 * hour, async () => {
    const data = await upstream(appleApi, '/search', {
      term: search, country: store, media: 'music', entity: 'musicArtist', limit: '15',
    }, appleQuota);
    if (!Array.isArray(data?.results)) throw new Error('Invalid public Apple artist results');
    const rows = distinct(data.results.slice(0, 15).map(row => appleArtist(row, store)));
    const needle = normalized(search);
    const matching = rows.filter(row => normalized(row.name).includes(needle));
    return matching.length ? matching : rows.slice(0, 1).map(row => ({ ...row, match: 'provider-related' }));
  });
  if (apple.value?.length && apple.status !== 'snapshot') return withMetadata(apple, prioritized(apple.value, search));
  if (music.value?.length) return withMetadata(music, prioritized(music.value, term));
  if (apple.value?.length) return withMetadata(apple, prioritized(apple.value, search));
  if (known.length) return withMetadata({ status: 'snapshot', fetchedAt: null }, prioritized(known, term));
  return withMetadata(apple.status !== 'unavailable' ? apple : music, []);
}

function workspace(key, sourceId, identity, songs, status, fetchedAt, sourceUrl, identityStatus = status) {
  return {
    key, scope: 'global',
    catalogs: [{
      key, sourceId, artist: identity ? { ...identity, sourceStatus: identityStatus } : null,
      ...(identity?.storefront ? { storefront: identity.storefront } : {}),
      songs, status, fetchedAt, sourceUrl,
    }],
    checkedAt: fetchedAt,
    observations: [], history: [],
  };
}

async function musicBrainzProfile(key, id, refresh) {
  const identityUrl = musicBrainz + '/artist/' + id;
  const backup = identities.get(key) ?? (knownMusicBrainz.has(id)
    ? { value: musicBrainzArtist({ id, ...knownMusicBrainz.get(id) }), fetchedAt: null } : null);
  const profile = await cached('mb:artist:' + id, 12 * hour, 72 * hour, async () => {
    const data = await upstream(musicBrainz, '/ws/2/artist/' + id, { fmt: 'json' }, mbQuota);
    if (data === null) return null;
    const artist = data.id === id ? musicBrainzArtist(data) : null;
    if (!artist) throw new Error('MusicBrainz identity could not be verified');
    return artist;
  }, { refresh });
  if (!profile.value) {
    if (profile.status !== 'unavailable') return null;
    return workspace(key, 'musicbrainz', backup?.value ?? null, [], backup ? 'snapshot' : 'unavailable', backup?.fetchedAt ?? null, identityUrl);
  }

  const works = await cached('mb:tracks:' + id, 12 * hour, 72 * hour, async () => {
    const data = await upstream(musicBrainz, '/ws/2/recording', {
      artist: id, inc: 'artist-credits', fmt: 'json', limit: String(recordingLimit),
    }, mbQuota);
    if (!Array.isArray(data?.recordings)) throw new Error('Invalid MusicBrainz recording results');
    return distinct(data.recordings.slice(0, recordingLimit).map(row => musicBrainzRecording(row, id)));
  }, { refresh });
  const songs = works.value ?? [];
  const status = !songs.length && ['live', 'cache'].includes(works.status) ? 'empty' : works.status;
  return workspace(key, 'musicbrainz', profile.value, songs, status, works.fetchedAt, identityUrl, profile.status);
}

async function appleProfile(key, store, id, refresh) {
  const sourceUrl = appleMusic + '/' + store.toLowerCase() + '/artist/' + id;
  const backup = identities.get(key) ?? (knownApple.has(key) ? { value: knownApple.get(key), fetchedAt: null } : null);
  const report = await cached('apple:artist:' + store + ':' + id, 12 * hour, 72 * hour, async () => {
    const response = await upstream(appleApi, '/lookup', {
      id, country: store, media: 'music', entity: 'song', limit: String(recordingLimit),
    }, appleQuota);
    if (!Array.isArray(response?.results)) throw new Error('Invalid public Apple lookup results');
    if (!response.results.length) return null;
    const artist = response.results.map(row => appleArtist(row, store)).find(row => row?.key === key);
    if (!artist) throw new Error('Apple identity could not be verified');
    const songs = distinct(response.results.slice(0, recordingLimit + 1).map(row => appleRecording(row, id, store)));
    return { artist, songs };
  }, { refresh });
  if (!report.value) {
    if (report.status !== 'unavailable') return null;
    return workspace(key, 'apple', backup?.value ?? null, [], backup ? 'snapshot' : 'unavailable', backup?.fetchedAt ?? null, sourceUrl);
  }
  const { artist, songs } = report.value;
  const status = songs.length ? report.status : report.status === 'snapshot' ? 'snapshot' : 'empty';
  return workspace(key, 'apple', artist, songs, status, report.fetchedAt, artist.url);
}

export async function readGlobalArtist(key, { refresh = false } = {}) {
  if (!isGlobalArtistKey(key)) return null;
  const mbId = key.match(mbKey)?.[1];
  if (mbId) return musicBrainzProfile(key, mbId, refresh);
  const [, store, id] = key.match(appleKey);
  return appleProfile(key, store.toUpperCase(), id, refresh);
}
