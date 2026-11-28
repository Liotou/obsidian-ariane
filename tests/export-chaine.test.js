// L'export Word de bout en bout : une note type passe par la préparation du
// markdown, pandoc (son modèle de référence), puis la finition, réglée par
// rôles. On contrôle le document produit : styles des rôles, numérotation des
// figures et des tableaux, formules, et l'ordre des éléments qu'impose la
// norme. Sauté si pandoc ou Python manquent.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const zlib = require('zlib');
const { spawnSync } = require('child_process');
const Ariane = require('./obsidian-factice.js');
const { fautesOrdre } = require('./ooxml-ordre.js');
const { preparerMarkdownExport } = Ariane._test;

const FINITION = path.join(__dirname, '..', 'pandoc', 'finition.py');
const LUA = path.join(__dirname, '..', 'pandoc', 'ariane.lua');

function disponible(cmd, args) {
  const r = spawnSync(cmd, args, { encoding: 'utf-8' });
  return !r.error && r.status === 0;
}

// Un PNG blanc de 4 × 4.
function png() {
  const crcTable = [];
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    crcTable[n] = c >>> 0;
  }
  const crc = (b) => { let c = 0xffffffff; for (const x of b) c = crcTable[(c ^ x) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
  const morceau = (type, d) => {
    const t = Buffer.from(type, 'ascii');
    const l = Buffer.alloc(4); l.writeUInt32BE(d.length);
    const c = Buffer.alloc(4); c.writeUInt32BE(crc(Buffer.concat([t, d])));
    return Buffer.concat([l, t, d, c]);
  };
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(4, 0); ihdr.writeUInt32BE(4, 4); ihdr[8] = 8; ihdr[9] = 2;
  const brut = Buffer.alloc(4 * 13, 0xff); for (let y = 0; y < 4; y++) brut[y * 13] = 0;
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    morceau('IHDR', ihdr), morceau('IDAT', zlib.deflateSync(brut)), morceau('IEND', Buffer.alloc(0))]);
}

// Le document.xml d'un .docx, lu par Python (zipfile) pour ne dépendre de rien.
function documentXml(docx) {
  const r = spawnSync('python3', ['-I', '-c',
    'import sys,zipfile;sys.stdout.write(zipfile.ZipFile(sys.argv[1]).read("word/document.xml").decode("utf-8"))', docx],
  { encoding: 'utf-8', maxBuffer: 32 * 1024 * 1024 });
  assert.equal(r.status, 0, r.stderr);
  return r.stdout;
}

function stylesXml(docx) {
  const r = spawnSync('python3', ['-I', '-c',
    'import sys,zipfile;sys.stdout.write(zipfile.ZipFile(sys.argv[1]).read("word/styles.xml").decode("utf-8"))', docx],
  { encoding: 'utf-8', maxBuffer: 32 * 1024 * 1024 });
  return r.stdout;
}

test('export Word de bout en bout : rôles, figures, tableaux, formules, conformité', (t) => {
  if (!disponible('pandoc', ['--version']) || !disponible('python3', ['--version'])) { t.skip('pandoc ou python3 absent'); return; }
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ariane-chaine-'));
  try {
    fs.writeFileSync(path.join(dir, 'figure.png'), png());
    const modele = path.join(dir, 'modele.docx');
    const ref = spawnSync('pandoc', ['-o', modele, '--print-default-data-file', 'reference.docx']);
    assert.equal(ref.status, 0, String(ref.stderr));
    const note = [
      '# Titre du document', '', '## Partie', '', 'Un paragraphe.', '', '> Une citation.', '',
      '![Un schéma](' + path.join(dir, 'figure.png') + ')', '',
      'Tableau : Les actants', '', '| A | B |', '|---|---|', '| 1 | 2 |', '',
      'Entre deux tableaux.', '', '| C | D |', '|---|---|', '| 3 | 4 |', '',
      '$$', 'R = f(E)', '$$', '',
    ].join('\n');
    const md = path.join(dir, 'note.md');
    fs.writeFileSync(md, preparerMarkdownExport(note, () => null, {}), 'utf8');
    const docx = path.join(dir, 'note.docx');
    const p = spawnSync('pandoc', [md, '--lua-filter', LUA, '--reference-doc', modele, '-s', '-o', docx], { encoding: 'utf-8' });
    assert.equal(p.status, 0, p.stderr);
    const ordres = path.join(dir, 'ordres.json');
    // Les rôles par défaut, la citation au style « Block Text » du modèle de
    // pandoc ; les styles de rôle absents du modèle, installés par la finition.
    const roles = Object.assign({}, Ariane._test.DEFAULT_SETTINGS.exportRoles, { citation: 'Block Text', corps: '' });
    const definitions = Ariane.prototype.definitionsStyles(roles);
    fs.writeFileSync(ordres, JSON.stringify({ modele, valeurs: {}, proprietes: [], bibliographie: false, roles, definitions }));
    const f = spawnSync('python3', ['-I', FINITION, docx, ordres], { encoding: 'utf-8' });
    assert.equal(f.status, 0, f.stderr);
    assert.match(f.stdout, /figures : 1 \| tableaux : 2 \| styles installés : 5/);

    const doc = documentXml(docx);
    // Figure et tableaux numérotés, aux styles de leur rôle ; le centrage
    // vient des styles, plus d'un formatage direct.
    assert.equal((doc.match(/SEQ Figure/g) || []).length, 1);
    assert.equal((doc.match(/SEQ Tableau/g) || []).length, 2);
    assert.match(doc, /<w:pStyle w:val="Légendedefigure" ?\/><\/w:pPr><w:r><w:t xml:space="preserve">Figure <\/w:t>/);
    assert.equal((doc.match(/<w:pStyle w:val="Légendedetableau" ?\/>/g) || []).length, 2);
    assert.doesNotMatch(doc, /<w:jc w:val="center"\/>/, 'aucun centrage posé à la main');
    const styles = stylesXml(docx);
    assert.match(styles, /w:styleId="Légendedefigure"><w:name w:val="Légende de figure"\/><w:basedOn w:val="Caption"\/>.*?<w:jc w:val="center"\/>/);
    // La formule, une vraie équation.
    assert.match(doc, /<m:oMathPara>/);
    // La citation au style de son rôle.
    assert.match(doc, /<w:pStyle w:val="BlockText" ?\/>/);
    // Le tableau académique, installé : son style porte les filets.
    assert.match(doc, /<w:tblStyle w:val="Tableauacadémique"\/>/);
    assert.doesNotMatch(doc, /<w:tblBorders>/);
    assert.match(doc, /<w:pStyle w:val="En-têtedetableauacadémique"\/>/);
    // Conformité : l'ordre des éléments, partout.
    assert.deepEqual(fautesOrdre(doc), []);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('contrôle de conformité : il voit un ordre faux', () => {
  assert.deepEqual(fautesOrdre('<w:p><w:pPr><w:jc w:val="center"/><w:ind w:left="0"/></w:pPr></w:p>'),
    [{ element: 'pPr', enfants: 'jc ind' }]);
  assert.deepEqual(fautesOrdre('<w:tbl><w:tblPr><w:tblBorders><w:top/></w:tblBorders><w:tblStyle w:val="X"/></w:tblPr></w:tbl>'),
    [{ element: 'tblPr', enfants: 'tblBorders tblStyle' }]);
  assert.deepEqual(fautesOrdre('<w:p><w:pPr><w:pStyle w:val="A"/><w:rPr><w:b/></w:rPr></w:pPr></w:p>'), []);
});

test('rôles : repris des anciens réglages', () => {
  const r = Ariane.rolesDepuisAnciensReglages({
    exportMapStyles: { Heading1: 'Titre 1', BodyText: '', BlockText: 'Citation intense', ImageCaption: 'Légende figure' },
    exportStyleEncadre: 'Items de réflexion', exportStyleTableau: 'Tableau académique',
    exportStyleEnteteTableau: 'En-tête de tableau académique', exportStyleCelluleTableau: 'Case de tableau académique',
  });
  assert.equal(r.titre1, 'Titre 1');
  assert.equal(r.corps, '', 'un rôle laissé vide reste au style de pandoc');
  assert.equal(r.citation, 'Citation intense');
  assert.equal(r.legende, 'Légende figure');
  assert.equal(r.encadre, 'Items de réflexion');
  assert.equal(r.tableau, 'Tableau académique');
  assert.equal(r.caseTableau, 'Case de tableau académique');
});
