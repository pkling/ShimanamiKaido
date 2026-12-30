import js from '@eslint/js';
import ts from 'typescript-eslint';
import globals from 'globals';
export default ts.config({ ignores: ['dist', 'build', 'public', 'test-results', 'playwright-report'] }, js.configs.recommended, ...ts.configs.recommended, { languageOptions: { globals: { ...globals.browser, ...globals.node } }, rules: { '@typescript-eslint/no-unused-expressions': 'off', 'no-restricted-syntax': ['error', { selector: "Literal[value=/^\\/(models|data|textures|fonts)\\//]", message: 'Absolute paths break under the GitHub Pages sub-path; use url().' }] } });
