
// ── avecJournalTaches ─────────────────────────────────────────────────────
// Domaine : journal des tâches et tableau de bord de l'organisation. Chaque
// changement d'une tâche est noté ; le bloc « ariane-organisation » et les
// propositions de réorganisation s'en nourrissent. Détaché de avecTaches
// (11k) le 2026-11-28, tel quel.
const avecJournalTaches = (Base) => class extends Base {
  //#region Ariane · journal des tâches
  // ── journal des tâches ───────────────────────────────────────────────────
  //  Spec 2026-09-29, lot 1. Chaque changement d'une tâche (champ suivi,
  //  créneau ajouté ou retiré, création, suppression) est noté, avec son
  //  origine, dans un fichier caché du greffon : une ligne JSON par changement,
  //  jamais réécrite. Sans lui, impossible de dire qu'une échéance a été
  //  repoussée trois fois : les notes ne gardent que la dernière valeur.
  //  L'historique commence à la mise en service ; le passé ne se reconstitue
  //  pas.

  get cheminJournalTaches() {
    const dossier = (this.manifest && this.manifest.dir) || '.obsidian/plugins/obsidian-ariane';
    return dossier + '/journal-taches.jsonl';
  }

  // Une écriture d'Ariane sur une tâche (majTache, créneaux…). Marqueur à
  // part de marquerEcriture : celui-là fait taire les synchronisations Rappels
  // et Agenda, et les gestes des vues doivent justement les déclencher.
  // `origine` : 'ariane' par défaut, 'claude' pour une proposition acceptée.
  marquerOrigineTache(chemin, origine) {
    if (!this._originesTaches) this._originesTaches = new Map();
    // Une origine précise (« claude ») n'est pas écrasée par l'origine par
    // défaut que majTache pose à chaque écriture, le temps de la fenêtre.
    const deja = this._originesTaches.get(chemin);
    if (!origine && deja && deja.origine !== 'ariane' && Date.now() - deja.le < 4000) return;
    this._originesTaches.set(chemin, { origine: origine || 'ariane', le: Date.now() });
  }

  _origineTache(chemin) {
    const m = this._originesTaches && this._originesTaches.get(chemin);
    if (m && Date.now() - m.le < 4000) return m.origine;
    return this.ecritePlugin(chemin) ? 'ariane' : 'externe';
  }

  // Branché au démarrage : un instantané de chaque tâche, puis une écoute qui
  // compare chaque nouvelle version à l'instantané.
  demarrerJournalTaches() {
    this._instantanesTaches = new Map();
    this._journalPret = false;
    this._journalTampon = [];
    const photographier = () => {
      for (const t of this.tachesPourGantt()) {
        if (t.fichier) this._instantanesTaches.set(t.fichier.path, Ariane.instantaneTache(t));
      }
      this._journalPret = true;
    };
    // Une seule passe, quand le cache des métadonnées est prêt : avant, les
    // tâches ne sont pas toutes lues, et chacune passerait pour une création.
    this.app.workspace.onLayoutReady(() => {
      const cache = this.app.metadataCache;
      if (cache.resolved) { photographier(); return; }
      const ref = cache.on('resolved', () => { cache.offref(ref); photographier(); });
      this.registerEvent(ref);
    });
    this.registerEvent(this.app.metadataCache.on('changed', (fichier) => {
      if (!this._journalPret || !this.refDeChemin(fichier.path)) return;
      const t = this.tachesPourGantt().find((x) => x.fichier && x.fichier.path === fichier.path);
      if (!t) return;
      const apres = Ariane.instantaneTache(t);
      const avant = this._instantanesTaches.get(fichier.path);
      this._instantanesTaches.set(fichier.path, apres);
      const origine = this._origineTache(fichier.path);
      if (!avant) {
        this._journalNoter(t.ref, [{ champ: 'creation', avant: '', apres: apres.intitule }], origine);
        return;
      }
      const diff = Ariane.differencesTache(avant, apres);
      if (diff.length) this._journalNoter(t.ref, diff, origine);
    }));
    this.registerEvent(this.app.vault.on('delete', (f) => {
      if (!this._journalPret || !f || !this._instantanesTaches.has(f.path)) return;
      const av = this._instantanesTaches.get(f.path);
      this._instantanesTaches.delete(f.path);
      const ref = this.refDeChemin(f.path) || String(f.path).split('/').pop().replace(/\.md$/, '');
      this._journalNoter(ref, [{ champ: 'suppression', avant: av.intitule, apres: '' }],
        this._origineTache(f.path));
    }));
    this.registerEvent(this.app.vault.on('rename', (f, ancien) => {
      if (!this._instantanesTaches || !this._instantanesTaches.has(ancien)) return;
      this._instantanesTaches.set(f.path, this._instantanesTaches.get(ancien));
      this._instantanesTaches.delete(ancien);
    }));
  }

  _journalNoter(ref, changements, origine) {
    const d = new Date();
    const p2 = (n) => String(n).padStart(2, '0');
    const le = jourIsoDe(d) + 'T' + p2(d.getHours()) + ':' + p2(d.getMinutes());
    for (const c of changements) {
      this._journalTampon.push({ le, ref, champ: c.champ, avant: c.avant, apres: c.apres, origine });
    }
    // Groupé : une rafale d'écritures (un geste qui touche plusieurs champs,
    // une synchronisation) ne fait qu'un ajout au fichier.
    this.antirebond('journal-taches', () => this._viderJournalTaches(), 2000);
  }

  // Les modifications rejoignent le fichier de leur jour (voir avecDonneesJour).
  async _viderJournalTaches() {
    if (!this._journalTampon || !this._journalTampon.length) return;
    const lot = this._journalTampon.splice(0);
    try {
      for (const e of lot) {
        await this.ajouterDonneeJour(String(e.le).slice(0, 10), 'taches', e);
        if (this._journalTachesLu) this._journalTachesLu.push(e);
      }
    } catch (e) {
      console.error('[Ariane] journal des tâches :', e);
    }
  }

  // Tout le journal, tampon pas encore écrit compris. Lu une fois dans les
  // fichiers du jour, puis tenu en mémoire.
  async lireJournalTaches() {
    if (!this._journalTachesLu) {
      this._journalTachesLu = (await this.listesDepuis('taches', '')).filter((x) => x && x.ref);
    }
    return this._journalTachesLu.concat(this._journalTampon || []);
  }

  // Minutes passées par note depuis `seuil` (jour ISO), d'après le relevé du
  // compteur de temps (settings.tempsHistorique : jour → chemin → secondes).
  _tempsDepuis(seuil) {
    const out = new Map();
    const h = this.settings.tempsHistorique || {};
    for (const jour of Object.keys(h)) {
      if (jour < seuil) continue;
      for (const [chemin, sec] of Object.entries(h[jour] || {})) {
        out.set(chemin, (out.get(chemin) || 0) + (Number(sec) || 0) / 60);
      }
    }
    return out;
  }

  // Les notes que désigne une tâche (livrable, fichier, source) : le travail
  // se fait souvent là, pas dans la note de la tâche.
  _cheminsLiesTache(t) {
    const out = [];
    if (!t || !t.fichier) return out;
    // Lus dans les propriétés : dans l'objet tâche, `fichier` est la note
    // elle-même et masque la propriété « fichier » de la tâche.
    const fm = (this.app.metadataCache.getFileCache(t.fichier) || {}).frontmatter || {};
    for (const v of [this._lireT(fm, 'livrable'), this._lireT(fm, 'fichier'), this._lireT(fm, 'source'), this._lireT(fm, 'ressources')]) {
      for (const brut of [].concat(v || [])) {
        const lien = String(brut || '').trim().replace(/^!?\[\[/, '').replace(/\]\]$/, '')
          .split('|')[0].split('#')[0].trim();
        if (!lien) continue;
        const cible = this.app.metadataCache.getFirstLinkpathDest(lien, t.fichier.path);
        if (cible && !out.includes(cible.path)) out.push(cible.path);
      }
    }
    return out;
  }

  // L'analyse de toutes les tâches, prête pour le tableau de bord et pour
  // les outils de Claude : { tache, tempsRecentMin, analyse } par tâche.
  async analyseTaches(aujourdhui) {
    const auj = aujourdhui || jourIsoDe(new Date());
    const semaines = Number(this.settings.tachesSemainesAbandon) > 0
      ? Number(this.settings.tachesSemainesAbandon) : 4;
    const taches = this.tachesPourGantt();
    const journal = await this.lireJournalTaches();
    const parRef = new Map();
    for (const e of journal) {
      if (!parRef.has(e.ref)) parRef.set(e.ref, []);
      parRef.get(e.ref).push(e);
    }
    const fini = (t) => t.statut === 'terminée' || t.statut === 'abandonnée';
    const bloquees = new Map();
    const filles = new Map();
    for (const t of taches) {
      if (fini(t)) continue;
      for (const b of (t.bloquePar || [])) {
        const r = Ariane.refDeLien(b);
        if (r) bloquees.set(r, (bloquees.get(r) || 0) + 1);
      }
      const p = Ariane.refDeLien(t.parent || '');
      if (p) filles.set(p, (filles.get(p) || 0) + 1);
    }
    const temps = this._tempsDepuis(Ariane.decalerJour(auj, -7 * semaines));
    return taches.map((t) => {
      const fm = (t.fichier && (this.app.metadataCache.getFileCache(t.fichier) || {}).frontmatter) || {};
      const x = Object.assign({}, t, { cree: fm.cree ? String(fm.cree).slice(0, 10) : '' });
      const chemins = [t.fichier && t.fichier.path].concat(this._cheminsLiesTache(t)).filter(Boolean);
      // Le temps passé hors d'Obsidian et rattaché à la tâche compte aussi.
      const seuil = Ariane.decalerJour(auj, -7 * semaines);
      const reel = (t.tempsReel || []).filter((r) => r.debut.slice(0, 10) >= seuil)
        .reduce((s, r) => s + r.min, 0);
      const tempsRecentMin = Math.round(chemins.reduce((s, c) => s + (temps.get(c) || 0), 0) + reel);
      return {
        tache: t,
        tempsRecentMin,
        analyse: Ariane.analyseTache(x, {
          aujourdhui: auj, journal: parRef.get(t.ref) || [], semainesAbandon: semaines,
          bloquees: bloquees.get(t.ref) || 0, filles: filles.get(t.ref) || 0, tempsRecentMin,
        }),
      };
    });
  }

  // Tout ce qu'affiche le tableau de bord (Ariane.tableauOrganisation) :
  // l'analyse de chaque tâche, complétée du temps passé cette semaine (sa
  // note et ses notes liées) et de sa date de fin, le journal, et les
  // événements Apple de la semaine (vides hors Mac ou agenda coupé).
  async donneesOrganisation() {
    const auj = jourIsoDe(new Date());
    const { lundi } = Ariane.grilleSemaine(auj);
    const analyses = await this.analyseTaches(auj);
    const journal = await this.lireJournalTaches();
    const temps = this._tempsDepuis(lundi);
    const entrees = analyses.map((x) => {
      const t = x.tache;
      const fm = (t.fichier && (this.app.metadataCache.getFileCache(t.fichier) || {}).frontmatter) || {};
      const chemins = [t.fichier && t.fichier.path].concat(this._cheminsLiesTache(t)).filter(Boolean);
      return Object.assign({}, x, {
        tempsSemaineMin: chemins.reduce((s, c) => s + (temps.get(c) || 0), 0)
          + (t.tempsReel || []).filter((r) => r.debut.slice(0, 10) >= lundi).reduce((s, r) => s + r.min, 0),
        termineLe: Ariane.jourValide(this._lireT(fm, 'termine-le')) || '',
      });
    });
    let evenements = [];
    try { evenements = (await this.evenementsFond(lundi, Ariane.decalerJour(lundi, 7))) || []; } catch (e) { evenements = []; }
    // Le travail réel (dans Obsidian et hors d'Obsidian), s'il est relevé.
    let reel = null;
    try { reel = this.donneesTempsReel ? await this.donneesTempsReel(lundi, auj) : null; } catch (e) { reel = null; }
    const d = new Date();
    const s = this.settings;
    const maintenant = String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
    const tab = Ariane.tableauOrganisation(entrees, {
      aujourdhui: auj, journal, evenements, maintenant,
      heureDebut: s.organisationHeureDebut || '09:00',
      heureFin: s.organisationHeureFin || '18:00',
      weekend: s.organisationWeekend === true,
      pauseDebut: s.organisationPauseDebut || '',
      pauseFin: s.organisationPauseFin || '',
    });
    // Les propositions de répartition en attente, sans celles devenues
    // caduques (heure passée, place prise, tâche finie) : retirées pour de bon.
    const actives = analyses.filter((x) => x.tache.statut !== 'terminée' && x.tache.statut !== 'abandonnée')
      .map((x) => x.tache.ref);
    const n = Ariane.nettoyerPropositions(s.organisationPropositions, tab.grille, auj + 'T' + maintenant, actives);
    if (n.retirees.length) {
      s.organisationPropositions = n.gardees;
      await this.saveSettings();
    }
    tab.propositions = n.gardees;
    tab.reel = reel;
    return tab;
  }

  // Répartir la semaine (spec : conversation du 2026-09-29) : l'IA estime les
  // tâches candidates, Ariane place leurs créneaux dans les plages libres par
  // des règles fixes (Ariane.placerRepartition), et la proposition passe par
  // la même fenêtre de validation que celles de Claude.
  async repartirSemaineIA() {
    const s = this.settings;
    const d = await this.donneesOrganisation();
    const auj = d.aujourdhuiISO;
    if (!d.tempsLibre.minutes) {
      new obsidian.Notice(tr('Plus de temps libre cette semaine : rien à répartir.'));
      return;
    }
    const candidats = Ariane.candidatsRepartition(await this.analyseTaches(auj), auj, 30);
    if (!candidats.length) { new obsidian.Notice(tr('Aucune tâche à répartir.')); return; }
    const prompt = Ariane.promptRepartition(candidats, d.tempsLibre, auj, this.famillesIA());
    const avis = new obsidian.Notice(tr('Répartition : l’IA estime vos tâches (') + candidats.length + ')…', 0);
    // L'IA choisie pour la répartition (Claude Sonnet jusqu'à la 3.3), avec
    // quatre minutes pour répondre.
    let brut;
    this._diagIA = '';
    try {
      brut = await this.genererPour('taches-repartir', prompt, 6000, { delai: 240000 });
    } finally { avis.hide(); }
    if (!brut) {
      new obsidian.Notice(tr('L’IA n’a pas répondu : ') + (this._diagIA || tr('raison inconnue')), 10000);
      return;
    }
    const reponse = Ariane.extraireJson(brut);
    if (!reponse) {
      new obsidian.Notice(tr('Réponse de Claude illisible (JSON attendu).'), 8000);
      return;
    }
    const estimations = Ariane.lireEstimations(reponse, candidats);
    if (!estimations.length) { new obsidian.Notice(tr('L’IA n’a rendu aucune estimation exploitable.')); return; }
    const dejaParJour = {};
    for (const j of d.semaine) dejaParJour[j.jour] = j.minutesPlanifiees;
    const r = Ariane.placerRepartition(estimations, {
      jours: d.tempsLibre.jours, dejaParJour, candidats, heureDebut: d.tempsLibre.heureDebut,
      maxJourMin: Math.round((Number(s.organisationMaxJourH) || 6) * 60),
      reserve: (Number.isFinite(Number(s.organisationReserve)) ? Number(s.organisationReserve) : 20) / 100,
    });
    if (!r.placements.length) {
      new obsidian.Notice(tr('Rien à placer : aucune tâche ne demande de temps cette semaine, ou aucune plage ne convient.'), 8000);
      return;
    }
    const h = (m) => dureeLisible(m);
    const titres = new Map(candidats.map((c) => [c.ref, c.intitule]));
    let motif = tr('Répartition proposée pour la semaine : ') + h(r.placeMin) + tr(' de travail sur ')
      + h(d.tempsLibre.minutes) + tr(' libres, une part gardée en réserve.');
    if (r.nonPlaces.length) {
      motif += ' ' + tr('Sans place cette semaine : ') + r.nonPlaces
        .map((x) => (titres.get(x.ref) || x.ref) + ' (' + h(x.manqueMin) + ')').join(', ') + '.';
    }
    // Les créneaux proposés vont sur le pseudo-calendrier du tableau de bord,
    // où Monsieur les valide un par un, les déplace ou les écarte. Une
    // nouvelle répartition remplace les propositions encore en attente.
    const est = new Map(estimations.map((e) => [e.ref, e]));
    s.organisationPropositions = r.placements.map((p, i) => ({
      id: Date.now().toString(36) + '-' + i,
      ref: p.ref,
      intitule: titres.get(p.ref) || p.ref,
      debut: p.debut,
      fin: p.fin,
      taille: (est.get(p.ref) || {}).taille || '',
      raison: (est.get(p.ref) || {}).raison || '',
    }));
    await this.saveSettings();
    new obsidian.Notice(motif + ' ' + tr('À valider sur le calendrier du tableau de bord.'), 12000);
    if (!this._blocsOrganisation || !this._blocsOrganisation.size) await this.ouvrirGestionOrganisation();
    else this.rafraichirOrganisation();
  }

  // Les tableaux de bord ouverts se redessinent (propositions changées).
  rafraichirOrganisation() {
    for (const b of Array.from(this._blocsOrganisation || [])) {
      try { b.rendre(); } catch (e) { /* bloc fermé */ }
    }
  }

  // Valide des créneaux proposés : ils s'écrivent dans leur tâche, au jour et
  // à l'heure où ils sont sur le pseudo-calendrier, et quittent la liste.
  // Annulables d'un coup (lien « Annuler », commande « Claude : annuler… »).
  async validerPropositionsOrganisation(ids) {
    const liste = Array.isArray(this.settings.organisationPropositions) ? this.settings.organisationPropositions : [];
    const choisies = liste.filter((p) => ids.includes(p.id));
    const inverse = [];
    for (const p of choisies) {
      const f = this.fichierDeRef(p.ref);
      if (!f) continue;
      this.marquerOrigineTache(f.path, 'ia');
      const ok = await this.majCreneau(p.ref, { avant: '', debut: p.debut, fin: p.fin });
      if (ok !== false) inverse.push({ genre: 'creneau-', ref: p.ref, brut: Ariane.formatCreneau(p.debut, p.fin) });
    }
    this.settings.organisationPropositions = liste.filter((p) => !ids.includes(p.id));
    await this.saveSettings();
    if (inverse.length && this.pont) {
      this.pont.derniereProposition = { inverse, le: Date.now() };
      this.pont._annoncerAnnulation(inverse.length, tr('Répartition : '));
    }
    this.rafraichirOrganisation();
    return inverse.length;
  }

  async ecarterPropositionsOrganisation(ids) {
    const liste = Array.isArray(this.settings.organisationPropositions) ? this.settings.organisationPropositions : [];
    this.settings.organisationPropositions = liste.filter((p) => !ids.includes(p.id));
    await this.saveSettings();
    this.rafraichirOrganisation();
  }

  // Un créneau proposé, déplacé ou étiré à la souris : sa nouvelle place est
  // retenue (sans redessiner : le geste l'a déjà posée à l'écran).
  async deplacerPropositionOrganisation(id, debut, fin) {
    const p = (this.settings.organisationPropositions || []).find((x) => x.id === id);
    if (!p) return;
    p.debut = debut;
    p.fin = fin;
    await this.saveSettings();
  }

  // La note « Gestion de l'organisation » : créée au besoin dans le dossier
  // de cadrage (« 00 - Cadrage », à sa renumérotation près), puis ouverte.
  async ouvrirGestionOrganisation() {
    const dossiers = this.app.vault.getAllLoadedFiles()
      .filter((f) => f && f.children && typeof f.path === 'string').map((f) => f.path);
    const cadrage = dossiers.includes('00 - Cadrage') ? '00 - Cadrage'
      : (Ariane.dossierEquivalent('00 - Cadrage', dossiers) || '');
    const chemin = (cadrage ? cadrage + '/' : '') + "Gestion de l'organisation.md";
    let f = this.app.vault.getAbstractFileByPath(chemin);
    if (!f) {
      f = await this.app.vault.create(chemin, [
        "# Gestion de l'organisation", '',
        '```ariane-organisation', '```', '',
      ].join('\n'));
    }
    await this.app.workspace.getLeaf(false).openFile(f);
    return f;
  }

  //#endregion Ariane · journal des tâches
};
