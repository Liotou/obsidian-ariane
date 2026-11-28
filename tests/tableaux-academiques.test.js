// Export Word : les tableaux de la note prennent le style de tableau choisi
// (« Tableau académique ») s'il est dans le modèle, sans bordures imposées ;
// sinon la grille du modèle, ses bordures posées à leur place dans <w:tblPr>.
const test = require('node:test');
const assert = require('node:assert');
const path = require('path');
const { spawnSync } = require('child_process');

const SCRIPT = path.join(__dirname, '..', 'pandoc', 'finition.py');
const CODE = `
import sys, json, importlib.util
spec = importlib.util.spec_from_file_location('finition', sys.argv[1])
f = importlib.util.module_from_spec(spec); spec.loader.exec_module(f)
tbl = ('<w:tbl><w:tblPr><w:tblStyle w:val="Table" /><w:tblW w:type="auto" w:w="0" />'
       '<w:tblLook w:firstRow="1" /></w:tblPr>'
       '<w:tr><w:tc><w:p><w:pPr><w:pStyle w:val="Compact" /></w:pPr><w:r><w:t>A</w:t></w:r></w:p></w:tc></w:tr>'
       '<w:tr><w:tc><w:p><w:r><w:t>1</w:t></w:r></w:p></w:tc></w:tr></w:tbl>')
table = {'tableau académique': 'Tableauacademique', 'table grid': 'Grilledutableau',
         'en-tête de tableau académique': 'Entetedetableauacademique'}
propre = f.habiller_tableaux(tbl, 'Entetedetableauacademique', 'Casedetableauacademique',
                             f.style_du_modele(table, 'Tableau académique'), set(table.values()), True)
grille = f.habiller_tableaux(tbl, 'Titredetableau', 'Champdetableau', 'Grilledutableau', set(table.values()))
print(json.dumps({'propre': propre, 'grille': grille,
                  'absent': f.style_du_modele(table, 'Tableau inconnu'),
                  'compact': f.style_du_modele(table, 'Table Grid')}))
`;

test('export Word : style de tableau du modèle, ou grille à défaut', (t) => {
  const r = spawnSync('python3', ['-I', '-c', CODE, SCRIPT], { encoding: 'utf-8' });
  if (r.error) { t.skip('python3 absent'); return; }
  assert.equal(r.status, 0, r.stderr);
  const { propre, grille, absent, compact } = JSON.parse(r.stdout);
  // Le style choisi, tel quel : ni bordures imposées, ni autre style.
  assert.match(propre, /<w:tblPr><w:tblStyle w:val="Tableauacademique"\/><w:tblW /);
  assert.doesNotMatch(propre, /tblBorders/);
  assert.match(propre, /<w:pStyle w:val="Entetedetableauacademique"\/><\/w:pPr><w:r><w:t>A</);
  assert.match(propre, /<w:pStyle w:val="Casedetableauacademique"\/><\/w:pPr><w:r><w:t>1</);
  // À défaut : la grille, ses bordures après le style et la largeur, avant
  // <w:tblLook> (l'ordre du schéma).
  assert.match(grille, /<w:tblPr><w:tblStyle w:val="Grilledutableau"\/><w:tblW w:type="auto" w:w="0" \/><w:tblBorders>.*<\/w:tblBorders><w:tblLook /);
  assert.equal(absent, '', 'un style absent du modèle n’est pas inventé');
  assert.equal(compact, 'Grilledutableau');
});
