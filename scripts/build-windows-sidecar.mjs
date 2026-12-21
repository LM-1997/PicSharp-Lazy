import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const source = path.join(root, 'packages', 'picsharp-sidecar');
const defaultOutput = path.join(
  root, 'apps', 'picsharp-app', 'src-tauri', 'binaries', 'picsharp-sidecar-x86_64-pc-windows-gnu.exe',
);

function runNode(args, options) {
  const result = spawnSync(process.execPath, args, { stdio: 'inherit', ...options });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(`Build process exited with status ${result.status}`);
}

function packageDirectory(require, name) {
  let directory = path.dirname(require.resolve(name));
  while (directory !== path.dirname(directory)) {
    const manifest = path.join(directory, 'package.json');
    if (existsSync(manifest) && JSON.parse(readFileSync(manifest, 'utf8')).name === name) {
      return directory;
    }
    directory = path.dirname(directory);
  }
  throw new Error(`Cannot locate the package directory for ${name}`);
}

function nodeRuntime(requirePkg) {
  const fetchManifest = requirePkg.resolve('@yao-pkg/pkg-fetch/package.json');
  const nodeVersion = requirePkg('@yao-pkg/pkg-fetch').getNodeVersion('node20');
  const pkgFetchVersion = requirePkg(fetchManifest).version.split('.').slice(0, 2).join('.');
  const packageCache = process.env.PKG_CACHE_PATH || path.join(homedir(), '.pkg-cache');
  const runtime = process.env.PKG_NODE_PATH
    || path.join(packageCache, `v${pkgFetchVersion}`, `fetched-${nodeVersion}-win-x64`);
  const hashes = JSON.parse(readFileSync(
    path.join(path.dirname(requirePkg.resolve('@yao-pkg/pkg-fetch')), 'expected-shas.json'),
    'utf8',
  ));
  if (!existsSync(runtime)) {
    throw new Error(`Node runtime cache entry missing: ${runtime}. Set PKG_NODE_PATH to the pkg-fetch ${nodeVersion} Windows x64 runtime.`);
  }
  const hash = createHash('sha256').update(readFileSync(runtime)).digest('hex');
  if (hash !== hashes[`node-${nodeVersion}-win-x64`]) {
    throw new Error(`Node runtime SHA-256 mismatch: ${runtime}`);
  }
  return path.resolve(runtime);
}

async function build() {
  const args = process.argv.slice(2);
  if (args.length && (args.length !== 2 || args[0] !== '--output')) {
    throw new Error('Usage: node scripts/build-windows-sidecar.mjs [--output <new executable path>]');
  }
  const output = args.length ? path.resolve(args[1]) : defaultOutput;
  if (existsSync(output)) throw new Error(`Output already exists. Use --output with a new path: ${output}`);

  const requireSource = createRequire(path.join(source, 'package.json'));
  const pkgManifest = requireSource.resolve('@yao-pkg/pkg/package.json');
  const requirePkg = createRequire(pkgManifest);
  const pkgCli = path.join(path.dirname(pkgManifest), requirePkg(pkgManifest).bin.pkg);
  const runtime = nodeRuntime(requirePkg);
  const esbuild = requirePkg('esbuild');
  const dist = path.join(source, 'dist');
  mkdirSync(dist, { recursive: true });
  const stage = mkdtempSync(path.join(dist, 'windows-sidecar-'));
  const compiled = path.join(stage, 'compiled');
  const packageRoot = path.join(stage, 'pkg');
  console.log(`Build files: ${stage}`);

  runNode([requireSource.resolve('typescript/bin/tsc'), '--outDir', compiled], { cwd: source });
  await esbuild.build({
    entryPoints: {
      index: path.join(compiled, 'index.js'),
      dispatcher: path.join(compiled, 'workers', 'dispatcher.js'),
    },
    outdir: packageRoot,
    bundle: true,
    platform: 'node',
    format: 'cjs',
    target: 'node20',
    external: ['sharp', '@napi-rs/image'],
  });

  const sharp = packageDirectory(requireSource, 'sharp');
  const napiImage = packageDirectory(requireSource, '@napi-rs/image');
  const requireSharp = createRequire(path.join(sharp, 'package.json'));
  const requireNapi = createRequire(path.join(napiImage, 'package.json'));
  const dependencies = {
    sharp,
    '@img/sharp-win32-x64': path.dirname(requireSharp.resolve('@img/sharp-win32-x64/package')),
    '@img/colour': packageDirectory(requireSharp, '@img/colour'),
    'detect-libc': packageDirectory(requireSharp, 'detect-libc'),
    semver: packageDirectory(requireSharp, 'semver'),
    '@napi-rs/image': napiImage,
    '@napi-rs/image-win32-x64-msvc': packageDirectory(requireNapi, '@napi-rs/image-win32-x64-msvc'),
  };
  for (const [name, directory] of Object.entries(dependencies)) {
    const destination = path.join(packageRoot, 'node_modules', name);
    mkdirSync(path.dirname(destination), { recursive: true });
    cpSync(directory, destination, { dereference: true, recursive: true, errorOnExist: true, force: false });
  }
  writeFileSync(path.join(packageRoot, 'package.json'), JSON.stringify({
    name: 'picsharp-windows-sidecar',
    version: requireSource('./package.json').version,
    private: true,
    bin: 'index.js',
    pkg: {
      scripts: ['dispatcher.js'],
      assets: Object.keys(dependencies).map((name) => `node_modules/${name}/**/*`),
    },
  }, null, 2), { flag: 'wx' });

  const packaged = path.join(stage, 'sidecar.exe');
  runNode([
    pkgCli, '--targets', 'node20-win-x64', '--no-bytecode', '--public-packages', '*', '--public',
    '--compress', 'gzip', '--output', packaged, '.',
  ], { cwd: packageRoot, env: { ...process.env, PKG_NODE_PATH: runtime } });
  mkdirSync(path.dirname(output), { recursive: true });
  cpSync(packaged, output, { errorOnExist: true, force: false });
  console.log(output);
}

build().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
