const appleApi = 'https://itunes.apple.com';
const storeOrigin = 'https://music.apple.com';
const catalogTtl = 10 * 60 * 1000;
const minute = 60 * 1000;
const requestLimit = 18;
const cache = new Map();
const inFlight = new Map();
let requests = [];

const xue = Object.freeze({
  key: 'apple-160809474',
  name: '薛之谦',
  sourceId: 'apple',
  url: 'https://music.apple.com/cn/artist/%E8%96%9B%E4%B9%8B%E8%B0%A6/160809474',
  genre: '国语流行',
});
const xueAliases = ['薛之谦', '薛之謙', 'joker xue', 'xue zhiqian', 'xuezhiqian'];

function cleanText(value) {
  return typeof value === 'string' ? value.trim() : '';
}

function normalize(value) {
  return cleanText(value).normalize('NFKC').replace(/\s+/g, ' ').toLowerCase();
}

function catalogId(value) {
  const text = Number.isSafeInteger(value) ? String(value) : cleanText(value);
  return /^[1-9]\d{0,15}$/.test(text) ? text : null;
}

function validateStoreLink(value, type, id) {
  try {
    const url = new URL(value);
    if (url.origin !== storeOrigin || url.username || url.password) return null;
    const segments = url.pathname.split('/');
    if (segments[1] !== 'cn' || ![4, 5].includes(segments.length)) return null;
    if (segments[2] === type && segments.at(-1) === id) return url.origin + url.pathname;
    if (type === 'song' && segments[2] === 'album' && catalogId(segments.at(-1)) && url.searchParams.get('i') === id) {
      return url.origin + url.pathname + '?i=' + id;
    }
    return null;
  } catch {
    return null;
  }
}

function artistFromRow(row) {
  const id = catalogId(row?.artistId);
  const name = cleanText(row?.artistName);
  const url = id && validateStoreLink(row?.artistLinkUrl, 'artist', id);
  if (row?.wrapperType !== 'artist' || !name || !url) return null;
  return { key: 'apple-' + id, name, sourceId: 'apple', url, genre: cleanText(row.primaryGenreName) || null };
}

function releaseDate(value) {
  const source = cleanText(value);
  if (!/^\d{4}-\d{2}-\d{2}(?:T|$)/.test(source) || !Number.isFinite(Date.parse(source))) return null;
  const date = source.slice(0, 10);
  const parsed = new Date(`${date}T00:00:00Z`);
  return Number.isFinite(+parsed) && parsed.toISOString().slice(0, 10) === date ? date : null;
}

function creditedSong(row, artistId) {
  return row?.wrapperType === 'track' && row.kind === 'song' && catalogId(row.artistId) === artistId;
}

function songFromRow(row, artistId) {
  const id = catalogId(row?.trackId);
  const title = cleanText(row?.trackName);
  const url = id && validateStoreLink(row?.trackViewUrl, 'song', id);
  if (!creditedSong(row, artistId) || !title || !url) return null;
  const date = releaseDate(row.releaseDate);
  const album = cleanText(row.collectionName);
  return { id, title, url, ...(date ? { releaseDate: date } : {}), ...(album ? { album } : {}) };
}

async function requestCatalog(url) {
  const response = await fetch(url, {
    headers: { accept: 'application/json' },
    redirect: 'manual',
    signal: AbortSignal.timeout(6000),
  });
  if (!response.ok) throw Object.assign(new Error('Apple catalog unavailable'), { sourceCode: 'http_' + response.status });
  const { results } = await response.json();
  if (!Array.isArray(results)) throw new Error('Apple catalog returned invalid results');
  return { rows: results, fetchedAt: Date.now() };
}

async function appleCatalog(resource, parameters, { refresh = false } = {}) {
  const url = new URL('/' + resource, appleApi);
  url.search = new URLSearchParams({ country: 'CN', media: 'music', ...parameters }).toString();
  const key = url.href;
  const now = Date.now();
  const cached = cache.get(key);
  if (!refresh && cached && now - cached.fetchedAt < catalogTtl) return { ...cached, cached: true };
  const pending = inFlight.get(key);
  if (pending) return pending;

  requests = requests.filter(time => time > now - minute);
  if (requests.length >= requestLimit) throw new Error('Apple catalog request limit reached');
  requests.push(now);
  const request = requestCatalog(url).then(value => {
    if (cache.size >= 100 && !cache.has(key)) cache.delete(cache.keys().next().value);
    cache.set(key, value);
    return { ...value, cached: false };
  }).finally(() => inFlight.delete(key));
  inFlight.set(key, request);
  return request;
}

export async function searchArtists(value) {
  const query = normalize(value);
  if (!query || query.length > 80 || /[\u0000-\u001f\u007f]/.test(query)) return { artists: [], available: false };

  const fallback = Array.from(query).length >= 2 && xueAliases.some(alias => alias.includes(query));
  try {
    const { rows } = await appleCatalog('search', {
      term: query, entity: 'musicArtist', attribute: 'artistTerm', limit: '12',
    });
    const candidates = [...new Map(rows.map(artistFromRow).filter(Boolean).map(artist => [artist.key, artist])).values()];
    const literal = candidates.filter(artist => normalize(artist.name).includes(query));
    const artists = literal.length ? literal : candidates.slice(0, 1);
    if (fallback && !artists.some(artist => artist.key === xue.key)) artists.unshift(xue);
    return { artists: artists.slice(0, 8), available: true };
  } catch {
    return { artists: fallback ? [xue] : [], available: false };
  }
}

function detailsResult(status, artist = null, songs = [], fetchedAt = null) {
  return { artist, songs, status, fetchedAt, sourceUrl: artist?.url ?? null };
}

export async function artistDetails(key, { refresh = false } = {}) {
  const id = cleanText(key).match(/^apple-([1-9]\d{0,15})$/)?.[1];
  if (!id) return detailsResult('missing');

  const fallback = key === xue.key ? xue : null;
  try {
    const { rows, fetchedAt, cached } = await appleCatalog('lookup', { id, entity: 'song', limit: '14' }, { refresh });
    const timestamp = new Date(fetchedAt).toISOString();
    if (!rows.length) return detailsResult('missing', fallback, [], timestamp);
    const artist = rows.map(artistFromRow).find(candidate => candidate?.key === key);
    if (!artist) return { ...detailsResult('unavailable', fallback, [], timestamp), diagnostic: 'unrecognized_artist_metadata' };

    const works = rows.filter(row => creditedSong(row, id));
    const songs = works.map(row => songFromRow(row, id)).filter(Boolean);
    if (works.length && !songs.length) return { ...detailsResult('unavailable', artist, [], timestamp), diagnostic: 'unrecognized_recording_metadata' };
    const distinctSongs = [...new Map(songs.map(song => [song.id, song])).values()];
    const status = distinctSongs.length ? (cached ? 'cache' : 'live') : 'empty';
    return detailsResult(status, artist, distinctSongs, timestamp);
  } catch (error) {
    const code = /^http_[1-5]\d{2}$/.test(error?.sourceCode) ? error.sourceCode
      : error?.name === 'TimeoutError' ? 'timeout' : 'upstream_unavailable';
    return { ...detailsResult('unavailable', fallback), diagnostic: code };
  }
}
