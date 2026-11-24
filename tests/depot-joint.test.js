// Calendrier : une note lâchée sur un créneau va dans les Ressources de la
// tâche, sur un événement elle lui est jointe ; une tâche y reçoit d'abord
// un créneau, et la touche réglée fait alterner avec « joindre ».
const test = require('node:test');
const assert = require('node:assert');
const Ariane = require('./obsidian-factice.js');
const { MoteurCalendrier } = Ariane._test;

function element() {
  const e = { classes: new Set(), ecoutes: {}, enfants: [], dataset: {}, style: {}, texte: '' };
  Object.assign(e, {
    addEventListener(n, f) { (e.ecoutes[n] || (e.ecoutes[n] = [])).push(f); },
    addClass(c) { e.classes.add(c); }, removeClass(c) { e.classes.delete(c); },
    toggleClass(c, v) { if (v) e.classes.add(c); else e.classes.delete(c); },
    createDiv(o) { const x = element(); Object.assign(x.dataset, {}); if (o && o.cls) o.cls.split(' ').forEach((c) => x.classes.add(c)); e.enfants.push(x); return x; },
    createSpan(o) { const x = element(); x.texte = (o && o.text) || ''; e.enfants.push(x); return x; },
    remove() {}, offsetWidth: 200,
  });
  return e;
}

function monter(dropToucheStyle) {
  const corps = element();
  const doc = { body: corps, defaultView: { innerWidth: 1600 } };
  const m = Object.create(MoteurCalendrier.prototype);
  const ajouts = [];
  const joints = [];
  const fichiers = { 'N.md': { path: 'N.md', extension: 'md' }, 'T001.md': { path: '08/T001.md', extension: 'md' }, 'T002.md': { path: '08/T002.md', extension: 'md' } };
  m.greffon = {
    settings: { dropToucheStyle },
    _fichiersDuDepot: async () => (m._glisse ? [m._glisse] : []),
    fichierDeRef: (r) => fichiers[r + '.md'] || null,
    ajouterRessourcesTache: async (ref, l) => { ajouts.push([ref, l.map((f) => f.path)]); },
    noteEvenementAJour: async () => ({ path: 'EV.md', basename: 'EV' }),
    joindreFichiersEvenement: async (note, l) => { joints.push([note.path, l.map((f) => f.path)]); return l.length; },
  };
  m.app = { dragManager: { draggable: null } };
  m._refDepuisDrop = () => m._refGlisse || '';
  m.dessiner = () => {};
  m._oterApercuDepot = () => {};
  m._win = () => doc.defaultView;
  const el = element();
  el.ownerDocument = doc;
  return { m, el, ajouts, joints, fichiers };
}

const evt = (o) => Object.assign({ dataTransfer: { types: ['text/plain'] }, clientX: 10, clientY: 10,
  preventDefault() { this.empeche = true; }, stopPropagation() { this.arrete = true; } }, o || {});
const attendre = () => new Promise((r) => setImmediate(r));

test('joindre par dépôt : le mode, tâche ou non, et la touche', () => {
  assert.equal(MoteurCalendrier.modeDepotJoint(true, false), 'creneau');
  assert.equal(MoteurCalendrier.modeDepotJoint(true, true), 'joindre');
  assert.equal(MoteurCalendrier.modeDepotJoint(false, false), 'joindre');
  assert.equal(MoteurCalendrier.modeDepotJoint(false, true), 'joindre');
});

test('joindre par dépôt : une note lâchée sur un créneau va dans les Ressources de la tâche', async () => {
  const { m, el, ajouts, fichiers } = monter('meta');
  m._brancherDepotJoint(el, { genre: 'creneau', t: { ref: 'T001' } });
  m.app.dragManager.draggable = { file: fichiers['N.md'] };
  m._glisse = fichiers['N.md'];
  const survol = evt();
  el.ecoutes.dragover[0](survol);
  assert.ok(survol.empeche && survol.arrete, 'le créneau prend le dépôt, la grille ne pose pas de créneau');
  assert.ok(el.classes.has('zfa-cal-depot-joint'));
  const depot = evt();
  el.ecoutes.drop[0](depot);
  await attendre(); await attendre();
  assert.ok(depot.empeche);
  assert.deepEqual(ajouts, [['T001', ['N.md']]]);
});

test('joindre par dépôt : une tâche sur un créneau, créneau d’abord, Commande pour joindre', async () => {
  const { m, el, ajouts, fichiers } = monter('meta');
  m._brancherDepotJoint(el, { genre: 'creneau', t: { ref: 'T001' } });
  const dm = { file: fichiers['T002.md'] };
  m.app.dragManager.draggable = dm;
  m._refGlisse = 'T002';
  m._glisse = fichiers['T002.md'];
  // Sans touche : créneau, la grille s'en charge (rien n'est retenu ici).
  let survol = evt();
  el.ecoutes.dragover[0](survol);
  assert.ok(!survol.empeche && !survol.arrete);
  assert.ok(m._etiquetteJoint && !m._etiquetteJoint.classes.has('est-narratif'), 'étiquette sur « Créneau »');
  // Un appui sur Commande : joindre ; la tenir ne rebascule pas.
  survol = evt({ metaKey: true });
  el.ecoutes.dragover[0](survol);
  assert.ok(survol.empeche && survol.arrete);
  assert.ok(m._etiquetteJoint.classes.has('est-narratif'));
  el.ecoutes.dragover[0](evt({ metaKey: true }));
  assert.ok(m._etiquetteJoint.classes.has('est-narratif'));
  // Relâchée puis rappuyée : retour au créneau.
  el.ecoutes.dragover[0](evt());
  el.ecoutes.dragover[0](evt({ metaKey: true }));
  assert.ok(!m._etiquetteJoint.classes.has('est-narratif'));
  // De nouveau « joindre », puis lâcher : la tâche va dans les Ressources.
  el.ecoutes.dragover[0](evt());
  el.ecoutes.dragover[0](evt({ metaKey: true }));
  const depot = evt({ metaKey: true });
  el.ecoutes.drop[0](depot);
  await attendre(); await attendre();
  assert.ok(depot.empeche);
  assert.deepEqual(ajouts, [['T001', ['08/T002.md']]]);
  clearTimeout(m._etiquetteJointMinuterie);
});

test('joindre par dépôt : une tâche lâchée en mode créneau, et sur son propre créneau, n’est pas jointe', async () => {
  const { m, el, ajouts, fichiers } = monter('meta');
  m._brancherDepotJoint(el, { genre: 'creneau', t: { ref: 'T001' } });
  m.app.dragManager.draggable = { file: fichiers['T002.md'] };
  m._refGlisse = 'T002';
  const d1 = evt();
  el.ecoutes.drop[0](d1);
  assert.ok(!d1.empeche, 'la grille pose le créneau');
  m.app.dragManager.draggable = { file: fichiers['T001.md'] };
  m._refGlisse = 'T001';
  const s = evt({ metaKey: true });
  el.ecoutes.dragover[0](s);
  assert.ok(!s.empeche, 'sa propre tâche : rien à joindre');
  await attendre();
  assert.deepEqual(ajouts, []);
  // Le déplacement d'un créneau du calendrier n'est jamais intercepté.
  const deplacement = evt({ dataTransfer: { types: ['text/x-ariane-cal'] } });
  el.ecoutes.dragover[0](deplacement);
  assert.ok(!deplacement.empeche);
});

test('joindre par dépôt : une note lâchée sur un événement lui est jointe', async () => {
  const { m, el, joints, fichiers } = monter('shift');
  m._brancherDepotJoint(el, { genre: 'evt', e: { id: 'x', titre: 'Réunion' } });
  m.app.dragManager.draggable = { file: fichiers['N.md'] };
  m._glisse = fichiers['N.md'];
  el.ecoutes.dragover[0](evt());
  const depot = evt();
  el.ecoutes.drop[0](depot);
  await attendre(); await attendre();
  assert.ok(depot.empeche);
  assert.deepEqual(joints, [['EV.md', ['N.md']]]);
  clearTimeout(m._etiquetteJointMinuterie);
});
