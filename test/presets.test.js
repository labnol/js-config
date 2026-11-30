import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import { ESLint } from 'eslint';

import appsScript from '../eslint/appsscript.js';
import nodeConfig from '../eslint/node.js';
import react from '../eslint/react.js';

async function lint(config, code, filePath) {
  const eslint = new ESLint({ overrideConfig: config, overrideConfigFile: true });
  const [result] = await eslint.lintText(code, { filePath });

  return result;
}

function errorRules(result) {
  return result.messages.filter((message) => message.severity === 2).map((message) => message.ruleId);
}

const VALID_SCRIPT = `const items = [1];
const first = items[0];

function run() {
  return helper();
}

function helper() {
  return first;
}

export { run };
`;

describe('shared rules', () => {
  it('ignores generated files and lockfiles in nested projects', async () => {
    const eslint = new ESLint({ overrideConfig: nodeConfig, overrideConfigFile: true });

    for (const path of [
      'packages/web/dist/index.js',
      'packages/web/build/index.js',
      'packages/web/package-lock.json',
    ]) {
      assert.equal(await eslint.isPathIgnored(path), true, path);
    }
  });

  it('allows array index access and hoisted function declarations', async () => {
    const result = await lint(nodeConfig, VALID_SCRIPT, 'src/example.js');

    assert.deepEqual(errorRules(result), []);
  });

  it('reports var', async () => {
    const result = await lint(nodeConfig, 'var value = 1;\nexport { value };\n', 'src/example.js');

    assert.ok(errorRules(result).includes('no-var'));
  });

  it('reports unused variables, arguments, and catch bindings', async () => {
    const code = `const unused = 1;

export function run(skipped, used) {
  try {
    return used;
  } catch (error) {
    return used;
  }
}
`;
    const result = await lint(nodeConfig, code, 'src/example.js');

    assert.equal(result.messages.filter((message) => message.ruleId === 'no-unused-vars').length, 3);
  });

  it('ignores unused names that start with an underscore', async () => {
    const code = `const [_skipped, kept] = [1, 2];
const _unused = 1;
const { omitted, ...rest } = { omitted: 1, kept };

class Boot {
  static {
    globalThis.booted = true;
  }
}

export function run(_unusedArg) {
  using lock = { [Symbol.dispose]() {} };

  try {
    return kept + rest.kept;
  } catch (_error) {
    return kept;
  }
}
`;
    const result = await lint(nodeConfig, code, 'src/example.js');

    assert.deepEqual(errorRules(result), []);
  });

  it('reports a name marked unused when it is used', async () => {
    const code = `const _value = 1;

export const value = _value;
`;
    const result = await lint(nodeConfig, code, 'src/example.js');

    assert.ok(errorRules(result).includes('no-unused-vars'));
  });

  it('reports loose equality, nested ternaries, else after return and parameter reassignment', async () => {
    const code = `export const pick = (a, b) => {
  if (a == b) {
    return 1;
  } else {
    return a ? 1 : b ? 2 : 3;
  }
};

export const reset = (value) => {
  value = 0;

  return value;
};
`;
    const result = await lint(nodeConfig, code, 'src/example.js');

    assert.deepEqual(errorRules(result).toSorted(), [
      'eqeqeq',
      'no-else-return',
      'no-nested-ternary',
      'no-param-reassign',
    ]);
  });

  it('warns on a default export, except in tool configs', async () => {
    const code = 'const value = 1;\n\nexport default value;\n';
    const source = await lint(nodeConfig, code, 'src/example.js');
    const config = await lint(nodeConfig, code, 'vite.config.js');

    assert.deepEqual(
      source.messages.map((message) => [message.ruleId, message.severity]),
      [['import-x/no-default-export', 1]]
    );
    assert.deepEqual(config.messages, []);
  });

  it('reports a duplicate import once per line', async () => {
    const code = `import { readFile } from 'node:fs/promises';
import { writeFile } from 'node:fs/promises';

export { readFile, writeFile };
`;
    const result = await lint(nodeConfig, code, 'src/example.js');

    assert.deepEqual(errorRules(result), ['import-x/no-duplicates', 'import-x/no-duplicates']);
  });

  it('ignores build output in nested folders', async () => {
    const eslint = new ESLint({ overrideConfig: nodeConfig, overrideConfigFile: true });

    assert.equal(await eslint.isPathIgnored('packages/app/dist/bundle.js'), true);
    assert.equal(await eslint.isPathIgnored('functions/package-lock.json'), true);
  });

  it('leaves jsconfig.json and VS Code settings key order alone', async () => {
    const jsconfig = await lint(nodeConfig, '{ "include": ["src"], "compilerOptions": {} }\n', 'jsconfig.json');
    const settings = await lint(nodeConfig, '{ "b": 1, "a": 2 }\n', '.vscode/settings.json');

    assert.equal(errorRules(jsconfig).includes('jsonc/sort-keys'), false);
    assert.equal(errorRules(settings).includes('jsonc/sort-keys'), false);
  });

  it('sorts keys in JSON files', async () => {
    const result = await lint(nodeConfig, '{ "b": 1, "a": 2 }\n', 'data.json');

    assert.ok(errorRules(result).includes('jsonc/sort-keys'));
  });

  it('leaves package.json key order alone', async () => {
    const result = await lint(nodeConfig, '{ "version": "1.0.0", "name": "demo" }\n', 'package.json');

    assert.equal(errorRules(result).includes('jsonc/sort-keys'), false);
  });

  it('leaves appsscript.json key order alone', async () => {
    const result = await lint(
      nodeConfig,
      '{ "timeZone": "Asia/Kolkata", "runtimeVersion": "V8" }\n',
      'appsscript.json'
    );

    assert.equal(errorRules(result).includes('jsonc/sort-keys'), false);
  });
});

describe('node preset', () => {
  it('parses CommonJS files with top-level returns', async () => {
    const result = await lint(nodeConfig, 'if (process.env.SKIP) return;\nmodule.exports = {};\n', 'src/example.cjs');

    assert.deepEqual(errorRules(result), []);
  });

  it('accepts Node globals', async () => {
    const result = await lint(nodeConfig, 'const mode = process.env.NODE_ENV;\nexport { mode };\n', 'src/example.js');

    assert.deepEqual(errorRules(result), []);
  });
});

describe('Apps Script preset', () => {
  it('rejects Node-only globals in Apps Script source', async () => {
    const result = await lint(appsScript, 'process.exit(1);\nBuffer.from("test");\n', 'Code.js');

    assert.equal(result.messages.filter((message) => message.ruleId === 'no-undef').length, 2);
  });

  it('accepts Node globals in nested build configs', async () => {
    const result = await lint(appsScript, 'export default { mode: process.env.NODE_ENV };\n', 'tools/vite.config.js');

    assert.deepEqual(errorRules(result), []);
  });

  it('supports explicitly exported script entry points and still catches unused locals', async () => {
    const config = [...appsScript, { files: ['Code.js'], languageOptions: { sourceType: 'script' } }];
    const code = `/* exported onOpen, doGet */
function onOpen() {
  SpreadsheetApp.getUi();
}
function doGet() {
  const unused = 1;
  return HtmlService.createHtmlOutput('Hello');
}
`;
    const result = await lint(config, code, 'Code.js');
    const unused = result.messages.filter((message) => message.ruleId === 'no-unused-vars');

    assert.equal(unused.length, 1);
    assert.match(unused[0].message, /'unused'/);
    assert.deepEqual(errorRules(result), ['no-unused-vars']);
  });

  it('accepts Apps Script, google, and OAuth globals', async () => {
    const code = `const title = SpreadsheetApp.getActiveSpreadsheet().getName();
const service = OAuth2.createService(title);

export { service };
`;
    const result = await lint(appsScript, code, 'Code.js');

    assert.deepEqual(errorRules(result), []);
  });

  it('reports Node globals that Apps Script lacks', async () => {
    const code = 'export const run = () => setTimeout(() => process.exit(Buffer.from([1]).length), 1);\n';
    const result = await lint(appsScript, code, 'Code.js');

    assert.equal(result.messages.filter((message) => message.ruleId === 'no-undef').length, 3);
  });

  it('keeps Node globals in tool configs', async () => {
    const result = await lint(appsScript, 'export default { mode: process.env.NODE_ENV };\n', 'vite.config.js');

    assert.deepEqual(result.messages, []);
  });

  it('reports assignment to readonly globals', async () => {
    const result = await lint(appsScript, 'google = 1;\nOAuth1 = 1;\nOAuth2 = 1;\n', 'Code.js');

    assert.equal(result.messages.filter((message) => message.ruleId === 'no-global-assign').length, 3);
  });

  it('skips HTML files when linting a directory', async () => {
    const root = await mkdtemp(join(tmpdir(), 'js-config-'));

    try {
      await writeFile(join(root, 'sidebar.html'), '<html></html>\n');
      await writeFile(
        join(root, 'Code.js'),
        'const title = SpreadsheetApp.getActiveSpreadsheet().getName();\n\nexport { title };\n'
      );
      const eslint = new ESLint({ cwd: root, overrideConfig: appsScript, overrideConfigFile: true });
      const results = await eslint.lintFiles(['.']);

      assert.equal(
        results.some((result) => result.filePath.endsWith('.html')),
        false
      );
      assert.equal(results.find((result) => result.filePath.endsWith('Code.js')).errorCount, 0);
    } finally {
      await rm(root, { force: true, recursive: true });
    }
  });
});

describe('React preset', () => {
  it('rejects Node-only globals in browser source', async () => {
    const result = await lint(react, 'export const mode = process.env.NODE_ENV;\n', 'src/environment.js');

    assert.ok(errorRules(result).includes('no-undef'));
  });

  it('reports missing JSX keys', async () => {
    const code = `const Items = ({ values }) => <ul>{values.map((value) => <li>{value}</li>)}</ul>;
export default Items;
`;
    const result = await lint(react, code, 'src/Items.jsx');

    assert.ok(errorRules(result).includes('@eslint-react/no-missing-key'));
  });

  it('reports conditional Hooks through the official Hooks plugin only', async () => {
    const code = `import { useState } from 'react';

const Button = ({ enabled }) => {
  if (enabled) {
    useState(0);
  }
  return <button type="button">Save</button>;
};
export default Button;
`;
    const result = await lint(react, code, 'src/Button.jsx');

    assert.ok(errorRules(result).includes('react-hooks/rules-of-hooks'));
    assert.equal(
      result.messages.some((message) => message.ruleId === '@eslint-react/rules-of-hooks'),
      false
    );
  });

  it('warns about buttons without an explicit type', async () => {
    const result = await lint(
      react,
      'const Button = () => <button>Save</button>;\nexport default Button;\n',
      'src/Button.jsx'
    );

    assert.ok(
      result.messages.some(
        (message) => message.ruleId === '@eslint-react/dom-no-missing-button-type' && message.severity === 1
      )
    );
  });

  it('does not apply React rules or settings to JSON', async () => {
    const eslint = new ESLint({ overrideConfig: react, overrideConfigFile: true });
    const config = await eslint.calculateConfigForFile('data.json');
    const reactRules = Object.entries(config.rules)
      .filter(([rule, [severity]]) => severity > 0 && /^(?:react(?:-|\/)|@eslint-react\/)/u.test(rule))
      .map(([rule]) => rule);

    assert.deepEqual(reactRules, []);
    assert.equal(config.settings?.react, undefined);
    assert.equal(config.settings?.['react-x'], undefined);

    const result = await lint(react, '{ "b": 1, "a": 2 }\n', 'data.json');

    assert.ok(errorRules(result).includes('jsonc/sort-keys'));
    assert.equal(
      result.messages.some((message) => message.fatal),
      false
    );
  });

  it('accepts an arrow function component', async () => {
    const code = `const Button = () => <button type="button">Save</button>;

export default Button;
`;
    const result = await lint(react, code, 'src/Button.jsx');

    assert.deepEqual(errorRules(result), []);
  });

  it('accepts function declaration components', async () => {
    const code = `function Button() {
  return <button type="button">Save</button>;
}

export default Button;
`;
    const result = await lint(react, code, 'src/Button.jsx');

    assert.deepEqual(errorRules(result), []);
  });

  it('accepts the google global', async () => {
    const code = `const Button = () => <button type="button">{google.script.host}</button>;

export default Button;
`;
    const result = await lint(react, code, 'src/Button.jsx');

    assert.deepEqual(errorRules(result), []);
  });

  it('reports deep relative imports', async () => {
    const code = `import { api } from '../../utils/api.js';

export { api };
`;
    const result = await lint(react, code, 'src/components/Button.jsx');

    assert.ok(errorRules(result).includes('no-restricted-imports'));
  });
});
