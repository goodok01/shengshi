export const fujianScheduleUrl = 'https://wlt.fujian.gov.cn/zwgk/sjfb/jyxyyh/';

const origin = new URL(fujianScheduleUrl).origin;
const sourceName = '福建省文化和旅游厅';
const noticePath = /^\/zwgk\/sjfb\/jyxyyh\/\d{6}\/t(\d{8})_\d+\.htm$/;
const artistKeyPattern = /^[A-Za-z0-9][A-Za-z0-9_-]{0,79}$/;
const maxBytes = 600_000;
const maxNotices = 4;
const maxRows = 250;
const freshFor = 4 * 60 * 60 * 1000;
const retryAfter = 30 * 60 * 1000;
const headerFields = {
  title: ['活动名称', '演出名称'],
  city: ['区域', '地区'],
  date: ['举办时间', '演出时间', '演出开始时间', '活动时间'],
  dateEnd: ['演出结束时间'],
  venue: ['举办地点', '演出地址', '演出地点'],
  organizer: ['举办单位', '公司名称'],
  performer: ['演员或团体名称', '主要演员', '演员名称', '参演艺人'],
  status: ['状态', '备注'],
};
const entityValues = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', middot: '·', ndash: '–', mdash: '—' };
let cached;
let attemptedAt = 0;
let waiting;

function htmlText(markup) {
  return String(markup || '')
    .replace(/<br\s*\/?>|<\/(?:p|div)>/gi, ' ')
    .replace(/<[^>]*>/g, '')
    .replace(/&(#x[\da-f]+|#\d+|[a-z]+);/gi, (entity, key) => {
      const lower = key.toLowerCase();
      if (Object.hasOwn(entityValues, lower)) return entityValues[lower];
      const code = lower.startsWith('#x') ? parseInt(lower.slice(2), 16) : lower.startsWith('#') ? Number(lower.slice(1)) : NaN;
      return Number.isInteger(code) && code >= 32 && code <= 0x10ffff ? String.fromCodePoint(code) : entity;
    })
    .replace(/\s+/g, ' ').trim();
}

function cleaned(input) {
  return typeof input === 'string' ? input.normalize('NFKC').trim() : '';
}

function isoDate(year, month, day) {
  const y = Number(year), m = Number(month), d = Number(day);
  if (!Number.isInteger(y) || y < 2000 || y > 2099 ||
      !Number.isInteger(m) || m < 1 || m > 12 || !Number.isInteger(d) || d < 1 || d > 31) return '';
  const result = [y, String(m).padStart(2, '0'), String(d).padStart(2, '0')].join('-');
  return new Date(result).toISOString().slice(0, 10) === result ? result : '';
}

function releaseDate(url) {
  const digits = new URL(url).pathname.match(noticePath)?.[1];
  return digits ? isoDate(digits.slice(0, 4), digits.slice(4, 6), digits.slice(6, 8)) : '';
}

export function parseFujianScheduleIndex(html) {
  if (typeof html !== 'string' || html.length > maxBytes) return [];
  const notices = new Map();
  const anchors = html.matchAll(/<a\b[^>]*\bhref\s*=\s*["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi);
  for (const [, href, markup] of anchors) {
    const title = cleaned(htmlText(markup));
    const date = title.match(/^(?:(20\d{2})\s*年\s*)?(\d{1,2})\s*月演出活动查询表$/);
    if (!date) continue;
    let link;
    try { link = new URL(htmlText(href), fujianScheduleUrl); } catch { continue; }
    if (link.origin !== origin || link.search || link.hash || link.username || link.password || !noticePath.test(link.pathname)) continue;
    const publishedDate = releaseDate(link.href);
    const year = Number(date[1] || publishedDate.slice(0, 4));
    const month = Number(date[2]);
    if (!publishedDate || !isoDate(year, month, 1)) continue;
    notices.set(link.href, { url: link.href, title, year, month, publishedDate });
  }
  return [...notices.values()].sort((a, b) =>
    b.year - a.year || b.month - a.month || b.publishedDate.localeCompare(a.publishedDate)).slice(0, maxNotices);
}

function identifyHeader(cells) {
  const normalized = cells.map(cell => cleaned(cell).replace(/\s+/g, ''));
  const fields = Object.fromEntries(Object.entries(headerFields).map(([key, labels]) =>
    [key, normalized.findIndex(value => labels.includes(value))]));
  return fields.title >= 0 && fields.date >= 0 && fields.venue >= 0 ? fields : null;
}

function datePeriods(input, notice) {
  const value = cleaned(input);
  const matches = [...value.matchAll(/(?:(20\d{2})\s*年\s*)?(\d{1,2})\s*月\s*(\d{1,2})\s*日|(20\d{2})\s*[-/.]\s*(\d{1,2})\s*[-/.]\s*(\d{1,2})/g)];
  const range = /^\s*(?:至|到|[-~～—–])\s*$/;
  const continuation = /^\s*(至|到|[-~～—–、,，])\s*(\d{1,2})\s*日/;
  const periods = [];
  let endIndex = 0;
  let lastDate = '';
  let valid = true;

  function add(date, separation) {
    if (!date) {
      valid = false;
      return;
    }
    if (lastDate && range.test(separation) && date >= lastDate) {
      periods.at(-1).dateEnd = date;
    } else {
      periods.push({ date });
    }
    lastDate = date;
  }

  for (const match of matches) {
    const year = match[1] || match[4] || lastDate.slice(0, 4) || notice.year;
    add(isoDate(year, match[2] || match[5], match[3] || match[6]), value.slice(endIndex, match.index));
    endIndex = match.index + match[0].length;
  }
  if (lastDate) {
    let tail = value.slice(endIndex);
    for (let suffix = tail.match(continuation); suffix; suffix = tail.match(continuation)) {
      const [year, month] = lastDate.split('-');
      add(isoDate(year, month, suffix[2]), suffix[1]);
      tail = tail.slice(suffix[0].length);
    }
  }
  return valid ? periods : [];
}

export function parseFujianSchedulePage(html, notice) {
  if (typeof html !== 'string' || html.length > maxBytes || !notice?.url) return { recognized: false, rows: [] };
  const rows = [];
  let recognized = false;
  for (const [, table] of html.matchAll(/<table\b[^>]*>([\s\S]*?)<\/table>/gi)) {
    let fields;
    for (const [, row] of table.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)) {
      const cells = [...row.matchAll(/<(td|th)\b[^>]*>([\s\S]*?)<\/\1>/gi)].map(([, , cell]) => htmlText(cell));
      const header = identifyHeader(cells);
      if (header) {
        fields = header;
        recognized = true;
        continue;
      }
      if (!fields || rows.length >= maxRows) continue;
      const title = cells[fields.title];
      const dateText = cells[fields.date];
      const periods = datePeriods(dateText, notice);
      const separateEnd = datePeriods(cells[fields.dateEnd], notice)[0]?.date;
      if (!title || title.length > 240 || !periods.length) continue;
      const noticeText = [title, dateText, cells[fields.status]].filter(Boolean).join(' ');
      const cancelled = /(?:演出取消|活动取消|取消演出|已取消|取消举办|取消举行|[（(]\s*取消\s*[）)])/.test(noticeText) ||
        cleaned(cells[fields.status]) === '取消';
      const rescheduled = /(?:改期(?:至|为)|延期(?:至|举行|举办)|[（(]\s*(?:改期|延期)\s*[）)])/.test(noticeText);
      for (const period of periods) {
        if (rows.length >= maxRows) break;
        const { date } = period;
        const dateEnd = (periods.length === 1 ? separateEnd : '') || period.dateEnd || date;
        if (dateEnd < date) continue;
        rows.push({
          title, date, dateEnd: dateEnd === date ? '' : dateEnd,
          city: cells[fields.city] || '', venue: cells[fields.venue] || '', organizer: cells[fields.organizer] || '',
          performer: cells[fields.performer] || '', status: cancelled ? 'cancelled' : 'announced',
          rescheduled, sourceUrl: notice.url,
        });
      }
    }
  }
  return { recognized, rows };
}

function nameKey(name) {
  return cleaned(name).toLocaleLowerCase('zh-CN').replace(/\s+/g, ' ');
}

function rosterByName(artistRoster) {
  const artists = new Map();
  for (const artist of Array.isArray(artistRoster) ? artistRoster : []) {
    const name = cleaned(artist?.name);
    const key = nameKey(name);
    if (!key || !artistKeyPattern.test(artist?.key ?? '') || name.length > 80) continue;
    const alternate = /^(?:[a-z\d]+ )(?:[a-z\d]+ ?)+$/.test(key) && key.length >= 6 ? key.replace(/ /g, '') : null;
    for (const spelling of new Set([key, alternate].filter(Boolean))) {
      const previous = artists.get(spelling);
      const identity = { key: artist.key, name: artist.name };
      artists.set(spelling, artists.has(spelling) && previous?.key !== artist.key ? null : identity);
    }
  }
  return artists;
}

function headliner(title, name) {
  if (Array.from(name).length <= 1 ||
      !/(?:演唱会|音乐会|音乐节|歌友会|音乐现场)/.test(title) ||
      /(?:致敬|模仿|翻唱|纪念)[^，、。]*?(?:演唱会|音乐会|音乐节|歌友会)/.test(title)) return false;

  let start = title.indexOf(name);
  while (start >= 0) {
    const left = title.slice(0, start);
    const right = title.slice(start + name.length);
    const boundaryBefore = left === '' || /[\s!！?？()（）[\]【】《》「」『』“”‘’"'：:，,、·\-‐—~～]$/.test(left) ||
      /(?:^|[^\p{L}\d])20\d{2}$/.test(left);
    const boundaryAfter = !right || /^(?:[\s《「『“"（(]|20\d{2}|巡回|世界|全国|个人|演唱会|音乐会|音乐节|歌友会|音乐现场)/.test(right);
    if (boundaryBefore && boundaryAfter) return true;
    start = title.indexOf(name, start + name.length);
  }
  return false;
}

export function linkFujianArtists(rows, artistRoster) {
  const roster = rosterByName(artistRoster);
  const namedArtists = [...roster.entries()].filter(([, artist]) => artist);
  const events = new Map();
  for (const row of rows) {
    const matches = row.performer
      ? [...new Set(cleaned(row.performer).split(/[,，、;；/]/).map(nameKey))].map(name => roster.get(name)).filter(Boolean)
      : namedArtists.filter(([name]) => headliner(nameKey(row.title), name)).map(([, artist]) => artist);
    for (const artist of matches) {
      const context = [row.status === 'cancelled' ? '主管部门原文注明取消' :
        row.rescheduled ? '主管部门原文注明改期或延期' : '主管部门公开排期', row.city, row.venue, row.organizer]
        .filter(Boolean).join(' · ').slice(0, 400);
      const record = {
        artistKey: artist.key, artistName: artist.name, type: 'performance', market: 'mainland',
        title: row.title, date: row.date, dateEnd: row.dateEnd, status: row.status, context, sourceName, sourceUrl: row.sourceUrl,
      };
      const key = [artist.key, row.date, nameKey(row.title)].join('\u001f');
      if (!events.has(key) || row.status === 'cancelled') events.set(key, record);
    }
  }
  return [...events.values()].sort((a, b) => b.date.localeCompare(a.date) || a.title.localeCompare(b.title, 'zh-CN'));
}

async function officialHtml(url, signal, fetchImpl) {
  const response = await fetchImpl(url, {
    headers: { accept: 'text/html' }, redirect: 'error', signal,
  });
  const returnedUrl = response.url || url;
  if (!response.ok || returnedUrl !== url ||
      Number(response.headers.get('content-length')) > maxBytes ||
      !/text\/html|application\/xhtml\+xml/i.test(response.headers.get('content-type') || '') || !response.body) {
    throw new Error('Fujian schedule unavailable.');
  }
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let bytes = 0;
  let markup = '';
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > maxBytes) throw new Error('Fujian schedule exceeded response limit.');
      markup += decoder.decode(value, { stream: true });
    }
    return markup + decoder.decode();
  } finally {
    if (bytes > maxBytes) await reader.cancel().catch(() => {});
    reader.releaseLock();
  }
}

async function readFujian(fetchImpl) {
  const signal = AbortSignal.timeout(8000);
  const notices = parseFujianScheduleIndex(await officialHtml(fujianScheduleUrl, signal, fetchImpl));
  if (!notices.length) throw new Error('Fujian published schedules not found.');

  const results = await Promise.allSettled(notices.map(async notice => {
    const page = parseFujianSchedulePage(await officialHtml(notice.url, signal, fetchImpl), notice);
    if (!page.recognized) throw new Error('Fujian schedule table not recognized.');
    return page.rows;
  }));
  const successful = results.filter(result => result.status === 'fulfilled').length;
  if (!successful) throw new Error('Fujian schedule tables unavailable.');

  const pages = new Map(results.flatMap((result, index) => {
    const url = notices[index].url;
    if (result.status === 'fulfilled') return [[url, result.value]];
    return cached?.pages.has(url) ? [[url, cached.pages.get(url)]] : [];
  }));
  return {
    status: successful === notices.length ? 'live' : 'mixed',
    checkedAt: new Date().toISOString(),
    latestPublishedDate: notices.map(notice => notice.publishedDate).sort().at(-1),
    noticesChecked: successful,
    pages,
  };
}

function result(snapshot, status, artistRoster) {
  return {
    status, checkedAt: snapshot?.checkedAt ?? null, latestPublishedDate: snapshot?.latestPublishedDate ?? null,
    noticesChecked: snapshot?.noticesChecked ?? 0, sourceUrl: fujianScheduleUrl,
    records: snapshot ? linkFujianArtists([...snapshot.pages.values()].flat(), artistRoster) : [],
  };
}

export async function loadFujianEvents({ artistRoster, fetchImpl = fetch } = {}) {
  const now = Date.now();
  if (cached && now - Date.parse(cached.checkedAt) < freshFor) {
    return result(cached, cached.status === 'mixed' ? 'mixed' : 'cache', artistRoster);
  }
  if (!waiting && now - attemptedAt < retryAfter) return result(cached, cached ? 'stale' : 'unavailable', artistRoster);
  if (!waiting) {
    attemptedAt = now;
    waiting = readFujian(fetchImpl).then(snapshot => { cached = snapshot; return snapshot; }).finally(() => { waiting = null; });
  }
  try {
    const snapshot = await waiting;
    return result(snapshot, snapshot.status, artistRoster);
  } catch {
    return result(cached, cached ? 'stale' : 'unavailable', artistRoster);
  }
}
