// Note d'annotation : deux citations du même ouvrage (« Hardy, 2016 ;
// Hardy & Maguire, 2016 », rattachées au même article de Zotero) ne donnent
// qu'un lien, dans la ligne « Références citées » comme dans la propriété.
const test = require('node:test');
const assert = require('node:assert');
const Ariane = require('./obsidian-factice.js');
const { construireNote, parseNomReference } = Ariane._test;

const CFG = {
  modeleNote: '{{references}}', labelReferences: 'Références citées : ', labelVoirAussi: 'Voir aussi : ',
  labelPage: 'p. ', aliasTemplate: '{{title}}', referenceParDefautSource: true, rattachementZotero: true,
  correspondancesSuffixe: {},
};
const INDEX = [
  { basename: '@hardyOrganizingRiskDiscourse2016', citkey: 'hardyOrganizingRiskDiscourse2016',
    surnames: ['hardy', 'maguire'], annee: '2016', titre: 'Organizing risk' },
  { basename: '@beckRiskSociety1992', citkey: 'beckRiskSociety1992', surnames: ['beck'], annee: '1992', titre: 'Risk society' },
];
const note = (citations) => construireNote({ cle: 'K', titre: 'T', paraphrase: 'P', ordre: 1,
  refs: citations.map((c) => parseNomReference(c, CFG)) }, '@src', INDEX, CFG, {});

test('références citées : un seul lien par ouvrage, à sa première place', () => {
  const n = note(['Hardy, 2016', 'Beck, 1992', 'Hardy & Maguire, 2016: 84']);
  assert.match(n, /\nRéférences citées : \[\[@hardyOrganizingRiskDiscourse2016\]\] ; \[\[@beckRiskSociety1992\]\]\n$/);
  assert.match(n, /références-citées:\n {2}- "\[\[@hardyOrganizingRiskDiscourse2016\]\]"\n {2}- "\[\[@beckRiskSociety1992\]\]"\n/);
  // La page vient de la citation qui en porte une.
  assert.match(n, /références-pages:\n {2}"@hardyOrganizingRiskDiscourse2016": "84"\n/);
});

test('références citées : deux ouvrages distincts restent deux liens', () => {
  const n = note(['Hardy & Maguire, 2016', 'Beck, 1992']);
  assert.match(n, /Références citées : \[\[@hardyOrganizingRiskDiscourse2016\]\] ; \[\[@beckRiskSociety1992\]\]\n$/);
});
