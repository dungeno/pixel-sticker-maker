import js from '@eslint/js';
import globals from 'globals';

export default [
  { ignores: ['build/', 'types/'] },
  js.configs.recommended,
  {
    languageOptions: { globals: globals.node },
    rules: {
      curly: 'error',
      eqeqeq: 'error',
      'max-lines': ['error', 300],
      'no-var': 'error',
      'prefer-const': 'error',
    },
  },
];
