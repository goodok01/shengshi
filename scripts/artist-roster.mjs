import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';

const rosterAliases = new Map([
  ['张杰', ['張杰', '張傑', 'Jason Zhang', 'Zhang Jie']],
  ['薛之谦', ['薛之謙', 'Joker Xue', 'Xue Zhiqian']],
  ['陈奕迅', ['陳奕迅', 'Eason Chan', 'Chen Yixun']],
  ['林俊杰', ['林俊傑', 'JJ Lin', 'Lin Junjie']],
  ['孙燕姿', ['孫燕姿', 'Stefanie Sun', 'Sun Yanzi']],
  ['G.E.M. 邓紫棋', ['鄧紫棋']],
  ['蒋雪儿Snow.J', ['蔣雪兒']],
  ['王力宏', ['Leehom Wang', 'Wang Leehom', 'Wang Lihong']],
  ['王杰', ['王傑', 'Dave Wang', 'Wang Jie']],
  ['王菲', ['Faye Wong', 'Wang Fei']],
  ['王嘉尔', ['王嘉爾', 'Jackson Wang', "Wang Jia'er"]],
  ['周杰伦', ['周杰倫', 'Jay Chou', 'Zhou Jielun']],
  ['A-Lin', ['黄丽玲', '黃麗玲']],
]);

const officialProfiles = new Map([
  ['apple', {
    hosts: new Set(['music.apple.com', 'itunes.apple.com']),
    path: /^\/(?:[a-z]{2}(?:-[a-z]{2})?\/)?artist\/(?:[^/]+\/)?(?:id)?([1-9]\d*)\/?$/i,
  }],
  ['qq', {
    hosts: new Set(['y.qq.com']),
    path: /^\/n\/ryqq(?:_v2)?\/singer\/([A-Za-z0-9]{14})\/?$/,
  }],
]);

function identityName(name) {
  return name.normalize('NFKC').trim().toLowerCase();
}

function isRecord(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function isName(value) {
  return typeof value === 'string' && /[\p{L}\p{N}]/u.test(value);
}

function generatedAliases(name) {
  const compatible = name.normalize('NFKC');
  const inner = [...compatible.matchAll(/\(([^()]+)\)/gu)].map(([, text]) => text.trim());
  const outer = compatible.replace(/\([^()]+\)/gu, ' ').replace(/\s+/gu, ' ').trim();
  const aliases = inner.length ? [outer, ...inner] : [];
  for (const form of [outer, ...inner]) {
    if (!/\p{Script=Han}/u.test(form) || !/\p{Script=Latin}/u.test(form)) continue;
    const chinese = form.match(/\p{Script=Han}{2,}(?:·\p{Script=Han}+)?/gu) ?? [];
    aliases.push(...chinese);
    const roman = form.replace(/\p{Script=Han}+/gu, ' ').replace(/\s+/gu, ' ').trim();
    if ((roman.match(/[\p{L}\p{N}]/gu)?.length ?? 0) >= 2 && !/^(mc|dj)$/iu.test(roman)) aliases.push(roman);
  }
  return aliases;
}

function uniqueAliases(name, values) {
  const seen = new Set([identityName(name)]);
  const aliases = [];
  for (const value of values) {
    if (!isName(value)) continue;
    const key = identityName(value);
    if (seen.has(key)) continue;
    seen.add(key);
    aliases.push(value.trim());
  }
  return aliases;
}

function validTimestamp(value) {
  if (typeof value !== 'string') return false;
  const match = value.match(/^(\d{4}-\d{2}-\d{2})(?:T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:\d{2}))?$/u);
  if (!match || !Number.isFinite(Date.parse(value))) return false;
  const midnight = new Date(match[1] + 'T00:00:00Z');
  return Number.isFinite(+midnight) && midnight.toISOString().slice(0, 10) === match[1];
}

function prepareProfile(value, owner) {
  if (!isRecord(value)) throw new Error('艺人平台资料格式无效：' + owner);
  const { sourceId, key, url, providerName, verifiedAt } = value;
  const provider = officialProfiles.get(sourceId);
  if (!provider || typeof key !== 'string' || typeof url !== 'string') {
    throw new Error('艺人平台或标识无效：' + owner);
  }

  let parsed;
  try {
    parsed = new URL(url);
  } catch {
    throw new Error('艺人平台链接格式无效：' + owner + ' / ' + key);
  }
  const providerId = parsed.pathname.match(provider.path)?.[1];
  if (parsed.protocol !== 'https:' || parsed.username || parsed.password || parsed.port ||
      !provider.hosts.has(parsed.hostname) || !providerId || key !== sourceId + '-' + providerId) {
    throw new Error('艺人平台链接与标识不匹配：' + owner + ' / ' + key);
  }
  if (providerName !== undefined && !isName(providerName)) throw new Error('平台艺人名称无效：' + owner + ' / ' + key);
  if (verifiedAt !== undefined && !validTimestamp(verifiedAt)) throw new Error('艺人核验日期无效：' + owner + ' / ' + key);

  if (parsed.hostname === 'itunes.apple.com') parsed.hostname = 'music.apple.com';
  return {
    sourceId, key, url: parsed.href,
    ...(providerName !== undefined ? { providerName: providerName.trim() } : {}),
    ...(verifiedAt !== undefined ? { verifiedAt } : {}),
  };
}

async function readRosterLinks(root) {
  try {
    const links = JSON.parse(await readFile(join(root, 'data', 'artist-roster-links.json'), 'utf8'));
    if (!isRecord(links)) throw new Error('艺人平台资料必须是按名录姓名索引的对象。');
    return links;
  } catch (error) {
    if (error.code === 'ENOENT') return {};
    throw error;
  }
}

export async function prepareArtistRoster(root) {
  const [roster, links] = await Promise.all([
    readFile(join(root, 'data', 'artist-roster.json'), 'utf8').then(JSON.parse),
    readRosterLinks(root),
  ]);
  if (!Array.isArray(roster) || !roster.length || roster.some(name => !isName(name) || name !== name.trim())) {
    throw new Error('艺人名录必须是非空姓名数组。');
  }

  const exactNames = new Set(roster);
  for (const name of Object.keys(links)) {
    if (!exactNames.has(name)) throw new Error('艺人平台资料的姓名不在名录中：' + name);
  }
  const names = new Set();
  const keys = new Set();
  const profileOwners = new Map();
  return roster.map(name => {
    const normalized = identityName(name);
    if (names.has(normalized)) throw new Error('艺人名录包含重复姓名：' + name);
    names.add(normalized);
    const key = 'roster-' + createHash('sha256').update(name.normalize('NFKC')).digest('hex').slice(0, 16);
    if (keys.has(key)) throw new Error('艺人名录标识冲突：' + name);
    keys.add(key);

    const evidence = Object.hasOwn(links, name) ? links[name] : {};
    if (!isRecord(evidence)) throw new Error('艺人平台资料格式无效：' + name);
    const { aliases = [], profiles = [] } = evidence;
    if (!Array.isArray(aliases) || !aliases.every(isName) || !Array.isArray(profiles)) {
      throw new Error('艺人别名或平台档案格式无效：' + name);
    }
    const platforms = new Set();
    const verifiedProfiles = profiles.map(value => {
      const profile = prepareProfile(value, name);
      if (platforms.has(profile.sourceId)) throw new Error('同一艺人存在多个平台档案：' + name + ' / ' + profile.sourceId);
      platforms.add(profile.sourceId);
      const previousOwner = profileOwners.get(profile.key);
      if (previousOwner) throw new Error('平台档案归属冲突：' + profile.key + ' / ' + previousOwner + ' / ' + name);
      profileOwners.set(profile.key, name);
      return profile;
    });
    const namesForSearch = [
      ...(rosterAliases.get(name) ?? []),
      ...generatedAliases(name),
      ...aliases,
      ...verifiedProfiles.map(profile => profile.providerName),
    ];
    return { key, name, aliases: uniqueAliases(name, namesForSearch), profiles: verifiedProfiles };
  });
}
