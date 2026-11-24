// Repli des citations : les références d'une même parenthèse sont séparées
// par « ; » entre ouvrages, et par « , » entre pages d'un même ouvrage
// (c'est ainsi qu'Ariane les regroupe). Les deux doivent se replier, en
// édition comme en lecture.
const test = require('node:test');
const assert = require('node:assert');
const Ariane = require('./obsidian-factice.js');
const { citationsDuTexte } = Ariane._test;

const nombres = (t) => citationsDuTexte(t).map((c) => c.nombre);

test('repli des citations : « ; » entre ouvrages, « , » entre pages', () => {
  assert.deepEqual(nombres('a ([[K1|Simon, 1990, p. 7]]) b'), [1]);
  assert.deepEqual(nombres('a ([[K1|Simon, 1990]] ; [[K2|Simon, 1997]]) b'), [2]);
  assert.deepEqual(nombres('a ([[ISZLIFLM|Canonne, 2025, p. 47]], [[BRGU9QWP|p. 48]]) b'), [2]);
  assert.deepEqual(nombres('([[A|Jacobides et al., 2018, p. 2257 ⟨5⟩]] ; [[B|Raizada et Sinha, 2025, p. 1 ⟨8⟩]], [[C|p. 6 ⟨1⟩]])'), [3]);
  const t = 'x ([[A|Dresch et al., 2015, p. 56]], [[B|p. 57]]) y';
  const c = citationsDuTexte(t)[0];
  assert.equal(t.slice(c.index, c.index + c.longueur), '([[A|Dresch et al., 2015, p. 56]], [[B|p. 57]])');
});

test('repli des citations : une incise ordinaire reste dépliée', () => {
  assert.deepEqual(nombres('(article [[@alvesson2026]])'), []);
  assert.deepEqual(nombres('(voir [[A]], puis [[B]])'), []);
  assert.deepEqual(nombres('(un, deux)'), []);
});
