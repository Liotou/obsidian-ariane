
// ── avecSocle ─────────────────────────────────────────────────────────────
// Domaine : socle — utilisé par tous les autres mixins.
// Réglages, dates, chemins, garde-fous d'écriture, aiguillage des événements
// du coffre. Tout ce dont les deux greffons auront besoin.
const avecSocle = (Base) => class extends Base {
  //#region Ariane · static · getters
  // ── static · getters ─────────────────────────────────────────────────────

  // Ce qui ne voyage pas : chemins absolus et adresses de services locaux.
  // Un profil partagé ne doit jamais imposer l'installation de qui l'a écrit.
  static get CLES_MACHINE() {
    return ['exportPandocBin', 'exportFiltreLua', 'exportModeleWord',
            'suggOllamaUrl', 'suggLmStudioUrl', 'activiteUrl', 'sauvegardeDestinations',
            // Secrets : ils ne voyagent jamais dans un profil exporté.
            'googleJeton', 'googleClientSecret', 'agendasIcs', 'microsoftJeton'];
  }

  // Ce qui ne voyage pas non plus : l'état accumulé, propre au coffre.
  static get CLES_ETAT() {
    return ['tempsTotalSecondes', 'tempsHistorique', 'rattachementsIgnores',
            'famillesNotes', 'dossierAnnotations', 'dossierNotesLecture',
            'dossierReferences', 'dossierBibliographies', 'exportDossier',
            'dossierTaches', 'tempsDossierJournal', 'dossierNotesEvenements', 'chronoDepuis',
            '_noteTravailSansTitre', '_journalTacheRetire', '_champFichierRetire', '_blocLivrableRetire', '_pagesEpubReprises', '_tutoriel'];
  }

  // Vocabulaire de type FR partagé entre l'éditeur de familles, le menu
  // « Type » de l'en-tête de frise et le rendu des cartes du canevas.
  static get TYPE_FR_VERS_OBSIDIAN() {
    return { texte: 'text', nombre: 'number', date: 'date',
             case: 'checkbox', liste: 'multitext', lien: 'link' };
  }

  // Les propriétés communes à toutes les tâches : identifiant interne, intitulé
  // affiché par défaut (renommable dans les réglages), icône (fixe).
  static get PROPS_GENERIQUES() {
    return [
      { cle: 'intitule', defaut: 'Intitulé', icone: 'text' },
      { cle: 'famille', defaut: 'Famille', icone: 'shapes' },
      { cle: 'statut', defaut: 'Statut', icone: 'circle-dot' },
      { cle: 'terminee', defaut: 'Terminée', icone: 'check-check' },
      { cle: 'priorite', defaut: 'Priorité', icone: 'flag' },
      { cle: 'jalon', defaut: 'Jalon', icone: 'diamond' },
      { cle: 'debut', defaut: 'Début', icone: 'calendar' },
      { cle: 'echeance', defaut: 'Échéance', icone: 'calendar-check' },
      { cle: 'heure', defaut: 'Heure', icone: 'clock' },
      { cle: 'sans-echeance', defaut: 'Sans échéance', icone: 'calendar-off' },
      { cle: 'creneaux', defaut: 'Créneaux', icone: 'calendar-clock' },
      { cle: 'avancement', defaut: 'Avancement', icone: 'percent' },
      { cle: 'temps-estime', defaut: 'Temps estimé', icone: 'hourglass' },
      { cle: 'parent', defaut: 'Rattachée à', icone: 'git-branch' },
    ];
  }

  // Concepts génériques dont la clé de frontmatter est renommable / préfixable
  // (tous sauf l'intitulé, qui n'est pas une vraie propriété mais le premier
  // alias). On y ajoute les champs structurels propres aux tâches.
  static get CONCEPTS_TACHE() {
    return ['famille', 'statut', 'terminee', 'priorite', 'jalon',
            'debut', 'echeance', 'heure', 'sans-echeance', 'creneaux', 'seances', 'avancement', 'temps-estime', 'parent',
            'bloque-par', 'ressources', 'evenements', 'termine-le',
            'source', 'livrable', 'fichier', 'liste', 'rappel-id', 'agenda-id'];
  }

  // Regroupement des propriétés d'une tâche (habillage de la note). `famille`
  // est traité à part (en tête, distinct). Les propriétés apportées par la
  // famille (source/livrable/fichier + clés déclarées) vont dans un volet final.
  static get GROUPES_TACHE() {
    return [
      { id: 'etat', nom: 'État & progression', concepts: ['statut', 'terminee', 'priorite', 'avancement'] },
      { id: 'planning', nom: 'Planning', concepts: ['debut', 'echeance', 'heure', 'temps-estime', 'creneaux', 'jalon', 'termine-le'] },
      { id: 'relations', nom: 'Relations', concepts: ['parent', 'bloque-par', 'ressources'] },
      { id: 'rappel', nom: 'Rappel', concepts: ['liste', 'rappel-id'] },
      { id: 'agenda', nom: 'Agenda', concepts: ['agenda-id'] },
    ];
  }

  // Concepts du « noyau » d'une tâche (états + planning + relations, hors
  // rappel) et leur valeur d'amorçage. Dérivé de GROUPES_TACHE pour rester la
  // seule source de vérité ; « sans-echeance » n'est dans aucun groupe (dérivé
  // de l'échéance), on l'ajoute à la main. Les scalaires vides valent `null` :
  // processFrontMatter écrit alors « clé: » sans valeur, comme corpsNouvelleTache.
  static defautsNoyau() {
    const typees = {
      terminee: false, jalon: false,
      creneaux: [], 'bloque-par': [], ressources: [],
      avancement: 0, statut: 'à faire',
    };
    const out = {};
    for (const g of Ariane.GROUPES_TACHE) {
      if (g.id === 'rappel' || g.id === 'agenda') continue;
      for (const c of g.concepts) out[c] = (c in typees) ? typees[c] : null;
    }
    out['sans-echeance'] = false;
    return out;
  }

  // Parmi les concepts de `defauts`, ceux absents d'une note selon `lire`
  // (callback : concept → valeur lue, `undefined` si la note ne la porte sous
  // aucune forme). Renvoie `{ cléRéelle: valeur }` prêt pour processFrontMatter,
  // la clé venant de `cleDe`. « sans-echeance » prend la valeur dérivée de
  // l'échéance lue. N'écrase jamais : une valeur déjà présente est ignorée.
  static conceptsAAmorcer(defauts, lire, cleDe) {
    const out = {};
    for (const c of Object.keys(defauts)) {
      if (lire(c) !== undefined) continue;
      out[cleDe(c)] = c === 'sans-echeance' ? !lire('echeance') : defauts[c];
    }
    return out;
  }

  static get COULEURS_GANTT() {
    return {
      'à faire': 'var(--text-faint)',
      'en cours': 'var(--color-yellow)',
      'en attente': 'var(--color-orange)',
      'terminée': 'var(--color-green)',
      'abandonnée': 'var(--text-faint)',
    };
  }

  static get ZOOMS_GANTT() {
    return { jour: 44, semaine: 22, mois: 8, trimestre: 3, 'année': 1 };
  }

  // Modes de couleur des barres de la frise (réglage friseBarreCouleur) :
  // [valeur, libellé de la page Réglages, libellé court de la barre de vue].
  static get MODES_COULEUR_FRISE() {
    return [
      ['famille', 'Famille', 'Famille'],
      ['statut', 'Statut', 'Statut'],
      ['racine', 'Tâche parente (arborescence)', 'Arborescence'],
      ['priorite', 'Priorité', 'Priorité'],
      ['avancement', 'Avancement', 'Avancement'],
    ];
  }

  // Palette « par arborescence » : couleurs moyennement saturées, lisibles sur
  // les deux thèmes (le libellé des barres reste en couleur de texte normale).
  static get COULEURS_RACINES() {
    return ['#e0533d', '#d9832b', '#e0ac00', '#59b07a', '#2f9fe0', '#38c0c7',
      '#6c7df0', '#c666e0', '#ec7cb4', '#8a6f4b', '#7c8aa0', '#4b9e6f'];
  }

  // Indice stable d'une chaîne dans la palette (hachage FNV-1a 32 bits) :
  // même ref → même couleur, quel que soit l'ordre des lignes ou la session.
  static indiceRacine(ref) {
    const s = String(ref || '');
    let h = 2166136261;
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619) >>> 0;
    }
    return h % Ariane.COULEURS_RACINES.length;
  }

  static couleurRacine(ref) {
    return Ariane.COULEURS_RACINES[Ariane.indiceRacine(ref)];
  }

  // Racine de chaque arborescence : ref → ref de l'ancêtre le plus haut.
  // Un parent absent des lignes (hors filtre, note supprimée) met fin à la
  // montée : la tâche devient sa propre racine. Un cycle s'arrête de lui-même.
  static racinesArborescence(lignes) {
    const parRef = new Map();
    for (const l of lignes || []) if (l && l.ref) parRef.set(l.ref, l);
    const out = new Map();
    for (const l of parRef.values()) {
      const vues = new Set();
      let cur = l;
      while (cur && !vues.has(cur.ref)) {
        vues.add(cur.ref);
        out.set(l.ref, cur.ref);
        cur = (cur.parent && parRef.get(cur.parent)) || null;
      }
    }
    return out;
  }

  // Couleur de barre « par priorité » : les mêmes teintes que les badges.
  static get COULEURS_PRIORITE() {
    return {
      haute: 'var(--color-red)',
      moyenne: 'var(--color-orange)',
      basse: 'var(--color-blue)',
    };
  }

  // Couleur de barre « par avancement » : dégradé gris-bleu (0 %) → vert
  // (100 %), reprenant le « à faire » et le « terminée » de la frise.
  static couleurAvancement(p) {
    const x = Math.max(0, Math.min(100, Number(p) || 0));
    if (!x) return 'var(--text-faint)';
    const a = [138, 148, 164];
    const b = [47, 158, 91];
    const c = a.map((v, i) => Math.round(v + (b[i] - v) * (x / 100)));
    return 'rgb(' + c[0] + ', ' + c[1] + ', ' + c[2] + ')';
  }

  // Sentinelle du groupe « sans valeur » : impossible à confondre avec un
  // libellé réel. La vue la remplace par « (sans <propriété>) » à l'affichage.
  static get SANS_GROUPE() { return ' sans'; }

  //#endregion Ariane · static · getters

  //#region Ariane · static · dates & jours
  // ── static · dates & jours ───────────────────────────────────────────────

  // Les dates circulent en chaînes « AAAA-MM-JJ » et l'arithmétique passe par
  // UTC. Un Date local franchissant un changement d'heure décale d'un jour, ce
  // qui déplacerait des barres deux fois par an sans qu'on comprenne pourquoi.
  static jourValide(v) {
    const s = String(v == null ? '' : v).slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return '';
    const [a, m, j] = s.split('-').map(Number);
    const d = new Date(Date.UTC(a, m - 1, j));
    // Écarte le 31 février et consorts, que Date.UTC reporterait en silence.
    return (d.getUTCFullYear() === a && d.getUTCMonth() === m - 1 && d.getUTCDate() === j) ? s : '';
  }

  static _versUTC(jour) {
    const s = Ariane.jourValide(jour);
    if (!s) return null;
    const [a, m, j] = s.split('-').map(Number);
    return Date.UTC(a, m - 1, j);
  }

  static decalerJour(jour, n) {
    const t = Ariane._versUTC(jour);
    if (t === null) return '';
    return new Date(t + (Number(n) || 0) * 86400000).toISOString().slice(0, 10);
  }

  static ecartJours(a, b) {
    const ta = Ariane._versUTC(a);
    const tb = Ariane._versUTC(b);
    if (ta === null || tb === null) return 0;
    return Math.round((tb - ta) / 86400000);
  }

  // Numéro de semaine ISO. La règle ISO rattache la semaine au jeudi, ce qui
  // évite qu'une semaine à cheval sur deux années soit comptée deux fois.
  static semaineIso(jour) {
    const t = Ariane._versUTC(jour);
    if (t === null) return 0;
    const d = new Date(t);
    d.setUTCDate(d.getUTCDate() + 4 - (d.getUTCDay() || 7));
    const debutAnnee = Date.UTC(d.getUTCFullYear(), 0, 1);
    return Math.ceil(((d.getTime() - debutAnnee) / 86400000 + 1) / 7);
  }

  //#endregion Ariane · static · dates & jours

  //#region Ariane · réglages & profils
  // ── réglages & profils ───────────────────────────────────────────────────

  // ── modules ──
  //  Un module coupé ne charge rien (commandes, vues, écoutes, minuteries) ;
  //  le cœur est toujours actif ; un module réservé au Mac ne l'est jamais
  //  ailleurs.

  // Les modules et leurs dépendances (transitives), plus le cœur, dans
  // l'ordre du registre. Les ids inconnus sont ignorés.
  static modulesAvecDependances(ids) {
    const parId = new Map(MODULES_ARIANE.map((m) => [m.id, m]));
    const voulus = new Set();
    const ajouter = (id) => {
      const m = parId.get(id);
      if (!m || voulus.has(id)) return;
      voulus.add(id);
      for (const d of m.dependances) ajouter(d);
    };
    for (const m of MODULES_ARIANE) if (m.coeur) ajouter(m.id);
    for (const id of ids || []) ajouter(id);
    return MODULES_ARIANE.map((m) => m.id).filter((id) => voulus.has(id));
  }

  // Les modules actifs qui tomberaient avec `id` (dépendances transitives).
  static modulesDependants(id, actifs) {
    const out = [];
    const voir = (cible) => {
      for (const m of MODULES_ARIANE) {
        if (!(actifs || []).includes(m.id) || out.includes(m.id) || !m.dependances.includes(cible)) continue;
        out.push(m.id);
        voir(m.id);
      }
    };
    voir(id);
    return out;
  }

  // Un module est-il actif ? `reglage` : la liste des réglages (null : tout).
  // `bureau` : faux sur téléphone, où les modules « bureauSeul » n'existent pas.
  static moduleActif(id, reglage, mac, bureau) {
    const m = MODULES_ARIANE.find((x) => x.id === id);
    if (!m) return false;
    if (m.macSeul && !mac) return false;
    if (m.bureauSeul && bureau === false) return false;
    if (m.coeur || reglage == null) return true;
    return reglage.includes(id);
  }

  // Un module venu après le dernier démarrage s'active de lui-même chez qui
  // avait tous les autres (profil « Tout ») ; ailleurs, il attend qu'on le
  // choisisse. `connus` : les modules du dernier démarrage (ceux de la 3.0.0
  // quand rien n'est noté).
  static modulesAvecNouveaux(modules, connus) {
    if (!Array.isArray(modules)) return modules;
    const avant = Array.isArray(connus) ? connus : MODULES_ARIANE_3_0;
    const ids = MODULES_ARIANE.map((m) => m.id);
    const nouveaux = ids.filter((id) => !avant.includes(id));
    if (!nouveaux.length || !avant.every((id) => modules.includes(id))) return modules;
    return ids.filter((id) => modules.includes(id) || nouveaux.includes(id));
  }

  // Vrai si chacun des modules (un id, ou un tableau d'ids) est actif.
  module(ids) {
    const mac = !!(obsidian.Platform && obsidian.Platform.isMacOS);
    const reglage = Array.isArray(this.settings && this.settings.modules) ? this.settings.modules : null;
    const bureau = !surMobile();
    return [].concat(ids).every((id) => Ariane.moduleActif(id, reglage, mac, bureau));
  }

  // Le sous-menu « Ariane » du clic droit dans l'éditeur : créé au premier
  // besoin, partagé par toutes les entrées d'Ariane de ce menu. Sans
  // sous-menu possible, le menu lui-même.
  sousMenuAriane(menu) {
    if (menu._zfaAriane) return menu._zfaAriane;
    let sous = menu;
    menu.addItem((i) => {
      i.setTitle('Ariane').setIcon('compass');
      if (typeof i.setSubmenu === 'function') sous = i.setSubmenu();
    });
    menu._zfaAriane = sous;
    return sous;
  }

  // Une commande porte son module : celle d'un module coupé n'existe pas.
  // « bureau: true » : elle a besoin de l'ordinateur (Zotero, programmes,
  // fichiers hors du coffre) et n'existe pas sur téléphone.
  addCommand(c) {
    if (c && c.bureau && surMobile()) return null;
    if (!c || !c.module) return super.addCommand(c);
    if (!this.module(c.module)) return null;
    const sans = Object.assign({}, c);
    delete sans.module;
    delete sans.bureau;
    return super.addCommand(sans);
  }

  // Sur téléphone, iCloud apporte sans cesse les écritures de l'ordinateur :
  // une note changée ailleurs ne doit rien déclencher ici, sinon le même
  // travail se ferait deux fois et les deux copies se heurteraient. Une note
  // est réputée changée sur place si elle est ouverte dans l'éditeur actif,
  // ou si Ariane vient de l'écrire elle-même. Sur ordinateur, toujours vrai.
  changementLocal(fichier) {
    if (!surMobile()) return true;
    const chemin = fichier && (typeof fichier === 'string' ? fichier : fichier.path);
    if (!chemin) return false;
    if (this.ecritePlugin(chemin)) return true;
    const actif = this.app.workspace.getActiveFile && this.app.workspace.getActiveFile();
    return !!(actif && actif.path === chemin);
  }

  // Un greffon de Zotero est-il installé ? Son paquet, dans un profil.
  greffonZoteroPresent(id) {
    try {
      const path = require('path'), fs = require('fs'), os = require('os');
      const racines = [
        path.join(os.homedir(), 'Library', 'Application Support', 'Zotero', 'Profiles'),
        path.join(process.env.APPDATA || '', 'Zotero', 'Zotero', 'Profiles'),
        path.join(os.homedir(), '.zotero', 'zotero'),
      ];
      for (const r of racines) {
        if (!r || !fs.existsSync(r)) continue;
        for (const profil of fs.readdirSync(r)) {
          if (fs.existsSync(path.join(r, profil, 'extensions', id + '.xpi'))) return true;
        }
      }
    } catch (e) { /* hors ordinateur : rien à lire */ }
    return false;
  }

  // Ce qu'il faut pour que le cœur d'Ariane tourne, et l'export s'il est
  // actif : [{ id, nom, ok, siOk, sinon }] (textes en français, à traduire).
  etatPrerequis() {
    const s = this.settings;
    const p = this.app.plugins;
    const out = [];
    const zf = p && p.manifests ? p.manifests.zotflow : null;
    const zfActif = !!(p && p.enabledPlugins && p.enabledPlugins.has('zotflow'));
    out.push({ id: 'zotflow', nom: 'ZotFlow, greffon d’Obsidian', ok: !!(zf && zfActif),
      siOk: 'Installé et activé : vos annotations Zotero arrivent dans le coffre.',
      sinon: zf ? 'Installé mais désactivé : activez-le dans Réglages, Greffons tiers.'
        : 'À installer depuis les greffons de la communauté : c’est lui qui apporte vos annotations Zotero.' });
    // Sur téléphone, Zotero et ses greffons sont l'affaire de l'ordinateur :
    // les dire « introuvables » ici ferait croire à une panne.
    if (surMobile()) {
      out.push({ id: 'telephone', nom: 'Téléphone', ok: true,
        siOk: 'Zotero, l’export Word et Claude restent sur l’ordinateur ; ici, Ariane sert à lire, écrire, citer et tenir vos tâches.',
        sinon: '' });
      return out;
    }
    let base = false;
    try {
      const path = require('path'), fs = require('fs'), os = require('os');
      base = fs.existsSync(path.join(s.dossierZotero || path.join(os.homedir(), 'Zotero'), 'zotero.sqlite'));
    } catch (e) { base = false; }
    out.push({ id: 'zotero', nom: 'Zotero', ok: base,
      siOk: 'Sa base est trouvée : Ariane y lit les pages et les fiches.',
      sinon: 'Base introuvable : installez Zotero, ou indiquez son dossier de données (onglet Greffons liés).' });
    out.push({ id: 'bbt', nom: 'Better BibTeX, greffon de Zotero', ok: this.greffonZoteroPresent('better-bibtex@iris-advies.com'),
      siOk: 'Installé : clés de citation stables, et citations Zotero vivantes à l’export.',
      sinon: 'Conseillé : il donne à chaque source une clé de citation stable (retorque.re/zotero-better-bibtex).' });
    if (this.module('export')) {
      let pandoc = '';
      try { pandoc = trouverExecutable(s.exportPandocBin || 'pandoc', envOutils()) || ''; } catch (e) { pandoc = ''; }
      out.push({ id: 'pandoc', nom: 'pandoc', ok: !!pandoc,
        siOk: 'Trouvé : l’export Word est possible.',
        sinon: 'Introuvable : installez pandoc (pandoc.org) pour l’export Word.' });
    }
    return out;
  }

  // Enregistre les modules voulus (dépendances et cœur compris), puis
  // recharge Ariane : un module ne se branche ou ne se retire qu'au
  // démarrage. Hors de la pile courante, le temps que l'appelant finisse.
  async appliquerModules(ids) {
    this.settings.modules = Ariane.modulesAvecDependances(ids);
    await this.saveSettings();
    const id = this.manifest && this.manifest.id;
    const greffons = this.app.plugins;
    if (!id || !greffons || typeof greffons.disablePlugin !== 'function') {
      new obsidian.Notice(tr('Ariane : relancez Obsidian pour appliquer les modules.'));
      return;
    }
    window.setTimeout(async () => {
      try {
        await greffons.disablePlugin(id);
        await greffons.enablePlugin(id);
      } catch (e) {
        console.error('[Ariane] rechargement :', e);
        new obsidian.Notice(tr('Ariane : relancez Obsidian pour appliquer les modules.'));
      }
    }, 50);
  }

  // L'identifiant d'Ariane était « obsidian-ariane », que l'annuaire refuse :
  // au premier démarrage sous « ariane », ses réglages et ses données sont
  // copiés de l'ancien dossier, qui reste tel quel. L'ancien greffon est
  // coupé d'abord : deux Ariane ne doivent pas tourner ensemble. Rend les
  // réglages repris, ou null.
  async reprendreAncienDossier() {
    const ancien = 'obsidian-ariane';
    if (surMobile() || !this.manifest || this.manifest.id !== 'ariane') return null;
    const a = this.app.vault.adapter;
    const de = obsidian.normalizePath(this.app.vault.configDir + '/plugins/' + ancien);
    if (!(await a.exists(de + '/data.json'))) return null;
    const g = this.app.plugins;
    if (g && g.enabledPlugins && g.enabledPlugins.has(ancien) && typeof g.disablePluginAndSave === 'function') await g.disablePluginAndSave(ancien);
    const vers = this.dossierGreffon;
    const propres = new Set(['main.js', 'manifest.json', 'styles.css', 'data.json']);
    for (const f of (await a.list(de)).files) {
      const nom = f.slice(f.lastIndexOf('/') + 1);
      if (propres.has(nom) || await a.exists(vers + '/' + nom)) continue;
      // Les binaires compilés se refont ; tout le reste est copié.
      if (/^(assistant|correcteur)-apple-/.test(nom)) continue;
      await a.copy(f, vers + '/' + nom);
    }
    // data.json en dernier : interrompue, la reprise recommence.
    const charge = JSON.parse(await a.read(de + '/data.json'));
    await this.saveData(charge);
    // Les raccourcis clavier suivent leurs commandes.
    try {
      const h = this.app.hotkeyManager;
      for (const [id, touches] of Object.entries((h && h.customKeys) || {})) {
        if (!id.startsWith(ancien + ':')) continue;
        const neuf = 'ariane:' + id.slice(ancien.length + 1);
        if (!h.customKeys[neuf]) h.setHotkeys(neuf, touches);
      }
      if (h && typeof h.save === 'function') await h.save();
    } catch (e) { console.warn('[Ariane] raccourcis :', e); }
    new obsidian.Notice(tr('Ariane : réglages et données repris de l’ancienne version. Son dossier « obsidian-ariane » est resté en place ; vous pouvez la désinstaller.'), 0);
    return charge;
  }

  async loadSettings() {
    let charge = await this.loadData();
    if (charge == null) {
      try { charge = await this.reprendreAncienDossier(); } catch (e) {
        console.error('[Ariane] reprise des réglages :', e);
        new obsidian.Notice(tr('Ariane : reprise des anciens réglages impossible : ') + ((e && e.message) || e), 0);
        throw e;   // plutôt ne pas démarrer que repartir de réglages vides
      }
    }
    // Sur téléphone, les réglages sont ceux de l'ordinateur, partagés par
    // iCloud : on garde leur texte, pour ne réécrire le fichier que si
    // quelque chose a vraiment changé (voir saveSettings).
    this._reglagesLus = charge == null ? null : JSON.stringify(charge);
    this.settings = Object.assign({}, DEFAULT_SETTINGS, charge || {});
    // Première installation (rien d'enregistré) : le profil « Zotero et
    // écriture », et la présentation s'ouvrira, avec le choix du profil.
    // Une installation existante sans modules garde tout ce qu'elle avait.
    if (charge == null) {
      this.settings.modules = PROFILS_ARIANE.zotero.slice();
      this._accueilAOuvrir = true;
    } else if (!Array.isArray(this.settings.modules)) {
      this.settings.modules = PROFILS_ARIANE.tout.slice();
    }
    this.settings.modules = Ariane.modulesAvecNouveaux(this.settings.modules, this.settings.modulesConnus);
    this.settings.modulesConnus = MODULES_ARIANE.map((m) => m.id);
    this.settings.correspondancesSuffixe = migrerCorrespondances(this.settings.correspondancesSuffixe);
    // Le champ « Fichier » quitte les familles avant que quoi que ce soit ne
    // complète les notes d'après elles (voir migrerChampFichier).
    if (!this.settings._champFichierRetire) {
      this.settings.famillesTaches = Ariane.famillesSansFichier(this.settings.famillesTaches, this.settings.prefixeTaches);
    }

    // clesTaches ne contient plus que de VRAIES personnalisations de label.
    // On enlève : un préfixe redondant collé dedans (ancien réglage), et les
    // entrées qui répètent juste le concept ou son nom lisible par défaut.
    {
      const ct = this.settings.clesTaches;
      if (ct && typeof ct === 'object') {
        const pre = this.settings.prefixeTaches || '';
        for (const k of Object.keys(ct)) {
          let v = String(ct[k] || '').trim();
          if (pre && v.startsWith(pre)) v = v.slice(pre.length);
          if (!v || v === k || v === Ariane.libelleConcept(k)) delete ct[k];
          else ct[k] = v;
        }
      }
    }
    if (!Array.isArray(this.settings.profils) || this.settings.profils.length === 0) {
      this.settings.profils = JSON.parse(JSON.stringify(DEFAULT_SETTINGS.profils));
    }
    definirLangue(this.settings.langue || 'auto');
    // Une installation d'avant ces réglages : l'appellation et le profil
    // Safari privé que les consignes de l'IA supposaient jusqu'ici.
    if (charge && charge.iaAppellation === undefined) this.settings.iaAppellation = 'Monsieur';
    if (charge && charge.activiteSafariProfilPrive === undefined) this.settings.activiteSafariProfilPrive = 'Personnel';
    definirAppellationIA(this.settings.iaAppellation);

    // Reprise des anciens réglages de dossiers vers la table des familles.
    const migrees = this.migrerFamilles();
    if (migrees) console.debug('[Ariane] familles de notes reprises des anciens réglages :', migrees);

    // Migration : titre cliquable (ancien modèle par défaut -> nouveau).
    const ancienModele = '**{{title}}**\n\n{{image}}\n\n{{paraphrase}}\n\n{{citation}}\n\nSource : {{source}}\n\n{{references}}';
    if (this.settings.modeleNote === ancienModele) this.settings.modeleNote = DEFAULT_SETTINGS.modeleNote;

    // Migration : les cartes du canevas passent à l'échelle des notes. Une
    // largeur restée à l'ancien défaut (280) suit le nouveau ; les cartes déjà
    // posées à cette largeur s'élargissent à l'ouverture de leur canevas.
    if (this.settings.canevasLargeurCarte === 280 && !this.settings._canevasLargeurMigree) {
      this.settings.canevasLargeurCarte = DEFAULT_SETTINGS.canevasLargeurCarte;
      this.settings._canevasLargeurPrecedente = 280;
    }
    this.settings._canevasLargeurMigree = true;
    // Migration : la page des surlignages d'EPUB ne se lisait pas. Un motif resté
    // à l'ancien défaut, qui ne connaissait que « .pdf », suit le nouveau.
    if (this.settings.pageRegex === '\\.pdf,\\s*p\\.\\s*([^\\]]+?)\\]\\(obsidian') {
      this.settings.pageRegex = DEFAULT_SETTINGS.pageRegex;
    }
    // Migration : les tableaux exportés passent au format académique. Les
    // styles restés aux anciens défauts suivent les nouveaux ; un modèle qui
    // ne les a pas garde la grille (voir FinitionWord, habillerTableaux).
    if (!this.settings._tableauxAcademiques) {
      if (this.settings.exportStyleEnteteTableau === 'Titre de tableau') this.settings.exportStyleEnteteTableau = DEFAULT_SETTINGS.exportStyleEnteteTableau;
      if (this.settings.exportStyleCelluleTableau === 'Champ de tableau') this.settings.exportStyleCelluleTableau = DEFAULT_SETTINGS.exportStyleCelluleTableau;
      this.settings._tableauxAcademiques = true;
    }
    // Migration : les styles d'export, par rôle (exportRoles), repris des
    // anciens réglages une fois, après la migration des tableaux académiques.
    if (charge && !charge.exportRoles) {
      this.settings.exportRoles = Ariane.rolesDepuisAnciensReglages(Object.assign({}, this.settings));
    }
    // Les figures et les tableaux passent par des styles à eux (filtre
    // pandoc/ariane.lua) : un rôle resté vide prend son style par défaut,
    // centré, qu'Ariane fournit si le modèle ne l'a pas.
    if (this.settings.exportRoles && !this.settings._rolesFigures) {
      const r = this.settings.exportRoles;
      for (const k of ['figure', 'legende', 'titreTableau']) if (!String(r[k] || '').trim()) r[k] = DEFAULT_SETTINGS.exportRoles[k];
      this.settings._rolesFigures = true;
    }
    // Migration : les profils d'export Word, le premier repris des réglages
    // d'export (modèle, rôles, libellés).
    if (!Array.isArray(this.settings.exportProfils) || !this.settings.exportProfils.length) {
      this.settings.exportProfils = [Ariane.profilDepuisReglages(this.settings)];
      this.settings.exportProfilActif = this.settings.exportProfils[0].id;
    }
    // Migration : une seule liste de catégories d'activité (celle de l'IA) ;
    // les règles y prennent la leur (voir unifierCategoriesActivite).
    if (!this.settings._categoriesUniques) {
      const u = Ariane.unifierCategoriesActivite(this.settings.activiteRegles,
        this.settings.activiteCategoriesIA, this.settings.activiteAutre);
      this.settings.activiteRegles = u.regles;
      this.settings.activiteCategoriesIA = u.categories;
      this.settings.activiteAutre = u.autre;
      this.settings._categoriesUniques = true;
    }
    // Migration : l'identifiant du greffon est passé de « obsidian-ariane » à
    // « ariane » (règle de l'annuaire) : les commandes d'Ariane rangées dans
    // la barre d'édition changent de préfixe avec lui.
    if (Array.isArray(this.settings.barreBoutons) && JSON.stringify(this.settings.barreBoutons).includes('"obsidian-ariane:')) {
      this.settings.barreBoutons = JSON.parse(JSON.stringify(this.settings.barreBoutons).split('"obsidian-ariane:').join('"ariane:'));
    }
    // Migration : la catégorie de la vie privée, désormais désignée par un
    // réglage ; reprise une fois d'après les noms des catégories.
    if (this.settings.activiteCategoriePrivee == null) {
      this.settings.activiteCategoriePrivee = Ariane.devinerCategoriePrivee(Ariane.compilerCategoriesIA(this.settings.activiteCategoriesIA));
    }
    // Migration : « Organisation » ne recouvre plus les notes, qui sont de la
    // rédaction (voir reglesIntegrees). La description restée à l'ancien
    // défaut suit le nouveau ; une description retouchée est gardée.
    if (typeof this.settings.activiteCategoriesIA === 'string') {
      this.settings.activiteCategoriesIA = this.settings.activiteCategoriesIA.replace(
        "Organisation #7c5cbf : planifier, gérer tâches et agenda, notes d'organisation",
        "Organisation #7c5cbf : planifier, gérer tâches et agenda (bases, calendrier et vues d'Obsidian)");
    }
    // Sur téléphone, les défauts et les reprises ci-dessus ne valent pas une
    // écriture : l'ordinateur les fera de son côté.
    if (surMobile()) {
      const copie = Object.assign({}, this.settings);
      delete copie.tempsHistorique;
      this._reglagesLus = JSON.stringify(copie);
    }
  }

  // Les réglages qui nomment un dossier. Ceux des familles de notes n'y sont
  // pas : ils relèvent d'une autre table, que l'utilisateur tient lui-même.
  static get CLES_DOSSIERS() {
    return ['dossierAnnotations', 'dossierNotesLecture', 'dossierNotesEvenements',
      'dossierReferences', 'dossierTaches', 'dossierNotesConceptuelles',
      'tempsDossierJournal', 'exportDossier', 'dossierBibliographies',
      'publicationDossierVault'];
  }

  // Renommer un dossier du coffre ne touche pas aux réglages qui le nomment :
  // le greffon écrivait alors dans un dossier qu'il recréait à côté du vrai.
  // Au démarrage, un réglage qui ne désigne plus rien est rapproché du dossier
  // existant qui lui correspond, à un zéro de tête près. L'utilisateur en est
  // averti : c'est son réglage qu'on change.
  reconcilierDossiersReglages() {
    const existants = this.app.vault.getAllLoadedFiles()
      .filter((f) => f && f.children && typeof f.path === 'string')
      .map((f) => f.path);
    if (!existants.length) return [];
    const corriges = [];
    for (const cle of Ariane.CLES_DOSSIERS) {
      const val = this.settings[cle];
      if (typeof val !== 'string' || !val.trim()) continue;
      const vrai = Ariane.dossierEquivalent(val, existants);
      if (!vrai) continue;
      this.settings[cle] = vrai;
      corriges.push(val + ' → ' + vrai);
    }
    // Les dossiers exclus du chronomètre sont une liste, une par ligne.
    const brut = this.settings.tempsDossiersExclus;
    if (typeof brut === 'string' && brut.trim()) {
      let change = false;
      const lignes = brut.split('\n').map((l) => {
        const vrai = Ariane.dossierEquivalent(l, existants);
        if (!vrai) return l;
        change = true;
        corriges.push(l.trim() + ' → ' + vrai);
        return vrai;
      });
      if (change) this.settings.tempsDossiersExclus = lignes.join('\n');
    }
    return corriges;
  }

  // Les familles de notes sont la table de Monsieur : Ariane ne la réécrit
  // jamais. Elle signale seulement les dossiers de famille qui n'existent plus,
  // avec le dossier réel probable, pour qu'il corrige lui-même (sans cela, une
  // famille « Annotations » restée sur un ancien nom sortait ses notes des
  // suggestions et de l'index sémantique, sans rien dire).
  famillesDossiersPerimes() {
    const existants = this.app.vault.getAllLoadedFiles()
      .filter((f) => f && f.children && typeof f.path === 'string')
      .map((f) => f.path);
    if (!existants.length) return [];
    const out = [];
    for (const fam of (this.settings.famillesNotes || [])) {
      for (const d of [].concat((fam && fam.dossiers) || [])) {
        const v = String(d || '').trim();
        if (!v || existants.includes(v)) continue;
        out.push({ famille: fam.nom || '', dossier: v, probable: Ariane.dossierEquivalent(v, existants) });
      }
    }
    return out;
  }

  async saveSettings() {
    // Le dossier des tâches peut avoir changé : l'index « référence → fichier »
    // se lit dessus, on le laisse se reconstruire.
    this._invaliderIndexTaches();
    // Le relevé du compteur de temps vit dans les fichiers du jour du journal
    // du temps (avecDonneesJour) : il ne gonfle plus les réglages.
    if (Number(this.settings.donneesJourVersion) >= 1) {
      const copie = Object.assign({}, this.settings);
      delete copie.tempsHistorique;
      // Sur téléphone, un enregistrement sans changement réécrivait quand
      // même le fichier partagé, qu'iCloud renvoyait à l'ordinateur au risque
      // de croiser une écriture de sa part.
      if (surMobile()) {
        const texte = JSON.stringify(copie);
        if (texte === this._reglagesLus) return;
        this._reglagesLus = texte;
      }
      await this.saveData(copie);
    } else {
      await this.saveData(this.settings);
    }
    // Familles, préfixe, largeur des cartes… : les cartes du canevas se redessinent.
    if (this.canevas) this.canevas.invalider();
  }

  /* --------------------- Renommage d'une propriété ---------------------- */

  // Changer le nom d'une propriété dans les réglages ne touche que les
  // écritures À VENIR : les notes déjà écrites gardent l'ancien nom. D'où cet
  // outil, qui reporte l'ancienne valeur sur la nouvelle dans tout le coffre.
  notesAvecPropriete(nom) {
    const cle = String(nom || '').trim();
    if (!cle) return [];
    const out = [];
    for (const f of this.app.vault.getMarkdownFiles()) {
      const fm = (this.app.metadataCache.getFileCache(f) || {}).frontmatter;
      if (fm && Object.prototype.hasOwnProperty.call(fm, cle)) out.push(f);
    }
    return out;
  }

  // Rend { faites, ignorees, echecs }. Une note qui porte déjà la nouvelle
  // propriété n'est pas touchée : on ne remplace jamais une valeur existante.
  async renommerPropriete(ancien, nouveau) {
    const a = String(ancien || '').trim();
    const n = String(nouveau || '').trim();
    if (!a || !n || a === n) return { faites: 0, ignorees: 0, echecs: 0 };
    let faites = 0, ignorees = 0, echecs = 0;
    for (const f of this.notesAvecPropriete(a)) {
      try {
        let saute = false;
        this.marquerEcriture(f.path);
        await this.app.fileManager.processFrontMatter(f, (fm) => {
          if (!Object.prototype.hasOwnProperty.call(fm, a)) { saute = true; return; }
          if (Object.prototype.hasOwnProperty.call(fm, n) && fm[n] !== null && fm[n] !== '') {
            saute = true; return;
          }
          fm[n] = fm[a];
          delete fm[a];
        });
        if (saute) ignorees += 1; else faites += 1;
      } catch (e) {
        echecs += 1;
        console.error('[Ariane] renommage de propriété', f.path, e);
      }
    }
    return { faites, ignorees, echecs };
  }

  /* --------------------------- Profil portable --------------------------- */

  profilExportable(avecOrganisation) {
    const hors = new Set(Ariane.CLES_MACHINE);
    if (!avecOrganisation) for (const k of Ariane.CLES_ETAT) hors.add(k);
    const out = {};
    for (const [k, v] of Object.entries(this.settings)) if (!hors.has(k)) out[k] = v;
    // Le chemin du modèle de chaque profil d'export est propre à la machine.
    if (Array.isArray(out.exportProfils)) {
      out.exportProfils = out.exportProfils.map((p) => Object.assign({}, p, { modele: '' }));
    }
    return { ariane: this.manifest.version, profil: out };
  }

  async ecrireProfil(avecOrganisation) {
    const nom = 'Ariane - profil' + (avecOrganisation ? ' (avec organisation)' : '') + '.json';
    const chemin = this.manifest.dir + '/' + nom;
    await this.app.vault.adapter.write(chemin,
      JSON.stringify(this.profilExportable(avecOrganisation), null, 2));
    return chemin;
  }

  // À l'import, on ne touche jamais aux clés de machine, même si le fichier
  // en contient : le chemin de pandoc de quelqu'un d'autre n'a aucun sens ici.
  async importerProfil(texte) {
    let j = null;
    try { j = JSON.parse(texte); } catch (e) { return { erreur: 'Fichier illisible (JSON invalide).' }; }
    const profil = (j && j.profil) || j;
    if (!profil || typeof profil !== 'object') return { erreur: 'Ce fichier ne contient pas de profil.' };
    const machine = new Set(Ariane.CLES_MACHINE);
    let n = 0;
    for (const [k, v] of Object.entries(profil)) {
      if (machine.has(k)) continue;
      if (!(k in DEFAULT_SETTINGS)) continue;   // clé inconnue : on l'ignore
      // Les profils d'export importés gardent le modèle que cette machine
      // avait pour eux (même identifiant).
      if (k === 'exportProfils' && Array.isArray(v)) {
        const locaux = new Map((this.settings.exportProfils || []).map((p) => [p.id, p.modele || '']));
        this.settings[k] = v.map((p) => Object.assign({}, p, { modele: locaux.get(p.id) || '' }));
        n += 1;
        continue;
      }
      this.settings[k] = v;
      n += 1;
    }
    await this.saveSettings();
    return { poses: n, version: j && j.ariane };
  }

  //#endregion Ariane · réglages & profils

  //#region Ariane · dossiers & garde-fous d'écriture
  // ── dossiers & garde-fous d'écriture ─────────────────────────────────────

  // Le dossier du greffon, relatif au coffre : celui qu'Obsidian donne, ou à
  // défaut celui de son identifiant dans le dossier de configuration (qui
  // n'est pas forcément « .obsidian »).
  get dossierGreffon() {
    if (this.manifest && this.manifest.dir) return this.manifest.dir;
    return obsidian.normalizePath(this.app.vault.configDir + '/plugins/' + ((this.manifest && this.manifest.id) || 'ariane'));
  }

  get dossierA() {
    return this.settings.dossierAnnotations;
  }
  get dossierR() {
    return this.settings.dossierReferences;
  }

  get dossierT() {
    return this.settings.dossierTaches || '8 - Tâches';
  }

  get dossierNE() {
    return this.settings.dossierNotesEvenements || "10 - Notes d'événements";
  }

  /* ------------------------- Utilitaires d'écriture ------------------------- */

  marquerEcriture(chemin) {
    this.ecrituresRecentes.set(chemin, Date.now());
  }

  ecritePlugin(chemin) {
    const t = this.ecrituresRecentes.get(chemin);
    return t !== undefined && Date.now() - t < FENETRE_ECRITURE_MS;
  }

  antirebond(cle, fn, delai) {
    clearTimeout(this.antirebonds.get(cle));
    this.antirebonds.set(
      cle,
      setTimeout(() => {
        this.antirebonds.delete(cle);
        Promise.resolve(fn()).catch((e) => console.error('[Ariane]', e));
      }, delai || DELAI_ANTIREBOND_MS)
    );
  }

  async ecrire(chemin, contenu, fichierExistant) {
    this.marquerEcriture(chemin);
    const f = fichierExistant || this.app.vault.getAbstractFileByPath(chemin);
    if (f instanceof obsidian.TFile) await this.app.vault.modify(f, contenu);
    else await this.app.vault.create(chemin, contenu);
  }

  async supprimerFichier(file) {
    this.marquerEcriture(file.path);
    await this.app.fileManager.trashFile(file);
  }

  async assurerDossier(chemin) {
    if (!this.app.vault.getAbstractFileByPath(chemin)) {
      this.marquerEcriture(chemin);
      await this.app.vault.createFolder(chemin);
    }
  }

  nettoyerNomFichier(nom) {
    return nom.replace(/[\\/:*?"<>|]/g, '').trim();
  }

  nomFichierAnnotation(bloc) {
    const brut = appliquerModele(this.settings.formatNomFichier || '{{key}}_{{title}}', {
      key: bloc.cle,
      title: bloc.titre,
    });
    const nom = this.nettoyerNomFichier(brut).replace(/[.\s]+$/, '');
    return nom || bloc.cle;
  }

  indexAnnotationsParCle() {
    const map = new Map();
    for (const f of this.app.vault.getMarkdownFiles()) {
      if (!f.path.startsWith(this.dossierA + '/')) continue;
      const cache = this.app.metadataCache.getFileCache(f);
      const fm = cache ? cache.frontmatter : null;
      if (fm && fm['zotflow-auto'] === true && fm['zotflow-anno-key']) {
        map.set(String(fm['zotflow-anno-key']), f);
      }
    }
    return map;
  }

  //#endregion Ariane · dossiers & garde-fous d'écriture

  //#region Ariane · événements vault & métadonnées
  // ── événements vault & métadonnées ───────────────────────────────────────

  /* -------------------------------- Événements ------------------------------- */

  surModification(file) {
    if (!(file instanceof obsidian.TFile) || file.extension !== 'md') return;
    if (this.ecritePlugin(file.path)) return;
    // Numérotation des titres, tenue à jour une fois la frappe posée.
    if (this.dansNumerotation(file) && this.changementLocal(file)) {
      this.antirebond('num:' + file.path, () => this.renumeroterNote(file), 1500);
    }
    // Sur téléphone, Zotero est l'affaire de l'ordinateur : ni verrouillage,
    // ni régénération, ni rattachement (voir changementLocal).
    if (surMobile()) return;

    if (file.path.startsWith(this.dossierA + '/')) {
      if (this.settings.verrouillage) {
        this.antirebond('lock:' + file.path, () => this.verrouiller(file));
      }
      return;
    }
    // Notes de lecture : verrouillées comme les notes d'annotation.
    const lecture = this.settings.dossierNotesLecture;
    if (lecture && file.path.startsWith(lecture + '/')) {
      if (this.settings.verrouillage) {
        this.antirebond('lock:' + file.path, () => this.verrouillerNoteLecture(file));
      }
      return;
    }
    if (!this.settings.regenerationAuto && !this.settings.rattachementZotero) return;
    this.antirebond('src:' + file.path, async () => {
      const contenu = await this.app.vault.read(file);
      if (this.settings.regenerationAuto && contenu.includes(this.settings.marqueurSource)) {
        await this.atomiseSource(file);
      }
      // Ses notes-filles Zotero, recopiées par zotflow : des notes de lecture.
      if (this.settings.regenerationAuto && contenu.includes('ZF_NOTE_BEG_')) {
        await this.atomiserNotesLecture(file);
      }
      if (this.settings.rattachementZotero && this.estSourceZoteroFrontmatter(file)) {
        await this.rattacherReferencesZotero(file);
      }
    });
  }

  surCreation(file) {
    if (!(file instanceof obsidian.TFile) || file.extension !== 'md') return;
    if (this.ecritePlugin(file.path)) return;
    if (surMobile()) return;
    if (!this.settings.regenerationAuto && !this.settings.rattachementZotero) return;
    this.antirebond('src:' + file.path, async () => {
      const contenu = await this.app.vault.read(file);
      if (this.settings.regenerationAuto && contenu.includes(this.settings.marqueurSource)) {
        await this.atomiseSource(file);
      }
      // Ses notes-filles Zotero, recopiées par zotflow : des notes de lecture.
      if (this.settings.regenerationAuto && contenu.includes('ZF_NOTE_BEG_')) {
        await this.atomiserNotesLecture(file);
      }
      if (this.settings.rattachementZotero && this.estSourceZoteroFrontmatter(file)) {
        await this.rattacherReferencesZotero(file);
      }
    });
  }

  // Le bouton « Nouveau » d'une base (ou une création à la main) dépose une
  // note vide dans le dossier des tâches. On la transforme en vraie tâche :
  // référence T26-xxx et entête complète. On ne touche jamais une note qui a
  // déjà un corps rédigé ou un schéma de tâche renseigné.
  surCreationTacheVierge(file) {
    if (!(file instanceof obsidian.TFile) || file.extension !== 'md') return;
    if (this.ecritePlugin(file.path)) return;
    const dossier = this.dossierT;
    if (!file.parent || (file.parent.path !== dossier && !file.path.startsWith(dossier + '/'))) return;
    this.antirebond('tache-vierge:' + file.path, async () => {
      const f = this.app.vault.getAbstractFileByPath(file.path);
      if (!(f instanceof obsidian.TFile)) return;
      const brut = await this.app.vault.read(f);
      // On ne touche pas une note déjà rédigée ou déjà pourvue d'un schéma.
      const corps = brut.replace(/^---[\s\S]*?\n---\r?\n?/, '').trim();
      if (corps.length) return;
      const fm = (this.app.metadataCache.getFileCache(f) || {}).frontmatter || {};
      if (this._lireT(fm, 'statut') || this._lireT(fm, 'debut')
        || this._lireT(fm, 'echeance') || this._lireT(fm, 'parent')
        || this._lireT(fm, 'avancement') != null) return;
      // Nom de fichier générique (« Sans titre ») : on lui attribue une
      // référence T<AA>-<NNN>, comme la commande de création. Un nom choisi
      // par l'utilisateur est respecté (identité par dossier, pas par nom).
      let cible = f;
      let intitule = f.basename;
      if (Ariane.estNomTacheGenerique(f.basename)) {
        intitule = '';
        const noms = this.app.vault.getMarkdownFiles()
          .filter((x) => x.path.startsWith(dossier + '/'))
          .map((x) => x.basename);
        let ref = Ariane.referenceTacheSuivante(noms, this.settings.refGabarit);
        // Rafale de créations : sauter les noms déjà pris en incrémentant les
        // chiffres de fin de la référence, quelle que soit sa forme.
        while (this.app.vault.getAbstractFileByPath(dossier + '/' + ref + '.md')) {
          ref = Ariane.incrementerRef(ref);
        }
        const nouveau = dossier + '/' + ref + '.md';
        this.marquerEcriture(f.path);
        this.marquerEcriture(nouveau);
        await this.app.fileManager.renameFile(f, nouveau);
        cible = this.app.vault.getAbstractFileByPath(nouveau);
        if (!(cible instanceof obsidian.TFile)) return;
      }
      const jour = new Date().toISOString().slice(0, 10);
      const cles = {};
      for (const con of Ariane.CONCEPTS_TACHE) cles[con] = this.cleT(con);
      this.marquerEcriture(cible.path);
      await this.app.vault.modify(cible, Ariane.corpsNouvelleTache({
        intitule, aujourdhui: jour, cles,
        liste: this.settings.listeRappelsDefaut,
      }));
      new obsidian.Notice(tr('Tâche créée : ') + cible.basename);
    }, 450);
  }

  surSuppression(file) {
    if (!(file instanceof obsidian.TFile) || file.extension !== 'md') return;
    if (this.ecritePlugin(file.path)) return;
    // Sur téléphone, une note disparue est le plus souvent un effet d'iCloud :
    // ses annotations et ses liens ne la suivent pas (l'ordinateur s'en charge).
    if (surMobile()) return;
    if (!this.settings.propagerSuppressions) return;
    if (file.path.startsWith(this.dossierA + '/')) {
      this.antirebond('del:' + file.path, () => this.retirerLiens(file.basename));
    } else {
      // Une source supprimée (dans Zotero) : retirer ses annotations, son
      // sous-dossier, et les fiches auteurs qui n'en dépendaient que d'elle.
      this.antirebond('delsrc:' + file.path, () => this.surSuppressionSource(file.basename));
    }
  }

  //#endregion Ariane · événements vault & métadonnées

  //#region Ariane · affichage des notes
  // ── affichage des notes ──────────────────────────────────────────────────

  // Les propriétés d'une note s'ouvrent repliées : une ligne « Propriétés »
  // en tête, qu'un clic déplie. Obsidian n'a pas ce réglage ; son éditeur de
  // propriétés (view.metadataEditor) sait se replier, on le lui demande à
  // chaque note ouverte. Une note déjà ouverte dans son onglet n'est pas
  // repliée de nouveau quand on y revient : ce que l'on a déplié le reste.
  brancherProprietesRepliees() {
    const vus = new WeakMap();      // vue -> chemin de la note déjà repliée
    const replier = () => {
      if (this.settings.proprietesRepliees === false) return;
      this.app.workspace.iterateAllLeaves((leaf) => {
        const v = leaf.view;
        const ed = v && v.metadataEditor;
        const f = v && v.file;
        if (!f || !ed || typeof ed.setCollapse !== 'function' || !(v instanceof obsidian.MarkdownView)) return;
        if (vus.get(v) === f.path) return;
        vus.set(v, f.path);
        ed.setCollapse(true, false);
      });
    };
    // Après Obsidian, qui rétablit l'état replié qu'il a gardé de la note.
    const plusTard = () => window.setTimeout(replier, 60);
    this.registerEvent(this.app.workspace.on('file-open', plusTard));
    this.registerEvent(this.app.workspace.on('layout-change', plusTard));
    this.app.workspace.onLayoutReady(plusTard);
  }

  // Toute note s'ouvre dans un nouvel onglet : un onglet du centre qui
  // montre déjà une note ne la remplace plus. Obsidian n'a pas ce réglage ;
  // on enveloppe WorkspaceLeaf.openFile, par où passent l'explorateur, les
  // liens, la recherche et les vues d'Ariane. Une note déjà ouverte n'est pas
  // dédoublée : on rejoint son onglet. Rien ne change pour un onglet vide,
  // les volets latéraux, ni la même note rouverte (un lien vers un titre).
  brancherNouvelOnglet() {
    const L = obsidian.WorkspaceLeaf;
    if (!L || !L.prototype || typeof L.prototype.openFile !== 'function') return;
    const origine = L.prototype.openFile;
    const greffon = this;
    L.prototype.openFile = function (file, etat) {
      const ws = greffon.app.workspace;
      const actuel = this.view && this.view.file;
      const auCentre = this.getRoot && this.getRoot() === ws.rootSplit;
      if (greffon.settings.toujoursNouvelOnglet === false || !file || !actuel || !auCentre
        || actuel.path === file.path || (etat && etat.ariane_sur_place)) {
        return origine.call(this, file, etat);
      }
      const actif = !etat || etat.active !== false;
      let deja = null;
      ws.iterateRootLeaves((l) => { if (!deja && l !== this && l.view && l.view.file && l.view.file.path === file.path) deja = l; });
      if (deja) {
        ws.setActiveLeaf(deja, { focus: actif });
        // Un état porté (titre, bloc visé) s'applique à l'onglet rejoint.
        if (etat && etat.eState) deja.setEphemeralState(etat.eState);
        return Promise.resolve();
      }
      const neuf = ws.getLeaf('tab');
      return origine.call(neuf, file, etat).then((r) => {
        if (actif) ws.setActiveLeaf(neuf, { focus: true });
        return r;
      });
    };
    this.register(() => { if (L.prototype.openFile !== origine) L.prototype.openFile = origine; });
  }

  //#endregion Ariane · affichage des notes
};
