import { readFile, mkdir, readdir, cp, rm } from 'node:fs/promises';
import { dirname, extname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { qqBoards } from '../src/qq.mjs';
import { prepareArtistRoster } from './artist-roster.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const dist = join(root, 'dist');
const entry = join(dist, 'server/index.js');
const publicFiles = [
  'index.html', 'icons.css', 'styles.css', 'activity.css', 'sources.css', 'artist-onepage.css', 'artist-trend.css', 'library-coverage.css',
  'app.js', 'global-directory.js', 'i18n.js', 'i18n-extended.js', 'explorer.js', 'activity.js', 'sources.js', 'artist-overview.js', 'artist-trend.js', 'artist-onepage.js', 'library-coverage.js',
];
const types = new Map([
  ['.html', 'text/html; charset=utf-8'],
  ['.css', 'text/css; charset=utf-8'],
  ['.js', 'text/javascript; charset=utf-8'],
  ['.json', 'application/json; charset=utf-8'],
  ['.txt', 'text/plain; charset=utf-8'],
  ['.woff', 'font/woff'],
  ['.webp', 'image/webp'],
]);

const assetEntries = await readdir(join(dist, 'assets'), { withFileTypes: true });
publicFiles.push(...assetEntries.filter(item => item.isFile()).map(item => join('assets', item.name)));

const files = {};
for (const name of publicFiles) {
  const type = types.get(extname(name));
  if (!type) throw new Error('Unknown asset type: ' + name);
  const binary = !type.startsWith('text/');
  const bytes = await readFile(join(dist, name));
  files['/' + name] = [type, bytes.toString(binary ? 'base64' : 'utf8'), binary];
}

async function readSnapshot(name) {
  const charts = JSON.parse(await readFile(join(root, 'data', name), 'utf8'));
  if (!Array.isArray(charts) || !charts.length || charts.some(chart => !chart.tracks?.length || !chart.fetchedAt)) {
    throw new Error('Missing or empty initial chart snapshot: ' + name);
  }
  return charts;
}

const [sources, boards] = await Promise.all([readSnapshot('charts.json'), readSnapshot('extra-charts.json')]);
if (boards.length !== qqBoards.length || qqBoards.some(source => !boards.some(board =>
  board.boardKey === source.boardKey && board.sourceUrl === source.sourceUrl))) {
  throw new Error('Additional QQ chart snapshots do not match the configured charts.');
}
const fallback = source => ({ ...source, status: 'snapshot' });
const snapshotBody = JSON.stringify({ sources: sources.map(fallback), boards: boards.map(fallback) });
files['/data/charts.json'] = [types.get('.json'), snapshotBody, false];
const evidence = await readFile(join(root, 'data/artist-evidence.json'), 'utf8');
const activitySeed = JSON.parse(evidence);
if (!Array.isArray(activitySeed)) throw new Error('Invalid activity seed');
files['/data/artist-evidence.json'] = [types.get('.json'), evidence, false];

const scheduleSnapshot = JSON.parse(await readFile(join(root, 'data/program-schedule.json'), 'utf8'));
if (!Array.isArray(scheduleSnapshot.programs) || !scheduleSnapshot.fetchedAt) throw new Error('Invalid programme schedule snapshot');

const roster = await prepareArtistRoster(root);
const rosterScript = `window.SHENGSHI_ROSTER = ${JSON.stringify(roster)};`;
files['/roster-data.js'] = [types.get('.js'), rosterScript, false];
const overseasProfiles = JSON.parse(await readFile(join(root, 'data/artist-overseas.json'), 'utf8'));
const rosterNames = new Set(roster.map(artist => artist.name));
const overseasHosts = { spotify: 'open.spotify.com', youtube: 'www.youtube.com', instagram: 'www.instagram.com' };
for (const [name, profiles] of Object.entries(overseasProfiles)) {
  if (!rosterNames.has(name) || !Array.isArray(profiles) ||
      new Set(profiles.map(profile => profile.platform)).size !== profiles.length ||
      profiles.some(profile => {
        const url = new URL(profile.url);
        return url.protocol !== 'https:' || overseasHosts[profile.platform] !== url.hostname ||
          url.username || url.password || !profile.evidenceUrl || !Number.isFinite(Date.parse(profile.checkedAt));
      })) throw new Error('Invalid overseas profiles for ' + name);
}
files['/artist-overseas.js'] = [types.get('.js'), `window.SHENGSHI_ARTIST_OVERSEAS = ${JSON.stringify(overseasProfiles)};`, false];
const catalogSnapshots = JSON.parse(await readFile(join(root, 'data/artist-catalog-snapshots.json'), 'utf8'));
for (const [key, item] of Object.entries(catalogSnapshots)) {
  if (item?.artist?.key !== key || !item.fetchedAt || !Array.isArray(item.songs) || !item.songs.length) {
    throw new Error('Invalid catalogue snapshot for ' + key);
  }
}


const artistDiscoverySeed = JSON.parse(await readFile(join(root, 'data/artist-discovery-seed.json'), 'utf8'));
const rosterKeys = new Set(roster.map(artist => artist.key));
for (const [key, entry] of Object.entries(artistDiscoverySeed)) {
  if (!rosterKeys.has(key) || !Array.isArray(entry?.candidates)) throw new Error('Invalid discovery seed for ' + key);
  entry.candidates = entry.candidates.map(candidate => ({ ...candidate, sourceId: candidate.sourceId ?? candidate.key.split('-')[0] }));
}
const assetModule = [
  `export const files = Object.assign(Object.create(null), ${JSON.stringify(files)});`,
  `export const snapshots = ${JSON.stringify(sources)};`,
  `export const boardSnapshots = ${JSON.stringify(boards)};`,
  `export const activitySeed = ${JSON.stringify(activitySeed)};`,
  `export const scheduleSnapshot = ${JSON.stringify(scheduleSnapshot)};`,
  `export const artistRoster = ${JSON.stringify(roster)};`,
  `export const catalogSnapshots = ${JSON.stringify(catalogSnapshots)};`,
  `export const artistDiscoverySeed = ${JSON.stringify(artistDiscoverySeed)};`,
].join('\n');

await mkdir(dirname(entry), { recursive: true });
await build({
  entryPoints: [join(root, 'src/worker.mjs')],
  outfile: entry,
  bundle: true,
  format: 'esm',
  target: 'es2022',
  legalComments: 'inline',
  plugins: [{
    name: 'site-assets',
    setup(plugin) {
      plugin.onResolve({ filter: /^virtual:site-assets$/ }, args => ({ path: args.path, namespace: 'site' }));
      plugin.onLoad({ filter: /.*/, namespace: 'site' }, () => ({ contents: assetModule, loader: 'js' }));
    },
  }],
});
const outputConfig = join(dist, '.openai');
await rm(outputConfig, { recursive: true, force: true });
const hostingPath = join(root, '.openai/hosting.json');
const hosting = await readFile(hostingPath, 'utf8').then(JSON.parse).catch(error => {
  if (error.code === 'ENOENT') return null;
  throw error;
});
if (hosting) {
  if (!hosting.project_id || (hosting.d1 && hosting.d1 !== 'DB') || hosting.r2 || hosting.static || hosting.plugins?.length ||
      hosting.connectors?.length || hosting.capabilities?.length) {
    throw new Error('Use a distinct public hosting manifest without runtime integrations');
  }
  await mkdir(outputConfig, { recursive: true });
  await cp(hostingPath, join(outputConfig, 'hosting.json'));
  if (hosting.d1) await cp(join(root, 'drizzle'), join(outputConfig, 'drizzle'), { recursive: true });
}
console.log('Worker ready: ' + relative(root, entry));
