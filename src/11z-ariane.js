
// ── class Ariane ──────────────────────────────────────────────────────────
// Le point d'assemblage. Ne porte que le cycle de vie : onload, et les
// enregistrements qu'il délègue. À la scission, chaque greffon aura le sien.
class Ariane extends composer(obsidian.Plugin,
  avecSocle,
  avecIa,
  avecNoteReferences,
  avecNoteAtomes,
  avecNoteBiblio,
  avecNoteSchemas,
  avecTachesStatiques,
  avecFriseStatiques,
  avecArticulationStatiques,
  avecTaches,
  avecJournalTaches,
  avecSynchroAgendas,
  avecNotesEvenements,
  avecPublicationSite,
  avecActivite,
  avecChronologie,
  avecDonneesJour,
  avecIphone,
  avecConcentration,
  avecAccueil,
  avecCommentaires,
  avecAssistant,
  avecParagraphes,
  avecNotesManuscrites,
  avecSauvegarde) {
  //#region Ariane · cycle de vie
  // ── cycle de vie ─────────────────────────────────────────────────────────

  async onload() {
    await this.loadSettings();
    this.appliquerStyleAparte();
    this.installerVerrouLecture();
    this.installerAffichageTaches();
    this.appliquerCssPersonnalise();
    this.ecrituresRecentes = new Map();
    this.antirebonds = new Map();
    this.rattachementsIgnores = new Set();

    // État du panier flottant d'annotations.
    this.panier = [];
    this.panierEl = null;
    this.glisseDepuisPanier = false;
    this.register(() => this.fermerPanier());
    this.argFenetreEl = null;
    this.suggAncrage = null;
    this.register(() => this.fermerFenetreArgument());

    this.addSettingTab(new ArianeSettingTab(this.app, this));

    this.addRibbonIcon('layers', "Panier de notes (Ariane)", () => this.basculerPanier());

    // Le reste du démarrage, dans l'ordre : ce que le greffon OFFRE (commandes,
    // vues, interface), puis ce à quoi il RÉAGIT (extensions d'éditeur, écoutes),
    // puis ce qui attend la disposition. Chaque étape est une méthode juste
    // en dessous : y ajouter une commande ou une écoute, pas ici.
    this._enregistrerCommandes();
    this._enregistrerVues();
    this._brancherInterface();
    this._installerExtensionsEditeur();
    this._brancherEvenements();
    this._demarrerMinuteries();
    // Le coffre n'est lisible qu'une fois la disposition prête : c'est là
    // qu'on peut voir quels dossiers existent vraiment.
    this.app.workspace.onLayoutReady(async () => {
      // Une vue d'un module coupé, restée dans la disposition, se ferme :
      // Obsidian la montrerait sinon comme une vue introuvable.
      const vuesDeModule = [['zfa-suggestions', 'suggestions'], [TYPE_VUE_INCOHERENCES, 'taches'],
        [TYPE_VUE_CHRONOLOGIE, 'temps'], [TYPE_VUE_RELECTURE, 'correcteur'], [TYPE_VUE_COMMENTAIRES, 'commentaires']];
      for (const [type, mod] of vuesDeModule) if (!this.module(mod)) this.app.workspace.detachLeavesOfType(type);
      const corriges = this.reconcilierDossiersReglages();
      if (corriges.length) {
        await this.saveSettings();
        new obsidian.Notice(tr('Ariane : dossiers renommés, réglages mis à jour.\n')
          + corriges.join('\n'), 15000);
      }
      const perimes = this.famillesDossiersPerimes();
      if (perimes.length) {
        new obsidian.Notice(tr('Ariane : dossiers de familles introuvables, à corriger dans les réglages d’Ariane, onglet « Familles de notes ».\n')
          + perimes.map((p) => p.famille + ' : « ' + p.dossier + ' »'
            + (p.probable ? tr(' (peut-être « ') + p.probable + ' »)' : '')).join('\n'), 20000);
      }
    });
  }

  // Toutes les commandes de la palette. Un seul endroit où chercher
  // « pourquoi cette commande fait ça » — et où en ajouter une.
  _enregistrerCommandes() {
    this.addCommand({
      id: 'atomise-active',
      bureau: true,
      module: 'annotations',
      name: tr('Atomiser : la note source active'),
      icon: 'atom',
      callback: () => this.commandeNoteActive(),
    });
    this.addCommand({
      id: 'distractions-classer',
      module: 'temps',
      name: tr('Distractions : classer les sites et applications inconnus (IA)'),
      icon: 'shield-alert',
      callback: () => {
        const jours = [];
        for (let k = 0; k < 7; k++) jours.push(Ariane.decalerJour(jourIsoDe(new Date()), -k));
        this.avecHaloIA(() => this.classerDistractionsInconnues(jours, false));
      },
    });
    this.addCommand({
      id: 'sommaire-lecture',
      module: 'annotations',
      name: tr('Lecture : sommaire à imprimer (annotations d’une source)'),
      icon: 'list-ordered',
      callback: () => this.ouvrirSommaireLecture(),
    });
    this.addCommand({
      id: 'journee-resumer',
      module: 'temps',
      name: tr('Journée : résumer ma journée (IA)'),
      icon: 'sunset',
      callback: () => this.avecHaloIA(() => this.resumerJournee(jourIsoDe(new Date()))),
    });
    this.addCommand({
      id: 'activite-resumer-semaine',
      module: 'temps',
      name: tr('Activité réelle : résumer la semaine affichée (IA)'),
      icon: 'sparkles',
      checkCallback: (verif) => {
        if (!this.activiteDisponible()) return false;
        if (!verif) this.avecHaloIA(() => this.resumerSemaineAffichee());
        return true;
      },
    });
    this.addCommand({
      id: 'atomise-tout',
      bureau: true,
      module: 'annotations',
      name: tr('Atomiser : toutes les sources'),
      callback: () => this.atomiserTout(),
    });
    this.addCommand({
      id: 'retirer-alias-liens',
      module: 'annotations',
      name: tr('Entretien : retirer l’alias des liens d’annotation'),
      callback: () => this.retirerAliasLiensAnnotation(),
    });
    this.addCommand({
      id: 'normaliser-conjonctions-references',
      module: 'annotations',
      name: tr('Entretien : normaliser les conjonctions des références'),
      callback: () => this.normaliserConjonctionsReferences(),
    });
    this.addCommand({
      id: 'panier-annotations',
      module: 'citations',
      name: tr("Panier de notes : afficher ou masquer"),
      callback: () => this.basculerPanier(),
    });
    this.addCommand({
      id: 'lier-reference-zotero',
      bureau: true,
      module: 'annotations',
      name: tr('Références en attente : lier la référence active à une fiche Zotero'),
      callback: () => this.assistantLiageReference(),
    });
    this.addCommand({
      id: 'rattacher-toutes-references',
      bureau: true,
      module: 'annotations',
      name: tr('Références en attente : rattacher automatiquement'),
      callback: () => this.rattacherToutesReferences(),
    });
    this.addCommand({
      id: 'incoherences-taches',
      module: 'taches',
      name: tr('Tâches : incohérences'),
      callback: () => this.ouvrirVueIncoherences(),
    });
    this.addCommand({
      id: 'ouvrir-chronologie',
      module: 'temps',
      name: tr("Ouvrir la chronologie d'activité"),
      callback: () => this.ouvrirChronologie(),
    });
    this.addCommand({
      id: 'harmoniser-colonnes-bases',
      module: 'taches',
      name: tr('Tâches : harmoniser les noms de colonnes des bases'),
      callback: () => this.harmoniserNomsColonnesBases().catch(() => {}),
    });
    this.addCommand({
      id: 'completer-concepts-taches',
      module: 'taches',
      name: tr('Tâches : compléter les propriétés manquantes'),
      callback: async () => {
        const n = await this.semerConceptsTache();
        new obsidian.Notice(n + tr(' note(s) de tâche complétée(s).'));
      },
    });
    this.addCommand({
      id: 'relire-incoherences-taches',
      module: 'taches',
      name: tr('Tâches : relire les incohérences'),
      callback: () => {
        const r = this.recalculerIncoherences();
        const n = r.cycles.length + r.dates.length + r.morts.length;
        new obsidian.Notice(n + tr(' incohérence(s).'));
      },
    });
    this.addCommand({
      id: 'creer-tache',
      module: 'taches',
      name: tr('Tâches : créer une tâche'),
      icon: 'list-plus',
      callback: () => new ModaleTache(this.app, this, {
        apres: async (ref) => {
          const f = this.fichierDeRef(ref);
          if (f) await this.app.workspace.getLeaf(true).openFile(f);
        },
      }).open(),
    });
    this.addCommand({
      id: 'fusionner-taches',
      module: 'taches',
      name: tr('Tâches : fusionner deux tâches'),
      icon: 'merge',
      // Depuis une note de tâche, elle est la première des deux.
      callback: () => {
        const f = this.app.workspace.getActiveFile();
        this.ouvrirFusion(f ? this.refDeChemin(f.path) : null);
      },
    });
    this.addCommand({
      id: 'structurer-brouillon-taches',
      module: 'taches',
      name: tr('Tâches : structurer un brouillon (IA)'),
      callback: () => {
        const ed = this.app.workspace.activeEditor && this.app.workspace.activeEditor.editor;
        const sel = ed && ed.getSelection ? ed.getSelection() : '';
        new ModaleStructurerTaches(this, sel && sel.trim() ? sel : '').open();
      },
    });
    this.addCommand({
      id: 'decouper-tache-active',
      module: 'taches',
      name: tr('Tâches : découper la tâche active (IA)'),
      callback: () => {
        const f = this.app.workspace.getActiveFile();
        const ref = f && this.refDeChemin(f.path);
        if (!ref) { new obsidian.Notice(tr('Ouvrez d\'abord une note de tâche.')); return; }
        this.ouvrirDecoupage(ref);
      },
    });
    // Événements de l'agenda reliés à la tâche ouverte, par leur note.
    this.addCommand({
      id: 'associer-evenement-tache',
      module: 'taches',
      name: tr('Tâches : associer un événement à cette tâche…'),
      icon: 'calendar-plus',
      callback: () => {
        const f = this.app.workspace.getActiveFile();
        const ref = f && this.refDeChemin(f.path);
        if (!ref) { new obsidian.Notice(tr('Ouvrez d\'abord une note de tâche.')); return; }
        this.choisirEvenementPourTache(ref).catch(() => {});
      },
    });
    this.addCommand({
      id: 'ajouter-ressource-tache',
      module: 'taches',
      name: tr('Tâches : ajouter une ressource à cette tâche…'),
      icon: 'paperclip',
      callback: () => {
        const f = this.app.workspace.getActiveFile();
        const ref = f && this.refDeChemin(f.path);
        if (!ref) { new obsidian.Notice(tr('Ouvrez d\'abord une note de tâche.')); return; }
        this.choisirRessource(ref, (l) => { this.ajouterRessourcesTache(ref, l).catch(() => {}); });
      },
    });
    this.addCommand({
      id: 'lier-note-evenement',
      module: 'taches',
      name: tr('Événement : relier cette note à un événement…'),
      icon: 'calendar-check',
      callback: () => { this.lierNoteActiveAEvenement().catch(() => {}); },
    });
    this.addCommand({
      id: 'notes-jointes-evenement',
      module: 'taches',
      name: tr('Notes et fichiers joints (événement ou tâche)…'),
      icon: 'link',
      callback: () => this.ouvrirNotesJointesActive(),
    });
    this.addCommand({
      id: 'importer-pieces-evenement',
      module: 'taches',
      bureau: true,
      name: tr('Événement : importer ses pièces jointes dans le coffre'),
      icon: 'paperclip',
      callback: () => { this.importerPiecesNoteActive().catch(() => {}); },
    });
    this.addCommand({
      id: 'dissocier-evenement-tache',
      module: 'taches',
      name: tr('Tâches : dissocier un événement de cette tâche…'),
      icon: 'calendar-minus',
      callback: () => {
        const f = this.app.workspace.getActiveFile();
        const ref = f && this.refDeChemin(f.path);
        if (!ref) { new obsidian.Notice(tr('Ouvrez d\'abord une note de tâche.')); return; }
        this.choisirEvenementADissocier(ref);
      },
    });
    this.addCommand({
      id: 'normaliser-intitules-taches',
      module: 'taches',
      name: tr('Tâches : normaliser les intitulés (IA)'),
      callback: async () => {
        const lignes = await this.normaliserIntitules(null);
        new ModaleRevueLot(this.app, {
          titre: tr('Normaliser les intitulés'),
          aide: tr('Décochez ce que vous ne voulez pas ; le texte reste modifiable.'),
          lignes, editable: true,
          appliquer: async (sel) => {
            let n = 0;
            for (const r of sel) { if (await this.renommerTitreTache(r.ref, r.apres)) n += 1; }
            return n;
          },
        }).open();
      },
    });
    this.addCommand({
      id: 'verifier-familles-taches',
      module: 'taches',
      name: tr('Tâches : vérifier les familles (IA)'),
      callback: async () => {
        const lignes = await this.verifierFamilles(null);
        new ModaleRevueLot(this.app, {
          titre: tr('Vérifier les familles'),
          aide: tr('L\'IA propose une famille différente pour ces tâches.'),
          lignes,
          appliquer: async (sel) => {
            let n = 0;
            for (const r of sel) { if (await this.majTache(r.ref, { famille: r.apres })) n += 1; }
            return n;
          },
        }).open();
      },
    });
    this.addCommand({
      id: 'ajouter-tache-langage-naturel',
      module: 'taches',
      name: tr('Tâches : ajouter (langage naturel, IA)'),
      // La fenêtre de création s'ouvre d'elle-même sur le langage naturel.
      callback: () => new ModaleTache(this.app, this, {
        apres: async (ref) => {
          const f = this.fichierDeRef(ref);
          if (f) await this.app.workspace.getLeaf(true).openFile(f);
        },
      }).open(),
    });
    this.addCommand({
      id: 'resoudre-sources-lecture',
      module: 'taches',
      name: tr('Tâches : résoudre les sources des tâches de lecture'),
      callback: async () => {
        const avis = new obsidian.Notice(tr('Recherche des sources…'), 0);
        let lignes = [];
        try { lignes = await this.resoudreSourcesLecture(null); } finally { avis.hide(); }
        new ModaleRevueLot(this.app, {
          titre: tr('Résoudre les sources (lecture)'),
          aide: tr('Rapprochement d\'une source en clair d\'une fiche @citekey du coffre.'),
          lignes, editable: true,
          appliquer: async (sel) => {
            let n = 0;
            for (const r of sel) { if (await this.majTache(r.ref, { source: r.apres })) n += 1; }
            return n;
          },
        }).open();
      },
    });
    this.addCommand({
      id: 'rappels-pousser',
      module: 'rappels',
      name: tr('Tâches : synchroniser les rappels'),
      callback: () => this.pousserRappels(false),
    });
    this.addCommand({
      id: 'rappels-relever',
      module: 'rappels',
      name: tr('Tâches : relever les rappels (terminés, échéances)'),
      callback: () => this.releverRappels(false),
    });
    this.addCommand({
      id: 'agenda-pousser',
      module: 'rappels',
      name: tr('Tâches : synchroniser vers Apple Agenda'),
      callback: () => this.pousserAgenda(false),
    });
    this.addCommand({
      id: 'agenda-relever',
      module: 'rappels',
      name: tr('Tâches : relever Apple Agenda'),
      callback: () => this.releverAgenda(false),
    });
    this.addCommand({
      id: 'agenda-diagnostic',
      module: 'rappels',
      name: tr('Tâches : diagnostiquer Apple Agenda'),
      callback: () => this.diagnostiquerAgenda(),
    });
    this.addCommand({
      id: 'agenda-nettoyer',
      module: 'rappels',
      name: tr('Tâches : nettoyer les doublons Apple Agenda'),
      callback: () => this.nettoyerAgenda(false),
    });
    this.addCommand({
      id: 'modifier-tache',
      module: 'taches',
      name: tr('Tâches : modifier une tâche…'),
      callback: () => {
        const items = this.tachesPourGantt()
          .map((t) => ({ nom: t.intitule + '  (' + t.ref + ')', cle: t.ref }));
        if (!items.length) { new obsidian.Notice(tr('Aucune tâche.')); return; }
        new ChoixListeModal(this.app, tr('Tâche à modifier…'), items, (it) => {
          if (it) new ModaleTache(this.app, this, { ref: it.cle }).open();
        }).open();
      },
    });
    this.addCommand({
      id: 'temps-reporter',
      module: 'temps',
      name: tr('Temps : reporter maintenant dans les notes'),
      callback: async () => {
        await this.reporterTemps();
        new obsidian.Notice(tr('Temps reporté dans les propriétés.'));
      },
    });
    this.addCommand({
      id: 'citations-replier',
      module: 'citations',
      name: tr('Citations : tout replier'),
      callback: () => this.basculerCitations(true),
    });
    this.addCommand({
      id: 'citations-deplier',
      module: 'citations',
      name: tr('Citations : tout déplier'),
      callback: () => this.basculerCitations(false),
    });
    this.addCommand({
      id: 'citations-basculer',
      module: 'citations',
      name: tr('Citations : replier ou déplier'),
      icon: 'quote',
      callback: () => this.basculerCitations(!this.settings.citationsRepliees),
    });
    this.addCommand({
      id: 'citer-annotation',
      module: 'citations',
      name: tr('Citations : citer une annotation…'),
      icon: 'text-quote',
      editorCallback: (editor) => this.citerAnnotation(editor),
    });
    this.addCommand({
      id: 'citations-rafraichir',
      module: 'citations',
      name: tr('Citations : rafraîchir les libellés…'),
      callback: () => new ChoixListeModal(this.app, 'Rafraîchir les libellés de citation', [
        { nom: 'Note active', portee: 'active' },
        { nom: 'Toutes les notes du coffre', portee: 'tout' },
      ], (c) => this.rafraichirCitations(c.portee)).open(),
    });
    this.addCommand({
      id: 'biblio-note',
      module: 'citations',
      name: tr('Bibliographie : recomposer celle de la note active'),
      icon: 'library',
      callback: () => {
        const f = this.app.workspace.getActiveFile();
        if (f) this.majBibliographie(f); else new obsidian.Notice(tr('Ouvrez une note.'));
      },
    });
    this.addCommand({
      id: 'biblio-tout',
      module: 'citations',
      name: tr('Bibliographie : recomposer celles de toutes les notes'),
      callback: () => this.majBibliographieToutes(),
    });
    this.addCommand({
      id: 'schema-synchroniser-tout',
      module: 'schemas',
      name: tr('Schémas : synchroniser dans les notes'),
      callback: () => this.synchroniserTousSchemas(),
    });
    this.addCommand({
      id: 'carte-valider',
      module: 'schemas',
      name: tr('Schémas : valider le schéma actif'),
      callback: () => this.validerCarte(),
    });
    this.addCommand({
      id: 'carte-interroger',
      module: 'schemas',
      name: tr('Schémas : interroger le graphe'),
      callback: () => this.interrogerGraphe(),
    });
    this.addCommand({
      id: 'notes-lecture-atomiser',
      bureau: true,
      module: 'annotations',
      name: tr('Atomiser : les notes-filles Zotero'),
      callback: () => this.atomiserToutesNotesLecture(),
    });
    this.addCommand({
      id: 'ouvrir-dans-zotero',
      module: 'annotations',
      name: tr('Annotations : ouvrir dans Zotero'),
      callback: () => this.ouvrirDansZotero(),
    });
    this.addCommand({
      id: 'verifier-modele-word',
      module: 'export',
      name: tr('Word : vérifier le modèle'),
      callback: () => this.verifierModeleWord(),
    });
    this.addCommand({
      id: 'decouper-bibliographies',
      bureau: true,
      module: 'annotations',
      name: tr('Références citées : structurer les entrées non structurées'),
      callback: () => this.decouperBibliographies(),
    });
    this.addCommand({
      id: 'reparer-liens-auteurs',
      module: 'annotations',
      name: tr('Entretien : réparer les liens d’auteurs'),
      callback: () => this.reparerLiensAuteurs(),
    });
    this.addCommand({
      id: 'arbitrer-references-attente',
      module: 'annotations',
      name: tr('Références en attente : ouvrir la liste'),
      callback: () => this.ouvrirVueReferences(),
    });
    this.addCommand({
      id: 'exporter-word-zotero',
      module: 'export',
      name: tr('Word : exporter avec citations Zotero'),
      icon: 'file-output',          // son bouton dans la barre d'édition
      callback: () => this.exporterWordZotero(),
    });
    this.addCommand({
      id: 'bibliographie-citee-source',
      bureau: true,
      module: 'annotations',
      name: tr('Références citées : extraire celles de la source active'),
      callback: () => this.genererBibliographieSource(),
    });
    this.addCommand({
      id: 'arreter-bibliographies',
      bureau: true,
      module: 'annotations',
      name: tr('Références citées : interrompre l’extraction'),
      callback: () => {
        if (!this.bibliosEnCours) { new obsidian.Notice(tr('Aucune génération en cours.')); return; }
        this.bibliosEnCours = false;
      },
    });
    this.addCommand({
      id: 'bibliographies-citees-toutes',
      bureau: true,
      module: 'annotations',
      name: tr('Références citées : extraire celles de toutes les sources'),
      callback: () => this.genererToutesBibliographies(),
    });
    this.addCommand({
      id: 'fusionner-doublons-auteurs',
      module: 'annotations',
      name: tr('Entretien : fusionner les doublons d’auteurs'),
      callback: () => this.ouvrirFusionAuteurs(),
    });
    this.addCommand({
      id: 'suggestions-ouvrir',
      module: 'suggestions',
      name: tr('Annotations : ouvrir le panneau de suggestions'),
      callback: () => this.ouvrirVueSuggestions(),
    });
    this.addCommand({
      id: 'suggestions-reconstruire',
      module: 'suggestions',
      name: tr('Annotations : reconstruire l’index des suggestions'),
      callback: async () => {
        const n = await this.construireIndexSuggestions();
        new obsidian.Notice(tr('Index de suggestions reconstruit (') + n + ' notes).');
        this.majSuggestions();
      },
    });
    this.addCommand({
      id: 'publier-site',
      module: 'publication',
      name: tr('Site : publier'),
      callback: () => this.publierSite(),
    });
    // Canevas : les commandes qui agissent sur un canevas n'apparaissent que
    // lorsqu'un canevas est actif.
    const surCanevas = (action) => (verifier) => {
      const s = this.canevas && this.canevas.surfaceActive();
      if (!s) return false;
      if (!verifier) action(s);
      return true;
    };
    this.addCommand({
      id: 'canevas-nouveau',
      module: ['canevas', 'taches'],
      name: tr('Canevas : nouveau canevas de tâches'),
      callback: () => this.canevas && this.canevas.creerCanevas(),
    });
    this.addCommand({
      id: 'canevas-ajouter-tache',
      module: ['canevas', 'taches'],
      name: tr('Canevas : poser une tâche existante…'),
      checkCallback: surCanevas((s) => s.choisirTache(s._centre())),
    });
    this.addCommand({
      id: 'canevas-nouvelle-tache',
      module: ['canevas', 'taches'],
      name: tr('Canevas : nouvelle tâche…'),
      checkCallback: surCanevas((s) => s.nouvelleTache(s._centre())),
    });
    this.addCommand({
      id: 'canevas-panneau',
      module: ['canevas', 'taches'],
      name: tr('Canevas : panneau des tâches'),
      checkCallback: surCanevas((s) => s.basculerPanneau()),
    });
    this.addCommand({
      id: 'zotero-references-orphelines',
      bureau: true,
      module: 'annotations',
      name: tr('Zotero : notes de références orphelines…'),
      callback: () => this.revoirReferencesOrphelines(false),
    });
    this.addCommand({
      id: 'google-relier',
      module: 'rappels',
      name: tr('Google Agenda : relier mon compte'),
      callback: () => this.relierGoogle(),
    });
    this.addCommand({
      id: 'google-synchroniser',
      module: 'rappels',
      name: tr('Google Agenda : synchroniser les créneaux'),
      callback: () => this.pousserGoogle(false),
    });
    this.addCommand({
      id: 'google-relever',
      module: 'rappels',
      name: tr('Google Agenda : relever les événements'),
      callback: () => this.releverGoogle(false),
    });
    this.addCommand({
      id: 'ouvrir-presentation',
      module: 'annotations',
      name: tr('Ariane : ouvrir la présentation'),
      callback: () => this.ouvrirPresentation(),
    });
    this.addCommand({
      id: 'tutoriel-lancer',
      module: 'annotations',
      name: tr('Ariane : lancer le tutoriel'),
      callback: () => this.creerTutoriel(),
    });
    this.addCommand({
      id: 'concepts-uniformiser-liens',
      module: 'familles',
      name: tr('Notes conceptuelles : mettre les liens au format de la phrase…'),
      callback: () => this.revoirLiensConcepts(),
    });
    this.addCommand({
      id: 'titres-numeroter',
      module: 'typographie',
      name: tr('Titres : choisir les dossiers numérotés et numéroter…'),
      callback: () => this.choisirDossiersNumerotation(),
    });
    this.addCommand({
      id: 'titres-renumeroter-note',
      module: 'typographie',
      name: tr('Titres : renuméroter cette note'),
      checkCallback: (verif) => {
        const f = this.app.workspace.getActiveFile();
        if (!this.dansNumerotation(f)) return false;
        if (!verif) this.renumeroterNote(f);
        return true;
      },
    });
    this.addCommand({
      id: 'annotations-sources-mentionnees',
      bureau: true,
      module: 'annotations',
      name: tr('Annotations : revoir les sources mentionnées dans mes commentaires…'),
      callback: () => this.revoirMentionsDeSources(),
    });
    this.addCommand({
      id: 'canevas-ouvrir',
      module: ['canevas', 'taches'],
      name: tr('Canevas : ouvrir un canevas de tâches…'),
      callback: () => this.canevas && this.canevas.ouvrirCanevas(),
    });
    this.addCommand({
      id: 'canevas-tracer-relations',
      module: ['canevas', 'taches'],
      name: tr('Canevas : tracer les relations entre les tâches'),
      checkCallback: surCanevas((s) => s.tracerTout()),
    });
    this.addCommand({
      id: 'correcteur-basculer',
      module: 'correcteur',
      name: tr('Correcteur Apple : activer ou désactiver'),
      callback: async () => {
        this.settings.correcteurApple = this.settings.correcteurApple === false;
        await this.saveSettings();
        if (this.correcteur) this.correcteur.relancer(false);
        new obsidian.Notice(this.settings.correcteurApple === false
          ? tr('Correcteur Apple désactivé.') : tr('Correcteur Apple activé.'));
      },
    });
    this.addCommand({
      id: 'correcteur-relire',
      module: 'correcteur',
      name: tr('Correcteur Apple : relire la note, faute par faute'),
      icon: 'scan-search',
      editorCallback: (editeur) => {
        if (this.correcteur && editeur && editeur.cm) this.correcteur.guidee.ouvrir(editeur.cm);
      },
    });
    this.addCommand({
      id: 'bases-icone-vue',
      module: 'annotations',
      name: tr('Bases : icône de la vue affichée…'),
      checkCallback: (verif) => {
        const cible = this.iconesBases && this.iconesBases.vueActive();
        if (!cible) return false;
        if (verif) return true;
        this.iconesBases.ouvrirChoix(cible.chemin, cible.nom);
        return true;
      },
    });
    this.addCommand({
      id: 'correcteur-volet',
      module: 'correcteur',
      name: tr('Correcteur Apple : ouvrir ou fermer le volet de relecture'),
      icon: 'spell-check',
      callback: () => this.correcteur && this.correcteur.basculerVolet(),
    });
    this.addCommand({
      id: 'organisation-repartir',
      bureau: true,
      module: 'taches',
      name: tr('Tâches : répartir sur la semaine (IA)'),
      callback: () => this.repartirSemaineIA().catch((e) => new obsidian.Notice(
        tr('Répartition impossible : ') + (e && e.message ? e.message : e), 10000)),
    });
    this.addCommand({
      id: 'organisation-ouvrir',
      module: 'taches',
      name: tr('Tâches : ouvrir la gestion de l’organisation'),
      callback: () => this.ouvrirGestionOrganisation(),
    });
    this.addCommand({
      id: 'claude-installer',
      module: 'claude',
      name: tr('Claude : installer ou mettre à jour la compétence et les outils des tâches'),
      callback: () => {
        if (!this.pont) return;
        try {
          const faits = this.pont.installerPourClaude();
          new obsidian.Notice(tr('Claude : installé ou mis à jour : ') + faits.join(', ')
            + tr('.\nOuvrez une nouvelle conversation dans Claudian pour en profiter.'), 12000);
        } catch (e) {
          new obsidian.Notice(tr('Installation pour Claude impossible : ') + (e && e.message ? e.message : e), 12000);
        }
      },
    });
    this.addCommand({
      id: 'claude-annuler',
      module: 'claude',
      name: tr('Claude : annuler les derniers changements acceptés'),
      callback: () => this.pont && this.pont.annulerDerniereProposition(),
    });
    this.addCommand({
      id: 'barre-basculer',
      module: 'barre',
      name: tr('Barre d’édition : replier ou déplier'),
      callback: () => this.barre && this.barre.basculerRepli(),
    });
    // La barre d'édition (section 21) : chaque bouton est l'une de ces
    // commandes, et chacune reste accessible depuis la palette et par
    // raccourci clavier. Elles sont déclarées en un seul endroit, le
    // catalogue BARRE_COMMANDES, pour que barre et palette ne divergent pas.
    for (const c of BARRE_COMMANDES) {
      this.addCommand({
        id: c.id,
        module: 'barre',
        name: tr(c.nom),
        editorCallback: (editeur, vue) => {
          try {
            const r = c.sur(editeur, vue, this);
            if (r && typeof r.catch === 'function') r.catch((e) => this._barreEchec(c, e));
          } catch (e) { this._barreEchec(c, e); }
        },
      });
    }
  }

  _barreEchec(c, e) {
    console.error('[Ariane] barre d’édition, ' + c.id + ' :', e);
    new obsidian.Notice(tr('L’opération a échoué : ') + (e && e.message ? e.message : e));
  }

  // Volets latéraux et vues de base (frise, calendrier).
  // Les vues de base n'existent que si Bases est actif.
  _enregistrerVues() {
    // La présentation et le tutoriel : leurs zones vivantes, et l'ouverture
    // de la présentation au tout premier lancement.
    this.installerAccueil();
    // Panneau de suggestions dynamiques (moteur lexical local).
    if (this.module('suggestions')) this.registerView('zfa-suggestions', (leaf) => new VueSuggestionsZotflow(leaf, this));
    this.registerView(TYPE_VUE_REFS, (leaf) => new VueReferencesAttente(leaf, this));
    if (this.module('taches')) this.registerView(TYPE_VUE_INCOHERENCES, (leaf) => new VueIncoherencesTaches(leaf, this));
    if (this.module('temps')) this.registerView(TYPE_VUE_CHRONOLOGIE, (leaf) => new VueChronologie(leaf, this));
    if (this.module('correcteur')) this.registerView(TYPE_VUE_RELECTURE, (leaf) => new VueRelecture(leaf, this));
    // Les icônes des vues de base : posées après Obsidian, qui n'en connaît
    // qu'une par type de vue.
    this.iconesBases = new IconesVuesBases(this);
    this.addChild(this.iconesBases);
    // Le canevas natif d'Obsidian reçoit les cartes de tâches (section 16) :
    // pas une vue à nous, une intégration qui suit les .canvas ouverts. Les
    // vues « Graphe » qui restent dans les .base y sont converties.
    if (this.module('canevas')) {
      this.canevas = new IntegrationCanevas(this);
      this.addChild(this.canevas);
      this.app.workspace.onLayoutReady(() => { if (this.canevas) this.canevas.migrerVuesGraphe(); });
    }
    // Le correcteur du système dans l'éditeur (Mac) : l'extension CodeMirror
    // est enregistrée avec les autres, dans _installerExtensionsEditeur.
    if (this.module('correcteur')) {
      this.correcteur = new CorrecteurApple(this);
      this.addChild(this.correcteur);
    }
    // Le tableau de bord des tâches, dans une note ordinaire (section 19).
    if (this.module('taches')) {
      this.registerMarkdownCodeBlockProcessor('ariane-organisation',
        (_src, el, ctx) => ctx.addChild(new BlocOrganisation(this, el)));
    }
    // La barre d'édition : une par volet de note, posée sous la barre
    // d'onglets. Elle n'a aucun geste à elle, elle appelle des commandes.
    if (this.module('barre')) {
      this.barre = new BarreEdition(this);
      this.addChild(this.barre);
    }
    // Le pont vers Claude (section 22) : le serveur MCP ariane-taches passe
    // par lui pour lire les tâches avec la logique d'Ariane.
    if (this.module('claude')) {
      this.pont = new PontClaude(this);
      this.addChild(this.pont);
    }
    // La frise est une vue de base : elle n'existe que si Bases est actif.
    if (typeof this.registerBasesView === 'function' && this.module('taches')) {
      const Vue = fabriquerVueFriseBase(this);
      this.registerBasesView(TYPE_VUE_BASE_FRISE, {
        name: tr('Frise'),
        icon: 'calendar-range',
        factory: (controleur, conteneur) => new Vue(controleur, conteneur),
        // Les réglages de la frise se déclarent ici pour figurer dans
        // « Configurer la vue », comme ceux des vues natives, et se ranger
        // dans le fichier .base. Ils restent doublés dans la barre de la frise,
        // qu'on manipule sans arrêt.
        options: (config) => [
          {
            type: 'dropdown', key: 'rowHeight', displayName: tr('Hauteur de ligne'),
            default: 'medium',
            options: { short: tr('Courte'), medium: tr('Moyenne'),
                       tall: tr('Haute'), extra: tr('Très haute') },
          },
          {
            type: 'dropdown', key: 'zoom', displayName: tr('Échelle'), default: 'mois',
            options: { jour: tr('Jour'), semaine: tr('Semaine'), mois: tr('Mois'),
                       trimestre: tr('Trimestre'), 'année': tr('Année') },
          },
          {
            type: 'dropdown', key: 'libelleSemaine',
            displayName: tr('Libellé des semaines'), default: 'numero',
            options: { numero: tr('nº de semaine'), dates: tr('dates'),
                       'les-deux': tr('les deux') },
            shouldHide: () => config.get('zoom') !== 'semaine',
          },
        ],
      });
      const VueCal = fabriquerVueCalendrierBase(this);
      this.registerBasesView(TYPE_VUE_BASE_CALENDRIER, {
        name: tr('Calendrier'),
        icon: 'calendar-days',
        factory: (controleur, conteneur) => new VueCal(controleur, conteneur),
        options: () => [
          { type: 'dropdown', key: 'calMode', displayName: tr('Vue'), default: 'mois',
            options: { mois: tr('Mois'), semaine: tr('Semaine') } },
          { type: 'text', key: 'calHeureDebut', displayName: tr('Heure de début (semaine)'), default: '07:00' },
          { type: 'text', key: 'calHeureFin', displayName: tr('Heure de fin (semaine)'), default: '21:00' },
        ],
      });
    }
    // « famille » est un texte pour Obsidian ; le menu déroulant se fait
    // côté carte (l'API n'expose pas de type énuméré).
    try {
      const mtm = this.app.metadataTypeManager;
      if (mtm && typeof mtm.setType === 'function'
        && (!mtm.properties || !mtm.properties.famille)) {
        mtm.setType('famille', 'text');
      }
    } catch (e) { /* metadataTypeManager indisponible : sans gravité */ }
  }

  // Icônes du ruban, aperçu au survol, glisser-déposer d'annotations et
  // post-traitements Markdown.
  _brancherInterface() {
    // Commentaires en marge (section 23) : volet, commandes, surlignage.
    if (this.module('commentaires')) this.brancherCommentaires();
    // L'assistant IA (section 24) : outils d'écriture, barre de demande.
    if (this.module('assistant')) this.brancherAssistant();
    // Les paragraphes numérotés et déplaçables (section 25).
    if (this.module('paragraphes')) this.brancherParagraphes();
    // Les cahiers de la Boox, relus sur le WebDAV.
    if (this.module('manuscrites')) this.brancherNotesManuscrites();
    // La sauvegarde quotidienne du coffre.
    if (this.module('sauvegarde')) this.brancherSauvegarde();
    this.addRibbonIcon('quote', 'Citations : replier ou déplier (Ariane)',
      () => this.basculerCitations(!this.settings.citationsRepliees));
    if (this.module('suggestions')) this.addRibbonIcon('sparkles', "Suggestions d'annotations (Ariane)", () => this.ouvrirVueSuggestions());
    this.addRibbonIcon('scale', tr('Références en attente (Ariane)'), () => this.ouvrirVueReferences());
    if (this.module('temps')) this.addRibbonIcon('history', tr("Chronologie d'activité (Ariane)"), () => this.ouvrirChronologie());
    // Le correcteur n'existe que sur Mac : ailleurs, l'icône n'aurait rien
    // à ouvrir. La bascule du ruban se cale donc sur ce que le système offre.
    if (this.correcteur && AssistantApple.disponible()) {
      this.addRibbonIcon('spell-check', tr('Relecture (Ariane)'), () => this.correcteur.basculerVolet());
    }
    // Déclare le panneau comme source d'aperçu au survol (« Page preview »).
    if (this.registerHoverLinkSource) {
      if (this.module('suggestions')) this.registerHoverLinkSource('zfa-suggestions', { display: tr('Suggestions (Ariane)'), defaultMod: false });
      this.registerHoverLinkSource('zfa-partout', { display: 'Ariane — liens (chat, panneaux)', defaultMod: false });
    }
    // Aperçu au survol des liens internes dans les vues NON-markdown (ex. chat
    // Claudian), qui ne déclenchent pas l'aperçu natif elles-mêmes.
    this.registerDomEvent(document, 'mouseover', (e) => {
      if (!this.settings.hoverPartout) return;
      const a = e.target && e.target.closest ? e.target.closest('a.internal-link') : null;
      if (!a) return;
      if (a.closest('.markdown-reading-view, .markdown-source-view, .cm-editor')) return; // déjà géré
      const cible = a.getAttribute('data-href') || a.getAttribute('href');
      if (!cible) return;
      this.app.workspace.trigger('hover-link', { event: e, source: 'zfa-partout', hoverParent: this, targetEl: a, linktext: cible, sourcePath: '' });
    });

    // Clic sur un lien dans une fenêtre de survol : la refermer. Les liens
    // externes (obsidian://, zotero://) ouvrent une autre app sans que le
    // popover natif ne se ferme ; on le retire après le traitement du clic.
    this.registerDomEvent(document, 'click', (e) => {
      const a = e.target && e.target.closest ? e.target.closest('a') : null;
      if (!a || !a.closest('.hover-popover, .popover')) return;
      setTimeout(() => {
        document.querySelectorAll('.hover-popover').forEach((el) => el.remove());
      }, 0);
    }, { capture: true });

    // Glisser une annotation sur un paragraphe -> note de bas de page.
    // Enregistré sur le document principal ET sur chaque fenêtre détachée
    // (pop-out / multi-moniteurs), pour que le dépôt fonctionne partout.
    // Les fenêtres détachées ouvertes AVANT le chargement du greffon — celles
    // qu'Obsidian restaure au démarrage — n'étaient couvertes par aucun
    // gestionnaire : seuls le document principal et les fenêtres ouvertes
    // ensuite l'étaient. Le dépôt y restait donc sans effet.
    const docsCouverts = new WeakSet();
    const enregistrerDnD = (doc) => {
      if (!doc || docsCouverts.has(doc)) return;
      docsCouverts.add(doc);
      // Un glisser parti d'un panneau tiers peut arriver avec un dataTransfer
      // vide : Chromium refuse de transporter une adresse « app:// », et c'est
      // précisément la forme que prennent les liens internes rendus hors d'une
      // vue markdown (le chat de Claudian, par exemple). On note donc la cible
      // au départ du glisser, seul moment où l'information est sûre.
      this.registerDomEvent(doc, 'dragstart', (e) => { this.reinitialiserStyleGlisser(); this._glisserInterne = true; this.noterSourceGlissee(e); }, { capture: true });
      // Un glisser venu d'ailleurs (une autre application, le lecteur de
      // ZotFlow dans son cadre) n'émet ici ni dragstart ni dragend : on repart de zéro à
      // son entrée dans la fenêtre, et ses repères s'effacent à sa sortie.
      this.registerDomEvent(doc, 'dragenter', (e) => {
        if (!e.relatedTarget && !this._glisserInterne) this.reinitialiserStyleGlisser();
      }, { capture: true });
      this.registerDomEvent(doc, 'dragleave', (e) => { if (!e.relatedTarget) this.nettoyerZoneDrop(); }, { capture: true });
      this.registerDomEvent(doc, 'dragover', (e) => this.surDragOverParagraphe(e), { capture: true });
      this.registerDomEvent(doc, 'drop', (e) => { if (!this.surDropCanevas(e)) this.surDropParagraphe(e); }, { capture: true });
      this.registerDomEvent(doc, 'dragend', () => { this._sourceGlissee = ''; this._glisserInterne = false; this.reinitialiserStyleGlisser(); this.nettoyerZoneDrop(); });
    };
    enregistrerDnD(document);
    // Rattrapage des fenêtres déjà ouvertes.
    this.app.workspace.onLayoutReady(() => {
      try {
        this.app.workspace.iterateAllLeaves((feuille) => {
          const c = feuille && feuille.view && feuille.view.containerEl;
          if (c && c.ownerDocument) enregistrerDnD(c.ownerDocument);
        });
      } catch (e) {
        console.warn('[Ariane] fenêtres détachées non parcourues :', e);
      }
    });
    this.registerEvent(
      this.app.workspace.on('window-open', (_wsWin, win) => {
        if (win && win.document) enregistrerDnD(win.document);
      })
    );
    // Suppression dynamique des notes de bas de page orphelines.
    this.registerEvent(
      this.app.workspace.on('editor-change', (editor) => {
        if (!this.settings.nettoyerNotesOrphelines) return;
        this.antirebond('notesOrphelines', () => this.nettoyageNotesOrphelines(editor), 1200);
      })
    );
    // Affiche dynamiquement le titre (alias) en aparté discret après un
    // lien d'annotation montrant la clé, en lecture. Non destructif.
    if (this.module('familles')) this.registerMarkdownPostProcessor((el, ctx) => this.enrichirLiensAnnotation(el, ctx));
    this.registerMarkdownPostProcessor((el) => this.rendreCitationsRepliables(el));
    // Le socle, quels que soient les modules : propriétés repliées à l'ouverture.
    this.brancherProprietesRepliees();
    this.brancherNouvelOnglet();
    this.registerMarkdownPostProcessor((el) => this.enrichirCompteursEmprunts(el));
    if (this.module('typographie')) {
      this.registerMarkdownPostProcessor((el) => this.souderPonctuationRendue(el));
      this.registerMarkdownPostProcessor((el, ctx) => this.numeroterTitresRendus(el, ctx));
      this.registerMarkdownPostProcessor((el, ctx) => this.numeroterFiguresRendues(el, ctx));
      this.registerMarkdownPostProcessor((el, ctx) => this.renvoisFiguresRendus(el, ctx));
      this.registerMarkdownPostProcessor((el, ctx) => this.numeroterTableauxRendus(el, ctx));
      // Le panneau « Plan » : ses entrées portent les mêmes numéros.
      this.app.workspace.onLayoutReady(() => this.brancherPlans());
      this.registerEvent(this.app.workspace.on('layout-change', () => this.brancherPlans()));
    }
    // Une fois : l'ancien titre « ## Note de travail » quitte les notes de tâche.
    // Ces reprises réécrivent des notes : sur téléphone, l'ordinateur les fait.
    this.app.workspace.onLayoutReady(() => {
      if (surMobile()) return;
      if (this.module('taches')) {
        this.migrerNotesTravail().catch((e) => console.warn('[Ariane] notes de travail :', e));
        this.migrerJournalTaches().catch((e) => console.warn('[Ariane] journal des notes de tâche :', e));
        this.migrerChampFichier().catch((e) => console.warn('[Ariane] champ Fichier :', e));
        this.retirerBlocsLivrable().catch((e) => console.warn('[Ariane] blocs de livrable :', e));
      }
      this.reprendrePagesEpub().catch((e) => console.warn('[Ariane] pages des EPUB :', e));
    });
    // Un rôle de dossier qui désigne un dossier absent (renommé, ou resté sur
    // un ancien nom par défaut) suit le dossier existant qui lui correspond.
    this.app.workspace.onLayoutReady(async () => {
      try { if (this.proposerRoles(true)) await this.saveSettings(); } catch (e) { console.debug('[Ariane] rôles', e); }
    });
    if (this.module('familles')) this.app.workspace.onLayoutReady(() => this.installerDecorateurExplorateur());
    if (this.module('temps')) this.app.workspace.onLayoutReady(async () => {
      // Les données du temps et de l'activité vivent par jour dans le journal
      // du temps : la migration (une fois) et la relecture du compteur
      // passent avant tout ce qui les lit ou les écrit.
      try {
        await this.migrerVersDonneesJour();
        await this.chargerTempsDepuisJours();
      } catch (e) { console.error('[Ariane] données par jour', e); }
      this.elaguerHistoriqueTemps();
      this.demarrerCompteurTemps();
      if (this.module('taches')) this.demarrerBarreCreneau();
      this.demarrerActivite();
      this.brancherChronologie();
      this.rangerChronologie().catch((e) => console.error('[Ariane] chronologie', e));
      this.installerInfobulleTemps();
    });
    this._citVersion = 0;
    this.app.workspace.onLayoutReady(() => this.appliquerEtatCitations());
  }

  // Extensions CodeMirror (aparté en Live Preview, surlignage de phrase).
  // Chaque bloc est gardé : une API absente ne doit pas empêcher le
  // greffon de démarrer.
  _installerExtensionsEditeur() {
    // Même aparté en mode édition (Live Preview), via une extension CodeMirror.
    if (this.module('familles')) try {
      const { ViewPlugin, Decoration, WidgetType } = require('@codemirror/view');
      const { RangeSetBuilder } = require('@codemirror/state');
      const plugin = this;

      class AliasWidget extends WidgetType {
        constructor(texte) { super(); this.texte = texte; }
        eq(other) { return other.texte === this.texte; }
        toDOM() {
          const span = document.createElement('span');
          span.className = 'zfa-lien-alias';
          span.textContent = this.texte;
          return span;
        }
        ignoreEvent() { return true; }
      }

      const ext = ViewPlugin.fromClass(
        class {
          constructor(view) { this.decorations = this.build(view); }
          // L'aparté ne dépend que du texte : un déplacement du curseur n'y
          // change rien, et le recalcul relisait les métadonnées de chaque lien.
          update(u) {
            if (u.docChanged || u.viewportChanged) this.decorations = this.build(u.view);
          }
          build(view) {
            const builder = new RangeSetBuilder();
            if (!plugin.settings.aliasSurLiens) return builder.finish();
            const titres = new Map();
            for (const { from, to } of view.visibleRanges) {
              const texte = view.state.doc.sliceString(from, to);
              const re = /\[\[([^\]\n]+?)\]\]/g;
              let m;
              while ((m = re.exec(texte)) !== null) {
                if (m.index > 0 && texte[m.index - 1] === '!') continue; // embeds
                const inner = m[1];
                if (inner.includes('#')) continue;
                const parts = inner.split('|');
                if (parts.length > 1) continue; // alias manuel présent -> pas d'aparté auto
                const cible = parts[0].trim();
                if (!titres.has(cible)) titres.set(cible, plugin.titreAnnotationCiblee(cible, '', true));
                const titre = titres.get(cible);
                if (!titre) continue;
                const pos = from + m.index + m[0].length;
                builder.add(pos, pos, Decoration.widget({ widget: new AliasWidget(plugin.formatAparte(titre, cible)), side: 1 }));
              }
            }
            return builder.finish();
          }
        },
        { decorations: (v) => v.decorations }
      );

      this.registerEditorExtension(ext);
    } catch (e) {
      console.error('[Ariane] Aparté en édition indisponible :', e);
    }

    // Citations repliables en édition (Live Preview et mode source).
    // La citation est remplacée par une pastille cliquable ; le contenu
    // réapparaît si le curseur y entre, pour ne jamais gêner la frappe.
    try {
      const { ViewPlugin, Decoration, WidgetType } = require('@codemirror/view');
      const { RangeSetBuilder } = require('@codemirror/state');
      const plugin = this;

      class PastilleCitation extends WidgetType {
        constructor(nombre, deplier) { super(); this.nombre = nombre; this.deplier = deplier; }
        eq(autre) { return autre.nombre === this.nombre; }
        toDOM() {
          const b = document.createElement('span');
          b.className = 'zfa-cit-pastille';
          b.textContent = String(this.nombre);
          b.setAttribute('aria-label', this.nombre > 1
            ? this.nombre + ' références — cliquer pour déplier'
            : 'Une référence — cliquer pour déplier');
          b.addEventListener('mousedown', (e) => { e.preventDefault(); e.stopPropagation(); });
          b.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); this.deplier(); });
          return b;
        }
        ignoreEvent() { return false; }
      }

      const extCitations = ViewPlugin.fromClass(
        class {
          constructor(view) {
            this.ouvertes = new Set();
            this.local = false;
            this.plages = [];
            this.version = plugin._citVersion;
            this.decorations = this.build(view);
          }
          update(u) {
            // Les décalages changent dès que le document change : les
            // exceptions ouvertes à la main ne survivent pas à une édition.
            if (u.docChanged) this.ouvertes.clear();

            // Le basculement global ne modifie ni le texte ni la sélection :
            // sans ce compteur, la vue restait telle quelle jusqu'au prochain
            // clic, ce qui donnait l'impression d'une latence considérable.
            const bascule = this.version !== plugin._citVersion;
            if (bascule) {
              this.version = plugin._citVersion;
              // Une commande globale reprend la main sur les citations
              // dépliées une à une : sans cet oubli, « tout replier » laissait
              // ouvertes celles que l'on avait touchées au doigt.
              this.ouvertes.clear();
            }

            // Dépliement d'une citation isolée : il ne passe pas par le
            // compteur global, qui viderait aussitôt l'exception demandée.
            const local = this.local;
            this.local = false;

            if (bascule || local || u.docChanged || u.viewportChanged) {
              this.decorations = this.build(u.view);
              return;
            }

            // Un simple déplacement du curseur ne change rien tant qu'il
            // n'entre ni ne sort d'une citation. C'est le cas le plus fréquent,
            // et le reconstruire à chaque frappe était inutilement coûteux.
            if (u.selectionSet && this.selectionCompte(u.startState, u.state)) {
              this.decorations = this.build(u.view);
            }
          }
          selectionCompte(avant, apres) {
            const a = avant.selection.main, b = apres.selection.main;
            for (const p of this.plages) {
              const dedansAvant = a.from <= p.to && a.to >= p.from;
              const dedansApres = b.from <= p.to && b.to >= p.from;
              if (dedansAvant !== dedansApres) return true;
            }
            return false;
          }
          build(view) {
            const builder = new RangeSetBuilder();
            this.plages = [];
            const s = plugin.settings;
            if (!s.citationsRepliables || !s.citationsRepliees) return builder.finish();
            const sel = view.state.selection.main;
            const self = this;
            for (const { from, to } of view.visibleRanges) {
              const texte = view.state.doc.sliceString(from, to);
              for (const c of citationsDuTexte(texte)) {
                const debut = from + c.index;
                const fin = debut + c.longueur;
                this.plages.push({ from: debut, to: fin });
                if (this.ouvertes.has(debut)) continue;
                // Curseur ou sélection dans la citation : on la laisse lisible.
                if (sel.from <= fin && sel.to >= debut) continue;
                builder.add(debut, fin, Decoration.replace({
                  widget: new PastilleCitation(c.nombre, () => {
                    self.ouvertes.add(debut);
                    self.local = true;
                    view.dispatch({});
                  }),
                }));
              }
            }
            return builder.finish();
          }
        },
        { decorations: (v) => v.decorations }
      );

      this.registerEditorExtension(extCitations);
    } catch (e) {
      console.error('[Ariane] Citations repliables indisponibles :', e);
    }

    // Surlignage de la phrase visée pendant un glisser (mode « cibler la phrase »).
    try {
      const { StateField, StateEffect } = require('@codemirror/state');
      const { Decoration, EditorView } = require('@codemirror/view');
      this.effetPhrase = StateEffect.define();
      const effetPhrase = this.effetPhrase;
      const marque = Decoration.mark({ class: 'zfa-drop-cible-phrase' });
      const champPhrase = StateField.define({
        create() { return Decoration.none; },
        update(deco, tr) {
          deco = deco.map(tr.changes);
          for (const ef of tr.effects) {
            if (ef.is(effetPhrase)) {
              deco = ef.value && ef.value.to > ef.value.from
                ? Decoration.set([marque.range(ef.value.from, ef.value.to)])
                : Decoration.none;
            }
          }
          return deco;
        },
        provide: (f) => EditorView.decorations.from(f),
      });
      this.registerEditorExtension(champPhrase);
    } catch (e) {
      console.error('[Ariane] Surlignage de phrase indisponible :', e);
    }

    // Ponctuation soudée à son mot : pas de « ( » seule en fin de ligne, ni
    // de « ) » ou de « ; » seuls en début de ligne, en texte justifié.
    if (this.module('typographie')) try {
      const { ViewPlugin, Decoration } = require('@codemirror/view');
      const { RangeSetBuilder } = require('@codemirror/state');
      const marque = Decoration.mark({ class: 'zfa-insecable' });
      const greffon = this;
      const calculer = (view) => {
        const b = new RangeSetBuilder();
        if (greffon.settings.ponctuationInsecable === false) return b.finish();
        const doc = view.state.doc;
        for (const { from, to } of view.visibleRanges) {
          let n = doc.lineAt(from).number;
          const fin = doc.lineAt(to).number;
          for (; n <= fin; n++) {
            const l = doc.line(n);
            for (const [a, z] of plagesInsecables(l.text)) b.add(l.from + a, l.from + z, marque);
          }
        }
        return b.finish();
      };
      this.registerEditorExtension(ViewPlugin.fromClass(class {
        constructor(view) { this.decorations = calculer(view); }
        update(u) {
          if (u.docChanged || u.viewportChanged || greffon._ponctuationRevue !== this.revue) {
            this.revue = greffon._ponctuationRevue;
            this.decorations = calculer(u.view);
          }
        }
      }, { decorations: (v) => v.decorations }));
    } catch (e) {
      console.error('[Ariane] Ponctuation insécable indisponible :', e);
    }

    // Légendes des figures en édition (aperçu en direct) : posées DANS
    // l'image rendue par Obsidian, comme en lecture, et non en bloc de
    // l'éditeur. Un bloc posé après la ligne de l'image disparaissait quand
    // l'image suivait un paragraphe sans ligne vide : Obsidian rend alors
    // cette ligne d'une façon qui le recouvre (2026-11-07). Chaque image
    // rendue retrouve sa figure par le nom de son fichier et sa ligne ; un
    // observateur repose la légende quand Obsidian redessine l'image.
    if (this.module('typographie')) try {
      const { ViewPlugin } = require('@codemirror/view');
      const greffon = this;
      const nom = (x) => {
        let v = String(x || '');
        try { v = decodeURIComponent(v); } catch (e) { /* tel quel */ }
        return v.split(/[?#|]/)[0].split('/').pop().trim().toLowerCase();
      };
      this.registerEditorExtension(ViewPlugin.fromClass(class {
        constructor(view) {
          this.view = view;
          this.obs = new MutationObserver(() => this.planifier());
          this.obs.observe(view.contentDOM, { childList: true, subtree: true });
          this.planifier();
        }
        update(u) { if (u.docChanged || u.viewportChanged || u.geometryChanged) this.planifier(); }
        planifier() {
          if (this.prevu) return;
          this.prevu = true;
          (this.view.dom.ownerDocument.defaultView || window).requestAnimationFrame(() => {
            this.prevu = false;
            try { this.poser(); } catch (e) { console.warn('[Ariane] légendes des figures :', e); }
          });
        }
        poser() {
          const view = this.view;
          // L'image rendue : « .internal-embed » dans une ligne, mais un bloc
          // « .image-embed » / « .media-embed » quand l'image est seule sur
          // sa ligne (sans « internal-embed »), qu'un SVG de draw.io
          // reprend à son compte.
          const embeds = Array.from(view.contentDOM.querySelectorAll('.internal-embed[src], .image-embed[src], .media-embed[src]'))
            .filter((e, i, l) => !l.some((o) => o !== e && o.contains(e)));
          let apercu = true;
          try { apercu = view.state.field(obsidian.editorLivePreviewField); } catch (e) { apercu = true; }
          const figs = greffon.settings.figuresNumerotees === false || !apercu ? []
            : figuresDeNote(view.state.doc.toString().split('\n'));
          for (const el of embeds) {
            const ancienne = Array.from(el.children).find((c) => c.classList.contains('zfa-figure-legende'));
            const n = nom(el.getAttribute('src'));
            let ligne = -1;
            try { ligne = view.state.doc.lineAt(view.posAtDOM(el)).number - 1; } catch (e) { ligne = -1; }
            // La figure de ce nom la plus proche de la ligne de l'image.
            const fig = figs.filter((f) => nom(f.fichier) === n)
              .sort((a, b) => Math.abs(a.ligne - ligne) - Math.abs(b.ligne - ligne))[0];
            if (!fig) { if (ancienne) ancienne.remove(); el.classList.remove('zfa-a-legende'); continue; }
            const cle = fig.numero + '|' + fig.legende;
            if (ancienne && ancienne.dataset.cle === cle) continue;
            if (ancienne) ancienne.remove();
            const leg = Ariane.elementLegendeFigure(el.ownerDocument, fig.numero, fig.legende);
            leg.classList.add('est-edition');
            leg.dataset.cle = cle;
            leg.addEventListener('mousedown', (e) => { e.preventDefault(); e.stopPropagation(); });
            leg.addEventListener('click', (e) => {
              e.preventDefault();
              e.stopPropagation();
              // La ligne de l'image, relue au moment du clic.
              const ligneDe = () => {
                const l = figuresDeNote(view.state.doc.toString().split('\n')).filter((f) => nom(f.fichier) === n);
                let p = -1;
                try { p = view.state.doc.lineAt(view.posAtDOM(el)).number - 1; } catch (er) { p = -1; }
                const f = l.sort((a, b) => Math.abs(a.ligne - p) - Math.abs(b.ligne - p))[0];
                return f ? { fig: f, ligne: view.state.doc.line(f.ligne + 1) } : null;
              };
              const ici = ligneDe();
              if (!ici) return;
              greffon.demanderLegendeFigure(ici.fig.numero, ici.fig.legende, (v) => {
                const r = ligneDe();
                if (!r) return;
                const nouvelle = ligneAvecLegende(r.ligne.text, v);
                if (nouvelle !== r.ligne.text) view.dispatch({ changes: { from: r.ligne.from, to: r.ligne.to, insert: nouvelle } });
              }, async () => {
                const r = ligneDe();
                if (!r || !r.fig.fichier) { new obsidian.Notice(tr('Cette ligne n’est plus une figure.')); return; }
                const lien = '[[' + r.fig.fichier.split('/').pop() + ']]';
                try { await navigator.clipboard.writeText(lien); } catch (er) { /* presse-papiers refusé */ }
                new obsidian.Notice(tr('Renvoi copié : ') + lien + tr('. Collez-le dans le texte : il s’affichera « figure N ».'));
              });
            });
            // L'image rendue est en « flex » : la légende y passe à la ligne.
            el.classList.add('zfa-a-legende');
            el.appendChild(leg);
          }
        }
        destroy() {
          this.obs.disconnect();
          for (const l of this.view.contentDOM.querySelectorAll('.zfa-figure-legende')) l.remove();
          for (const e of this.view.contentDOM.querySelectorAll('.zfa-a-legende')) e.classList.remove('zfa-a-legende');
        }
      }));
    } catch (e) {
      console.error('[Ariane] Légendes des figures indisponibles :', e);
    }

    // Titres des tableaux en édition (aperçu en direct). La ligne du titre
    // (« Tableau : Mon titre ») s'affiche « Tableau N. Mon titre » tant que
    // le curseur n'y est pas ; le curseur dessus la montre telle qu'écrite.
    // Un tableau sans titre reçoit « Tableau N » DANS le tableau rendu par
    // Obsidian, au-dessus de ses rangées, comme les légendes des figures :
    // un observateur le repose quand Obsidian redessine le tableau. Un clic
    // sur l'un ou l'autre en saisit le titre.
    if (this.module('typographie')) try {
      const { ViewPlugin, Decoration, WidgetType } = require('@codemirror/view');
      const greffon = this;
      const enApercu = (view) => {
        try { return view.state.field(obsidian.editorLivePreviewField); } catch (e) { return true; }
      };
      const actif = (view) => greffon.settings.tableauxNumerotes !== false && enApercu(view);
      // Écrit le titre du tableau numéro `numero`, ligne à ligne.
      const ecrire = (view, numero, titre) => {
        const avant = view.state.doc.toString().split('\n');
        const tab = tableauxDeNote(avant).find((x) => x.numero === numero);
        if (!tab) return;
        const e = ecartDeLignes(avant, lignesAvecTitreTableau(avant, tab.ligne, titre));
        if (e.debut === e.fin && !e.lignes.length) return;
        const doc = view.state.doc;
        if (e.debut === e.fin) {
          view.dispatch({ changes: { from: doc.line(e.debut + 1).from, insert: e.lignes.join('\n') + '\n' } });
        } else if (e.lignes.length) {
          view.dispatch({ changes: { from: doc.line(e.debut + 1).from, to: doc.line(e.fin).to, insert: e.lignes.join('\n') } });
        } else {
          view.dispatch({ changes: { from: doc.line(e.debut + 1).from, to: doc.line(e.fin + 1).from, insert: '' } });
        }
      };
      const demander = (view, tab) => greffon.demanderTitreTableau(tab.numero, tab.titre, (v) => ecrire(view, tab.numero, v));
      const brancherClic = (el, view, numero) => {
        el.addEventListener('mousedown', (e) => { e.preventDefault(); e.stopPropagation(); });
        el.addEventListener('click', (e) => {
          e.preventDefault();
          e.stopPropagation();
          const tab = tableauxDeNote(view.state.doc.toString().split('\n')).find((x) => x.numero === numero);
          if (tab) demander(view, tab);
        });
      };
      class TitreTableau extends WidgetType {
        constructor(numero, titre) { super(); this.numero = numero; this.titre = titre; }
        eq(o) { return o.numero === this.numero && o.titre === this.titre; }
        toDOM(view) {
          const el = Ariane.elementTitreTableau(view.dom.ownerDocument, this.numero, this.titre);
          el.classList.add('est-edition');
          brancherClic(el, view, this.numero);
          return el;
        }
        ignoreEvent() { return true; }
      }
      this.registerEditorExtension(ViewPlugin.fromClass(class {
        constructor(view) {
          this.view = view;
          this.decorations = this.construire(view);
          this.obs = new MutationObserver(() => this.planifier());
          this.obs.observe(view.contentDOM, { childList: true, subtree: true });
          this.planifier();
        }
        update(u) {
          if (u.docChanged || u.selectionSet || u.viewportChanged
            || u.startState.field(obsidian.editorLivePreviewField, false) !== u.state.field(obsidian.editorLivePreviewField, false)) {
            this.decorations = this.construire(u.view);
          }
          if (u.docChanged || u.viewportChanged || u.geometryChanged) this.planifier();
        }
        // Relu seulement quand le texte change : le curseur bouge souvent.
        tableaux(view) {
          if (!actif(view)) return [];
          if (this.docVu !== view.state.doc) {
            this.docVu = view.state.doc;
            this.tabsVus = tableauxDeNote(view.state.doc.toString().split('\n'));
          }
          return this.tabsVus;
        }
        construire(view) {
          const doc = view.state.doc;
          const sel = view.state.selection.ranges;
          const deco = [];
          for (const tab of this.tableaux(view)) {
            if (tab.ligneTitre < 0) continue;
            const l = doc.line(tab.ligneTitre + 1);
            if (sel.some((r) => r.to >= l.from && r.from <= l.to)) continue;
            deco.push(Decoration.replace({ widget: new TitreTableau(tab.numero, tab.titre) }).range(l.from, l.to));
          }
          return Decoration.set(deco, true);
        }
        planifier() {
          if (this.prevu) return;
          this.prevu = true;
          (this.view.dom.ownerDocument.defaultView || window).requestAnimationFrame(() => {
            this.prevu = false;
            try { this.poser(); } catch (e) { console.warn('[Ariane] titres des tableaux :', e); }
          });
        }
        // « Tableau N » dans chaque tableau rendu qui n'a pas de titre.
        poser() {
          const view = this.view;
          const tabs = this.tableaux(view);
          for (const w of view.contentDOM.querySelectorAll('.cm-table-widget')) {
            const ancien = Array.from(w.children).find((c) => c.classList.contains('zfa-tableau-titre'));
            let ligne = -1;
            try { ligne = view.state.doc.lineAt(view.posAtDOM(w)).number - 1; } catch (e) { ligne = -1; }
            // Le tableau rendu commence à sa ligne d'en-tête, ou juste avant.
            const tab = ligne < 0 ? null : tabs.filter((t) => t.fin >= ligne && t.ligne <= ligne + 3)
              .sort((a, b) => Math.abs(a.ligne - ligne) - Math.abs(b.ligne - ligne))[0];
            if (!tab || tab.ligneTitre >= 0) { if (ancien) ancien.remove(); continue; }
            const cle = String(tab.numero);
            if (ancien && ancien.dataset.cle === cle) continue;
            if (ancien) ancien.remove();
            const el = Ariane.elementTitreTableau(w.ownerDocument, tab.numero, '');
            el.classList.add('est-edition');
            el.dataset.cle = cle;
            brancherClic(el, view, tab.numero);
            w.prepend(el);
          }
        }
        destroy() {
          this.obs.disconnect();
          for (const l of this.view.contentDOM.querySelectorAll('.cm-table-widget > .zfa-tableau-titre')) l.remove();
        }
      }, { decorations: (v) => v.decorations }));
    } catch (e) {
      console.error('[Ariane] Titres des tableaux indisponibles :', e);
    }

    // Renvois aux figures de la note (« [[#^fig-cycle]] ») : en aperçu en
    // direct, hors du curseur, le lien s'affiche « figure N » ; un clic y
    // mène. Le curseur dessus montre le lien tel qu'écrit.
    if (this.module('typographie')) try {
      const { ViewPlugin, Decoration, WidgetType, EditorView } = require('@codemirror/view');
      const greffon = this;
      class RenvoiFigure extends WidgetType {
        constructor(numero, cible, ligne) { super(); this.numero = numero; this.cible = cible; this.ligne = ligne; }
        eq(o) { return o.numero === this.numero && o.cible === this.cible && o.ligne === this.ligne; }
        toDOM(view) {
          const a = view.dom.ownerDocument.createElement('span');
          a.className = 'cm-hmd-internal-link zfa-renvoi-figure';
          a.textContent = tr('figure ') + this.numero;
          a.addEventListener('mousedown', (e) => e.preventDefault());
          a.addEventListener('click', (e) => {
            e.preventDefault();
            // La figure est dans cette note : on y descend, curseur en tête
            // de sa ligne.
            const doc = view.state.doc;
            if (this.ligne + 1 > doc.lines) return;
            const pos = doc.line(this.ligne + 1).from;
            view.dispatch({ selection: { anchor: pos }, effects: EditorView.scrollIntoView(pos, { y: 'center' }) });
            view.focus();
          });
          return a;
        }
        ignoreEvent() { return true; }
      }
      const calculer = (view) => {
        if (greffon.settings.figuresNumerotees === false) return Decoration.none;
        let apercu = true;
        try { apercu = view.state.field(obsidian.editorLivePreviewField); } catch (e) { apercu = true; }
        if (!apercu) return Decoration.none;
        const doc = view.state.doc;
        const texte = doc.toString();
        if (!texte.includes('[[')) return Decoration.none;
        const lignes = texte.split('\n');
        const figs = figuresDeNote(lignes);
        if (!figs.length) return Decoration.none;
        const sel = view.state.selection.ranges;
        const deco = [];
        // « [[image.png]] » (pas « ![[…]] », qui est la figure elle-même)
        // ou « [[#^repère]] », sans texte choisi.
        const re = /(^|[^!])\[\[([^\]|\n]+)\]\]/g;
        for (const { from, to } of view.visibleRanges) {
          const morceau = doc.sliceString(from, to);
          let m;
          re.lastIndex = 0;
          while ((m = re.exec(morceau))) {
            const a = from + m.index + m[1].length;
            const z = from + m.index + m[0].length;
            const cible = m[2];
            const rep = /^#\^([\w-]+)$/.exec(cible);
            const f = rep ? figs.find((x) => x.id === rep[1]) : figureDeFichier(lignes, cible);
            if (!f || sel.some((r) => r.from <= z && r.to >= a)) continue;
            deco.push(Decoration.replace({ widget: new RenvoiFigure(f.numero, cible, f.ligne) }).range(a, z));
          }
        }
        return Decoration.set(deco, true);
      };
      this.registerEditorExtension(ViewPlugin.fromClass(class {
        constructor(view) { this.decorations = calculer(view); }
        update(u) {
          if (u.docChanged || u.viewportChanged || u.selectionSet
            || u.startState.field(obsidian.editorLivePreviewField, false) !== u.state.field(obsidian.editorLivePreviewField, false)) {
            this.decorations = calculer(u.view);
          }
        }
      }, { decorations: (v) => v.decorations }));
    } catch (e) {
      console.error('[Ariane] Renvois aux figures indisponibles :', e);
    }

    // Numéros des titres (1., 1.1., …) : écrits dans la note par Ariane,
    // grisés dans l'éditeur, que le curseur saute et que la frappe ne peut
    // pas entamer (une frappe juste devant passe derrière eux).
    if (this.module('typographie')) try {
      const { ViewPlugin, Decoration, EditorView } = require('@codemirror/view');
      const { RangeSetBuilder, EditorState } = require('@codemirror/state');
      const marque = Decoration.mark({ class: 'zfa-num-titre', attributes: { spellcheck: 'false' } });
      const greffon = this;
      const actif = (state) => {
        let f = null;
        try { const info = state.field(obsidian.editorInfoField, false); f = info && info.file; } catch (e) { f = null; }
        return !!(f && greffon.dansNumerotation(f));
      };
      const calculer = (view) => {
        const b = new RangeSetBuilder();
        if (!actif(view.state)) return b.finish();
        const doc = view.state.doc;
        for (const { from, to } of view.visibleRanges) {
          for (let n = doc.lineAt(from).number, fin = doc.lineAt(to).number; n <= fin; n++) {
            const l = doc.line(n);
            const p = numeroDeLigneTitre(l.text);
            if (p) b.add(l.from + p.debut, l.from + p.fin, marque);
          }
        }
        return b.finish();
      };
      const plugin = ViewPlugin.fromClass(class {
        constructor(view) { this.decorations = calculer(view); }
        update(u) {
          if (u.docChanged || u.viewportChanged || greffon._numerotationRevue !== this.revue) {
            this.revue = greffon._numerotationRevue;
            this.decorations = calculer(u.view);
          }
        }
      }, {
        decorations: (v) => v.decorations,
        provide: (pl) => EditorView.atomicRanges.of((view) => {
          const v = view.plugin(pl);
          return v ? v.decorations : Decoration.none;
        }),
      });
      // La frappe et l'effacement ne touchent pas au numéro. Les autres
      // transactions (Ariane qui renumérote, Obsidian qui déplace un titre)
      // passent telles quelles.
      const filtre = EditorState.transactionFilter.of((tr) => {
        if (!tr.docChanged || !(tr.isUserEvent('input') || tr.isUserEvent('delete'))) return tr;
        if (!actif(tr.startState)) return tr;
        const doc = tr.startState.doc;
        const touches = [];
        tr.changes.iterChanges((a, b, c, d, ins) => touches.push({ a, b, ins }));
        let bloque = false, redirige = null;
        for (const t of touches) {
          for (let n = doc.lineAt(t.a).number, fin = doc.lineAt(t.b).number; n <= fin; n++) {
            const l = doc.line(n);
            const p = numeroDeLigneTitre(l.text);
            if (!p) continue;
            const d = l.from + p.debut, f = l.from + p.fin;
            if (t.b <= d || t.a >= f) continue;          // hors du numéro
            if (t.a <= d && t.b >= f && (t.a < d || t.b > f)) continue;   // le numéro part avec le reste
            bloque = true;
          }
          // Une frappe juste devant le numéro passe derrière lui.
          if (t.a === t.b) {
            const l = doc.lineAt(t.a);
            const p = numeroDeLigneTitre(l.text);
            if (p && t.a === l.from + p.debut) redirige = { t, f: l.from + p.fin };
          }
        }
        if (bloque) return [];
        if (redirige && touches.length === 1) {
          const texte = redirige.t.ins.toString();
          return { changes: { from: redirige.f, insert: texte }, selection: { anchor: redirige.f + texte.length }, userEvent: 'input' };
        }
        return tr;
      });
      this.registerEditorExtension([plugin, filtre]);
    } catch (e) {
      console.error('[Ariane] Numérotation des titres indisponible :', e);
    }

    // Correcteur du système : soulignements et bulle de correction (Mac).
    try {
      const extCorrecteur = this.correcteur && this.correcteur.extension();
      if (extCorrecteur) this.registerEditorExtension(extCorrecteur);
    } catch (e) {
      console.error('[Ariane] Correcteur Apple indisponible :', e);
    }
  }

  // Écoutes du coffre et de l'index de métadonnées. Les fermetures locales
  // (estCandidat, revaliderIndex, surTache…) restent volontairement ici :
  // elles ne servent qu'à ce câblage.
  _brancherEvenements() {
    if (this.module('taches')) {
      // Sur téléphone, ni journal ni rappels : l'ordinateur voit les mêmes
      // changements, et les noter des deux côtés les doublerait.
      if (!surMobile()) {
        // Journal des modifications des tâches (section 11k, spec 2026-09-29).
        this.demarrerJournalTaches();
        // Une note de tâche supprimée emporte son rappel (sinon la relève le
        // réimporterait en tâche neuve).
        this.ecouterSuppressionTaches();
      }
      this._brancherTaches();
    }
    if (this.module('rappels')) this._brancherRappels();
    // Suggestions : recalcul à la pause de frappe et au changement de note.
    const estCandidat = (f) => {
      if (!f || !f.path) return false;
      const dossiers = this.dossiersSuggeres();
      return !dossiers.length || dossiers.some((d) => f.path === d + '.md' || f.path.startsWith(d + '/'));
    };
    if (this.module('suggestions')) {
      this.registerEvent(this.app.workspace.on('active-leaf-change', () => {
        if (this.settings.suggActif) this.antirebond('suggestions', () => this.majSuggestions(false), 200);
      }));
      this.registerEvent(this.app.workspace.on('editor-change', () => {
        if (this.settings.suggActif) this.antirebond('suggestions', () => this.majSuggestions(false), this.settings.suggAntirebond || 900);
      }));
    }
    // Bouton « Ouvrir dans Zotero » dans les lecteurs ZotFlow : au démarrage
    // pour les vues déjà restaurées, puis à chaque changement de disposition.
    this.app.workspace.onLayoutReady(() => this.decorerLecteursZotflow());
    this.registerEvent(this.app.workspace.on('layout-change', () => this.decorerLecteursZotflow()));
    this.registerEvent(this.app.workspace.on('active-leaf-change', () => this.decorerLecteursZotflow()));

    // Notes de références sans fiche Zotero : vérifiées une minute après le
    // démarrage, puis après chaque synchronisation de ZotFlow (une rafale de
    // notes de références réécrites).
    // Sur téléphone, la base de Zotero est hors d'atteinte : rien à vérifier.
    if (!surMobile()) this.app.workspace.onLayoutReady(() => {
      const t = window.setTimeout(() => this.verifierReferencesOrphelines(), 60000);
      this.register(() => window.clearTimeout(t));
    });
    if (!surMobile()) this.registerEvent(this.app.metadataCache.on('changed', (f, _d, cache) => {
      const fm = cache && cache.frontmatter;
      if (fm && fm['zotero-key'] && fm.citationKey) {
        this.antirebond('orphelins-zotero', () => this.verifierReferencesOrphelines(), 20000);
      }
    }));

    // Nouvelle note depuis le modèle d'un dossier (clic droit).
    this.installerNotesDepuisModele();
    // « Ouvrir avec Word / PowerPoint / Excel » (clic droit).
    this.installerOuvrirAvecOffice();

    // « Ouvrir dans Zotero », au clic droit sur la note comme dans l'éditeur.
    const entreeZotero = (menu, fichier, titre) => {
      if (!fichier || fichier.extension !== 'md') return;
      if (!this.cibleZotero(fichier)) return;
      menu.addItem((it) => it.setTitle(titre).setIcon('external-link')
        .onClick(() => this.ouvrirDansZotero(fichier)));
    };
    this.registerEvent(this.app.workspace.on('file-menu', (menu, f) => entreeZotero(menu, f, tr('Ariane : ouvrir dans Zotero'))));
    // Dans l'éditeur, les entrées d'Ariane se rangent dans son sous-menu.
    this.registerEvent(this.app.workspace.on('editor-menu', (menu, ed, vue) => {
      const f = vue && vue.file ? vue.file : this.app.workspace.getActiveFile();
      if (f && f.extension === 'md' && this.cibleZotero(f)) entreeZotero(this.sousMenuAriane(menu), f, tr('Ouvrir dans Zotero'));
    }));

    // Clic droit sur une sélection -> suggestions ciblées sur ce passage.
    this.registerEvent(this.app.workspace.on('editor-menu', (menu, editor) => {
      const sel = editor && editor.getSelection ? editor.getSelection() : '';
      if (!sel || !sel.trim()) return;
      if (this.module('suggestions')) {
        this.sousMenuAriane(menu).addItem((it) => it.setTitle(tr('Suggestions pour ce passage')).setIcon('lightbulb')
          .onClick(() => this.suggestionsPourArgument(sel)));
      }
      if (this.module('taches')) {
        this.sousMenuAriane(menu).addItem((it) => it.setTitle(tr('Structurer en tâches')).setIcon('list-tree')
          .onClick(() => new ModaleStructurerTaches(this, sel).open()));
      }
    }));
    // Invalidation de l'index quand une note candidate change.
    const revaliderIndex = (f) => {
      if (!estCandidat(f)) return;
      this.marquerNoteSale(f);
      if (this.settings.suggActif) this.antirebond('suggestionsIndex', () => this.majSuggestions(false), 1500);
    };
    if (this.module('suggestions')) {
      this.registerEvent(this.app.vault.on('modify', revaliderIndex));
      this.registerEvent(this.app.vault.on('create', revaliderIndex));
      this.registerEvent(this.app.vault.on('delete', revaliderIndex));
      this.registerEvent(this.app.vault.on('rename', (f) => revaliderIndex(f)));
    }
    // Une source renommée : les sources associées des annotations suivent.
    this.registerEvent(this.app.vault.on('rename', (f, ancien) => {
      if (this.changementLocal(f)) this.renommerSourceAssociee(ancien, f);
    }));

    // L'index des tâches se lit sur les chemins : seul un chemin qui bouge le
    // périme. Une modification de contenu n'y change rien, d'où l'absence de
    // « modify » ici : c'est ce qui rend le cache rentable.
    for (const ev of ['create', 'delete', 'rename']) {
      this.registerEvent(this.app.vault.on(ev, () => this._invaliderIndexTaches()));
    }
  }

  // Les écoutes des notes de tâche (module Tâches) : champs dérivés, blocs
  // entretenus, incohérences, anti-cycle.
  _brancherTaches() {
    // Clic droit sur une note ou un fichier : l'ajouter aux ressources d'une tâche.
    this.registerEvent(this.app.workspace.on('file-menu', (menu, f) => {
      if (!(f instanceof obsidian.TFile)) return;
      menu.addItem((i) => i.setTitle(tr('Ajouter aux ressources d’une tâche…')).setIcon('paperclip')
        .onClick(() => this.choisirTachePourRessource(f)));
    }));
    // La date d'achèvement suit le statut. La passe ne réécrit que si la valeur
    // change vraiment, faute de quoi cette écoute se rappellerait elle-même.
    this.registerEvent(this.app.metadataCache.on('changed', async (fichier, _donnees, cacheNote) => {
      const fm = (cacheNote && cacheNote.frontmatter) || null;
      if (!fm || !this.changementLocal(fichier)) return;
      const jour = new Date().toISOString().slice(0, 10);
      const kFin = this.cleT('termine-le');
      const fmN = Object.assign({}, fm,
        { statut: this._lireT(fm, 'statut'), 'termine-le': this._lireT(fm, 'termine-le') });
      const valeur = Ariane.achevementAEcrire(fmN, jour);
      if (valeur === null) return;
      this.marquerEcriture(fichier.path);
      await this.app.fileManager.processFrontMatter(fichier, (x) => {
        x[kFin] = valeur;
        x.modifie = jour;
      });
    }));

    // « Sans échéance » (case dérivée) suit l'échéance : vrai tant qu'il n'y en
    // a pas. Écrite pour être sélectionnable comme n'importe quelle propriété
    // dans les bases. On ne réécrit que si la valeur change vraiment.
    this.registerEvent(this.app.metadataCache.on('changed', async (fichier, _d, cacheNote) => {
      if (!this.refDeChemin(fichier.path) || !this.changementLocal(fichier)) return;
      const fm = (cacheNote && cacheNote.frontmatter) || {};
      const kSE = this.cleT('sans-echeance');
      const v = Ariane.sansEcheanceAEcrire(this._lireT(fm, 'echeance'), this._lireT(fm, 'sans-echeance'));
      if (v === null) return;
      const jour = new Date().toISOString().slice(0, 10);
      this.marquerEcriture(fichier.path);
      await this.app.fileManager.processFrontMatter(fichier, (x) => { x[kSE] = v; x.modifie = jour; });
    }));

    // « terminee » (case) et « statut » restent en phase, dans les deux sens :
    // celui des deux qui vient de changer entraîne l'autre (accordTermine).
    // Pour savoir lequel a changé, il faut l'état d'avant : la mémoire est
    // remplie au démarrage pour toutes les tâches. Vide, elle faisait croire
    // à la case au premier changement de chaque tâche, et « Statut :
    // terminée » ne prenait qu'au second essai.
    this._etatTermine = this._etatTermine || new Map();
    const memoriserTermine = () => {
      for (const t of this.tachesPourGantt()) {
        if (!t.fichier || this._etatTermine.has(t.fichier.path)) continue;
        const fm = (this.app.metadataCache.getFileCache(t.fichier) || {}).frontmatter || {};
        this._etatTermine.set(t.fichier.path, {
          coche: this._lireT(fm, 'terminee') === true,
          fini: this._lireT(fm, 'statut') === 'terminée',
        });
      }
    };
    // Une seule passe : quand le cache des métadonnées est prêt (tout de suite
    // s'il l'est déjà, sinon à sa première résolution). Les tâches créées
    // ensuite naissent en phase et entrent dans la mémoire à leur premier
    // changement.
    this.app.workspace.onLayoutReady(() => {
      const cache = this.app.metadataCache;
      if (cache.resolved) { memoriserTermine(); return; }
      const ref = cache.on('resolved', () => { cache.offref(ref); memoriserTermine(); });
      this.registerEvent(ref);
    });
    this.registerEvent(this.app.metadataCache.on('changed', async (fichier, _d, cacheNote) => {
      if (!this.refDeChemin(fichier.path)) return;
      const fm = (cacheNote && cacheNote.frontmatter) || {};
      const kSt = this.cleT('statut');
      const kTe = this.cleT('terminee');
      const coche = this._lireT(fm, 'terminee') === true;
      const fini = this._lireT(fm, 'statut') === 'terminée';
      const cible = Ariane.accordTermine(this._etatTermine.get(fichier.path), coche, fini);
      if (!cible || !this.changementLocal(fichier)) { this._etatTermine.set(fichier.path, { coche, fini }); return; }
      this._etatTermine.set(fichier.path,
        { coche: cible.terminee != null ? cible.terminee : coche,
          fini: cible.statut ? cible.statut === 'terminée' : fini });
      this.marquerEcriture(fichier.path);
      await this.app.fileManager.processFrontMatter(fichier, (x) => {
        if (cible.statut != null) x[kSt] = cible.statut;
        if (cible.terminee != null) x[kTe] = cible.terminee;
        x.modifie = new Date().toISOString().slice(0, 10);
      });
    }));

    // Les incohérences des tâches se recalculent à l'entête, avec un antirebond
    // pour absorber une rafale de modifications.
    const surTache = (f) => {
      if (!f || !this.refDeChemin(f.path)) return;
      this.antirebond('incoherences-taches', () => this.recalculerIncoherences(), 1200);
    };
    this.registerEvent(this.app.metadataCache.on('changed', surTache));
    this.registerEvent(this.app.vault.on('delete', surTache));

    // Le bloc d'accès suit les champs de la note, sans commande à lancer.
    // Il ne se réécrit que s'il change vraiment, faute de quoi cette écoute
    // se rappellerait elle-même sans fin. L'antirebond évite en outre de
    // réécrire à chaque frappe pendant que Monsieur remplit ses propriétés.
    this.registerEvent(this.app.metadataCache.on('changed', (fichier) => {
      if (!this.refDeChemin(fichier.path) || !this.changementLocal(fichier)) return;
      this.antirebond('tache:' + fichier.path, () => this.majBlocTache(fichier));
    }));

    // Même principe pour la section « ## Créneaux » : elle suit « Tâche -
    // Créneaux » de la note, sans commande à lancer, et ne se réécrit que si
    // elle change vraiment (garde-fou anti-cycle dans majBlocCreneaux).
    this.registerEvent(this.app.metadataCache.on('changed', (fichier) => {
      if (!this.refDeChemin(fichier.path) || !this.changementLocal(fichier)) return;
      this.antirebond('creneaux:' + fichier.path, () => this.majBlocCreneaux(fichier), 600);
    }));

    // Les séances empruntées suivent les créneaux, les commentaires et les
    // rattachements, à tous les étages (veillerSeances) ; une tâche supprimée
    // reprend ce qu'elle avait laissé chez ses descendantes.
    this.registerEvent(this.app.metadataCache.on('changed', (fichier) => {
      const ref = this.refDeChemin(fichier.path);
      if (!ref || !this.changementLocal(fichier)) return;
      this.antirebond('seances:' + fichier.path, () => this.veillerSeances(ref), 900);
    }));
    this.registerEvent(this.app.vault.on('delete', (fichier) => {
      const ref = fichier && this.refDeChemin(fichier.path);
      if (!ref || surMobile()) return;
      this.antirebond('seances-suppr:' + ref, () => this.propagerSeances(ref), 900);
    }));

    // Les mêmes règles anti-cycle quand on modifie « Rattachement » ou « Bloquée
    // par » à la main — dans la note de tâche comme dans une base normale
    // (même événement). Un lien qui ferme un cycle du graphe fusionné est
    // aussitôt annulé, l'entête revenant à son dernier état sain.
    this._rattachOk = this._rattachOk || new Map();
    this.registerEvent(this.app.metadataCache.on('changed', (fichier) => {
      const ref = this.refDeChemin(fichier.path);
      if (!ref || !this.changementLocal(fichier)) return;
      this.antirebond('rattach:' + fichier.path, () => this.veillerRattachements(fichier, ref), 400);
    }));
    this.app.workspace.onLayoutReady(() => this.semerRattachOk());
    this.app.workspace.onLayoutReady(() => {
      // D'abord compléter les propriétés de tâche manquantes (toute nouvelle
      // propriété du plugin est ainsi rattrapée au démarrage), puis corriger
      // « sans-echeance » selon l'échéance courante. Sur téléphone, c'est
      // l'ordinateur qui s'en charge : réécrire toutes les tâches ici les
      // ferait croiser les siennes dans iCloud.
      if (surMobile()) return;
      setTimeout(() => {
        Promise.resolve(this.semerConceptsTache())
          .then(() => this.semerSansEcheance())
          .then(() => this.rattraperSeances())
          .catch(() => {});
        // Les notes d'événement : à part, car la première passe peut être longue.
        this.synchroniserToutesNotesEvenements().catch((e) => console.warn('[Ariane] notes d’événement :', e));
      }, 3000);
      this.registerInterval(window.setInterval(() => {
        this.synchroniserToutesNotesEvenements().catch((e) => console.warn('[Ariane] notes d’événement :', e));
      }, 3600000));
    });
  }

  // Rappels et agendas (module du même nom) : poussées, relèves, fenêtre.
  _brancherRappels() {
    // Rappels (Apple Rappels, Google Tasks ou Microsoft To Do) : poussée
    // automatique quand une tâche change, et relève régulière tant
    // qu'Obsidian est ouvert. Tout est inerte si la destination n'est pas
    // disponible (Apple hors macOS, compte non relié) ou l'intégration coupée. Les gestes des vues passent par majTache
    // (jamais marquée écriture) → cette écoute les couvre aussi.
    this.registerEvent(this.app.metadataCache.on('changed', (fichier) => {
      if (!this.refDeChemin(fichier.path)) return;
      if (this.ecritePlugin(fichier.path)) return;
      this._relancerPushRappels(2500);
    }));
    this.app.workspace.onLayoutReady(() => {
      if (this._rappelsAutoActif()) setTimeout(() => this.releverRappels(true), 8000);
      // L'intervalle tourne toujours : la destination peut être reliée plus tard.
      this.registerInterval(window.setInterval(
        () => { if (this._rappelsAutoActif()) this.releverRappels(true); },
        Math.max(2, Number(this.settings.rappelsReleveMin) || 10) * 60000));
    });

    // Apple Agenda : push antirebondi quand une note de tâche change de
    // l'extérieur (édition manuelle du frontmatter). Les gestes de la vue
    // calendrier passent par majCreneau → _relancerPushAgenda directement, car
    // marquerEcriture fait taire cette écoute.
    this.registerEvent(this.app.metadataCache.on('changed', (fichier) => {
      if (!this.refDeChemin(fichier.path)) return;
      if (this.ecritePlugin(fichier.path)) return;
      this._relancerPushAgenda(2500);
    }));
    this.app.workspace.onLayoutReady(() => {
      // Google Agenda (iCal) : relu toutes les dix minutes, en lecture seule.
      this.registerInterval(window.setInterval(() => {
        if (this.sourceAgenda() !== 'apple' && (this.settings.agendasIcs || []).length) this._rafraichirFond();
      }, 10 * 60000));
      // Google Agenda synchronisé : une relève au démarrage, puis toutes les
      // cinq minutes.
      if (this._googleAutoActif()) setTimeout(() => this.releverGoogle(true), 15000);
      this.registerInterval(window.setInterval(() => {
        if (this._googleAutoActif() && !this._pushGoogleEnCours) this.releverGoogle(true);
      }, 5 * 60000));
      if (obsidian.Platform.isMacOS && this.sourceAgenda() === 'apple' && this.settings.agendaActif && this.settings.agendaAuto !== false) {
        setTimeout(() => this.releverAgenda(true), 12000);
        this.registerInterval(window.setInterval(() => {
          if (!this.settings.agendaActif || this.settings.agendaAuto === false) return;
          if (this._agendaStatut === 2 || this._agendaStatut === 1) return;
          if (this._agendaPushEnAttente) return;
          this.releverAgenda(true);
        }, Math.max(2, Number(this.settings.agendaReleveMin) || 10) * 60000));
      }
    });
    // Synchro au changement de fenêtre : en revenant sur Obsidian on relève
    // (modifs faites dans Calendar) ; en quittant Obsidian on pousse tout de
    // suite ce qui est en attente (Calendar à jour quand on y bascule).
    this.registerDomEvent(window, 'focus', () => this._relancerReleveAgenda(700));
    this.registerDomEvent(window, 'blur', () => {
      if (!this._agendaAutoActif() || !this.antirebonds.has('agenda:push')) return;
      clearTimeout(this.antirebonds.get('agenda:push'));
      this.antirebonds.delete('agenda:push');
      Promise.resolve(this.pousserAgenda(true)).finally(() => { this._agendaPushEnAttente = false; });
    });
    // Même parti pour Apple Rappels : en revenant sur Obsidian on relève
    // (cases cochées, échéances changées dans Rappels) ; en quittant Obsidian
    // on pousse tout de suite ce qui est en attente (Rappels à jour quand on
    // y bascule).
    this.registerDomEvent(window, 'focus', () => this._relancerReleveRappels(700));
    this.registerDomEvent(window, 'blur', () => {
      if (!this._rappelsAutoActif() || !this.antirebonds.has('rappels:push')) return;
      clearTimeout(this.antirebonds.get('rappels:push'));
      this.antirebonds.delete('rappels:push');
      Promise.resolve(this.pousserRappels(true)).finally(() => { this._rappelsPushEnAttente = false; });
    });
  }

  // Ce qui ne démarre qu'une fois la disposition prête : écoutes tardives,
  // reprises différées, minuteries.
  _demarrerMinuteries() {
    this.app.workspace.onLayoutReady(() => {
      this.registerEvent(this.app.vault.on('modify', (f) => this.surModification(f)));

      // Un schéma draw.io modifié -> on rafraîchit l'extrait dans sa note.
      const majSchema = (f) => {
        if (!this.settings.schemaSyncAuto) return;
        if (!(f instanceof obsidian.TFile) || !this.estSchemaDrawio(f)) return;
        this.antirebond('schema:' + f.path, () => this.synchroniserSchema(f, true), 1200);
      };
      if (this.module('schemas')) this.registerEvent(this.app.vault.on('modify', majSchema));

      // Bibliographie : régénérée après une pause dans la frappe.
      this.registerEvent(this.app.vault.on('modify', (f) => {
        if (!this.settings.biblioAuto) return;
        if (!(f instanceof obsidian.TFile) || f.extension !== 'md') return;
        if (this.ecritePlugin(f.path) || !this.changementLocal(f)) return;
        if (f.path.startsWith(this.dossierA + '/') || f.path.startsWith('Références/')) return;
        if (this.biblioExclue(f.path)) return;
        this.antirebond('biblio:' + f.path, () => this.majBibliographie(f, true), 2500);
      }));
      if (this.module('schemas')) this.registerEvent(this.app.vault.on('create', majSchema));
      // « Copy diagram as image » du greffon draw.io : fait par Ariane.
      if (this.module('schemas')) this.installerCopieDrawio();
      this.registerEvent(this.app.vault.on('create', (f) => this.surCreation(f)));
      if (this.module('taches')) this.registerEvent(this.app.vault.on('create', (f) => this.surCreationTacheVierge(f)));
      this.registerEvent(this.app.vault.on('delete', (f) => this.surSuppression(f)));

      // Tag « orpheline » et nombre d'appels : mis à jour quand les liens
      // changent ; au démarrage, rattrape ce qui a changé hors d'Obsidian.
      // Sur téléphone, ce serait réécrire les annotations en même temps que
      // l'ordinateur : il en garde seul la charge.
      if (surMobile()) return;
      this.registerEvent(this.app.metadataCache.on('resolved', () => {
        this.antirebond('orphelines', () => this.synchroniserAppels(), 800);
      }));
      this.antirebond('orphelines', () => this.synchroniserAppels(), 1500);
    });
  }

  onunload() {
    for (const t of this.antirebonds.values()) clearTimeout(t);
    this.antirebonds.clear();
    clearTimeout(this._activiteMinuterie);
    // Le cache d'embeddings n'est plus écrit à chaque frappe : il faut donc le
    // poser au plus tard ici, faute de quoi la session serait perdue.
    if (this.suggEmbMinuteur) { clearTimeout(this.suggEmbMinuteur); this.suggEmbMinuteur = null; }
    this.sauverCacheEmbeddings().catch(() => { /* fermeture en cours */ });
    // Dernier report : sans cela, les minutes de la session en cours seraient
    // perdues à la fermeture d'Obsidian ou au rechargement du greffon.
    // Journal d'activité : ce qui attend encore son écriture.
    if (this._chronoEcrire) this._chronoEcrire().catch(() => { /* fermeture en cours */ });
    // Les données du jour qui attendent leur écriture.
    if (this.ecrireDonneesJours) this.ecrireDonneesJours().catch(() => { /* fermeture en cours */ });
    this.reporterTemps().catch(() => { /* fermeture en cours */ });
    if (this._cloreSession) this._cloreSession();
    // Les derniers changements des tâches attendaient leur écriture groupée,
    // dont le minuteur vient d'être annulé : on les pose maintenant.
    if (this._viderJournalTaches) this._viderJournalTaches().catch(() => { /* fermeture en cours */ });
  }

  //#endregion Ariane · cycle de vie
}

//#endregion 11 · class Ariane
