// Glisser depuis le panneau Suggestions : le panneau note l'élément de départ
// (_sourceGlissee, son chemin). Pendant le survol, la charge du glisser est
// illisible : c'est par cette note qu'Ariane reconnaît une citation, et
// montre l'étiquette dont la touche réglée change le style.
const test = require('node:test');
const assert = require('node:assert');
const Ariane = require('./obsidian-factice.js');
const obsidian = require('obsidian');

function greffon() {
  const anno = Object.assign(new obsidian.TFile(), {
    path: '02 - Annotations/@hardyOrganizingRiskOrganization2020/WCYQ2RJU.md',
    basename: 'WCYQ2RJU', extension: 'md',
  });
  const g = Object.create(Ariane.prototype);
  g.settings = { dropToutesNotes: false, dropToucheStyle: 'meta', dossierAnnotations: '02 - Annotations' };
  g.app = {
    dragManager: { draggable: null },
    metadataCache: {
      getFirstLinkpathDest: (c) => (c === anno.path.replace(/\.md$/, '') || c === anno.path || c === 'WCYQ2RJU' ? anno : null),
      getFileCache: (f) => (f === anno ? { frontmatter: { 'zotflow-anno-key': 'WCYQ2RJU' } } : null),
    },
  };
  return g;
}

test('glisser depuis Suggestions : l’annotation est reconnue dès le survol', () => {
  const g = greffon();
  const survol = { dataTransfer: { types: ['text/plain'], getData: () => '' } };
  // Le glisser part d'un panneau d'Obsidian : il a émis un dragstart.
  g._glisserInterne = true;
  // Sans note de départ, rien n'est reconnu pendant le survol.
  g.reinitialiserStyleGlisser();
  assert.equal(g.glisserCitable(survol), false);
  // Avec le chemin noté par le panneau : l'annotation, donc l'étiquette.
  g.reinitialiserStyleGlisser();
  g._sourceGlissee = '02 - Annotations/@hardyOrganizingRiskOrganization2020/WCYQ2RJU.md';
  assert.equal(g.obtenirCleGlissee(survol, true), 'WCYQ2RJU');
  assert.equal(g.glisserCitable(survol), true);
  // La touche réglée (Commande) fait défiler les modes ; la tenir enfoncée
  // ne compte qu'un appui.
  assert.equal(g.styleGlisser(survol, false), 'parenthese');
  g.suivreMajGlisser({ metaKey: true });
  g.suivreMajGlisser({ metaKey: true });
  assert.equal(g.styleGlisser(survol, false), 'narratif');
  g.suivreMajGlisser({ metaKey: false });
  g.suivreMajGlisser({ metaKey: true });
  assert.equal(g.styleGlisser(survol, false), 'citation');
  // Une cellule de tableau saute la citation textuelle.
  assert.equal(g.styleGlisser(survol, false, true), 'parenthese');
  g.suivreMajGlisser({ metaKey: false });
  g.suivreMajGlisser({ metaKey: true });
  assert.equal(g.styleGlisser(survol, false), 'parenthese');
});

test('glisser depuis l’application Zotero : citable dès le survol, la touche change de mode', () => {
  const g = greffon();
  // Venu d'une autre application : ni dragstart, contenu illisible au survol.
  const survol = { dataTransfer: { types: ['text/plain', 'text/html'], getData: () => '' } };
  g.reinitialiserStyleGlisser();
  assert.equal(g.glisserCitable(survol), true);
  assert.equal(g.styleGlisser(survol, false), 'parenthese');
  g.suivreMajGlisser({ metaKey: true });
  assert.equal(g.styleGlisser(survol, false), 'narratif');
  // Des fichiers du Finder ne sont pas des citations.
  g.reinitialiserStyleGlisser();
  assert.equal(g.glisserCitable({ dataTransfer: { types: ['Files'], getData: () => '' } }), false);
  // Un texte déplacé dans l'éditeur non plus.
  g.reinitialiserStyleGlisser();
  g._glisserInterne = true;
  assert.equal(g.glisserCitable(survol), false);
});
