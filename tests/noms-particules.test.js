// Un auteur écrit « Prénom Nom » par ZotFlow : le nom de famille garde ses
// particules (« Le Moigne », « de Gaulle »), et la citation dit « Le Moigne
// (1994) », non « Moigne (1994) ».
const test = require('node:test');
const assert = require('node:assert');
const Ariane = require('./obsidian-factice.js');
const { separerNomPrenom, auteurBiblio } = Ariane._test;

test('nom de famille : particules comprises, un prénom au moins', () => {
  assert.deepEqual(separerNomPrenom('[[Jean-Luis Le Moigne]]'), { nom: 'Le Moigne', prenom: 'Jean-Luis' });
  assert.deepEqual(separerNomPrenom('Charles de Gaulle'), { nom: 'de Gaulle', prenom: 'Charles' });
  assert.deepEqual(separerNomPrenom('Johannes van der Waals'), { nom: 'van der Waals', prenom: 'Johannes' });
  assert.deepEqual(separerNomPrenom('Jean de La Fontaine'), { nom: 'de La Fontaine', prenom: 'Jean' });
  // Sans particule, ou déjà « Nom, Prénom » : comme avant.
  assert.deepEqual(separerNomPrenom('Michael Power'), { nom: 'Power', prenom: 'Michael' });
  assert.deepEqual(separerNomPrenom('Le Moigne, Jean-Louis'), { nom: 'Le Moigne', prenom: 'Jean-Louis' });
  // Un mot qui ressemble à une particule ne mange pas le dernier prénom.
  assert.deepEqual(separerNomPrenom('Le Moigne'), { nom: 'Moigne', prenom: 'Le' });
});

test('bibliographie : « Le Moigne, J.-L. »', () => {
  assert.equal(auteurBiblio('[[Jean-Luis Le Moigne]]'), 'Le Moigne, J. L.');
  assert.equal(auteurBiblio('Céline Kermisch'), 'Kermisch, C.');
});

test('libellé de citation tiré des creators : « Le Moigne, 1994 »', () => {
  const g = Object.create(Ariane.prototype);
  g.settings = { modeleCitation: '{{auteurs}}, {{annee}}' };
  const note = { path: '98/@CollectionCLASSIQUES.md' };
  g.app = { metadataCache: {
    getFirstLinkpathDest: () => note,
    getFileCache: () => ({ frontmatter: { creators: ['[[Jean-Luis Le Moigne]]'], year: 1994 } }),
  } };
  const r = g.auteursDepuisReference('[[@CollectionCLASSIQUES]]', '');
  assert.equal(r.court, 'Le Moigne');
});
