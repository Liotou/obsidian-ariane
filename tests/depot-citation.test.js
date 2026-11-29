// Glisser une annotation : le mode « Citation » pose son texte cité (son
// encadré « quote ») suivi de sa référence, en ligne sur une phrase, en bloc
// sur une ligne vide. Les modes proposés et leur ordre se règlent.
const test = require('node:test');
const assert = require('node:assert');
const Ariane = require('./obsidian-factice.js');
const obsidian = require('obsidian');
const { modesDepotRetenus, modeDepotCourant, texteCitationAnnotation, citationEnLigne, blocCitations,
  MODES_DEPOT_CITATION } = Ariane._test;

const NOTE = [
  '---', 'page: "23"', '---',
  '**[Systèmes de représentation.](obsidian://zotflow)**', '',
  'Reformulation de l’annotation.', '',
  '> [!quote]',
  '> Managing risk depends critically on management systems',
  '> of representation.',
  '', 'Source : [[@power2010#^Q]]',
].join('\n');

test('modes retenus : ids connus, sans doublon, ordre gardé ; liste vide : la parenthèse', () => {
  assert.deepEqual(MODES_DEPOT_CITATION.map((m) => m.id), ['parenthese', 'narratif', 'citation']);
  assert.deepEqual(modesDepotRetenus(undefined), ['parenthese', 'narratif', 'citation']);
  assert.deepEqual(modesDepotRetenus(['citation', 'x', 'parenthese', 'citation']), ['citation', 'parenthese']);
  assert.deepEqual(modesDepotRetenus([]), ['parenthese']);
});

test('mode courant : départ selon le lieu, chaque appui avance, en boucle', () => {
  const m = ['parenthese', 'narratif', 'citation'];
  assert.equal(modeDepotCourant(m, 'narratif', 0), 'narratif');
  assert.equal(modeDepotCourant(m, 'narratif', 2), 'parenthese');
  assert.equal(modeDepotCourant(['citation', 'parenthese'], 'narratif', 0), 'citation', 'mode du lieu écarté : le premier');
  assert.equal(modeDepotCourant(['citation', 'parenthese'], 'parenthese', 1), 'citation');
});

test('texte cité : l’encadré « quote », lignes réunies ; rien sans encadré', () => {
  assert.equal(texteCitationAnnotation(NOTE), 'Managing risk depends critically on management systems of representation.');
  assert.equal(texteCitationAnnotation('> [!QUOTE]- Titre\n> suite\n\nhors'), 'Titre suite');
  assert.equal(texteCitationAnnotation('Rien.\n> [!note]\n> x'), '');
});

test('citation en ligne et en bloc', () => {
  assert.equal(citationEnLigne('Texte', '[[K|A, 2010, p. 2]]'), '« Texte » ([[K|A, 2010, p. 2]])');
  assert.equal(citationEnLigne('', '[[K|A]]'), '([[K|A]])');
  const e = [{ texte: 'Un.', lien: '[[A|A, 1]]' }, { texte: '', lien: '[[B|B, 2]]' }];
  // Entre deux paragraphes : une ligne vide de part et d'autre.
  assert.equal(blocCitations(e, 'Avant.', 'Après.'), '\n> Un. ([[A|A, 1]])\n>\n> ([[B|B, 2]])\n');
  assert.equal(blocCitations(e.slice(0, 1), '', ''), '> Un. ([[A|A, 1]])');
});

// Un éditeur réduit à ce qu'emploie le dépôt.
function editeur(texte) {
  const cm = { texte, focus() {} };
  const etat = () => {
    const l = cm.texte.split('\n');
    const lignes = [];
    let from = 0;
    l.forEach((t, i) => { lignes.push({ number: i + 1, from, to: from + t.length, text: t }); from += t.length + 1; });
    return { lines: l.length, length: cm.texte.length, line: (n) => lignes[n - 1],
      lineAt: (p) => lignes.find((x) => p >= x.from && p <= x.to), toString: () => cm.texte };
  };
  Object.defineProperty(cm, 'state', { get: () => ({ doc: etat() }) });
  cm.dispatch = ({ changes }) => {
    cm.texte = cm.texte.slice(0, changes.from) + changes.insert + cm.texte.slice(changes.to == null ? changes.from : changes.to);
  };
  return cm;
}

function greffon(contenu) {
  const f = Object.assign(new obsidian.TFile(), { path: '02/Q.md', basename: 'Q', extension: 'md' });
  const g = Object.create(Ariane.prototype);
  g.settings = { separateurCitation: ' ; ' };
  g.app = {
    metadataCache: { getFirstLinkpathDest: (c) => (c === 'Q' ? f : null) },
    vault: { cachedRead: async () => contenu },
  };
  g.libelleDeCitation = () => 'Power, 2010, p. 23';
  g.fusionnerCitationsEditeur = () => {};
  return g;
}
const lien = (c) => '[[' + c + '|Power, 2010, p. 23]]';
const attendre = () => new Promise((r) => setImmediate(r));

test('dépôt « Citation » sur une phrase : le texte cité et sa référence, au point du dépôt', async () => {
  const cm = editeur('Comme le montre Power. Fin.');
  await greffon(NOTE).poserCitationsTextuelles({ cm, pos: 'Comme le montre Power'.length, vide: false }, ['Q'], lien);
  assert.equal(cm.texte, 'Comme le montre Power « Managing risk depends critically on management systems of representation. » ([[Q|Power, 2010, p. 23]]). Fin.');
});

test('dépôt « Citation » sur une ligne vide : un bloc de citation, isolé', async () => {
  const cm = editeur('Avant.\n\nAprès.');
  await greffon(NOTE).poserCitationsTextuelles({ cm, pos: 7, vide: true }, ['Q'], lien);
  assert.equal(cm.texte, 'Avant.\n\n> Managing risk depends critically on management systems of representation. ([[Q|Power, 2010, p. 23]])\n\nAprès.');
});

test('dépôt « Citation » d’une annotation sans texte cité : la référence seule', async () => {
  const cm = editeur('Une phrase.');
  const g = greffon('Pas de citation.');
  let pose = null;
  g.poserCitations = (ctx, cles) => { pose = [ctx.style, cles]; };
  await g.poserCitationsTextuelles({ cm, pos: 3, vide: false, style: 'citation' }, ['Q'], lien);
  await attendre();
  assert.deepEqual(pose, ['parenthese', ['Q']]);
  assert.equal(cm.texte, 'Une phrase.');
});
