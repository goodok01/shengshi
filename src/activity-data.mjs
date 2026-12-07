import { loadProgramWatches } from './tvmaze.mjs';
import { loadFujianEvents } from './fujian-events.mjs';
import { loadVerifiedTvCredits } from './verified-tv-credits.mjs';
import fujianSnapshot from '../data/fujian-events-snapshot.json' with { type: 'json' };
import tvCreditSnapshot from '../data/tv-credit-snapshot.json' with { type: 'json' };
import { artistRoster } from 'virtual:site-assets';

const providerStates = new Map();

const nativeSources = [
  {
    id: 'qq-index',
    name: 'QQ 音乐流行指数榜',
    officialUrl: 'https://y.qq.com/n/ryqq_v2/toplist/4',
    documentationUrl: 'https://y.qq.com/llms-full.txt',
    access: '官方公开榜单 · 日更',
    description: '前 20 名及 App 登录用户完整播放周环比。接入状态来自当前榜单读取。',
  },
  {
    id: 'apple-charts',
    name: 'Apple Music 中国区',
    officialUrl: 'https://music.apple.com/cn/new/top-charts/songs',
    documentationUrl: 'https://performance-partners.apple.com/tools',
    access: '官方 RSS',
    description: '中国区热门歌曲榜及曲库艺人检索。',
  },
  {
    id: 'musicbrainz',
    name: 'MusicBrainz',
    officialUrl: 'https://musicbrainz.org/',
    documentationUrl: 'https://musicbrainz.org/doc/MusicBrainz_API',
    access: '全球公开音乐目录',
    description: '按姓名或别名查询全球公开歌手档案，录音通过署名关联。',
  },
  {
    id: 'apple-global-catalog',
    name: 'Apple Music',
    officialUrl: 'https://music.apple.com/',
    documentationUrl: 'https://developer.apple.com/library/archive/documentation/AudioVideo/Conceptual/iTuneSearchAPI/',
    access: '公开曲库检索',
    description: '按 Apple 商店地区读取作品和艺人标识，每条保留商店范围。',
  },
  {
    id: 'tvmaze',
    name: 'TVmaze 影视资料',
    officialUrl: 'https://www.tvmaze.com/',
    documentationUrl: 'https://www.tvmaze.com/api',
    access: '按节目名查询 · CC BY-SA',
    description: '节目名称、首播日期、频道和官方网站。可用字段取决于对应条目。',
  },
  {
    id: 'qq-douyin-board',
    name: 'QQ 音乐抖音热歌榜',
    officialUrl: 'https://y.qq.com/n/ryqq_v2/toplist/60',
    access: '官方公开榜单 · 周更',
    description: '抖音热门歌曲在 QQ 音乐内的播放排名。以原榜日期为准。',
  },
  {
    id: 'wikimedia-pageviews',
    name: 'Wikimedia Analytics',
    officialUrl: 'https://doc.wikimedia.org/generated-data-platform/aqs/analytics-api/reference/page-views.html',
    access: '公开数据 · CC0',
    description: '按已核验艺人条目读取中文维基百科访问次数，受众地区为全球，统计日采用 UTC。',
  },
  {
    id: 'uni-chart',
    name: '腾讯音乐由你榜',
    officialUrl: 'https://chart.tencentmusic.com/uni-chart',
    documentationUrl: 'https://www.tencentmusic.com/zh-cn/uni-chart.html',
    access: '官方榜单入口',
    description: '公开查看播放热度、畅销度和推荐度。第三方数据接口待平台确认。',
  },
];

export function rememberSource(id, value) {
  providerStates.set(id, value);
}

function nativeHealth(item) {
  return { ...item, status: item.id === 'uni-chart' ? 'reference' : 'available', ...providerStates.get(item.id) };
}

function normalizeTitle(value) {
  return String(value || '').normalize('NFKC').replace(/[《》\s]/g, '').toLocaleLowerCase('zh-CN');
}

export function mergeActivities(...lists) {
  const merged = new Map();
  for (const record of lists.flat()) {
    if (!record?.date || !record?.title || !record.artistName) continue;
    const key = [record.artistKey || normalizeTitle(record.artistName), record.type, record.date, normalizeTitle(record.title)].join('|');
    const previous = merged.get(key);
    if (!previous) {
      merged.set(key, record);
      continue;
    }
    const citations = new Map((previous.references ?? []).map(item => [item.url, item]));
    for (const item of [{ name: record.sourceName, url: record.sourceUrl }, ...(record.references ?? [])]) {
      if (item.url && item.name && item.url !== previous.sourceUrl) citations.set(item.url, item);
    }
    merged.set(key, { ...previous, references: [...citations.values()] });
  }
  return [...merged.values()].sort((a, b) => b.date.localeCompare(a.date) || a.title.localeCompare(b.title, 'zh-CN'));
}

export async function loadActivity({ context, origin, seed }) {
  const reads = await Promise.allSettled([
    loadProgramWatches({ context, origin }),
    loadFujianEvents({ artistRoster }),
    loadVerifiedTvCredits({ artistRoster, context, origin }),
  ]);
  const watch = reads[0].status === 'fulfilled'
    ? reads[0].value : { status: 'unavailable', records: [], checks: [] };
  const fujian = reads[1].status === 'fulfilled' && reads[1].value.status !== 'unavailable' ? reads[1].value : fujianSnapshot;
  const credits = reads[2].status === 'fulfilled' && reads[2].value.status !== 'unavailable' ? reads[2].value : tvCreditSnapshot;
  const records = mergeActivities(seed, fujian.records, credits.records, watch.records ?? []);
  const sources = [
    {
      id: 'fujian-events',
      name: '福建省文化和旅游厅演出公示',
      status: fujian.status,
      officialUrl: fujian.sourceUrl ?? 'https://wlt.fujian.gov.cn/zwgk/sjfb/jyxyyh/',
      access: '省级公示 · 按原页发布',
      description: fujian.latestPublishedDate
        ? '福建省公示场次，最近一份公示发布日期为 ' + fujian.latestPublishedDate + '。'
        : '福建省公开演出查询表，按可核验的艺人标题登记公示场次。',
      lastFetchedAt: fujian.checkedAt,
    },
    {
      id: 'tvmaze-verified-credits',
      name: 'TVmaze 已核实综艺署名',
      status: credits.status,
      officialUrl: credits.sourceUrl ?? 'https://www.tvmaze.com/api',
      access: '公开 API · CC BY-SA',
      description: '按已核实的艺人档案与内地播出平台读取整期嘉宾署名，当前覆盖《密室大逃脱》跟踪名单。',
      lastFetchedAt: credits.checkedAt,
    },
    ...nativeSources.map(item => item.id === 'tvmaze' ? {
      ...nativeHealth(item),
      status: watch.status === 'unavailable' ? nativeHealth(item).status : watch.status,
      lastFetchedAt: watch.checkedAt ?? nativeHealth(item).lastFetchedAt,
      checks: watch.checks ?? [],
      description: '按节目名查询首播、频道和状态。已登记节目会自动重查，演员关系独立核验。',
    } : nativeHealth(item)),
  ];
  return { records, sources, metrics: [] };
}
