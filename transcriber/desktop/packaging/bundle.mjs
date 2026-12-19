/*
 * bundle.mjs
 * Prepare the integrated engine before Tauri reads its packaging configuration.
 * Build candidates locally without tagging, uploading or publishing a release.
 */
import { execFileSync, spawnSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { prepareEngine } from './prepare-engine.mjs';
import { verifyPackage } from './verify-package.mjs';

const desktop = fileURLToPath(new URL('../', import.meta.url));
const args = process.argv.slice(2);
const mac = process.platform === 'darwin';
const bundle = path.join(
  desktop,
  'packaging/generated/build',
  args.includes('--debug') ? 'debug' : 'release',
  'bundle',
);
// Build the app once so the DMG contains the exact bundle that passed signing.
if (mac) {
  const index = args.indexOf('--bundles');
  if (index === -1) args.push('--bundles', 'app');
  else if (args[index + 1] === 'dmg') args[index + 1] = 'app';
  else throw new Error('Use --bundles dmg for macOS packaging.');
}
const engine = prepareEngine();
const config = path.join(desktop, 'packaging/generated/tauri.engine.json');
writeFileSync(
  config,
  JSON.stringify({ bundle: { resources: { [`${engine}/`]: 'engine/' } } }, null, 2) + '\n',
);
const result = spawnSync(
  path.join(desktop, 'node_modules/.bin/tauri'),
  ['build', '--features', 'custom-protocol', '--config', config, ...args],
  {
    cwd: desktop,
    stdio: 'inherit',
    env: { ...process.env, CARGO_TARGET_DIR: path.join(desktop, 'packaging/generated/build') },
  },
);
if (result.error) throw result.error;
process.exitCode = result.status ?? 1;
if (result.status === 0) {
  if (mac) {
    const app = path.join(bundle, 'macos', 'Straggler Transcriber.app');
    const image = path.join(
      bundle,
      'dmg',
      `Straggler Transcriber_${process.env.npm_package_version}_aarch64.dmg`,
    );
    execFileSync('python3', [path.join(desktop, 'packaging/macos.py'), app, image], {
      stdio: 'inherit',
    });
  }
  verifyPackage(bundle);
}
