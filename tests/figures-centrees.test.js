// Export Word : la finition (pandoc/finition.py) centre sur la page l'image
// d'une figure et sa légende, retraits du modèle annulés, en respectant
// l'ordre des enfants de <w:pPr> qu'exige Word.
const test = require('node:test');
const assert = require('node:assert');
const path = require('path');
const { spawnSync } = require('child_process');

const SCRIPT = path.join(__dirname, '..', 'pandoc', 'finition.py');

function python(code) {
  const r = spawnSync('python3', ['-I', '-c', code, SCRIPT], { encoding: 'utf-8' });
  if (r.error) return null;
  assert.equal(r.status, 0, r.stderr);
  return JSON.parse(r.stdout);
}

const ENTREE = `
import sys, json, importlib.util
spec = importlib.util.spec_from_file_location('finition', sys.argv[1])
f = importlib.util.module_from_spec(spec); spec.loader.exec_module(f)
doc = ('<w:body>'
  '<w:p><w:pPr><w:pStyle w:val="FirstParagraph" /></w:pPr><w:r><w:t>Texte.</w:t></w:r></w:p>'
  '<w:p><w:pPr><w:pStyle w:val="CaptionedFigure" /></w:pPr><w:r><w:drawing/></w:r></w:p>'
  '<w:p><w:pPr><w:pStyle w:val="ImageCaption" /></w:pPr><w:r><w:t>Ma légende</w:t></w:r></w:p>'
  '</w:body>')
d, n = f.numeroter_figures(doc, {}, {})
ppr = f.centrer_ppr('<w:pPr><w:pStyle w:val="X"/><w:spacing w:after="0"/><w:ind w:firstLine="284"/>'
                    '<w:contextualSpacing/><w:jc w:val="both"/><w:rPr><w:b/></w:rPr></w:pPr>')
print(json.dumps({'doc': d, 'n': n, 'ppr': ppr}))
`;

test('export Word : figure et légende centrées sur la page', (t) => {
  const r = python(ENTREE);
  if (!r) { t.skip('python3 absent'); return; }
  assert.equal(r.n, 1);
  const centre = '<w:ind w:left="0" w:right="0" w:firstLine="0"/><w:jc w:val="center"/></w:pPr>';
  assert.ok(r.doc.includes('<w:pStyle w:val="CaptionedFigure" />' + centre), r.doc);
  // La légende, passée au style Légende du modèle.
  assert.ok(r.doc.includes('<w:pStyle w:val="caption" />' + centre + '<w:r><w:t xml:space="preserve">Figure </w:t>'), r.doc);
  // Le paragraphe de texte ordinaire n'est pas touché.
  assert.ok(r.doc.includes('<w:pStyle w:val="FirstParagraph" /></w:pPr>'), r.doc);
  // Alignement et retrait existants remplacés, ordre du schéma respecté.
  assert.equal(r.ppr, '<w:pPr><w:pStyle w:val="X"/><w:spacing w:after="0"/>'
    + '<w:ind w:left="0" w:right="0" w:firstLine="0"/><w:contextualSpacing/>'
    + '<w:jc w:val="center"/><w:rPr><w:b/></w:rPr></w:pPr>');
});
