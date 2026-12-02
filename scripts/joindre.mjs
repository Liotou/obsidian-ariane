// Écrit src/07a-fichiers-joints.js : les fichiers que l'export Word et le pont
// avec Claude lisent sur le disque (pandoc/, mcp/, competence/), en clair.
// L'annuaire d'Obsidian n'installe que main.js, manifest.json et styles.css :
// Ariane les porte donc en elle, et les pose dans son dossier quand une
// fonction en a besoin (assurerFichiersJoints).
//
//   node scripts/joindre.mjs             écrit le fragment
//   node scripts/joindre.mjs --verifier  échoue s'il n'est plus à jour
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const RACINE = join(dirname(fileURLToPath(import.meta.url)), '..');
const SORTIE = join(RACINE, 'src', '07a-fichiers-joints.js');

function lister(rel) {
  return readdirSync(join(RACINE, rel), { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1))
    .flatMap((e) => (e.name.startsWith('.') || e.name === '__pycache__' ? [] : e.isDirectory() ? lister(rel + '/' + e.name) : [rel + '/' + e.name]));
}

export function fragment() {
  const t = ['// Produit par scripts/joindre.mjs (npm run joindre) : ne pas éditer ici.',
    '// Les fichiers de pandoc/, mcp/ et competence/, ligne à ligne.', 'const FICHIERS_JOINTS = {'];
  for (const f of ['pandoc', 'mcp', 'competence'].flatMap(lister)) {
    t.push('  ' + JSON.stringify(f) + ': [');
    for (const l of readFileSync(join(RACINE, f), 'utf8').split('\n')) t.push('    ' + JSON.stringify(l) + ',');
    t.push("  ].join('\\n'),");
  }
  t.push('};', '', '');
  return t.join('\n');
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const attendu = fragment();
  if (process.argv.includes('--verifier')) {
    if (readFileSync(SORTIE, 'utf8') !== attendu) { console.error('src/07a-fichiers-joints.js n’est plus à jour : npm run joindre'); process.exit(1); }
  } else { writeFileSync(SORTIE, attendu); console.log(attendu.length + ' octets'); }
}
