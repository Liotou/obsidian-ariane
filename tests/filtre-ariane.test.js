// Le filtre pandoc d'Ariane (pandoc/ariane.lua) et l'installation, par la
// finition, des styles de rôle que le modèle n'a pas. Sautés si pandoc ou
// Python manquent.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');
const Ariane = require('./obsidian-factice.js');

const LUA = path.join(__dirname, '..', 'pandoc', 'ariane.lua');
const FINITION = path.join(__dirname, '..', 'pandoc', 'finition.py');
const present = (cmd) => { const r = spawnSync(cmd, ['--version']); return !r.error && r.status === 0; };

// Les paragraphes du document : [style, texte], le texte des champs gardé.
function paragraphes(docx) {
  const r = spawnSync('python3', ['-I', '-c',
    'import sys,zipfile;sys.stdout.write(zipfile.ZipFile(sys.argv[1]).read("word/document.xml").decode("utf-8"))', docx],
  { encoding: 'utf-8' });
  return [...r.stdout.matchAll(/<w:p>([\s\S]*?)<\/w:p>/g)].map((m) => {
    const st = /<w:pStyle w:val="([^"]+)"/.exec(m[1]);
    return [st ? st[1] : '', m[1].replace(/<w:drawing>[\s\S]*?<\/w:drawing>/g, '[image]').replace(/<[^>]+>/g, '')];
  });
}

test('filtre d’Ariane : figures et tableaux numérotés, styles et libellés réglés', (t) => {
  if (!present('pandoc') || !present('python3')) { t.skip('pandoc ou python3 absent'); return; }
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ariane-lua-'));
  try {
    const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGP4//8/AAX+Av4N70a4AAAAAElFTkSuQmCC', 'base64');
    fs.writeFileSync(path.join(dir, 'a.png'), png);
    fs.writeFileSync(path.join(dir, 'n.md'), [
      '![Ma légende](a.png){#fig-a}', '', '![ ](a.png)', '',
      'Table: Les actants', '', '| A |', '|---|', '| 1 |', '', 'Table:  ', '', '| B |', '|---|', '| 2 |', '',
      '| Sans titre |', '|---|', '| 3 |', '',
    ].join('\n'));
    const docx = path.join(dir, 'n.docx');
    const r = spawnSync('pandoc', [path.join(dir, 'n.md'), '--lua-filter', LUA, '-M', 'ariane-libelle-tableau=Table',
      '-M', 'ariane-style-legende=Ma légende', '-o', docx], { encoding: 'utf-8', cwd: dir });
    assert.equal(r.status, 0, r.stderr);
    const p = paragraphes(docx).filter((x) => x[1] || x[0]);
    assert.deepEqual(p.slice(0, 6), [
      ['Figure', '[image]'], ['Malégende', 'Figure 1. Ma légende'],
      ['Figure', '[image]'], ['Malégende', 'Figure 2'],
      ['Légendedetableau', 'Table 1. Les actants'], ['Compact', 'A'],
    ]);
    assert.ok(p.some((x) => x[0] === 'Légendedetableau' && x[1] === 'Table 2'), 'tableau au titre vide : le numéro seul');
    assert.equal(p.filter((x) => x[0] === 'Légendedetableau').length, 2, 'un tableau sans « Table: » n’est pas numéroté');
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('finition : les styles de rôle absents du modèle sont installés, ceux du modèle respectés', (t) => {
  if (!present('python3')) { t.skip('python3 absent'); return; }
  const defs = JSON.stringify(Object.entries(Ariane.DEFINITIONS_STYLES).map(([role, d]) => Object.assign({ role,
    nom: { figure: 'Figure', legende: 'Légende de figure', titreTableau: 'Légende de tableau', tableau: 'Tableau académique',
      caseTableau: 'Case', enteteTableau: 'En-tête' }[role] }, d)));
  const code = `
import sys, json, importlib.util
spec = importlib.util.spec_from_file_location('finition', sys.argv[1])
f = importlib.util.module_from_spec(spec); spec.loader.exec_module(f)
styles = ('<w:styles><w:style w:type="paragraph" w:styleId="Normal"><w:name w:val="Normal"/></w:style>'
  '<w:style w:type="paragraph" w:styleId="Lgende"><w:name w:val="caption"/></w:style>'
  '<w:style w:type="paragraph" w:customStyle="1" w:styleId="Légendedefigure"><w:name w:val="Légende de figure"/><w:basedOn w:val="BodyText"/><w:qFormat/></w:style>'
  '<w:style w:type="paragraph" w:customStyle="1" w:styleId="Figure"><w:name w:val="Figure"/><w:pPr><w:jc w:val="right"/></w:pPr></w:style>'
  '</w:styles>')
pieces = {'word/styles.xml': styles.encode('utf-8')}
n = f.installer_styles(pieces, {'figure'}, json.loads(sys.argv[2]))
print(json.dumps({'n': n, 'xml': pieces['word/styles.xml'].decode('utf-8')}))
`;
  const r = spawnSync('python3', ['-I', '-c', code, FINITION, defs], { encoding: 'utf-8' });
  assert.equal(r.status, 0, r.stderr);
  const { n, xml } = JSON.parse(r.stdout);
  assert.equal(n, 5, 'tous sauf « Figure », que le modèle définit');
  // Le style nu de pandoc remplacé, sous le même identifiant, hérité de la Légende, centré.
  assert.match(xml, /<w:style w:type="paragraph" w:customStyle="1" w:styleId="Légendedefigure"><w:name w:val="Légende de figure"\/><w:basedOn w:val="Lgende"\/><w:qFormat\/><w:pPr><w:spacing w:after="240"\/><w:ind w:left="0" w:right="0" w:firstLine="0"\/><w:jc w:val="center"\/><\/w:pPr><\/w:style>/);
  assert.equal((xml.match(/w:styleId="Légendedefigure"/g) || []).length, 1);
  // Le style du modèle, intact.
  assert.match(xml, /w:styleId="Figure"><w:name w:val="Figure"\/><w:pPr><w:jc w:val="right"\/>/);
  // Le style de tableau, ajouté.
  assert.match(xml, /<w:style w:type="table" w:customStyle="1" w:styleId="Tableauacadémique"><w:name w:val="Tableau académique"\/><w:qFormat\/>/);
});

test('vérificateur de modèle : d’où vient le style de chaque rôle', () => {
  const roles = Object.assign({}, Ariane._test.DEFAULT_SETTINGS.exportRoles, { titre1: '', citation: 'Citation intense', corps: 'Style perdu' });
  const e = Object.fromEntries(Ariane.etatRoles(roles, ['Normal', 'Citation intense', 'Tableau académique', 'caption']).map((x) => [x.cle, x.etat]));
  assert.equal(e.citation, 'modele');
  assert.equal(e.tableau, 'modele');
  assert.equal(e.legende, 'ariane', 'absent, mais Ariane a sa définition');
  assert.equal(e.titre1, 'pandoc', 'rôle vide');
  assert.equal(e.corps, 'pandoc', 'absent, sans définition');
});
