
// ── avecNotesEvenements ─────────────────────────────────────────────────────
// Domaine : notes d'événements et ce qu'on y joint. La note d'un événement
// (créée, retrouvée, renommée, alignée sur l'agenda), ses pièces jointes, les
// liens tâche ↔ événement, la fenêtre « Notes et fichiers joints », les
// jalons tirés d'un événement. Détaché de avecTaches (11k) le 2026-11-28, tel quel.
const avecNotesEvenements = (Base) => class extends Base {
  //#region Ariane · notes d'événements
  // ── Pièces jointes des événements ────────────────────────────────────────
  // La copie d'une pièce dans le coffre, s'il y en a une.
  fichierDePiece(p) {
    return this.app.vault.getFiles().find((f) => Ariane.fichierEstPiece(f, p)) || null;
  }

  // Le contenu d'une pièce, ou null si macOS le refuse (Obsidian n'a pas
  // l'accès complet au disque) ou si le fichier n'est pas sur ce Mac.
  async _contenuPiece(p) {
    if (!p.local || surMobile()) return null;
    try { return await require('fs').promises.readFile(p.local); } catch (e) { return null; }
  }

  _avisAccesPieces() {
    if (this._avisPiecesFait) return;
    this._avisPiecesFait = true;
    new obsidian.Notice(tr('macOS protège les pièces jointes de Calendrier. Pour les ouvrir depuis Obsidian : Réglages Système, Confidentialité et sécurité, Accès complet au disque, puis relancez Obsidian.'), 12000);
  }

  // Dans un nouvel onglet : le calendrier d'où l'on clique reste ouvert. Ce
  // qu'Obsidian ne sait pas afficher (Word, Excel…) va à son application.
  async ouvrirFichierCoffre(f) {
    const shell = (() => { try { return require('electron').shell; } catch (e) { return null; } })();
    if (Ariane.ouvrableDansObsidian(this.app, f.extension) || !shell) {
      await this.app.workspace.getLeaf('tab').openFile(f);
    } else await shell.openPath(this.app.vault.adapter.getFullPath(f.path));
  }

  // Obsidian sait-il afficher ce format ? Les siens, et ceux qu'un greffon
  // déclare : ONLYOFFICE prend docx, xlsx et pptx, qui s'ouvrent alors dans
  // Obsidian plutôt que dans Microsoft Office.
  static ouvrableDansObsidian(app, extension) {
    const e = String(extension || '').toLowerCase();
    if (/^(pdf|png|jpe?g|gif|webp|bmp|avif|mp3|m4a|wav|ogg|flac|webm|mp4|mov|ogv|md|canvas|base|drawio|svg)$/.test(e)) return true;
    const vr = app && app.viewRegistry;
    try {
      if (vr && typeof vr.isExtensionRegistered === 'function') return !!vr.isExtensionRegistered(e);
      if (vr && typeof vr.getTypeByExtension === 'function') return !!vr.getTypeByExtension(e);
    } catch (err) { /* registre indisponible */ }
    return false;
  }

  // Ce à quoi une tâche renvoie, pour la carte de survol de ses créneaux :
  // [{ icone, genre, libelle, f }], `f` absent si le lien ne mène nulle part.
  liensAssociesTache(ref) {
    const note = this.fichierDeRef(ref);
    if (!note) return [];
    const mc = this.app.metadataCache;
    const fm = (mc.getFileCache(note) || {}).frontmatter || {};
    const toutes = this.tachesPourGantt ? this.tachesPourGantt() : [];
    const parRef = new Map(toutes.map((t) => [t.ref, t]));
    const nomTache = (t) => (t.intitule || t.ref) + ' (' + t.ref + ')';
    const out = [];
    const ajouter = (concept, icone, genre) => {
      for (const brut of [].concat(this._lireT(fm, concept) || [])) {
        const cible = Ariane.cibleRessource(brut);
        if (!cible) continue;
        const f = mc.getFirstLinkpathDest(cible, note.path);
        const m = f && f.extension === 'md' ? ((mc.getFileCache(f) || {}).frontmatter || {}) : {};
        const tache = parRef.get(f && f.extension === 'md' ? f.basename : cible);
        let libelle = [].concat(m.aliases || [])[0] || (f ? (f.extension === 'md' ? f.basename : f.name) : cible.split('/').pop());
        const close = Ariane.tacheClose(tache);
        if (tache) libelle = nomTache(tache);
        else if (m['Événement ID']) {
          const q = Ariane.quandDeNoteEvenement(m).slice(0, 10).split('-').reverse().join('/');
          libelle = (m.Titre || libelle) + (q ? ', ' + q : '');
        }
        out.push({ icone, genre, libelle, f, close, concept, lien: String(brut) });
      }
    };
    ajouter('source', 'book-marked', tr('Source'));
    ajouter('livrable', 'package', tr('Livrable'));
    ajouter('ressources', 'paperclip', tr('Ressource'));
    ajouter('evenements', 'calendar-clock', tr('Événement lié'));
    ajouter('parent', 'git-branch', tr('Tâche mère'));
    ajouter('bloque-par', 'ban', tr('Bloquée par'));
    const active = (t) => t.statut !== 'abandonnée';
    const pousser = (liste, icone, genre) => {
      for (const t of liste.filter(active).slice(0, 8)) out.push({ icone, genre, libelle: nomTache(t), f: t.fichier, close: Ariane.tacheClose(t), ref: t.ref });
    };
    pousser(toutes.filter((t) => Ariane.refDeLien(t.parent || '') === ref), 'list-tree', tr('Sous-tâche'));
    pousser(toutes.filter((t) => (t.bloquePar || []).some((b) => Ariane.refDeLien(b) === ref)), 'arrow-right', tr('Bloque'));
    return out;
  }

  // Ouvre une pièce : sa copie du coffre, sinon une copie temporaire du
  // fichier de Calendrier (l'application qui l'ouvrira n'a pas accès à
  // l'original), sinon son adresse. Rend false quand il faut passer par
  // Calendrier.
  async ouvrirPieceEvenement(p) {
    const shell = (() => { try { return require('electron').shell; } catch (e) { return null; } })();
    const copie = this.fichierDePiece(p);
    if (copie) { await this.ouvrirFichierCoffre(copie); return true; }
    if (p.url) {
      if (shell && shell.openExternal) shell.openExternal(p.url); else window.open(p.url);
      return true;
    }
    if (!p.local || !shell || !Ariane.piecePermise(p.nom)) return false;
    const contenu = await this._contenuPiece(p);
    if (!contenu) { this._avisAccesPieces(); return false; }
    const fs = require('fs'), os = require('os'), path = require('path');
    const dossier = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'ariane-piece-'));
    const chemin = path.join(dossier, Ariane.nomFichierPiece(p.nom));
    await fs.promises.writeFile(chemin, contenu);
    const err = await shell.openPath(chemin);
    return !err;
  }

  // La note d'un événement, créée au besoin, alignée sur lui.
  async noteEvenementAJour(e) {
    let f = e ? (this.noteDeEvenement(e) || await this._noteEvenementSurDisque(e)) : null;
    if (!f) {
      const jour = String((e && e.debut) || '').slice(0, 10);
      const nom = String((e && e.titre) || '').trim() || (tr('Événement ') + (jour || ''));
      const chemin = await this.creerNoteEvenement({ intitule: nom, date: jour,
        evenementId: Ariane.idStableEvenement(e && e.id), nom: Ariane.nomNoteEvenement(e, this.settings.noteEvenementFormat) });
      this._indexNE = null;
      f = this.app.vault.getAbstractFileByPath(chemin);
    }
    if (f) await this.actualiserNoteEvenement(f, e);
    return f;
  }

  majPiecesNoteEvenement(f, e) { return this.actualiserNoteEvenement(f, e); }

  // La note déjà écrite pour cet événement, lue dans le fichier : le cache
  // d'Obsidian ne connaît pas tout de suite une note qui vient d'être créée,
  // et s'y fier ferait créer un doublon à la passe suivante.
  async _noteEvenementSurDisque(e) {
    const base = this.dossierNE + '/' + Ariane.nomNoteEvenement(e, this.settings.noteEvenementFormat);
    const id = Ariane.idStableEvenement(e.id);
    const quand = Ariane.quandEvenement(e);
    for (let n = 1; n < 100; n += 1) {
      const f = this.app.vault.getAbstractFileByPath(base + (n > 1 ? '-' + n : '') + '.md');
      if (!f) return null;
      const h = Ariane.enteteNoteEvenement(await this.app.vault.cachedRead(f));
      if (h.id === id && (h.quand === quand || h.quand.slice(0, 10) === quand.slice(0, 10))) return f;
    }
    return null;
  }

  // Donne à une note son nom daté d'après l'événement. Par Obsidian : les liens
  // suivent, comme le temps passé et les autres relevés tenus par chemin.
  async _renommerNoteEvenement(f, e) {
    const dossier = f.path.includes('/') ? f.path.slice(0, f.path.lastIndexOf('/') + 1) : '';
    const nom = Ariane.nomNoteEvenement(e, this.settings.noteEvenementFormat);
    // Déjà à son nom (un format réglé peut ressembler à l'ancien) : rien.
    if (f.basename === nom || new RegExp('^' + nom.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '-\\d+$').test(f.basename)) return;
    const base = dossier + nom;
    let chemin = base + '.md';
    for (let n = 2; this.app.vault.getAbstractFileByPath(chemin); n += 1) chemin = base + '-' + n + '.md';
    await this.app.fileManager.renameFile(f, chemin);
    this._indexNE = null;
  }

  // Aligne une note sur son événement. N'écrit que ce qui diffère : ni les
  // propriétés d'Ariane absentes de l'agenda, ni le texte de l'utilisateur ne
  // sont touchés. Rend true si la date a changé.
  async actualiserNoteEvenement(f, e) {
    const fm = (this.app.metadataCache.getFileCache(f) || {}).frontmatter || null;
    const quandAvant = Ariane.quandDeNoteEvenement(fm);
    const quand = Ariane.quandEvenement(e);
    const titre = String(e.titre || '').trim();
    const titreAvant = String((fm && (fm.Titre || [].concat(fm.aliases || [])[0])) || '').trim();
    const pieces = e.pieces || [];
    const copies = pieces.map((p) => this.fichierDePiece(p)).filter(Boolean);
    const restantes = pieces.filter((p) => !this.fichierDePiece(p));
    const ecart = Ariane.ecartNoteEvenement(fm, e);
    let ressources = [].concat((fm && fm.Ressources) || []).map(String).filter(Boolean);
    const nb = ressources.length;
    for (const c of copies) ressources = Ariane.ressourcesAvec(ressources, this._lienVers(c, f.path));
    if (!fm || Object.keys(ecart.poser).length || ecart.retirer.length || ressources.length !== nb
      || !('Ressources' in fm)) {
      this.marquerEcriture(f.path);
      await this.app.fileManager.processFrontMatter(f, (x) => {
        const avant = String(x.Titre || [].concat(x.aliases || [])[0] || '').trim();
        const e2 = Ariane.ecartNoteEvenement(x, e);
        Object.assign(x, e2.poser);
        for (const k of e2.retirer) delete x[k];
        let l = [].concat(x.Ressources || []).map(String).filter(Boolean);
        for (const c of copies) l = Ariane.ressourcesAvec(l, this._lienVers(c, f.path));
        x.Ressources = l;
        const al = [].concat(x.aliases || []);
        if (titre && avant && avant !== titre && al[0] === avant) { al[0] = titre; x.aliases = al; }
      });
    }
    const corps = await this.app.vault.cachedRead(f);
    if (Ariane.corpsNoteEvenement(corps, e, titreAvant, restantes) !== corps) {
      this.marquerEcriture(f.path);
      await this.app.vault.process(f, (t) => Ariane.corpsNoteEvenement(t, e, titreAvant, restantes));
    }
    this._indexNE = null;
    // Une ancienne note ne connaissait que le jour : l'enrichir n'est pas un déplacement.
    const bouge = !!(fm && quandAvant && (fm['Début'] ? quand !== quandAvant : quand.slice(0, 10) !== quandAvant));
    if (bouge) await this._suivreDateEvenement(f, quand, quandAvant);
    return bouge;
  }

  // Copie dans le dossier des pièces jointes du coffre celles qui n'y sont
  // pas encore, puis met la note de l'événement à jour.
  async importerPiecesEvenement(e) {
    const aFaire = ((e && e.pieces) || []).filter((p) => p.local && Ariane.piecePermise(p.nom) && !this.fichierDePiece(p));
    if (!aFaire.length) {
      new obsidian.Notice(tr('Aucune pièce jointe à importer.'));
      return 0;
    }
    const note = await this.noteEvenementAJour(e);
    let n = 0, refus = 0;
    for (const p of aFaire) {
      const contenu = await this._contenuPiece(p);
      if (!contenu) { refus++; continue; }
      const chemin = await this.app.fileManager.getAvailablePathForAttachment(Ariane.nomFichierPiece(p.nom), note ? note.path : '');
      const dossier = chemin.includes('/') ? chemin.slice(0, chemin.lastIndexOf('/')) : '';
      if (dossier) await this.assurerDossier(dossier);
      const o = contenu.buffer.slice(contenu.byteOffset, contenu.byteOffset + contenu.byteLength);
      await this.app.vault.createBinary(chemin, o);
      n++;
    }
    if (refus) this._avisAccesPieces();
    if (n) {
      if (note) await this.majPiecesNoteEvenement(note, e);
      new obsidian.Notice(n + tr(' pièce(s) jointe(s) importée(s) dans le coffre.'));
    }
    return n;
  }

  // Depuis la note d'événement ouverte : retrouve l'événement par son
  // identifiant et le jour de la note.
  async importerPiecesNoteActive() {
    const f = this.app.workspace.getActiveFile();
    const fm = f ? (this.app.metadataCache.getFileCache(f) || {}).frontmatter : null;
    const id = Ariane.idStableEvenement(Ariane.idEvenementDe(fm));
    const jour = String((fm && fm.Date) || '').slice(0, 10);
    if (!id || !/^\d{4}-\d{2}-\d{2}$/.test(jour)) {
      new obsidian.Notice(tr('Ouvrez d’abord la note d’un événement.'));
      return 0;
    }
    const evs = (await this.evenementsFond(Ariane.decalerJour(jour, -1), Ariane.decalerJour(jour, 1))) || [];
    const memes = evs.filter((x) => Ariane.idStableEvenement(x.id) === id);
    const e = memes.find((x) => String(x.debut).slice(0, 10) === jour) || memes[0];
    if (!e) { new obsidian.Notice(tr('Événement introuvable dans l’agenda.')); return 0; }
    return this.importerPiecesEvenement(e);
  }

  // ── Notes d'événement : index et liens natifs ────────────────────────────
  _indexNotesEvenement() {
    if (this._indexNE && Date.now() - this._indexNE.le < 2000) return this._indexNE.parId;
    const parId = new Map();
    const dossier = this.dossierNE;
    const fichiers = this.app.vault.getMarkdownFiles();
    const dedans = dossier ? fichiers.filter((f) => f.path.startsWith(dossier + '/')) : fichiers;
    const dehors = dossier ? fichiers.filter((f) => !f.path.startsWith(dossier + '/')) : [];
    for (const f of dedans.concat(dehors)) {
      const fm = (this.app.metadataCache.getFileCache(f) || {}).frontmatter;
      const id = Ariane.idStableEvenement(Ariane.idEvenementDe(fm));
      if (!id || /^t[aâ]che$/i.test(String(fm.Type || '').trim())) continue;
      const n = { cle: f.path, f, id, quand: Ariane.quandDeNoteEvenement(fm), calendrier: fm.Calendrier || '' };
      (parId.get(id) || parId.set(id, []).get(id)).push(n);
    }
    this._indexNE = { le: Date.now(), parId };
    return parId;
  }

  // La note d'un événement (objet) : même instant, sinon même jour. Avec un
  // simple identifiant : sa première note.
  noteDeEvenement(x) {
    const objet = x && typeof x === 'object';
    const id = Ariane.idStableEvenement(objet ? x.id : x);
    if (!id) return null;
    const l = this._indexNotesEvenement().get(id) || [];
    if (!objet) return l.length ? l[0].f : null;
    const q = Ariane.quandEvenement(x);
    const n = l.find((c) => c.quand === q) || l.find((c) => c.quand.slice(0, 10) === q.slice(0, 10));
    return n ? n.f : null;
  }

  _cibleLien(lien, source) {
    return this.app.metadataCache.getFirstLinkpathDest(Ariane.cibleRessource(lien), source || '');
  }

  // Les tâches reliées à une note d'événement : [{ tache, lien }].
  tachesDeNoteEvenement(note) {
    const out = [];
    for (const t of this.tachesPourGantt()) {
      const lien = (t.evenements || []).find((l) => {
        const c = this._cibleLien(l, t.fichier.path);
        return c && c.path === note.path;
      });
      if (lien) out.push({ tache: t, lien });
    }
    return out;
  }

  tachesDeEvenement(e) {
    const note = this.noteDeEvenement(e);
    return note ? this.tachesDeNoteEvenement(note) : [];
  }

  // Préparer un événement : l'échéance devient le dernier des événements
  // qui la fixent déjà et de celui-ci.
  async _caleEcheanceTache(t, note, quand) {
    const jour = String(t.echeance || '').slice(0, 10);
    const quands = [quand];
    for (const l of t.evenements || []) {
      const n = this._cibleLien(l, t.fichier.path);
      if (!n || n.path === note.path) continue;
      const q = Ariane.quandDeNoteEvenement((this.app.metadataCache.getFileCache(n) || {}).frontmatter);
      if (q && q.slice(0, 10) === jour) quands.push(q);
    }
    const ech = Ariane.echeanceDesQuands(quands);
    await this.majTache(t.ref, { echeance: ech.echeance, heure: ech.heure || null, 'sans-echeance': false });
    return ech;
  }

  // Un événement déplacé n'entraîne que les tâches dont l'échéance était
  // calée sur lui : un compte rendu dû plus tard garde la sienne.
  async _suivreDateEvenement(note, quand, avant) {
    const ech = Ariane.echeanceDesQuands([quand]);
    for (const a of this.tachesDeNoteEvenement(note)) {
      const t = a.tache;
      if (String(t.echeance || '').slice(0, 10) !== avant.slice(0, 10)) continue;
      if (quand.slice(0, 10) === avant.slice(0, 10) && String(t.heure || '') !== avant.slice(11, 16)) continue;
      await this.majTache(t.ref, { echeance: ech.echeance, heure: ech.heure || null, 'sans-echeance': false });
    }
  }

  // Relie une tâche à un événement ; sa note est créée au besoin. `o.suite` :
  // la tâche lui fait suite, l'échéance ne bouge pas.
  async associerEvenementTache(ref, e, o) {
    const suite = !!(o && o.suite);
    const t = this.tachesPourGantt().find((x) => x.ref === ref);
    if (!t || !Ariane.quandEvenement(e)) return false;
    const note = await this.noteEvenementAJour(e);
    if (!note) return false;
    if (!(await this.lierTacheNoteEvenement(ref, note))) { new obsidian.Notice(tr('Cet événement est déjà associé à ') + ref + '.'); return false; }
    if (suite) {
      new obsidian.Notice(tr('Événement associé à ') + ref + tr(' : échéance inchangée.'));
      return true;
    }
    const ech = await this._caleEcheanceTache(t, note, Ariane.quandEvenement(e));
    const jour = new Date(ech.echeance + 'T12:00:00').toLocaleDateString('fr-FR',
      { weekday: 'long', day: 'numeric', month: 'long' });
    new obsidian.Notice(tr('Événement associé à ') + ref + tr(' : échéance le ') + jour
      + (ech.heure ? tr(' à ') + ech.heure : '') + '.');
    return true;
  }

  // Le lien d'une tâche vers une note d'événement ; l'échéance ne bouge pas.
  // Rend false s'il y était déjà.
  async lierTacheNoteEvenement(ref, note) {
    const t = this.tachesPourGantt().find((x) => x.ref === ref);
    if (!t || !note) return false;
    if (this._visePath(t.evenements, t.fichier.path, note.path)) return false;
    await this.majTache(ref, { evenements: Ariane.ressourcesAvec(t.evenements, this._lienVers(note, t.fichier.path)) });
    return true;
  }

  // Le rôle de la tâche, puis l'association : un événement commencé ne peut
  // qu'appeler une suite ; à venir, on demande. `apres` suit l'écriture.
  associerEvenementAvecRole(ref, e, apres) {
    const faire = (suite) => this.associerEvenementTache(ref, e, { suite })
      .then((r) => { if (apres) apres(r); return r; }).catch(() => false);
    if (Ariane.evenementPasse(e, new Date())) return faire(true);
    new ChoixListeModal(this.app, tr('Que fait cette tâche pour l’événement ?'), [
      { nom: tr('Préparer cet événement (l’échéance suit sa date)'), suite: false },
      { nom: tr('Faire suite à cet événement (échéance inchangée)'), suite: true },
    ], (it) => { if (it) faire(it.suite); }).open();
    return null;
  }

  // Retire un lien ; l'échéance ne change pas. Une propriété vidée disparaît.
  async dissocierEvenementTache(ref, lien) {
    const t = this.tachesPourGantt().find((x) => x.ref === ref);
    if (!t) return false;
    const reste = Ariane.ressourcesSans(t.evenements, lien);
    if (reste.length === (t.evenements || []).length) return false;
    const cle = this.cleT('evenements');
    this.marquerOrigineTache(t.fichier.path);
    await this.app.fileManager.processFrontMatter(t.fichier, (x) => {
      if (reste.length) x[cle] = reste; else delete x[cle];
      x.modifie = new Date().toISOString().slice(0, 10);
    });
    return true;
  }

  // ── Notes d'événement : actualisation depuis l'agenda ────────────────────
  //  L'agenda fait foi, mais on ne conclut jamais d'un silence : une lecture
  //  ratée, un calendrier masqué ou un événement hors de la fenêtre ne disent
  //  pas qu'il a disparu. Seule la relecture complète en juge, à deux reprises
  //  espacées, et rien n'est jamais supprimé. Téléphone : l'ordinateur s'en
  //  charge, pour ne pas croiser ses écritures dans iCloud.

  // Le plus ancien jour du coffre : réglage, sinon notes datées et fichiers.
  dateOrigineCoffre() {
    const r = String(this.settings.notesEvenementsDepuis || '').trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(r)) return r;
    let min = jourIsoDe(new Date());
    for (const f of this.app.vault.getMarkdownFiles()) {
      const m = /^[A-Z]{1,4}-(20\d{2})(\d{2})(\d{2})/.exec(f.basename);
      const j = m ? m[1] + '-' + m[2] + '-' + m[3] : (f.stat && f.stat.ctime ? jourIsoDe(new Date(f.stat.ctime)) : '');
      if (j && j < min) min = j;
    }
    return min;
  }

  _calendrierAvecNotes(e) {
    const cal = String(e.calendrier || '').trim().toLowerCase();
    return [].concat(this.settings.notesEvenementsCalendriers || [])
      .some((c) => String(c).trim().toLowerCase() === cal);
  }

  // Aligne les notes sur les événements lus dans `bornes` ({ debut, fin }, fin
  // comprise) et crée celles des événements à moins d'un an. `o.lecture` : lecture
  // complète et sûre, seule habilitée à constater une disparition.
  async synchroniserNotesEvenements(evenements, bornes, o) {
    const opt = o || {};
    if (surMobile() || this._syncNE || !(evenements || []).length) return { creees: 0, maj: 0 };
    this._syncNE = true;
    let creees = 0, maj = 0, renommees = 0;
    try {
      this._indexNE = null;
      const dansFenetre = [...this._indexNotesEvenement().values()].flat().filter((n) => {
        const j = n.quand.slice(0, 10);
        return j && j >= bornes.debut && j <= bornes.fin;
      });
      const { paires, restants } = Ariane.apparierNotesEvenements(dansFenetre, evenements);
      const absences = this._absencesNE || (this._absencesNE = new Map());
      let pas = 0;
      const souffler = async () => { pas += 1; if (pas % 25 === 0) await new Promise((r) => setTimeout(r, 0)); };
      for (const n of dansFenetre) {
        const e = paires.get(n.cle);
        if (e) {
          absences.delete(n.cle);
          await this.actualiserNoteEvenement(n.f, e);
          maj += 1;
          if (opt.lecture && Ariane.estAncienNomNoteEvenement(n.f.basename)) {
            await this._renommerNoteEvenement(n.f, e);
            renommees += 1;
          }
          await souffler();
        } else if (opt.lecture && Ariane.noteEvenementJugeable(n, bornes, opt.lecture)) {
          const depuis = absences.get(n.cle);
          if (!depuis) absences.set(n.cle, Date.now());
          else if (Date.now() - depuis >= 30 * 60000) {
            this.marquerEcriture(n.f.path);
            await this.app.fileManager.processFrontMatter(n.f, (x) => { x['Statut agenda'] = 'supprimé de Calendrier'; });
          }
        }
      }
      const origine = this.dateOrigineCoffre();
      const auj = jourIsoDe(new Date());
      for (const e of restants.sort((a, b) => String(a.debut).localeCompare(String(b.debut)))) {
        if (!this._calendrierAvecNotes(e) || !Ariane.evenementDansHorizon(e, origine, auj)) continue;
        if (this.noteDeEvenement(e) || await this._noteEvenementSurDisque(e)) continue;
        await this.noteEvenementAJour(e);
        creees += 1;
        await souffler();
      }
    } finally {
      this._syncNE = false;
      this._indexNE = null;
    }
    return { creees, maj, renommees };
  }

  // Relecture complète : de l'origine du coffre à un peu plus d'un an.
  async synchroniserToutesNotesEvenements() {
    if (surMobile() || !this.evenementsFond) return null;
    // Une passe de la vue calendrier peut être en cours : on attend sa fin.
    for (let i = 0; this._syncNE && i < 24; i += 1) await new Promise((r) => setTimeout(r, 5000));
    if (this._syncNE) return null;
    const debut = this.dateOrigineCoffre();
    const fin = Ariane.decalerJour(jourIsoDe(new Date()), 400);
    const evs = await this.evenementsFond(debut, fin);
    const lecture = this._fondLecture;
    if (!lecture || lecture.cle !== debut + '|' + fin || !lecture.ok) return null;
    const r = await this.synchroniserNotesEvenements(evs, { debut, fin: Ariane.decalerJour(fin, -1) }, { lecture });
    if (r.creees) new obsidian.Notice(r.creees + tr(' note(s) d’événement créée(s).'));
    if (r.renommees) new obsidian.Notice(r.renommees + tr(' note(s) d’événement renommée(s).'));
    return r;
  }

  async _choisirEvenement(titre, garder, surChoix) {
    const auj = jourIsoDe(new Date());
    let evs = [];
    try { evs = (await this.evenementsFond(Ariane.decalerJour(auj, -60), Ariane.decalerJour(auj, 61))) || []; } catch (e) { evs = []; }
    const items = evs.filter(garder).sort((a, b) => String(b.debut).localeCompare(String(a.debut)))
      .map((e) => ({ nom: Ariane.libelleEvenement(e) + (e.calendrier ? '  (' + e.calendrier + ')' : ''), e }));
    if (!items.length) { new obsidian.Notice(tr('Aucun événement lu dans l’agenda.')); return; }
    new ChoixListeModal(this.app, titre, items, (it) => { if (it) surChoix(it.e); }).open();
  }

  // Associer un événement à la tâche ouverte.
  async choisirEvenementPourTache(ref) {
    const liees = new Set(this.tachesPourGantt().filter((t) => t.ref === ref)
      .flatMap((t) => (t.evenements || []).map((l) => {
        const c = this._cibleLien(l, t.fichier.path);
        return c ? c.path : '';
      })));
    await this._choisirEvenement(tr('Événement à associer à ') + ref + '…', (e) => {
      const n = this.noteDeEvenement(e);
      return !n || !liees.has(n.path);
    }, (e) => this.associerEvenementAvecRole(ref, e));
  }

  choisirEvenementADissocier(ref) {
    const t = this.tachesPourGantt().find((x) => x.ref === ref);
    const liens = t ? (t.evenements || []) : [];
    if (!liens.length) { new obsidian.Notice(tr('Aucun événement associé à cette tâche.')); return; }
    new ChoixListeModal(this.app, tr('Événement à dissocier de ') + ref + '…',
      liens.map((l) => ({ nom: Ariane.cibleRessource(l), cle: l })), (it) => {
        if (it) this.dissocierEvenementTache(ref, it.cle).catch(() => {});
      }).open();
  }

  // Relier une note (un compte rendu…) à un événement.
  async lierNoteActiveAEvenement() {
    const f = this.app.workspace.getActiveFile();
    if (!f || f.extension !== 'md') { new obsidian.Notice(tr('Ouvrez la note à relier.')); return; }
    await this._choisirEvenement(tr('Événement de cette note…'), () => true, async (e) => {
      const note = await this.noteEvenementAJour(e);
      if (note) await this.relierNoteEvenement(f, note);
    });
  }

  // Le lien d'une note vers une note d'événement : la propriété
  // « Événement » de la note (la note d'événement le voit en rétrolien).
  async relierNoteEvenement(f, noteEv, o) {
    if (!f || !noteEv || noteEv.path === f.path) return false;
    const lien = this._lienVers(noteEv, f.path);
    this.marquerEcriture(f.path);
    await this.app.fileManager.processFrontMatter(f, (x) => { x['Événement'] = Ariane.ressourcesAvec(x['Événement'], lien); });
    if (!(o && o.muet)) new obsidian.Notice(tr('Note reliée à ') + noteEv.basename + '.');
    return true;
  }

  // ── Notes jointes à un événement ──
  //  Une seule fenêtre, depuis l'événement : ce qui y est joint, puis, par
  //  type de note (les familles de l'utilisateur, les tâches, le reste, les
  //  fichiers), de quoi en joindre d'autres. Une note jointe porte
  //  « Événement » ; une tâche, son lien d'événement, sans que son échéance
  //  bouge ; un fichier (Word, PowerPoint, PDF…) va dans les « Ressources »
  //  de la note d'événement.

  ouvrirNotesJointes(noteEv) {
    if (noteEv) new ModaleNotesEvenement(this, noteEv).open();
  }

  ouvrirNotesJointesActive() {
    const f = this.app.workspace.getActiveFile();
    const fm = f && (this.app.metadataCache.getFileCache(f) || {}).frontmatter;
    const ref = f ? this.refDeChemin(f.path) : '';
    if (ref) { this.ouvrirNotesJointesTache(ref); return; }
    if (!f || !Ariane.idEvenementDe(fm)) { new obsidian.Notice(tr('Ouvrez d’abord la note d’un événement ou d’une tâche.')); return; }
    this.ouvrirNotesJointes(f);
  }

  // La même fenêtre pour une tâche (depuis un de ses créneaux) : ce qu'on y
  // joint va dans ses « Ressources », et vaut donc pour tous ses créneaux.
  ouvrirNotesJointesTache(ref) {
    const f = ref ? this.fichierDeRef(ref) : null;
    if (f) new ModaleNotesEvenement(this, f, { tache: ref }).open();
  }

  // Les onglets : une famille par type de note, sauf celle des notes
  // d'événement ; celle du dossier des tâches devient l'onglet des tâches.
  static ongletsNotesJointes(familles, o) {
    const dans = (fam, d) => !!d && fam.dossiers.some((x) => x === d || d.startsWith(x + '/') || x.startsWith(d + '/'));
    const out = [];
    let taches = false;
    for (const fam of familles || []) {
      if (dans(fam, o.dossierNE)) continue;
      if (dans(fam, o.dossierT)) {
        if (o.taches && !taches) out.push({ id: 'taches', type: 'taches', nom: fam.nom || tr('Tâches'), icone: fam.icone || 'square-check', couleur: fam.couleur });
        taches = true;
        continue;
      }
      out.push({ id: 'famille:' + fam.nom, type: 'famille', nom: fam.nom, icone: fam.icone || 'file-text', couleur: fam.couleur, famille: fam });
    }
    if (o.taches && !taches) out.push({ id: 'taches', type: 'taches', nom: tr('Tâches'), icone: 'square-check', couleur: '' });
    out.push({ id: 'autres', type: 'autres', nom: tr('Autres notes'), icone: 'files', couleur: '' });
    out.push({ id: 'fichiers', type: 'fichiers', nom: tr('Fichiers'), icone: 'paperclip', couleur: '' });
    return out;
  }

  // L'icône d'un fichier qui n'est pas une note, d'après son extension.
  static iconeFichier(extension) {
    const x = String(extension || '').toLowerCase();
    if (/^(pptx?|key|odp)$/.test(x)) return 'presentation';
    if (/^(xlsx?|csv|numbers|ods)$/.test(x)) return 'sheet';
    if (/^(docx?|pages|odt|rtf|txt|pdf)$/.test(x)) return 'file-text';
    if (/^(png|jpe?g|gif|webp|svg|heic|bmp)$/.test(x)) return 'file-image';
    if (/^(mp3|m4a|wav|ogg|flac)$/.test(x)) return 'file-audio';
    if (/^(mp4|mov|webm|mkv)$/.test(x)) return 'file-video';
    if (/^(zip|rar|7z|gz)$/.test(x)) return 'file-archive';
    return 'file';
  }

  ongletsNotesJointes() {
    return Ariane.ongletsNotesJointes(this.familles(), {
      dossierT: this.dossierT, dossierNE: this.dossierNE, taches: !!this.module('taches') });
  }

  // Tous les mots de la recherche, sans accents ni casse.
  static correspondRecherche(texte, requete) {
    const n = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
    const t = n(texte);
    return n(requete).split(/\s+/).filter(Boolean).every((m) => t.includes(m));
  }

  _titreNote(f, fm) {
    const x = fm || {};
    return String(x.Titre || [].concat(x.aliases || [])[0] || '').trim() || f.basename;
  }

  _visePath(liens, source, chemin) {
    return [].concat(liens || []).some((l) => { const c = this._cibleLien(l, source); return c && c.path === chemin; });
  }

  // Ce qui est joint à la note d'événement : les notes dont « Événement » y
  // renvoie, et les tâches qui lui sont associées.
  notesJointesDe(noteEv) {
    const out = [];
    for (const f of this.app.vault.getMarkdownFiles()) {
      if (f.path === noteEv.path || this.refDeChemin(f.path)) continue;
      const fm = (this.app.metadataCache.getFileCache(f) || {}).frontmatter;
      if (!fm || !this._visePath(fm['Événement'], f.path, noteEv.path)) continue;
      const fam = this.familleDuChemin(f.path, f.basename);
      out.push({ type: 'note', f, titre: this._titreNote(f, fm), sous: fam ? fam.nom : '', icone: (fam && fam.icone) || 'file-text', couleur: fam ? fam.couleur : '' });
    }
    for (const a of this.tachesDeNoteEvenement(noteEv)) {
      out.push({ type: 'tache', f: a.tache.fichier, ref: a.tache.ref, lien: a.lien, titre: a.tache.intitule, sous: a.tache.ref, icone: 'square-check', couleur: '' });
    }
    const fmEv = (this.app.metadataCache.getFileCache(noteEv) || {}).frontmatter || {};
    for (const lien of [].concat(fmEv.Ressources || []).map(String).filter(Boolean)) {
      const f = this._cibleLien(lien, noteEv.path);
      if (!f || f.extension === 'md') continue;
      out.push({ type: 'fichier', f, lien, titre: f.name, sous: f.parent && f.parent.path !== '/' ? f.parent.path : '', icone: Ariane.iconeFichier(f.extension), couleur: '' });
    }
    return out;
  }

  // Ce qu'on peut joindre, onglet par onglet, les plus récemment modifiées
  // d'abord ; jamais ce qui est déjà joint.
  candidatsNotesJointes(noteEv, onglet, jointes) {
    const prises = new Set((jointes || []).map((j) => j.f && j.f.path));
    const recent = (a, b) => ((b.f.stat && b.f.stat.mtime) || 0) - ((a.f.stat && a.f.stat.mtime) || 0);
    if (onglet.type === 'fichiers') {
      return this.app.vault.getFiles()
        .filter((f) => f.extension && f.extension !== 'md' && !prises.has(f.path))
        .map((f) => ({ type: 'fichier', f, titre: f.name, sous: f.parent && f.parent.path !== '/' ? f.parent.path : '' }))
        .sort(recent);
    }
    if (onglet.type === 'taches') {
      return this.tachesPourGantt()
        .filter((t) => t.fichier && !prises.has(t.fichier.path) && t.statut !== 'terminée' && t.statut !== 'abandonnée')
        .map((t) => ({ type: 'tache', f: t.fichier, ref: t.ref, titre: t.intitule, sous: t.ref }))
        .sort(recent);
    }
    const out = [];
    for (const f of this.app.vault.getMarkdownFiles()) {
      if (f.path === noteEv.path || prises.has(f.path) || this.refDeChemin(f.path)) continue;
      const fm = (this.app.metadataCache.getFileCache(f) || {}).frontmatter;
      if (Ariane.idEvenementDe(fm)) continue;
      const fam = this.familleDuChemin(f.path, f.basename);
      if (onglet.type === 'famille' ? !fam || fam.nom !== onglet.famille.nom : !!fam) continue;
      const titre = this._titreNote(f, fm);
      const dossier = f.parent && f.parent.path && f.parent.path !== '/' ? f.parent.path : '';
      out.push({ type: 'note', f, titre, sous: [titre !== f.basename ? f.basename : '', onglet.type === 'autres' ? dossier : ''].filter(Boolean).join(', ') });
    }
    return out.sort(recent);
  }

  async joindreNoteEvenement(noteEv, it) {
    if (it.type === 'tache') return this.lierTacheNoteEvenement(it.ref, noteEv);
    if (it.type === 'fichier' || (it.f && it.f.extension !== 'md')) {
      this.marquerEcriture(noteEv.path);
      return this._ajouterRessourcesA(noteEv, 'Ressources', [it.f], (x) => x.Ressources, noteEv.basename);
    }
    return this.relierNoteEvenement(it.f, noteEv, { muet: true });
  }

  // Ce qu'on glisse dans la fenêtre : des notes ou des fichiers, du coffre ou
  // du Finder (copiés alors dans le dossier des pièces jointes).
  async joindreFichiersEvenement(noteEv, fichiers) {
    let n = 0;
    for (const f of fichiers || []) {
      if (!f || f.path === noteEv.path) continue;
      const ref = this.refDeChemin(f.path);
      await this.joindreNoteEvenement(noteEv, ref ? { type: 'tache', ref, f } : { type: f.extension === 'md' ? 'note' : 'fichier', f });
      n += 1;
    }
    return n;
  }

  async detacherNoteEvenement(noteEv, j) {
    if (j.type === 'tache') return this.dissocierEvenementTache(j.ref, j.lien);
    if (j.type === 'fichier') {
      this.marquerEcriture(noteEv.path);
      await this.app.fileManager.processFrontMatter(noteEv, (x) => {
        const reste = Ariane.ressourcesSans(x.Ressources, j.lien);
        if (reste.length) x.Ressources = reste; else x.Ressources = [];
      });
      return true;
    }
    this.marquerEcriture(j.f.path);
    await this.app.fileManager.processFrontMatter(j.f, (x) => {
      const reste = [].concat(x['Événement'] || []).map(String).filter((l) => {
        const c = this._cibleLien(l, j.f.path);
        return !(c && c.path === noteEv.path);
      });
      if (reste.length) x['Événement'] = reste; else delete x['Événement'];
    });
    return true;
  }

  // Ce qui est joint à une tâche : ses « Ressources », notes et fichiers.
  notesJointesTache(ref) {
    const note = this.fichierDeRef(ref);
    if (!note) return [];
    const fm = (this.app.metadataCache.getFileCache(note) || {}).frontmatter || {};
    const out = [];
    for (const lien of [].concat(this._lireT(fm, 'ressources') || []).map(String).filter(Boolean)) {
      const f = this._cibleLien(lien, note.path);
      if (!f || f.path === note.path) continue;
      if (f.extension !== 'md') {
        out.push({ type: 'fichier', f, lien, titre: f.name, sous: f.parent && f.parent.path !== '/' ? f.parent.path : '', icone: Ariane.iconeFichier(f.extension), couleur: '' });
        continue;
      }
      const fmN = (this.app.metadataCache.getFileCache(f) || {}).frontmatter;
      const r = this.refDeChemin(f.path);
      const fam = r ? null : this.familleDuChemin(f.path, f.basename);
      out.push({ type: 'note', f, lien, titre: this._titreNote(f, fmN), sous: r || (fam ? fam.nom : ''),
        icone: r ? 'square-check' : ((fam && fam.icone) || 'file-text'), couleur: fam ? fam.couleur : '' });
    }
    return out;
  }

  async joindreRessourceTache(ref, it) {
    return this.ajouterRessourcesTache(ref, [it.f]);
  }

  async detacherRessourceTache(ref, j) {
    const note = this.fichierDeRef(ref);
    if (!note) return false;
    const fm = (this.app.metadataCache.getFileCache(note) || {}).frontmatter || {};
    const reste = [].concat(this._lireT(fm, 'ressources') || []).map(String).filter((l) => {
      const c = this._cibleLien(l, note.path);
      const cible = j.f && j.f.path;
      return c && cible ? c.path !== cible : l !== j.lien;
    });
    await this.majTache(ref, { ressources: reste });
    return true;
  }


  // La note déjà écrite pour un événement Apple, s'il y en a une. Le dossier
  // des notes d'événements est regardé d'abord, mais pas seulement : une note
  // déplacée à la main doit rester retrouvable.
  // Le jalon déjà créé pour un événement Apple, s'il y en a un.
  jalonDeEvenement(id) {
    const cle = String(id || '').trim();
    if (!cle || !this.tachesPourGantt) return null;
    for (const t of this.tachesPourGantt()) {
      if (!t.fichier) continue;
      const fm = (this.app.metadataCache.getFileCache(t.fichier) || {}).frontmatter;
      if (Ariane.idEvenementDe(fm) === cle) return t;
    }
    return null;
  }

  // Crée une note libre associée à un événement Apple Calendrier (clic droit
  // sur un événement de la vue calendrier, pas un créneau de tâche). Dossier
  // dédié, séparé de celui des tâches — voir Ariane.corpsNouvelleNoteEvenement.
  async creerNoteEvenement(champs) {
    const dossier = this.dossierNE;
    await this.assurerDossier(dossier);
    const base = (champs && champs.nom) || Ariane.nomNoteEvenement({ debut: Ariane.isoLocalMinute(Date.now()) }, this.settings.noteEvenementFormat);
    let ref = base;
    let n = 1;
    while (this.app.vault.getAbstractFileByPath(dossier + '/' + ref + '.md')) {
      n += 1;
      ref = base + '-' + n;
    }
    const chemin = dossier + '/' + ref + '.md';
    await this.ecrire(chemin, Ariane.corpsNouvelleNoteEvenement(champs));
    return chemin;
  }

  //#endregion Ariane · notes d'événements
};
