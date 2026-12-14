import svelte from 'eslint-plugin-svelte';
import tseslint from 'typescript-eslint';
import baseConfig from '../../eslint.config.mts';

export default [
  ...baseConfig,
  ...svelte.configs['flat/recommended'],
  ...svelte.configs['flat/prettier'],
  {
    files: ['**/*.svelte', '**/*.svelte.ts'],
    languageOptions: {
      parserOptions: {
        parser: tseslint.parser,
        project: ['./tsconfig.lib.json', './tsconfig.spec.json'],
        tsconfigRootDir: new URL('.', import.meta.url).pathname,
        extraFileExtensions: ['.svelte'],
      },
    },
    rules: {
      'svelte/require-each-key': 'warn',
      'svelte/no-at-html-tags': 'warn',
      'svelte/prefer-svelte-reactivity': 'warn',
    },
  },
];
