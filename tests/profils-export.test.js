// Profils d'export Word : chacun son modèle, ses rôles et ses libellés ; une
// note choisit le sien par sa propriété « export: », sinon le profil actif.
const test = require('node:test');
const assert = require('node:assert');
const Ariane = require('./obsidian-factice.js');
const { DEFAULT_SETTINGS } = Ariane._test;

function greffon(settings, frontmatter) {
  const g = Object.create(Ariane.prototype);
  g.settings = Object.assign({}, DEFAULT_SETTINGS, settings);
  g.manifest = { version: '9.9.9' };
  g.app = { metadataCache: { getFileCache: () => ({ frontmatter: frontmatter || {} }) } };
  g.saveSettings = async () => {};
  return g;
}

const PROFILS = [
  { id: 'p1', nom: 'Thèse', modele: '/m/these.docx', roles: { corps: 'Corps de texte' }, libelles: { figure: 'Figure' } },
  { id: 'p2', nom: 'Article ENG', modele: '/m/article.docx', roles: { corps: 'Body Text' }, libelles: { figure: 'Fig.', tableau: 'Table' } },
];

test('profils : la propriété « export: » choisit, sinon le profil actif', () => {
  const g = greffon({ exportProfils: PROFILS, exportProfilActif: 'p1' }, { export: 'article  eng' });
  const note = {};
  assert.equal(g.modeleExport(note), '/m/article.docx', 'casse et espaces indifférents');
  assert.equal(g.rolesExport(note).corps, 'Body Text');
  assert.equal(g.rolesExport(note).legende, 'Légende de figure', 'les rôles jamais réglés prennent leur défaut');
  assert.deepEqual(g.libellesExport(note), { figure: 'Fig.', tableau: 'Table' });
  assert.equal(g.modeleExport(), '/m/these.docx', 'sans note : le profil actif');
  const h = greffon({ exportProfils: PROFILS, exportProfilActif: 'p1' }, { export: 'Inconnu' });
  assert.equal(h.modeleExport({}), '/m/these.docx', 'un nom inconnu : le profil actif');
  assert.equal(Ariane.profilNomme(PROFILS, ['These']).id, 'p1', 'accents indifférents, liste acceptée');
});

test('profils : le premier repris des anciens réglages', () => {
  const p = Ariane.profilDepuisReglages({ exportModeleWord: '/m/x.docx', exportRoles: { corps: 'C' }, exportLibelles: { figure: 'Fig' } });
  assert.equal(p.nom, 'Par défaut');
  assert.equal(p.modele, '/m/x.docx');
  assert.equal(p.roles.corps, 'C');
  assert.equal(p.roles.tableau, 'Tableau académique');
  assert.deepEqual(p.libelles, { figure: 'Fig', tableau: 'Tableau' });
});

test('profils : modifier le profil actif, partager sans le chemin du modèle', async () => {
  const g = greffon({ exportProfils: PROFILS.map((p) => Object.assign({}, p)), exportProfilActif: 'p2' });
  await g.modifierProfilActif({ libelles: { figure: 'Figure', tableau: 'Table' } });
  assert.equal(g.settings.exportProfils[1].libelles.figure, 'Figure');
  assert.equal(g.settings.exportProfils[0].libelles.figure, 'Figure', 'l’autre profil intact');
  const partage = g.profilExportable(false).profil.exportProfils;
  assert.deepEqual(partage.map((p) => p.modele), ['', ''], 'chemins propres à la machine retirés');
  // À l'import, chaque profil reprend le modèle que la machine avait pour lui.
  const r = await g.importerProfil(JSON.stringify({ profil: { exportProfils: partage.concat([{ id: 'p3', nom: 'Neuf', modele: '' }]) } }));
  assert.equal(r.poses, 1);
  assert.deepEqual(g.settings.exportProfils.map((p) => p.modele), ['/m/these.docx', '/m/article.docx', '']);
});
