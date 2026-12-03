# JavaScript ESLint and Prettier Config for Apps Script, Node.js, and React

Shared ESLint and Prettier settings for your JavaScript, Google Apps Script, Node.js, and React projects:

- **ESLint** finds code problems, such as unused variables and incorrect React Hooks.
- **Prettier** formats your code, including spacing, quotes, and line breaks.

Created by [Amit Agarwal](https://x.com/labnol) for [Digital Inspiration](https://digitalinspiration.com/) and used in [Mail Merge](https://digitalinspiration.com/mail-merge), [Document Studio](https://digitalinspiration.com/document-studio), and [labnol.org](https://www.labnol.org/).

## Quick Start

Run these commands in your project's root folder, where `package.json` lives.

### 1. Install the Package

```bash
npm install -D @labnol/js-config
```

ESLint and Prettier are included.

For a **React project**, also install the React plugins:

```bash
npm install -D @eslint-react/eslint-plugin eslint-plugin-react-hooks eslint-plugin-react-refresh
```

This preset checks JavaScript and JSX; it does not add TypeScript (`.ts` or `.tsx`) linting.

<details>
<summary>Using pnpm or Yarn?</summary>

With pnpm or Yarn, also list ESLint and Prettier so their commands are available in project scripts:

```bash
pnpm add -D @labnol/js-config eslint@^10 prettier@^3
```

```bash
yarn add -D @labnol/js-config eslint@^10 prettier@^3
```

For React, install the extra plugins above with `pnpm add -D` or `yarn add -D` too. Yarn users must also add `typescript@~6.0`: the React plugin needs it (TypeScript 7 is not supported yet), and Yarn does not install missing peer dependencies the way npm and pnpm do.

</details>

### 2. Choose an ESLint Preset

Create `eslint.config.mjs` in your project's root folder. Choose **one** of the following snippets.

**Google Apps Script:**

```js
export { default } from '@labnol/js-config/eslint/appsscript';
```

**Node.js:**

```js
export { default } from '@labnol/js-config/eslint/node';
```

**React with Vite:**

```js
export { default } from '@labnol/js-config/eslint/react';
```

The `.mjs` extension works in both CommonJS and ESM projects. If your project already has an ESLint config, update it or [extend the preset](#change-an-eslint-rule); keep a single ESLint config file.

### 3. Set Up Prettier and Scripts

Merge these fields into your existing `package.json`. Keep your other fields and scripts:

```json
{
  "prettier": "@labnol/js-config/prettier",
  "scripts": {
    "lint": "eslint .",
    "lint:fix": "eslint . --fix",
    "format": "prettier --write .",
    "format:check": "prettier --check ."
  }
}
```

If you already have a Prettier config, use a single configuration location. To keep your existing options, [extend the shared Prettier config](#change-a-prettier-option).

### 4. Check Your Code

```bash
npm run lint
npm run format:check
```

These commands report problems without changing your files. To fix issues that the tools can handle automatically, run:

```bash
npm run lint:fix
npm run format
```

Some lint problems need a manual edit. ESLint reports the file, line, and rule involved. Warnings do not fail the lint command by default; errors do.

## What You Get

| Preset              | What it adds                                                                                             |
| ------------------- | -------------------------------------------------------------------------------------------------------- |
| `eslint/appsscript` | Apps Script globals such as `SpreadsheetApp`, plus `google`, `OAuth1`, and `OAuth2`                      |
| `eslint/node`       | Node.js globals and warnings about circular imports                                                      |
| `eslint/react`      | Browser globals, React checks, Hooks and Compiler checks, and Fast Refresh warnings                      |
| `prettier`          | A 120-character line-width target, single quotes, semicolons, two-space indentation, and LF line endings |
| `prettier/tailwind` | The same formatting, plus sorted Tailwind classes                                                        |

All ESLint presets use ESLint 10 flat config. They check JavaScript (`.js`, `.mjs`, `.cjs`) and JSON (`.json`, `.jsonc`) files. The React preset also supports JSX (`.jsx`). They ignore generated `dist` and `build` folders and npm lockfiles, including in nested projects. HTML templates and `.gs` files are not included in ESLint checks; use JavaScript source files such as `Code.js` for Apps Script.

The shared rules catch unused variables, require strict equality (`===`), and prevent nested ternaries and reassigned parameters. They sort imports and JSON keys, while leaving formatting to Prettier. Console calls and default exports produce warnings; default exports are allowed in tool config files.

## Tailwind Class Sorting (Optional)

This works with any project using Tailwind, including React projects. Install the optional plugin:

```bash
npm install -D prettier-plugin-tailwindcss
```

Change the `prettier` field in your `package.json` to:

```json
{
  "prettier": "@labnol/js-config/prettier/tailwind"
}
```

Keep the scripts from the quick start. `npm run format` will now sort Tailwind classes as well as format your code.

## Customize the Settings

### Change an ESLint Rule

Import your chosen preset and put overrides **after** it. For example, to allow console calls in a Node.js project:

```js
import node from '@labnol/js-config/eslint/node';

export default [...node, { rules: { 'no-console': 'off' } }];
```

Use the `appsscript` or `react` import path instead for those projects.

### Change a Prettier Option

Use `.prettierrc.mjs` instead of the `prettier` field in `package.json`. Move any existing Prettier options into this file and keep one Prettier configuration:

```js
import base from '@labnol/js-config/prettier' with { type: 'json' };

export default { ...base, printWidth: 100 };
```

For Tailwind, import from `@labnol/js-config/prettier/tailwind` instead; that preset is JavaScript, so omit `with { type: 'json' }`.

## Project-Specific Setup

### Apps Script Entry Points

If your source uses a bundler, keep normal JavaScript exports. For `.js` files deployed directly to Apps Script, use script mode so ESLint can recognize functions called by triggers, custom menus, or `google.script.run`.

In `eslint.config.mjs`:

```js
import appsScript from '@labnol/js-config/eslint/appsscript';

export default [...appsScript, { files: ['Code.js'], languageOptions: { sourceType: 'script' } }];
```

In `Code.js`, list those functions in an `exported` comment:

```js
/* exported onOpen, doGet */
function onOpen() {
  SpreadsheetApp.getUi();
}

function doGet() {
  return HtmlService.createHtmlOutput('Hello');
}
```

Adjust the file pattern and function names for your project. Unused local variables and unlisted functions are still checked. The `exported` comment only works in script mode.

### Node.js Code Inside an Apps Script Project

Apps Script source has no Node.js globals such as `process`, `Buffer`, `fetch`, or `setTimeout`. Tool files matching `*.config.js`, `*.config.mjs`, or `*.config.cjs` get Node.js globals automatically, including in nested folders.

For other files that run in Node.js, such as local scripts or tests, install `globals` directly:

```bash
npm install -D globals
```

Then add the relevant folders to your ESLint config:

```js
import appsScript from '@labnol/js-config/eslint/appsscript';
import globals from 'globals';

export default [
  ...appsScript,
  { files: ['scripts/**/*.js', '**/*.test.js'], languageOptions: { globals: globals.node } },
];
```

### React Versions and Environment Variables

The React preset targets React 19. For React 18, override the version in `eslint.config.mjs`:

```js
import react from '@labnol/js-config/eslint/react';

export default [...react, { settings: { 'react-x': { version: '18' } } }];
```

Browser source does not include Node.js's `process` global. In a Vite app, use `import.meta.env` for environment variables. Tool config files retain Node.js globals.

## Contributing

For package development checks and release instructions, see [CONTRIBUTING.md](CONTRIBUTING.md).
