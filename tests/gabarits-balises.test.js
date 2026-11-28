// Les gabarits du modèle Word (tableau des propriétés, encadré) : balisés par
// un contrôle de contenu étiqueté, ou reconnus à leurs jetons, en secours.
const test = require('node:test');
const assert = require('node:assert');
const path = require('path');
const { spawnSync } = require('child_process');

const FINITION = path.join(__dirname, '..', 'pandoc', 'finition.py');
const CODE = `
import sys, json, os, tempfile, zipfile, importlib.util
spec = importlib.util.spec_from_file_location('finition', sys.argv[1])
f = importlib.util.module_from_spec(spec); spec.loader.exec_module(f)
def tbl(jeton):
    return ('<w:tbl><w:tr><w:tc><w:p><w:r><w:t>{{' + jeton + '}}</w:t></w:r></w:p></w:tc></w:tr></w:tbl>'
            '<w:p><w:r><w:t>apres</w:t></w:r></w:p>')
doc = ('<?xml version="1.0"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>'
       + tbl('propriétés.nom') + tbl('encadre.titre') + '<w:sectPr/></w:body></w:document>')
d = tempfile.mkdtemp(); m = os.path.join(d, 'm.docx')
with zipfile.ZipFile(m, 'w') as z:
    z.writestr('word/document.xml', doc)
    z.writestr('word/styles.xml', '<w:styles/>')
avant = f.etat_gabarits(m)
n1 = f.baliser_modele(m); n2 = f.baliser_modele(m)
apres = f.etat_gabarits(m)
g = f.gabarits_du_modele(m)
xml = zipfile.ZipFile(m).read('word/document.xml').decode('utf-8')
print(json.dumps({'avant': avant, 'n1': n1, 'n2': n2, 'apres': apres,
  'balise': g['proprietes']['balise'], 'tbl': g['proprietes']['tbl'], 'para': g['encadre']['para'],
  'tags': xml.count('<w:tag w:val="ariane:')}))
`;

test('gabarits du modèle : balisage, reconnaissance, rien de perdu', (t) => {
  const r = spawnSync('python3', ['-I', '-c', CODE, FINITION], { encoding: 'utf-8' });
  if (r.error) { t.skip('python3 absent'); return; }
  assert.equal(r.status, 0, r.stderr);
  const x = JSON.parse(r.stdout);
  assert.deepEqual(x.avant, { proprietes: 'jetons', encadre: 'jetons' });
  assert.equal(x.n1, 2);
  assert.equal(x.n2, 0, 'déjà balisés : rien');
  assert.deepEqual(x.apres, { proprietes: 'balise', encadre: 'balise' });
  assert.equal(x.tags, 2);
  assert.equal(x.balise, true);
  assert.match(x.tbl, /^<w:tbl>.*\{\{propriétés\.nom\}\}.*<\/w:tbl>$/);
  assert.match(x.para, /apres/);
});
