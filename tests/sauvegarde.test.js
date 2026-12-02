// Sauvegarde du coffre : archive relue, rotation, ménage, envois (dossier et
// vrai petit serveur WebDAV local), et ce qui doit empêcher d'effacer.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const http = require('http');
const { spawnSync } = require('child_process');
const Ariane = require('./obsidian-factice.js');
const { ArchiveCoffre } = Ariane._test;
const N = require('obsidian').Notice;
if (N && N.prototype && !N.prototype.hide) N.prototype.hide = function () {};

function coffre() {
  const r = fs.mkdtempSync(path.join(os.tmpdir(), 'ariane-sauv-'));
  const c = path.join(r, 'Doctorat');
  const poser = (rel, t) => { fs.mkdirSync(path.dirname(path.join(c, rel)), { recursive: true }); fs.writeFileSync(path.join(c, rel), t); };
  poser('.obsidian/plugins/ariane/manifest.json', '{}');
  poser('08 - Tâches/T001.md', 'é'.repeat(5000));
  poser('vide.md', '');
  poser('image.png', Buffer.from([1, 2, 3, 4]));
  poser('99 - Archives/vieux.md', 'x');
  poser('99 - Archives bis/garde.md', 'y');
  poser('.trash/jete.md', 'z');
  return { r, c, poser };
}

function greffon(c, dests, o) {
  const g = Object.create(Ariane.prototype);
  const abs = (p) => path.join(c, p);
  g.manifest = { dir: '.obsidian/plugins/ariane' };
  g.app = { vault: { getName: () => 'Doctorat', adapter: { getBasePath: () => c,
    exists: async (p) => fs.existsSync(abs(p)), read: async (p) => fs.readFileSync(abs(p), 'utf8'),
    write: async (p, t) => fs.writeFileSync(abs(p), t), mkdir: async (p) => fs.mkdirSync(abs(p), { recursive: true }) } } };
  g.settings = Object.assign({ sauvegardeDestinations: dests, sauvegardeGarder: 3, sauvegardeExclus: '99 - Archives' }, o);
  g.module = () => true;
  return g;
}
const historique = (c) => JSON.parse(fs.readFileSync(path.join(c, '.ariane/sauvegardes.json'), 'utf8')).historique;

test('archive : relue entière, exclusions exactes, lisible par unzip', async () => {
  const { r, c } = coffre();
  try {
    const l = await ArchiveCoffre.lister(c, ['.trash', '99 - Archives']);
    assert.deepEqual(l.map((f) => f.rel).filter((x) => !x.startsWith('.obsidian')).sort(),
      ['08 - Tâches/T001.md', '99 - Archives bis/garde.md', 'image.png', 'vide.md'].sort());
    const zip = path.join(r, 'a.zip');
    const a = await ArchiveCoffre.ecrire(c, l, zip);
    assert.equal(a.fichiers, 5);
    assert.equal(a.taille, fs.statSync(zip).size);
    assert.equal(await ArchiveCoffre.verifier(zip), 5);
    const u = spawnSync('unzip', ['-t', zip], { encoding: 'utf8' });
    if (!u.error) assert.equal(u.status, 0, u.stdout + u.stderr);
    // Un octet changé, une fin coupée : refusées.
    const b = fs.readFileSync(zip);
    const ou = b.indexOf(Buffer.from([1, 2, 3, 4]));   // le contenu de image.png
    for (const i of [60, ou + 1]) {                      // un nom, puis un contenu
      const abime = Buffer.from(b); abime[i] ^= 0xff;
      fs.writeFileSync(path.join(r, 'b.zip'), abime);
      await assert.rejects(ArchiveCoffre.verifier(path.join(r, 'b.zip')), 'octet ' + i);
    }
    fs.writeFileSync(path.join(r, 'c.zip'), b.subarray(0, b.length - 10));
    await assert.rejects(ArchiveCoffre.verifier(path.join(r, 'c.zip')));
    // Un fichier disparu entre-temps n'est pas un manque ; un illisible, si.
    fs.unlinkSync(path.join(c, 'vide.md'));
    fs.chmodSync(path.join(c, 'image.png'), 0);
    const d = await ArchiveCoffre.ecrire(c, l, path.join(r, 'd.zip'));
    assert.equal(d.fichiers, process.getuid() === 0 ? 4 : 3);
    if (process.getuid() !== 0) assert.deepEqual(d.manques, ['image.png']);
  } finally { fs.rmSync(r, { recursive: true, force: true }); }
});

test('archive : plus de 65 535 fichiers (zip64), relue et lisible par unzip', async () => {
  const r = fs.mkdtempSync(path.join(os.tmpdir(), 'ariane-sauv-'));
  try {
    fs.writeFileSync(path.join(r, 'a.md'), 'a');
    const l = Array.from({ length: 65600 }, () => ({ rel: 'a.md', taille: 1 }));
    const zip = path.join(r, 'z.zip');
    await ArchiveCoffre.ecrire(r, l, zip);
    assert.equal(await ArchiveCoffre.verifier(zip), 65600);
    const u = spawnSync('unzip', ['-Z', '-t', zip], { encoding: 'utf8' });
    if (!u.error) assert.match(u.stdout, /65600 files/);
  } finally { fs.rmSync(r, { recursive: true, force: true }); }
});

test('ménage : seuls les fichiers du module, les plus anciens, jamais ceux d’un autre coffre', () => {
  const p = Ariane.prefixeSauvegarde('Doctorat');
  assert.equal(p, 'Ariane-Doctorat');
  const noms = ['Ariane-Doctorat-2026-12-04.zip', 'Ariane-Doctorat-2026-12-01.zip', 'Ariane-Doctorat-2026-12-02.zip', 'Ariane-Doctorat-2026-12-03.zip',
    'Ariane-Doctorat-2-2026-01-01.zip', 'Ariane-Doctorat-2026-01-01.zip.partiel', 'Sauvegarde-2026_11_20.zip', 'these.docx'];
  assert.deepEqual(Ariane.sauvegardesEnTrop(noms, p, 3), ['Ariane-Doctorat-2026-12-01.zip']);
  assert.deepEqual(Ariane.sauvegardesEnTrop(noms, p, 0).length, 1, 'zéro vaut trois : jamais tout');
});

test('rotation : la suivante de la dernière réussie, puis les autres ; coffre qui fond', () => {
  const ds = ['h', 'i', 'o'].map((x) => ({ nom: x, genre: 'dossier', adresse: '/' + x }));
  const noms = (h) => Ariane.ordreDestinations(ds, h).map((d) => d.nom).join('');
  assert.equal(noms([]), 'hio');
  assert.equal(noms([{ ok: true, cle: 'dossier|/h' }]), 'ioh');
  assert.equal(noms([{ ok: true, cle: 'dossier|/h' }, { ok: false, cle: 'dossier|/i' }, { ok: true, cle: 'dossier|/o' }]), 'hio');
  assert.equal(noms([{ ok: true, cle: 'dossier|/retirée' }]), 'hio');
  assert.equal(Ariane.sauvegardeSuspecte(50, [{ ok: true, fichiers: 100 }]), true);
  assert.equal(Ariane.sauvegardeSuspecte(90, [{ ok: true, fichiers: 100 }]), false);
});

test('dossier : une par jour, destination en panne remplacée, ménage, parent absent', async () => {
  const { r, c } = coffre();
  try {
    const icloud = path.join(r, 'icloud'); fs.mkdirSync(icloud);
    for (const j of ['2026-01-01', '2026-01-02', '2026-01-03']) fs.writeFileSync(path.join(icloud, 'Ariane-Doctorat-' + j + '.zip'), 'v');
    fs.writeFileSync(path.join(icloud, 'autre.zip'), 'x');
    const g = greffon(c, [{ nom: 'absent', genre: 'dossier', adresse: path.join(r, 'debranche/sauv') }, { nom: 'icloud', genre: 'dossier', adresse: icloud }]);
    const b = await g.sauvegarderCoffre(false);
    assert.equal(b.nom, 'icloud');
    assert.equal(fs.existsSync(path.join(r, 'debranche')), false, 'un dossier parent absent n’est pas créé');
    assert.deepEqual(historique(c).map((h) => h.ok), [false, true]);
    const reste = fs.readdirSync(icloud).sort();
    assert.ok(reste.includes('autre.zip') && !reste.includes('Ariane-Doctorat-2026-01-01.zip'));
    assert.equal(reste.filter((x) => x.startsWith('Ariane-')).length, 3);
    assert.equal(reste.some((x) => x.endsWith('.partiel')), false);
    assert.equal(await ArchiveCoffre.verifier(path.join(icloud, reste.find((x) => x.startsWith('Ariane-') && !x.includes('2026-01')))), b.fichiers);
    assert.equal(await g.sauvegarderCoffre(false), null, 'déjà faite aujourd’hui');
  } finally { fs.rmSync(r, { recursive: true, force: true }); }
});

test('rien n’est effacé si le coffre a fondu ; le coffre renommé et la destination interne sont refusés', async () => {
  const { r, c } = coffre();
  try {
    const d = path.join(r, 'd'); fs.mkdirSync(d);
    for (const j of ['01', '02', '03', '04']) fs.writeFileSync(path.join(d, 'Ariane-Doctorat-2026-01-' + j + '.zip'), 'v');
    const g = greffon(c, [{ nom: 'd', genre: 'dossier', adresse: d }]);
    fs.mkdirSync(path.join(c, '.ariane'));
    fs.writeFileSync(path.join(c, '.ariane/sauvegardes.json'), JSON.stringify({ historique: [{ ok: true, jour: '2026-01-04', cle: 'dossier|' + d, fichiers: 1000 }] }));
    const b = await g.sauvegarderCoffre(false);
    assert.equal(b.suspecte, true);
    assert.equal(fs.readdirSync(d).length, 5);
    const gi = greffon(c, [{ nom: 'dedans', genre: 'dossier', adresse: path.join(c, 'sauv') }]);
    assert.equal(await gi.sauvegarderCoffre(true), null);
    assert.match(historique(c).pop().erreur, /dans le coffre/);
    assert.equal(fs.existsSync(path.join(c, 'sauv')), false);
    fs.rmSync(path.join(c, '.obsidian'), { recursive: true });
    const avant = fs.readdirSync(d).length;
    assert.equal(await g.sauvegarderCoffre(true), null);
    assert.equal(fs.readdirSync(d).length, avant);
  } finally { fs.rmSync(r, { recursive: true, force: true }); }
});

test('identifiants : un par destination, jamais envoyés à un autre serveur', () => {
  const a = { nom: 'a', genre: 'webdav', adresse: 'https://a.example/dav/', utilisateur: 'anne' };
  const b = { nom: 'b', genre: 'webdav', adresse: 'https://b.example/dav/', utilisateur: 'anne' };
  const g = greffon('/x', [a, b]);
  g.enregistrerMotDePasseSauvegarde(a, 'motA');
  g.enregistrerMotDePasseSauvegarde(b, 'motB');
  assert.deepEqual(g._identifiantsSauvegarde(a), { utilisateur: 'anne', mdp: 'motA' });
  assert.deepEqual(g._identifiantsSauvegarde(b), { utilisateur: 'anne', mdp: 'motB' });
  // L'adresse passe à un autre serveur : le mot de passe du premier n'y part pas.
  assert.throws(() => g._identifiantsSauvegarde(Object.assign({}, a, { adresse: 'https://c.example/' })), /manquant/);
  assert.match(Ariane.cleSecretSauvegarde(a), /^[a-z0-9-]+$/);
  assert.equal(JSON.stringify(g.settings).includes('motA'), false, 'jamais dans les réglages');
  // L'identifiant déjà connu d'Ariane : même serveur et module actif seulement.
  const seul = { adresse: 'https://s.example/b/' };
  assert.equal(g.identifiantPartageSauvegarde(seul), false);
  Object.assign(g.settings, { manuscritesUrl: 'https://s.example/c/', manuscritesUtilisateur: 'moi' });
  g._mdpWebdav = 'motM';
  assert.deepEqual(g._identifiantsSauvegarde(seul), { utilisateur: 'moi', mdp: 'motM' });
  assert.deepEqual(g._identifiantsSauvegarde(a), { utilisateur: 'anne', mdp: 'motA' });
  g.module = () => false;
  assert.deepEqual(g._identifiantsSauvegarde(seul), { utilisateur: '', mdp: '' });
});

test('WebDAV : création, envoi, taille vérifiée, ménage ; un envoi tronqué n’efface rien', async () => {
  const { r, c } = coffre();
  const fichiers = new Map();
  let dossier = false, tronquer = false, auth = '';
  const srv = http.createServer((q, s) => {
    auth = q.headers.authorization || '';
    const nom = decodeURIComponent(q.url).replace('/dav/sauv/', '');
    const m = [];
    q.on('data', (x) => m.push(x));
    q.on('end', () => {
      const fin = (n, t) => { s.statusCode = n; s.end(t || ''); };
      if (q.method === 'PROPFIND') {
        if (!dossier) return fin(404);
        return fin(207, '<d:multistatus xmlns:d="DAV:"><d:response><d:href>/dav/sauv/</d:href><d:propstat><d:prop><d:resourcetype><d:collection/></d:resourcetype></d:prop></d:propstat></d:response>'
          + [...fichiers].map(([n, t]) => '<d:response><d:href>/dav/sauv/' + encodeURIComponent(n) + '</d:href><d:propstat><d:prop><d:resourcetype/><d:getcontentlength>' + t.length + '</d:getcontentlength></d:prop></d:propstat></d:response>').join('') + '</d:multistatus>');
      }
      if (q.method === 'MKCOL') { dossier = true; return fin(201); }
      if (q.method === 'PUT') { const b = Buffer.concat(m); fichiers.set(nom, tronquer ? b.subarray(0, 10) : b); return fin(201); }
      if (q.method === 'MOVE') { const v = decodeURIComponent(new URL(q.headers.destination).pathname).replace('/dav/sauv/', ''); fichiers.set(v, fichiers.get(nom)); fichiers.delete(nom); return fin(201); }
      if (q.method === 'DELETE') { fichiers.delete(nom); return fin(204); }
      return fin(405);
    });
  });
  await new Promise((ok) => srv.listen(0, '127.0.0.1', ok));
  try {
    const base = 'http://127.0.0.1:' + srv.address().port;
    const g = greffon(c, [{ nom: 'huma', genre: 'webdav', adresse: base + '/dav/sauv' }], { manuscritesUrl: base + '/dav/boox/', manuscritesUtilisateur: 'moi' });
    g._mdpWebdav = 'secret';
    // Sans la permission des essais, une adresse http est refusée.
    assert.equal(await g.sauvegarderCoffre(true), null);
    assert.match(historique(c).pop().erreur, /https/);
    assert.equal(auth, '', 'aucun mot de passe envoyé en clair');
    g._webdavSauvegarde = (m, a, x, o) => Ariane.prototype._webdavSauvegarde.call(g, m, a, x, Object.assign({ httpPermis: true }, o));
    for (const j of ['01', '02', '03']) fichiers.set('Ariane-Doctorat-2026-01-' + j + '.zip', Buffer.from('v'));
    tronquer = true;
    assert.equal(await g.sauvegarderCoffre(true), null);
    assert.equal(fichiers.has('Ariane-Doctorat-2026-01-01.zip'), true, 'rien n’est effacé');
    assert.equal([...fichiers.keys()].filter((x) => x.endsWith('.zip')).length, 3, 'pas de nom définitif pour un envoi tronqué');
    tronquer = false;
    const b = await g.sauvegarderCoffre(true);
    assert.equal(b.nom, 'huma');
    assert.equal(auth, 'Basic ' + Buffer.from('moi:secret').toString('base64'), 'identifiants des notes manuscrites, même serveur');
    const noms = [...fichiers.keys()].sort();
    assert.equal(noms.filter((x) => x.endsWith('.zip')).length, 3);
    assert.equal(noms.some((x) => x.includes('2026-01-01')), false);
    const recu = path.join(r, 'recu.zip');
    fs.writeFileSync(recu, fichiers.get(noms.find((x) => !x.includes('2026-01'))));
    assert.equal(await ArchiveCoffre.verifier(recu), b.fichiers);
    // Un autre serveur ne reçoit pas ces identifiants.
    assert.deepEqual(g._identifiantsSauvegarde({ adresse: 'https://ailleurs.example/x/' }), { utilisateur: '', mdp: '' });
  } finally { srv.close(); fs.rmSync(r, { recursive: true, force: true }); }
});
