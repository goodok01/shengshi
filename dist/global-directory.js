(() => {
  'use strict';

  const musicBrainz = 'https://musicbrainz.org';
  const itunes = 'https://itunes.apple.com';
  const appleMusic = 'https://music.apple.com';
  const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
  const numberId = /^[1-9]\d{0,15}$/;
  const musicTypes = new Set(['Person', 'Group', 'Orchestra', 'Choir', 'Character']);
  const stores = new Set(['AU', 'BR', 'CN', 'DE', 'ES', 'FR', 'GB', 'HK', 'IL', 'IN', 'JP', 'KR', 'MX', 'RU', 'SA', 'TH', 'TR', 'TW', 'US']);
  const cache = new Map();
  const pending = new Map();
  const seen = new Map();
  const maxSize = 768 * 1024;
  const ttl = 30 * 60_000;
  let nextMusicBrainzRead = 0;
  let appleReads = [];

  function clean(value, max = 160) {
    if (typeof value !== 'string') return '';
    const text = value.trim();
    return text.length <= max && !/[\u0000-\u001f\u007f]/.test(text) ? text : '';
  }

  function normalized(value) {
    return clean(value).normalize('NFKD').toLowerCase()
      .replace(/(\p{Script=Latin})\p{Mark}+/gu, '$1').replace(/[\p{P}\s]/gu, '');
  }

  function remember(list, key, value) {
    list.delete(key);
    list.set(key, value);
    if (list.size > 64) list.delete(list.keys().next().value);
  }

  function storefront(term) {
    if (/\p{Script=Hiragana}|\p{Script=Katakana}/u.test(term)) return 'JP';
    if (/\p{Script=Hangul}/u.test(term)) return 'KR';
    if (/\p{Script=Han}/u.test(term)) return 'CN';
    if (/\p{Script=Thai}/u.test(term)) return 'TH';
    if (/\p{Script=Devanagari}/u.test(term)) return 'IN';
    if (/\p{Script=Arabic}/u.test(term)) return 'SA';
    if (/\p{Script=Hebrew}/u.test(term)) return 'IL';
    if (/\p{Script=Cyrillic}/u.test(term)) return 'RU';
    return 'US';
  }

  async function json(response) {
    const reader = response.body?.getReader();
    if (!reader) throw new Error('No public catalogue body');
    const decoder = new TextDecoder('utf-8', { fatal: true });
    let size = 0;
    let text = '';
    try {
      for (;;) {
        const { done, value } = await reader.read();
        if (done) return JSON.parse(text + decoder.decode());
        size += value.byteLength;
        if (size > maxSize) throw new Error('Public catalogue exceeds limit');
        text += decoder.decode(value, { stream: true });
      }
    } catch (error) {
      await reader.cancel().catch(() => {});
      throw error;
    } finally {
      reader.releaseLock();
    }
  }

  async function request(origin, path, parameters) {
    const now = Date.now();
    if (origin === musicBrainz) {
      const slot = Math.max(now, nextMusicBrainzRead);
      if (slot - now > 1400) throw new Error('Public directory is busy');
      nextMusicBrainzRead = slot + 1100;
      if (slot > now) await new Promise(resolve => setTimeout(resolve, slot - now));
    } else {
      appleReads = appleReads.filter(time => now - time < 60_000);
      if (appleReads.length >= 10) throw new Error('Public catalogue request limit reached');
      appleReads.push(now);
    }
    const query = Object.entries(parameters).map(([key, value]) => key + '=' + encodeURIComponent(value)).join('&');
    const url = new URL(path + '?' + query, origin);
    const response = await fetch(url, {
      method: 'GET', mode: 'cors', credentials: 'omit', referrerPolicy: 'no-referrer', redirect: 'error',
      signal: AbortSignal.timeout(3700),
    });
    if (origin === musicBrainz && [429, 503].includes(response.status)) {
      const seconds = Number(response.headers.get('Retry-After'));
      const cooldown = Number.isFinite(seconds) && seconds > 0 ? Math.min(seconds * 1000, 600_000) : 4000;
      nextMusicBrainzRead = Math.max(nextMusicBrainzRead, Date.now() + cooldown);
    }
    if (!response.ok || Number(response.headers.get('content-length')) > maxSize) {
      await response.body?.cancel().catch(() => {});
      if (response.status === 404) return null;
      throw new Error('Public directory unavailable');
    }
    return json(response);
  }

  function coalesced(key, operation) {
    const previous = cache.get(key);
    if (previous && Date.now() - previous.time < ttl) return Promise.resolve({ ...previous, status: 'cache' });
    if (pending.has(key)) return pending.get(key);
    if (pending.size >= 4) return Promise.resolve(null);
    const result = operation().then(value => {
      const record = { value, time: Date.now(), status: 'live' };
      remember(cache, key, record);
      return record;
    }).catch(() => null).finally(() => pending.delete(key));
    pending.set(key, result);
    return result;
  }

  function musicBrainzArtist(row) {
    const name = clean(row?.name);
    if (!name || !uuid.test(row.id) || !musicTypes.has(row.type)) return null;
    return {
      key: 'musicbrainz-' + row.id, sourceId: 'musicbrainz', name,
      url: musicBrainz + '/artist/' + row.id, type: row.type,
      country: /^[A-Z]{2}$/.test(row.country ?? '') ? row.country : undefined,
      disambiguation: clean(row.disambiguation),
      aliases: (Array.isArray(row.aliases) ? row.aliases : []).slice(0, 20).map(alias => clean(alias?.name)).filter(Boolean),
    };
  }

  function appleLink(raw, region, type, id) {
    try {
      const url = new URL(raw);
      const parts = url.pathname.split('/');
      if (url.origin !== appleMusic || url.username || url.password ||
          parts[1] !== region.toLowerCase() || ![4, 5].includes(parts.length)) return null;
      if (parts[2] === type && parts.at(-1) === id) return url.origin + url.pathname;
      if (type === 'song' && parts[2] === 'album' && numberId.test(parts.at(-1)) && url.searchParams.get('i') === id) {
        return url.origin + url.pathname + '?i=' + id;
      }
      return null;
    } catch {
      return null;
    }
  }

  function appleArtist(row, region) {
    const id = String(row?.artistId ?? '');
    const name = clean(row?.artistName);
    const url = numberId.test(id) && appleLink(row?.artistLinkUrl, region, 'artist', id);
    if (!name || !url || row.wrapperType !== 'artist' || row.artistType !== 'Artist') return null;
    return {
      key: 'apple-global-' + region.toLowerCase() + '-' + id, name, sourceId: 'apple',
      url, storefront: region, genre: clean(row.primaryGenreName),
    };
  }

  function date(value) {
    const found = typeof value === 'string' && value.match(/^(\d{4})(?:-(0[1-9]|1[0-2])(?:-([0-2]\d|3[01]))?)?(?:T.*)?$/);
    if (!found || found[1] === '0000') return undefined;
    const literal = [found[1], found[2] || '01', found[3] || '01'].join('-');
    const parsed = new Date(literal);
    return Number.isFinite(+parsed) && parsed.toISOString().slice(0, 10) === literal
      ? [found[1], found[2], found[3]].filter(Boolean).join('-') : undefined;
  }

  function distinct(rows) {
    return [...new Map(rows.filter(Boolean).map(row => [row.key ?? row.id, row])).values()];
  }

  function searchResult(record) {
    const artists = (record?.value ?? []).map(row => ({ ...row, sourceStatus: record.status }));
    for (const row of artists) remember(seen, row.key, row);
    return {
      artists, available: Boolean(record),
      status: record ? artists.length ? record.status : 'empty' : 'unavailable',
      fetchedAt: record ? new Date(record.time).toISOString() : null,
    };
  }

  async function search(raw) {
    const term = clean(raw, 80).normalize('NFKC').replace(/\s+/g, ' ');
    if (Array.from(term).length < 2 || !/\p{L}/u.test(term)) return { ...searchResult(null), status: 'empty' };
    const needle = normalized(term);
    const escaped = term.replace(/["\\]/g, '\\$&');
    const music = await coalesced('mb-search:' + term.toLowerCase(), async () => {
      const body = await request(musicBrainz, '/ws/2/artist', {
        query: 'artist:"' + escaped + '" OR alias:"' + escaped + '"', fmt: 'json', limit: '12',
      });
      if (!Array.isArray(body?.artists)) throw new Error('Invalid MusicBrainz search');
      return distinct(body.artists.slice(0, 12).filter(row => Number(row?.score) >= 60).map(musicBrainzArtist))
        .sort((a, b) => Number(normalized(b.name) === needle) - Number(normalized(a.name) === needle)).slice(0, 10);
    });
    if (music?.value.length) return searchResult(music);
    const region = storefront(term);
    const apple = await coalesced('apple-search:' + region + ':' + term.toLowerCase(), async () => {
      const body = await request(itunes, '/search', {
        term, country: region, media: 'music', entity: 'musicArtist', limit: '15',
      });
      if (!Array.isArray(body?.results)) throw new Error('Invalid public Apple search');
      const rows = distinct(body.results.slice(0, 15).map(row => appleArtist(row, region)));
      const matches = rows.filter(row => normalized(row.name).includes(needle));
      return matches.length ? matches.slice(0, 10) : rows.slice(0, 1).map(row => ({ ...row, match: 'provider-related' }));
    });
    return searchResult(apple ?? music);
  }

  function detailsResult(key, sourceId, artist, songs, status, time, url) {
    const fetchedAt = time ? new Date(time).toISOString() : null;
    return {
      key, scope: 'global',
      catalogs: [{ key, sourceId, artist, songs, status, fetchedAt, sourceUrl: url, storefront: artist?.storefront }],
      checkedAt: fetchedAt, observations: [], history: [],
    };
  }

  async function musicDetails(key, id) {
    const url = musicBrainz + '/artist/' + id;
    const identity = await coalesced(key, async () => {
      const body = await request(musicBrainz, '/ws/2/artist/' + id, { fmt: 'json' });
      if (body === null) return null;
      const row = body.id === id ? musicBrainzArtist(body) : null;
      if (!row) throw new Error('Unexpected MusicBrainz identity');
      return row;
    });
    if (identity && !identity.value) return null;
    const prior = seen.get(key);
    const artist = identity?.value ? { ...identity.value, sourceStatus: identity.status } : prior;
    if (!artist) return detailsResult(key, 'musicbrainz', null, [], 'unavailable', null, url);
    const works = await coalesced(key + ':works', async () => {
      const body = await request(musicBrainz, '/ws/2/recording', { artist: id, inc: 'artist-credits', fmt: 'json', limit: '18' });
      if (!Array.isArray(body?.recordings)) throw new Error('Invalid MusicBrainz recordings');
      return distinct(body.recordings.slice(0, 18).map(row => {
        const title = clean(row?.title, 200);
        if (!title || !uuid.test(row.id) || row.video === true ||
            !Array.isArray(row['artist-credit']) || !row['artist-credit'].some(credit => credit?.artist?.id === id)) return null;
        return {
          id: row.id, title, url: musicBrainz + '/recording/' + row.id,
          releaseDate: date(row['first-release-date']), disambiguation: clean(row.disambiguation),
        };
      }));
    });
    const songs = works?.value ?? [];
    return detailsResult(key, 'musicbrainz', artist, songs, works ? songs.length ? works.status : 'empty' : 'unavailable', works?.time, url);
  }

  async function appleDetails(key, region, id) {
    const url = appleMusic + '/' + region.toLowerCase() + '/artist/' + id;
    const result = await coalesced(key, async () => {
      const body = await request(itunes, '/lookup', { id, country: region, media: 'music', entity: 'song', limit: '18' });
      if (!Array.isArray(body?.results)) throw new Error('Invalid public Apple catalogue');
      if (!body.results.length) return null;
      const artist = body.results.map(row => appleArtist(row, region)).find(row => row?.key === key);
      if (!artist) throw new Error('Unexpected Apple artist identity');
      const songs = distinct(body.results.slice(0, 19).map(row => {
        const title = clean(row?.trackName, 200);
        const idValue = String(row?.trackId ?? '');
        const trackUrl = numberId.test(idValue) && appleLink(row?.trackViewUrl, region, 'song', idValue);
        if (!title || !trackUrl || row.wrapperType !== 'track' || row.kind !== 'song' || String(row.artistId) !== id) return null;
        return { id: idValue, title, url: trackUrl, releaseDate: date(row.releaseDate), album: clean(row.collectionName, 200) };
      }));
      return { artist, songs };
    });
    if (result && !result.value) return null;
    if (!result) return detailsResult(key, 'apple', seen.get(key) ?? null, [], 'unavailable', null, url);
    const { artist, songs } = result.value;
    return detailsResult(key, 'apple', { ...artist, sourceStatus: result.status }, songs, songs.length ? result.status : 'empty', result.time, artist.url);
  }

  async function details(key) {
    if (typeof key !== 'string') return null;
    if (key.startsWith('musicbrainz-') && uuid.test(key.slice('musicbrainz-'.length))) return musicDetails(key, key.slice('musicbrainz-'.length));
    const match = key.match(/^apple-global-([a-z]{2})-([1-9]\d{0,15})$/);
    if (!match) return null;
    const region = match[1].toUpperCase();
    return stores.has(region) ? appleDetails(key, region, match[2]) : null;
  }

  window.SHENGSHI_GLOBAL_DIRECTORY = Object.freeze({ search, details });
})();
