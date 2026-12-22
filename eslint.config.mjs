// Correctness rules only: undefined names, unused code and unsafe patterns.
// Layout and style are not linted.
import js from '@eslint/js';
import globals from 'globals';

const rules = {
  ...js.configs.recommended.rules,
  'no-eval': 'error',
  'no-implied-eval': 'error',
  'no-new-func': 'error',
  'no-script-url': 'error',
  'no-control-regex': 'off', // Rejecting control characters in input is deliberate here.
  'preserve-caught-error': 'off', // Shopper-facing errors deliberately leave the cause out.
  'no-useless-assignment': 'off', // Misreads values that are only read in a catch block.
  'no-unused-vars': ['error', { argsIgnorePattern: '^_', caughtErrorsIgnorePattern: '^_', varsIgnorePattern: '^_' }],
};

export default [
  { ignores: ['**/node_modules/**', '**/dist/**', '**/.wrangler/**', 'manual-tests/**', 'memory/**', 'my-project-view/**', 'study/**', 'playwright-report/**', 'test-results/**', '**/*.ts'] },
  { files: ['assets/**/*.js'], languageOptions: { sourceType: 'script', globals: { ...globals.browser, Shopify: 'readonly' } }, rules },
  { files: ['scripts/**/*.cjs', 'tests/**/*.cjs'], languageOptions: { sourceType: 'commonjs', globals: globals.node }, rules },
  // These scripts pass functions into a browser page.
  { files: ['scripts/performance/**/*.cjs'], languageOptions: { globals: globals.browser } },
  // Tests feed hostile addresses to the code on purpose.
  { files: ['tests/**/*.cjs'], rules: { 'no-script-url': 'off', 'no-useless-escape': 'off' } },
  { files: ['**/*.mjs', 'scripts/wholesale-draft-order-worker.js'], languageOptions: { sourceType: 'module', globals: { ...globals.node, ...globals.browser } }, rules },
  { files: ['services/assistant/src/**/*.js'], languageOptions: { sourceType: 'module', globals: { ...globals.serviceworker, ...globals.browser } }, rules },
];
