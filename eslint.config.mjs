// Le contrôle de l'annuaire des greffons d'Obsidian (community.obsidian.md),
// reproduit ici : `npm run lint`. L'annuaire passe eslint-plugin-obsidianmd
// sur les sources de chaque greffon ; tant qu'il trouve une erreur, le
// greffon n'est pas installable. Les règles que l'annuaire durcit pour les
// nouvelles inscriptions sont mises ici en erreur, comme chez lui.
//
// Les fragments de src/ partagent une seule portée (voir scripts/build.mjs) :
// no-undef et no-unused-vars n'ont donc pas de sens fragment par fragment ;
// l'annuaire coupe d'ailleurs no-undef.
import { defineConfig, globalIgnores } from 'eslint/config';
import obsidianmd from 'eslint-plugin-obsidianmd';

export default defineConfig([
  globalIgnores(['node_modules', 'tests', 'scripts', 'docs', '**/*.mjs', '**/*.cjs']),
  ...obsidianmd.configs.recommended,
  {
    rules: {
      'no-undef': 'off',
      '@typescript-eslint/no-unused-vars': 'off',
      'obsidianmd/settings-tab/no-manual-html-headings': 'error',
      'obsidianmd/settings-tab/no-problematic-settings-headings': 'error',
      'obsidianmd/sample-names': 'error',
      'obsidianmd/no-sample-code': 'error',
      'obsidianmd/platform': 'error',
      'obsidianmd/detach-leaves': 'error',
      'obsidianmd/no-static-styles-assignment': 'error',
    },
  },
]);
