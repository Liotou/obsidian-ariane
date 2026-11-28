// Titres des tableaux : chaque tableau est numéroté « Tableau N », titré ou
// non, comme les figures. Le titre s'écrit au-dessus du tableau, séparé de
// lui par une ligne vide : « Tableau : Mon titre ». À l'export Word, il
// devient un titre pandoc (« Table: »), que la finition numérote.
const test = require('node:test');
const assert = require('node:assert');
const path = require('path');
const { spawnSync } = require('child_process');
const Ariane = require('./obsidian-factice.js');
const { tableauxDeNote, tableauDeLigne, lignesAvecTitreTableau, ecartDeLignes, titreTableauLisible,
  preparerMarkdownExport } = Ariane._test;

const NOTE = [
  '---', 'titre: | pas | un tableau |', '|---|---|', '---',
  'Texte.',
  '',
  'Tableau : Les actants',
  '',
  '| A | B |',
  '|---|:---:|',
  '| 1 | 2 |',
  '',
  '```',
  '| code | code |',
  '|---|---|',
  '```',
  '> | encadré | x |',
  '> |---|---|',
  '',
  'Un paragraphe.',
  '',
  'C | D',
  '--|--',
  'e | f',
  '',
  'Table: Second',
  '',
  '| X |',
  '|---|',
];

test('tableaux : repérés hors propriétés, code et encadrés, numérotés, titrés ou non', () => {
  assert.deepEqual(tableauxDeNote(NOTE), [
    { ligne: 8, fin: 10, titre: 'Les actants', ligneTitre: 6, numero: 1 },
    { ligne: 21, fin: 23, titre: '', ligneTitre: -1, numero: 2 },
    { ligne: 27, fin: 28, titre: 'Second', ligneTitre: 25, numero: 3 },
  ]);
  // Un titre collé au tableau, sans ligne vide, n'en est pas un.
  assert.equal(tableauxDeNote(['Tableau : collé', '| A |', '|---|'])[0].ligneTitre, -1);
  assert.equal(tableauDeLigne(NOTE, 6).numero, 1, 'sur le titre');
  assert.equal(tableauDeLigne(NOTE, 7).numero, 1, 'entre le titre et le tableau');
  assert.equal(tableauDeLigne(NOTE, 22).numero, 2, 'dans le tableau');
  assert.equal(tableauDeLigne(NOTE, 4), null);
});

test('tableaux : titre posé, remplacé, retiré', () => {
  // Posé au-dessus d'un tableau sans titre, une ligne vide entre eux ; un
  // blanc au-dessus, s'il suit du texte.
  const pose = lignesAvecTitreTableau(['Texte.', '| A |', '|---|'], 1, '  Mon   titre ');
  assert.deepEqual(pose, ['Texte.', '', 'Tableau : Mon titre', '', '| A |', '|---|']);
  assert.deepEqual(lignesAvecTitreTableau(['Texte.', '', '| A |', '|---|'], 2, 'T'),
    ['Texte.', '', 'Tableau : T', '', '| A |', '|---|']);
  // Remplacé.
  assert.deepEqual(lignesAvecTitreTableau(pose, 4, 'Autre'), ['Texte.', '', 'Tableau : Autre', '', '| A |', '|---|']);
  // Retiré : le titre et la ligne vide qui le suivait.
  assert.deepEqual(lignesAvecTitreTableau(pose, 4, ''), ['Texte.', '', '| A |', '|---|']);
  // Plus un tableau à cette ligne : rien ne change.
  assert.deepEqual(lignesAvecTitreTableau(pose, 0, 'X'), pose);
  // Les liens du titre, réduits à leur texte pour l'affichage.
  assert.equal(titreTableauLisible('Selon [[@hardy2016|Hardy]] et [[Notes/Concept#x]]'), 'Selon Hardy et Concept');
});

test('tableaux : seul ce qui change est réécrit', () => {
  assert.deepEqual(ecartDeLignes(['a', '', 'T'], ['a', '', 'Tableau : x', '', 'T']),
    { debut: 2, fin: 2, lignes: ['Tableau : x', ''] });
  assert.deepEqual(ecartDeLignes(['a', 'Tableau : x', '', 'T'], ['a', 'T']), { debut: 1, fin: 3, lignes: [] });
  assert.deepEqual(ecartDeLignes(['a', 'b'], ['a', 'c']), { debut: 1, fin: 2, lignes: ['c'] });
});

test('export : chaque tableau reçoit un titre pandoc, au-dessus de lui', () => {
  const md = preparerMarkdownExport(NOTE.join('\n'), () => null, {});
  const l = md.split('\n');
  assert.ok(l.includes('Table: Les actants'), md);
  assert.ok(l.includes('Table: Second'), md);
  // Sans titre : une espace insécable, que la finition numérote seule.
  // Ses rangées sans barres aux bouts les reçoivent : le tableau reste d'un bloc.
  const i = l.indexOf('| C | D |');
  assert.deepEqual(l.slice(i - 3, i + 3), ['', 'Table: \u00a0', '', '| C | D |', '| --|-- |', '| e | f |'], md);
  assert.ok(!md.includes('Tableau :'), md);
  // Réglage coupé : aucun titre ajouté ni converti.
  const brut = preparerMarkdownExport(NOTE.join('\n'), () => null, { tableaux: false });
  // (l'espace devant le deux-points y devient insécable, comme tout le texte)
  assert.match(brut, /Tableau\s:\sLes actants/, brut);
  assert.ok(!brut.includes('Table: \u00a0'), brut);
});

const SCRIPT = path.join(__dirname, '..', 'pandoc', 'finition.py');
const FINITION = `
import sys, json, importlib.util
spec = importlib.util.spec_from_file_location('finition', sys.argv[1])
f = importlib.util.module_from_spec(spec); spec.loader.exec_module(f)
doc = ('<w:body>'
  '<w:p><w:pPr><w:pStyle w:val="TableCaption" /></w:pPr><w:r><w:t>Les actants</w:t></w:r></w:p><w:tbl/>'
  '<w:p><w:pPr><w:pStyle w:val="TableCaption" /></w:pPr><w:r><w:t xml:space="preserve">\\u00a0</w:t></w:r></w:p><w:tbl/>'
  '</w:body>')
d, n = f.numeroter_tableaux(doc, {}, {})
print(json.dumps({'doc': d, 'n': n}))
`;

test('export Word : « Tableau N. Titre », style Légende, centré, gardé avec son tableau', (t) => {
  const r = spawnSync('python3', ['-I', '-c', FINITION, SCRIPT], { encoding: 'utf-8' });
  if (r.error) { t.skip('python3 absent'); return; }
  assert.equal(r.status, 0, r.stderr);
  const { doc, n } = JSON.parse(r.stdout);
  assert.equal(n, 2);
  const ppr = '<w:pPr><w:pStyle w:val="caption" /><w:keepNext/><w:ind w:left="0" w:right="0" w:firstLine="0"/><w:jc w:val="center"/></w:pPr>';
  const champ = (k) => '<w:r><w:t xml:space="preserve">Tableau </w:t></w:r><w:fldSimple w:instr=" SEQ Tableau \\* ARABIC ">'
    + '<w:r><w:rPr><w:noProof/></w:rPr><w:t>' + k + '</w:t></w:r></w:fldSimple>';
  assert.ok(doc.includes(ppr + champ(1) + '<w:r><w:t xml:space="preserve">. </w:t></w:r><w:r><w:t>Les actants</w:t></w:r></w:p>'), doc);
  // Sans titre : le numéro seul, sans point.
  assert.ok(doc.includes(ppr + champ(2) + '</w:p>'), doc);
});
