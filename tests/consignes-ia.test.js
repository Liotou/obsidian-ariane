// Les consignes de l'IA ne supposent plus rien de la personne : son
// appellation (iaAppellation) et son profil Safari privé se règlent.
const test = require('node:test');
const assert = require('node:assert');
const Ariane = require('./obsidian-factice.js');
const { definirAppellationIA } = Ariane._test;

test('consignes de l\'IA : appellation réglée, « l’utilisateur » par défaut', () => {
  const p = () => Ariane.promptRattachement([], [], '');
  definirAppellationIA('');
  assert.match(p(), /aux tâches de l’utilisateur\./);
  definirAppellationIA('Monsieur');
  assert.match(p(), /aux tâches de Monsieur\./);
  definirAppellationIA('');
});

test('consignes de l\'IA : le profil Safari privé, seulement s\'il est réglé', () => {
  const cats = [{ nom: 'Rédaction' }];
  assert.doesNotMatch(Ariane.promptResumeActivite([], cats, '', {}, ''), /profil Safari/);
  assert.match(Ariane.promptResumeActivite([], cats, '', {}, 'Personnel'),
    /commençant par « Personnel — » vient du profil Safari « Personnel »/);
});
