import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const manager = process.argv[2] ?? 'npm';
assert.ok(['npm', 'pnpm', 'yarn'].includes(manager), 'Choose npm, pnpm, or yarn');
const source = dirname(dirname(fileURLToPath(import.meta.url)));
const manifest = JSON.parse(await readFile(join(source, 'package.json'), 'utf8'));
const root = await mkdtemp(join(tmpdir(), 'js-config-consumer-'));
const env = {
  ...process.env,
  npm_config_cache: join(root, 'npm-cache'),
  npm_config_legacy_peer_deps: 'false',
  npm_config_fetch_retries: '0',
  npm_config_fetch_timeout: '30000',
};

function run(command, args, cwd = root) {
  try {
    return execFileSync(command, args, { cwd, env, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  } catch (error) {
    process.stderr.write(error.stdout ?? '');
    process.stderr.write(error.stderr ?? '');
    throw error;
  }
}

async function write(name, content) {
  await writeFile(join(root, name), content);
}

async function configure(preset) {
  await write('eslint.config.mjs', `export { default } from '@labnol/js-config/eslint/${preset}';\n`);
}

// This probe runs outside this repository, importing only the packed public exports.
const probe = `
import assert from 'node:assert/strict';
import { ESLint } from 'eslint';
import { format, resolveConfig } from 'prettier';

const full = process.argv[2] === 'full';
for (const preset of ['node', 'appsscript', ...(full ? ['react'] : [])]) {
  const { default: config } = await import('@labnol/js-config/eslint/' + preset);
  const eslint = new ESLint({ overrideConfig: config, overrideConfigFile: true });
  const code = preset === 'react'
    ? 'const Button = () => <button type="button">Save</button>;\\nexport default Button;\\n'
    : preset === 'appsscript'
      ? 'export const sheet = SpreadsheetApp.getActiveSpreadsheet();\\n'
      : 'export const mode = process.env.NODE_ENV;\\n';
  const [result] = await eslint.lintText(code, { filePath: preset === 'react' ? 'App.jsx' : 'Code.js' });
  assert.equal(result.errorCount, 0, JSON.stringify(result.messages));
}
const config = await resolveConfig('fixture.js');
assert.equal(config.singleQuote, true);
assert.equal(await format('const value = "hello";\\n', { ...config, filepath: 'fixture.js' }), "const value = 'hello';\\n");
const { default: tailwind } = await import('@labnol/js-config/prettier/tailwind');
if (full) {
  const output = await format('<div className="p-2 flex" />', { ...tailwind, filepath: 'App.jsx' });
  assert.match(output, /className='flex p-2'/);
} else {
  await assert.rejects(import('@labnol/js-config/eslint/react'), (error) =>
    error.code === 'ERR_MODULE_NOT_FOUND' && error.message.includes('@eslint-react/eslint-plugin'));
  await assert.rejects(format('<div />', { ...tailwind, filepath: 'App.jsx' }), (error) =>
    error.message.includes('prettier-plugin-tailwindcss'));
}
`;

try {
  const packed = JSON.parse(run('npm', ['pack', '--json', '--ignore-scripts', '--pack-destination', root], source));
  const artifact = Array.isArray(packed) ? packed[0] : Object.values(packed)[0];
  const dependencies = { '@labnol/js-config': `file:${join(root, artifact.filename)}` };

  // pnpm and Yarn require tools to be direct dependencies for their CLI commands.
  if (manager !== 'npm') {
    dependencies.eslint = manifest.dependencies.eslint;
    dependencies.prettier = manifest.dependencies.prettier;
  }

  for (const profile of ['minimal', 'full']) {
    if (profile === 'full') {
      const { typescript, ...plugins } = manifest.devDependencies;
      // npm and pnpm install the React plugin's TypeScript peer themselves; Yarn Classic does not.
      Object.assign(dependencies, plugins, manager === 'yarn' && { typescript });
    }
    await write(
      'package.json',
      JSON.stringify({
        name: 'js-config-consumer',
        private: true,
        type: 'module',
        prettier: '@labnol/js-config/prettier',
        scripts: { lint: 'eslint fixture.js', 'format:check': 'prettier --check fixture.js' },
        devDependencies: dependencies,
      })
    );
    const installArgs = {
      npm: ['install', '--ignore-scripts', '--no-audit', '--no-fund', '--legacy-peer-deps=false'],
      // Each profile changes the temporary manifest, so its generated lockfile must be updated in CI too.
      pnpm: [
        'install',
        '--no-frozen-lockfile',
        '--ignore-scripts',
        '--strict-peer-dependencies',
        '--store-dir',
        join(root, 'pnpm-store'),
      ],
      // CI installs Yarn Classic; unlike modern Yarn it reports rather than rejects peer mismatches.
      yarn: ['install', '--ignore-scripts', '--non-interactive', '--cache-folder', join(root, 'yarn-cache')],
    };
    run(manager, installArgs[manager]);
    await write('probe.mjs', probe);
    run(process.execPath, ['probe.mjs', profile]);

    for (const preset of ['node', 'appsscript', ...(profile === 'full' ? ['react'] : [])]) {
      await configure(preset);
      await write('fixture.js', 'export const value = 1;\n');
      run(manager, ['run', 'lint']);
    }
    run(manager, ['run', 'format:check']);
    if (profile === 'full') {
      const consumer = JSON.parse(await readFile(join(root, 'package.json'), 'utf8'));
      consumer.prettier = '@labnol/js-config/prettier/tailwind';
      await write('package.json', JSON.stringify(consumer));
      await write('fixture.js', "export const element = <div className='flex p-2' />;\n");
      run(manager, ['run', 'format:check']);
    }
    process.stdout.write(`${manager}: ${profile} consumer passed\n`);
  }
} finally {
  await rm(root, { force: true, recursive: true });
}
