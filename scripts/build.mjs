import * as esbuild from 'esbuild';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const distDir = path.join(rootDir, 'dist');
const nodeModulesDir = path.join(rootDir, 'node_modules');

/** Native packages that cannot be bundled and their minimal runtime file sets. */
const NATIVE_PACKAGES = {
  'better-sqlite3': {
    include: [
      'package.json',
      'lib/**',
      'build/Release/**',
      'prebuilds/**',
    ],
    exclude: [
      'deps/**',
      'src/**',
      '**/*.md',
      'binding.gyp',
      '**/*.gyp',
      '**/*.gypi',
      '**/*.h',
      '**/*.hpp',
      '**/*.c',
      '**/*.cpp',
      '**/*.patch',
      '**/*.sh',
    ],
  },
  bindings: {
    include: ['package.json', 'bindings.js'],
  },
  'file-uri-to-path': {
    include: ['package.json', 'index.js', 'index.d.ts'],
  },
};

function globToRegExp(pattern) {
  const escaped = pattern
    .replace(/[.+^${}()|[\]\\]/g, '\\$&')
    .replace(/\*\*/g, '§§')
    .replace(/\*/g, '[^/\\\\]*')
    .replace(/§§/g, '.*');
  return new RegExp(`^${escaped}$`);
}


function isExcluded(relativePath, rules) {
  const normalized = relativePath.replace(/\\/g, '/');
  return rules.exclude?.some((pattern) => globToRegExp(pattern).test(normalized)) ?? false;
}

function isIncluded(relativePath, rules) {
  const normalized = relativePath.replace(/\\/g, '/');
  return rules.include.some((pattern) => globToRegExp(pattern).test(normalized));
}

function shouldTraverseDirectory(relativePath, rules) {
  if (isExcluded(relativePath, rules)) {
    return false;
  }

  const normalized = relativePath.replace(/\\/g, '/');
  const dirPrefix = normalized ? `${normalized}/` : '';

  return rules.include.some((pattern) => {
    const normPattern = pattern.replace(/\\/g, '/');
    const patternBase = normPattern.replace(/\/\*\*$/, '').replace(/\*.*$/, '');

    return (
      normalized === patternBase ||
      normalized.startsWith(`${patternBase}/`) ||
      patternBase.startsWith(dirPrefix)
    );
  });
}

function copyPackage(packageName, rules) {
  const sourceRoot = path.join(nodeModulesDir, packageName);
  const targetRoot = path.join(distDir, 'node_modules', packageName);

  if (!fs.existsSync(sourceRoot)) {
    throw new Error(`Missing dependency: ${packageName}. Run npm install first.`);
  }

  function walk(currentSource, relativeBase = '') {
    for (const entry of fs.readdirSync(currentSource, { withFileTypes: true })) {
      const relativePath = relativeBase
        ? path.posix.join(relativeBase.replace(/\\/g, '/'), entry.name)
        : entry.name;

      if (isExcluded(relativePath, rules)) {
        continue;
      }

      const sourcePath = path.join(currentSource, entry.name);
      const targetPath = path.join(targetRoot, relativePath);

      if (entry.isDirectory()) {
        if (!shouldTraverseDirectory(relativePath, rules)) {
          continue;
        }

        fs.mkdirSync(targetPath, { recursive: true });
        walk(sourcePath, relativePath);
        continue;
      }

      if (!entry.isFile() || !isIncluded(relativePath, rules)) {
        continue;
      }

      fs.mkdirSync(path.dirname(targetPath), { recursive: true });
      fs.copyFileSync(sourcePath, targetPath);
    }
  }

  walk(sourceRoot);

  if (packageName === 'better-sqlite3') {
    const nativeBinary = path.join(targetRoot, 'build', 'Release', 'better_sqlite3.node');
    const hasPrebuild = fs.existsSync(path.join(targetRoot, 'prebuilds'));

    if (!fs.existsSync(nativeBinary) && !hasPrebuild) {
      throw new Error(
        'better-sqlite3 native binary not found. Run "npm rebuild better-sqlite3" before building.',
      );
    }
  }
}

function removeDir(dir) {
  if (fs.existsSync(dir)) {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

function ensureDir(dir) {
  fs.mkdirSync(dir, { recursive: true });
}

function walkFiles(dir, files = []) {
  if (!fs.existsSync(dir)) {
    return files;
  }

  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const entryPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walkFiles(entryPath, files);
    } else if (entry.isFile()) {
      files.push(entryPath);
    }
  }

  return files;
}

function dirSizeBytes(dir) {
  return walkFiles(dir).reduce((total, filePath) => {
    return total + fs.statSync(filePath).size;
  }, 0);
}

function formatBytes(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

async function bundleApplication() {
  await esbuild.build({
    entryPoints: [path.join(rootDir, 'src', 'index.js')],
    bundle: true,
    platform: 'node',
    target: 'node20',
    format: 'cjs',
    outfile: path.join(distDir, 'index.cjs'),
    external: ['better-sqlite3'],
    logLevel: 'info',
    sourcemap: false,
    minify: true,
    legalComments: 'none',
  });
}

function writeDistPackageJson() {
  const rootPkg = JSON.parse(
    fs.readFileSync(path.join(rootDir, 'package.json'), 'utf8'),
  );
  const sqlitePkg = JSON.parse(
    fs.readFileSync(path.join(nodeModulesDir, 'better-sqlite3', 'package.json'), 'utf8'),
  );

  const distPkg = {
    name: rootPkg.name,
    version: rootPkg.version,
    description: rootPkg.description,
    private: true,
    main: 'index.cjs',
    scripts: {
      start: 'node index.cjs',
    },
    engines: rootPkg.engines ?? { node: '>=20' },
    dependencies: {
      'better-sqlite3': sqlitePkg.version,
    },
  };

  fs.writeFileSync(
    path.join(distDir, 'package.json'),
    `${JSON.stringify(distPkg, null, 2)}\n`,
  );
}

function copyEnvFile() {
  const envSource = path.join(rootDir, '.env');
  const envExample = path.join(rootDir, '.env.example');
  const envTarget = path.join(distDir, '.env');

  if (fs.existsSync(envSource)) {
    fs.copyFileSync(envSource, envTarget);
    return;
  }

  if (fs.existsSync(envExample)) {
    fs.copyFileSync(envExample, envTarget);
    console.log('No .env found — copied .env.example to dist/.env');
    return;
  }

  console.log('No .env or .env.example found — skipping env file copy');
}

async function build() {
  console.log('Building production package...\n');

  removeDir(distDir);
  ensureDir(distDir);
  ensureDir(path.join(distDir, 'data'));

  await bundleApplication();

  for (const [packageName, rules] of Object.entries(NATIVE_PACKAGES)) {
    copyPackage(packageName, rules);
  }

  writeDistPackageJson();
  copyEnvFile();

  const sourceNodeModules = dirSizeBytes(nodeModulesDir);
  const distTotal = dirSizeBytes(distDir);
  const distNodeModules = dirSizeBytes(path.join(distDir, 'node_modules'));
  const distBundle = fs.statSync(path.join(distDir, 'index.cjs')).size;

  console.log('\nBuild complete.');
  console.log(`  Output:        ${distDir}`);
  console.log(`  Bundle:        ${formatBytes(distBundle)} (express, dotenv, app code)`);
  console.log(`  Native deps:   ${formatBytes(distNodeModules)} (better-sqlite3 + bindings)`);
  console.log(`  Total dist:    ${formatBytes(distTotal)}`);
  console.log(`  Full install:  ${formatBytes(sourceNodeModules)} (for comparison)`);
  console.log(`  Saved:         ${formatBytes(Math.max(0, sourceNodeModules - distTotal))}`);
  console.log('\nRun: npm run start:prod');
  console.log('Note: native binaries are platform-specific — build on the target OS/arch.');
}

build().catch((err) => {
  console.error('Build failed:', err);
  process.exit(1);
});
