// Rules the React preset adds on top of the shared ones in rules.js.
export const REACT_RULES = {
  // Vite resolves extensionless imports and folder index files
  'import-x/extensions': 'off',
  // Vite path aliases (@components/...) aren't resolvable without extra resolver setup
  'import-x/no-unresolved': 'off',
  'no-restricted-imports': ['error', { patterns: [{ group: ['../../*'], message: 'Use a path alias instead.' }] }],
  // Common in existing code, so warn instead of blocking a project that adopts the preset
  'react-hooks/set-state-in-effect': 'warn',
  'react-refresh/only-export-components': ['warn', { allowConstantExport: true }],
  // A <button> without a type submits the surrounding form
  '@eslint-react/dom-no-missing-button-type': 'warn',
  '@eslint-react/no-unstable-context-value': 'warn',
  '@eslint-react/no-array-index-key': 'warn',
  '@eslint-react/use-state': 'warn',
};
