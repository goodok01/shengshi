const wikidataApi = 'https://www.wikidata.org/w/api.php';
const listenBrainzApi = 'https://api.listenbrainz.org/1';
const userAgent = 'ShengshiMusicCharts/1.0 (https://liuhe.ng/see; public artist metadata)';
const languages = 'zh|zh-hans|zh-hant|zh-cn|zh-tw|en';
const maxPending = 4;
const maxEntries = 200;
const day = 24 * 60 * 60 * 1000;
const hour = 60 * 60 * 1000;
const wikidata = { interval: 400, next: 0, retryAt: 0 };
const listenBrainz = { interval: 1000, next: 0, retryAt: 0 };
const candidateCache = new Map();
const candidateInFlight = new Map();
const communityCache = new Map();
const communityInFlight = new Map();

const verifiedMusicBrainz = new Map([
  ['apple-369227516', '06a46a47-fe95-4f45-a3a9-760b905510e7'],
  ['qq-000NUoMp2WAEpO', '06a46a47-fe95-4f45-a3a9-760b905510e7'],
  ['apple-160809474', 'a7d64787-c8ae-4aee-a365-30c5a8e91fe3'],
  ['qq-002J4UUk29y8BY', 'a7d64787-c8ae-4aee-a365-30c5a8e91fe3'],
  // 张杰（中国大陆歌手）: Wikidata Q493196, P2850/P10410/P434.
  ['apple-368669716', '9249dd1d-68dd-4fcd-8dcb-c3104791032d'],
  ['qq-002azErJ0UcDN6', '9249dd1d-68dd-4fcd-8dcb-c3104791032d'],
  // 周深: Wikidata Q48935983, P2850/P10410/P434.
  ['apple-1154054707', 'b8582c50-2e88-4d2e-a064-d287d6276be5'],
  ['qq-003fA5G40k6hKc', 'b8582c50-2e88-4d2e-a064-d287d6276be5'],
]);
const artistTypes = new Set(['Q5', 'Q215380', 'Q5741069', 'Q2088357']);
const platformProperties = [
  { code: 'P2850', sourceId: 'apple', pattern: /^[1-9]\d{0,15}$/, url: id => `https://music.apple.com/cn/artist/${id}` },
  { code: 'P10410', sourceId: 'qq', pattern: /^[A-Za-z0-9]{14}$/, url: id => `https://y.qq.com/n/ryqq_v2/singer/${id}` },
];

function clean(value) {
  return typeof value === 'string' ? value.trim() : '';
}

function normalize(value) {
  return clean(value).normalize('NFKC').replace(/\s+/g, ' ').toLocaleLowerCase('zh-CN');
}

function limitedSeconds(value) {
  const seconds = Number(value);
  return Number.isFinite(seconds) && seconds > 0 ? Math.min(seconds, 600) : 0;
}

async function requestJson(url, source) {
  const now = Date.now();
  if (source.retryAt > now) throw new Error('公共数据源暂时限流');
  const slot = Math.max(now, source.next);
  source.next = slot + source.interval;
  if (slot > now) await new Promise(resolve => setTimeout(resolve, slot - now));
  if (source.retryAt > Date.now()) throw new Error('公共数据源暂时限流');

  const response = await fetch(url, {
    headers: { accept: 'application/json', 'user-agent': userAgent },
    signal: AbortSignal.timeout(6000),
  });
  if (response.status === 429 || response.headers.get('x-ratelimit-remaining') === '0') {
    const wait = limitedSeconds(response.headers.get('retry-after')) || limitedSeconds(response.headers.get('x-ratelimit-reset-in')) || 60;
    source.retryAt = Date.now() + wait * 1000;
  }
  if (!response.ok) throw new Error(`公共数据源返回 HTTP ${response.status}`);
  return response.json();
}

async function wikidataRequest(parameters) {
  const url = new URL(wikidataApi);
  url.search = new URLSearchParams({ format: 'json', maxlag: '5', ...parameters });
  const result = await requestJson(url, wikidata);
  if (result?.error) {
    if (result.error.code === 'maxlag') wikidata.retryAt = Date.now() + 60 * 1000;
    throw new Error('维基数据暂不可用');
  }
  return result;
}

function statementValues(entity, property) {
  const statements = entity?.claims?.[property];
  if (!Array.isArray(statements)) return [];
  return statements.filter(statement => statement?.rank !== 'deprecated' && statement?.mainsnak?.snaktype === 'value')
    .map(statement => statement.mainsnak.datavalue?.value);
}

function exactEntityName(entity, normalized) {
  const names = [
    ...Object.values(entity?.labels ?? {}).map(item => item?.value),
    ...Object.values(entity?.aliases ?? {}).flatMap(items => Array.isArray(items) ? items.map(item => item?.value) : []),
  ];
  return names.find(name => normalize(name) === normalized);
}

function candidatesFor(entity, normalized) {
  const name = exactEntityName(entity, normalized);
  if (!name || !/^Q[1-9]\d{0,14}$/.test(entity?.id) || !statementValues(entity, 'P31').some(value => artistTypes.has(value?.id))) {
    return [];
  }

  const evidenceUrl = `https://www.wikidata.org/wiki/${entity.id}`;
  return platformProperties.flatMap(({ code, sourceId, pattern, url }) => statementValues(entity, code)
    .filter(id => typeof id === 'string' && pattern.test(id))
    .map(id => ({ key: `${sourceId}-${id}`, sourceId, name, url: url(id), evidenceUrl })));
}

async function searchWikidata(name, normalized) {
  const found = await wikidataRequest({
    action: 'wbsearchentities', search: name, language: /\p{Script=Han}/u.test(name) ? 'zh' : 'en',
    uselang: 'zh-cn', type: 'item', limit: '8',
  });
  if (!Array.isArray(found?.search)) throw new Error('维基数据搜索响应无效');
  const ids = [...new Set(found.search.map(item => item?.id).filter(id => typeof id === 'string' && /^Q[1-9]\d{0,14}$/.test(id)))];
  if (!ids.length) return [];

  const details = await wikidataRequest({
    action: 'wbgetentities', ids: ids.join('|'), props: 'labels|aliases|claims', languages,
  });
  if (!details?.entities || typeof details.entities !== 'object') throw new Error('维基数据艺人详情响应无效');
  const foundCandidates = ids.flatMap(id => candidatesFor(details.entities[id], normalized));
  return [...new Map(foundCandidates.map(candidate => [candidate.key, candidate])).values()].slice(0, 12);
}

export async function lookupOpenArtistCandidates(value) {
  const name = clean(value);
  const normalized = normalize(name);
  if (!normalized || name.length > 80 || /[\u0000-\u001f\u007f]/.test(name)) {
    return { status: 'empty', fetchedAt: null, candidates: [] };
  }

  const prior = candidateCache.get(normalized);
  if (prior && Date.now() < prior.expiresAt) return { ...prior.result, status: prior.result.candidates.length ? 'cache' : 'empty' };
  if (candidateInFlight.has(normalized)) return candidateInFlight.get(normalized);
  const unavailable = prior?.result.candidates.length ? { ...prior.result, status: 'cache' } : { status: 'unavailable', fetchedAt: null, candidates: [] };
  if (candidateInFlight.size >= maxPending) return unavailable;

  const pending = searchWikidata(name, normalized).then(candidates => {
    const now = Date.now();
    const result = { status: candidates.length ? 'live' : 'empty', fetchedAt: new Date(now).toISOString(), candidates };
    candidateCache.delete(normalized);
    candidateCache.set(normalized, { result, expiresAt: now + (candidates.length ? day : hour) });
    if (candidateCache.size > maxEntries) candidateCache.delete(candidateCache.keys().next().value);
    return result;
  }).catch(() => unavailable).finally(() => candidateInFlight.delete(normalized));
  candidateInFlight.set(normalized, pending);
  return pending;
}

function epochDate(seconds) {
  return Number.isSafeInteger(seconds) && seconds > 0 && seconds <= 253402300799 ? new Date(seconds * 1000).toISOString() : null;
}

async function communityStats(mbid) {
  const url = `${listenBrainzApi}/stats/artist/${mbid}/listeners?range=week`;
  const { payload } = await requestJson(url, listenBrainz);
  if (payload?.artist_mbid !== mbid || payload.range !== 'week') throw new Error('ListenBrainz 艺人统计响应无效');

  const windowStart = epochDate(payload.from_ts);
  const windowEnd = epochDate(payload.to_ts);
  const observedAt = epochDate(payload.last_updated);
  if (!windowStart || !windowEnd || !observedAt || windowStart >= windowEnd || windowEnd > observedAt) {
    throw new Error('ListenBrainz 采样时间无效');
  }

  const metadata = { providerId: 'listenbrainz', observedAt, sourceUrl: url, windowStart, windowEnd };
  const figures = [
    { metricName: 'ListenBrainz 全球自愿样本收听次数', value: payload.total_listen_count, unit: '次' },
    { metricName: 'ListenBrainz 全球自愿样本听众', value: payload.total_user_count, unit: '人' },
  ];
  return figures.filter(figure => Number.isSafeInteger(figure.value) && figure.value >= 0).map(figure => ({ ...metadata, ...figure }));
}

export async function loadCommunityObservations(key) {
  const mbid = verifiedMusicBrainz.get(key);
  if (!mbid) return [];

  const prior = communityCache.get(mbid);
  if (prior && Date.now() < prior.expiresAt) return prior.observations;
  if (communityInFlight.has(mbid)) return communityInFlight.get(mbid);

  const pending = communityStats(mbid).then(observations => {
    communityCache.set(mbid, { observations, expiresAt: Date.now() + hour });
    return observations;
  }).catch(() => prior?.observations ?? []).finally(() => communityInFlight.delete(mbid));
  communityInFlight.set(mbid, pending);
  return pending;
}
