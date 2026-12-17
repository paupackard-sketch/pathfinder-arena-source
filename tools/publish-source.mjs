#!/usr/bin/env node
// Publishes the game's source (only what the game needs) to the public repo
// paupackard-sketch/pathfinder-arena-source, as required by the GPL/CC-BY-SA LPC art.
//
//   npm run publish-source             copy, commit and push
//   npm run publish-source -- --dry-run   copy and show the changes, no commit/push
//
// Only COMMITTED files are published (git archive HEAD), and only the paths in INCLUDE.
// Never add reference/, planning/, art-samples/, art-drafts/, reports/ or RPG music/: they hold
// forum posts, other players' sheets, notes and files whose licences don't allow publishing.
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, readdirSync, rmSync, copyFileSync, mkdirSync } from 'node:fs';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const INCLUDE = [
  'src', 'assets',
  // only the tools that build the game or its art (not the forum/rules crawlers or sheet helpers)
  'tools/workbench-plugin.ts', 'tools/log-plugin.ts', 'tools/sim.ts', 'tools/png-lite.cjs', 'tools/make-*', 'tools/polish-*', 'tools/render-arena-sample.cjs',
  'tools/publish-source.mjs', 'tools/public-source',
  'index.html', 'workbench.html', 'package.json', 'package-lock.json',
  'tsconfig.json', 'vite.config.ts', 'CREDITS.md', '.gitattributes',
];
const REMOTE = 'https://github.com/paupackard-sketch/pathfinder-arena-source.git';

const here = dirname(fileURLToPath(import.meta.url));
const game = resolve(here, '..');
const target = resolve(game, '..', 'Pathfinder Arena Source');
const dryRun = process.argv.includes('--dry-run');
const git = (cwd, ...args) => execFileSync('git', args, { cwd, encoding: 'utf8' }).trim();

const dirty = git(game, 'status', '--porcelain', '--', ...INCLUDE);
if (dirty) console.warn(`Note: uncommitted changes in published paths are NOT included:\n${dirty}\n`);
const sha = git(game, 'rev-parse', '--short', 'HEAD');

if (!existsSync(join(target, '.git'))) {
  console.log(`Cloning ${REMOTE} into ${target}`);
  execFileSync('git', ['clone', REMOTE, target], { stdio: 'inherit' });
}
const hasCommits = spawnSync('git', ['rev-parse', '--verify', 'HEAD'], { cwd: target }).status === 0;
if (hasCommits) git(target, 'pull', '--ff-only');
else git(target, 'checkout', '-q', '-B', 'main');

for (const name of readdirSync(target)) if (name !== '.git') rmSync(join(target, name), { recursive: true, force: true });

const archive = spawnSync('git', ['archive', '--format=tar', 'HEAD', '--', ...INCLUDE], { cwd: game, maxBuffer: 1 << 30 });
if (archive.status !== 0) throw new Error(archive.stderr.toString());
const untar = spawnSync('tar', ['-x', '-f', '-', '-C', target], { input: archive.stdout, maxBuffer: 1 << 30 });
if (untar.status !== 0) throw new Error(untar.stderr.toString());

const pub = join(game, 'tools', 'public-source');
copyFileSync(join(pub, 'README.md'), join(target, 'README.md'));
copyFileSync(join(pub, 'LICENSE'), join(target, 'LICENSE'));
copyFileSync(join(pub, 'gitignore.txt'), join(target, '.gitignore'));
// The public copy has no local test sources for these folders; nothing else to add.
mkdirSync(join(target, 'assets'), { recursive: true });

git(target, 'add', '-A');
const changes = git(target, 'status', '--short');
if (!changes) { console.log(`Public source already matches game commit ${sha}.`); process.exit(0); }
console.log(`${changes.split('\n').length} files changed in the public copy.`);
if (dryRun) { console.log('Dry run: not committed. Files are left in', target); process.exit(0); }
git(target, 'commit', '-q', '-m', `Source of Pathfinder Arena at ${sha}`);
execFileSync('git', ['push', 'origin', 'HEAD'], { cwd: target, stdio: 'inherit' });
console.log(`Published game commit ${sha} to ${REMOTE.replace(/\.git$/, '')}`);
