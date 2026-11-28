
// ── avecTaches ────────────────────────────────────────────────────────────
// Domaine : tâches (frise, canevas, calendrier).
// Lecture et écriture des notes de tâche, index ref→fichier, temps de travail,
// synchronisation Apple (Rappels et Agenda).
const avecTaches = (Base) => class extends Base {
  //#region Ariane · tâches
  // ── tâches ───────────────────────────────────────────────────────────────

  // Index « référence → fichier » des notes de tâche.
  //
  // Sans lui, chaque accès aux tâches balayait TOUT le coffre : sur un coffre
  // de quatre mille notes pour quarante tâches, c'est cent fois trop de travail,
  // et tachesPourGantt() est appelée depuis une trentaine d'endroits, dont le
  // redessin de chaque vue. L'appartenance d'une note aux tâches se lit sur son
  // seul CHEMIN (voir Ariane.refDepuisChemin) : l'index ne dépend donc pas du
  // contenu et ne se périme qu'à la création, la suppression ou le renommage
  // d'un fichier — ni à chaque frappe, ni à chaque écriture d'entête.
  _indexTaches() {
    if (this._idxTaches) return this._idxTaches;
    const m = new Map();
    for (const f of this.app.vault.getMarkdownFiles()) {
      const ref = this.refDeChemin(f.path);
      if (ref) m.set(ref, f);
    }
    this._idxTaches = m;
    return m;
  }

  // À appeler dès qu'un chemin bouge, ou que le dossier des tâches change.
  _invaliderIndexTaches() { this._idxTaches = null; }

  // Le fichier d'une référence de tâche, en temps constant. Remplace les
  // « getMarkdownFiles().find(x => x.basename === ref) » qui parcouraient tout
  // le coffre — et vise la vraie note de tâche plutôt que le premier homonyme
  // rencontré ailleurs dans le coffre.
  fichierDeRef(ref) {
    const r = String(ref == null ? '' : ref).trim();
    if (!r) return null;
    let f = this._indexTaches().get(r);
    if (!f || f.deleted) {
      // L'index ne se rebâtit qu'aux mouvements de chemin ; une tâche tout
      // juste créée peut n'y être pas encore (événement vault en vol, ou geste
      // venu d'une fenêtre détachée). On résout alors en direct et, si ça
      // tombe sur une vraie note de tâche, on répare l'index au passage.
      const p = this.dossierT + '/' + r + '.md';
      let cand = this.app.vault.getAbstractFileByPath(p);
      if (!cand) {
        const l = this.app.metadataCache.getFirstLinkpathDest(r, '');
        if (l && this.refDeChemin(l.path) === r) cand = l;
      }
      if (cand && !cand.deleted && cand.extension === 'md' && this.refDeChemin(cand.path) === r) {
        if (this._idxTaches) this._idxTaches.set(r, cand);
        f = cand;
      }
    }
    return (f && !f.deleted) ? f : null;
  }

  // Les tâches du coffre, dans la forme qu'attend disposerGantt. Les objets
  // sont reconstruits à chaque appel : plusieurs vues les annotent au vol
  // (aperçu d'un glissé), un objet partagé ferait fuiter ces retouches.
  tachesPourGantt() {
    const out = [];
    for (const f of this._indexTaches().values()) {
      const ref = this.refDeChemin(f.path);
      if (!ref) continue;
      const fm = (this.app.metadataCache.getFileCache(f) || {}).frontmatter || {};
      const alias = [].concat(fm.aliases || []).map(String).filter(Boolean);
      const nx = Number(fm['canvas-x']);
      const ny = Number(fm['canvas-y']);
      const fmFam = Object.assign({}, fm, {
        famille: this._lireT(fm, 'famille'),
        source: this._lireT(fm, 'source'),
        livrable: this._lireT(fm, 'livrable'),
        fichier: this._lireT(fm, 'fichier'),
      });
      out.push({
        ref,
        intitule: alias[0] || ref,
        parent: this._lireT(fm, 'parent') || '',
        bloquePar: [].concat(this._lireT(fm, 'bloque-par') || []).map(String),
        debut: this._lireT(fm, 'debut') || '',
        echeance: this._lireT(fm, 'echeance') || '',
        heure: String(this._lireT(fm, 'heure') || '').trim(),
        creneaux: [].concat(this._lireT(fm, 'creneaux') || []).map(String).filter(Boolean),
        seances: [].concat(this._lireT(fm, 'seances') || []).map(String).filter(Boolean),
        ressources: [].concat(this._lireT(fm, 'ressources') || []).map(String).filter(Boolean),
        evenements: [].concat(this._lireT(fm, 'evenements') || []).map(String).filter(Boolean),
        tempsReel: Ariane.tempsReelDeTache(this._lireT(fm, 'temps-reel')),
        statut: this._lireT(fm, 'statut') || 'à faire',
        priorite: this._lireT(fm, 'priorite') || '',
        avancement: Number(this._lireT(fm, 'avancement')) || 0,
        tempsEstime: Ariane.dureeEstimeeMin(this._lireT(fm, 'temps-estime')),
        jalon: this._lireT(fm, 'jalon') === true,
        famille: Ariane.familleTache(fmFam, this.settings.famillesTaches, this.settings.familleTacheDefaut),
        x: Number.isFinite(nx) ? nx : null,
        y: Number.isFinite(ny) ? ny : null,
        fichier: f,
      });
    }
    return out;
  }

  // La définition d'une famille par son id, ou un repli gris/rond pour une
  // famille inconnue ou supprimée. Jamais null : les dessinateurs s'appuient
  // dessus sans garde.
  familleDe(id) {
    const liste = Array.isArray(this.settings.famillesTaches) ? this.settings.famillesTaches : [];
    return liste.find((f) => f && f.id === id)
      || { id: id || '', nom: id || tr('(sans famille)'), couleur: '#888888', icone: 'circle', proprietes: [] };
  }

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
    if (!silencieux) console.info('[Ariane] Apple Agenda — push manuel demandé.');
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
    console.info('[Ariane] Apple Agenda — push ' + (silencieux ? 'auto' : 'manuel')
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
    console.info('[Ariane] diagnostic Apple Agenda\n' + lignes.join('\n'));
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
    if (n) { console.info('[Ariane] Apple Agenda — doublons supprimés :\n' + sortie); this._rafraichirFond(); }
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

  _labelConcept(concept) { return Ariane.libelleConcept(concept); }

  cleT(concept) {
    return Ariane.cleTache(concept, {
      prefixe: this.settings.prefixeTaches || '',
      cles: this.settings.clesTaches,
    });
  }

  // Intitulé d'une colonne / propriété affichée : sans le préfixe des tâches si
  // l'option est active (la frise et le canevas).
  libelleColonne(nom) {
    if (this.settings.masquerPrefixeAffichage === false) return nom;
    const pre = this.settings.prefixeTaches || '';
    if (pre && typeof nom === 'string' && nom.startsWith(pre)) return nom.slice(pre.length);
    return nom;
  }

  // Lit un concept dans un entête, en acceptant l'ancienne clé par défaut le
  // temps que les notes soient migrées.
  _lireT(fm, concept) {
    if (!fm) return undefined;
    const k = this.cleT(concept);
    if (k in fm) return fm[k];
    // Repli sur d'autres formes le temps que les notes soient migrées :
    // concept nu, nom lisible, clé personnalisée — chacun avec/sans préfixe.
    const pre = this.settings.prefixeTaches || '';
    const perso = String((this.settings.clesTaches || {})[concept] || '').trim();
    for (const base of [concept, Ariane.libelleConcept(concept), perso]) {
      if (!base) continue;
      if (base in fm) return fm[base];
      if (pre && (pre + base) in fm) return fm[pre + base];
    }
    return undefined;
  }

  // Intitulé affiché d'une propriété générique dans le formulaire (toujours
  // l'intitulé lisible ; la clé de frontmatter réelle est un détail).
  libelleGen(cle) {
    const d = Ariane.PROPS_GENERIQUES.find((p) => p.cle === cle);
    return d ? tr(d.defaut) : cle;
  }

  // « Une tâche de la famille X porte les champs de X » : on complète les
  // entêtes qui ne les ont pas encore. Une seule passe, silencieuse, et jamais
  // d'écriture si rien ne manque.
  async rattraperProprietesFamilles() {
    const liste = Array.isArray(this.settings.famillesTaches) ? this.settings.famillesTaches : [];
    if (!liste.length) return 0;
    let touchees = 0;
    for (const f of this.app.vault.getMarkdownFiles()) {
      if (!this.refDeChemin(f.path)) continue;
      const fm = (this.app.metadataCache.getFileCache(f) || {}).frontmatter || {};
      const fVal = this._lireT(fm, 'famille');
      const id = fVal ? String(fVal).trim() : '';
      if (!id) continue;
      const fam = liste.find((x) => x && x.id === id);
      if (!fam) continue;
      const manquantes = Ariane.proprietesManquantes(fm, fam, this.settings.prefixeTaches || '');
      if (!manquantes.length) continue;
      await this.app.fileManager.processFrontMatter(f, (m) => {
        for (const p of manquantes) if (!(p.cle in m)) m[p.cle] = '';
      });
      touchees += 1;
    }
    return touchees;
  }

  // Écrit un blocage dans l'entête de la tâche bloquée. Le frontmatter est la
  // seule source : plus de registre canvas. Un cycle est refusé avant écriture.
  // Toutes les arêtes de rattachement du coffre : composition (parent -> fille)
  // ET blocage (bloqueur -> bloquée), pour valider un nouveau lien contre le
  // graphe FUSIONNÉ (un cycle peut n'apparaître qu'en mêlant les deux).
  _aretesRattachement() {
    const ar = [];
    for (const t of this.tachesPourGantt()) {
      const p = Ariane.refDeLien(t.parent);
      if (p) ar.push({ de: p, vers: t.ref, type: 'hier' });
      for (const b of t.bloquePar || []) {
        const x = Ariane.refDeLien(b);
        if (x) ar.push({ de: x, vers: t.ref, type: 'bloque' });
      }
    }
    return ar;
  }

  // Le lien `ajout` ({de, vers, type}) fermerait-il un cycle du graphe fusionné ?
  _lienFermeCycle(ajout) {
    const r = Ariane.lienValide(this._aretesRattachement(), new Map(), ajout);
    return !r.ok && (r.raison === 'cycle' || r.raison === 'soi');
  }

  // Rattache une tâche à une mère (ou détache si parentRef vide). Un
  // rattachement qui fermerait un cycle (rattachements + blocages) est refusé
  // d'emblée — aucune vue d'incohérences à consulter ensuite.
  async rattacher(enfantRef, parentRef) {
    if (!enfantRef) return false;
    if (parentRef && parentRef !== enfantRef
      && this._lienFermeCycle({ de: parentRef, vers: enfantRef, type: 'hier' })) {
      new obsidian.Notice(tr('Ce rattachement fermerait un cycle (rattachements + blocages) : refusé.'));
      return false;
    }
    return this.majTache(enfantRef, { parent: parentRef ? '[[' + parentRef + ']]' : '' });
  }

  // Un jalon rattaché à une tâche (elle devient sa mère), posé sur son
  // échéance : seul le nom se demande, le reste se déduit de la tâche.
  ajouterJalonLie(ref, apres) {
    const t = this.tachesPourGantt().find((x) => x.ref === ref);
    const echeance = String((t && t.echeance) || '').slice(0, 10);
    if (!echeance) {
      new obsidian.Notice(tr('Cette tâche n’a pas d’échéance : le jalon n’aurait pas de date.'));
      return;
    }
    ModaleBarreTexte.demander(this, {
      titre: 'Nouveau jalon', bouton: 'Créer',
      champs: [{ cle: 'nom', nom: 'Nom du jalon', aide: tr('Échéance : ') + echeance }],
    }, async (v) => {
      const nom = String(v.nom || '').trim();
      if (!nom) return;
      const chemin = await this.creerTache({ intitule: nom, jalon: true, echeance,
        famille: (t && t.famille) || '' });
      const nouv = chemin && this.refDeChemin(chemin);
      if (!nouv) return;
      await this.rattacher(nouv, ref);
      if (apres) apres();
    });
  }

  // Une tâche fille ou mère créée autour d'une tâche existante. Seul
  // l'intitulé se demande ; la famille suit. Une mère s'insère entre la
  // tâche et son ancienne mère, pour que la hiérarchie ne perde aucun étage.
  ajouterTacheLiee(ref, sens, apres) {
    const t = this.tachesPourGantt().find((x) => x.ref === ref);
    if (!t) return;
    const fille = sens === 'fille';
    ModaleBarreTexte.demander(this, {
      titre: fille ? 'Nouvelle tâche fille' : 'Nouvelle tâche mère', bouton: 'Créer',
      champs: [{ cle: 'nom', nom: 'Intitulé',
        aide: (fille ? tr('Fille de : ') : tr('Mère de : ')) + (t.intitule || ref) }],
    }, async (v) => {
      const nom = String(v.nom || '').trim();
      if (!nom) return;
      const chemin = await this.creerTache({ intitule: nom, famille: t.famille || '' });
      const nouv = chemin && this.refDeChemin(chemin);
      if (!nouv) return;
      if (fille) {
        await this.rattacher(nouv, ref);
      } else {
        const ancienne = Ariane.refDeLien(t.parent || '');
        if (ancienne) await this.rattacher(nouv, ancienne);
        await this.rattacher(ref, nouv);
      }
      new obsidian.Notice((fille ? tr('Tâche fille créée : ') : tr('Tâche mère créée : ')) + nouv);
      if (apres) apres();
    });
  }

  /* ---- IA : structuration de tâches -------------------------------- */

  // Appel à l'IA de la fonction `fonction` (FONCTIONS_IA, onglet IA) qui
  // rend du JSON lu.
  async genererIA(prompt, jetons, fonction, opts) {
    this._diagIA = '';
    const brut = await this.avecHaloIA(() => this.genererPour(fonction, prompt, jetons || 1800, opts));
    if (!brut) {
      const f = this.iaPour(fonction).f;
      new obsidian.Notice(tr('IA (') + f + ') : ' + (this._diagIA
        || tr('aucune réponse. Voir les réglages d’Ariane, onglet IA.')), 10000);
      return null;
    }
    const j = Ariane.extraireJson(brut);
    if (!j) {
      new obsidian.Notice(tr('Réponse de l\'IA illisible (JSON attendu) : ')
        + String(brut).replace(/\s+/g, ' ').slice(0, 160), 10000);
    }
    return j;
  }

  famillesIA() {
    return (Array.isArray(this.settings.famillesTaches) ? this.settings.famillesTaches : [])
      .filter((f) => f && f.id);
  }

  // Bloc de contexte « familles » commun à toutes les invites tâches.
  _blocFamilles() {
    const l = ['Familles de tâches disponibles (choisir l\'id EXACT) :'];
    for (const f of this.famillesIA()) {
      l.push('- ' + f.id + ' (« ' + (f.nom || f.id) + ' ») : '
        + (String(f.description || '').replace(/\s+/g, ' ').trim() || 'pas de description.'));
    }
    l.push('Famille par défaut si hésitation : ' + (this.settings.familleTacheDefaut || 'action') + '.');
    return l.join('\n');
  }

  promptStructuration(texte) {
    return [
      'Tu structures un brouillon de tâches en un arbre JSON.',
      this._blocFamilles(),
      '',
      'RÈGLES :',
      '- L\'indentation du brouillon = hiérarchie parent/enfant (champ "enfants").',
      '- « Jalon : … », ou une échéance de type présentation / soutenance / rendu → "jalon": true.',
      '- « BONUS », « si le temps », « optionnel » → "priorite": "basse" et le mets aussi en "note".',
      '- Une parenthèse ou une remarque (ex. « pas le temps pour X ») → "note", ne la perds jamais.',
      '- « Lire <ouvrage> » → famille lecture, et mets le titre de l\'ouvrage dans "source".',
      '- N\'INVENTE AUCUNE DATE. "debut"/"echeance" uniquement si une date explicite est écrite dans le brouillon, au format AAAA-MM-JJ, sinon "".',
      '- Reformule les intitulés en style bref, verbe à l\'infinitif, sans redondance.',
      '',
      'Réponds UNIQUEMENT par un tableau JSON. Chaque nœud :',
      '{"titre": "...", "famille": "id", "jalon": false, "priorite": "", "debut": "", "echeance": "", "note": "", "source": "", "enfants": []}',
      '',
      'BROUILLON :',
      String(texte || '').trim(),
    ].join('\n');
  }

  // Une fois pour toutes : le bloc d'accès qui ne faisait que répéter le
  // livrable quitte les notes de tâche (majBlocTache le retire).
  async retirerBlocsLivrable() {
    if (this.settings._blocLivrableRetire) return 0;
    let n = 0;
    for (const f of this.app.vault.getMarkdownFiles()) {
      if (!this.refDeChemin(f.path)) continue;
      const t = await this.app.vault.cachedRead(f);
      if (t.indexOf(ZFA_TACHE_DEBUT) < 0) continue;
      this.marquerEcriture(f.path);
      if (await this.majBlocTache(f)) n += 1;
    }
    this.settings._blocLivrableRetire = true;
    await this.saveSettings();
    return n;
  }

  // Une fois pour toutes : les notes de tâche perdent l'ancien titre
  // « ## Note de travail », leur contenu suivant désormais le titre de la
  // note. Par le coffre (vault.process), qui ménage une note ouverte.
  async migrerNotesTravail() {
    if (this.settings._noteTravailSansTitre) return 0;
    const dossier = this.settings.dossierTaches;
    if (!dossier) return 0;
    let n = 0;
    for (const f of this.app.vault.getMarkdownFiles()) {
      if (!f.path.startsWith(dossier + '/')) continue;
      const avant = await this.app.vault.cachedRead(f);
      if (!/^##\s+Note de travail\s*$/m.test(avant)) continue;
      this.marquerEcriture(f.path);
      await this.app.vault.process(f, (t) => Ariane.sansTitreNoteTravail(t));
      n += 1;
    }
    this.settings._noteTravailSansTitre = true;
    await this.saveSettings();
    if (n) new obsidian.Notice(tr('Notes de tâche : titre « Note de travail » retiré de ') + n + tr(' note(s).'));
    return n;
  }

  // Une fois pour toutes : les notes de tâche perdent la rubrique « Journal »,
  // que rien ne remplissait ; ce qu'on y avait écrit rejoint le texte de la
  // note. L'historique des changements, lui, est dans journal-taches.jsonl.
  async migrerJournalTaches() {
    if (this.settings._journalTacheRetire) return 0;
    const dossier = this.settings.dossierTaches;
    if (!dossier) return 0;
    let n = 0;
    for (const f of this.app.vault.getMarkdownFiles()) {
      if (!f.path.startsWith(dossier + '/')) continue;
      const avant = await this.app.vault.cachedRead(f);
      if (!/^##\s+Journal\s*$/m.test(avant)) continue;
      this.marquerEcriture(f.path);
      await this.app.vault.process(f, (t) => Ariane.sansJournalTache(t));
      n += 1;
    }
    this.settings._journalTacheRetire = true;
    await this.saveSettings();
    if (n) new obsidian.Notice(tr('Notes de tâche : rubrique « Journal » retirée de ') + n + tr(' note(s).'));
    return n;
  }

  // Une fois pour toutes : le champ Fichier quitte les notes de tâche. Ses
  // liens rejoignent Ressources ; un chemin écrit en clair reste en place.
  async migrerChampFichier() {
    if (this.settings._champFichierRetire) return 0;
    const dossier = this.settings.dossierTaches;
    if (!dossier) return 0;
    const kF = this.cleT('fichier');
    const cles = [...new Set([kF, 'Fichier', 'fichier'])];
    let n = 0;
    for (const f of this.app.vault.getMarkdownFiles()) {
      if (!f.path.startsWith(dossier + '/')) continue;
      // Dans le texte : au démarrage, le cache ne connaît pas toutes les notes.
      const texte = await this.app.vault.cachedRead(f);
      if (!cles.some((c) => new RegExp('^' + echapperRegex(c) + ':', 'm').test(texte))) continue;
      this.marquerEcriture(f.path);
      await this.app.fileManager.processFrontMatter(f, (x) => {
        const valeurs = cles.flatMap((c) => [].concat(x[c] == null ? [] : x[c]));
        const r = Ariane.repriseChampFichier(valeurs, this._lireT(x, 'ressources'));
        for (const c of cles) delete x[c];
        if (r.reste.length) x[kF] = r.reste.length === 1 ? r.reste[0] : r.reste;
        if (r.ressources.length) x[this.cleT('ressources')] = r.ressources;
      });
      n += 1;
    }
    this.settings.famillesTaches = Ariane.famillesSansFichier(this.settings.famillesTaches, this.settings.prefixeTaches);
    this.settings._champFichierRetire = true;
    await this.saveSettings();
    return n;
  }

  // Insère un texte en tête de la note de travail d'une tâche (ce qui suit
  // son titre).
  async ajouterNoteTache(ref, texte) {
    const t = String(texte || '').trim();
    if (!t) return;
    const f = this.fichierDeRef(ref);
    if (!f) return;
    this.marquerEcriture(f.path);
    const lignes = (await this.app.vault.read(f)).split('\n');
    const z = Ariane.zoneNoteTravail(lignes);
    lignes.splice(z.debut, 0, '', t);
    await this.app.vault.modify(f, lignes.join('\n'));
  }

  // La note de travail d'une tâche : ce qui suit son titre, sans les blocs
  // qu'Ariane tient.
  async lireNoteTache(ref) {
    const f = this.fichierDeRef(ref);
    if (!f) return '';
    const lignes = (await this.app.vault.read(f)).split('\n');
    const z = Ariane.zoneNoteTravail(lignes);
    return lignes.slice(z.debut, z.fin).join('\n').trim();
  }

  // Remplace la note de travail d'une tâche (ce qui suit son titre).
  async ecrireNoteTache(ref, texte) {
    const f = this.fichierDeRef(ref);
    if (!f) return false;
    const corps = String(texte == null ? '' : texte).replace(/\s+$/, '');
    const lignes = (await this.app.vault.read(f)).split('\n');
    const z = Ariane.zoneNoteTravail(lignes);
    const sortie = lignes.slice(0, z.debut).concat(['', corps, ''], lignes.slice(z.fin));
    const texteSortie = sortie.join('\n');
    const avant = await this.app.vault.read(f);
    if (texteSortie === avant) return false;
    this.marquerEcriture(f.path);
    await this.app.vault.modify(f, texteSortie);
    return true;
  }

  // Crée un arbre de specs (déjà normalisées). Renvoie la liste des réfs créées.
  // opts.canevas = fichier .canvas où poser les cartes.
  async creerArbreTaches(specs, opts) {
    const o = opts || {};
    const crees = [];
    const poser = async (spec, parentRef) => {
      const chemin = await this.creerTache({
        intitule: spec.titre,
        famille: spec.famille,
        jalon: spec.jalon,
        priorite: spec.priorite,
        debut: spec.debut,
        echeance: spec.echeance,
        source: spec.famille === 'lecture' ? spec.source : undefined,
      });
      const ref = this.refDeChemin(chemin);
      if (!ref) return;
      crees.push(ref);
      if (spec.note) { try { await this.ajouterNoteTache(ref, spec.note); } catch (e) { /* rien */ } }
      if (parentRef) { try { await this.rattacher(ref, parentRef); } catch (e) { /* rien */ } }
      for (const e of spec.enfants || []) await poser(e, ref);
    };
    for (const s of specs || []) await poser(s, o.parentRef || null);
    if (o.canevas && crees.length && this.canevas) {
      try {
        this.canevas.invalider();
        await this.canevas.poserDansCanevas(o.canevas, crees);
      } catch (e) { console.debug('[Ariane] pose sur le canevas', e); }
    }
    return crees;
  }

  // Ouvre la modale de découpage pour une tâche donnée.
  ouvrirDecoupage(ref) {
    const t = this.tachesPourGantt().find((x) => x.ref === ref);
    if (!t) { new obsidian.Notice(tr('Tâche introuvable.')); return; }
    const enfants = this.tachesPourGantt()
      .filter((x) => Ariane.refDeLien(x.parent) === ref)
      .map((x) => x.intitule);
    new ModaleStructurerTaches(this, {
      decouper: { ref, titre: t.intitule, famille: t.famille || (this.settings.familleTacheDefaut || 'action'), enfants },
    }).open();
  }

  promptDecoupage(tache, contexte) {
    return [
      'Propose des sous-tâches concrètes pour découper la tâche ci-dessous, en JSON.',
      this._blocFamilles(),
      'Tâche à découper : « ' + tache.titre + ' » (famille ' + tache.famille + ').',
      (tache.enfants && tache.enfants.length)
        ? 'Sous-tâches déjà présentes (ne pas répéter) : ' + tache.enfants.join(' ; ') + '.' : '',
      contexte ? ('Consignes : ' + contexte) : '',
      'RÈGLES : 3 à 8 sous-tâches, intitulés brefs à l\'infinitif, pas de dates, "jalon" seulement pour une étape de validation. Imbrication possible via "enfants".',
      'Réponds UNIQUEMENT par un tableau JSON de nœuds {"titre","famille","jalon":false,"priorite":"","note":"","source":"","enfants":[]}.',
    ].filter(Boolean).join('\n');
  }

  // La séance d'un créneau, décrite en langage naturel : l'IA dit quelles
  // filles existantes y retenir, et quelles sous-tâches créer. Les filles
  // sont données avec leur référence, pour qu'elle les reconnaisse au lieu
  // d'en créer des doublons.
  promptSeance(mere, filles, texte) {
    return [
      'Tu prépares une séance de travail sur une tâche, à partir de ce que l\'utilisateur en dit.',
      'Tâche mère : ' + mere.ref + ' « ' + (mere.intitule || mere.ref) + ' ».',
      filles.length
        ? 'Tâches filles existantes (référence :: intitulé :: état) :\n' + filles.map((t) => '- ' + t.ref + ' :: '
          + (t.intitule || t.ref) + ' :: ' + (t.faite ? 'faite' : 'à faire')).join('\n')
        : 'Aucune tâche fille pour l\'instant.',
      '',
      'RÈGLES :',
      '- Ce qui correspond à une tâche fille existante va dans "retenir", par sa référence EXACTE ; ne la recrée jamais.',
      '- Ce qui n\'existe pas encore va dans "creer" : intitulés brefs, verbe à l\'infinitif, sans date.',
      '- Garde l\'ordre dans lequel l\'utilisateur compte faire les choses.',
      '- N\'ajoute rien qu\'il n\'a pas demandé.',
      '',
      'Réponds UNIQUEMENT par un objet JSON : {"retenir": ["T012"], "creer": [{"titre": "..."}]}',
      '',
      'CE QUE L\'UTILISATEUR DIT DE LA SÉANCE :',
      String(texte || '').trim(),
    ].join('\n');
  }

  // Passe en lots : réécrit les intitulés en style cohérent. Rend
  // [{ ref, avant, apres }] pour les seuls qui changent.
  async normaliserIntitules(refs) {
    const g = this.tachesPourGantt();
    const parRef = new Map(g.map((t) => [t.ref, t]));
    const cibles = ((refs && refs.length) ? refs : g.map((t) => t.ref))
      .map((r) => parRef.get(r)).filter(Boolean);
    const out = [];
    const LOT = 35;
    for (let i = 0; i < cibles.length; i += LOT) {
      const bout = cibles.slice(i, i + LOT);
      const avis = new obsidian.Notice(tr('Normalisation… ') + (i + bout.length) + '/' + cibles.length, 0);
      const prompt = [
        'Réécris ces intitulés de tâches en style cohérent : verbe à l\'infinitif en tête, bref, sans redondance ni article superflu. Garde le sens et les noms propres, ne traduis pas.',
        'Réponds par un tableau JSON [{"ref":"...","titre":"..."}] ; n\'inclus QUE les intitulés qui changent.',
        '',
        bout.map((t) => t.ref + ' :: ' + t.intitule).join('\n'),
      ].join('\n');
      let j;
      try { j = await this.genererIA(prompt, 1400, 'taches-normaliser'); } finally { avis.hide(); }
      const arr = Array.isArray(j) ? j : (j && Array.isArray(j.taches) ? j.taches : []);
      for (const e of arr) {
        const ref = String((e && (e.ref || e.id)) || '').trim();
        const titre = String((e && (e.titre || e.title)) || '').trim();
        const t = parRef.get(ref);
        if (t && titre && titre !== t.intitule) out.push({ ref, avant: t.intitule, apres: titre });
      }
    }
    return out;
  }

  // Passe en lots : famille la mieux adaptée d'après l'intitulé + descriptions.
  // Rend [{ ref, avant, apres, titre }] pour les seuls écarts.
  async verifierFamilles(refs) {
    const g = this.tachesPourGantt();
    const parRef = new Map(g.map((t) => [t.ref, t]));
    const ids = new Set(this.famillesIA().map((f) => f.id));
    const cibles = ((refs && refs.length) ? refs : g.map((t) => t.ref))
      .map((r) => parRef.get(r)).filter(Boolean);
    const out = [];
    const LOT = 35;
    for (let i = 0; i < cibles.length; i += LOT) {
      const bout = cibles.slice(i, i + LOT);
      const avis = new obsidian.Notice(tr('Vérification… ') + (i + bout.length) + '/' + cibles.length, 0);
      const prompt = [
        'Pour chaque tâche, indique la famille la plus adaptée d\'après son intitulé et les descriptions ci-dessous.',
        this._blocFamilles(),
        'Réponds par un tableau JSON [{"ref":"...","famille":"id"}], UNIQUEMENT les tâches où ta famille diffère de celle entre crochets.',
        '',
        bout.map((t) => t.ref + ' :: [' + t.famille + '] ' + t.intitule).join('\n'),
      ].join('\n');
      let j;
      try { j = await this.genererIA(prompt, 1200, 'taches-familles'); } finally { avis.hide(); }
      const arr = Array.isArray(j) ? j : [];
      for (const e of arr) {
        const ref = String((e && (e.ref || e.id)) || '').trim();
        const fam = String((e && (e.famille || e.family)) || '').trim().toLowerCase();
        const t = parRef.get(ref);
        if (t && ids.has(fam) && fam !== t.famille) {
          out.push({ ref, avant: t.famille, apres: fam, titre: t.intitule });
        }
      }
    }
    return out;
  }

  // Une phrase -> une tâche créée (famille + dates si écrites + blocage déduit).
  // Une description en langage naturel → une ou plusieurs tâches, à revoir
  // avant création (ModaleTache, en création). C'est l'IA qui comprend les dates
  // (« vendredi prochain », « dans deux semaines », « le 30/10 ») : elle
  // reçoit la date du jour et le calendrier des semaines à venir, pour ne pas
  // avoir à compter les jours elle-même.
  async analyserTachesLN(phrase) {
    const p = String(phrase || '').trim();
    if (!p) return [];
    const JOURS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
    const now = new Date();
    const auj = jourIsoDe(now);
    const calendrier = [];
    for (let i = 0; i < 28; i++) {
      const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + i);
      calendrier.push(JOURS[d.getDay()] + ' ' + jourIsoDe(d));
    }
    const prompt = [
      'Tu transformes une description en tâches, en JSON : un TABLEAU, une entrée par action distincte.',
      this._blocFamilles(),
      'Nous sommes le ' + JOURS[now.getDay()] + ' ' + auj + '. Les 4 semaines qui viennent : '
        + calendrier.join(', ') + '.',
      '',
      'RÈGLES :',
      '- Une tâche par action distincte (« rédiger X » puis « envoyer X à Y » = deux tâches). Ne découpe pas une action unique en étapes.',
      '- titre : bref, verbe à l\'infinitif, sans la date ; garde à l\'identique les noms propres et sigles.',
      '- debut / echeance : AAAA-MM-JJ. Résous toute date de la description, explicite (« 30/10 », « 15 novembre ») ou relative (« demain », « vendredi prochain », « dans deux semaines », « fin du mois ») à partir de la date du jour. « pour », « avant », « d\'ici » annoncent une échéance ; « à partir de », « dès » un début. Une date qui porte sur toute la description vaut pour chaque tâche concernée. Sans date : "".',
      '- jalon : true pour une date butoir ponctuelle plutôt qu\'un travail qui s\'étale (candidature, dépôt, rendu, soumission, soutenance, présentation, réunion de validation), ou quand la description le dit (« jalon », « c\'est un jalon », « jalon : … »). Un jalon n\'a pas de début, seulement son échéance. Sinon false.',
      '- apres : le rang (0, 1, 2…) dans TON tableau d\'une tâche à finir avant celle-ci (envoyer un résumé vient après l\'avoir rédigé), sinon null.',
      '- bloque_par : le titre approximatif d\'une tâche DÉJÀ EXISTANTE à finir avant, sinon "".',
      '- mere : quand la description demande de ranger la tâche SOUS une tâche DÉJÀ EXISTANTE (« à rattacher à », « tâche fille de », « sous-tâche de », « dans la tâche », « rattachée à »), le titre de cette tâche mère tel que la description le donne, ou sa référence (T070) si elle est écrite ; sinon "". Cette consigne n\'entre ni dans le titre ni dans la note.',
      '- note : une précision utile qui ne tient pas dans le titre, sinon "".',
      '- source : pour une tâche de LECTURE, l\'œuvre à lire telle que la description la désigne, sans verbe ni article (« Hardy et al. (2020) », « Weick 1993 », un titre, ou une clé « @… ») ; sinon "".',
      '- note_visee : quand la tâche porte sur une note précise du coffre (la rédiger, la compléter, la relire), son titre. Pour une note conceptuelle, recopie EXACTEMENT un titre de la liste ci-dessous ; pour une autre note, son titre en clair ; sans note visée : "".',
      this._blocNotesConceptuelles(),
      '',
      'Réponds UNIQUEMENT par le tableau JSON. Chaque entrée :',
      '{"titre": "...", "famille": "id", "jalon": false, "debut": "", "echeance": "", "apres": null, "bloque_par": "", "mere": "", "source": "", "note": "", "note_visee": ""}',
      '',
      'DESCRIPTION :',
      p,
    ].join('\n');
    const brut = await this.genererIA(prompt, 1500, 'taches-langage');
    if (!brut) return [];
    const specs = Ariane.lireTachesLN(brut, {
      familles: new Set(this.famillesIA().map((f) => f.id)),
      defaut: this.settings.familleTacheDefaut || 'action',
    });
    // La source d'une lecture, rattachée à sa fiche Zotero quand une seule
    // convient ; sinon gardée en clair, à choisir dans l'aperçu. À défaut de
    // source, l'intitulé, s'il cite un auteur et une année.
    for (const s of specs) {
      if (s.famille !== 'lecture') continue;
      try {
        const z = this.resoudreSourceLecture(s.source || s.noteVisee)
          || this.resoudreSourceLecture(s.titre, { titre: false });
        if (z) { s.source = '[[' + z.cle + ']]'; s.sourceNom = z.nom; }
      } catch (e) { console.debug('[Ariane] source de la lecture', e); }
    }
    // La note visée devient le livrable de la tâche (une lecture, elle, a sa source).
    for (const s of specs) {
      if (!s.noteVisee || s.famille === 'lecture') continue;
      const n = this.resoudreNoteVisee(s.noteVisee);
      if (n) { s.livrable = '[[' + n.cle + ']]'; s.livrableNom = n.nom; }
    }
    // La tâche mère demandée, retrouvée parmi les tâches existantes : la
    // proposition la montre, à changer ou retirer avant la création.
    for (const s of specs) {
      if (!s.mere) continue;
      const m = await this.tacheExistanteDuTitre(s.mere);
      if (m) { s.mereRef = m.ref; s.mereNom = m.titre; }
    }
    return specs;
  }

  // Une tâche existante désignée en clair : sa référence si elle est écrite
  // (« T070 », « [[T070]] »), sinon l'intitulé le plus proche, par le sens
  // puis par les mots. Les abandonnées ne sont pas candidates. Rend
  // { ref, titre } ou null.
  async tacheExistanteDuTitre(cible) {
    const c = String(cible || '').trim();
    if (!c) return null;
    const taches = this.tachesPourGantt().filter((t) => t.statut !== 'abandonnée');
    const ref = Ariane.refDeLien(c);
    const directe = taches.find((t) => t.ref === ref || t.ref === c);
    if (directe) return { ref: directe.ref, titre: directe.intitule };
    const cand = taches.map((t) => ({ ref: t.ref, titre: t.intitule }));
    const m = (await this.meilleurTitreSem(c, cand)) || Ariane.meilleurTitre(c, cand);
    const t = m && taches.find((x) => x.ref === m.ref);
    return t ? { ref: t.ref, titre: t.intitule } : null;
  }

  // Les notes conceptuelles du coffre : [{ nom (alias), cle (nom de fichier) }].
  _notesConceptuelles() {
    const dossier = String(this.settings.dossierNotesConceptuelles || '').replace(/\/+$/, '');
    if (!dossier) return [];
    return this.app.vault.getMarkdownFiles().filter((f) => f.path.startsWith(dossier + '/'))
      .map((f) => ({ nom: this.aliasConcept(f), cle: f.basename }));
  }

  _blocNotesConceptuelles() {
    const l = this._notesConceptuelles().map((n) => n.nom).filter(Boolean);
    return l.length ? 'Notes conceptuelles du coffre : ' + l.join(' ; ') + '.' : '';
  }

  // La note que désigne un titre : un alias exact, sinon une note conceptuelle
  // aux mêmes mots (pluriel et accents près), sinon une autre note de
  // production presque identique. Jamais une note qui n'en partage que
  // quelques mots : « risque » ne désigne pas « Risque émergent », la tâche
  // crée peut-être une note neuve. Rend { nom, cle } ou null.
  resoudreNoteVisee(cible) {
    const c = String(cible || '').trim();
    if (!c) return null;
    const concepts = this._notesConceptuelles();
    const autres = this.notesPourChoix().filter((x) => !concepts.some((k) => k.cle === x.cle));
    const meilleur = (l, seuil) => {
      let best = null;
      for (const x of l) {
        const s = Math.max(Ariane.memesMots(c, x.nom), Ariane.memesMots(c, x.cle));
        if (s >= seuil && (!best || s > best.s)) best = { x, s };
      }
      return best ? best.x : null;
    };
    return meilleur(concepts, 1) || meilleur(autres, 1) || meilleur(autres, 0.75);
  }

  // Crée les tâches revues, chacune sous sa mère (`mereRef`) s'il y a lieu,
  // puis leurs dépendances : entre tâches de la même description (`apres`,
  // un rang), et vers une tâche existante (`bloquePar`).
  // Rend les références créées, dans l'ordre.
  async creerTachesLN(specs) {
    const refs = [];
    for (const s of specs || []) {
      // Une tâche décochée dans l'aperçu garde son rang (les `apres` des
      // autres y renvoient) mais n'est pas créée.
      if (s.inclus === false) { refs.push(null); continue; }
      const chemin = await this.creerTache({
        intitule: s.titre, famille: s.famille, debut: s.jalon ? '' : s.debut, echeance: s.echeance,
        jalon: s.jalon, priorite: s.priorite,
        source: s.famille === 'lecture' ? s.source : undefined,
        livrable: s.famille !== 'lecture' && s.livrable ? s.livrable : undefined,
      });
      const ref = chemin ? this.refDeChemin(chemin) : null;
      refs.push(ref);
      if (ref && s.mereRef && s.mereRef !== ref) await this.rattacher(ref, s.mereRef);
      if (ref && s.note) { try { await this.ajouterNoteTache(ref, s.note); } catch (e) { /* rien */ } }
    }
    for (let i = 0; i < (specs || []).length; i++) {
      const s = specs[i];
      const ref = refs[i];
      if (!ref) continue;
      if (s.apres != null && refs[s.apres]) await this.creerBlocage(refs[s.apres], ref);
      if (s.bloquePar) {
        const cand = this.tachesPourGantt().filter((t) => !refs.includes(t.ref))
          .map((t) => ({ ref: t.ref, titre: t.intitule }));
        const m = (await this.meilleurTitreSem(s.bloquePar, cand)) || Ariane.meilleurTitre(s.bloquePar, cand);
        if (m) await this.creerBlocage(m.ref, ref);
      }
    }
    return refs.filter(Boolean);
  }

  // La fiche Zotero que désigne une source écrite en clair : sa clé
  // (« @hardyOrganizingRisk…2020 »), une référence auteur-année (« Hardy et
  // al. (2020) »), ou, sauf `titre: false`, son titre. Une seule fiche
  // certaine, sinon null : mieux vaut une source à choisir qu'une source
  // fausse. Rend { cle, nom } ou null.
  resoudreSourceLecture(texte, opts) {
    const t = String(texte || '').trim();
    if (!t) return null;
    const index = this.construireIndexZotero().filter((z) => z.basename.charAt(0) === '@');
    if (!index.length) return null;
    const rendre = (z) => {
      const f = this.app.metadataCache.getFirstLinkpathDest(z.basename, '');
      const fm = f ? ((this.app.metadataCache.getFileCache(f) || {}).frontmatter || {}) : {};
      return { cle: z.basename, nom: Ariane.libelleSource(fm, z.basename) };
    };
    const parCle = (c) => {
      const k = String(c || '').replace(/^\[\[|\]\]$/g, '').replace(/\|.*$/, '').trim().replace(/^@/, '').toLowerCase();
      return k ? index.find((z) => z.basename.slice(1).toLowerCase() === k || String(z.citkey).toLowerCase() === k) : null;
    };
    const cle = parCle(t) || parCle((/@([\w:.-]+)/.exec(t) || [])[1]);
    if (cle) return rendre(cle);
    // Le meilleur titre, à condition qu'aucun autre ne fasse aussi bien.
    const seulMeilleur = (entrees, seuil) => {
      const cand = entrees.map((z) => ({ ref: z.basename, titre: z.titre }));
      const m = Ariane.meilleurTitre(t, cand, seuil);
      if (!m) return null;
      const second = Ariane.meilleurTitre(t, cand.filter((c) => c.ref !== m.ref), seuil);
      return second && second.score >= m.score ? null : entrees.find((z) => z.basename === m.ref);
    };
    const ref = Ariane.refAuteurAnnee(t);
    if (ref) {
      const cands = candidatsSource(ref, index);
      const forts = cands.filter((c) => c.force === 'fort');
      const lot = (forts.length ? forts : cands).map((c) => c.entree);
      if (lot.length === 1) return rendre(lot[0]);
      const z = lot.length ? seulMeilleur(lot, 0.5) : null;
      return z ? rendre(z) : null;
    }
    if (opts && opts.titre === false) return null;
    const z = seulMeilleur(index, 0.75);
    return z ? rendre(z) : null;
  }

  // Résout les sources en clair des tâches « lecture » vers un [[@citekey]] du
  // coffre. Rend [{ ref, avant, apres, titre }] à passer à ModaleRevueLot.
  async resoudreSourcesLecture(refs) {
    const g = this.tachesPourGantt();
    const parRef = new Map(g.map((t) => [t.ref, t]));
    const cibles = ((refs && refs.length) ? refs : g.map((t) => t.ref))
      .map((r) => parRef.get(r))
      .filter((t) => t && t.famille === 'lecture');
    // Candidats : notes du coffre dont le nom commence par « @ ».
    const cand = [];
    for (const f of this.app.vault.getMarkdownFiles()) {
      if (!f.basename.startsWith('@')) continue;
      const fm = (this.app.metadataCache.getFileCache(f) || {}).frontmatter || {};
      const al = [].concat(fm.aliases || []).map(String).filter(Boolean);
      cand.push({ ref: f.basename, titre: (al[0] || f.basename) + ' ' + f.basename });
    }
    if (!cand.length) return [];
    const out = [];
    for (const t of cibles) {
      const fm = (this.app.metadataCache.getFileCache(t.fichier) || {}).frontmatter || {};
      const src = String(this._lireT(fm, 'source') || '').trim();
      if (!src || /\[\[.*\]\]/.test(src)) continue;
      const z = this.resoudreSourceLecture(src);
      const m = z ? { ref: z.cle } : ((await this.meilleurTitreSem(src, cand, 0.5)) || Ariane.meilleurTitre(src, cand, 0.3));
      if (m) out.push({ ref: t.ref, avant: src, apres: '[[' + m.ref + ']]', titre: t.intitule });
    }
    return out;
  }

  // Correspondance SÉMANTIQUE d'un titre parmi des candidats {ref, titre}, via
  // le moteur d'embeddings déjà en place. Encodage à la demande (pas d'index
  // persistant pour l'instant). Rend { ref, score } ou null.
  async meilleurTitreSem(cible, candidats, seuil) {
    if (!candidats || !candidats.length) return null;
    if ((this.settings.suggMoteur || 'hybride') === 'lexical') return null;
    let vs;
    try { vs = await this.encoderTextes([cible].concat(candidats.map((c) => c.titre))); }
    catch (e) { return null; }
    if (!vs || vs.length !== candidats.length + 1) return null;
    let best = null;
    for (let i = 0; i < candidats.length; i += 1) {
      const s = cosinusVecteurs(vs[0], vs[i + 1]);
      if (!best || s > best.score) best = { ref: candidats[i].ref, score: s };
    }
    return (best && best.score >= (seuil == null ? 0.55 : seuil)) ? best : null;
  }

  // Dernier état SAIN de « parent » / « bloque-par » par tâche, pour pouvoir y
  // revenir si une modif manuelle ferme un cycle.
  _rattachDe(ref) {
    const f = this.fichierDeRef(ref);
    const fm = f ? ((this.app.metadataCache.getFileCache(f) || {}).frontmatter || {}) : {};
    return {
      parent: this._lireT(fm, 'parent') || '',
      bloque: [].concat(this._lireT(fm, 'bloque-par') || []),
    };
  }

  semerRattachOk() {
    this._rattachOk = new Map();
    for (const f of this.app.vault.getMarkdownFiles()) {
      const ref = this.refDeChemin(f.path);
      if (ref) this._rattachOk.set(ref, this._rattachDe(ref));
    }
  }

  // Rattrape « Sans échéance » sur les tâches qui ne l'ont pas encore (coffres
  // d'avant l'introduction de la propriété) ou dont la valeur a divergé. Après
  // un premier passage, tout est en phase et la boucle n'écrit plus rien.
  async semerSansEcheance() {
    const kSE = this.cleT('sans-echeance');
    for (const f of this.app.vault.getMarkdownFiles()) {
      if (!this.refDeChemin(f.path)) continue;
      const fm = (this.app.metadataCache.getFileCache(f) || {}).frontmatter || {};
      const v = Ariane.sansEcheanceAEcrire(this._lireT(fm, 'echeance'), this._lireT(fm, 'sans-echeance'));
      if (v === null) continue;
      this.marquerEcriture(f.path);
      try {
        await this.app.fileManager.processFrontMatter(f, (x) => {
          x[kSE] = v;
          x.modifie = new Date().toISOString().slice(0, 10);
        });
      } catch (e) { /* note verrouillée : au prochain passage */ }
    }
  }

  // Complète les propriétés du « noyau » (Ariane.defautsNoyau) sur les notes de
  // tâches qui n'en portent pas encore la clé. Une seule passe, silencieuse,
  // idempotente : jamais d'écriture si rien ne manque, jamais d'écrasement d'une
  // valeur existante, pas de bump de « modifie » (c'est un rattrapage de schéma,
  // pas une modification de sens). Lancée au démarrage — donc toute propriété
  // ajoutée au plugin est rattrapée — et via la commande dédiée. Renvoie le
  // nombre de notes complétées.
  async semerConceptsTache() {
    const defauts = Ariane.defautsNoyau();
    let touchees = 0;
    for (const f of this.app.vault.getMarkdownFiles()) {
      if (!this.refDeChemin(f.path)) continue;
      const fm = (this.app.metadataCache.getFileCache(f) || {}).frontmatter || {};
      const manque = Ariane.conceptsAAmorcer(defauts,
        (c) => this._lireT(fm, c), (c) => this.cleT(c));
      const cles = Object.keys(manque);
      if (!cles.length) continue;
      this.marquerEcriture(f.path);
      try {
        await this.app.fileManager.processFrontMatter(f, (x) => {
          for (const k of cles) if (!(k in x)) x[k] = manque[k];
        });
        touchees += 1;
      } catch (e) { /* note verrouillée : au prochain passage */ }
    }
    return touchees;
  }

  async veillerRattachements(fichier, ref) {
    const actuel = this._rattachDe(ref);
    // Écriture du greffon (déjà validée) : on mémorise et on sort.
    if (this.ecritePlugin(fichier.path)) { this._rattachOk.set(ref, actuel); return; }
    const cycles = Ariane.cyclesDe(this._aretesRattachement());
    const enCycle = cycles.some((c) => c.includes(ref));
    const bon = this._rattachOk.get(ref);
    if (enCycle && bon
      && JSON.stringify([bon.parent, bon.bloque]) !== JSON.stringify([actuel.parent, actuel.bloque])) {
      this.marquerEcriture(fichier.path);
      const kP = this.cleT('parent');
      const kB = this.cleT('bloque-par');
      await this.app.fileManager.processFrontMatter(fichier, (x) => {
        x[kP] = bon.parent;
        x[kB] = bon.bloque;
        x.modifie = new Date().toISOString().slice(0, 10);
      });
      new obsidian.Notice(tr('Modification annulée : ce lien fermait un cycle (rattachements + blocages).'));
      return;
    }
    if (!enCycle) this._rattachOk.set(ref, actuel);
  }

  async creerBlocage(deRef, versRef) {
    if (!deRef || !versRef || deRef === versRef) return false;
    const f = this.app.vault.getMarkdownFiles().find((x) => x.basename === versRef);
    if (!f) return false;
    const fm = (this.app.metadataCache.getFileCache(f) || {}).frontmatter || {};
    const kBP = this.cleT('bloque-par');
    const deja = [].concat(this._lireT(fm, 'bloque-par') || []).map(String);
    if (deja.some((v) => Ariane.refDeLien(v) === deRef)) return false;
    if (this._lienFermeCycle({ de: deRef, vers: versRef, type: 'bloque' })) {
      new obsidian.Notice(tr('Ce lien fermerait un cycle (rattachements + blocages) : refusé.'));
      return false;
    }
    const derive = Ariane.blocageDerive(this._aretesRattachement(), deRef, versRef);
    if (derive) {
      new obsidian.Notice(tr('Blocage dérivé : cette tâche est déjà bloquée par ')
        + derive + tr(' — les filles d’une mère bloquante bloquent avec elle.'));
      return false;
    }
    await this.app.fileManager.processFrontMatter(f, (x) => {
      x[kBP] = deja.concat(['[[' + deRef + ']]']);
      x.modifie = new Date().toISOString().slice(0, 10);
    });
    return true;
  }

  // ── Ressources des tâches ────────────────────────────────────────────────
  //  Ajouter une note ou un fichier ne demande pas d'écrire dans la propriété :
  //  bouton +, glisser-déposer, clic droit dans l'explorateur, commande.
  lienRessource(f, ref) {
    const note = ref ? this.fichierDeRef(ref) : null;
    return this._lienVers(f, note ? note.path : '');
  }

  _lienVers(f, source) {
    return '[[' + this.app.metadataCache.fileToLinktext(f, source || '', f.extension === 'md') + ']]';
  }

  // Ajoute des liens à la liste `cle` d'une note, sans doublon.
  async _ajouterRessourcesA(note, cle, fichiers, lire, etiquette) {
    const liste = (fichiers || []).filter((f) => f && f.path !== note.path);
    if (!liste.length) return 0;
    let n = 0;
    await this.app.fileManager.processFrontMatter(note, (x) => {
      let l = [].concat(lire(x) || []).map(String).filter(Boolean);
      const avant = l.length;
      for (const f of liste) l = Ariane.ressourcesAvec(l, this._lienVers(f, note.path));
      n = l.length - avant;
      x[cle] = l;
      if (n) x.modifie = new Date().toISOString().slice(0, 10);
    });
    new obsidian.Notice(n ? n + tr(' ressource(s) ajoutée(s) à ') + etiquette + '.' : tr('Déjà dans les ressources de ') + etiquette + '.');
    return n;
  }

  async ajouterRessourcesTache(ref, fichiers) {
    const note = this.fichierDeRef(ref);
    if (!note) return 0;
    this.marquerOrigineTache(note.path);
    return this._ajouterRessourcesA(note, this.cleT('ressources'), fichiers, (x) => this._lireT(x, 'ressources'), ref);
  }

  // Choisir une note ou un fichier du coffre.
  choisirRessource(ref, surFichiers) {
    const note = ref ? this.fichierDeRef(ref) : null;
    const items = this.app.vault.getFiles().filter((f) => !note || f.path !== note.path)
      .map((f) => ({ nom: f.path, f }));
    new ChoixListeModal(this.app, tr('Note ou fichier à ajouter…'), items, (it) => {
      if (it) surFichiers([it.f]);
    }).open();
  }

  // Ce qu'un dépôt apporte : des fichiers du coffre, ou du Finder, copiés
  // alors dans le dossier des pièces jointes.
  async _fichiersDuDepot(e, ref) {
    const out = [];
    const d = this.app.dragManager && this.app.dragManager.draggable;
    if (d) {
      if (d.file) out.push(d.file);
      if (Array.isArray(d.files)) out.push(...d.files);
    }
    const note = ref ? this.fichierDeRef(ref) : null;
    const externes = !out.length && e.dataTransfer ? [...e.dataTransfer.files] : [];
    for (const x of externes) {
      const chemin = await this.app.fileManager.getAvailablePathForAttachment(Ariane.nomFichierPiece(x.name), note ? note.path : '');
      const dossier = chemin.includes('/') ? chemin.slice(0, chemin.lastIndexOf('/')) : '';
      if (dossier) await this.assurerDossier(dossier);
      out.push(await this.app.vault.createBinary(chemin, await x.arrayBuffer()));
    }
    return out.filter((f) => f && f.extension);
  }

  // Fait d'un élément une zone de dépôt. En capture : le champ de propriété
  // d'Obsidian y écrirait sinon le texte du lien.
  brancherDepotRessources(el, ref, surFichiers) {
    if (el.dataset.zfaDepotRessources) return;
    el.dataset.zfaDepotRessources = '1';
    const accepte = (e) => !!(this.app.dragManager && this.app.dragManager.draggable)
      || [...((e.dataTransfer && e.dataTransfer.types) || [])].includes('Files');
    el.addEventListener('dragover', (e) => {
      if (!accepte(e)) return;
      e.preventDefault(); e.stopPropagation();
      el.addClass('zfa-ressources-depot');
    }, true);
    el.addEventListener('dragleave', () => el.removeClass('zfa-ressources-depot'), true);
    el.addEventListener('drop', (e) => {
      el.removeClass('zfa-ressources-depot');
      if (!accepte(e)) return;
      e.preventDefault(); e.stopPropagation();
      this._fichiersDuDepot(e, ref).then((l) => { if (l.length) surFichiers(l); })
        .catch((err) => new obsidian.Notice(tr('Ajout impossible : ') + (err && err.message ? err.message : err)));
    }, true);
  }

  // La ligne « Ressources » des propriétés reçoit un bouton + et les dépôts.
  _equiperLigneRessources(row, ref, noteEvenement) {
    const ajouter = (l) => {
      const fait = noteEvenement
        ? this._ajouterRessourcesA(noteEvenement, 'Ressources', l, (x) => x.Ressources, noteEvenement.basename)
        : this.ajouterRessourcesTache(ref, l);
      fait.catch(() => {});
    };
    if (!row.querySelector('.zfa-ressources-ajout')) {
      const b = row.createEl('button', { cls: 'clickable-icon zfa-ressources-ajout',
        attr: { 'aria-label': tr('Ajouter une note ou un fichier') } });
      obsidian.setIcon(b, 'plus');
      b.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); this.choisirRessource(ref, ajouter); });
    }
    this.brancherDepotRessources(row, ref, ajouter);
  }

  // Clic droit sur un fichier : à quelle tâche le donner ?
  choisirTachePourRessource(f) {
    const items = this.tachesPourGantt()
      .filter((t) => t.statut !== 'terminée' && t.statut !== 'abandonnée' && t.fichier && t.fichier.path !== f.path)
      .map((t) => ({ nom: t.intitule + '  (' + t.ref + ')', cle: t.ref }));
    new ChoixListeModal(this.app, tr('Tâche qui se sert de ce fichier…'), items, (it) => {
      if (it) this.ajouterRessourcesTache(it.cle, [f]).catch(() => {});
    }).open();
  }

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

  async retirerBlocage(deRef, versRef) {
    const f = this.app.vault.getMarkdownFiles().find((x) => x.basename === versRef);
    if (!f) return false;
    const fm = (this.app.metadataCache.getFileCache(f) || {}).frontmatter || {};
    const kBP = this.cleT('bloque-par');
    const reste = [].concat(this._lireT(fm, 'bloque-par') || []).map(String)
      .filter((v) => Ariane.refDeLien(v) !== deRef);
    await this.app.fileManager.processFrontMatter(f, (x) => {
      x[kBP] = reste;
      x.modifie = new Date().toISOString().slice(0, 10);
    });
    return true;
  }

  // Les incohérences des tâches, lues dans le frontmatter (plus dans les
  // canvas) : cycles de blocage ou de composition, échéances qui se
  // contredisent, liens vers une note absente.
  recalculerIncoherences() {
    const taches = this.tachesPourGantt();
    const refs = new Set(taches.map((t) => t.ref));
    const bloquants = [];
    const compositions = [];
    const dates = {};
    const morts = new Set();
    for (const t of taches) {
      dates[t.ref] = { debut: t.debut || '', echeance: t.echeance || '' };
      const p = Ariane.refDeLien(t.parent || '');
      if (p) {
        if (refs.has(p)) compositions.push({ de: p, vers: t.ref });
        else morts.add(p);
      }
      for (const b of t.bloquePar || []) {
        const x = Ariane.refDeLien(b);
        if (!x) continue;
        if (refs.has(x)) bloquants.push({ de: x, vers: t.ref });
        else morts.add(x);
      }
    }
    const cycles = Ariane.cyclesDe(bloquants).concat(Ariane.cyclesDe(compositions));
    this._incoherencesTaches = {
      cycles,
      dates: Ariane.datesIncoherentes(bloquants, dates),
      conflits: [],
      morts: [...morts],
    };
    return this._incoherencesTaches;
  }

  // Écrit quelques propriétés d'une tâche, sans toucher au reste.
  async majTache(ref, champs) {
    const f = this.fichierDeRef(ref);
    if (!f) return false;
    const conc = new Set(Ariane.CONCEPTS_TACHE);
    const enPhase = Ariane.champsTacheEnPhase(champs);
    this.marquerOrigineTache(f.path);
    await this.app.fileManager.processFrontMatter(f, (x) => {
      for (const [k, v] of Object.entries(enPhase)) {
        x[conc.has(k) ? this.cleT(k) : k] = v;
      }
      x.modifie = new Date().toISOString().slice(0, 10);
    });
    return true;
  }

  // Le titre d'une tâche EST son premier alias (c'est ce qu'affichent la frise
  // et le canevas). On aligne aussi le titre H1 du corps s'il existe, pour
  // que la note ne se contredise pas.
  async renommerTitreTache(ref, titre) {
    const t = String(titre == null ? '' : titre).trim();
    if (!t) return false;
    const f = this.fichierDeRef(ref);
    if (!f) return false;
    this.marquerEcriture(f.path);
    await this.app.fileManager.processFrontMatter(f, (x) => {
      x.aliases = [t];
      x.modifie = new Date().toISOString().slice(0, 10);
    });
    const avant = await this.app.vault.read(f);
    const lignes = avant.split('\n');
    for (let i = 0; i < lignes.length; i += 1) {
      if (/^# /.test(lignes[i])) { lignes[i] = '# ' + t; break; }
    }
    const apres = lignes.join('\n');
    if (apres !== avant) {
      this.marquerEcriture(f.path);
      await this.app.vault.modify(f, apres);
    }
    return true;
  }

  // Coche / décoche « terminée » : statut et case écrits ensemble.
  async basculerTermine(ref, coche) {
    return this.majTache(ref, coche
      ? { statut: 'terminée', terminee: true }
      : { statut: 'à faire', terminee: false });
  }

  // Met la note d'une tâche à la corbeille et nettoie les renvois des autres
  // tâches vers elle (parent, bloque-par) pour ne pas laisser de liens morts.
  async supprimerTache(ref) {
    const f = this.fichierDeRef(ref);
    if (!f) return false;
    for (const t of this.tachesPourGantt()) {
      if (t.ref === ref) continue;
      const champs = {};
      if (Ariane.refDeLien(t.parent || '') === ref) champs.parent = '';
      const bp = (t.bloquePar || []).filter((b) => Ariane.refDeLien(b) !== ref);
      if (bp.length !== (t.bloquePar || []).length) champs['bloque-par'] = bp;
      if (Object.keys(champs).length) await this.majTache(t.ref, champs);
    }
    this.marquerEcriture(f.path);
    await this.app.fileManager.trashFile(f);
    return true;
  }

  // Fusionner deux tâches : la première est `ref` (sinon on la choisit),
  // la seconde se choisit, puis la fenêtre dit laquelle est gardée.
  ouvrirFusion(ref, apres) {
    const items = (sauf) => this.tachesPourGantt().filter((t) => t.ref !== sauf)
      .map((t) => ({ nom: t.intitule + '  (' + t.ref + ')', cle: t.ref }));
    const seconde = (r1) => {
      const t1 = this.tachesPourGantt().find((t) => t.ref === r1);
      new ChoixListeModal(this.app, tr('Fusionner « ') + ((t1 && t1.intitule) || r1) + tr(' » avec…'),
        items(r1), (it) => { if (it) new ModaleFusionTaches(this, r1, it.cle, apres).open(); }).open();
    };
    if (ref) seconde(ref);
    else new ChoixListeModal(this.app, tr('Première tâche à fusionner…'), items(null), (it) => { if (it) seconde(it.cle); }).open();
  }

  // Ce qu'une tâche apporterait à une fusion, pour la fenêtre de choix.
  async resumeFusion(ref) {
    const f = this.fichierDeRef(ref);
    if (!f) return null;
    const t = this.tachesPourGantt().find((x) => x.ref === ref) || { ref, intitule: ref, creneaux: [], tempsReel: [] };
    const fm = (this.app.metadataCache.getFileCache(f) || {}).frontmatter || {};
    let coms = {};
    let note = '';
    try {
      coms = Ariane.commentairesDuBloc(await this.app.vault.cachedRead(f));
      note = await this.lireNoteTache(ref);
    } catch (e) { /* note illisible : rien à montrer */ }
    const totaux = this.settings.tempsTotalSecondes || {};
    const tempsMin = Math.round(totaux[f.path] != null ? totaux[f.path] / 60 : this.tempsTotalDe(f.path))
      + Math.round(((this._tempsSecondes && this._tempsSecondes.get(f.path)) || 0) / 60);
    return {
      ref, intitule: t.intitule, statut: t.statut, cree: String(fm.cree || ''),
      creneaux: Ariane.creneauxDeTache(t.creneaux).length,
      commentaires: Object.values(coms).filter((x) => String(x || '').trim()).length,
      horsObsidian: (t.tempsReel || []).length,
      enfants: this.tachesPourGantt().filter((x) => Ariane.refDeLien(x.parent || '') === ref).length,
      tempsMin, note: !!note.trim(),
      rappel: !!String(this._lireT(fm, 'rappel-id') || '').trim(),
    };
  }

  // Fusionne `refA` dans `refG`, puis met `refA` à la corbeille. La gardée
  // garde ses propriétés et reçoit : les créneaux de l'absorbée (et leurs
  // événements Agenda, que le push renommera au lieu d'en créer d'autres),
  // les commentaires de séance, le temps hors Obsidian, le temps passé et
  // les sessions de travail, la note de travail (à la suite de la sienne),
  // ses filles et ses blocages, les dates qui lui manquaient, et son rappel
  // si elle n'en avait pas. Les liens vers l'absorbée pointent ensuite vers
  // la gardée.
  async fusionnerTaches(refG, refA) {
    if (!refG || !refA || refG === refA) return false;
    const fG = this.fichierDeRef(refG);
    const fA = this.fichierDeRef(refA);
    if (!fG || !fA) return false;
    const fmDe = (f) => (this.app.metadataCache.getFileCache(f) || {}).frontmatter || {};
    const L = (fm, c) => this._lireT(fm, c);
    const liste = (v) => [].concat(v == null ? [] : v).map(String).filter(Boolean);
    const vide = (v) => v == null || String(v).trim() === '' || (Array.isArray(v) && !v.length);
    const fmG = fmDe(fG);
    const fmA = fmDe(fA);
    const intituleA = ([].concat(fmA.aliases || [])[0]) || refA;
    const cote = async (f, fm) => ({
      creneaux: liste(L(fm, 'creneaux')),
      agendaIds: [].concat(L(fm, 'agenda-id') == null ? [] : L(fm, 'agenda-id')),
      coms: Ariane.commentairesDuBloc(await this.app.vault.read(f)),
      tempsReel: liste(L(fm, 'temps-reel')),
    });
    const plan = Ariane.fusionCreneaux(await cote(fG, fmG), await cote(fA, fmA));

    // La note de travail de l'absorbée, à la suite.
    const noteA = await this.lireNoteTache(refA);
    if (noteA.trim()) {
      const noteG = await this.lireNoteTache(refG);
      const tete = '*' + tr('Repris de ') + refA + ' (' + intituleA + ')' + tr(', fusionnée le ')
        + jourIsoDe(new Date()) + '.*';
      await this.ecrireNoteTache(refG, (noteG.trim() ? noteG.trim() + '\n\n---\n\n' : '') + tete + '\n\n' + noteA.trim());
    }

    const champs = { creneaux: plan.creneaux, 'agenda-id': plan.agendaIds, 'temps-reel': plan.tempsReel };
    for (const c of ['debut', 'echeance', 'temps-estime', 'source', 'livrable', 'fichier']) {
      if (vide(L(fmG, c)) && !vide(L(fmA, c))) champs[c] = L(fmA, c);
    }
    if (champs.echeance && !vide(L(fmA, 'heure'))) champs.heure = L(fmA, 'heure');
    const ressourcesA = [].concat(L(fmA, 'ressources') || []);
    if (ressourcesA.length) {
      champs.ressources = ressourcesA.reduce((l, x) => Ariane.ressourcesAvec(l, String(x)), [].concat(L(fmG, 'ressources') || []));
    }
    // Le rappel : celui que les deux partagent (doublon venu du même rappel),
    // ou celui de l'absorbée quand la gardée n'en a pas, reste en place.
    const ridG = String(L(fmG, 'rappel-id') || '').trim();
    const ridA = String(L(fmA, 'rappel-id') || '').trim();
    if (ridA && (!ridG || ridA === ridG)) {
      if (!ridG) champs['rappel-id'] = ridA;
      (this._rappelsEpargnes || (this._rappelsEpargnes = new Set())).add(ridA);
    }
    // Mère et blocages de l'absorbée, sans boucle sur la gardée.
    const pG = Ariane.refDeLien(L(fmG, 'parent') || '');
    const pA = Ariane.refDeLien(L(fmA, 'parent') || '');
    if (pG === refA || (!pG && pA)) {
      const p = pA && pA !== refG ? pA : '';
      if (!p || !this._lienFermeCycle({ de: p, vers: refG, type: 'hier' })) champs.parent = p ? '[[' + p + ']]' : '';
    }
    const bpAvant = liste(L(fmG, 'bloque-par'));
    const bp = bpAvant.concat(liste(L(fmA, 'bloque-par'))).map((b) => Ariane.refDeLien(b))
      .filter((r, i, l) => r && r !== refA && r !== refG && l.indexOf(r) === i);
    if (bp.length !== bpAvant.length || bpAvant.some((b) => [refA, refG].includes(Ariane.refDeLien(b)))) {
      champs['bloque-par'] = bp.map((r) => '[[' + r + ']]');
    }
    this.marquerEcriture(fG.path);
    await this.majTache(refG, champs);
    // Le bloc des sessions se réécrit sur les créneaux réunis : attendre que
    // le cache les voie, sinon les commentaires des créneaux venus de
    // l'absorbée seraient écartés.
    for (let i = 0; i < 40; i += 1) {
      if (Ariane.creneauxDeTache(liste(L(fmDe(fG), 'creneaux'))).length === plan.creneaux.length) break;
      await new Promise((r) => setTimeout(r, 50));
    }
    await this.majBlocCreneaux(fG, { coms: plan.coms });

    // Les filles et les tâches bloquées par l'absorbée passent à la gardée.
    for (const t of this.tachesPourGantt()) {
      if (t.ref === refA || t.ref === refG) continue;
      if (Ariane.refDeLien(t.parent || '') === refA) await this.rattacher(t.ref, refG);
      const bpt = (t.bloquePar || []).map((b) => Ariane.refDeLien(b));
      if (bpt.includes(refA)) {
        const n = bpt.map((r) => (r === refA ? refG : r)).filter((r, i, l) => r && l.indexOf(r) === i);
        await this.majTache(t.ref, { 'bloque-par': n.map((r) => '[[' + r + ']]') });
      }
    }

    await this._transfererTemps(fA.path, fG);
    await this._reciblerLiens(refA, refG, fA.path);

    // Ses événements Agenda sont désormais ceux de la gardée ; son rappel,
    // s'il est repris, est épargné (_rappelsEpargnes).
    await this.supprimerTache(refA);
    if (this._journalPret && this._journalTampon) this._journalNoter(refG, [{ champ: 'fusion', avant: refA, apres: refG }], 'ariane');
    if (this._relancerPushAgenda) this._relancerPushAgenda(1500);
    return true;
  }

  // Le temps passé et les sessions de travail d'une note rejoignent une autre.
  async _transfererTemps(cheminA, fG) {
    const cheminG = fG.path;
    const totaux = this.settings.tempsTotalSecondes || (this.settings.tempsTotalSecondes = {});
    const sec = (c) => (totaux[c] != null ? totaux[c] : Math.round(this.tempsTotalDe(c) * 60));
    const secA = sec(cheminA);
    if (secA > 0) {
      totaux[cheminG] = sec(cheminG) + secA;
      const prop = this.settings.tempsPropriete || 'temps-passe';
      this.marquerEcriture(cheminG);
      await this.app.fileManager.processFrontMatter(fG, (x) => { x[prop] = Math.round(totaux[cheminG] / 60); });
    }
    delete totaux[cheminA];
    if (this._tempsSecondes && this._tempsSecondes.has(cheminA)) {
      this._tempsSecondes.set(cheminG, (this._tempsSecondes.get(cheminG) || 0) + this._tempsSecondes.get(cheminA));
      this._tempsSecondes.delete(cheminA);
    }
    const h = this.settings.tempsHistorique || {};
    for (const [jour, m] of Object.entries(h)) {
      if (!m || m[cheminA] == null) continue;
      m[cheminG] = (Number(m[cheminG]) || 0) + (Number(m[cheminA]) || 0);
      delete m[cheminA];
      if (this.marquerJourSale) this.marquerJourSale(jour);
    }
    // Les fichiers du jour : le relevé du compteur et les sessions. Les
    // sessions en mémoire sont les mêmes objets, renommées du même coup.
    if (this.joursAvecDonnees) {
      for (const jour of await this.joursAvecDonnees()) {
        const o = await this.donneesJour(jour);
        let touche = false;
        if (o.temps && o.temps[cheminA] != null) {
          o.temps[cheminG] = (Number(o.temps[cheminG]) || 0) + (Number(o.temps[cheminA]) || 0);
          delete o.temps[cheminA];
          touche = true;
        }
        for (const s of o.sessions || []) if (s && s.chemin === cheminA) { s.chemin = cheminG; touche = true; }
        if (touche) this.marquerJourSale(jour);
      }
    }
    this._renommerSessions(cheminA, cheminG);
    await this.saveSettings();
  }

  // Les liens [[refA…]] des notes du coffre deviennent [[refG…]].
  async _reciblerLiens(refA, refG, cheminA) {
    const liens = this.app.metadataCache.resolvedLinks || {};
    const motif = new RegExp('\\[\\[((?:[^\\]|#\\n]*/)?)' + echapperRegex(refA) + '(?=[\\]|#])', 'g');
    for (const [source, cibles] of Object.entries(liens)) {
      if (source === cheminA || !cibles || !cibles[cheminA]) continue;
      const f = this.app.vault.getAbstractFileByPath(source);
      if (!(f instanceof obsidian.TFile)) continue;
      this.marquerEcriture(f.path);
      await this.app.vault.process(f, (texte) => texte.replace(motif, (m, dossier) => '[[' + dossier + refG));
    }
  }

  // Écrit en une passe les dates rendues par decalerSousArbre ou cascadeAval.
  async ecrireDatesTaches(changements) {
    const parRef = new Map(this.tachesPourGantt().map((t) => [t.ref, t.fichier]));
    let n = 0;
    for (const c of changements || []) {
      const f = parRef.get(c.ref);
      if (!f) continue;
      const fm = (this.app.metadataCache.getFileCache(f) || {}).frontmatter || {};
      const kD = this.cleT('debut');
      const kE = this.cleT('echeance');
      if (String(this._lireT(fm, 'debut') || '') === c.debut
        && String(this._lireT(fm, 'echeance') || '') === c.echeance) continue;
      await this.app.fileManager.processFrontMatter(f, (x) => {
        x[kD] = c.debut ? c.debut : null;
        x[kE] = c.echeance ? c.echeance : null;
        x.modifie = new Date().toISOString().slice(0, 10);
      });
      n += 1;
    }
    return n;
  }

  // La référence d'une tâche, déduite du chemin : toute note du dossier des
  // tâches, plus les anciennes références « T26-xxx » où qu'elles soient.
  refDeChemin(chemin) {
    return Ariane.refDepuisChemin(chemin, this.dossierT);
  }

  // Les fiches Zotero du coffre, prêtes pour une recherche approchée. On les
  // reconnaît à leur clé de citation plutôt qu'à leur dossier, qui varie.
  sourcesZoteroPourChoix() {
    const out = [];
    for (const f of this.app.vault.getMarkdownFiles()) {
      const fm = (this.app.metadataCache.getFileCache(f) || {}).frontmatter || {};
      // Une fiche de source se reconnaît largement : nom en « @… », ou l'une
      // des clés d'identification Zotero, quel que soit le format.
      const estSource = f.basename.charAt(0) === '@'
        || fm.citationKey != null || fm['citation-key'] != null
        || fm.citekey != null || fm['zotero-key'] != null
        || fm.type === 'source' || fm.type === 'reference';
      if (!estSource) continue;
      const alias = [].concat(fm.aliases || []).map(String).filter(Boolean);
      out.push({
        nom: Ariane.libelleSource(fm, f.basename) + (alias.length ? '  ⟨' + alias.join(' · ') + '⟩' : ''),
        cle: f.basename,
      });
    }
    out.sort((a, b) => a.nom.localeCompare(b.nom, 'fr'));
    return out;
  }

  // Interroge Spotlight pour les deux dates d'un fichier externe. mdls est
  // fourni par macOS et ne demande aucune installation. Avec -raw les valeurs
  // sont séparées par un octet nul ; un fichier absent ou non indexé ne rend
  // rien qui ressemble à une date, et le filtre le laisse tomber.
  async metadonneesFichier(chemin) {
    const path = require('path');
    let abs = chemin.startsWith('~/')
      ? path.join(require('os').homedir(), chemin.slice(2))
      : chemin;
    if (/^file:/.test(abs)) { try { abs = require('url').fileURLToPath(abs); } catch (e) { abs = abs.replace(/^file:\/\//, ''); } }
    // Hors Mac, pas de Spotlight : les dates du système de fichiers (le
    // dernier accès tient lieu de dernière ouverture).
    if (!obsidian.Platform.isMacOS) {
      try {
        const st = await require('fs').promises.stat(abs);
        const j = (d) => (d && !isNaN(d) ? new Date(d).toISOString().slice(0, 10) : '');
        return { modifie: j(st.mtime), ouvert: j(st.atime) };
      } catch (e) { return null; }
    }
    return new Promise((resolve) => {
      require('child_process').execFile('mdls', [
        '-raw', '-name', 'kMDItemContentModificationDate',
        '-name', 'kMDItemLastUsedDate', abs,
      ], (err, sortie) => {
        if (err || !sortie) return resolve(null);
        const dates = String(sortie).split('\0')
          .map((x) => x.trim())
          .map((x) => (/^\d{4}-\d{2}-\d{2}/.test(x) ? x.slice(0, 10) : ''));
        if (!dates[0] && !dates[1]) return resolve(null);
        resolve({ modifie: dates[0] || '', ouvert: dates[1] || '' });
      });
    });
  }

  // Rassemble ce que le bloc a besoin de savoir et que seule l'application
  // connaît : les deux URI d'une lecture, les deux dates d'un fichier externe.
  // Le calcul des URI réemploie cleAttachement, déjà écrite pour le volet des
  // références : la clé de la pièce jointe ne se déduit pas de la clé de
  // citation, elle se lit dans la fiche.
  async accesTache(fm) {
    const c = Ariane.champTache(fm);
    if (c.retenu === 'fichier') return this.metadonneesFichier(String(fm.fichier).trim());
    if (c.retenu !== 'source') return null;
    const base = String(fm.source).replace(/^\[\[|\]\]$/g, '').replace(/\|.*$/, '').trim();
    const f = this.app.vault.getMarkdownFiles().find((x) => x.basename === base);
    if (!f) return null;
    const fms = (this.app.metadataCache.getFileCache(f) || {}).frontmatter || {};
    const out = {};
    const cle = await this.cleAttachement(f);
    if (cle) {
      out.uriPdf = 'obsidian://zotflow?type=open-attachment&libraryID='
        + encodeURIComponent(fms['library-id'] || '') + '&key=' + encodeURIComponent(cle);
    }
    if (fms['zotero-key']) {
      out.uriZotero = 'zotero://select/library/items/' + String(fms['zotero-key']).trim();
    }
    return (out.uriPdf || out.uriZotero) ? out : null;
  }

  // Réécrit le bloc marqué de la note. Il se pose sous le titre s'il n'existe
  // pas encore, et disparaît si la tâche cesse de désigner quoi que ce soit.
  async majBlocTache(file) {
    if (!this.refDeChemin(file.path)) return false;
    const cache = this.app.metadataCache.getFileCache(file);
    const fmBrut = (cache && cache.frontmatter) || {};
    const fm = Object.assign({}, fmBrut, {
      source: this._lireT(fmBrut, 'source'),
      livrable: this._lireT(fmBrut, 'livrable'),
      fichier: this._lireT(fmBrut, 'fichier'),
    });
    const meta = await this.accesTache(fm);
    const interieur = Ariane.blocTache(fm, meta);
    const bloc = interieur ? ZFA_TACHE_DEBUT + '\n' + interieur + '\n' + ZFA_TACHE_FIN : '';
    const avant = await this.app.vault.read(file);
    let texte = avant;
    const debut = texte.indexOf(ZFA_TACHE_DEBUT);
    const fin = texte.indexOf(ZFA_TACHE_FIN);
    if (debut !== -1 && fin > debut && bloc) {
      texte = texte.slice(0, debut) + bloc + texte.slice(fin + ZFA_TACHE_FIN.length);
    } else if (debut !== -1 && fin > debut) {
      // Plus rien à montrer : le bloc part, et la ligne vide qu'il occupait.
      texte = texte.slice(0, debut).replace(/\n{2,}$/, '\n\n')
        + texte.slice(fin + ZFA_TACHE_FIN.length).replace(/^\n+/, '');
    } else if (bloc) {
      texte = texte.replace(/^(# .*\n)/m, '$1\n' + bloc + '\n');
    }
    // Ne rien écrire quand rien ne change : c'est ce qui empêche l'écoute qui
    // appelle cette méthode de se rappeler elle-même sans fin.
    if (texte === avant) return false;
    await this.app.vault.modify(file, texte);
    return true;
  }

  // Édite la liste des créneaux d'une tâche. { avant } = chaîne de l'entrée
  // ciblée (vide = ajout). { debut, fin } nuls = suppression de `avant`.
  //
  // Sérialisé PAR FICHIER : la fonction lit `metadataCache` puis retire
  // `avant` par égalité de chaîne. Deux appels rapprochés sur la même tâche
  // (un glissé suivi d'un redimensionnement avant que le premier n'ait fini
  // d'écrire, ou un geste qui chevauche la relève Apple Agenda) lisaient
  // chacun le même instantané pas encore à jour : le second ne retrouvait
  // plus `avant` dans une liste déjà modifiée par le premier, le filtre ne
  // retirait rien, et le créneau se retrouvait dédoublé au lieu de se
  // déplacer. En chaînant sur une promesse par chemin de fichier, chaque
  // appel ne lit le cache qu'une fois le précédent réellement retombé.
  async majCreneau(ref, chg) {
    const f = this.fichierDeRef(ref);
    if (!f) return false;
    if (!this._creneauxEnCours) this._creneauxEnCours = new Map();
    const chemin = f.path;
    const precedente = this._creneauxEnCours.get(chemin) || Promise.resolve();
    const suite = precedente.then(() => this._majCreneauImpl(f, chg), () => this._majCreneauImpl(f, chg));
    this._creneauxEnCours.set(chemin, suite.catch(() => {}));
    return suite;
  }

  async _majCreneauImpl(f, { avant, debut, fin }) {
    const cle = this.cleT('creneaux');
    const fm = (this.app.metadataCache.getFileCache(f) || {}).frontmatter || {};
    let liste = [].concat(this._lireT(fm, 'creneaux') || []).map(String).filter(Boolean);
    const nouv = (debut && fin) ? Ariane.formatCreneau(debut, fin) : '';
    if (avant) {
      liste = liste.filter((x) => x.trim() !== String(avant).trim());
      if (nouv) liste.push(nouv);
    } else if (nouv) {
      liste.push(nouv);
    }
    // Dédoublonnage + tri par début.
    liste = Ariane.creneauxDeTache(liste).map((c) => c.brut);
    this.marquerEcriture(f.path);
    await this.app.fileManager.processFrontMatter(f, (x) => {
      if (liste.length) x[cle] = liste; else delete x[cle];
      x.modifie = new Date().toISOString().slice(0, 10);
    });
    // Le commentaire d'une session déplacée la suit ; celui d'une session
    // supprimée disparaît (majBlocCreneaux recueille et re-place).
    await this.majBlocCreneaux(f, { de: avant, vers: nouv });
    // Les descendantes retenues pour cette séance la suivent (ou la perdent).
    await this.propagerSeances(this.refDeChemin(f.path), { creneaux: liste });
    // marquerEcriture ci-dessus fait taire l'écoute metadataCache.changed → il
    // faut relancer le push explicitement pour que les gestes de la vue
    // calendrier (glisser / redimensionner / créer un créneau) se synchronisent.
    if (this._relancerPushAgenda) this._relancerPushAgenda(1500);
    return true;
  }

  // Réécrit la section « ## Sessions » balisée de la note (idempotent, sur le
  // modèle de majBlocTache). Se pose sous le bloc d'accès s'il existe, sinon
  // sous le # Titre ; disparaît quand la tâche n'a plus de créneau.
  // opts : { de, vers } fait suivre le commentaire d'une session déplacée
  // (vers vide = session supprimée) ; { coms } remplace la carte complète ;
  // { seances } la propriété « Séances » tout juste écrite, que le cache
  // ne voit pas encore.
  async majBlocCreneaux(file, opts) {
    if (!this.refDeChemin(file.path)) return false;
    const fm = (this.app.metadataCache.getFileCache(file) || {}).frontmatter || {};
    const liste = [].concat(this._lireT(fm, 'creneaux') || []).map(String).filter(Boolean);
    const stats = Ariane.statsCreneaux(liste, new Date().toISOString());
    // Commentaires relus de l'ancien bloc AVANT réécriture, puis ajustés.
    const avant = await this.app.vault.read(file);
    const coms = Ariane.commentairesDuBloc(avant);
    const o = opts || {};
    if (o.coms) {
      for (const k of Object.keys(coms)) delete coms[k];
      Object.assign(coms, o.coms);
    }
    if (o.de) {
      const deCle = Ariane.cleCommentaire(o.de);
      const versCle = o.vers ? Ariane.cleCommentaire(o.vers) : '';
      if (deCle && deCle !== versCle && coms[deCle] !== undefined) {
        const txt = coms[deCle];
        delete coms[deCle];
        if (versCle) coms[versCle] = txt;
      }
    }
    const seances = o.seances || [].concat(this._lireT(fm, 'seances') || []).map(String);
    const interieur = Ariane.blocCreneaux(liste, stats, coms,
      [].concat(this._lireT(fm, 'temps-reel') || []).map(String), seances);
    const bloc = interieur ? ZFA_CRENEAUX_DEBUT + '\n' + interieur + '\n' + ZFA_CRENEAUX_FIN : '';
    let texte = avant;
    const d = texte.indexOf(ZFA_CRENEAUX_DEBUT);
    const f = texte.indexOf(ZFA_CRENEAUX_FIN);
    if (d !== -1 && f > d) {
      texte = texte.slice(0, d) + bloc + texte.slice(f + ZFA_CRENEAUX_FIN.length);
      // Bloc vidé : retirer aussi la ligne blanche résiduelle.
      if (!bloc) texte = texte.replace(/\n{3,}/g, '\n\n');
    } else if (bloc) {
      // Après le bloc d'accès s'il existe, sinon après le # Titre.
      if (texte.indexOf(ZFA_TACHE_FIN) !== -1) {
        texte = texte.replace(ZFA_TACHE_FIN, ZFA_TACHE_FIN + '\n\n' + bloc);
      } else {
        texte = texte.replace(/^(# .*\n)/m, '$1\n' + bloc + '\n');
      }
    }
    if (texte === avant) return false;
    this.marquerEcriture(file.path);
    await this.app.vault.modify(file, texte);
    return true;
  }

  // Écrit le commentaire d'une session (cleCommentaire), ou l'efface quand le
  // texte est vide. Ne touche qu'au bloc balisé, pas au frontmatter.
  async majCommentaireCreneau(ref, brut, texte) {
    const f = this.fichierDeRef(ref);
    if (!f) return false;
    const cle = Ariane.cleCommentaire(brut);
    if (!cle) return false;
    const avant = await this.app.vault.read(f);
    const coms = Ariane.commentairesDuBloc(avant);
    const t = String(texte || '').trim();
    if (t) coms[cle] = t; else delete coms[cle];
    const r = await this.majBlocCreneaux(f, { coms });
    await this.propagerSeances(ref, { coms });
    return r;
  }

  // Les séances de `origine` reportées chez ses descendantes (voir
  // projectionSeances, 11i) : chaque tâche concernée reçoit dans « Séances »
  // exactement les créneaux qui lui reviennent de cette origine, et son
  // tableau « Sessions » suit. Rien ne s'écrit qui ne change, ce qui arrête
  // l'écoute des notes que ces écritures déclenchent. Une origine disparue
  // retire tout ce qu'elle avait laissé.
  // opts : { creneaux, coms } quand l'appelant vient de les écrire et que le
  // cache ne les voit pas encore.
  async propagerSeances(origine, opts) {
    if (!origine) return 0;
    const o = opts || {};
    const f = this.fichierDeRef(origine);
    let creneaux = [];
    let coms = {};
    if (f) {
      const fm = (this.app.metadataCache.getFileCache(f) || {}).frontmatter || {};
      creneaux = o.creneaux || [].concat(this._lireT(fm, 'creneaux') || []).map(String).filter(Boolean);
      coms = o.coms || Ariane.commentairesDuBloc(await this.app.vault.read(f));
    }
    const taches = this.tachesPourGantt();
    const voulu = Ariane.projectionSeances(origine, taches, creneaux, coms);
    const deCetteOrigine = (l) => { const x = Ariane.lireSeance(l); return !!x && x.origine === origine; };
    let n = 0;
    for (const t of taches) {
      const avant = t.seances || [];
      if (!voulu.has(t.ref) && !avant.some(deCetteOrigine)) continue;
      const apres = Ariane.seancesReconciliees(avant, origine, voulu.get(t.ref));
      if (JSON.stringify(apres) === JSON.stringify(avant)) continue;
      await this.ecrireSeances(t.fichier, apres);
      n += 1;
    }
    return n;
  }

  // Écrit la propriété « Séances » d'une tâche (supprimée quand vide), puis
  // son tableau « Sessions ». Pas de date de modification : c'est une
  // mémoire, la tâche n'a pas été touchée.
  async ecrireSeances(f, liste) {
    const cle = this.cleT('seances');
    this.marquerEcriture(f.path);
    await this.app.fileManager.processFrontMatter(f, (x) => {
      if (liste.length) x[cle] = liste; else delete x[cle];
    });
    await this.majBlocCreneaux(f, { seances: liste });
  }

  // Toutes les séances du coffre reportées une fois, au démarrage : celles
  // tenues avant que les descendantes n'en gardent mémoire, et celles qu'une
  // note venue d'ailleurs aurait changées. Seules les tâches dont un
  // commentaire de créneau retient une sous-tâche, ou qui gardent déjà une
  // séance empruntée, sont reprises.
  async rattraperSeances() {
    const origines = new Set();
    for (const t of this.tachesPourGantt()) {
      for (const x of Ariane.seancesDeTache(t.seances)) origines.add(x.origine);
      if (!t.creneaux.length || !t.fichier) continue;
      const coms = Ariane.commentairesDuBloc(await this.app.vault.cachedRead(t.fichier));
      if (Object.values(coms).some((c) => Ariane.seanceDuCommentaire(c).refs.length)) origines.add(t.ref);
    }
    let n = 0;
    for (const o of origines) n += await this.propagerSeances(o);
    return n;
  }

  // Après un changement dans la note de `ref` : ses propres séances, celles
  // dont elle garde un créneau (elle a pu quitter la lignée), et celles de
  // ses ascendantes (elle a pu y entrer).
  async veillerSeances(ref) {
    const taches = this.tachesPourGantt();
    const t = taches.find((x) => x.ref === ref);
    const origines = new Set([ref]);
    for (const x of Ariane.seancesDeTache(t ? t.seances : [])) origines.add(x.origine);
    const parent = new Map(taches.map((x) => [x.ref, Ariane.refDeLien(x.parent || '')]));
    for (let p = parent.get(ref); p && !origines.has(p); p = parent.get(p)) origines.add(p);
    for (const o of origines) await this.propagerSeances(o);
  }

  // --- Affichage des tâches : habillage des notes de tâche ouvertes (visuel),
  // et harmonisation ponctuelle des noms de colonnes dans les .base. ---
  installerAffichageTaches() {
    let minuteur = null;
    const planifier = () => {
      clearTimeout(minuteur);
      minuteur = setTimeout(() => {
        try { this.habillerNotesTache(); } catch (e) { /* sans gravité */ }
      }, 150);
    };
    for (const ev of ['layout-change', 'active-leaf-change', 'file-open']) {
      this.registerEvent(this.app.workspace.on(ev, planifier));
    }
    this.registerEvent(this.app.metadataCache.on('resolved', planifier));
    const cont = this.app.workspace.containerEl;
    if (cont && typeof MutationObserver !== 'undefined') {
      const obs = new MutationObserver(planifier);
      obs.observe(cont, { childList: true, subtree: true });
      this.register(() => obs.disconnect());
    }
    this.app.workspace.onLayoutReady(planifier);
    this.app.workspace.onLayoutReady(() => {
      this.harmoniserNomsColonnesBases().catch(() => { /* sans gravité */ });
    });
  }

  // Pose, dans chaque fichier .base du coffre, un `displayName` sans préfixe
  // pour les colonnes de propriété de tâche préfixées. Écrit le fichier une
  // seule fois (idempotent), n'écrase jamais un displayName choisi à la main,
  // et ne touche qu'au bloc `properties:` (le reste du .base reste octet pour
  // octet — indispensable pour arianeArtPlan et consorts).
  async harmoniserNomsColonnesBases() {
    const pre = this.settings.prefixeTaches || '';
    if (!pre) return;
    const fichiers = this.app.vault.getFiles().filter((f) => f && f.extension === 'base');
    for (const f of fichiers) {
      let texte;
      try { texte = await this.app.vault.read(f); } catch (e) { continue; }
      let base;
      try { base = obsidian.parseYaml(texte) || {}; } catch (e) { continue; }
      const plan = Ariane.planHarmonisationBase(base, pre);
      if (!plan.ajouts.length) continue;
      const sortie = Ariane.insererProprietesBase(texte, plan.ajouts);
      if (!sortie || sortie === texte) continue;
      try { await this.app.vault.modify(f, sortie); } catch (e) { /* sans gravité */ }
    }
  }

  // Ajoute la classe zfa-note-tache au conteneur d'une note de tâche ouverte,
  // pour l'habillage CSS optionnel des propriétés + contenu. Vaut aussi pour
  // les fenêtres de survol (« page preview »), qui ne sont pas des vues.
  habillerNotesTache() {
    const masquer = this.settings.masquerPrefixeAffichage !== false;
    const skin = this.settings.styleNoteTache === true;
    // Toutes les formes possibles d'une clé de propriété -> concept (minuscule,
    // Obsidian normalise data-property-key en minuscule).
    const pre = this.settings.prefixeTaches || '';
    const parCle = new Map();
    for (const con of Ariane.CONCEPTS_TACHE) {
      const lab = Ariane.libelleConcept(con);
      for (const v of [this.cleT(con), con, lab, pre + con, pre + lab]) {
        if (v) parCle.set(String(v).toLowerCase(), con);
      }
    }
    const clesFamille = new Set();
    for (const f of (this.settings.famillesTaches || [])) {
      for (const p of (f && f.proprietes) || []) {
        if (p && p.cle) clesFamille.add(String(p.cle).toLowerCase());
      }
    }
    const ctx = { masquer, skin, parCle, clesFamille };

    for (const leaf of this.app.workspace.getLeavesOfType('markdown')) {
      const vue = leaf && leaf.view;
      if (!vue || !vue.contentEl) continue;
      const estTache = !!(vue.file && this.refDeChemin(vue.file.path));
      this._habillerConteneur(vue.contentEl, estTache, ctx, estTache ? this.refDeChemin(vue.file.path) : '');
      if (!estTache && vue.file) this._equiperNoteEvenement(vue.contentEl, vue.file);
    }
    // Fenêtres de survol : pas de fichier accessible, on reconnaît la tâche à
    // son entête (type: tache, ou au moins deux propriétés de tâche).
    for (const pop of document.querySelectorAll('.hover-popover, .popover')) {
      const cont = pop.querySelector(
        '.markdown-reading-view, .markdown-preview-view, .markdown-source-view') || pop;
      this._habillerConteneur(cont, this._conteneurEstTache(cont, parCle), ctx);
    }
  }

  // Une note d'événement reçoit, comme une tâche, ses ressources d'un geste.
  _equiperNoteEvenement(contEl, f) {
    const fm = (this.app.metadataCache.getFileCache(f) || {}).frontmatter;
    if (!fm || !Ariane.idEvenementDe(fm)) return;
    for (const row of contEl.querySelectorAll('.metadata-property')) {
      if (String(row.dataset.propertyKey || '').toLowerCase() === 'ressources') this._equiperLigneRessources(row, '', f);
    }
  }

  // Le conteneur ressemble-t-il à une note de tâche ? (utilisé quand on n'a
  // pas le chemin du fichier, p. ex. une fenêtre de survol.)
  _conteneurEstTache(el, parCle) {
    const rows = el.querySelectorAll('.metadata-property');
    if (!rows.length) return false;
    let n = 0;
    for (const row of rows) {
      const k = String(row.dataset.propertyKey || '').toLowerCase();
      if (k === 'type') {
        const v = row.querySelector('.metadata-property-value');
        const t = v ? String(v.textContent || '').trim().toLowerCase() : '';
        if (t === 'tache' || t === 'tâche') return true;
      }
      if (parCle.has(k)) { n += 1; if (n >= 2) return true; }
    }
    return false;
  }

  // Applique (ou retire) l'habillage tâche sur un conteneur : classes, tags de
  // concept sur les lignes de propriété, icônes, regroupement en zones.
  _habillerConteneur(contEl, estTache, ctx, ref) {
    contEl.toggleClass('zfa-note-tache', estTache);
    contEl.toggleClass('zfa-note-tache-skin', estTache && ctx.skin);
    if (!estTache) return;
    for (const row of contEl.querySelectorAll('.metadata-property')) {
      let cle = String(row.dataset.propertyKey || '').toLowerCase();
      if (!ctx.parCle.has(cle)) {
        const kel = row.querySelector('.metadata-property-key-input, .metadata-property-key');
        const txt = kel ? String(kel.value || kel.textContent || '').trim().toLowerCase() : '';
        if (txt && ctx.parCle.has(txt)) cle = txt;
      }
      const con = ctx.parCle.get(cle);
      if (!con) { if (row.dataset.zfaConcept) delete row.dataset.zfaConcept; continue; }
      row.dataset.zfaConcept = con;
      if (con === 'ressources' && ref) this._equiperLigneRessources(row, ref);
      const cleEl = row.querySelector('.metadata-property-key');
      if (cleEl) {
        if (ctx.masquer) cleEl.dataset.zfaLabel = this.libelleColonne(this.cleT(con));
        else if (cleEl.dataset.zfaLabel) delete cleEl.dataset.zfaLabel;
      }
      const icEl = row.querySelector('.metadata-property-icon');
      if (icEl && icEl.dataset.zfaIc !== con) {
        try { obsidian.setIcon(icEl, Ariane.iconeConcept(con)); } catch (e) { /* rien */ }
        icEl.dataset.zfaIc = con;
      }
    }
    if (ref) this._masquerChampsFamille(contEl, ref, ctx);
    if (ctx.skin) {
      for (const cont of contEl.querySelectorAll('.metadata-properties')) {
        try { this._grouperProprietes(cont, ctx.clesFamille); } catch (e) { /* rien */ }
      }
      try { this._habillerSessions(contEl); } catch (e) { /* rien */ }
    }
  }

  // Les champs vides d'une autre famille ne s'affichent pas. Rien n'est retiré
  // de la note : un champ rempli, ou de la bonne famille, reste visible.
  _masquerChampsFamille(contEl, ref, ctx) {
    const f = this.fichierDeRef(ref);
    const fm = f ? ((this.app.metadataCache.getFileCache(f) || {}).frontmatter || {}) : {};
    const s = this.settings;
    const pre = s.prefixeTaches || '';
    const id = Ariane.familleTache(Object.assign({}, fm, {
      famille: this._lireT(fm, 'famille'), source: this._lireT(fm, 'source'),
      livrable: this._lireT(fm, 'livrable'), fichier: this._lireT(fm, 'fichier'),
    }), s.famillesTaches, s.familleTacheDefaut);
    const famille = this.familleDe(id);
    const nues = new Set([...ctx.clesFamille].map((c) => Ariane.cleFamilleNue(c, pre)));
    for (const row of contEl.querySelectorAll('.metadata-property')) {
      const cpt = row.dataset.zfaConcept || '';
      const brute = String(row.dataset.propertyKey || '');
      const nue = Ariane.cleFamilleNue(brute, pre);
      const standard = ['source', 'livrable', 'fichier'].includes(cpt);
      if (!standard && (cpt || !nues.has(nue))) { row.classList.remove('zfa-champ-famille-masque'); continue; }
      const cleFm = Object.keys(fm).find((k) => k.toLowerCase() === brute.toLowerCase());
      const valeur = standard ? this._lireT(fm, cpt) : (cleFm ? fm[cleFm] : '');
      row.classList.toggle('zfa-champ-famille-masque', !Ariane.champFamilleVisible(standard ? cpt : nue, valeur, famille, pre));
    }
    // La date de fin n'a de sens que remplie, l'heure qu'avec une échéance.
    const vide = (c) => !String(this._lireT(fm, c) == null ? '' : this._lireT(fm, c)).trim();
    for (const row of contEl.querySelectorAll('.metadata-property')) {
      const cpt = row.dataset.zfaConcept || '';
      if (cpt === 'termine-le') row.classList.toggle('zfa-champ-famille-masque', vide('termine-le'));
      if (cpt === 'heure') row.classList.toggle('zfa-champ-famille-masque', vide('echeance'));
    }
  }

  // La section « Sessions » (bloc des créneaux, voir majBlocCreneaux) : ses
  // tables et son résumé reçoivent une classe, pour être habillés comme les
  // propriétés. En lecture, chaque bloc est un div frère (div > h2, div >
  // table) ; en direct, une ligne de titre suivie du widget de table.
  _habillerSessions(contEl) {
    const titres = contEl.querySelectorAll('.markdown-preview-section h2, .markdown-preview-section h3, '
      + '.cm-content > .HyperMD-header-2, .cm-content > .HyperMD-header-3');
    const estTitre = (el) => el.matches('.el-h1, .el-h2, .el-h3, .HyperMD-header');
    for (const t of titres) {
      const nom = String(t.textContent || '').replace(/^#+\s*/, '').trim();
      if (nom !== 'Sessions' && nom !== 'Hors Obsidian') continue;
      let el = (t.closest('.cm-line') || t.parentElement).nextElementSibling;
      let table = null;
      for (let i = 0; el && i < 5 && !estTitre(el); i += 1, el = el.nextElementSibling) {
        table = el.matches('table') ? el : el.querySelector('table');
        if (table) break;
      }
      if (!table) continue;
      table.classList.add('zfa-sessions-table');
      el.classList.add('zfa-sessions-bloc');
      let r = el.nextElementSibling;
      for (let i = 0; r && i < 3 && !estTitre(r); i += 1, r = r.nextElementSibling) {
        if (r.querySelector('strong, .cm-strong')) { r.classList.add('zfa-sessions-resume'); break; }
      }
    }
  }

  // Range les lignes de propriétés en zones (via `order`) et insère un en-tête
  // par zone présente. `famille` en tête (distinct). Les champs apportés par la
  // famille en fin, dans un volet dédié.
  _grouperProprietes(cont, clesFamille) {
    const groupes = Ariane.GROUPES_TACHE;
    const NOM_FAMILLE = 'Propriétés de la famille';
    const rang = new Map();
    groupes.forEach((g, gi) => g.concepts.forEach((cpt, ci) => rang.set(cpt, (gi + 1) * 100 + ci)));
    // Les séances empruntées suivent les créneaux propres, sans former de
    // groupe : elles ne sont pas amorcées dans chaque note (defautsNoyau).
    if (rang.has('creneaux')) rang.set('seances', rang.get('creneaux'));
    // De même les événements reliés, présents seulement quand ils sont remplis.
    if (rang.has('bloque-par')) rang.set('evenements', rang.get('bloque-par'));
    const presents = new Set();
    let aFamille = false;
    let aTechnique = false;
    const pre = this.settings.prefixeTaches || '';
    for (const row of cont.querySelectorAll('.metadata-property')) {
      const cpt = row.dataset.zfaConcept || '';
      const cleBrute = String(row.dataset.propertyKey || '').toLowerCase();
      row.classList.toggle('zfa-note-tache-cle', cpt === 'famille');
      if (cpt === 'famille') { row.style.order = '0'; continue; }
      const technique = Ariane.proprieteTechnique(cpt, Ariane.cleFamilleNue(cleBrute, pre));
      row.classList.toggle('zfa-prop-technique', technique);
      if (technique) { row.style.order = '901'; aTechnique = true; continue; }
      if (rang.has(cpt)) {
        row.style.order = String(rang.get(cpt));
        // L'heure est l'heure de l'échéance : on la rattache visuellement
        // juste sous elle, en ligne fine.
        row.classList.toggle('zfa-note-tache-sous', cpt === 'heure');
        const g = groupes.find((x) => x.concepts.includes(cpt));
        if (g) presents.add(g.id);
        continue;
      }
      const estFamille = ['source', 'livrable', 'fichier'].includes(cpt)
        || (clesFamille && clesFamille.has(cleBrute));
      if (estFamille) { row.style.order = '700'; row.dataset.zfaGroupe = 'famille'; if (!row.classList.contains('zfa-champ-famille-masque')) aFamille = true; continue; }
      row.style.order = '950';
    }
    const attendus = [...groupes.filter((g) => presents.has(g.id)).map((g) => g.id), 'details'];
    if (aFamille) attendus.push('famille');
    const vus = new Set();
    for (const h of cont.querySelectorAll(':scope > .zfa-note-tache-groupe')) {
      if (!attendus.includes(h.dataset.zfaGroupe)) h.remove();
      else vus.add(h.dataset.zfaGroupe);
    }
    groupes.forEach((g, gi) => {
      if (!presents.has(g.id) || vus.has(g.id)) return;
      const h = cont.createDiv({ cls: 'zfa-note-tache-groupe', text: tr(g.nom) });
      h.dataset.zfaGroupe = g.id;
      h.style.order = String((gi + 1) * 100 - 1);
    });
    if (aFamille && !vus.has('famille')) {
      const h = cont.createDiv({ cls: 'zfa-note-tache-groupe', text: tr(NOM_FAMILLE) });
      h.dataset.zfaGroupe = 'famille';
      h.style.order = '699';
    }
    // Les propriétés techniques, repliées derrière un seul titre.
    cont.classList.toggle('zfa-details-ouverts', !!this._detailsTacheOuverts);
    let d = cont.querySelector(':scope > .zfa-note-tache-details');
    if (!aTechnique) { if (d) d.remove(); return; }
    if (!d) {
      d = cont.createDiv({ cls: 'zfa-note-tache-groupe zfa-note-tache-details', text: tr('Détails techniques') });
      d.dataset.zfaGroupe = 'details';
      d.style.order = '900';
      d.addEventListener('click', () => {
        this._detailsTacheOuverts = !this._detailsTacheOuverts;
        this.habillerNotesTache();
      });
    }
  }

  // Feuille de style personnelle (réglage). Injectée / mise à jour dans <head>.
  appliquerCssPersonnalise() {
    let el = document.getElementById('zfa-css-perso');
    const css = this.settings.cssPersonnalise || '';
    if (!css.trim()) { if (el) el.remove(); return; }
    if (!el) {
      el = document.createElement('style');
      el.id = 'zfa-css-perso';
      document.head.appendChild(el);
      this.register(() => el && el.remove());
    }
    el.textContent = css;
  }

  // Les notes que Monsieur peut désigner comme livrable. On écarte ce qui est
  // matière documentaire plutôt que production : fiches Zotero, annotations,
  // notes-filles, références en attente, bibliographies, et les tâches elles-mêmes.
  notesPourChoix() {
    const s = this.settings;
    const exclus = [s.dossierAnnotations, s.dossierNotesLecture, s.dossierReferences,
                    s.dossierBibliographies, s.dossierZotero, this.dossierT]
      .map((d) => String(d || '').trim()).filter(Boolean);
    const out = [];
    for (const f of this.app.vault.getMarkdownFiles()) {
      if (f.basename.charAt(0) === '@') continue;
      if (exclus.some((d) => f.path.startsWith(d + '/'))) continue;
      const fm = (this.app.metadataCache.getFileCache(f) || {}).frontmatter;
      out.push({ nom: Ariane.libelleNote(fm, f.basename), cle: f.basename });
    }
    out.sort((a, b) => a.nom.localeCompare(b.nom, 'fr'));
    return out;
  }

  // Écrit une note de tâche neuve et rend son chemin. La référence se calcule
  // sur les notes déjà présentes, ce qui garantit l'unicité sans compteur
  // conservé dans les réglages, lequel se désynchroniserait du coffre.
  async creerTache(champs) {
    const dossier = this.dossierT;
    await this.assurerDossier(dossier);
    const noms = this.app.vault.getMarkdownFiles()
      .filter((f) => f.path.startsWith(dossier + '/'))
      .map((f) => f.basename);
    let reference = Ariane.referenceTacheSuivante(noms, this.settings.refGabarit);
    while (this.app.vault.getAbstractFileByPath(dossier + '/' + reference + '.md')) {
      reference = Ariane.incrementerRef(reference);
    }
    const chemin = dossier + '/' + reference + '.md';
    const jour = new Date().toISOString().slice(0, 10);
    const cles = {};
    for (const con of Ariane.CONCEPTS_TACHE) cles[con] = this.cleT(con);
    await this.ecrire(chemin, Ariane.corpsNouvelleTache(Object.assign({}, champs, {
      aujourdhui: jour, cles,
      liste: (champs && champs.liste) || this.settings.listeRappelsDefaut,
    })));
    // ecrire() marque l'écriture : l'écoute metadataCache est muette → relancer
    // le push explicitement, pour qu'une tâche créée avec une échéance parte
    // vers Rappels sans attendre la relève périodique.
    this._relancerPushRappels(1500);
    return chemin;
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

  //#endregion Ariane · tâches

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

  //#region Ariane · temps de travail
  // ── temps de travail ─────────────────────────────────────────────────────

  // Le compteur s'appuie sur la note active et sur l'activité du clavier et de
  // la souris. Il ne mesure donc pas la présence devant l'écran, mais le temps
  // de travail effectif, ce qui est plus honnête pour un journal de thèse.
  demarrerCompteurTemps() {
    if (!this.settings.tempsActif) return;

    this._tempsSecondes = new Map();   // chemin -> secondes non encore reportées
    this._tempsDerniereActivite = Date.now();
    this._tempsCheminCourant = '';
    this._tempsDernierJour = jourIsoDe(new Date());

    // Toute action de l'utilisateur repousse l'inactivité. Le passage en
    // capture évite qu'un panneau tiers n'intercepte l'événement avant nous.
    const marquer = () => { this._tempsDerniereActivite = Date.now(); };
    const surDocument = (doc) => {
      for (const ev of ['keydown', 'mousedown', 'mousemove', 'wheel', 'touchstart']) {
        this.registerDomEvent(doc, ev, marquer, { capture: true, passive: true });
      }
    };
    // Les fenêtres détachées déjà ouvertes au chargement doivent être écoutées
    // elles aussi : sans cela, taper dans l'une d'elles ne repoussait jamais
    // l'inactivité, et le compteur s'y arrêtait au bout du délai.
    const docsEcoutes = new WeakSet();
    const ecouter = (doc) => {
      if (!doc || docsEcoutes.has(doc)) return;
      docsEcoutes.add(doc);
      surDocument(doc);
    };
    ecouter(document);
    try {
      this.app.workspace.iterateAllLeaves((feuille) => {
        const c = feuille && feuille.view && feuille.view.containerEl;
        if (c && c.ownerDocument) ecouter(c.ownerDocument);
      });
    } catch (e) {
      console.warn('[Ariane] fenêtres non parcourues pour le compteur :', e);
    }
    this.registerEvent(this.app.workspace.on('window-open', (_w, win) => {
      if (win && win.document) ecouter(win.document);
    }));

    this.chargerSessionsTravail();
    this.registerEvent(this.app.vault.on('rename', (f, ancien) => this._renommerSessions(ancien, f.path)));
    // Le travail réel du calendrier suit la session en cours, sans redessin.
    this.registerInterval(window.setInterval(() => this._peindreTravailCalendriers(), 60000));

    // Un battement court : la précision du compte vaut mieux qu'une économie
    // de quelques réveils, et le calcul se résume à une comparaison de dates.
    this.registerInterval(window.setInterval(() => this.battementTemps(), 5000));

    if (this.settings.tempsBarreEtat) {
      this._tempsBarre = this.addStatusBarItem();
      this._tempsBarre.addClass('zfa-temps-barre');
      this._tempsBarre.addEventListener('click', () => this.ouvrirChronologie());
    }

    // Report en propriété à intervalle régulier, et non à chaque seconde :
    // écrire dans le fichier agite la synchronisation et les sauvegardes.
    this.registerInterval(window.setInterval(
      () => this.reporterTemps(),
      Math.max(60, this.settings.tempsEcritureSec || 300) * 1000
    ));
  }

  // ── sessions de travail réel ─────────────────────────────────────────
  //  Le compteur dit combien ; les sessions disent quand. Une ligne par
  //  session close dans un fichier caché du greffon, jamais réécrit : un
  //  renommage s'y note aussi, et se rejoue à la lecture.

  get cheminSessionsTravail() {
    const dossier = (this.manifest && this.manifest.dir) || '.obsidian/plugins/obsidian-ariane';
    return dossier + '/sessions-travail.jsonl';
  }

  // Les sessions des deux derniers mois, lues dans les fichiers du jour
  // (.ariane/jours, voir avecDonneesJour).
  async chargerSessionsTravail() {
    const seuil = Ariane.decalerJour(jourIsoDe(new Date()), -62);
    const lues = (await this.listesDepuis('sessions', seuil)).filter((x) => x && x.chemin);
    // Ce qui a été clos pendant la lecture n'est pas perdu.
    this._sessionsTravail = lues.concat(this._sessionsTravail || []);
    this._peindreTravailCalendriers();
  }

  // Une session close rejoint le fichier de son jour.
  _ecrireLigneSessions(obj) {
    if (!obj || !obj.debut) return;
    this.ajouterDonneeJour(String(obj.debut).slice(0, 10), 'sessions', obj)
      .catch((e) => console.error('[Ariane] sessions de travail :', e));
  }

  // Un battement actif. La session continue tant que c'est la même note et
  // que le silence n'a pas dépassé cinq minutes ; elle est close et écrite
  // tous les quarts d'heure, pour qu'une fermeture brutale perde peu.
  _noterSession(chemin) {
    const now = Date.now();
    const s = this._sessionEnCours;
    if (s && s.chemin === chemin && now - s.finMs <= 5 * 60000) {
      if (now - s.debutMs < 15 * 60000) { s.finMs = now; return; }
      const reprise = s.finMs;
      this._cloreSession();
      this._sessionEnCours = { chemin, debutMs: reprise, finMs: now };
      return;
    }
    this._cloreSession();
    this._sessionEnCours = { chemin, debutMs: now - 5000, finMs: now };
    this._peindreTravailCalendriers();
  }

  _cloreSession() {
    const s = this._sessionEnCours;
    this._sessionEnCours = null;
    if (!s || s.finMs - s.debutMs < 60000) return;
    const rec = { chemin: s.chemin, debut: Ariane.instantSession(new Date(s.debutMs)),
      fin: Ariane.instantSession(new Date(s.finMs)) };
    (this._sessionsTravail || (this._sessionsTravail = [])).push(rec);
    this._ecrireLigneSessions(rec);
  }

  _renommerSessions(ancien, nouveau) {
    if (!ancien || !nouveau || ancien === nouveau) return;
    const touche = (this._sessionsTravail || []).some((x) => x.chemin === ancien)
      || (this._sessionEnCours && this._sessionEnCours.chemin === ancien);
    if (!touche) return;
    // Les sessions en mémoire sont celles des fichiers du jour (mêmes
    // objets) : les renommer, puis réécrire les jours touchés.
    const jours = new Set();
    for (const x of (this._sessionsTravail || [])) {
      if (x.chemin === ancien) { x.chemin = nouveau; jours.add(String(x.debut).slice(0, 10)); }
    }
    if (this._sessionEnCours && this._sessionEnCours.chemin === ancien) this._sessionEnCours.chemin = nouveau;
    for (const j of jours) this.marquerJourSale(j);
  }

  // Toutes les sessions, celle en cours comprise, fusionnées.
  sessionsTravail() {
    const toutes = (this._sessionsTravail || []).slice();
    const s = this._sessionEnCours;
    if (s) {
      toutes.push({ chemin: s.chemin, debut: Ariane.instantSession(new Date(s.debutMs)),
        fin: Ariane.instantSession(new Date(s.finMs)) });
    }
    return Ariane.fusionnerSessions(toutes, 5);
  }

  _peindreTravailCalendriers() {
    for (const m of (this._moteursCalendrier || [])) {
      try { if (m._peindreTravailReel) m._peindreTravailReel(); } catch (e) { /* vue fermée */ }
    }
  }

  // La note actuellement chronométrée, ou '' si aucune ne l'est.
  // `pourSessions` : les dossiers exclus ne valent que pour la propriété de
  // temps écrite dans les notes ; les sessions du calendrier les ignorent
  // (le dossier des tâches est souvent exclu, et c'est justement là qu'on
  // travaille sur une tâche).
  noteChronometrable(pourSessions) {
    const feuille = this.app.workspace.activeLeaf;
    const vue = feuille && feuille.view;
    // Les sessions comptent aussi un fichier qui n'est pas une note, ouvert
    // dans Obsidian (PowerPoint dans OnlyOffice, PDF…) : rattaché à une
    // tâche, il nourrit la jauge de ses créneaux. Pas la propriété de temps,
    // qu'un tel fichier ne peut porter.
    const fv = vue && vue.file;
    if (pourSessions && this.settings.tempsFichiers !== false
      && vue && vue.getViewType() !== 'markdown' && fv && fv.extension && fv.extension !== 'md') return fv.path;
    if (!vue || vue.getViewType() !== 'markdown') return '';
    // Mode lecture : on ne chronomètre que ce qui est modifiable.
    if (typeof vue.getMode === 'function' && vue.getMode() !== 'source') return '';
    const f = vue.file;
    if (!f || f.extension !== 'md') return '';

    if (!pourSessions
      && Ariane.sousDossier(f.path, String(this.settings.tempsDossiersExclus || '').split(/[\n,]+/))) {
      return '';
    }
    // Un modèle n'est jamais chronométré : la propriété de temps écrite dans
    // son entête serait recopiée dans chaque note créée, et un entête placé
    // avant le code de Templater rejette les propriétés du modèle dans le
    // corps de la note.
    if (!pourSessions && this.estModele && this.estModele(f.path)) return '';
    if (this.settings.tempsIgnorerVerrouillees !== false) {
      const fm = ((this.app.metadataCache.getFileCache(f) || {}).frontmatter) || {};
      if (fm.locked === true) return '';
    }
    return f.path;
  }

  battementTemps() {
    if (!this.settings.tempsActif || !this._tempsSecondes) return;

    // Changement de jour : on clôt la veille avant de continuer.
    const jour = jourIsoDe(new Date());
    if (jour !== this._tempsDernierJour) {
      this.reporterTemps();
      this._tempsDernierJour = jour;
    }

    const chemin = this.noteChronometrable();
    const inactifDepuis = (Date.now() - this._tempsDerniereActivite) / 1000;
    const seuil = Math.max(10, this.settings.tempsInactiviteSec || 120);
    // Le focus doit être jugé sur la fenêtre qui porte la note. Interroger le
    // document principal revenait à déclarer en pause tout travail mené dans
    // une fenêtre détachée, sur un second écran par exemple.
    const enPause = !chemin || inactifDepuis > seuil || !this.fenetreNoteActive();

    const noteSession = this.noteChronometrable(true);
    // Dans un fichier qui n'est pas une note, la frappe et la souris restent
    // dans sa propre page (OnlyOffice) : macOS dit, lui, depuis quand on n'a
    // touché à rien. Lu pour le battement suivant.
    if (noteSession && !noteSession.endsWith('.md')) this._sonderInactiviteSysteme();
    if (noteSession && inactifDepuis <= seuil && this.fenetreNoteActive()) this._noterSession(noteSession);

    if (!enPause) {
      this._tempsSecondes.set(chemin, (this._tempsSecondes.get(chemin) || 0) + 5);
      // Le relevé cumule des SECONDES : arrondir en minutes à chaque battement
      // accumulait une erreur de plusieurs pour cent sur une journée.
      const h = this.settings.tempsHistorique || (this.settings.tempsHistorique = {});
      const dujour = h[jour] || (h[jour] = {});
      dujour[chemin] = (dujour[chemin] || 0) + 5;
    }

    // Quitter une note reporte aussitôt son temps : on ne perd rien si
    // Obsidian se ferme brutalement.
    if (chemin !== this._tempsCheminCourant) {
      const precedent = this._tempsCheminCourant;
      this._tempsCheminCourant = chemin;
      if (precedent) this.reporterTemps(precedent);
    }

    this.rafraichirBarreTemps(chemin, enPause);
  }

  // L'inactivité du clavier et de la souris selon macOS (HIDIdleTime, en
  // nanosecondes), en millisecondes ; null si illisible.
  static inactiviteIoreg(sortie) {
    const m = /"HIDIdleTime"\s*=\s*(\d+)/.exec(String(sortie || ''));
    return m ? Math.floor(Number(m[1]) / 1e6) : null;
  }

  // Une activité récente, vue par macOS, repousse l'inactivité du compteur.
  // Une seule lecture à la fois ; sur Mac seulement.
  _sonderInactiviteSysteme() {
    if (this._sondeIdle || surMobile() || !obsidian.Platform.isMacOS) return;
    this._sondeIdle = true;
    try {
      require('child_process').execFile('ioreg', ['-c', 'IOHIDSystem', '-d', '4'], { timeout: 3000 }, (err, sortie) => {
        this._sondeIdle = false;
        const ms = err ? null : Ariane.inactiviteIoreg(sortie);
        if (ms != null) this._tempsDerniereActivite = Math.max(this._tempsDerniereActivite || 0, Date.now() - ms);
      });
    } catch (e) { this._sondeIdle = false; }
  }

  // L'application au premier plan selon macOS (lsappinfo) : Obsidian ?
  // true ou false, null si illisible.
  static obsidianAuPremierPlan(sortie) {
    const m = /bundleID\s*=\s*"([^"]*)"/i.exec(String(sortie || ''));
    return m ? /^md\.obsidian$/i.test(m[1]) : null;
  }

  // Lu pour le battement suivant, comme l'inactivité ; sur Mac seulement.
  _sonderPremierPlan() {
    if (this._sondePremierPlan || surMobile() || !obsidian.Platform.isMacOS) return;
    this._sondePremierPlan = true;
    try {
      require('child_process').execFile('/bin/sh', ['-c', 'lsappinfo info -only bundleid "$(lsappinfo front)"'], { timeout: 3000 }, (err, sortie) => {
        this._sondePremierPlan = false;
        const ok = err ? null : Ariane.obsidianAuPremierPlan(sortie);
        this._premierPlan = ok == null ? null : { ok, t: Date.now() };
      });
    } catch (e) { this._sondePremierPlan = false; }
  }

  // La fenêtre portant la note active a-t-elle le focus ? On interroge son
  // propre document : chaque fenêtre détachée a le sien.
  //  Un fichier ouvert dans sa propre page (OnlyOffice, dans un <webview>)
  //  prend le focus à ce document : hasFocus() répond non pendant toute la
  //  frappe. Quand cette page appartient à la feuille active, c'est macOS
  //  qui dit si Obsidian est encore devant ; faute de réponse, on le suppose.
  fenetreNoteActive() {
    const feuille = this.app.workspace.activeLeaf;
    const c = feuille && feuille.view && feuille.view.containerEl;
    const doc = (c && c.ownerDocument) || document;
    try {
      if (typeof doc.hasFocus !== 'function' || doc.hasFocus()) return true;
      const a = doc.activeElement;
      if (!c || !a || !/^(webview|iframe)$/i.test(a.tagName || '') || !c.contains(a)) return false;
      if (surMobile() || !obsidian.Platform.isMacOS) return true;
      this._sonderPremierPlan();
      const p = this._premierPlan;
      return !p || Date.now() - p.t > 20000 ? true : p.ok;
    } catch (e) {
      return true;
    }
  }

  rafraichirBarreTemps(chemin, enPause) {
    if (!this._tempsBarre) return;
    if (!chemin) { this._tempsBarre.setText(''); return; }
    const totaux = this.settings.tempsTotalSecondes || {};
    const base = totaux[chemin] != null ? totaux[chemin] / 60 : this.tempsTotalDe(chemin);
    const total = base + (this._tempsSecondes.get(chemin) || 0) / 60;
    this._tempsBarre.setText((enPause ? '○ ' : '● ') + dureeLisible(total));
    this._tempsBarre.setAttr('aria-label',
      (enPause ? 'Compteur en pause — ' : 'Compteur actif — ') + chemin.split('/').pop());
  }

  // Total déjà inscrit dans la note, en minutes.
  tempsTotalDe(chemin) {
    const f = this.app.vault.getAbstractFileByPath(chemin);
    if (!(f instanceof obsidian.TFile)) return 0;
    const fm = ((this.app.metadataCache.getFileCache(f) || {}).frontmatter) || {};
    return Number(fm[this.settings.tempsPropriete || 'temps-passe']) || 0;
  }

  // Reporte en propriété les secondes accumulées. Sans argument, pour toutes
  // les notes en attente.
  async reporterTemps(cheminVoulu) {
    // Le relevé du jour (et de la veille, pour un report à minuit) rejoint
    // le fichier du jour (.ariane/jours).
    if (this.marquerJourSale) {
      const auj = jourIsoDe(new Date());
      for (const j of [auj, Ariane.decalerJour(auj, -1)]) {
        if ((this.settings.tempsHistorique || {})[j]) this.marquerJourSale(j);
      }
    }
    if (!this._tempsSecondes || !this._tempsSecondes.size) return;
    const prop = this.settings.tempsPropriete || 'temps-passe';
    const chemins = cheminVoulu ? [cheminVoulu] : Array.from(this._tempsSecondes.keys());

    const totaux = this.settings.tempsTotalSecondes || (this.settings.tempsTotalSecondes = {});

    for (const chemin of chemins) {
      const secondes = this._tempsSecondes.get(chemin) || 0;
      if (secondes < 30) continue; // sous la demi-minute, on attend
      const f = this.app.vault.getAbstractFileByPath(chemin);
      if (!(f instanceof obsidian.TFile)) { this._tempsSecondes.delete(chemin); continue; }
      try {
        // Amorçage : une note déjà porteuse d'un total le conserve.
        if (totaux[chemin] == null) totaux[chemin] = Math.round(this.tempsTotalDe(chemin) * 60);
        totaux[chemin] += secondes;
        const minutes = Math.round(totaux[chemin] / 60);
        this.marquerEcriture(f.path);
        await this.app.fileManager.processFrontMatter(f, (fm) => { fm[prop] = minutes; });
        this._tempsSecondes.delete(chemin);
      } catch (e) {
        console.error('[Ariane] report du temps impossible :', chemin, e);
      }
    }
    await this.saveSettings();
  }

  // Écarte les relevés trop anciens, pour que le fichier de réglages ne gonfle
  // pas indéfiniment.
  elaguerHistoriqueTemps() {
    const h = this.settings.tempsHistorique || {};
    const garder = Math.max(7, this.settings.tempsRetenirJours || 120);
    const limite = jourIsoDe(new Date(Date.now() - garder * 24 * 3600 * 1000));
    let retires = 0;
    for (const j of Object.keys(h)) {
      if (j < limite) { delete h[j]; retires++; }
    }
    return retires;
  }

  // ── le créneau du moment, dans la barre d'état ──
  //  Partout dans Obsidian : la tâche du créneau en cours, une jauge aux
  //  couleurs de sa famille, le temps passé et le temps restant. Hors
  //  créneau, le prochain de la journée, en retrait. Un clic ouvre la tâche.

  demarrerBarreCreneau() {
    const el = this.addStatusBarItem();
    el.addClass('zfa-creneau-barre');
    this._creneauBarre = el;
    el.addEventListener('click', () => {
      this._cacherBulleCreneau();
      const f = this._creneauAffiche && this._creneauAffiche.tache.fichier;
      if (f) this.app.workspace.getLeaf(false).openFile(f);
    });
    el.addEventListener('mouseenter', () => this._montrerBulleCreneau());
    el.addEventListener('mouseleave', () => this._cacherBulleCreneau());
    this.register(() => this._cacherBulleCreneau());
    this.registerInterval(window.setInterval(() => this.rafraichirBarreCreneau(), 15000));
    this.registerEvent(this.app.metadataCache.on('changed', (f) => {
      if (f && this.refDeChemin(f.path)) this.antirebond('barre:creneau', () => this.rafraichirBarreCreneau(), 800);
    }));
    this.app.workspace.onLayoutReady(() => this.rafraichirBarreCreneau());
  }

  rafraichirBarreCreneau() {
    const el = this._creneauBarre;
    if (!el) return;
    const maintenant = Date.now();
    const c = this.settings.creneauBarreEtat === false ? null : Ariane.creneauDuMoment(this.tachesPourGantt(), maintenant);
    this._creneauAffiche = c;
    this._cacherBulleCreneau();
    el.empty();
    el.toggleClass('est-vide', !c);
    if (!c) { el.removeAttribute('aria-label'); return; }
    const t = c.tache;
    const fam = this.familleDe(t.famille);
    el.style.setProperty('--zfa-fam-couleur', fam.couleur || 'var(--interactive-accent)');
    el.toggleClass('est-prochain', !c.enCours);
    const ic = el.createSpan({ cls: 'zfa-creneau-icone' });
    obsidian.setIcon(ic, c.enCours ? 'timer' : 'clock');
    const h = (iso) => iso.slice(11, 16);
    if (!c.enCours) {
      el.createSpan({ cls: 'zfa-creneau-titre', text: h(c.debut) + ' ' + t.intitule });
      el.setAttr('aria-label', tr('Prochain créneau : ') + t.ref + ', ' + t.intitule + ', ' + h(c.debut) + '-' + h(c.fin));
      el.removeClass('est-fin');
      return;
    }
    const a = Ariane.avanceeCreneau(c, maintenant);
    el.createSpan({ cls: 'zfa-creneau-titre', text: t.intitule });
    const jauge = el.createSpan({ cls: 'zfa-creneau-jauge' });
    jauge.createSpan({ cls: 'zfa-creneau-rempli' }).style.width = Math.round(a.part * 100) + '%';
    el.createSpan({ cls: 'zfa-creneau-temps', text: dureeLisible(a.passeMin) + tr(', reste ') + dureeLisible(a.resteMin) });
    el.toggleClass('est-fin', a.resteMin <= 5);
    el.setAttr('aria-label', t.ref + ', ' + t.intitule + ' : ' + h(c.debut) + '-' + h(c.fin)
      + tr('. Un clic ouvre la tâche.'));
    // Le commentaire du créneau, s'il en a un, se lit dans une bulle au
    // survol. Elle remplace alors l'infobulle d'Obsidian : pas deux bulles.
    this._commentaireDuCreneau(c).then((txt) => {
      if (this._creneauAffiche !== c) return;
      c.commentaire = txt;
      if (!txt) return;
      el.removeAttribute('aria-label');
      if (el.matches(':hover')) this._montrerBulleCreneau();
    }).catch((e) => console.warn('[Ariane] commentaire du créneau :', e));
  }

  async _commentaireDuCreneau(c) {
    const f = c && c.tache && c.tache.fichier;
    if (!f) return '';
    const coms = Ariane.commentairesDuBloc(await this.app.vault.cachedRead(f));
    return coms[Ariane.cleCommentaire(c)] || '';
  }

  // La bulle s'ouvre au-dessus de l'indicateur, calée sur son bord droit.
  // Elle porte la classe « menu » d'Obsidian : fond, bordure, ombre et
  // arrondi sont ceux du thème. Le commentaire est rendu comme une note.
  _montrerBulleCreneau() {
    this._cacherBulleCreneau();
    const el = this._creneauBarre;
    const c = this._creneauAffiche;
    if (!el || !c || !c.enCours || !c.commentaire) return;
    const t = c.tache;
    const doc = el.ownerDocument;
    const win = doc.defaultView || window;
    const b = doc.body.createDiv({ cls: 'menu zfa-creneau-bulle' });
    b.style.setProperty('--zfa-fam-couleur', this.familleDe(t.famille).couleur || 'var(--interactive-accent)');
    const tete = b.createDiv({ cls: 'zfa-creneau-bulle-tete' });
    obsidian.setIcon(tete.createSpan({ cls: 'zfa-creneau-bulle-icone' }), 'timer');
    tete.createSpan({ cls: 'zfa-creneau-bulle-titre', text: t.intitule });
    tete.createSpan({ cls: 'zfa-creneau-bulle-heures', text: c.debut.slice(11, 16) + '-' + c.fin.slice(11, 16) });
    b.createDiv({ cls: 'menu-separator' });
    const corps = b.createDiv({ cls: 'zfa-creneau-bulle-texte markdown-rendered' });
    const comp = new obsidian.Component();
    comp.load();
    try {
      const R = obsidian.MarkdownRenderer;
      if (R && typeof R.render === 'function') R.render(this.app, c.commentaire, corps, t.fichier.path, comp);
      else corps.setText(c.commentaire);
    } catch (e) { corps.setText(c.commentaire); }
    b.createDiv({ cls: 'menu-separator' });
    b.createDiv({ cls: 'zfa-creneau-bulle-pied', text: tr('Un clic ouvre la tâche.') });
    const r = el.getBoundingClientRect();
    b.style.right = Math.max(8, win.innerWidth - r.right) + 'px';
    b.style.bottom = (win.innerHeight - r.top + 6) + 'px';
    this._bulleCreneau = b;
    this._bulleCreneauComp = comp;
  }

  _cacherBulleCreneau() {
    if (this._bulleCreneauComp) this._bulleCreneauComp.unload();
    if (this._bulleCreneau) this._bulleCreneau.remove();
    this._bulleCreneau = null;
    this._bulleCreneauComp = null;
  }

  //#endregion Ariane · temps de travail
};
