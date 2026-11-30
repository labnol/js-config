import react from '@eslint-react/eslint-plugin';
import prettier from 'eslint-config-prettier/flat';
import reactHooks from 'eslint-plugin-react-hooks';
import { reactRefresh } from 'eslint-plugin-react-refresh';
import globals from 'globals';

import { base, JS_FILES } from './base.js';
import { REACT_RULES } from './react-rules.js';

// Keep the official Hooks and Compiler rules as the single source for overlapping checks.
const hooksRules = new Set(Object.keys(reactHooks.configs.flat.recommended.rules).map((rule) => rule.split('/')[1]));
const recommendedRules = Object.fromEntries(
  Object.entries(react.configs.recommended.rules).filter(([rule]) => !hooksRules.has(rule.split('/')[1]))
);

export default [
  ...base,
  {
    ...react.configs.recommended,
    name: '@labnol/react/recommended',
    files: JS_FILES,
    rules: recommendedRules,
    settings: { 'react-x': { version: '19' } },
  },
  { ...reactHooks.configs.flat.recommended, name: '@labnol/react/hooks', files: JS_FILES },
  {
    name: '@labnol/react',
    files: JS_FILES,
    plugins: { 'react-refresh': reactRefresh.plugin },
    languageOptions: { globals: { ...globals.browser, google: 'readonly' } },
    rules: REACT_RULES,
  },
  // Must be last: turns off stylistic rules that conflict with Prettier
  prettier,
];
