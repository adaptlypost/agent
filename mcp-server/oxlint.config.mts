export default {
  categories: { correctness: 'error' },
  options: { typeAware: true, reportUnusedDisableDirectives: 'warn' },
  env: { builtin: true },
  ignorePatterns: ['dist/**'],
  rules: {
    'no-unused-vars': ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^_', caughtErrorsIgnorePattern: '^_' }],
    'typescript/consistent-type-imports': 'error',
  },
};
