// Les gabarits du modèle Word (tableau des propriétés, encadré) : balisés par
// un contrôle de contenu étiqueté, ou reconnus à leurs jetons, en secours.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const Ariane = require('./obsidian-factice.js');
const FW = Ariane._test.FinitionWord;

test('gabarits du modèle : balisage, reconnaissance, rien de perdu', () => {
  const tbl = (jeton) => '<w:tbl><w:tr><w:tc><w:p><w:r><w:t>{{' + jeton + '}}</w:t></w:r></w:p></w:tc></w:tr></w:tbl>'
    + '<w:p><w:r><w:t>apres</w:t></w:r></w:p>';
  const doc = '<?xml version="1.0"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>'
    + tbl('propriétés.nom') + tbl('encadre.titre') + '<w:sectPr/></w:body></w:document>';
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ariane-gab-'));
  try {
    const m = path.join(dir, 'm.docx');
    fs.writeFileSync(m, FW._.ecrireZip([{ nom: 'word/document.xml', donnees: Buffer.from(doc) },
      { nom: 'word/styles.xml', donnees: Buffer.from('<w:styles/>') }]));
    assert.deepEqual(FW.etatGabarits(m), { proprietes: 'jetons', encadre: 'jetons' });
    assert.equal(FW.baliserModele(m), 2);
    assert.equal(FW.baliserModele(m), 0, 'déjà balisés : rien');
    assert.deepEqual(FW.etatGabarits(m), { proprietes: 'balise', encadre: 'balise' });
    const xml = FW._.lireZip(fs.readFileSync(m)).find((e) => e.nom === 'word/document.xml').donnees.toString('utf8');
    assert.equal((xml.match(/<w:tag w:val="ariane:/g) || []).length, 2);
    assert.equal(FW._.malForme(xml), '');
    const g = FW._.gabaritsDuModele(m);
    assert.equal(g.proprietes.balise, true);
    assert.match(g.proprietes.tbl, /^<w:tbl>.*\{\{propriétés\.nom\}\}.*<\/w:tbl>$/);
    assert.match(g.encadre.para, /apres/);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('archive zip : aller-retour exact, compressé ou stocké', () => {
  const entrees = [{ nom: 'a.xml', donnees: Buffer.from('<a>é</a>'.repeat(50)) },
    { nom: 'b/image.png', donnees: Buffer.from([0, 1, 2, 255]), methode: 0 }];
  const z = FW._.lireZip(FW._.ecrireZip(entrees));
  assert.deepEqual(z.map((e) => [e.nom, e.donnees.toString('hex'), e.methode]),
    entrees.map((e) => [e.nom, e.donnees.toString('hex'), e.methode === 0 ? 0 : 8]));
});

test('contrôle de bonne forme : il voit une balise mal fermée', () => {
  assert.equal(FW._.malForme('<?xml version="1.0"?><a x="1"><b/><!-- c --><c>t</c></a>'), '');
  assert.match(FW._.malForme('<a><b></a>'), /fermeture <\/a> pour <b>/);
  assert.match(FW._.malForme('<a>'), /non fermé/);
});
