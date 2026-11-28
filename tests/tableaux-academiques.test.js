// Export Word : les tableaux de la note prennent le style de tableau choisi
// (« Tableau académique ») s'il est dans le modèle, sans bordures imposées ;
// sinon la grille du modèle, ses bordures posées à leur place dans <w:tblPr>.
const test = require('node:test');
const assert = require('node:assert');
const Ariane = require('./obsidian-factice.js');
const F = Ariane._test.FinitionWord._;

test('export Word : style de tableau du modèle, ou grille à défaut', () => {
  const tbl = '<w:tbl><w:tblPr><w:tblStyle w:val="Table" /><w:tblW w:type="auto" w:w="0" />'
    + '<w:tblLook w:firstRow="1" /></w:tblPr>'
    + '<w:tr><w:tc><w:p><w:pPr><w:pStyle w:val="Compact" /></w:pPr><w:r><w:t>A</w:t></w:r></w:p></w:tc></w:tr>'
    + '<w:tr><w:tc><w:p><w:r><w:t>1</w:t></w:r></w:p></w:tc></w:tr></w:tbl>';
  const table = { 'tableau académique': 'Tableauacademique', 'table grid': 'Grilledutableau',
    'en-tête de tableau académique': 'Entetedetableauacademique' };
  const connus = new Set(Object.values(table));
  const propre = F.habillerTableaux(tbl, 'Entetedetableauacademique', 'Casedetableauacademique',
    F.styleDuModele(table, 'Tableau académique'), connus, true);
  const grille = F.habillerTableaux(tbl, 'Titredetableau', 'Champdetableau', 'Grilledutableau', connus, false);
  const absent = F.styleDuModele(table, 'Tableau inconnu');
  const compact = F.styleDuModele(table, 'Table Grid');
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
