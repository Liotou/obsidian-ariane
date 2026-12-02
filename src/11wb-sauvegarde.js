// ── avecSauvegarde ────────────────────────────────────────────────────────
// Domaine : la sauvegarde du coffre (module « sauvegarde »). Une archive zip
// par jour, Obsidian ouvert, envoyée à une destination différente à tour de
// rôle : un dossier de l'ordinateur (donc iCloud Drive ou OneDrive, que leur
// application envoie ensuite) ou un WebDAV. Trois règles : l'archive est
// relue en entier avant tout envoi ; rien d'ancien n'est effacé avant qu'une
// copie neuve ne soit vérifiée à destination ; seuls les fichiers que ce
// module a nommés lui-même peuvent être effacés.

// L'archive zip du coffre, écrite au fil de l'eau (celle de FinitionWord tient
// tout en mémoire), avec zip64 quand il le faut.
const ArchiveCoffre = (() => {
  const U16 = 0xffff, U32 = 0xffffffff;
  // Ce qui est déjà compressé : stocké tel quel.
  const COMPRESSES = /\.(zip|docx|xlsx|pptx|odt|epub|jpe?g|png|gif|webp|heic|mp[34]|m4[av]|mov|avi|mkv|gz|7z)$/i;

  let table = null;
  function crc32(buf) {
    const zlib = require('zlib');
    if (typeof zlib.crc32 === 'function') return zlib.crc32(buf) >>> 0;
    if (!table) {
      table = new Uint32Array(256);
      for (let n = 0; n < 256; n++) {
        let c = n;
        for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
        table[n] = c >>> 0;
      }
    }
    let c = U32;
    for (let i = 0; i < buf.length; i++) c = table[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
    return (c ^ U32) >>> 0;
  }

  const asynchrone = (f, x) => new Promise((ok, non) => f(x, (e, r) => (e ? non(e) : ok(r))));

  // Les fichiers sous `racine`, chemins relatifs à « / », triés. Un élément
  // exclu l'est avec tout ce qu'il contient. Les liens symboliques ne sont
  // pas suivis.
  async function lister(racine, exclus) {
    const fsp = require('fs').promises;
    const path = require('path');
    const hors = (exclus || []).map((x) => String(x).normalize('NFC').replace(/^\/+|\/+$/g, '').trim()).filter(Boolean);
    const out = [];
    const visiter = async (rel) => {
      for (const e of await fsp.readdir(path.join(racine, rel), { withFileTypes: true })) {
        const r = rel ? rel + '/' + e.name : e.name;
        if (e.name === '.DS_Store' || hors.includes(r.normalize('NFC'))) continue;
        if (e.isDirectory()) await visiter(r);
        else if (e.isFile()) out.push({ rel: r, taille: (await fsp.stat(path.join(racine, r))).size });
      }
    };
    await visiter('');
    return out.sort((a, b) => (a.rel < b.rel ? -1 : 1));
  }

  // Écrit l'archive. Rend { fichiers, taille, manques } ; `manques` : ce qui
  // n'a pas pu être lu (un fichier disparu entre-temps n'en est pas un).
  async function ecrire(racine, fichiers, dest, o) {
    const fsp = require('fs').promises;
    const path = require('path');
    const zlib = require('zlib');
    const opts = o || {};
    const sortie = await fsp.open(dest, 'wx', 0o600);
    const centraux = [], manques = [];
    let pos = 0;
    const poser = async (b) => { await sortie.writeFile(b); pos += b.length; };
    try {
      for (const f of fichiers) {
        if (opts.arret && opts.arret()) throw new Error('arrêt');
        let donnees, date;
        try {
          const plein = path.join(racine, f.rel);
          date = (await fsp.stat(plein)).mtime;
          donnees = await fsp.readFile(plein);
        } catch (e) {
          if (e && e.code === 'ENOENT') continue;
          manques.push(f.rel);
          continue;
        }
        const nom = Buffer.from(f.rel.normalize('NFC'), 'utf8');
        const crc = crc32(donnees);
        let methode = 0, corps = donnees;
        if (donnees.length && !COMPRESSES.test(f.rel)) {
          const c = await asynchrone(zlib.deflateRaw, donnees);
          if (c.length < donnees.length) { methode = 8; corps = c; }
        }
        const heure = (date.getHours() << 11) | (date.getMinutes() << 5) | Math.floor(date.getSeconds() / 2);
        const jour = (Math.max(0, date.getFullYear() - 1980) << 9) | ((date.getMonth() + 1) << 5) | date.getDate();
        const l = Buffer.alloc(30);
        l.writeUInt32LE(0x04034b50, 0); l.writeUInt16LE(20, 4); l.writeUInt16LE(0x0800, 6); l.writeUInt16LE(methode, 8);
        l.writeUInt16LE(heure, 10); l.writeUInt16LE(jour, 12); l.writeUInt32LE(crc, 14);
        l.writeUInt32LE(corps.length, 18); l.writeUInt32LE(donnees.length, 22); l.writeUInt16LE(nom.length, 26);
        const grand = pos >= U32;   // le décalage ne tient plus sur 32 bits
        const extra = Buffer.alloc(grand ? 12 : 0);
        if (grand) { extra.writeUInt16LE(1, 0); extra.writeUInt16LE(8, 2); extra.writeBigUInt64LE(BigInt(pos), 4); }
        const c = Buffer.alloc(46);
        c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(grand ? 45 : 20, 4); c.writeUInt16LE(grand ? 45 : 20, 6);
        c.writeUInt16LE(0x0800, 8); c.writeUInt16LE(methode, 10); c.writeUInt16LE(heure, 12); c.writeUInt16LE(jour, 14);
        c.writeUInt32LE(crc, 16); c.writeUInt32LE(corps.length, 20); c.writeUInt32LE(donnees.length, 24);
        c.writeUInt16LE(nom.length, 28); c.writeUInt16LE(extra.length, 30);
        c.writeUInt32LE(grand ? U32 : pos, 42);
        centraux.push(Buffer.concat([c, nom, extra]));
        await poser(l); await poser(nom); await poser(corps);
      }
      const debut = pos, nb = centraux.length;
      const rep = Buffer.concat(centraux);
      await poser(rep);
      if (debut >= U32 || nb >= U16 || rep.length >= U32) {
        const z = Buffer.alloc(76);
        z.writeUInt32LE(0x06064b50, 0); z.writeBigUInt64LE(44n, 4); z.writeUInt16LE(45, 12); z.writeUInt16LE(45, 14);
        z.writeBigUInt64LE(BigInt(nb), 24); z.writeBigUInt64LE(BigInt(nb), 32);
        z.writeBigUInt64LE(BigInt(rep.length), 40); z.writeBigUInt64LE(BigInt(debut), 48);
        z.writeUInt32LE(0x07064b50, 56); z.writeBigUInt64LE(BigInt(pos), 64); z.writeUInt32LE(1, 72);
        await poser(z);
      }
      const fin = Buffer.alloc(22);
      fin.writeUInt32LE(0x06054b50, 0);
      fin.writeUInt16LE(Math.min(nb, U16), 8); fin.writeUInt16LE(Math.min(nb, U16), 10);
      fin.writeUInt32LE(Math.min(rep.length, U32), 12); fin.writeUInt32LE(Math.min(debut, U32), 16);
      await poser(fin);
      await sortie.sync();
      return { fichiers: nb, taille: pos, manques };
    } finally { await sortie.close(); }
  }

  // Relit l'archive depuis le disque : chaque fichier est décompressé et sa
  // somme de contrôle comparée. Rend le nombre de fichiers, ou lève.
  async function verifier(chemin, o) {
    const fsp = require('fs').promises;
    const zlib = require('zlib');
    const arret = (o && o.arret) || (() => false);
    const fd = await fsp.open(chemin, 'r');
    try {
      const taille = (await fd.stat()).size;
      const lire = async (pos, n) => {
        const b = Buffer.alloc(n);
        let lu = 0;
        while (lu < n) {
          const { bytesRead } = await fd.read(b, lu, n - lu, pos + lu);
          if (!bytesRead) throw new Error('archive tronquée');
          lu += bytesRead;
        }
        return b;
      };
      if (taille < 22) throw new Error('archive tronquée');
      const fin = await lire(taille - 22, 22);
      if (fin.readUInt32LE(0) !== 0x06054b50) throw new Error('archive sans fin');
      let nb = fin.readUInt16LE(10), lRep = fin.readUInt32LE(12), debut = fin.readUInt32LE(16);
      if (nb === U16 || lRep === U32 || debut === U32) {
        const z = await lire(taille - 98, 76);
        if (z.readUInt32LE(0) !== 0x06064b50) throw new Error('archive zip64 sans fin');
        nb = Number(z.readBigUInt64LE(32)); lRep = Number(z.readBigUInt64LE(40)); debut = Number(z.readBigUInt64LE(48));
      }
      const rep = await lire(debut, lRep);
      let p = 0;
      for (let k = 0; k < nb; k++) {
        if (arret()) throw new Error('arrêt');
        if (rep.readUInt32LE(p) !== 0x02014b50) throw new Error('répertoire endommagé');
        const methode = rep.readUInt16LE(p + 10), crc = rep.readUInt32LE(p + 16);
        const comp = rep.readUInt32LE(p + 20), brute = rep.readUInt32LE(p + 24);
        const lNom = rep.readUInt16LE(p + 28), lExtra = rep.readUInt16LE(p + 30);
        const nom = rep.toString('utf8', p + 46, p + 46 + lNom);
        let local = rep.readUInt32LE(p + 42);
        if (local === U32) local = Number(rep.readBigUInt64LE(p + 46 + lNom + 4));
        const t = await lire(local, 30);
        if (t.readUInt32LE(0) !== 0x04034b50) throw new Error('fichier illisible : ' + nom);
        // Le nom écrit devant le fichier doit être celui du répertoire.
        if ((await lire(local + 30, t.readUInt16LE(26))).toString('utf8') !== nom) throw new Error('nom abîmé : ' + nom);
        const corps = await lire(local + 30 + t.readUInt16LE(26) + t.readUInt16LE(28), comp);
        const d = methode === 8 ? await asynchrone(zlib.inflateRaw, corps) : corps;
        if (d.length !== brute || crc32(d) !== crc) throw new Error('fichier abîmé : ' + nom);
        p += 46 + lNom + lExtra;
      }
      return nb;
    } finally { await fd.close(); }
  }

  // L'empreinte d'un fichier, lue au fil de l'eau.
  function empreinte(chemin) {
    return new Promise((ok, non) => {
      const h = require('crypto').createHash('sha256');
      require('fs').createReadStream(chemin).on('error', non).on('data', (d) => h.update(d)).on('end', () => ok(h.digest('hex')));
    });
  }

  return { lister, ecrire, verifier, empreinte };
})();

const avecSauvegarde = (Base) => class extends Base {
  //#region Ariane · sauvegarde
  // ── fonctions pures (testées seules) ──

  // Le nom des archives de ce coffre, sans la date.
  static prefixeSauvegarde(coffre) {
    return 'Ariane-' + (String(coffre || 'coffre').normalize('NFC').replace(/[^\p{L}\p{N}]+/gu, '_').replace(/^_+|_+$/g, '') || 'coffre');
  }

  // Les archives à effacer parmi `noms`, les `garder` plus récentes restant.
  // Un nom qui n'est pas exactement de la forme du module n'y est jamais.
  static sauvegardesEnTrop(noms, prefixe, garder) {
    const n = Math.max(1, Math.floor(Number(garder)) || 3);
    const miens = (noms || []).filter((x) => {
      const t = String(x).normalize('NFC');
      return t.startsWith(prefixe + '-') && /^\d{4}-\d{2}-\d{2}\.zip$/.test(t.slice(prefixe.length + 1));
    }).sort();
    return miens.slice(0, Math.max(0, miens.length - n));
  }

  static cleDestination(d) { return (d && d.genre) + '|' + String((d && d.adresse) || '').trim(); }

  // Les destinations dans l'ordre d'essai : celle qui suit la dernière
  // réussie d'abord, puis les autres (si elle ne répond pas).
  static ordreDestinations(destinations, historique) {
    const ds = (destinations || []).filter((d) => d && String(d.adresse || '').trim());
    if (!ds.length) return [];
    const derniere = (historique || []).slice().reverse().find((h) => h.ok);
    const i = derniere ? ds.findIndex((d) => Ariane.cleDestination(d) === derniere.cle) : -1;
    return ds.slice(i + 1).concat(ds.slice(0, i + 1));
  }

  // Une chute brutale du nombre de fichiers (coffre vidé, dossier déplacé) :
  // on sauvegarde quand même, mais sans rien effacer d'ancien.
  static sauvegardeSuspecte(fichiers, historique) {
    const derniere = (historique || []).slice().reverse().find((h) => h.ok && h.fichiers);
    return !!derniere && fichiers < derniere.fichiers * 0.7;
  }

  // ── réglages et accès ──

  // L'identifiant est propre à chaque destination ; son mot de passe va au
  // trousseau d'Obsidian, jamais dans data.json, sous une clé qui tient au
  // serveur et à l'identifiant : changer l'adresse pour un autre serveur ne
  // lui envoie donc jamais le mot de passe du premier.
  static cleSecretSauvegarde(d) {
    let origine;
    try { origine = new URL(d.adresse).origin; } catch (e) { return ''; }
    const u = String(d.utilisateur || '').trim();
    if (!u) return '';
    return 'ariane-sauvegarde-' + require('crypto').createHash('sha256').update(origine + '\n' + u).digest('hex').slice(0, 16);
  }

  motDePasseSauvegarde(d) {
    const cle = Ariane.cleSecretSauvegarde(d);
    if (!cle) return '';
    const s = this.app && this.app.secretStorage;
    if (s && typeof s.getSecret === 'function') return s.getSecret(cle) || '';
    return (this._mdpSauvegarde && this._mdpSauvegarde[cle]) || '';
  }

  enregistrerMotDePasseSauvegarde(d, v) {
    const cle = Ariane.cleSecretSauvegarde(d);
    if (!cle) return;
    const s = this.app && this.app.secretStorage;
    if (s && typeof s.setSecret === 'function') s.setSecret(cle, String(v || ''));
    else (this._mdpSauvegarde || (this._mdpSauvegarde = {}))[cle] = String(v || '');
  }

  // Une destination peut-elle se passer d'identifiant propre, parce qu'Ariane
  // en connaît déjà un pour son serveur ?
  identifiantPartageSauvegarde(d) {
    if (!this.module('manuscrites') || !this.settings.manuscritesUtilisateur) return false;
    const origine = (a) => { try { return new URL(a).origin; } catch (e) { return ''; } };
    const connu = origine(this._baseWebdav());
    return !!connu && origine(d && d.adresse) === connu;
  }

  // Les identifiants d'une destination : les siens, sinon ceux qu'Ariane
  // connaît pour le même serveur, sinon aucun.
  _identifiantsSauvegarde(d) {
    const u = String((d && d.utilisateur) || '').trim();
    if (u) {
      const mdp = this.motDePasseSauvegarde(d);
      if (!mdp) throw new Error(tr('mot de passe manquant'));
      return { utilisateur: u, mdp };
    }
    if (this.identifiantPartageSauvegarde(d)) {
      return { utilisateur: String(this.settings.manuscritesUtilisateur), mdp: this.motDePasseWebdav() };
    }
    return { utilisateur: '', mdp: '' };
  }

  // Une requête WebDAV par le module https de Node : elle envoie un fichier
  // au fil de l'eau, ce que requestUrl ne sait pas. https seulement, sans
  // suivre de redirection : le mot de passe ne part qu'au serveur réglé.
  _webdavSauvegarde(methode, adresse, acces, o) {
    const opts = o || {};
    return new Promise((ok, non) => {
      const u = new URL(adresse);
      if (u.protocol !== 'https:' && !opts.httpPermis) { non(new Error(tr('l’adresse du WebDAV doit commencer par https://'))); return; }
      const { utilisateur, mdp } = acces || {};
      const entetes = Object.assign({}, opts.entetes);
      if (utilisateur) entetes.Authorization = 'Basic ' + Buffer.from(utilisateur + ':' + mdp, 'utf8').toString('base64');
      const corps = opts.corps ? Buffer.from(opts.corps, 'utf8') : null;
      if (corps) entetes['Content-Length'] = corps.length;
      if (opts.fichier) entetes['Content-Length'] = opts.taille;
      const req = require(u.protocol === 'https:' ? 'https' : 'http').request(u, { method: methode, headers: entetes }, (r) => {
        const morceaux = [];
        r.on('data', (d) => morceaux.push(d));
        r.on('error', non);
        r.on('end', () => ok({ status: r.statusCode, texte: Buffer.concat(morceaux).toString('utf8') }));
      });
      req.on('error', non);
      req.setTimeout(180000, () => req.destroy(new Error(tr('le serveur ne répond plus'))));
      if (opts.fichier) {
        const flux = require('fs').createReadStream(opts.fichier);
        flux.on('error', (e) => req.destroy(e));
        req.on('close', () => flux.destroy());
        flux.pipe(req);
      } else req.end(corps || undefined);
    });
  }

  async _listeWebdavSauvegarde(base, acces) {
    const r = await this._webdavSauvegarde('PROPFIND', base, acces, { entetes: { Depth: '1', 'Content-Type': 'application/xml; charset=utf-8' },
      corps: '<?xml version="1.0" encoding="utf-8"?><d:propfind xmlns:d="DAV:"><d:prop><d:resourcetype/><d:getcontentlength/></d:prop></d:propfind>' });
    if (r.status === 404) return null;
    if (r.status !== 207) throw new Error('WebDAV ' + r.status);
    return Ariane.listeWebdav(r.texte, base).filter((e) => e.chemin && !e.dossier && !e.chemin.includes('/'));
  }

  // ── envoi ──

  async _envoyerWebdav(d, zip, nom, taille, prefixe, menage) {
    const base = d.adresse.trim().replace(/\/*$/, '/');
    const acces = this._identifiantsSauvegarde(d);
    if (await this._listeWebdavSauvegarde(base, acces) === null) {
      const r = await this._webdavSauvegarde('MKCOL', base, acces);
      if (r.status !== 201) throw new Error(tr('dossier impossible à créer sur le serveur') + ' (' + r.status + ')');
    }
    const partiel = base + encodeURIComponent(nom + '.partiel');
    const p = await this._webdavSauvegarde('PUT', partiel, acces, { fichier: zip, taille, entetes: { 'Content-Type': 'application/zip' } });
    if (p.status < 200 || p.status >= 300) throw new Error(tr('envoi refusé') + ' (' + p.status + ')');
    // Le nom définitif n'est donné qu'à un envoi dont la taille est la bonne.
    const recu = ((await this._listeWebdavSauvegarde(base, acces)) || []).find((e) => e.chemin === nom + '.partiel');
    if (!recu || recu.taille !== taille) throw new Error(tr('envoi incomplet'));
    const m = await this._webdavSauvegarde('MOVE', partiel, acces, { entetes: { Destination: base + encodeURIComponent(nom), Overwrite: 'T' } });
    if (m.status !== 201 && m.status !== 204) throw new Error(tr('envoi non terminé') + ' (' + m.status + ')');
    const liste = (await this._listeWebdavSauvegarde(base, acces)) || [];
    if (!liste.some((e) => e.chemin === nom && e.taille === taille)) throw new Error(tr('envoi incomplet'));
    if (!menage) return;
    for (const x of Ariane.sauvegardesEnTrop(liste.map((e) => e.chemin), prefixe, this.settings.sauvegardeGarder)) {
      await this._webdavSauvegarde('DELETE', base + encodeURIComponent(x), acces);
    }
  }

  async _envoyerDossier(adresse, zip, nom, taille, prefixe, menage) {
    const fs = require('fs');
    const path = require('path');
    const dossier = path.resolve(adresse.trim().replace(/^~(?=\/)/, require('os').homedir()));
    // Le parent doit exister : un disque débranché ou un OneDrive renommé ne
    // doit pas faire naître un dossier du même nom, où rien ne partirait.
    const parent = path.dirname(dossier);
    if (!fs.existsSync(parent)) throw new Error(tr('dossier introuvable') + ' : ' + parent);
    const racine = fs.realpathSync(this.app.vault.adapter.getBasePath());
    const reel = path.join(fs.realpathSync(parent), path.basename(dossier));
    if ((reel + path.sep).startsWith(racine + path.sep)) throw new Error(tr('la destination est dans le coffre lui-même'));
    if (!fs.existsSync(dossier)) fs.mkdirSync(dossier);
    const dest = path.join(dossier, nom);
    const partiel = dest + '.partiel';
    try {
      await fs.promises.copyFile(zip, partiel);
      if (await ArchiveCoffre.empreinte(zip) !== await ArchiveCoffre.empreinte(partiel)) throw new Error(tr('copie différente de l’original'));
      await fs.promises.rename(partiel, dest);
    } finally { await fs.promises.rm(partiel, { force: true }); }
    if (!menage) return;
    for (const x of Ariane.sauvegardesEnTrop(await fs.promises.readdir(dossier), prefixe, this.settings.sauvegardeGarder)) {
      await fs.promises.unlink(path.join(dossier, x));
    }
  }

  // ── la sauvegarde ──

  get cheminSauvegardes() { return '.ariane/sauvegardes.json'; }

  // Sauvegarde du jour : rien à faire si elle est déjà partie (sauf `forcer`).
  // Une destination qui échoue laisse la place à la suivante.
  async sauvegarderCoffre(forcer) {
    if (surMobile() || this._sauvegardeEnCours) return null;
    const ds = this.settings.sauvegardeDestinations || [];
    const etat = await this._lireJsonAriane(this.cheminSauvegardes, { historique: [] });
    const historique = Array.isArray(etat.historique) ? etat.historique : [];
    const ordre = Ariane.ordreDestinations(ds, historique);
    if (!ordre.length) {
      if (forcer) new obsidian.Notice(tr('Sauvegarde : indiquez d’abord une destination (réglages d’Ariane, onglet Sauvegarde).'));
      return null;
    }
    const jour = jourIsoDe(new Date());
    if (!forcer && historique.some((h) => h.ok && h.jour === jour)) return null;
    this._sauvegardeEnCours = true;
    const avis = forcer ? new obsidian.Notice(tr('Sauvegarde du coffre en cours…'), 0) : null;
    const fs = require('fs');
    const path = require('path');
    let tmp = '';
    let bilan = null;
    const erreurs = [];
    try {
      const racine = this.app.vault.adapter.getBasePath();
      // Un coffre renommé pendant qu'Obsidian est ouvert : l'ancien chemin
      // ne contient plus Ariane.
      if (!fs.existsSync(path.join(racine, this.manifest.dir, 'manifest.json'))) {
        throw new Error(tr('le coffre n’est plus à son adresse : quittez Obsidian et rouvrez-le'));
      }
      const exclus = ['.trash'].concat(String(this.settings.sauvegardeExclus || '').split('\n'));
      const fichiers = await ArchiveCoffre.lister(racine, exclus);
      tmp = await fs.promises.mkdtemp(path.join(require('os').tmpdir(), 'ariane-sauvegarde-'));
      const total = fichiers.reduce((n, f) => n + f.taille, 0);
      if (typeof fs.promises.statfs === 'function') {
        const s = await fs.promises.statfs(tmp);
        if (s.bavail * s.bsize < total * 1.05 + 1e9) throw new Error(tr('place insuffisante sur le disque'));
      }
      const prefixe = Ariane.prefixeSauvegarde(this.app.vault.getName());
      const nom = prefixe + '-' + jour + '.zip';
      const zip = path.join(tmp, nom);
      const arret = () => !!this._sauvegardeArret;
      const a = await ArchiveCoffre.ecrire(racine, fichiers, zip, { arret });
      if (await ArchiveCoffre.verifier(zip, { arret }) !== a.fichiers || !a.fichiers) throw new Error(tr('l’archive relue n’est pas complète'));
      const suspecte = Ariane.sauvegardeSuspecte(a.fichiers, historique);
      const menage = !suspecte && !a.manques.length;
      for (const d of ordre) {
        if (arret()) throw new Error('arrêt');
        const h = { jour, le: new Date().toISOString(), cle: Ariane.cleDestination(d), nom: d.nom || d.adresse, fichiers: a.fichiers, taille: a.taille };
        try {
          if (d.genre === 'webdav') await this._envoyerWebdav(d, zip, nom, a.taille, prefixe, menage);
          else await this._envoyerDossier(d.adresse, zip, nom, a.taille, prefixe, menage);
          historique.push(Object.assign(h, { ok: true, manques: a.manques.slice(0, 20) }));
          bilan = Object.assign({ suspecte }, h);
          break;
        } catch (e) {
          const m = (e && e.message) || String(e);
          historique.push(Object.assign(h, { ok: false, erreur: m }));
          erreurs.push((d.nom || d.adresse) + ' : ' + m);
        }
      }
      if (bilan && a.manques.length) erreurs.push(a.manques.length + tr(' fichier(s) illisible(s), dont ') + a.manques[0]);
      if (suspecte) erreurs.push(tr('bien moins de fichiers que la dernière fois : aucune ancienne copie n’a été effacée'));
    } catch (e) {
      if (!this._sauvegardeArret) erreurs.push((e && e.message) || String(e));
    } finally {
      if (tmp) await fs.promises.rm(tmp, { recursive: true, force: true });
      this._sauvegardeEnCours = false;
      if (avis) avis.hide();
    }
    if (this._sauvegardeArret) return null;
    await this._ecrireJsonAriane(this.cheminSauvegardes, { historique: historique.slice(-60) });
    if (bilan && forcer) new obsidian.Notice(tr('Sauvegarde faite : ') + bilan.nom + ' (' + bilan.fichiers + tr(' fichiers)'));
    // Un même échec ne se répète pas à l'écran : une fois par jour, ou à la demande.
    const texte = erreurs.join('\n');
    if (texte && (forcer || this._avisSauvegarde !== jour + texte)) {
      this._avisSauvegarde = jour + texte;
      new obsidian.Notice((bilan ? tr('Sauvegarde faite, avec une alerte :') : tr('Sauvegarde impossible :')) + '\n' + texte, 0);
    }
    return bilan;
  }

  // Les dernières sauvegardes, en clair, pour les réglages.
  async etatSauvegardes() {
    const e = await this._lireJsonAriane(this.cheminSauvegardes, { historique: [] });
    return (Array.isArray(e.historique) ? e.historique : []).slice(-6).reverse();
  }

  // ── branchement ──
  // Au démarrage (après trois minutes, le temps qu'Obsidian s'installe), puis
  // chaque demi-heure : un jour manqué se rattrape, un échec se retente.
  brancherSauvegarde() {
    this.addCommand({
      id: 'sauvegarde-lancer', module: 'sauvegarde', bureau: true, icon: 'archive',
      name: tr('Sauvegarde : lancer maintenant'),
      callback: () => { this.sauvegarderCoffre(true); },
    });
    this._sauvegardeArret = false;
    this.register(() => { this._sauvegardeArret = true; clearTimeout(this._departSauvegarde); });
    this.app.workspace.onLayoutReady(() => {
      if (surMobile()) return;
      const passer = () => this.sauvegarderCoffre(false).catch((e) => console.warn('[Ariane] sauvegarde :', e));
      this._departSauvegarde = window.setTimeout(passer, 180000);
      this.registerInterval(window.setInterval(passer, 1800000));
    });
  }
  //#endregion Ariane · sauvegarde
};
