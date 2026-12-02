
// ── avecSynchroAgendas ──────────────────────────────────────────────────────
// Domaine : synchronisation des tâches et de l'agenda. Apple Rappels et
// Calendrier (JXA, AppleScript), agendas iCal de fond, Google Agenda et
// Google Tasks, Microsoft To Do : pousser, relever, diagnostiquer, nettoyer.
// Détaché de avecTaches (11k) le 2026-11-28, tel quel.
const avecSynchroAgendas = (Base) => class extends Base {
  //#region Ariane · synchronisation des agendas
  // Nom de liste Apple Rappels pour une tâche : celle de sa famille, sinon la
  // liste par défaut des réglages.
  listeRappelsDe(familleId) {
    const f = this.familleDe(familleId);
    return String((f && f.listeRappels) || this.settings.listeRappelsDefaut || '').trim();
  }

  // Toutes les listes Apple Rappels surveillées (familles + défaut).
  _listesSurveillees() {
    const s = new Set();
    for (const f of (Array.isArray(this.settings.famillesTaches) ? this.settings.famillesTaches : [])) {
      if (f && f.id) { const l = this.listeRappelsDe(f.id); if (l) s.add(l); }
    }
    const d = String(this.settings.listeRappelsDefaut || '').trim();
    if (d) s.add(d);
    return [...s];
  }

  // Famille dont la liste Apple Rappels correspond à `nom` (sinon défaut).
  _familleParListe(nom) {
    const n = String(nom || '').trim().toLowerCase();
    for (const f of (Array.isArray(this.settings.famillesTaches) ? this.settings.famillesTaches : [])) {
      if (f && f.id && String(this.listeRappelsDe(f.id)).trim().toLowerCase() === n) return f.id;
    }
    return this.settings.familleTacheDefaut || 'action';
  }

  // Nom du calendrier Apple pour une tâche : celui de sa famille, sinon le
  // calendrier par défaut des réglages. Miroir de listeRappelsDe.
  agendaCalendrierDe(familleId) {
    const f = this.familleDe(familleId);
    return String((f && f.agendaCalendrier) || this.settings.agendaCalendrierDefaut || '').trim();
  }

  // Calendriers Apple liés à la synchro (cibles de push, suivis à la relève) :
  // union des calendriers de familles + le calendrier par défaut.
  _agendasSurveilles() {
    const s = new Set();
    for (const f of (Array.isArray(this.settings.famillesTaches) ? this.settings.famillesTaches : [])) {
      if (f && f.id) { const c = this.agendaCalendrierDe(f.id); if (c) s.add(c); }
    }
    const d = String(this.settings.agendaCalendrierDefaut || '').trim();
    if (d) s.add(d);
    return [...s];
  }

  // Calendriers affichés en fond de la vue calendrier : ceux de la synchro, plus
  // ceux cochés dans « Calendriers à afficher » (lecture seule, Apple → Obsidian,
  // jamais poussés ni relevés).
  _agendasCoches() {
    const brut = this.settings.agendaCalendriersAffiches;
    return Array.isArray(brut)
      ? brut.map((n) => String(n).trim()).filter(Boolean)
      : String(brut || '').split(',').map((n) => n.trim()).filter(Boolean);
  }

  // Calendriers affichés en fond = UNIQUEMENT ceux cochés dans « Calendriers à
  // afficher ». Les calendriers de famille sont des cibles d'écriture pour les
  // créneaux : on n'en relit pas les événements (le créneau les représente déjà
  // — les relire créait des doublons).
  _agendasAffiches() {
    return this._agendasCoches().filter((n) => !this._agendasSurveilles()
      .some((c) => c.toLowerCase() === n.toLowerCase()));
  }

  _osascriptJXA(script, ms) {
    // AppleScript n'existe que sur Mac : ailleurs, la même réponse qu'un échec.
    if (process.platform !== 'darwin') return Promise.resolve(null);
    return new Promise((res) => {
      require('child_process').execFile('osascript', ['-l', 'JavaScript', '-e', script],
        { timeout: ms || 60000, maxBuffer: 16 << 20 },
        (err, out, errOut) => {
          if (err) {
            console.warn('[Ariane] osascript a échoué :', err.code, err.killed ? '(timeout)' : '',
              String(errOut || '').trim());
          }
          res(err ? null : String(out == null ? '' : out));
        });
    });
  }

  // Charge (et met en cache) les noms de listes Apple Rappels connus de l'API.
  async chargerListesRappels() {
    if (!obsidian.Platform.isMacOS) { this._listesRappels = []; return []; }
    const s = await this._osascriptJXA(Ariane.genererJXAListes(), 30000);
    this._listesRappels = (s == null ? [] : s.split('\n').map((x) => x.trim()).filter(Boolean));
    return this._listesRappels;
  }

  // Noms des calendriers Apple (entité événements) connus de l'API, mis en cache
  // pour alimenter la liste à cocher des réglages. Garde de 30 s. Mémorise aussi
  // le statut d'accès Calendriers (this._agendaStatut : 3 = OK, 2 = refusé, …).
  async chargerAgendas() {
    if (!obsidian.Platform.isMacOS) { this._agendas = []; this._agendaStatut = -1; return []; }
    if (this._agendasChargeLe && Date.now() - this._agendasChargeLe < 30000) return this._agendas || [];
    const s = await this._osascriptJXA(Ariane.genererJXAAgendas(), 30000);
    let d = null;
    try { d = s ? JSON.parse(s) : null; } catch (e) { d = null; }
    this._agendaStatut = d ? Number(d.statut) : (s == null ? -2 : -1);
    this._agendas = (d && Array.isArray(d.calendriers)) ? d.calendriers.filter(Boolean) : [];
    this._agendasChargeLe = Date.now();
    if (this._agendaStatut === 2 || this._agendaStatut === 1) this._avertirAccesAgenda();
    if (this._agendaStatut === 3) {
      try { await this.chargerCouleursAgendas(); } catch (e) { /* couleurs plus tard */ }
    }
    return this._agendas;
  }

  // Couleurs des calendriers, par AppleScript (en JXA, les lire fait planter
  // osascript). Peut demander une première fois l'accès « Automatisation » à
  // Calendrier. Un échec ne se retient PAS : un Calendrier lent à s'ouvrir au
  // démarrage d'Obsidian laissait une réponse vide en mémoire, et tous les
  // événements restaient gris jusqu'au redémarrage. On réessaie donc, au plus
  // toutes les deux minutes ; dès que les couleurs arrivent, les vues
  // calendrier ouvertes se redessinent.
  async chargerCouleursAgendas(force) {
    if (!force && this._couleursEssaiLe && Date.now() - this._couleursEssaiLe < 120000) return false;
    this._couleursEssaiLe = Date.now();
    const cs = await this._osascriptAS(Ariane.genererASCouleursAgendas(), 45000);
    const c = Ariane.parseCouleursAgendas(cs);
    if (!Object.keys(c).length) {
      console.warn('[Ariane] Couleurs des calendriers Apple illisibles ('
        + (cs == null ? 'osascript a échoué' : 'réponse vide') + ') : nouvel essai dans deux minutes.');
      return false;
    }
    const avant = JSON.stringify(this._agendaCouleurs || {});
    this._agendaCouleurs = c;
    if (JSON.stringify(c) !== avant) this._rafraichirFond();
    return true;
  }

  _osascriptAS(script, ms) {
    // AppleScript n'existe que sur Mac : ailleurs, la même réponse qu'un échec.
    if (process.platform !== 'darwin') return Promise.resolve(null);
    return new Promise((res) => {
      require('child_process').execFile('osascript', ['-e', script],
        { timeout: ms || 30000, maxBuffer: 1 << 20 },
        (err, out, errOut) => {
          if (err) {
            console.warn('[Ariane] AppleScript a échoué :', err.code, err.killed ? '(timeout)' : '',
              String(errOut || '').trim());
          }
          res(err ? null : String(out == null ? '' : out));
        });
    });
  }

  // Statut d'accès Calendriers : chaîne lisible pour un message.
  _libelleStatutAgenda(st) {
    return ({ 3: 'accès complet', 4: 'écriture seule (lecture refusée)',
      2: 'refusé', 1: 'restreint', 0: 'non demandé', '-1': 'erreur',
      '-2': 'osascript indisponible' })[st] || ('statut ' + st);
  }

  _avertirAccesAgenda() {
    const st = this._agendaStatut;
    if (this._accesAgendaAverti === st) return;
    this._accesAgendaAverti = st;
    new obsidian.Notice(tr('Apple Agenda : ') + this._libelleStatutAgenda(st) + '. '
      + tr("Autorisez « Calendriers » pour Obsidian dans Réglages système → Confidentialité et sécurité."), 8000);
  }

  // Événements réels des calendriers surveillés, pour l'affichage en fond de la
  // vue calendrier. Cache mémoire 60 s, clé sur la fenêtre demandée. Exclut les
  // événements déjà représentés par un créneau (leur id figure dans un
  // agenda-id de tâche) pour ne pas les afficher deux fois.
  // La source des événements de fond, l'une ou l'autre : Apple Agenda (Mac,
  // synchronisé avec les créneaux) ou Google Agenda par ses adresses iCal
  // (tout système, en lecture seule). Sans choix : Apple sur Mac, Google
  // ailleurs.
  sourceAgenda() {
    const s = this.settings.agendaSource;
    // Apple Calendrier hors du Mac (réglage venu d'un Mac, coffre partagé) :
    // les agendas iCal en tiennent lieu, comme pour les rappels.
    if (s === 'apple') return obsidian.Platform.isMacOS ? 'apple' : 'google';
    if (s === 'google' || s === 'google-sync') return s;
    return obsidian.Platform.isMacOS ? 'apple' : 'google';
  }

  // Le texte iCal d'une adresse (« webcal:// » accepté), gardé cinq minutes.
  // En cas d'échec, la dernière version lue, et l'erreur dans _icsErreur.
  async lireIcsDistant(url, forcer) {
    const u = String(url || '').trim().replace(/^webcal:\/\//i, 'https://');
    if (!u) return '';
    this._icsCache = this._icsCache || new Map();
    const c = this._icsCache.get(u);
    if (!forcer && c && Date.now() - c.le < 5 * 60000) return c.texte;
    try {
      const rep = await obsidian.requestUrl({ url: u, method: 'GET', throw: false });
      const texte = rep && rep.status >= 200 && rep.status < 300 ? String(rep.text || '') : '';
      if (/BEGIN:VCALENDAR/.test(texte)) {
        this._icsCache.set(u, { le: Date.now(), texte });
        this._icsErreur = '';
        return texte;
      }
      this._icsErreur = rep ? 'HTTP ' + rep.status : tr('pas de réponse');
    } catch (e) {
      this._icsErreur = (e && e.message) || String(e);
    }
    return c ? c.texte : '';
  }

  // Les événements des agendas iCal réglés, entre deux jours.
  async evenementsFondIcs(debutISO, finISO) {
    const cals = (this.settings.agendasIcs || []).filter((x) => x && x.actif !== false && String(x.url || '').trim());
    if (!cals.length) return [];
    const cle = 'ics|' + String(debutISO) + '|' + String(finISO);
    const c = this._fondCache;
    if (c && c.cle === cle && Date.now() - c.le < 60000) { this._fondLecture = c.lecture; return c.data; }
    // Ceux que la synchronisation Google a créés représentent des créneaux,
    // déjà dessinés : on ne les montre pas deux fois (identifiant connu, ou
    // référence d'une tâche entre crochets dans le titre).
    const connus = new Set();
    const refs = new Set();
    for (const t of this.tachesPourGantt()) {
      refs.add(t.ref);
      const fm = (this.app.metadataCache.getFileCache(t.fichier) || {}).frontmatter || {};
      for (const id of [].concat(fm[this._cleGoogleId] || [])) { const p = Ariane.partiesIdGoogle(id); if (p.ev) connus.add(p.ev); }
    }
    const aNous = (e) => {
      const uid = String(e.id || '').replace(/^ics:/, '').split('|')[0].replace(/@google\.com$/, '');
      if (connus.has(uid)) return true;
      const m = String(e.titre || '').match(/\[([^\]]+)\]/);
      return !!(m && refs.has(m[1].trim()));
    };
    const data = [];
    const lecture = { cle: String(debutISO) + '|' + String(finISO), ok: true, calendriers: [], ignores: new Set() };
    for (const cal of cals) {
      const nom = cal.nom || tr('Google Agenda');
      const texte = await this.lireIcsDistant(cal.url);
      if (!texte) { lecture.ok = false; continue; }
      try {
        for (const e of Ariane.evenementsIcs(texte, debutISO, finISO, { nom, couleur: cal.couleur || '' })) {
          if (aNous(e)) lecture.ignores.add(Ariane.idStableEvenement(e.id)); else data.push(e);
        }
        lecture.calendriers.push(nom);
      } catch (e) { lecture.ok = false; console.warn('[Ariane] agenda iCal illisible :', cal.nom, e); }
    }
    this._fondCache = { cle, le: Date.now(), data, lecture };
    this._fondLecture = lecture;
    return data;
  }

  async evenementsFond(debutISO, finISO) {
    if (this.sourceAgenda() !== 'apple') return this.evenementsFondIcs(debutISO, finISO);
    if (!obsidian.Platform.isMacOS || !this.settings.agendaActif) return [];
    const cle = String(debutISO) + '|' + String(finISO);
    const c = this._fondCache;
    if (c && c.cle === cle && Date.now() - c.le < 60000) { this._fondLecture = c.lecture; return c.data; }
    this._fondLecture = { cle, ok: false };
    if (!this._agendaCouleurs) {
      if (!this._agendas) { try { await this.chargerAgendas(); } catch (e) { /* couleurs plus tard */ } }
      else this.chargerCouleursAgendas().catch(() => {});
    }
    const cals = this._agendasAffiches();
    if (!cals.length) { this._fondCache = { cle, le: Date.now(), data: [] }; return []; }
    const connus = new Set();
    const refsConnues = new Set();
    for (const t of this.tachesPourGantt()) {
      refsConnues.add(t.ref);
      const fm = (this.app.metadataCache.getFileCache(t.fichier) || {}).frontmatter || {};
      for (const id of [].concat(this._lireT(fm, 'agenda-id') || [])) if (id) connus.add(String(id));
    }
    // Un événement est « à nous » si son id est un agenda-id connu OU si son
    // titre porte entre crochets la référence d'une tâche existante ([T010] …).
    // Le repli par le titre couvre les décalages d'identifiant EventKit et les
    // événements poussés avant cette correction.
    const aNous = (e) => {
      if (connus.has(e.id)) return true;
      const m = String(e.titre || '').match(/\[([^\]]+)\]/);
      return !!(m && refsConnues.has(m[1].trim()));
    };
    const s = await this._osascriptJXA(
      Ariane.genererJXAEvenementsFond(cals, debutISO, finISO), 30000);
    if (s && s.startsWith('__ACCES__')) {
      this._agendaStatut = Number(s.split('\t')[1]);
      this._avertirAccesAgenda();
      this._fondCache = { cle, le: Date.now(), data: [] };
      return [];
    }
    const couleurs = this._agendaCouleurs || {};
    const ignores = new Set();
    const data = (s == null ? [] : s.split('\n').filter(Boolean).map((l) => {
      const p = l.split('\t');
      const cal = p[5] || '';
      return { id: p[0], titre: p[1] || '', debut: p[2] || '', fin: p[3] || '',
               allDay: p[4] === '1', couleur: couleurs[cal] || '', calendrier: cal,
               lieu: p[6] || '', notes: String(p[7] || '').split('\u001f').join('\n').trim(),
               url: p[8] || '', participants: p[9] ? p[9].split('; ').filter(Boolean) : [],
               organisateur: p[10] || '', pieces: Ariane.lirePiecesEvenement(p[11]) };
    })).filter((e) => {
      if (!e.id || !e.debut) return false;
      if (!aNous(e)) return true;
      ignores.add(Ariane.idStableEvenement(e.id));
      return false;
    });
    if (s == null) return [];              // échec dur : ne pas cacher, ne pas marquer l'accès OK
    this._agendaStatut = 3;
    // Ce que vaut cette lecture : seule une lecture réussie peut faire juger
    // un événement disparu, et seulement dans les calendriers lus.
    const lecture = { cle, ok: true, calendriers: cals.slice(), ignores };
    this._fondCache = { cle, le: Date.now(), data, lecture };
    this._fondLecture = lecture;
    return data;
  }

  // Invalide le cache de l'agenda de fond et redemande à chaque vue calendrier
  // ouverte de le recharger (après un push, ou un changement de réglage).
  // Rend la promesse des relectures, pour qui veut en attendre la fin.
  _rafraichirFond() {
    this._fondCache = null;
    const lectures = [];
    for (const m of (this._moteursCalendrier || [])) {
      try { m._fondCle = null; if (m._chargerFond) lectures.push(m._chargerFond()); } catch (e) { /* vue fermée */ }
    }
    return Promise.all(lectures.map((p) => Promise.resolve(p).catch(() => {})));
  }

  // Le bouton « Actualiser » du calendrier : un événement ajouté ou
  // supprimé dans Calendrier (ou Google) se voit tout de suite, sans
  // attendre la fin des caches (une minute pour Apple, cinq pour iCal).
  async actualiserAgendas() {
    this._icsCache = null;
    if (this.settings && obsidian.Platform.isMacOS && this.sourceAgenda() === 'apple') {
      try { await this.chargerCouleursAgendas(true); } catch (e) { /* couleurs plus tard */ }
    }
    await this._rafraichirFond();
    if (this.settings && this.synchroniserToutesNotesEvenements) {
      this.synchroniserToutesNotesEvenements().catch((e) => console.warn('[Ariane] notes d’événement :', e));
    }
  }

  // Instantané « dernier état synchronisé » d'une tâche, pour arbitrer les
  // conflits à la relève : échéance|heure|statut. (Côté Agenda : Ariane.instantAgenda.)
  _instantRappel(t) { return [t.echeance || '', t.heure || '', t.statut || ''].join('|'); }

  // Tâches concernées par un rappel : voir Ariane.rappelConcerne.
  _tachesRappel() {
    const out = [];
    for (const t of this.tachesPourGantt()) {
      const fm = (this.app.metadataCache.getFileCache(t.fichier) || {}).frontmatter || {};
      const rid = String(this._lireT(fm, 'rappel-id') || '').trim();
      const snap = String(fm['Tâche - Synchro Rappels'] || '');
      if (!Ariane.rappelConcerne(t.statut, t.echeance, rid, snap)) continue;
      out.push(Object.assign({}, t, { _rid: rid, _snap: snap, _fm: fm }));
    }
    return out;
  }

  // Pousse toutes les tâches éligibles vers Apple Rappels (création / mise à
  // jour), puis mémorise le rappel-id et l'instantané dans chaque note.
  //
  // Verrou : deux osascript de push concurrents (modifs très rapprochées, flush
  // au blur pendant qu'un push tourne…) créaient des DOUBLONS — le rappel-id
  // pas encore écrit relu vide par le second push, qui recrée. Même piège et
  // même parti qu'Apple Agenda : on sérialise ; si un push est demandé pendant
  // qu'un autre tourne, on en relance UN seul après.
  async pousserRappels(silencieux) {
    if (this._rappelsPushEnCours) { this._rappelsPushRedemande = true; return 0; }
    this._rappelsPushEnCours = true;
    try {
      return await this._pousserRappelsImpl(silencieux);
    } finally {
      this._rappelsPushEnCours = false;
      if (this._rappelsPushRedemande) {
        this._rappelsPushRedemande = false;
        setTimeout(() => this.pousserRappels(true), 400);
      }
    }
  }

  // Le dossier des tâches configuré existe-t-il vraiment sur le disque ? Un
  // réglage devenu obsolète (dossier renommé pendant qu'Ariane tournait, avec
  // les réglages encore en mémoire) fait lire un index VIDE plutôt qu'une
  // erreur — la relève prend alors chaque rappel existant pour un nouveau et
  // le recrée, et le push suivant, croyant reconnaître des doublons de titre,
  // peut supprimer les rappels d'origine. Un dossier introuvable coupe la
  // synchro net plutôt que de la laisser tourner sur un index qui ment.
  _dossierTachesValide(silencieux) {
    const d = this.app.vault.getAbstractFileByPath(this.dossierT);
    if (d instanceof obsidian.TFolder) return true;
    if (!silencieux) {
      new obsidian.Notice(tr('Rappels : dossier des tâches introuvable (« ')
        + this.dossierT + tr(' »). Rechargez Ariane si vous venez de le renommer.'), 8000);
    }
    return false;
  }

  async _pousserRappelsImpl(silencieux) {
    if (this.settings.rappelsActif === false) return 0;
    if (this.destinationRappels() !== 'apple') {
      if (!this._dossierTachesValide(silencieux)) return 0;
      return this._pousserRappelsDistant(silencieux);
    }
    if (!obsidian.Platform.isMacOS) {
      if (!silencieux) new obsidian.Notice(tr('Apple Rappels : disponible sur macOS uniquement.'));
      return 0;
    }
    if (this.settings.rappelsActif === false) return 0;
    if (!this._dossierTachesValide(silencieux)) return 0;
    const vault = this.app.vault.getName();
    // L'identifiant d'un autre service (Google, Microsoft) n'est pas un rappel Apple.
    const cibles = this._tachesRappel().map((t) => (Ariane.partiesIdRappel(t._rid).fournisseur === 'apple' ? t
      : Object.assign({}, t, { _rid: '' })))
      .filter((t) => t._rid || (t.statut !== 'terminée' && t.statut !== 'abandonnée'));
    if (!cibles.length) { if (!silencieux) new obsidian.Notice(tr('Aucune tâche à synchroniser.')); return 0; }
    const charge = [];
    for (const t of cibles) {
      // Une tâche abandonnée quitte Apple Rappels : inutile d'en relire la note.
      if (Ariane.rappelASupprimer(t.statut, t._rid, this.settings)) {
        charge.push({ ref: t.ref, id: t._rid, supprimer: true });
        continue;
      }
      let note = '';
      try { note = await this.lireNoteTache(t.ref); } catch (e) { /* rien */ }
      const lien = 'obsidian://open?vault=' + encodeURIComponent(vault)
        + '&file=' + encodeURIComponent(t.fichier.path.replace(/\.md$/, ''));
      const titre = Ariane.formatModele(
        this.settings.rappelsFormatTitre || '[{ref}] - {intitule}',
        { ref: t.ref, intitule: t.intitule, famille: (this.familleDe(t.famille) || {}).nom || '' });
      charge.push({
        ref: t.ref, id: t._rid, titre,
        // Le dédoublonnage JXA ne balaie que si la référence se lit dans le
        // titre du rappel : sans {ref} dans le gabarit, impossible d'identifier
        // un homonyme sans risque d'en supprimer un legitime.
        dedup: titre.indexOf(t.ref) >= 0,
        notes: (note ? note.slice(0, 500).trim() + '\n\n' : '') + lien,
        liste: this.listeRappelsDe(t.famille),
        echeance: t.echeance || '', heure: t.heure || '',
        priorite: t.priorite || '', termine: t.statut === 'terminée',
      });
    }
    const avis = silencieux ? null : new obsidian.Notice(tr('Synchronisation Apple Rappels…'), 0);
    const sortie = await this._osascriptJXA(Ariane.genererJXARappels(charge));
    if (avis) avis.hide();
    if (sortie == null) {
      if (!silencieux) new obsidian.Notice(tr('Apple Rappels a refusé (autorisation d\'automatisation dans Réglages système ?).'));
      return 0;
    }
    const parRef = new Map(cibles.map((t) => [t.ref, t]));
    let n = 0;
    for (const l of sortie.split('\n')) {
      const [ref, id] = l.split('\t');
      const t = ref && parRef.get(ref);
      if (!t || !id) continue;
      const f = t.fichier;
      // Le rappel a été retiré : la note perd son lien, sans quoi le prochain
      // push tenterait de supprimer un rappel qui n'existe plus.
      if (id === 'SUPPRIME') {
        if (f) this.marquerEcriture(f.path);
        await this.majTache(ref, { 'rappel-id': '' });
        n += 1;
        continue;
      }
      const champs = {};
      if (id && id !== t._rid) champs['rappel-id'] = id;
      if (Object.keys(champs).length) {
        // marquerEcriture fait taire l'écoute metadataCache : sans lui, chaque
        // push qui re-mémorise un rappel-id relançait un push (echo).
        if (f) this.marquerEcriture(f.path);
        await this.majTache(ref, champs);
      }
      // L'instantané ne s'écrit que s'il change : réécrire à l'identique fait
      // un écho metadataCache au-delà de la fenêtre d'anti-écho (parti Agenda).
      if (f && this._instantRappel(t) !== t._snap) {
        this.marquerEcriture(f.path);
        await this.app.fileManager.processFrontMatter(f, (x) => {
          x['Tâche - Synchro Rappels'] = this._instantRappel(t);
        });
      }
      n += 1;
    }
    if (!silencieux) new obsidian.Notice(n + tr(' rappel(s) synchronisé(s).'));
    return n;
  }

  // Relève : un rappel coché → tâche terminée ; échéance changée dans Rappels →
  // répercutée (sauf si la note a bougé, elle fait foi) ; un rappel ajouté à la
  // main dans une liste surveillée, sans référence connue → nouvelle tâche.
  //
  // Une relève à la fois. Le minuteur, le retour de focus et la commande
  // pouvaient en lancer deux à quelques secondes d'écart : chacune voyait le
  // même rappel neuf, faute que la note créée par l'autre soit déjà connue,
  // et l'importait (T066 et T067, même Rappel ID, créées à une seconde
  // d'intervalle). Qui arrive pendant une relève en partage le résultat.
  releverRappels(silencieux) {
    if (this._releveRappelsEnCours) return this._releveRappelsEnCours;
    const p = this._releverRappelsSeule(silencieux);
    this._releveRappelsEnCours = p;
    const liberer = () => { if (this._releveRappelsEnCours === p) this._releveRappelsEnCours = null; };
    p.then(liberer, liberer);
    return p;
  }

  async _releverRappelsSeule(silencieux) {
    if (this.settings.rappelsActif === false) return 0;
    if (this.destinationRappels() !== 'apple') {
      if (!this._dossierTachesValide(silencieux)) return 0;
      return this._releverRappelsDistant(silencieux);
    }
    if (!obsidian.Platform.isMacOS) return 0;
    if (!this._dossierTachesValide(silencieux)) return 0;
    const listes = this._listesSurveillees();
    const avecId = [];
    const idsConnus = new Set();
    for (const t of this.tachesPourGantt()) {
      const fm = (this.app.metadataCache.getFileCache(t.fichier) || {}).frontmatter || {};
      const rid = String(this._lireT(fm, 'rappel-id') || '').trim();
      if (!rid) continue;
      idsConnus.add(rid);
      if (Ariane.partiesIdRappel(rid).fournisseur !== 'apple') continue;
      avecId.push(Object.assign({}, t, { _rid: rid, _snap: String(fm['Tâche - Synchro Rappels'] || '') }));
    }
    if (!avecId.length && !listes.length) return 0;
    const avis = silencieux ? null : new obsidian.Notice(tr('Relève Apple Rappels…'), 0);
    const sortie = await this._osascriptJXA(
      Ariane.genererJXAReleve(avecId.map((t) => ({ ref: t.ref, id: t._rid })), listes));
    if (avis) avis.hide();
    if (sortie == null) return 0;
    const parRef = new Map(avecId.map((t) => [t.ref, t]));
    const refsTaches = new Set(this.tachesPourGantt().map((x) => x.ref));
    let n = 0;
    for (const l of sortie.split('\n')) {
      const parts = l.split('\t');
      if (parts[0] === 'NOUVEAU') {
        const id = parts[1];
        if (!id || idsConnus.has(id) || this._rappelIgnore(id)) continue;
        if (await this._importerRappel({ id, nom: String(parts[2] || '').trim(), coche: parts[3] === '1',
          dueIso: parts[4] || '', listeNom: parts[5] || '' }, refsTaches, idsConnus)) n += 1;
        continue;
      }
      const t = parts[0] && parRef.get(parts[0]);
      if (!t || parts[1] === 'MANQUANT') continue;
      if (await this._releverUneTache(t, parts[1] === '1', parts[2] || '', false)) n += 1;
    }
    if (!silencieux && n) new obsidian.Notice(n + tr(' tâche(s) mise(s) à jour depuis Rappels.'));
    return n;
  }

  // Relève d'un rappel lié : coché, il termine la tâche ; son échéance
  // (« AAAA-MM-JJ » ou « AAAA-MM-JJTHH:MM ») est reportée. La note fait foi
  // si elle a bougé depuis le dernier envoi. `heureIgnoree` : le service ne
  // garde que le jour (Google Tasks), l'heure de la note reste. Rend vrai si
  // la tâche a changé.
  async _releverUneTache(t, coche, dueIso, heureIgnoree) {
    const noteBougee = !!t._snap && this._instantRappel(t) !== String(t._snap).split('§')[0];
    if (noteBougee) return false;
    const champs = {};
    if (coche && t.statut !== 'terminée') {
      champs.statut = 'terminée';
      champs.terminee = true;
    }
    if (dueIso) {
      const d = dueIso.slice(0, 10);
      const h = heureIgnoree ? (t.heure || '') : (dueIso.length > 10 ? dueIso.slice(11, 16) : '');
      const hNote = h === '00:00' ? '' : h;
      if (d !== t.echeance || (hNote || '') !== (t.heure || '')) {
        champs.echeance = d;
        champs.heure = hNote;
      }
    }
    if (!Object.keys(champs).length) return false;
    await this.majTache(t.ref, champs);
    if (t.fichier) {
      const maj2 = Object.assign({ echeance: t.echeance, heure: t.heure, statut: t.statut }, champs);
      this.marquerEcriture(t.fichier.path);
      await this.app.fileManager.processFrontMatter(t.fichier, (x) => {
        x['Tâche - Synchro Rappels'] = [maj2.echeance || '', maj2.heure || '', maj2.statut || ''].join('|');
      });
    }
    return true;
  }

  // Un rappel inconnu d'une liste surveillée : relié à la tâche dont son titre
  // porte la référence, sinon devenu une tâche neuve. r : { id, nom, coche,
  // dueIso, listeNom }. Rend vrai si une tâche a été reliée ou créée.
  async _importerRappel(r, refsTaches, idsConnus) {
    // Un rappel importé ne l'est qu'une fois par session, même si la relève
    // suivante part avant que la note neuve soit indexée (son Rappel ID
    // encore inconnu du metadataCache). Noté avant toute attente.
    const importes = this._rappelsImportes || (this._rappelsImportes = new Set());
    if (importes.has(r.id)) return false;
    importes.add(r.id);
    try {
      if (await this._importerRappelNeuf(r, refsTaches, idsConnus)) return true;
    } catch (e) {
      importes.delete(r.id);
      throw e;
    }
    importes.delete(r.id);
    return false;
  }

  async _importerRappelNeuf(r, refsTaches, idsConnus) {
    // Le titre du rappel porte-t-il la référence d'une tâche existante ? On
    // relie au lieu de recréer. Sans supposer de forme : un jeton entre
    // crochets qui est une réf connue, sinon une réf connue en sous-chaîne.
    const refLiee = Ariane.refDansTexte(r.nom, refsTaches);
    if (refLiee) {
      await this.majTache(refLiee, { 'rappel-id': r.id });
      idsConnus.add(r.id);
      return true;
    }
    const d = String(r.dueIso || '').slice(0, 10);
    const h0 = String(r.dueIso || '').length > 10 ? r.dueIso.slice(11, 16) : '';
    const h = h0 === '00:00' ? '' : h0;
    const statut = r.coche ? 'terminée' : 'à faire';
    const chemin = await this.creerTache({
      intitule: r.nom || tr('Sans titre'),
      echeance: d, heure: h, statut,
      liste: r.listeNom,
      famille: this._familleParListe(r.listeNom),
    });
    const ref = this.refDeChemin(chemin);
    if (!ref) return false;
    await this.majTache(ref, { 'rappel-id': r.id });
    const f2 = this.fichierDeRef(ref);
    if (f2) {
      this.marquerEcriture(f2.path);
      await this.app.fileManager.processFrontMatter(f2, (x) => { x['Tâche - Synchro Rappels'] = [d, h, statut].join('|'); });
    }
    idsConnus.add(r.id);
    return true;
  }

  /* ---- Apple Rappels : tâches supprimées ---------------------------- */

  // Supprimer la note d'une tâche ne touchait pas à son rappel : à la relève
  // suivante, ce rappel inconnu d'une liste surveillée revenait en tâche
  // neuve (« T061 - T058 - … »). Désormais, l'identifiant du rappel est lu
  // dans le dernier état connu de la note, mis de côté pour toujours, et le
  // rappel est retiré d'Apple Rappels.
  ecouterSuppressionTaches() {
    this.registerEvent(this.app.metadataCache.on('deleted', (f, ancien) => {
      if (!f || !this.refDeChemin(f.path)) return;
      const fm = (ancien && ancien.frontmatter) || {};
      const rid = String(this._lireT(fm, 'rappel-id') || '').trim();
      // Une tâche absorbée par une fusion dont la gardée reprend le rappel :
      // il reste en place (voir fusionnerTaches).
      if (rid && this._rappelsEpargnes && this._rappelsEpargnes.delete(rid)) return;
      if (rid) this.oublierRappel(rid);
    }));
  }

  _rappelIgnore(id) {
    return (this.settings.rappelsIgnores || []).includes(String(id || '').trim());
  }

  async oublierRappel(rid) {
    const id = String(rid || '').trim();
    if (!id) return;
    const l = (this.settings.rappelsIgnores || []).filter((x) => x !== id);
    l.push(id);
    // Les plus anciens finissent par sortir : un rappel effacé depuis
    // longtemps n'a plus de chance de revenir.
    this.settings.rappelsIgnores = l.slice(-500);
    await this.saveSettings();
    if (this.settings.rappelsActif === false) return;
    const p = Ariane.partiesIdRappel(id);
    if (p.fournisseur !== 'apple') {
      if (p.fournisseur !== this.destinationRappels() || !this.rappelsDisponibles()) return;
      const svc = this._serviceRappels(p.fournisseur);
      try {
        const r = await svc.supprimer(p.liste, p.tache);
        if (r.status < 300) new obsidian.Notice(tr('Tâche supprimée : son rappel est retiré de ') + svc.nom + '.');
      } catch (e) { console.warn('[Ariane] ' + svc.nom + ', suppression :', e); }
      return;
    }
    if (!obsidian.Platform.isMacOS) return;
    const sortie = await this._osascriptJXA(
      Ariane.genererJXARappels([{ ref: 'supprime', id, supprimer: true }]), 30000);
    if (sortie && /SUPPRIME/.test(sortie)) new obsidian.Notice(tr('Tâche supprimée : son rappel est retiré d’Apple Rappels.'));
  }

  /* ---- Apple Rappels : orchestration -------------------------------- */

  // La synchro automatique des rappels doit-elle tourner ? (Destination
  // disponible, activée, auto.)
  _rappelsAutoActif() {
    return !!this.settings.rappelsActif && !!this.settings.rappelsAuto && this.rappelsDisponibles();
  }

  // Programme un push automatique (note de tâche modifiée, nouvelle tâche…).
  // Antirebondi ; le verrou de pousserRappels gère les recouvrements.
  _relancerPushRappels(delai) {
    if (!this._rappelsAutoActif()) return;
    this._rappelsPushEnAttente = true;
    this.antirebond('rappels:push', async () => {
      try { await this.pousserRappels(true); } finally { this._rappelsPushEnAttente = false; }
    }, delai || 2000);
  }

  // Programme une relève automatique (retour de focus…), antirebondie et
  // espacée d'au moins 15 s des précédentes ; sautée si un push est en attente.
  _relancerReleveRappels(delai) {
    if (!this._rappelsAutoActif() || this._rappelsPushEnAttente) return;
    if (this._rappelsDerniereReleve && Date.now() - this._rappelsDerniereReleve < 15000) return;
    this.antirebond('rappels:releve', async () => {
      this._rappelsDerniereReleve = Date.now();
      await this.releverRappels(true);
    }, delai || 700);
  }

  /* ---- Apple Agenda : orchestration -------------------------------- */

  // La synchro automatique Agenda doit-elle tourner ? (macOS, activée, auto, et
  // l'accès Calendriers n'est pas refusé/restreint.)
  _agendaAutoActif() {
    return obsidian.Platform.isMacOS && this.sourceAgenda() === 'apple' && !!this.settings.agendaActif
      && this.settings.agendaAuto !== false
      && this._agendaStatut !== 2 && this._agendaStatut !== 1;
  }

  // Programme un push automatique (créneau modifié depuis la vue calendrier,
  // note de tâche sauvegardée…). Antirebondi ; le verrou de pousserAgenda gère
  // les recouvrements.
  _relancerPushAgenda(delai) {
    if (this.sourceAgenda() === 'google-sync') {
      if (this._googleAutoActif()) this.antirebond('google:push', () => this.pousserGoogle(true), delai || 2000);
      return;
    }
    if (!this._agendaAutoActif()) return;
    this._agendaPushEnAttente = true;
    this.antirebond('agenda:push', async () => {
      try { await this.pousserAgenda(true); } finally { this._agendaPushEnAttente = false; }
    }, delai || 2000);
  }

  // Programme une relève automatique (retour de focus, ouverture de la vue…),
  // antirebondie et espacée d'au moins 15 s des précédentes.
  _relancerReleveAgenda(delai) {
    if (this.sourceAgenda() === 'google-sync') {
      if (!this._googleAutoActif() || this._pushGoogleEnCours) return;
      if (this._googleDerniereReleve && Date.now() - this._googleDerniereReleve < 60000) return;
      this.antirebond('google:releve', async () => {
        this._googleDerniereReleve = Date.now();
        await this.releverGoogle(true);
      }, delai || 800);
      return;
    }
    if (!this._agendaAutoActif() || this._agendaPushEnAttente) return;
    if (this._agendaDerniereReleve && Date.now() - this._agendaDerniereReleve < 15000) return;
    this.antirebond('agenda:releve', async () => {
      this._agendaDerniereReleve = Date.now();
      await this.releverAgenda(true);
    }, delai || 800);
  }

  // Pousse les créneaux des tâches éligibles vers Apple Calendar (un EKEvent par
  // créneau), supprime les événements des créneaux disparus, mémorise agenda-id
  // (liste alignée sur les créneaux) et Tâche - Synchro Agenda dans la note.
  //
  // Verrou : deux osascript de push concurrents (modif très rapprochée, flush au
  // blur pendant un push en cours…) créaient des doublons. On sérialise ; si un
  // push est demandé pendant qu'un autre tourne, on en relance UN seul après.
  async pousserAgenda(silencieux) {
    if (this._pushEnCours) { this._pushRedemande = true; return 0; }
    this._pushEnCours = true;
    try {
      return await this._pousserAgendaImpl(silencieux);
    } finally {
      this._pushEnCours = false;
      if (this._pushRedemande) {
        this._pushRedemande = false;
        setTimeout(() => this.pousserAgenda(true), 400);
      }
    }
  }

  async _pousserAgendaImpl(silencieux) {
    if (!silencieux) console.debug('[Ariane] Apple Agenda — push manuel demandé.');
    if (!obsidian.Platform.isMacOS) {
      if (!silencieux) new obsidian.Notice(tr('Apple Agenda : disponible sur macOS uniquement.'));
      return 0;
    }
    if (!this.settings.agendaActif) {
      if (!silencieux) new obsidian.Notice(tr("Apple Agenda est désactivé (Réglages → Tâches → Apple Agenda → Activer)."), 8000);
      return 0;
    }
    const vault = this.app.vault.getName();
    const cibles = [];
    for (const t of this.tachesPourGantt()) {
      const fm = (this.app.metadataCache.getFileCache(t.fichier) || {}).frontmatter || {};
      const ids = [].concat(this._lireT(fm, 'agenda-id') || []).map(String);
      const crs = Ariane.creneauxDeTache(t);
      const cal = this.agendaCalendrierDe(t.famille);
      if (!(crs.length && cal) && !ids.some((x) => x)) continue;
      cibles.push(Object.assign({}, t, { _fm: fm, _ids: ids, _crs: crs, _cal: cal }));
    }
    if (!cibles.length) {
      if (!silencieux) {
        new obsidian.Notice(tr("Aucune tâche à synchroniser : il faut au moins un créneau ET un calendrier Apple sur la famille (ou le calendrier par défaut)."), 9000);
      }
      return 0;
    }
    const charge = [];
    for (const t of cibles) {
      let note = '';
      try { note = await this.lireNoteTache(t.ref); } catch (e) { /* rien */ }
      const lien = 'obsidian://open?vault=' + encodeURIComponent(vault)
        + '&file=' + encodeURIComponent(t.fichier.path.replace(/\.md$/, ''));
      // Le lien vers la note va dans le champ « URL » de l'événement (pas dans
      // les notes) ; les notes ne portent que l'extrait de la note de travail.
      const notes = note ? note.slice(0, 500).trim() : '';
      const titreBase = Ariane.formatModele(
        this.settings.agendaFormatTitre || '[{ref}] - {intitule}',
        { ref: t.ref, intitule: t.intitule, famille: (this.familleDe(t.famille) || {}).nom || '' });
      const prefixe = t.statut === 'terminée' ? '✅ ' : '';
      const plusieurs = t._crs.length > 1;
      const relie = t._crs.length && t._cal;
      if (relie) {
        t._crs.forEach((c, i) => {
          charge.push({
            ref: t.ref, idx: i, id: t._ids[i] || '',
            titre: prefixe + titreBase + (plusieurs ? ' (session ' + (i + 1) + ')' : ''),
            notes, lien, calendrier: t._cal, debut: c.debut, fin: c.fin,
            // Fenêtre élargie pour le rattrapage anti-doublon : si un créneau a
            // été déplacé de quelques jours entre deux push, on retrouve quand
            // même l'événement existant au lieu d'en créer un nouveau.
            scanDebut: Ariane.decalerJour(c.debut.slice(0, 10), -3),
            scanFin: Ariane.decalerJour(c.fin.slice(0, 10), 3),
          });
        });
      }
      // agenda-id sans créneau correspondant (créneau retiré, ou tâche devenue
      // inéligible) → suppression de l'EKEvent.
      const garde = relie ? t._crs.length : 0;
      t._ids.forEach((id, i) => {
        if (id && i >= garde) charge.push({ ref: t.ref, idx: i, id, supprimer: true });
      });
    }
    if (!charge.length) {
      if (!silencieux) new obsidian.Notice(tr('Rien à pousser vers Apple Agenda.'));
      return 0;
    }
    const avis = silencieux ? null : new obsidian.Notice(tr('Synchronisation Apple Agenda…'), 0);
    const sortie = await this._osascriptJXA(Ariane.genererJXAEvenementsPush(charge));
    if (avis) avis.hide();
    if (sortie == null) {
      if (!silencieux) new obsidian.Notice(tr('Apple Agenda a refusé (autorisation d\'automatisation dans Réglages système ?).'));
      return 0;
    }
    if (sortie.startsWith('__ACCES__')) {
      this._agendaStatut = Number(sortie.split('\t')[1]);
      if (silencieux) this._avertirAccesAgenda();
      else {
        new obsidian.Notice(tr('Apple Agenda : ') + this._libelleStatutAgenda(this._agendaStatut)
          + '. ' + tr("Autorisez « Calendriers » pour Obsidian dans Réglages système → Confidentialité et sécurité."), 10000);
      }
      return 0;
    }
    const recu = new Map();
    const erreurs = [];
    for (const l of sortie.split('\n')) {
      const p = l.split('\t');
      const [ref, idxS, val] = p;
      if (!ref || idxS === undefined) continue;
      if (val === 'ERREUR') { erreurs.push(ref + ' #' + idxS + ' : ' + (p[3] || '?')); continue; }
      if (!recu.has(ref)) recu.set(ref, []);
      recu.get(ref)[Number(idxS)] = (val && val !== 'SUPPRIME') ? val : '';
    }
    if (erreurs.length) console.warn('[Ariane] Apple Agenda — échecs de push :\n' + erreurs.join('\n'));
    let n = 0;
    let liens = 0;
    for (const t of cibles) {
      const arr = recu.get(t.ref) || [];
      const liste = [];
      let confirme = true; // chaque créneau a reçu un identifiant du push
      for (let i = 0; i < t._crs.length; i += 1) {
        if (!arr[i]) confirme = false; // échec : ancien lien conservé, mais pas de « à jour »
        liste.push(arr[i] || t._ids[i] || '');
      }
      liens += liste.filter(Boolean).length;
      if (JSON.stringify(liste) !== JSON.stringify(t._ids)) {
        if (t.fichier) this.marquerEcriture(t.fichier.path); // pas de push en écho
        await this.majTache(t.ref, { 'agenda-id': liste });
      }
      // Tâche - Synchro Agenda n'est écrit QUE si tous les créneaux ont bien un événement
      // lié — sinon la relève pourrait croire la note « à jour » et retirer le
      // lien d'un créneau que le push n'a pas réussi à créer.
      const complet = t._crs.length ? (confirme && liste.every(Boolean)) : true;
      // Et il n'est réécrit QUE s'il change : une réécriture à l'identique
      // relance la file du metadataCache, dont l'écho peut dépasser la fenêtre
      // d'anti-écho (2,5 s des deux côtés) et déclencher un push sans fin.
      const instant = Ariane.instantAgenda(t);
      if (t.fichier && complet && String(t._fm['Tâche - Synchro Agenda'] || '') !== instant) {
        this.marquerEcriture(t.fichier.path);
        await this.app.fileManager.processFrontMatter(t.fichier, (x) => {
          x['Tâche - Synchro Agenda'] = instant;
        });
      }
      n += 1;
    }
    this._rafraichirFond();
    console.debug('[Ariane] Apple Agenda — push ' + (silencieux ? 'auto' : 'manuel')
      + ' : ' + liens + ' lien(s), ' + erreurs.length + ' échec(s).');
    if (!silencieux) {
      new obsidian.Notice(liens + tr(' événement(s) liés dans Apple Agenda')
        + (erreurs.length ? tr(', ') + erreurs.length + tr(' échec(s) — voir la console') : '') + '.', 8000);
    }
    return n;
  }

  // Diagnostic Apple Agenda : statut d'accès + calendriers vus + comptage des
  // tâches éligibles. Affiche un résumé et détaille dans la console.
  async diagnostiquerAgenda() {
    if (!obsidian.Platform.isMacOS) {
      new obsidian.Notice(tr('Apple Agenda : disponible sur macOS uniquement.'));
      return;
    }
    const avis = new obsidian.Notice(tr('Diagnostic Apple Agenda…'), 0);
    const s = await this._osascriptJXA(Ariane.genererJXAAgendas(), 30000);
    avis.hide();
    let d = null;
    try { d = s ? JSON.parse(s) : null; } catch (e) { d = null; }
    if (!d) {
      new obsidian.Notice(tr('Diagnostic : osascript n\'a rien renvoyé (voir la console).'), 8000);
      console.warn('[Ariane] diagnostic agenda — sortie brute :', s);
      return;
    }
    this._agendaStatut = Number(d.statut);
    this._agendas = Array.isArray(d.calendriers) ? d.calendriers : [];
    this._agendasChargeLe = Date.now();
    let elig = 0;
    for (const t of this.tachesPourGantt()) {
      const crs = Ariane.creneauxDeTache(t);
      if (crs.length && this.agendaCalendrierDe(t.famille)) elig += 1;
    }
    const lignes = [
      tr('Accès Calendriers : ') + this._libelleStatutAgenda(d.statut)
        + (d.statutAvant !== d.statut ? tr(' (demandé à l\'instant)') : ''),
      tr('Calendriers vus : ') + (d.calendriers.length ? d.calendriers.join(', ') : '—'),
      tr('Calendrier par défaut : ') + (d.defaut || '—'),
      tr('Calendriers surveillés (synchro) : ') + (this._agendasSurveilles().join(', ') || '—'),
      tr('Calendriers cochés (affichage) : ') + (this._agendasCoches().join(', ') || '—'),
      tr('Tâches éligibles au push : ') + elig,
      tr('Intégration activée : ') + (this.settings.agendaActif ? tr('oui') : tr('non')),
    ];
    console.debug('[Ariane] diagnostic Apple Agenda\n' + lignes.join('\n'));
    new obsidian.Notice(lignes.join('\n'), 15000);
  }

  // Ménage : supprime des calendriers de synchro les événements « à Ariane »
  // (URL obsidian:// ou titre « [ref] … ») qui ne sont plus reliés à aucun
  // créneau — les doublons laissés par une course entre deux push.
  async nettoyerAgenda(silencieux) {
    if (!obsidian.Platform.isMacOS) {
      if (!silencieux) new obsidian.Notice(tr('Apple Agenda : disponible sur macOS uniquement.'));
      return 0;
    }
    if (!this.settings.agendaActif) {
      if (!silencieux) new obsidian.Notice(tr("Apple Agenda est désactivé (Réglages → Tâches → Apple Agenda → Activer)."), 8000);
      return 0;
    }
    const cals = this._agendasSurveilles();
    if (!cals.length) return 0;
    const ids = {};
    const refs = [];
    for (const t of this.tachesPourGantt()) {
      refs.push(t.ref);
      const fm = (this.app.metadataCache.getFileCache(t.fichier) || {}).frontmatter || {};
      for (const id of [].concat(this._lireT(fm, 'agenda-id') || [])) if (id) ids[String(id)] = 1;
    }
    const avis = silencieux ? null : new obsidian.Notice(tr('Nettoyage Apple Agenda…'), 0);
    const sortie = await this._osascriptJXA(Ariane.genererJXAEvenementsMenage(
      cals, ids, refs, this.settings.agendaFenetreJours || 120));
    if (avis) avis.hide();
    if (sortie == null || sortie.startsWith('__ACCES__')) {
      if (!silencieux) new obsidian.Notice(tr('Apple Agenda : nettoyage impossible (voir la console).'));
      return 0;
    }
    const n = sortie.split('\n').filter((l) => l.startsWith('SUPPRIME')).length;
    if (n) { console.debug('[Ariane] Apple Agenda — doublons supprimés :\n' + sortie); this._rafraichirFond(); }
    if (!silencieux) new obsidian.Notice(n + tr(' doublon(s) supprimé(s) d\'Apple Agenda.'), 6000);
    return n;
  }

  // Relève : pour chaque EKEvent lié, horaires changés dans Calendar → réécriture
  // de l'entrée de créneau ; événement supprimé → retrait du créneau. Aucun
  // import d'événement inconnu. La note fait foi si elle a bougé (Tâche - Synchro Agenda).
  async releverAgenda(silencieux) {
    if (!obsidian.Platform.isMacOS) {
      if (!silencieux) new obsidian.Notice(tr('Apple Agenda : disponible sur macOS uniquement.'));
      return 0;
    }
    if (!this.settings.agendaActif) {
      if (!silencieux) new obsidian.Notice(tr("Apple Agenda est désactivé (Réglages → Tâches → Apple Agenda → Activer)."), 8000);
      return 0;
    }
    const avecId = [];
    for (const t of this.tachesPourGantt()) {
      const fm = (this.app.metadataCache.getFileCache(t.fichier) || {}).frontmatter || {};
      const ids = [].concat(this._lireT(fm, 'agenda-id') || []).map(String);
      if (!ids.some((x) => x)) continue;
      avecId.push(Object.assign({}, t, { _ids: ids,
        _crs: Ariane.creneauxDeTache(t), _snap: String(fm['Tâche - Synchro Agenda'] || '') }));
    }
    if (!avecId.length) {
      if (!silencieux) new obsidian.Notice(tr("Aucun événement lié à relever (lancez d'abord la synchro vers Apple Agenda)."), 8000);
      return 0;
    }
    const paires = [];
    for (const t of avecId) t._ids.forEach((id, i) => { if (id) paires.push({ ref: t.ref, idx: i, id }); });
    const avis = silencieux ? null : new obsidian.Notice(tr('Relève Apple Agenda…'), 0);
    const sortie = await this._osascriptJXA(
      Ariane.genererJXAEvenementsReleve(paires, this.settings.agendaFenetreJours || 120));
    if (avis) avis.hide();
    if (sortie == null) {
      if (!silencieux) new obsidian.Notice(tr('Apple Agenda : la relève a échoué (voir la console).'), 8000);
      return 0;
    }
    if (sortie.startsWith('__ACCES__')) {
      this._agendaStatut = Number(sortie.split('\t')[1]);
      if (silencieux) this._avertirAccesAgenda();
      else new obsidian.Notice(tr('Apple Agenda : ') + this._libelleStatutAgenda(this._agendaStatut)
        + '. ' + tr("Autorisez « Calendriers » pour Obsidian dans Réglages système → Confidentialité et sécurité."), 10000);
      return 0;
    }
    const parRef = new Map(avecId.map((t) => [t.ref, t]));
    let n = 0;
    for (const l of sortie.split('\n')) {
      const p = l.split('\t');
      const t = p[0] && parRef.get(p[0]);
      if (!t) continue;
      if (t._snap && Ariane.instantAgenda(t) !== t._snap) continue; // la note a bougé
      const idx = Number(p[1]);
      const cr = t._crs[idx];
      if (!cr) continue;
      if (p[2] === 'MANQUANT') {
        // Événement introuvable : ça peut être une vraie suppression, mais aussi
        // un simple raté de résolution d'identifiant (latence iCloud). On NE
        // supprime PAS le créneau — on efface seulement le lien, le prochain
        // push recréera l'événement.
        const ids = t._ids.slice();
        if (ids[idx]) { ids[idx] = ''; await this.majTache(t.ref, { 'agenda-id': ids }); n += 1; }
        continue;
      }
      const isoD = p[2] || '';
      const isoF = p[3] || '';
      if (isoD && isoF && (isoD !== cr.debut || isoF !== cr.fin)) {
        await this.majCreneau(t.ref, { avant: cr.brut, debut: isoD, fin: isoF });
        n += 1;
      }
    }
    if (n) this.antirebond('agenda:push', () => this.pousserAgenda(true), 1500);
    if (!silencieux && n) new obsidian.Notice(n + tr(' créneau(x) mis à jour depuis Apple Agenda.'));
    return n;
  }

  /* ---- Google Agenda synchronisé (API) ------------------------------ */

  // Les clés de la note pour Google : identifiants par créneau, instantané.
  get _cleGoogleId() { return (this.settings.prefixeTaches || '') + 'Google ID'; }
  get _cleGoogleSynchro() { return (this.settings.prefixeTaches || '') + 'Synchro Google'; }

  googleRelie() { return !!(this.settings.googleJeton && this.settings.googleJeton.refresh_token); }

  _googleAutoActif() {
    return this.sourceAgenda() === 'google-sync' && this.googleRelie() && this.settings.googleAuto !== false;
  }

  // Relie un compte (Google, Microsoft) : la page de connexion s'ouvre dans
  // le navigateur, qui revient vers un petit serveur local d'Ariane
  // (127.0.0.1, port libre, cinq minutes au plus) ; `echanger` change le code
  // contre les jetons. o : { nom, hote (de l'adresse de retour), adresse
  // (redirection, verificateur, etat), echanger (code, redirection,
  // verificateur) }. Rend vrai si le compte est relié.
  _connexionNavigateur(o) {
    const http = require('http');
    const crypto = require('crypto');
    const verificateur = crypto.randomBytes(48).toString('base64').replace(/[^A-Za-z0-9]/g, '').slice(0, 64);
    const etat = crypto.randomBytes(12).toString('hex');
    return new Promise((fin) => {
      let fini = false;
      let redirection = '';
      const serveur = http.createServer(async (req, res) => {
        const u = new URL(req.url, 'http://127.0.0.1');
        const code = u.searchParams.get('code');
        const err = u.searchParams.get('error');
        if (!code && !err) { res.writeHead(404); res.end(); return; }
        const ok = code && u.searchParams.get('state') === etat;
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        res.end('<!doctype html><meta charset="utf-8"><body style="font-family:sans-serif;padding:3em">'
          + (ok ? 'Ariane est reliée à votre compte ' + o.nom + '. Vous pouvez fermer cet onglet.' : 'La connexion a échoué. Vous pouvez fermer cet onglet.') + '</body>');
        if (fini) return;
        fini = true;
        serveur.close();
        if (!ok) {
          new obsidian.Notice(o.nom + tr(' : connexion refusée (') + (u.searchParams.get('error_description') || err || tr('état inattendu')) + ').', 9000);
          fin(false);
          return;
        }
        try {
          await o.echanger(code, redirection, verificateur);
          new obsidian.Notice(o.nom + tr(' : compte relié.'));
          fin(true);
        } catch (e) {
          new obsidian.Notice(o.nom + ' : ' + ((e && e.message) || e), 10000);
          fin(false);
        }
      });
      serveur.listen(0, '127.0.0.1', () => {
        redirection = 'http://' + o.hote + ':' + serveur.address().port;
        const url = o.adresse(redirection, verificateur, etat);
        try { require('electron').shell.openExternal(url); } catch (e) { window.open(url); }
      });
      setTimeout(() => {
        if (fini) return;
        fini = true;
        try { serveur.close(); } catch (e) { /* déjà fermé */ }
        new obsidian.Notice(o.nom + tr(' : connexion abandonnée (cinq minutes écoulées).'));
        fin(false);
      }, 5 * 60000);
    });
  }

  async relierGoogle() {
    const s = this.settings;
    if (!obsidian.Platform.isDesktopApp) { new obsidian.Notice(tr('Google : la connexion se fait depuis Obsidian sur ordinateur.')); return false; }
    const clientId = String(s.googleClientId || '').trim();
    if (!clientId) { new obsidian.Notice(tr('Google : renseignez d’abord l’identifiant client de votre application Google (Réglages, Ariane, onglet Rappels et agendas).'), 9000); return false; }
    return this._connexionNavigateur({
      nom: 'Google', hote: '127.0.0.1',
      adresse: (redirection, verificateur, etat) => Ariane.urlAutorisationGoogle({ clientId, redirection, verificateur, etat }),
      echanger: async (code, redirection, verificateur) => {
        const j = await this._googleJetonDepuis({ grant_type: 'authorization_code', code,
          redirect_uri: redirection, code_verifier: verificateur });
        if (!j || !j.refresh_token) throw new Error(tr('Google n’a pas rendu de jeton de renouvellement.'));
        s.googleJeton = { refresh_token: j.refresh_token, access_token: j.access_token,
          expire: Date.now() + (Number(j.expires_in) || 3600) * 1000 };
        this._googleCals = null;
        this._listesDistantes = null;
        await this.saveSettings();
      },
    });
  }

  oublierGoogle() {
    this.settings.googleJeton = null;
    this._googleCals = null;
    this._listesDistantes = null;
    return this.saveSettings();
  }

  // Un échange avec le point d'accès des jetons de Google.
  async _googleJetonDepuis(champs) {
    const corps = new URLSearchParams(Object.assign({
      client_id: String(this.settings.googleClientId || '').trim(),
      client_secret: String(this.settings.googleClientSecret || '').trim(),
    }, champs)).toString();
    const rep = await obsidian.requestUrl({ url: 'https://oauth2.googleapis.com/token', method: 'POST', throw: false,
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: corps });
    let j = null;
    try { j = rep ? rep.json : null; } catch (e) { j = null; }
    if (!rep || rep.status < 200 || rep.status >= 300) {
      throw new Error((j && (j.error_description || j.error)) || ('HTTP ' + (rep ? rep.status : '?')));
    }
    return j;
  }

  // Le jeton d'accès, renouvelé s'il expire dans la minute.
  async _googleJeton() {
    const t = this.settings.googleJeton;
    if (!t || !t.refresh_token) throw new Error(tr('compte Google non relié'));
    if (t.access_token && t.expire - Date.now() > 60000) return t.access_token;
    const j = await this._googleJetonDepuis({ grant_type: 'refresh_token', refresh_token: t.refresh_token });
    t.access_token = j.access_token;
    t.expire = Date.now() + (Number(j.expires_in) || 3600) * 1000;
    await this.saveSettings();
    return t.access_token;
  }

  // Un appel authentifié à l'API d'un service relié ('google' ou
  // 'microsoft'). Rend { status, json }.
  async _appelOAuth(service, methode, url, corps) {
    const jeton = service === 'microsoft' ? await this._microsoftJeton() : await this._googleJeton();
    const rep = await obsidian.requestUrl({
      url, method: methode, throw: false,
      headers: Object.assign({ Authorization: 'Bearer ' + jeton }, corps ? { 'Content-Type': 'application/json' } : {}),
      body: corps ? JSON.stringify(corps) : undefined,
    });
    let json = null;
    try { json = rep.json; } catch (e) { json = null; }
    return { status: rep.status, json };
  }

  // Un appel à l'API de Google Agenda. Rend { status, json }.
  _googleApi(methode, chemin, corps) {
    return this._appelOAuth('google', methode, 'https://www.googleapis.com/calendar/v3' + chemin, corps);
  }

  // Les calendriers du compte : nom → identifiant (gardés dix minutes).
  async calendriersGoogle(forcer) {
    if (!forcer && this._googleCals && Date.now() - this._googleCals.le < 10 * 60000) return this._googleCals.parNom;
    const parNom = new Map();
    let jeton = '';
    for (let k = 0; k < 10; k++) {
      const r = await this._googleApi('GET', '/users/me/calendarList?maxResults=250' + (jeton ? '&pageToken=' + encodeURIComponent(jeton) : ''));
      if (r.status !== 200 || !r.json) throw new Error(tr('liste des calendriers illisible (HTTP ') + r.status + ')');
      for (const c of r.json.items || []) {
        if (c.accessRole !== 'owner' && c.accessRole !== 'writer') continue;
        parNom.set(String(c.summaryOverride || c.summary || '').trim().toLowerCase(), c.id);
        if (c.primary) parNom.set('__principal__', c.id);
      }
      jeton = r.json.nextPageToken || '';
      if (!jeton) break;
    }
    this._googleCals = { le: Date.now(), parNom };
    return parNom;
  }

  async pousserGoogle(silencieux) {
    if (this._pushGoogleEnCours) { this._pushGoogleRedemande = true; return 0; }
    this._pushGoogleEnCours = true;
    try {
      return await this._pousserGoogleImpl(silencieux);
    } catch (e) {
      console.warn('[Ariane] Google Agenda, envoi :', e);
      if (!silencieux) new obsidian.Notice(tr('Google Agenda : ') + ((e && e.message) || e), 10000);
      return 0;
    } finally {
      this._pushGoogleEnCours = false;
      if (this._pushGoogleRedemande) { this._pushGoogleRedemande = false; setTimeout(() => this.pousserGoogle(true), 400); }
    }
  }

  async _pousserGoogleImpl(silencieux) {
    if (!this.googleRelie()) {
      if (!silencieux) new obsidian.Notice(tr('Google Agenda : reliez d’abord votre compte (Réglages, Ariane, onglet Rappels et agendas, Agenda en fond).'), 9000);
      return 0;
    }
    const cals = await this.calendriersGoogle();
    const vault = this.app.vault.getName();
    const fuseau = Intl.DateTimeFormat().resolvedOptions().timeZone || '';
    const inconnus = new Set();
    let liens = 0, echecs = 0, n = 0;
    const avis = silencieux ? null : new obsidian.Notice(tr('Synchronisation Google Agenda…'), 0);
    try {
      for (const t of this.tachesPourGantt()) {
        const fm = (this.app.metadataCache.getFileCache(t.fichier) || {}).frontmatter || {};
        const ids = [].concat(fm[this._cleGoogleId] || []).map(String);
        const crs = Ariane.creneauxDeTache(t);
        const nomCal = this.agendaCalendrierDe(t.famille);
        if (!crs.length && !ids.some((x) => x)) continue;
        let cal = '';
        if (nomCal) {
          cal = cals.get(nomCal.toLowerCase()) || '';
          if (!cal) inconnus.add(nomCal);
        }
        if (!cal && crs.length && !ids.some((x) => x)) continue;
        const ops = Ariane.planPushGoogle({ ref: t.ref, crs, ids, cal });
        if (!ops.length) continue;
        const titreBase = Ariane.formatModele(this.settings.agendaFormatTitre || '[{ref}] - {intitule}',
          { ref: t.ref, intitule: t.intitule, famille: (this.familleDe(t.famille) || {}).nom || '' });
        // L'instantané : créneaux et statut (que la relève compare), puis titre
        // et calendrier. Inchangé, et chaque créneau déjà lié : un envoi
        // automatique n'a rien à faire pour cette tâche.
        const instant = Ariane.instantAgenda(t) + '§' + titreBase + '|' + cal;
        if (silencieux && String(fm[this._cleGoogleSynchro] || '') === instant && ops.every((o) => o.op === 'maj')) continue;
        let note = '';
        try { note = await this.lireNoteTache(t.ref); } catch (e) { /* rien */ }
        const lien = 'obsidian://open?vault=' + encodeURIComponent(vault) + '&file=' + encodeURIComponent(t.fichier.path.replace(/\.md$/, ''));
        const prefixe = t.statut === 'terminée' ? '✅ ' : '';
        const liste = ids.slice(0, crs.length);
        while (liste.length < crs.length) liste.push('');
        let complet = true;
        for (const op of ops) {
          const corps = op.creneau ? Ariane.corpsEvenementGoogle({ ref: t.ref, idx: op.idx, fuseau,
            titre: prefixe + titreBase + (crs.length > 1 ? ' (session ' + (op.idx + 1) + ')' : ''),
            notes: note ? note.slice(0, 500) : '', lien, debut: op.creneau.debut, fin: op.creneau.fin }) : null;
          const ev = (c, e) => '/calendars/' + encodeURIComponent(c) + '/events' + (e ? '/' + encodeURIComponent(e) : '');
          try {
            if (op.op === 'supprimer' || op.op === 'deplacer') {
              const r = await this._googleApi('DELETE', ev(op.ancien.cal, op.ancien.ev));
              if (r.status >= 300 && r.status !== 404 && r.status !== 410) throw new Error('HTTP ' + r.status);
            }
            if (op.op === 'maj') {
              const r = await this._googleApi('PATCH', ev(op.cal, op.ev), corps);
              if (r.status === 404 || r.status === 410 || (r.json && r.json.status === 'cancelled')) op.op = 'creer';
              else if (r.status >= 300) throw new Error('HTTP ' + r.status);
              else { liste[op.idx] = Ariane.idGoogle(op.cal, op.ev); liens += 1; }
            }
            if (op.op === 'creer' || op.op === 'deplacer') {
              const r = await this._googleApi('POST', ev(op.cal), corps);
              if (r.status >= 300 || !r.json || !r.json.id) throw new Error('HTTP ' + r.status);
              liste[op.idx] = Ariane.idGoogle(op.cal, r.json.id);
              liens += 1;
            }
          } catch (e) {
            echecs += 1;
            complet = false;
            console.warn('[Ariane] Google Agenda : ' + t.ref + ' #' + op.idx + ' ' + op.op + ' :', e && e.message);
          }
        }
        const avant = JSON.stringify(ids);
        if (t.fichier && (JSON.stringify(liste) !== avant || (complet && String(fm[this._cleGoogleSynchro] || '') !== instant))) {
          this.marquerEcriture(t.fichier.path);
          await this.app.fileManager.processFrontMatter(t.fichier, (x) => {
            x[this._cleGoogleId] = liste;
            if (complet) x[this._cleGoogleSynchro] = instant;
          });
        }
        n += 1;
      }
    } finally { if (avis) avis.hide(); }
    this._fondCache = null;
    this._rafraichirFond();
    if (inconnus.size) console.warn('[Ariane] Google Agenda : calendriers introuvables dans le compte :', [...inconnus].join(', '));
    if (!silencieux) {
      new obsidian.Notice(liens + tr(' événement(s) liés dans Google Agenda')
        + (echecs ? tr(', ') + echecs + tr(' échec(s), voir la console') : '')
        + (inconnus.size ? tr('. Calendriers introuvables : ') + [...inconnus].join(', ') : '') + '.', 9000);
    }
    return n;
  }

  // La relève : un événement déplacé ou allongé dans Google Agenda déplace le
  // créneau ; un événement disparu perd seulement son lien (le prochain envoi
  // le recrée), comme avec Apple Agenda.
  async releverGoogle(silencieux) {
    if (!this.googleRelie()) {
      if (!silencieux) new obsidian.Notice(tr('Google Agenda : reliez d’abord votre compte.'));
      return 0;
    }
    let n = 0;
    try {
      for (const t of this.tachesPourGantt()) {
        const fm = (this.app.metadataCache.getFileCache(t.fichier) || {}).frontmatter || {};
        const ids = [].concat(fm[this._cleGoogleId] || []).map(String);
        if (!ids.some((x) => x)) continue;
        const snap = String(fm[this._cleGoogleSynchro] || '').split('§')[0];
        if (snap && Ariane.instantAgenda(t) !== snap) continue;   // la note a bougé : l'envoi l'emporte
        const crs = Ariane.creneauxDeTache(t);
        const nouveaux = ids.slice();
        let liensChanges = false;
        for (let i = 0; i < ids.length && i < crs.length; i++) {
          const p = Ariane.partiesIdGoogle(ids[i]);
          if (!p.ev) continue;
          const r = await this._googleApi('GET', '/calendars/' + encodeURIComponent(p.cal) + '/events/' + encodeURIComponent(p.ev));
          if (r.status === 404 || r.status === 410 || (r.json && r.json.status === 'cancelled')) {
            nouveaux[i] = ''; liensChanges = true; n += 1; continue;
          }
          if (r.status !== 200 || !r.json) continue;
          const d = Ariane.localDepuisGoogle(r.json.start);
          const f = Ariane.localDepuisGoogle(r.json.end);
          if (d && f && (d !== crs[i].debut || f !== crs[i].fin)) {
            await this.majCreneau(t.ref, { avant: crs[i].brut, debut: d, fin: f });
            n += 1;
          }
        }
        if (liensChanges && t.fichier) {
          this.marquerEcriture(t.fichier.path);
          await this.app.fileManager.processFrontMatter(t.fichier, (x) => { x[this._cleGoogleId] = nouveaux; });
        }
      }
    } catch (e) {
      console.warn('[Ariane] Google Agenda, relève :', e);
      if (!silencieux) new obsidian.Notice(tr('Google Agenda : ') + ((e && e.message) || e), 10000);
      return n;
    }
    if (n) this.antirebond('google:push', () => this.pousserGoogle(true), 1500);
    if (!silencieux) new obsidian.Notice(n ? n + tr(' créneau(x) mis à jour depuis Google Agenda.') : tr('Google Agenda : rien de neuf.'));
    return n;
  }

  /* ---- Rappels hors du Mac : Google Tasks et Microsoft To Do -------- */

  // Où vont les rappels : Apple Rappels (Mac), Google Tasks ou Microsoft To
  // Do. Sans choix : Apple sur Mac, Google ailleurs.
  destinationRappels() {
    const d = this.settings.rappelsDestination;
    if (d === 'google' || d === 'microsoft') return d;
    return obsidian.Platform.isMacOS ? 'apple' : 'google';
  }

  nomRappels(dest) {
    return { apple: 'Apple Rappels', google: 'Google Tasks', microsoft: 'Microsoft To Do' }[dest || this.destinationRappels()];
  }

  // La destination peut-elle servir ici et maintenant ?
  rappelsDisponibles() {
    const d = this.destinationRappels();
    if (d === 'apple') return obsidian.Platform.isMacOS;
    return d === 'google' ? this.googleRelie() : this.microsoftRelie();
  }

  microsoftRelie() { return !!(this.settings.microsoftJeton && this.settings.microsoftJeton.refresh_token); }

  _microsoftUrl(fin) {
    const loc = String(this.settings.microsoftLocataire || '').trim() || 'common';
    return 'https://login.microsoftonline.com/' + encodeURIComponent(loc) + '/oauth2/v2.0/' + fin;
  }

  // Relie le compte Microsoft : application publique (PKCE), sans secret ;
  // l'adresse de retour est « http://localhost », dont Microsoft ignore le port.
  async relierMicrosoft() {
    const s = this.settings;
    if (!obsidian.Platform.isDesktopApp) { new obsidian.Notice(tr('Microsoft : la connexion se fait depuis Obsidian sur ordinateur.')); return false; }
    const clientId = String(s.microsoftClientId || '').trim();
    if (!clientId) { new obsidian.Notice(tr('Microsoft : renseignez d’abord l’identifiant de votre application Microsoft (Réglages, Ariane, onglet Rappels et agendas).'), 9000); return false; }
    return this._connexionNavigateur({
      nom: 'Microsoft', hote: 'localhost',
      adresse: (redirection, verificateur, etat) => Ariane.urlAutorisationMicrosoft({
        clientId, locataire: s.microsoftLocataire, redirection, verificateur, etat }),
      echanger: async (code, redirection, verificateur) => {
        const j = await this._microsoftJetonDepuis({ grant_type: 'authorization_code', code,
          redirect_uri: redirection, code_verifier: verificateur });
        if (!j || !j.refresh_token) throw new Error(tr('Microsoft n’a pas rendu de jeton de renouvellement.'));
        s.microsoftJeton = { refresh_token: j.refresh_token, access_token: j.access_token,
          expire: Date.now() + (Number(j.expires_in) || 3600) * 1000 };
        this._listesDistantes = null;
        await this.saveSettings();
      },
    });
  }

  oublierMicrosoft() {
    this.settings.microsoftJeton = null;
    this._listesDistantes = null;
    return this.saveSettings();
  }

  async _microsoftJetonDepuis(champs) {
    const corps = new URLSearchParams(Object.assign({
      client_id: String(this.settings.microsoftClientId || '').trim(),
      scope: Ariane.MICROSOFT_PORTEES.join(' '),
    }, champs)).toString();
    const rep = await obsidian.requestUrl({ url: this._microsoftUrl('token'), method: 'POST', throw: false,
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: corps });
    let j = null;
    try { j = rep ? rep.json : null; } catch (e) { j = null; }
    if (!rep || rep.status < 200 || rep.status >= 300) {
      throw new Error((j && (j.error_description || j.error)) || ('HTTP ' + (rep ? rep.status : '?')));
    }
    return j;
  }

  // Le jeton d'accès, renouvelé s'il expire dans la minute. Microsoft change
  // aussi le jeton de renouvellement : le nouveau remplace l'ancien.
  async _microsoftJeton() {
    const t = this.settings.microsoftJeton;
    if (!t || !t.refresh_token) throw new Error(tr('compte Microsoft non relié'));
    if (t.access_token && t.expire - Date.now() > 60000) return t.access_token;
    const j = await this._microsoftJetonDepuis({ grant_type: 'refresh_token', refresh_token: t.refresh_token });
    t.access_token = j.access_token;
    if (j.refresh_token) t.refresh_token = j.refresh_token;
    t.expire = Date.now() + (Number(j.expires_in) || 3600) * 1000;
    await this.saveSettings();
    return t.access_token;
  }

  // Le service d'une destination distante : listes, tâches d'une liste,
  // création, mise à jour, suppression. Chaque appel rend { status, json }.
  _serviceRappels(dest) {
    const e = encodeURIComponent;
    const verifier = (r, quoi) => {
      if (r.status === 401 || r.status === 403) {
        const err = new Error(tr('accès refusé : reliez à nouveau votre compte'));
        err.acces = true;
        throw err;
      }
      if (r.status >= 300 || !r.json) throw new Error(quoi + ' (HTTP ' + r.status + ')');
      return r.json;
    };
    if (dest === 'microsoft') {
      const base = 'https://graph.microsoft.com/v1.0/me/todo';
      const appel = (m, url, corps) => this._appelOAuth('microsoft', m, url.startsWith('http') ? url : base + url, corps);
      const pages = async (url, quoi) => {
        const out = [];
        for (let k = 0, suite = url; suite && k < 50; k++) {
          const j = verifier(await appel('GET', suite), quoi);
          out.push(...(j.value || []));
          suite = j['@odata.nextLink'] || '';
        }
        return out;
      };
      return {
        dest, nom: 'Microsoft To Do', heureIgnoree: false, verifier,
        listes: async () => (await pages('/lists', tr('listes illisibles')))
          .map((l) => ({ id: l.id, nom: l.displayName || '', defaut: l.wellknownListName === 'defaultList' })),
        creerListe: async (nom) => verifier(await appel('POST', '/lists', { displayName: nom }), tr('liste non créée')).id,
        taches: (l) => pages('/lists/' + e(l) + '/tasks?$top=100', tr('tâches illisibles')),
        creer: (l, corps) => appel('POST', '/lists/' + e(l) + '/tasks', corps),
        maj: (l, t, corps) => appel('PATCH', '/lists/' + e(l) + '/tasks/' + e(t), corps),
        supprimer: (l, t) => appel('DELETE', '/lists/' + e(l) + '/tasks/' + e(t)),
        corps: (o) => Ariane.corpsTacheMicrosoft(o),
      };
    }
    const base = 'https://tasks.googleapis.com/tasks/v1';
    const appel = (m, chemin, corps) => this._appelOAuth('google', m, base + chemin, corps);
    const pages = async (chemin, quoi) => {
      const out = [];
      let jeton = '';
      for (let k = 0; k < 50; k++) {
        const j = verifier(await appel('GET', chemin + (jeton ? '&pageToken=' + e(jeton) : '')), quoi);
        out.push(...(j.items || []));
        jeton = j.nextPageToken || '';
        if (!jeton) break;
      }
      return out;
    };
    return {
      dest: 'google', nom: 'Google Tasks', heureIgnoree: true, verifier,
      // La première liste est celle « par défaut » de Google Tasks.
      listes: async () => (await pages('/users/@me/lists?maxResults=100', tr('listes illisibles')))
        .map((l, i) => ({ id: l.id, nom: l.title || '', defaut: i === 0 })),
      creerListe: async (nom) => verifier(await appel('POST', '/users/@me/lists', { title: nom }), tr('liste non créée')).id,
      taches: (l) => pages('/lists/' + e(l) + '/tasks?showCompleted=true&showHidden=true&maxResults=100', tr('tâches illisibles')),
      creer: (l, corps) => appel('POST', '/lists/' + e(l) + '/tasks', corps),
      maj: (l, t, corps) => appel('PATCH', '/lists/' + e(l) + '/tasks/' + e(t), corps),
      supprimer: (l, t) => appel('DELETE', '/lists/' + e(l) + '/tasks/' + e(t)),
      corps: (o) => Ariane.corpsTacheGoogle(o),
    };
  }

  // Les listes du compte : nom (en minuscules) → identifiant, et la liste par
  // défaut ; gardées dix minutes.
  async listesDistantes(svc, forcer) {
    const c = this._listesDistantes;
    if (!forcer && c && c.dest === svc.dest && Date.now() - c.le < 10 * 60000) return c;
    const parNom = new Map();
    let defaut = '';
    for (const l of await svc.listes()) {
      const k = String(l.nom).trim().toLowerCase();
      if (k && !parNom.has(k)) parNom.set(k, l.id);
      if (l.defaut && !defaut) defaut = l.id;
    }
    this._listesDistantes = { dest: svc.dest, le: Date.now(), parNom, defaut };
    return this._listesDistantes;
  }

  // L'identifiant de la liste `nom`, créée au besoin ; sans nom, la liste
  // par défaut du compte.
  async _listeDistante(svc, cache, nom) {
    const k = String(nom || '').trim().toLowerCase();
    if (!k) return cache.defaut;
    if (!cache.parNom.has(k)) cache.parNom.set(k, await svc.creerListe(String(nom).trim()));
    return cache.parNom.get(k);
  }

  // L'envoi : comme pour Apple Rappels, chaque tâche concernée est créée ou
  // mise à jour dans la liste de sa famille ; une tâche abandonnée en est
  // retirée. L'instantané porte, après « § », le titre et la liste : un envoi
  // automatique saute les tâches qui n'ont pas bougé.
  async _pousserRappelsDistant(silencieux) {
    const dest = this.destinationRappels();
    const svc = this._serviceRappels(dest);
    if (!this.rappelsDisponibles()) {
      if (!silencieux) new obsidian.Notice(svc.nom + tr(' : reliez d’abord votre compte (Réglages, Ariane, onglet Rappels et agendas).'), 9000);
      return 0;
    }
    const cibles = this._tachesRappel();
    if (!cibles.length) { if (!silencieux) new obsidian.Notice(tr('Aucune tâche à synchroniser.')); return 0; }
    const vault = this.app.vault.getName();
    const fuseau = Intl.DateTimeFormat().resolvedOptions().timeZone || '';
    const avis = silencieux ? null : new obsidian.Notice(tr('Synchronisation ') + svc.nom + '…', 0);
    let n = 0, echecs = 0;
    try {
      const cache = await this.listesDistantes(svc);
      for (const t of cibles) {
        const p = Ariane.partiesIdRappel(t._rid);
        const lie = p.fournisseur === dest ? p : null;
        try {
          if (Ariane.rappelASupprimer(t.statut, lie ? t._rid : '', this.settings)) {
            const r = await svc.supprimer(lie.liste, lie.tache);
            if (r.status >= 300 && r.status !== 404 && r.status !== 410) svc.verifier(r, tr('suppression refusée'));
            if (t.fichier) this.marquerEcriture(t.fichier.path);
            await this.majTache(t.ref, { 'rappel-id': '' });
            n += 1;
            continue;
          }
          // Rien à créer pour une tâche close qui n'a pas de rappel ici.
          if (!lie && (t.statut === 'terminée' || t.statut === 'abandonnée')) continue;
          const titre = Ariane.formatModele(this.settings.rappelsFormatTitre || '[{ref}] - {intitule}',
            { ref: t.ref, intitule: t.intitule, famille: (this.familleDe(t.famille) || {}).nom || '' });
          const liste = await this._listeDistante(svc, cache, this.listeRappelsDe(t.famille));
          const instant = this._instantRappel(t) + '§' + titre + '|' + liste;
          if (silencieux && lie && lie.liste === liste && t._snap === instant) continue;
          let note = '';
          try { note = await this.lireNoteTache(t.ref); } catch (e) { /* rien */ }
          const lien = 'obsidian://open?vault=' + encodeURIComponent(vault)
            + '&file=' + encodeURIComponent(t.fichier.path.replace(/\.md$/, ''));
          // Graph peut refuser un fuseau nommé : on se rabat alors sur l'UTC.
          const corps = () => svc.corps({ titre, notes: (note ? note.slice(0, 500).trim() + '\n\n' : '') + lien,
            echeance: t.echeance || '', heure: t.heure || '', priorite: t.priorite || '',
            termine: t.statut === 'terminée', fuseau: this._graphSansFuseau ? '' : fuseau });
          const envoyer = async (fn) => {
            let r = await fn(corps());
            if (r.status === 400 && dest === 'microsoft' && !this._graphSansFuseau) {
              this._graphSansFuseau = true;
              r = await fn(corps());
            }
            return r;
          };
          let id = '';
          if (lie && lie.liste === liste) {
            const r = await envoyer((c) => svc.maj(lie.liste, lie.tache, c));
            if (r.status !== 404 && r.status !== 410 && !(r.json && r.json.deleted)) {
              svc.verifier(r, tr('mise à jour refusée'));
              id = t._rid;
            }
          } else if (lie) {
            // Une autre liste : ni Google ni Microsoft ne déplacent une tâche.
            const r = await svc.supprimer(lie.liste, lie.tache);
            if (r.status >= 300 && r.status !== 404 && r.status !== 410) svc.verifier(r, tr('suppression refusée'));
          }
          if (!id) {
            const r = await envoyer((c) => svc.creer(liste, c));
            id = Ariane.idRappel(dest, liste, svc.verifier(r, tr('création refusée')).id);
          }
          if (id !== t._rid) {
            if (t.fichier) this.marquerEcriture(t.fichier.path);
            await this.majTache(t.ref, { 'rappel-id': id });
          }
          if (t.fichier && t._snap !== instant) {
            this.marquerEcriture(t.fichier.path);
            await this.app.fileManager.processFrontMatter(t.fichier, (x) => { x['Tâche - Synchro Rappels'] = instant; });
          }
          n += 1;
        } catch (e) {
          if (e && e.acces) throw e;
          echecs += 1;
          console.warn('[Ariane] ' + svc.nom + ' : ' + t.ref + ' :', e && e.message);
        }
      }
    } catch (e) {
      console.warn('[Ariane] ' + svc.nom + ', envoi :', e);
      if (!silencieux) new obsidian.Notice(svc.nom + ' : ' + ((e && e.message) || e), 10000);
      return n;
    } finally { if (avis) avis.hide(); }
    if (!silencieux) {
      new obsidian.Notice(n + tr(' rappel(s) synchronisé(s) avec ') + svc.nom
        + (echecs ? tr(', ') + echecs + tr(' échec(s), voir la console') : '') + '.', 8000);
    }
    return n;
  }

  // La relève : une tâche cochée termine la tâche du coffre, une échéance
  // changée la reporte (la note fait foi si elle a bougé), et une tâche
  // ajoutée à la main dans une liste surveillée devient une tâche du coffre.
  async _releverRappelsDistant(silencieux) {
    const dest = this.destinationRappels();
    if (!this.rappelsDisponibles() || this._rappelsPushEnCours) return 0;
    const svc = this._serviceRappels(dest);
    const avecId = [];
    const idsConnus = new Set();
    for (const t of this.tachesPourGantt()) {
      const fm = (this.app.metadataCache.getFileCache(t.fichier) || {}).frontmatter || {};
      const rid = String(this._lireT(fm, 'rappel-id') || '').trim();
      if (!rid) continue;
      idsConnus.add(rid);
      const p = Ariane.partiesIdRappel(rid);
      if (p.fournisseur === dest) avecId.push(Object.assign({}, t, { _rid: rid, _p: p, _snap: String(fm['Tâche - Synchro Rappels'] || '') }));
    }
    let n = 0;
    try {
      const cache = await this.listesDistantes(svc);
      const surveillees = new Map();
      for (const nom of this._listesSurveillees()) {
        const id = cache.parNom.get(String(nom).trim().toLowerCase());
        if (id) surveillees.set(id, nom);
      }
      const parListe = new Map();
      for (const id of new Set([...avecId.map((t) => t._p.liste), ...surveillees.keys()])) {
        try { parListe.set(id, await svc.taches(id)); } catch (e) {
          if (e && e.acces) throw e;
          parListe.set(id, null);
        }
      }
      for (const t of avecId) {
        const j = (parListe.get(t._p.liste) || []).find((x) => x && x.id === t._p.tache);
        if (!j) continue;
        const etat = Ariane.etatTacheDistante(dest, j);
        if (await this._releverUneTache(t, etat.coche, etat.due, svc.heureIgnoree)) n += 1;
      }
      const refsTaches = new Set(this.tachesPourGantt().map((x) => x.ref));
      for (const [liste, nom] of surveillees) {
        for (const j of parListe.get(liste) || []) {
          const id = Ariane.idRappel(dest, liste, j && j.id);
          if (!id || idsConnus.has(id) || this._rappelIgnore(id)) continue;
          const etat = Ariane.etatTacheDistante(dest, j);
          // Une tâche déjà cochée, ou vide, n'a rien à faire dans le coffre.
          if (etat.coche || !etat.titre.trim()) continue;
          if (await this._importerRappel({ id, nom: etat.titre, coche: false, dueIso: etat.due, listeNom: nom }, refsTaches, idsConnus)) n += 1;
        }
      }
    } catch (e) {
      console.warn('[Ariane] ' + svc.nom + ', relève :', e);
      if (!silencieux) new obsidian.Notice(svc.nom + ' : ' + ((e && e.message) || e), 10000);
      return n;
    }
    if (!silencieux) new obsidian.Notice(n ? n + tr(' tâche(s) mise(s) à jour depuis ') + svc.nom + '.' : svc.nom + tr(' : rien de neuf.'));
    return n;
  }

  //#endregion Ariane · synchronisation des agendas
};
