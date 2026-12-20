import js from '@eslint/js';
import globals from 'globals';
export default [
  {
    files: ['src/*.js'],
    languageOptions: {
      globals: {
        ...globals.browser,
        ASSETS: 'readonly',
        Tesseract: 'readonly',
        Diff: 'readonly',
      },
    },
    rules: {
      ...js.configs.recommended.rules,
      'no-undef': 'error',
    },
  },
];
