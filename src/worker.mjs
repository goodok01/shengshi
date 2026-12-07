import { appleSource, parseApple } from './apple.mjs';
import { artistDetails } from './catalog.mjs';
import { isGlobalArtistKey, readGlobalArtist, searchGlobalArtists } from './global-artists.mjs';
import { libraryCoverage, readArtistLibrary } from './artist-library.mjs';
import { saveChartObservations } from './chart-history.mjs';
import { waitForQQSlot } from './qq-requests.mjs';
import { qqBoards, qqSource, qqUserAgent, parseQQ } from './qq.mjs';
import { loadActivity, rememberSource } from './activity-data.mjs';
import { searchPrograms } from './tvmaze.mjs';
import { loadDomesticSchedule } from './tv-schedule.mjs';
import { files, snapshots, boardSnapshots, activitySeed, scheduleSnapshot } from 'virtual:site-assets';

const upstreams = [
  ...[qqSource, ...qqBoards].map(source => ({
    source,
    parse: parseQQ,
    read: response => response.text(),
    ttl: 900,
  })),
  {
    source: appleSource,
    parse: parseApple,
    type: 'application/json',
    read: response => response.json(),
    ttl: 300,
  },
];
const inFlight = new Map();
function chartKey(source) {
  return source.boardKey ?? source.id;
}

function json(value, headers = {}, status = 200) {
  return new Response(JSON.stringify(value), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', ...headers },
  });
}

async function fetchChart(upstream) {
  const { source, parse, type, read } = upstream;
  const headers = { 'user-agent': qqUserAgent };
  if (type) headers.accept = type;
  if (source.id === 'qq') await waitForQQSlot();
  const response = await fetch(source.feedUrl, {
    headers,
    signal: AbortSignal.timeout(7000),
  });
  if (!response.ok) throw new Error(source.name + ' returned ' + response.status);
  return parse(await read(response), new Date().toISOString(), source);
}

async function loadChart(upstream, request, context, manual) {
  const { source, ttl } = upstream;
  const cache = globalThis.caches?.default;
  const id = chartKey(source);
  const key = new Request(new URL('/internal/charts-cache/' + id, request.url));

  if (cache && (!manual || source.id === 'qq')) {
    try {
      const cached = await cache.match(key);
      if (cached) return await cached.json();
    } catch {
      // Retrieval can proceed when the edge cache is unavailable.
    }
  }

  let pending = inFlight.get(id);
  if (!pending) {
    pending = fetchChart(upstream).then(result => {
      if (cache && context) {
        context.waitUntil(cache.put(key, json(result, {
          'cache-control': `public, max-age=${ttl}`,
        })).catch(() => {}));
      }
      return result;
    }).finally(() => inFlight.delete(id));
    inFlight.set(id, pending);
  }
  return pending;
}

async function charts(request, context) {
  const manual = new URL(request.url).searchParams.get('refresh') === '1';
  const outcomes = await Promise.allSettled(upstreams.map(upstream => loadChart(upstream, request, context, manual)));
  const live = new Map(outcomes.filter(outcome => outcome.status === 'fulfilled').map(({ value }) => [chartKey(value), value]));
  const current = snapshot => {
    const refreshed = live.get(chartKey(snapshot));
    return refreshed ? { ...refreshed, status: 'live' } : { ...snapshot, status: 'snapshot' };
  };
  const sources = snapshots.map(current);
  const boards = boardSnapshots.map(current);
  for (const board of [...sources, ...boards]) rememberChartHealth(board);
  const responses = [...sources, ...boards];
  const status = responses.every(source => source.status === 'live') ? 'live'
    : responses.some(source => source.status === 'live') ? 'mixed' : 'snapshot';
  return json({ sources, boards }, { 'cache-control': 'no-store', 'x-shengshi-data-status': status });
}

function rememberChartHealth(board) {
  const sourceId = board.id === 'apple' ? 'apple-charts'
    : board.boardKey === 'qq-4' ? 'qq-index'
    : board.boardKey === 'qq-60' ? 'qq-douyin-board' : null;
  if (sourceId) rememberSource(sourceId, { status: board.status, lastFetchedAt: board.fetchedAt });
}

async function checkChartSources(request, context) {
  const targets = upstreams.filter(({ source }) => source.id === 'apple' || ['qq-4', 'qq-60'].includes(source.boardKey));
  await Promise.allSettled(targets.map(async upstream => {
    try {
      rememberChartHealth({ ...await loadChart(upstream, request, context), status: 'live' });
    } catch {
      const saved = [...snapshots, ...boardSnapshots].find(board => chartKey(board) === chartKey(upstream.source));
      if (saved) rememberChartHealth({ ...saved, status: 'snapshot' });
    }
  }));
}

const pageTitles = {
  zh: '歌手研究 · 声势',
  en: 'Singer research · Shengshi',
  es: 'Investigación de cantantes · Shengshi',
  fr: 'Recherche sur les chanteurs · Shengshi',
  ru: 'Исследование исполнителей · Shengshi',
  ar: 'أبحاث المغنين · Shengshi',
  eo: 'Esploro pri kantistoj · Shengshi',
};

export default {
  async fetch(request, env, context) {
    const url = new URL(request.url);
    const routePrefix = url.pathname.match(/^\/(?:(zh|en|es|fr|ru|ar|eo)\/)?see(?=\/|$)/);
    const basePath = routePrefix?.[0] ?? '';
    const locale = routePrefix?.[1] ?? 'en';
    if (basePath) url.pathname = url.pathname.slice(basePath.length) || '/';
    if (request.method !== 'GET' && request.method !== 'HEAD') {
      return new Response('Method Not Allowed', { status: 405, headers: { allow: 'GET, HEAD' } });
    }
    const { pathname } = url;
    if (pathname === '/api/sources' || pathname === '/api/activity' || pathname === '/api/programs' || pathname === '/api/program-schedule') {
      const noStore = { 'cache-control': 'no-store' };
      let body;
      if (pathname === '/api/programs') {
        body = await searchPrograms(url.searchParams.get('q'), { context, origin: url.origin });
        if (body.fetchedAt || body.status === 'unavailable') {
          rememberSource('tvmaze', { status: body.status, lastFetchedAt: body.fetchedAt });
        }
      } else if (pathname === '/api/program-schedule') {
        body = await loadDomesticSchedule({ context, origin: url.origin });
        const age = Date.now() - Date.parse(scheduleSnapshot.fetchedAt);
        if (body.status === 'unavailable' && age >= 0 && age < 3 * 24 * 60 * 60 * 1000) {
          body = { ...scheduleSnapshot, status: 'snapshot' };
        }
      } else {
        if (pathname === '/api/sources') await checkChartSources(request, context);
        body = await loadActivity({ context, origin: url.origin, seed: activitySeed });
        if (pathname === '/api/sources') {
          body = { sources: body.sources, metrics: body.metrics };
        } else if (url.searchParams.has('artist')) {
          body = { ...body, records: body.records.filter(record => record.artistKey === url.searchParams.get('artist')) };
        }
      }
      const response = json(body, noStore);
      return request.method === 'HEAD' ? new Response(null, response) : response;
    }

    if (pathname === '/api/library-coverage') {
      const response = json(await libraryCoverage(), { 'cache-control': 'no-store' });
      return request.method === 'HEAD' ? new Response(null, response) : response;
    }

    if (pathname.startsWith('/api/artist-data/')) {
      const key = pathname.slice('/api/artist-data/'.length);
      const refresh = url.searchParams.get('refresh') === '1';
      const payload = isGlobalArtistKey(key) ? await readGlobalArtist(key, { refresh })
        : await readArtistLibrary(key, { db: env?.DB, refresh, context, origin: url.origin });
      const response = json(payload ?? { error: 'artist_not_found' }, { 'cache-control': 'no-store' }, payload ? 200 : 404);
      return request.method === 'HEAD' ? new Response(null, response) : response;
    }

    if (pathname === '/api/charts' || pathname === '/api/artists' || pathname.startsWith('/api/artists/')) {
      let response;
      if (pathname === '/api/charts') {
        response = await charts(request, context);
        if (request.method === 'GET' && env?.DB && context?.waitUntil) {
          context.waitUntil(response.clone().json().then(value => saveChartObservations(env.DB, value)).catch(() => {}));
        }
      } else if (pathname === '/api/artists') {
        response = json(await searchGlobalArtists(url.searchParams.get('q')), { 'cache-control': 'no-store' });
      } else {
        const result = await artistDetails(pathname.slice('/api/artists/'.length));
        const status = result.artist ? 200 : result.status === 'unavailable' ? 503 : 404;
        response = json(result, { 'cache-control': 'no-store' }, status);
      }
      return request.method === 'HEAD' ? new Response(null, response) : response;
    }

    const file = files[pathname === '/' ? '/index.html' : pathname];
    if (!file) return new Response('Not Found', { status: 404 });
    const [type, data, binary] = file;
    const headers = {
      'content-type': type,
      'cache-control': pathname.startsWith('/assets/') ? 'public, max-age=86400' : 'no-cache',
      'x-content-type-options': 'nosniff',
    };
    const canonical = 'https://liuhe.ng/' + locale + '/see';
    const base = (basePath ? `<base href="${basePath}/">` : '') + `<link rel="canonical" href="${canonical}">`;
    const heading = pageTitles[locale];
    const body = binary ? Uint8Array.from(atob(data), character => character.charCodeAt(0))
      : type.startsWith('text/html') ? data.replace('<!-- SITE_BASE -->', base)
        .replace('<title>歌手研究 · 声势</title>', `<title>${heading}</title>`)
        .replace('<html lang="zh-CN">', `<html lang="${locale === 'zh' ? 'zh-CN' : locale}" dir="${locale === 'ar' ? 'rtl' : 'ltr'}" data-locale="${locale}">`)
        .replace(`data-locale="${locale}" lang=`, `data-locale="${locale}" aria-current="page" lang=`)
        .replace('class="site-language-home" href="https://liuhe.ng/zh"', `class="site-language-home" href="https://liuhe.ng/${locale}"`)
      : data;
    return new Response(request.method === 'HEAD' ? null : body, { headers });
  },
};
