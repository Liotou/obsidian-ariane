// Noms des notes qu'Ariane crée : un format réglable, l'actuel par défaut.
const test = require('node:test');
const assert = require('node:assert');
const Ariane = require('./obsidian-factice.js');
const { nomSelonFormat } = Ariane._test;

test('noms de notes : format à jetons, séparateurs orphelins ôtés', () => {
  assert.equal(nomSelonFormat('EV-{{date}}-{{heure}}', '2026-12-04T10:30', 'Réunion'), 'EV-20261204-1030');
  assert.equal(nomSelonFormat('EV-{{date}}-{{heure}}', '2026-12-04', 'Réunion'), 'EV-20261204', 'journée entière');
  assert.equal(nomSelonFormat('{{AAAA}}-{{MM}}-{{JJ}} {{titre}}', '2026-12-04T10:30', 'Comité : bilan / WP1'), '2026-12-04 Comité bilan WP1');
  assert.equal(nomSelonFormat('NM-{{date}}{{heure}}', '2026-11-20T14:27', ''), 'NM-202611201427');
});

test('noms de notes : événements et manuscrites, défaut inchangé', () => {
  assert.equal(Ariane.nomNoteEvenement({ debut: '2026-12-04T10:30', titre: 'X' }), 'EV-20261204-1030');
  assert.equal(Ariane.nomNoteEvenement({ debut: '2026-12-04', allDay: true }), 'EV-20261204');
  assert.equal(Ariane.nomNoteEvenement({ debut: '2026-12-04T10:30', titre: 'Comité' }, '{{date}} {{titre}}'), '20261204 Comité');
  assert.equal(Ariane.nomNoteManuscrite(new Date(2026, 10, 20, 14, 27)), 'NM-202611201427');
  assert.equal(Ariane.nomNoteManuscrite(new Date(2026, 10, 20, 14, 27), 'Carnet {{AAAA}}-{{MM}}-{{JJ}}'), 'Carnet 2026-11-20');
});
