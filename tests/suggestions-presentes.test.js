// Panneau de suggestions : une note déjà glissée dans la note en cours sort
// de la liste si la case « Masquer celles déjà dans la note » est cochée, y
// compris pour un argument sélectionné, et dès le dépôt (le texte lu est
// celui de l'éditeur, pas le fichier encore à enregistrer).
const test = require('node:test');
const assert = require('node:assert');
const Ariane = require('./obsidian-factice.js');
const obsidian = require('obsidian');

function greffon(texteEditeur, texteFichier) {
  const g = Object.create(Ariane.prototype);
  const f = Object.assign(new obsidian.TFile(), { path: 'Notes/N.md', basename: 'N', extension: 'md' });
  g.settings = {};
  g.app = {
    workspace: {
      getLeavesOfType: () => (texteEditeur == null ? [] : [{ view: { file: f, editor: { getValue: () => texteEditeur } } }]),
    },
    vault: {
      getAbstractFileByPath: (p) => (p === f.path ? f : null),
      cachedRead: async () => texteFichier,
    },
  };
  return g;
}

test('suggestions : les notes déjà dans la note en cours sont écartées', async () => {
  // Le lien vient d'être lâché : il est dans l'éditeur, pas encore dans le fichier.
  const g = greffon('Texte ([[EMCK4C6N|Auteur, 2020, p. 3]]) et ![[PRQH7CQ]].', 'Texte.');
  const lies = await g.dejaPresentes('Notes/N.md');
  assert.ok(lies.has('EMCK4C6N'));
  assert.ok(lies.has('PRQH7CQ'));
  // Case décochée : rien n'est écarté.
  g.settings.suggMasquerPresentes = false;
  assert.equal((await g.dejaPresentes('Notes/N.md')).size, 0);
});

test('suggestions : sans éditeur ouvert, le fichier fait foi', async () => {
  const g = greffon(null, 'Voir [[JLWQKJSG]].');
  assert.deepEqual([...(await g.dejaPresentes('Notes/N.md'))], ['JLWQKJSG']);
  assert.equal((await g.dejaPresentes('Autre.md')).size, 0);
});
