import { FlatCompat } from '@eslint/eslintrc';
import js from '@eslint/js';
import globals from 'globals';
import tseslint from 'typescript-eslint';
import security from 'eslint-plugin-security';
import noSecrets from 'eslint-plugin-no-secrets';
import n from 'eslint-plugin-n';
import sonarjs from 'eslint-plugin-sonarjs';

const compat = new FlatCompat({
  baseDirectory: import.meta.dirname,
});

export default tseslint.config(
  {
    ignores: [
      'dist/**',
      'node_modules/**',
      'coverage/**',
      '**/*.d.ts',
      'eslint.config.mjs',
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  ...compat.extends('plugin:prettier/recommended'),
  {
    languageOptions: {
      globals: {
        ...globals.node,
        ...globals.jest,
      },
      parserOptions: {
        project: 'tsconfig.json',
        tsconfigRootDir: import.meta.dirname,
        sourceType: 'module',
      },
    },
    plugins: {
      security,
      'no-secrets': noSecrets,
      n,
      sonarjs,
    },

    rules: {
      // your existing relaxations
      '@typescript-eslint/interface-name-prefix': 'off',
      '@typescript-eslint/explicit-function-return-type': 'off',
      '@typescript-eslint/explicit-module-boundary-types': 'off',
      '@typescript-eslint/no-explicit-any': 'off',

      // ----------------------------
      // Security-ish rules (Bandit-like)
      // ----------------------------
      'security/detect-eval-with-expression': 'error',
      'security/detect-non-literal-fs-filename': 'warn',
      'security/detect-non-literal-regexp': 'warn',
      'security/detect-unsafe-regex': 'warn',
      'security/detect-child-process': 'warn',
      'security/detect-object-injection': 'warn',

      // Secrets scanning (tune tolerance if noisy)
      'no-secrets/no-secrets': ['warn', { tolerance: 4.2 }],

      // Node best practices
      'n/no-deprecated-api': 'warn',
      'n/no-unsupported-features/es-syntax': 'off', // TS handles syntax
      'n/no-missing-import': 'off', // TS handles imports

      // Optional: quality rules that often catch risky code paths
      'sonarjs/no-duplicate-string': 'off',
      'sonarjs/cognitive-complexity': ['warn', 20],
    },
  },
);
