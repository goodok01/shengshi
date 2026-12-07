const api = 'https://api.tvmaze.com';
const ttl = 10 * 60 * 1000;
const staleLimit = 24 * 60 * 60 * 1000;
const cacheLimit = 64;
const searchCache = { memory: new Map(), inFlight: new Map() };
const watchCache = { memory: new Map(), inFlight: new Map() };
const attribution = 'TVmaze（CC BY-SA）';

const defaultWatches = [
  {
    id: 78021,
    title: '走马上任',
    artists: [{ name: '赵本山', key: 'qq-003BQ5tR20tHEG', creditUrl: 'https://wetv.vip/zh-cn/play/0i6i641av46a61o' }],
  },
  {
    id: 70664,
    title: '鹊刀门传奇',
    artists: [{ name: '赵本山', key: 'qq-003BQ5tR20tHEG', creditUrl: 'https://wetv.vip/zh-cn/album/2e7fai2nsnupme8' }],
  },
];
const verifiedTitles = new Map(defaultWatches.map(({ id, title }) => [id, title]));
const shanghaiDate = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Shanghai' });

const channels = new Map([
  ['Tencent QQ', '腾讯视频'], ['iQIYI', '爱奇艺'], ['Youku', '优酷'],
  ['Mango TV', '芒果TV'], ['Bilibili', '哔哩哔哩'],
]);
const statuses = new Map([
  ['Ended', '已完结'], ['Running', '播出中'], ['In Development', '待播'], ['On Hiatus', '暂停'],
]);
const kinds = new Map([
  ['Scripted', '电视剧/网剧'], ['Animation', '动画'], ['Documentary', '纪录片'],
  ['Reality', '综艺'], ['Variety', '综艺'], ['Talk Show', '综艺'], ['Game Show', '综艺'],
  ['Panel Show', '综艺'], ['Award Show', '综艺'],
]);

function searchTerm(value) {
  if (typeof value !== 'string' || /[\x00-\x1f\x7f]/.test(value)) return '';
  const trimmed = value.normalize('NFKC').trim();
  const title = trimmed.match(/[《〈「『“]([^》〉」』”]+)[》〉」』”]/)?.[1] ?? trimmed;
  return title.trim().replace(/\s+/g, ' ');
}

function httpsLink(value, domain) {
  if (typeof value !== 'string') return null;
  try {
    const url = new URL(value);
    if (url.protocol !== 'https:' || url.username || url.password) return null;
    if (domain && url.hostname !== domain) return null;
    return url.href;
  } catch {
    return null;
  }
}

async function request(path, signal, validate = Array.isArray) {
  const response = await fetch(new URL(path, api), {
    headers: { accept: 'application/json' },
    redirect: 'manual',
    signal,
  });
  if (!response.ok) throw new Error(`TVmaze returned ${response.status}`);
  const result = await response.json();
  if (!validate(result)) throw new Error('TVmaze returned invalid results');
  return result;
}

function mainlandChannel(show) {
  return [show.webChannel, show.network].find(channel => channel?.country?.code === 'CN' && typeof channel.name === 'string');
}

function explicitDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const timestamp = Date.parse(value);
  return Number.isFinite(timestamp) && new Date(timestamp).toISOString().slice(0, 10) === value ? value : null;
}

async function programFromShow(show, signal, knownTitle) {
  const aliasEntries = knownTitle ? [] : await request(`/shows/${show.id}/akas`, signal).catch(() => []);
  const names = aliasEntries.filter(alias => typeof alias?.name === 'string' && alias.name.trim());
  const title = knownTitle ?? names.find(alias => alias.country?.code === 'CN' && /\p{Script=Han}/u.test(alias.name))?.name
    ?? show.name;
  const aliases = [...new Set([show.name, ...names.map(alias => alias.name)].filter(name => name !== title))].slice(0, 12);
  const channel = mainlandChannel(show);
  return {
    id: `tvmaze-${show.id}`,
    title,
    aliases,
    premiereDate: explicitDate(show.premiered),
    status: statuses.get(show.status) ?? '状态未公开',
    kind: kinds.get(show.type) ?? '节目',
    channel: channels.get(channel.name) ?? channel.name,
    region: '中国内地',
    sourceUrl: httpsLink(show.url, 'www.tvmaze.com') ?? `https://www.tvmaze.com/shows/${show.id}`,
    officialUrl: httpsLink(show.officialSite),
  };
}

async function loadPrograms(term) {
  const signal = AbortSignal.timeout(5500);
  const rows = await request(`/search/shows?${new URLSearchParams({ q: term })}`, signal);
  const shows = rows.map(row => row?.show).filter(show => Number.isSafeInteger(show?.id) && show.id > 0 && typeof show.name === 'string' && mainlandChannel(show));
  const unique = [...new Map(shows.map(show => [show.id, show])).values()].slice(0, 6);
  const programs = await Promise.all(unique.map(show => programFromShow(show, signal)));
  return { fetchedAt: new Date().toISOString(), programs };
}

function remember(memory, term, result) {
  memory.delete(term);
  if (memory.size >= cacheLimit) memory.delete(memory.keys().next().value);
  memory.set(term, result);
}

async function readMemoryOrEdge(memory, term, cache, key) {
  const previous = memory.get(term);
  if (previous || !cache || !key) return previous;
  try {
    const response = await cache.match(key);
    return response ? await response.json() : undefined;
  } catch {
    return undefined;
  }
}

async function cachedResource({ id, path, stores, load, context, origin }) {
  const { memory, inFlight } = stores;
  const cache = globalThis.caches?.default;
  const key = cache && origin ? new Request(new URL(path, origin)) : null;
  const previous = await readMemoryOrEdge(memory, id, cache, key);
  const age = Date.now() - Date.parse(previous?.fetchedAt);
  if (age >= 0 && age < ttl) return { status: 'cache', ...previous };

  let pending = inFlight.get(id);
  if (!pending) {
    pending = load().then(result => {
      remember(memory, id, result);
      if (key && context?.waitUntil) {
        const response = new Response(JSON.stringify(result), {
          headers: { 'content-type': 'application/json', 'cache-control': `public, max-age=${staleLimit / 1000}` },
        });
        context.waitUntil(cache.put(key, response).catch(() => {}));
      }
      return result;
    }).finally(() => inFlight.delete(id));
    inFlight.set(id, pending);
  }
  try {
    return { status: 'live', ...await pending };
  } catch {
    return age >= 0 && age < staleLimit ? { status: 'cache', ...previous } : { status: 'unavailable', fetchedAt: null };
  }
}

export async function searchPrograms(query, { context, origin } = {}) {
  const term = searchTerm(query).toLowerCase();
  if (!term || term.length > 90) return { status: 'unavailable', fetchedAt: null, programs: [] };

  return {
    programs: [],
    ...await cachedResource({
      id: term,
      path: `/internal/program-cache/v1?${new URLSearchParams({ q: term })}`,
      stores: searchCache,
      load: () => loadPrograms(term),
      context,
      origin,
    }),
  };
}

async function loadWatchedProgramme(id) {
  const signal = AbortSignal.timeout(5500);
  const show = await request(`/shows/${id}`, signal, row => row?.id === id && typeof row.name === 'string' && mainlandChannel(row));
  const program = await programFromShow(show, signal, verifiedTitles.get(id));
  return { fetchedAt: new Date().toISOString(), program };
}

function creditsFor(watch, program, today) {
  if (!program?.premiereDate) return [];
  const broadcast = ['已完结', '播出中', '暂停'].includes(program.status) && program.premiereDate <= today;
  return watch.artists.map(artist => ({
    artistKey: artist.key,
    artistName: artist.name,
    type: 'appearance',
    date: program.premiereDate,
    title: `《${program.title}》`,
    context: `${program.channel} · ${program.kind} · 首播日期`,
    status: broadcast ? 'aired' : 'announced',
    sourceName: attribution,
    sourceUrl: program.sourceUrl,
    references: [
      { name: '参演署名凭证', url: artist.creditUrl },
      ...(program.officialUrl && program.officialUrl !== artist.creditUrl ? [{ name: '官方播出页', url: program.officialUrl }] : []),
    ],
  }));
}

export async function loadProgramWatches({ context, origin } = {}) {
  const watches = defaultWatches;
  const outcomes = await Promise.all(watches.map(({ id }) => cachedResource({
    id,
    path: `/internal/program-watch-cache/v1/${id}`,
    stores: watchCache,
    load: () => loadWatchedProgramme(id),
    context,
    origin,
  })));
  const checkedAt = new Date().toISOString();
  const today = shanghaiDate.format(new Date(checkedAt));
  const checks = outcomes.map(({ status, fetchedAt, program }, index) => {
    const { id } = watches[index];
    return {
      id,
      programId: `tvmaze-${id}`,
      title: program?.title ?? verifiedTitles.get(id) ?? `TVmaze #${id}`,
      date: program?.premiereDate ?? null,
      status,
      sourceName: attribution,
      sourceUrl: program?.sourceUrl ?? `https://www.tvmaze.com/shows/${id}`,
      channel: program?.channel ?? null,
      officialUrl: program?.officialUrl ?? null,
      fetchedAt,
    };
  });
  const states = new Set(checks.map(check => check.status));
  return {
    status: states.size === 1 ? checks[0].status : 'mixed',
    checkedAt,
    checks,
    records: outcomes.flatMap(({ program }, index) => creditsFor(watches[index], program, today)),
  };
}
