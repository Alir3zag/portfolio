import js from '@eslint/js';
import globals from 'globals';

export default [
  { ignores: ['dist/', 'test-results/', 'playwright-report/'] },
  js.configs.recommended,
  { files: ['js/**'], languageOptions: { sourceType: 'script', globals: globals.browser } },
  {
    files: ['scripts/**', 'tests/**', '*.mjs'],
    languageOptions: { globals: { ...globals.node, ...globals.browser } },
  },
];
