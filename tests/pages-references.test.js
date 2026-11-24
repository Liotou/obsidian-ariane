// Les pages d'une référence citée dans une annotation (ligne en italique
// « *(Auteur, année, p. …)* ») : plages, listes, « sq. », chiffres romains,
// forme « année : pages », et jamais le « p. » de « chap. ».
const test = require('node:test');
const assert = require('node:assert');
const Ariane = require('./obsidian-factice.js');
const { parseNomReference, extraireBlocs, DEFAULT_SETTINGS } = Ariane._test;

const page = (c) => (parseNomReference(c, DEFAULT_SETTINGS) || {}).page;

test('pages d’une référence : plages, listes et suites', () => {
  assert.equal(page('Simon, 1990, p. 7-15'), '7-15');
  assert.equal(page('Simon, 1997, pp. 115 – 128'), '115-128');
  assert.equal(page('Simon, 1990, p. 7 et 15'), '7 et 15');
  assert.equal(page('Simon, 1990, p. 7, 15'), '7, 15');
  assert.equal(page('Simon, 1990, p. 7-9, 15 et 20-22'), '7-9, 15 et 20-22');
  assert.equal(page('Simon, 1990, p. 7 sq.'), '7 sq.');
  assert.equal(page('Simon, 1990, p. 7 sqq.'), '7 sqq.');
  assert.equal(page('Simon, 1990, p. 7 et suiv.'), '7 et suiv.');
  assert.equal(page('Simon, 1990, p 12'), '12');
});

test('pages d’une référence : chiffres romains, deux-points, et ce qui n’en est pas', () => {
  assert.equal(page('Simon, 1990, p. xii-xv'), 'xii-xv');
  assert.equal(page('Simon, 1990, p. XII'), 'XII');
  assert.equal(page('Simon, 1990 : 7-15'), '7-15');
  assert.equal(page('Simon, 1990: xii'), 'xii');
  assert.equal(page('Simon, 1990, chap. 3'), '', 'le « p. » de « chap. »');
  assert.equal(page('Simon, 1990'), '');
  assert.equal(page('Simon, 1990, Paris'), '');
  assert.equal(page('Simon, 1990, p. 156, trad. fr.'), '156');
  assert.equal(page('Simon, 1990, p. 7, cf. aussi'), '7');
  assert.equal(page("Simon, 1990, p. 7, d'après"), '7');
});

test('pages d’une référence : deux citations d’une même annotation ZotFlow', () => {
  const cle = 'AAAAAAA1';
  const source = ['# S', '## Annotations',
    '> [!zotflow-highlight-#ffd400] [x.pdf, p.3](obsidian://zotflow?type=open-annotation&libraryID=1&key=' + cle + ')',
    '> > Un passage.', '>', '> <!-- ZF_ANNO_BEG_' + cle + ' -->', '> **Titre.**', '> Commentaire.',
    '> *(Simon, 1990, p. 7-15 ; Simon, 1997, p. xii-xv)*', '> <!-- ZF_ANNO_END_' + cle + ' -->', '> ', '^' + cle, ''].join('\n');
  const [b] = extraireBlocs(source, DEFAULT_SETTINGS);
  assert.deepEqual(b.refs.map((r) => [r.nom, r.page]), [['Simon, 1990', '7-15'], ['Simon, 1997', 'xii-xv']]);
});
