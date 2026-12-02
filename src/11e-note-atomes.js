
// ── avecNoteAtomes ────────────────────────────────────────────────────────
// Domaine : notes (Zotero, biblio, schémas).
// Découpe d'une note source en notes atomiques, rendu des citations, panier.
const avecNoteAtomes = (Base) => class extends Base {
  //#region Ariane · atomisation (orchestration)
  // ── atomisation (orchestration) ──────────────────────────────────────────

  /* --------------------------- Atomisation source --------------------------- */

  async commandeNoteActive() {
    const file = this.app.workspace.getActiveFile();
    if (!file) {
      new obsidian.Notice(tr('Aucune note active.'));
      return;
    }
    const contenu = await this.app.vault.read(file);
    if (!contenu.includes(this.settings.marqueurSource)) {
      new obsidian.Notice(tr("Cette note ne contient pas d'annotations reconnues."));
      return;
    }
    await this.atomiseSource(file);
  }

  // Une fois : les sources dont un surlignage d'EPUB porte une page sont
  // atomisées de nouveau, pour que leurs annotations la reçoivent.
  async reprendrePagesEpub() {
    if (this.settings._pagesEpubReprises) return 0;
    let n = 0;
    for (const file of this.app.vault.getMarkdownFiles()) {
      const contenu = await this.app.vault.cachedRead(file);
      if (!contenu.includes(this.settings.marqueurSource) || !/\.epub,\s*p\./.test(contenu)) continue;
      await this.atomiseSource(file);
      n += 1;
    }
    this.settings._pagesEpubReprises = true;
    await this.saveSettings();
    if (n) new obsidian.Notice(tr('Annotations d’EPUB : page imprimée reprise pour ') + n + tr(' source(s).'));
    return n;
  }

  async atomiserTout() {
    let n = 0;
    for (const file of this.app.vault.getMarkdownFiles()) {
      const contenu = await this.app.vault.read(file);
      if (contenu.includes(this.settings.marqueurSource)) {
        await this.atomiseSource(file);
        n++;
      }
    }
    new obsidian.Notice(tr('Ariane : ') + n + ' source(s) atomisée(s).');
  }

  async atomiseSource(file) {
    const cfg = this.settings;
    const contenu = await this.app.vault.read(file);
    if (!contenu.includes(cfg.marqueurSource)) return;

    await this.chargerDatesOriginales();
    const idx = this.construireIndexZotero();
    const blocs = extraireBlocs(contenu, cfg);

    // Dossier cible des annotations : sous-dossier par source si activé.
    const dossierCible = cfg.regrouperParSource
      ? this.dossierA + '/' + this.nettoyerNomFichier(file.basename)
      : this.dossierA;

    // Aucune annotation compatible : retirer les annotations désormais
    // orphelines de cette source, puis le sous-dossier une fois vidé.
    if (blocs.length === 0) {
      if (cfg.propagerSuppressions) {
        await this.nettoyerSupprimees(file.basename, new Set());
      }
      if (cfg.regrouperParSource) {
        const d = this.app.vault.getAbstractFileByPath(dossierCible);
        if (d instanceof obsidian.TFolder && d.children.length === 0) {
          this.marquerEcriture(dossierCible);
          await this.app.fileManager.trashFile(d);
        }
      }
      return;
    }

    await this.assurerDossier(this.dossierA);
    if (dossierCible !== this.dossierA) await this.assurerDossier(dossierCible);

    let creees = 0;
    let majes = 0;
    let renommees = 0;
    const clesPresentes = new Set();
    const parCle = this.indexAnnotationsParCle();
    const canoniques = this.indexCanoniques();
    const associations = await this.chargerAssociations();

    for (const bloc of blocs) {
      clesPresentes.add(bloc.cle);

      for (const r of bloc.refs) {
        if (r.estAuteurSeul) continue; // auteur seul : pas de note de référence
        const z = cfg.rattachementZotero ? trouverSourceZotero(r, idx) : null;
        if (!z) await this.assurerReference(r, canoniques);
      }

      const fmSource = (this.app.metadataCache.getFileCache(file) || {}).frontmatter || {};
      const canon = construireNote(bloc, file.basename, idx, cfg,
        { collections: fmSource.collections, canoniques, associations });
      const existant = parCle.get(bloc.cle);

      const base = this.nomFichierAnnotation(bloc);
      let cible = dossierCible + '/' + base + '.md';
      const occupant = this.app.vault.getAbstractFileByPath(cible);
      if (occupant instanceof obsidian.TFile && (!existant || occupant.path !== existant.path)) {
        cible = dossierCible + '/' + base + ' (' + bloc.cle + ').md';
      }

      if (existant instanceof obsidian.TFile) {
        if (existant.path !== cible) {
          this.marquerEcriture(existant.path);
          this.marquerEcriture(cible);
          await this.app.fileManager.renameFile(existant, cible);
          renommees++;
        }
        const actuel = await this.app.vault.read(existant);
        if (actuel !== canon) {
          await this.ecrire(existant.path, canon, existant);
          majes++;
        }
      } else {
        await this.ecrire(cible, canon);
        creees++;
      }
    }

    if (cfg.propagerSuppressions) {
      await this.nettoyerSupprimees(file.basename, clesPresentes);
    }

    // Notes d'auteur (nom complet) pour les auteurs de cette source.
    if (cfg.liensAuteurs) {
      const entreeSrc = idx.find((z) => z.basename === file.basename);
      await this.assurerNotesAuteurs(file.basename, (entreeSrc && entreeSrc.creatorsFull) || []);
    }

    if (creees || majes || renommees) {
      new obsidian.Notice(tr('ZotFlow [') + file.basename + '] : ' + creees + ' créée(s), ' + majes + ' maj, ' + renommees + ' renommée(s).'
      );
    }
  }

  //#endregion Ariane · atomisation (orchestration)

  //#region Ariane · sources associées
  // ── sources associées ────────────────────────────────────────────────────
  //  Le troisième lien d'une annotation, après sa source et les références
  //  que le passage cite : une autre lecture que Monsieur y rattache de lui-
  //  même, parce que le passage la lui rappelle. Ce n'est pas une citation,
  //  rien n'en passe dans la bibliographie. Les notes d'annotation étant
  //  régénérées, les liens vivent à part, dans « .ariane/associations.json » :
  //    { <clé d'annotation> : { sources: [nom de note…], refus: [nom…] } }
  //  construireNote les réinjecte (propriété « sources-associées », ligne
  //  « Voir aussi »). Ariane les propose sans rien écrire seule : la commande
  //  de revue liste les autres sources que les commentaires mentionnent
  //  (titre, auteur et année, @clé), et Monsieur coche celles à garder.

  // Texte comparable : minuscules sans accents, ponctuation en espaces,
  // bordé d'espaces pour chercher des mots entiers.
  static normaliserPourMention(t) {
    return ' ' + sansAccents(t).replace(/[^a-z0-9]+/g, ' ').trim() + ' ';
  }

  // Les formes d'un titre qu'un commentaire peut reprendre : le titre entier
  // et le titre court (avant les deux-points), pourvu qu'ils comptent trois
  // mots significatifs. Plus courts, « Gestion des risques » ou « Risk
  // society » se confondraient avec le texte courant ; l'auteur et l'année
  // les retrouvent.
  static formesTitre(titre) {
    const vides = /^(?:[a-z]|de|des|du|la|le|les|un|une|et|ou|en|au|aux|a|an|the|of|and|or|in|on|for|to|with)$/;
    const sens = (f) => f.split(' ').filter((m) => !vides.test(m)).length >= 3;
    const formes = [];
    const entier = Ariane.normaliserPourMention(titre).trim();
    if (sens(entier)) formes.push(entier);
    const court = Ariane.normaliserPourMention(String(titre || '').split(/\s*[:?!.]\s+|\s+[-:]\s+/)[0]).trim();
    if (court !== entier && sens(court)) formes.push(court);
    return formes;
  }

  // Ce que Monsieur a écrit dans une note d'annotation : le titre et le
  // commentaire, sans l'entête, le passage cité, ni les lignes de liens.
  static texteMentionsAnnotation(contenu, cfg) {
    const c = cfg || {};
    const etiquettes = [c.labelReferences, c.labelVoirAussi, 'Source :']
      .map((x) => String(x || '').trim()).filter(Boolean);
    return String(contenu || '')
      .replace(/^---\n[\s\S]*?\n---\n?/, '')
      .split('\n')
      .filter((l) => !/^\s*>/.test(l) && !etiquettes.some((e) => l.trim().startsWith(e)))
      .join('\n')
      .replace(/\]\([^)]*\)/g, ']');
  }

  // Les sources de l'index Zotero que ce texte mentionne. Rend
  // [{ basename, titre, raison: 'clé' | 'titre' | 'auteur' }], sans celles
  // de `exclure` (la source elle-même, les références citées, les liens déjà
  // posés ou écartés).
  static mentionsDeSources(texte, index, exclure) {
    const brut = String(texte || '');
    const t = Ariane.normaliserPourMention(brut);
    const ex = exclure instanceof Set ? exclure : new Set(exclure || []);
    const vues = new Map();
    for (const e of index || []) {
      if (!e || !e.basename || ex.has(e.basename) || vues.has(e.basename)) continue;
      let raison = '';
      if (e.citkey && new RegExp('@' + echapperRegex(e.citkey) + '(?![\\w-])').test(brut)) raison = 'clé';
      else if (Ariane.formesTitre(e.titre).some((f) => t.includes(' ' + f + ' '))) raison = 'titre';
      else if (e.annee && e.premier) {
        const nom = Ariane.normaliserPourMention(e.premier).trim();
        // « Ackoff (2006) », « Ackoff et al., 2006 », « Ackoff & Magidson 2006 ».
        if (nom.length >= 3 && new RegExp(' ' + echapperRegex(nom) + ' (?:[a-z]+ ){0,4}' + e.annee + '[a-z]? ').test(t)) raison = 'auteur';
      }
      if (raison) vues.set(e.basename, { basename: e.basename, titre: e.titre || e.basename, raison });
    }
    return [...vues.values()];
  }

  // Modifie l'entrée d'une annotation dans la table des associations.
  // action : 'associer', 'dissocier', 'ecarter' (refus mémorisé) ou
  // 'reprendre' (oublie un refus). Une entrée vide disparaît. Rend vrai si
  // la table a changé.
  static modifierAssociation(table, cle, basename, action) {
    if (!table || !cle || !basename) return false;
    const e = table[cle] || { sources: [], refus: [] };
    const avant = JSON.stringify(e);
    const sans = (l) => (l || []).filter((x) => x !== basename);
    let sources = sans(e.sources), refus = sans(e.refus);
    if (action === 'associer') sources = (e.sources || []).includes(basename) ? e.sources.slice() : sources.concat(basename);
    else if (action === 'ecarter') refus = refus.concat(basename);
    else if (action === 'dissocier') refus = (e.refus || []).slice();
    else if (action === 'reprendre') sources = (e.sources || []).slice();
    const apres = { sources, refus };
    if (!sources.length && !refus.length) delete table[cle];
    else table[cle] = apres;
    return JSON.stringify(table[cle] || { sources: [], refus: [] }) !== avant;
  }

  // Une source renommée : ses associations suivent. Rend vrai si la table a
  // changé.
  static renommerAssociations(table, ancien, nouveau) {
    if (!table || !ancien || !nouveau || ancien === nouveau) return false;
    let change = false;
    for (const e of Object.values(table)) {
      for (const cle of ['sources', 'refus']) {
        const l = e[cle] || [];
        if (!l.includes(ancien)) continue;
        e[cle] = l.map((x) => (x === ancien ? nouveau : x)).filter((x, i, t) => t.indexOf(x) === i);
        change = true;
      }
    }
    return change;
  }

  get cheminAssociations() { return '.ariane/associations.json'; }

  async chargerAssociations() {
    if (this._associations) return this._associations;
    let o = {};
    try {
      const a = this.app.vault.adapter;
      if (await a.exists(this.cheminAssociations)) o = JSON.parse(await a.read(this.cheminAssociations)) || {};
    } catch (e) { o = {}; }
    this._associations = o;
    return o;
  }

  async enregistrerAssociations() {
    const a = this.app.vault.adapter;
    if (!(await a.exists('.ariane'))) await a.mkdir('.ariane');
    await a.write(this.cheminAssociations, JSON.stringify(this._associations || {}, null, 1));
  }

  // La note d'annotation d'un fichier : { cle, source, citees } ou null.
  annotationDe(file) {
    const fm = file && (this.app.metadataCache.getFileCache(file) || {}).frontmatter;
    const cle = fm && fm['zotflow-anno-key'];
    if (!cle || !fm['zotflow-source']) return null;
    const citees = fm['références-citées'];
    return {
      cle: String(cle),
      source: sansLien(fm['zotflow-source']),
      citees: (Array.isArray(citees) ? citees : citees ? [citees] : []).map(sansLien),
    };
  }

  // Commande : toutes les annotations dont le commentaire mentionne une
  // autre source, à associer d'un coup.
  async revoirMentionsDeSources() {
    await this.chargerAssociations();
    const index = this.construireIndexZotero();
    const lignes = [];
    for (const f of this.app.vault.getMarkdownFiles()) {
      const a = this.annotationDe(f);
      if (!a) continue;
      const entree = this._associations[a.cle] || {};
      const exclure = new Set([a.source, ...a.citees, ...(entree.sources || []), ...(entree.refus || [])]);
      const contenu = await this.app.vault.cachedRead(f);
      for (const m of Ariane.mentionsDeSources(Ariane.texteMentionsAnnotation(contenu, this.settings), index, exclure)) {
        lignes.push({ fichier: f, titreAnnotation: this.titreLisibleFichier(f), basename: m.basename, titre: m.titre, raison: m.raison });
      }
    }
    if (!lignes.length) { new obsidian.Notice(tr('Aucune autre source mentionnée dans vos annotations.')); return; }
    new ModaleMentionsSources(this.app, this, lignes).open();
  }

  // Applique les choix de la fenêtre des mentions : une seule écriture de la
  // table, puis la régénération des notes associées.
  async appliquerMentions(choix) {
    await this.chargerAssociations();
    const aRegenerer = new Map();
    for (const { ligne, action } of choix) {
      const a = this.annotationDe(ligne.fichier);
      if (!a) continue;
      if (Ariane.modifierAssociation(this._associations, a.cle, ligne.basename, action) && action === 'associer') {
        aRegenerer.set(ligne.fichier.path, ligne.fichier);
      }
    }
    await this.enregistrerAssociations();
    for (const f of aRegenerer.values()) await this.regenererAnnotation(f);
    return aRegenerer.size;
  }

  // Une source renommée hors d'Obsidian ou sans mise à jour des liens : la
  // table suit, et les notes la reprendront à leur prochaine régénération.
  async renommerSourceAssociee(ancienChemin, file) {
    if (!file || file.extension !== 'md') return;
    const ancien = String(ancienChemin || '').split('/').pop().replace(/\.md$/, '');
    await this.chargerAssociations();
    if (Ariane.renommerAssociations(this._associations, ancien, file.basename)) await this.enregistrerAssociations();
  }

  //#endregion Ariane · sources associées

  //#region Ariane · notes & citations — rendu
  // ── notes & citations — rendu ────────────────────────────────────────────

  // Mode lecture : l'espace entre une ponctuation et son mot devient
  // insécable (voir plagesInsecables pour l'éditeur). Ni code, ni formules.
  souderPonctuationRendue(el) {
    if (this.settings.ponctuationInsecable === false || !el) return;
    const doc = el.ownerDocument || document;
    const parcours = doc.createTreeWalker(el, 4 /* NodeFilter.SHOW_TEXT */);
    const noeuds = [];
    for (let n = parcours.nextNode(); n; n = parcours.nextNode()) {
      const p = n.parentElement;
      if (p && p.closest('code, pre, .math, mjx-container')) continue;
      if (/[ \t]/.test(n.nodeValue)) noeuds.push(n);
    }
    for (const n of noeuds) {
      const v = souderPonctuation(n.nodeValue);
      if (v !== n.nodeValue) n.nodeValue = v;
    }
  }

  // ── numérotation des titres ──
  //  Les numéros sont écrits dans la note (voir renumeroterTitres) et tenus
  //  à jour à chaque modification, dans les dossiers choisis. L'éditeur les
  //  grise et les protège (section 11z) ; ici, la lecture et le panneau
  //  « Plan » les grisent à leur tour.

  // Une note relève-t-elle de la numérotation ? Dans un dossier choisi, hors
  // tâches et notes que produisent ZotFlow ou Ariane.
  dansNumerotation(file) {
    const s = this.settings;
    if (s.numerotationTitres === false || !file || file.extension !== 'md') return false;
    if (!this.module('typographie')) return false;
    const dossiers = Array.isArray(s.numerotationDossiers) ? s.numerotationDossiers : [];
    const dans = (d) => d && (file.path === d + '.md' || file.path.startsWith(d + '/'));
    if (!dossiers.some(dans)) return false;
    if (dans(s.dossierTaches)) return false;
    const fm = (this.app.metadataCache.getFileCache(file) || {}).frontmatter || {};
    return fm['zotflow-auto'] !== true && fm['zotflow-locked'] !== true;
  }

  // Grise le numéro en tête d'un élément de titre déjà rendu (lecture, plan).
  griserNumeroTitre(el) {
    if (!el || el.querySelector(':scope > .zfa-num-titre')) return;
    let n = el.firstChild;
    while (n && n.nodeType === 1 && n.classList && n.classList.contains('heading-collapse-indicator')) n = n.nextSibling;
    if (!n || n.nodeType !== 3) return;
    const m = n.nodeValue.match(/^(\d+(?:\.\d+)*\.)[ \t\u00a0]+/);
    if (!m) return;
    const reste = n.splitText(m[0].length);
    const s = (el.ownerDocument || document).createElement('span');
    s.className = 'zfa-num-titre';
    s.textContent = m[0];
    el.insertBefore(s, reste);
    n.remove();
  }

  numeroterTitresRendus(el, ctx) {
    if (!el || !ctx) return;
    const f = this.app.vault.getAbstractFileByPath(ctx.sourcePath || '');
    if (!this.dansNumerotation(f)) return;
    for (const h of el.querySelectorAll('h2, h3, h4, h5, h6')) this.griserNumeroTitre(h);
  }

  // Figures : « Figure N. Légende » sous chaque image seule sur sa ligne
  // (figuresDeNote), numérotée dans l'ordre de la note. Le numéro se lit
  // dans le texte entier de la note : une section rendue seule le connaît.
  // Chaque figure retrouve son élément par le nom de son fichier (le
  // « src » d'une intégration, l'adresse d'une image markdown) : la classe
  // « image-embed » n'est posée qu'au chargement de l'image, souvent après
  // ce passage quand l'image suit un paragraphe sans ligne vide. Rien n'est
  // écrit dans la note, sauf la légende qu'on saisit d'un clic sur
  // « Figure N ».
  numeroterFiguresRendues(el, ctx) {
    if (!el || !ctx || this.settings.figuresNumerotees === false) return;
    const info = ctx.getSectionInfo && ctx.getSectionInfo(el);
    if (!info || !info.text) return;
    const figures = figuresDeNote(String(info.text).split('\n'))
      .filter((x) => x.ligne >= info.lineStart && x.ligne <= info.lineEnd);
    if (!figures.length) return;
    const nom = (x) => {
      let v = String(x || '');
      try { v = decodeURIComponent(v); } catch (e) { /* tel quel */ }
      return v.split(/[?#|]/)[0].split('/').pop().trim().toLowerCase();
    };
    const els = Array.from(el.querySelectorAll('.internal-embed, img'))
      .filter((x) => !(x.parentElement && x.parentElement.closest('.internal-embed')));
    const pris = new Set();
    figures.forEach((x) => {
      const n = nom(x.fichier);
      const cible = els.find((e) => !pris.has(e) && nom(e.getAttribute('src')) === n);
      if (!cible) return;
      pris.add(cible);
      const suivant = cible.nextElementSibling;
      if (suivant && suivant.classList.contains('zfa-figure-legende')) suivant.remove();
      const leg = Ariane.elementLegendeFigure(el.ownerDocument, x.numero, x.legende);
      leg.addEventListener('click', (e) => {
        e.preventDefault();
        const f = this.app.vault.getAbstractFileByPath(ctx.sourcePath || '');
        if (f) this.demanderLegendeFigure(x.numero, x.legende,
          (v) => this.ecrireLegendeFigure(f, x.ligne, v),
          () => this.copierRenvoiFigure(f, x.ligne));
      });
      cible.after(leg);
    });
  }

  // Les renvois aux figures s'affichent « figure N » quand ils n'ont pas de
  // texte à eux : un lien vers le fichier d'une image qui est une figure de
  // la note (« [[base-actants.png]] »), que le clic fait rejoindre dans la
  // note au lieu d'ouvrir l'image ; ou un lien vers un repère de bloc posé
  // sur la ligne d'une figure (« [[#^fig-cycle]] », ici ou ailleurs).
  async renvoisFiguresRendus(el, ctx) {
    if (!el || !ctx || this.settings.figuresNumerotees === false) return;
    let texteNote = null;
    const lireNote = async () => {
      if (texteNote != null) return texteNote;
      const info = ctx.getSectionInfo && ctx.getSectionInfo(el);
      if (info && info.text != null) return (texteNote = String(info.text));
      const f0 = this.app.vault.getAbstractFileByPath(ctx.sourcePath || '');
      return (texteNote = f0 instanceof obsidian.TFile ? await this.app.vault.cachedRead(f0) : '');
    };
    for (const a of el.querySelectorAll('a.internal-link')) {
      const href = a.getAttribute('data-href') || '';
      if (ZFA_EXT_IMAGE.test(href.split('#')[0]) && !href.includes('#')) {
        const brut = String(a.textContent || '').trim();
        if (brut !== href && brut !== href.split('/').pop()) continue;
        const fig = figureDeFichier((await lireNote()).split('\n'), href);
        if (!fig) continue;
        a.textContent = tr('figure ') + fig.numero;
        a.classList.add('zfa-renvoi-figure');
        a.addEventListener('click', (e) => {
          e.preventDefault();
          e.stopPropagation();
          this.allerALigne(ctx.sourcePath, fig.ligne);
        }, true);
        continue;
      }
      const m = /^(.*)#\^([\w-]+)$/.exec(href);
      if (!m) continue;
      const brut = String(a.textContent || '').trim();
      if (brut !== href && brut !== m[1] + ' > ^' + m[2] && !/\^[\w-]+$/.test(brut)) continue;
      let texte = null;
      if (!m[1]) {
        const info = ctx.getSectionInfo && ctx.getSectionInfo(el);
        texte = info && info.text;
        if (texte == null) {
          const f0 = this.app.vault.getAbstractFileByPath(ctx.sourcePath || '');
          texte = f0 instanceof obsidian.TFile ? await this.app.vault.cachedRead(f0) : null;
        }
      } else {
        const f = this.app.metadataCache.getFirstLinkpathDest(m[1], ctx.sourcePath || '');
        texte = f ? await this.app.vault.cachedRead(f) : null;
      }
      const n = texte != null && numerosFiguresParRepere(String(texte).split('\n')).get(m[2]);
      if (!n) continue;
      a.textContent = tr('figure ') + n;
      a.classList.add('zfa-renvoi-figure');
    }
  }

  // Tableaux : « Tableau N. Titre » au-dessus de chaque tableau
  // (tableauxDeNote), numéroté dans l'ordre de la note, titré ou non. Le
  // titre est écrit dans la note, sur sa ligne au-dessus du tableau
  // (« Tableau : Mon titre ») : en lecture, cette ligne devient le titre,
  // ses liens gardés ; un tableau sans titre reçoit « Tableau N » au-dessus
  // de lui. Un clic en saisit le titre.
  numeroterTableauxRendus(el, ctx) {
    if (!el || !ctx || this.settings.tableauxNumerotes === false) return;
    const info = ctx.getSectionInfo && ctx.getSectionInfo(el);
    if (!info || !info.text) return;
    const tabs = tableauxDeNote(String(info.text).split('\n'));
    if (!tabs.length) return;
    const doc = el.ownerDocument;
    const surClic = (tab) => (e) => {
      e.preventDefault();
      e.stopPropagation();
      const f = this.app.vault.getAbstractFileByPath(ctx.sourcePath || '');
      if (f) this.demanderTitreTableau(tab.numero, tab.titre, (v) => this.ecrireTitreTableau(f, tab.ligne, v));
    };
    // La ligne du titre, rendue en paragraphe : elle devient le titre.
    for (const tab of tabs) {
      if (tab.ligneTitre < info.lineStart || tab.ligneTitre > info.lineEnd) continue;
      const p = Array.from(el.querySelectorAll('p')).find((x) => ZFA_TITRE_TABLEAU.test(x.textContent || ''));
      if (!p || p.classList.contains('zfa-tableau-titre')) continue;
      const premier = Array.from(p.childNodes).find((n) => n.nodeType === 3 && n.textContent.trim());
      if (premier) premier.textContent = premier.textContent.replace(/^\s*(?:Tableau|Table)\s*:\s*/i, '');
      const n = doc.createElement('span');
      n.className = 'zfa-tableau-numero';
      n.textContent = tr('Tableau ') + tab.numero + (tab.titre ? '. ' : '');
      p.prepend(n);
      p.classList.add('zfa-tableau-titre');
      p.setAttribute('aria-label', tr('Modifier le titre'));
      p.addEventListener('click', surClic(tab));
    }
    // Les tableaux de cette section, dans l'ordre ; ceux sans titre.
    const tables = Array.from(el.querySelectorAll('table'));
    tabs.filter((t) => t.ligne >= info.lineStart && t.ligne <= info.lineEnd).forEach((tab, k) => {
      const table = tables[k];
      if (!table || tab.ligneTitre >= 0) return;
      const avant = table.previousElementSibling;
      if (avant && avant.classList.contains('zfa-tableau-titre')) avant.remove();
      const t = Ariane.elementTitreTableau(doc, tab.numero, '');
      t.addEventListener('click', surClic(tab));
      table.before(t);
    });
  }

  static elementTitreTableau(doc, numero, titre) {
    const d = doc.createElement('div');
    d.className = 'zfa-tableau-titre' + (titre ? '' : ' est-sans-titre');
    d.setAttribute('aria-label', titre ? tr('Modifier le titre') : tr('Ajouter un titre'));
    const n = doc.createElement('span');
    n.className = 'zfa-tableau-numero';
    n.textContent = tr('Tableau ') + numero + (titre ? '. ' : '');
    d.appendChild(n);
    if (titre) d.appendChild(doc.createTextNode(titreTableauLisible(titre)));
    return d;
  }

  demanderTitreTableau(numero, titre, surValider) {
    ModaleBarreTexte.demander(this, {
      titre: tr('Titre du tableau ') + numero, bouton: tr('Enregistrer'),
      champs: [{ cle: 'titre', nom: tr('Titre'), valeur: titre || '',
        aide: tr('Écrit au-dessus du tableau, « Tableau : … ». Vide : le tableau garde son numéro, sans titre.') }],
    }, (v) => surValider(String(v.titre || '').trim()));
  }

  // Écrit le titre du tableau dont l'en-tête est à la ligne `ligne`, si
  // c'est toujours un tableau (la note a pu changer entre-temps).
  async ecrireTitreTableau(file, ligne, titre) {
    await this.transformerNote(file, (texte) => lignesAvecTitreTableau(texte.split('\n'), ligne, titre).join('\n'));
  }

  // Barre d'édition : titrer le tableau sous le curseur (ou dont le curseur
  // est sur le titre).
  titrerTableauCurseur(ed) {
    const lignes = ed.getValue().split('\n');
    const tab = tableauDeLigne(lignes, ed.getCursor().line);
    if (!tab) { new obsidian.Notice(tr('Placez le curseur dans un tableau, ou sur son titre.')); return; }
    this.demanderTitreTableau(tab.numero, tab.titre, (v) => {
      const avant = ed.getValue().split('\n');
      const t = tableauxDeNote(avant).find((x) => x.numero === tab.numero);
      if (!t) return;
      const e = ecartDeLignes(avant, lignesAvecTitreTableau(avant, t.ligne, v));
      if (e.debut === e.fin && !e.lignes.length) return;
      // Les lignes [debut, fin[ remplacées ; une insertion pure se pose au
      // début de la ligne `debut`.
      if (e.debut === e.fin) {
        ed.replaceRange(e.lignes.join('\n') + '\n', { line: e.debut, ch: 0 });
      } else {
        const der = e.fin - 1;
        const texte = e.lignes.join('\n');
        if (e.lignes.length) ed.replaceRange(texte, { line: e.debut, ch: 0 }, { line: der, ch: avant[der].length });
        else ed.replaceRange('', { line: e.debut, ch: 0 }, { line: e.fin, ch: 0 });
      }
    });
  }

  static elementLegendeFigure(doc, numero, legende) {
    const d = doc.createElement('span');
    d.className = 'zfa-figure-legende' + (legende ? '' : ' est-sans-legende');
    d.setAttribute('aria-label', legende ? tr('Modifier la légende') : tr('Ajouter une légende'));
    const n = doc.createElement('span');
    n.className = 'zfa-figure-numero';
    n.textContent = tr('Figure ') + numero + (legende ? '. ' : '');
    d.appendChild(n);
    if (legende) d.appendChild(doc.createTextNode(legende));
    return d;
  }

  demanderLegendeFigure(numero, legende, surValider, surRenvoi) {
    ModaleBarreTexte.demander(this, {
      titre: tr('Légende de la figure ') + numero, bouton: tr('Enregistrer'),
      champs: [{ cle: 'legende', nom: tr('Légende'), valeur: legende || '',
        aide: tr('Vide : la figure garde son numéro, sans légende.') }],
      actions: surRenvoi ? [{ texte: tr('Copier un renvoi'), surClic: surRenvoi }] : [],
    }, (v) => surValider(String(v.legende || '').trim()));
  }

  // Un renvoi à la figure de la ligne `ligne` : le lien vers le fichier de
  // son image, dans le presse-papiers. Rien n'est écrit dans la note.
  async copierRenvoiFigure(file, ligne) {
    const fig = figuresDeNote((await this.app.vault.cachedRead(file)).split('\n')).find((x) => x.ligne === ligne);
    if (!fig || !fig.fichier) { new obsidian.Notice(tr('Cette ligne n’est plus une figure.')); return; }
    const lien = '[[' + fig.fichier.split('/').pop() + ']]';
    try { await navigator.clipboard.writeText(lien); } catch (e) { /* presse-papiers refusé */ }
    new obsidian.Notice(tr('Renvoi copié : ') + lien + tr('. Collez-le dans le texte : il s’affichera « figure N ».'));
  }

  // Rejoint une ligne d'une note, ouverte dans l'onglet où elle est déjà.
  async allerALigne(chemin, ligne) {
    const f = this.app.vault.getAbstractFileByPath(chemin || '');
    if (!(f instanceof obsidian.TFile)) return;
    const deja = this.app.workspace.getLeavesOfType('markdown').find((l) => l.view && l.view.file === f);
    const feuille = deja || this.app.workspace.getLeaf(false);
    await feuille.openFile(f, { eState: { line: ligne }, active: true });
  }

  // Écrit la légende sur la ligne `ligne` de la note, si c'est toujours
  // une figure (la note a pu changer entre-temps).
  async ecrireLegendeFigure(file, ligne, legende) {
    await this.transformerNote(file, (texte) => {
      const l = texte.split('\n');
      if (!figuresDeNote(l).some((x) => x.ligne === ligne)) return texte;
      l[ligne] = ligneAvecLegende(l[ligne], legende);
      return l.join('\n');
    });
  }

  // Le panneau « Plan » d'Obsidian : le numéro de chaque entrée est grisé.
  // Le plan se reconstruit à chaque changement de la note ; on repasse
  // derrière lui, une fois sa mise à jour faite.
  numeroterPlan(vue) {
    const racine = vue && vue.tree && vue.tree.root;
    if (!racine || !this.dansNumerotation(vue.file)) return;
    const parcourir = (item) => {
      for (const it of (item.vChildren && item.vChildren._children) || []) {
        if (it.innerEl) this.griserNumeroTitre(it.innerEl);
        parcourir(it);
      }
    };
    parcourir(racine);
  }

  // Transforme le texte d'une note par `fn`. Ouverte dans un éditeur, elle
  // change par lui, ligne à ligne : le curseur reste où il était et ce qui
  // n'est pas encore enregistré n'est pas écrasé. Sinon, par le coffre.
  // Rend vrai si le texte a changé.
  async transformerNote(file, fn) {
    const feuille = this.app.workspace.getLeavesOfType('markdown')
      .find((l) => l.view && l.view.file === file && l.view.editor && l.view.editor.cm);
    if (feuille) {
      const cm = feuille.view.editor.cm;
      const doc = cm.state.doc;
      const avant = doc.toString();
      const apres = fn(avant);
      if (apres === avant) return false;
      const a = avant.split('\n'), z = apres.split('\n');
      if (a.length !== z.length) {
        cm.dispatch({ changes: { from: 0, to: doc.length, insert: apres }, userEvent: 'ariane.numerotation' });
        return true;
      }
      const changes = [];
      for (let k = 0; k < a.length; k++) {
        if (a[k] === z[k]) continue;
        const l = doc.line(k + 1);
        changes.push({ from: l.from, to: l.to, insert: z[k] });
      }
      cm.dispatch({ changes, userEvent: 'ariane.numerotation' });
      return true;
    }
    let change = false;
    const avant = await this.app.vault.cachedRead(file);
    if (fn(avant) === avant) return false;
    await this.app.vault.process(file, (t) => { const x = fn(t); change = x !== t; return x; });
    return change;
  }

  // Renumérote une note, puis reporte le changement dans les liens qui
  // visaient un titre renuméroté. Rend le nombre de titres changés.
  async renumeroterNote(file) {
    if (!this.dansNumerotation(file)) return 0;
    let changements = [];
    await this.transformerNote(file, (t) => {
      const r = renumeroterTitres(t);
      changements = r.changements;
      return r.texte;
    });
    if (changements.length) await this.majLiensVersTitres(file, changements);
    return changements.length;
  }

  // Les liens « [[note#titre]] » du coffre qui visent un titre renuméroté.
  async majLiensVersTitres(file, changements) {
    const sources = new Set([file.path]);
    for (const [src, cibles] of Object.entries(this.app.metadataCache.resolvedLinks || {})) {
      if (cibles && cibles[file.path]) sources.add(src);
    }
    for (const chemin of sources) {
      const f = this.app.vault.getAbstractFileByPath(chemin);
      if (!(f instanceof obsidian.TFile)) continue;
      await this.transformerNote(f, (t) => {
        let x = t;
        for (const c of changements) x = majLiensTitre(x, file.basename, c.ancien, c.nouveau, chemin === file.path);
        return x;
      });
    }
  }

  // Les dossiers de premier niveau et ce qu'ils contiennent de notes à
  // titres, pour la fenêtre de choix.
  async dossiersNumerotables() {
    const parDossier = new Map();
    for (const f of this.app.vault.getMarkdownFiles()) {
      const haut = f.path.includes('/') ? f.path.split('/')[0] : '';
      if (!haut) continue;
      const fm = (this.app.metadataCache.getFileCache(f) || {}).frontmatter || {};
      if (fm['zotflow-auto'] === true || fm['zotflow-locked'] === true) continue;
      const titres = ((this.app.metadataCache.getFileCache(f) || {}).headings || []).filter((h) => h.level >= 2);
      if (!titres.length) continue;
      const e = parDossier.get(haut) || { dossier: haut, notes: 0 };
      e.notes += 1;
      parDossier.set(haut, e);
    }
    return [...parDossier.values()].sort((a, b) => a.dossier.localeCompare(b.dossier, 'fr'));
  }

  // Ouvre la fenêtre de choix. Sans choix enregistré, on coche d'avance
  // tout ce qui n'est pas un dossier de rôle (tâches, annotations,
  // bibliographie, modèles, publication) ni d'archives.
  async choisirDossiersNumerotation() {
    const s = this.settings;
    const dossiers = await this.dossiersNumerotables();
    const haut = (p) => String(p || '').split('/')[0];
    let modeles = '';
    try { modeles = this.app.internalPlugins.plugins.templates.instance.options.folder || ''; } catch (e) { modeles = ''; }
    const roles = new Set([s.dossierTaches, s.dossierAnnotations, s.dossierReferences, s.dossierZotero,
      s.dossierBibliographies, s.publicationDossierVault, modeles].filter(Boolean).map(haut));
    const enregistres = Array.isArray(s.numerotationDossiers) ? s.numerotationDossiers : [];
    const coches = new Set(enregistres.length ? enregistres
      : dossiers.map((d) => d.dossier).filter((d) => !roles.has(d) && !/archive|bibliograph/i.test(d)));
    new ModaleNumerotationDossiers(this.app, this, dossiers, coches).open();
  }

  // Enregistre les dossiers choisis, puis numérote toutes leurs notes.
  async convertirNumerotation(dossiers) {
    this.settings.numerotationDossiers = dossiers.slice();
    await this.saveSettings();
    this.rafraichirPonctuation();
    let notes = 0, titres = 0;
    const avis = new obsidian.Notice(tr('Numérotation des titres…'), 0);
    try {
      for (const f of this.app.vault.getMarkdownFiles()) {
        if (!this.dansNumerotation(f)) continue;
        const n = await this.renumeroterNote(f);
        if (n) { notes += 1; titres += n; }
      }
    } finally { avis.hide(); }
    new obsidian.Notice(titres
      ? titres + tr(' titre(s) numéroté(s) dans ') + notes + tr(' note(s).')
      : tr('Tous les titres étaient déjà numérotés.'));
  }

  // Branche la numérotation sur les panneaux « Plan » ouverts.
  brancherPlans() {
    for (const f of this.app.workspace.getLeavesOfType('outline')) {
      const vue = f.view;
      if (!vue || typeof vue.update !== 'function') continue;
      if (!vue._zfaNumerote) {
        vue._zfaNumerote = true;
        const greffon = this;
        const origine = vue.update;
        // Interne d'Obsidian : une erreur ici ne doit jamais casser le plan.
        const numeroter = (v) => { try { greffon.numeroterPlan(v); } catch (e) { console.debug('[Ariane] plan', e); } };
        vue.update = function () {
          const r = origine.apply(this, arguments);
          if (r && typeof r.then === 'function') r.then(() => numeroter(this), () => {});
          else numeroter(this);
          return r;
        };
      }
      try { this.numeroterPlan(vue); } catch (e) { console.debug('[Ariane] plan', e); }
    }
  }

  // Un réglage de typographie a changé : les éditeurs ouverts se redessinent.
  rafraichirPonctuation() {
    this._ponctuationRevue = (this._ponctuationRevue || 0) + 1;
    this._numerotationRevue = (this._numerotationRevue || 0) + 1;
    this.brancherPlans();
    for (const f of this.app.workspace.getLeavesOfType('markdown')) {
      const cm = f.view && f.view.editor && f.view.editor.cm;
      if (cm) try { cm.dispatch({}); } catch (e) { /* vue fermée */ }
    }
  }

  // La référence de la note pour l'en-tête principal. On cherche, dans
  // l'ordre, les propriétés que l'utilisateur a désignées ; à défaut, et s'il
  // l'a demandé, le nom du fichier fait office de référence — c'est le cas des
  // notes nommées « NP-260826-07 » ou « CR-260826-07 ».
  referenceDeNote(fichier, fm) {
    const noms = String(this.settings.exportProprieteReference || 'ref')
      .split(',').map((x) => x.trim()).filter(Boolean);
    const sansAccent = (x) => String(x).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
    const table = new Map();
    for (const [k, v] of Object.entries(fm || {})) table.set(sansAccent(k).replace(/\.$/, ''), v);
    for (const n of noms) {
      const v = table.get(sansAccent(n).replace(/\.$/, ''));
      if (v != null && String(v).trim()) {
        return valeurLisible(Array.isArray(v) ? v.join(', ') : v);
      }
    }
    return this.settings.exportRefDepuisNom === false ? '' : fichier.basename;
  }

  // Le dossier du coffre où vit la note, sans son numéro de rangement :
  // « 2 - Notes conceptuelles » -> « Notes conceptuelles ». C'est ce que le
  // gabarit de l'en-tête principal appelle « Type ».
  dossierDeNote(fichier) {
    const parent = fichier.parent && fichier.parent.name ? fichier.parent.name : '';
    return parent.replace(/^\s*\d+\s*-\s*/, '').trim();
  }

  // Date de création : la propriété « date » de la note si elle est lisible,
  // sinon la date de création du fichier.
  dateDeNote(fichier, fm) {
    const brute = fm && (fm.date || fm.Date) ? String(fm.date || fm.Date) : '';
    const d = brute ? new Date(brute) : null;
    if (d && !isNaN(d.getTime())) return d;
    const ctime = fichier.stat && fichier.stat.ctime;
    return ctime ? new Date(ctime) : new Date();
  }

  // Deux formats, ceux du modèle : « 02/07/2026 » dans l'en-tête principal,
  // « Jeudi 02 juillet 2026 » dans le tableau des propriétés.
  formaterDate(d, forme) {
    if (!(d instanceof Date) || isNaN(d.getTime())) return '';
    if (forme === 'court') {
      return d.toLocaleDateString('fr-FR',
        { day: '2-digit', month: '2-digit', year: 'numeric' });
    }
    const t = d.toLocaleDateString('fr-FR',
      { weekday: 'long', day: '2-digit', month: 'long', year: 'numeric' });
    return t.charAt(0).toUpperCase() + t.slice(1);
  }

  // « date-creation » -> « Date creation ». Les noms techniques restent lisibles.
  libellePropriete(cle) {
    const t = String(cle).replace(/[-_]+/g, ' ').trim();
    return t.charAt(0).toUpperCase() + t.slice(1);
  }

  // Infobulle dans l'explorateur : le total inscrit dans la note.
  installerInfobulleTemps() {
    if (!this.settings.tempsInfobulleExplorateur) return;
    this.registerDomEvent(document, 'mouseover', (e) => {
      const cible = e && e.target;
      if (!cible || typeof cible.closest !== 'function') return;
      const titre = cible.closest('.nav-file-title');
      if (!titre) return;
      const chemin = titre.getAttribute('data-path');
      if (!chemin || !chemin.endsWith('.md')) return;
      const minutes = this.tempsTotalDe(chemin)
        + ((this._tempsSecondes && this._tempsSecondes.get(chemin)) || 0) / 60;
      if (minutes < 1) return;
      titre.setAttribute('title', 'Temps passé : ' + dureeLisible(minutes));
    }, { capture: true });
  }

  /* Compteur d'appels dans l'explorateur retiré : voir la vue
     « Ordre et appels » de la base ZotFlow. */

  // Titre (alias) d'une annotation ciblée par un lien, ou '' si ce n'en
  // est pas une.
  titreAnnotationCiblee(cheminLien, sourcePath, pourAparte) {
    if (!cheminLien) return '';
    const dest = this.app.metadataCache.getFirstLinkpathDest(cheminLien, sourcePath || '');
    if (!dest) return '';
    const cache = this.app.metadataCache.getFileCache(dest);
    const fm = cache ? cache.frontmatter : null;
    if (!fm) return '';
    // Cibles éligibles à l'aparté : annotations ET notes conceptuelles.
    const estAnnotation = dest.path.startsWith(this.dossierA + '/') && fm['zotflow-anno-key'] !== undefined;
    // Hors annotations, c'est la famille de la note qui dit si l'aparté
    // s'applique — plus aucun type de note n'est nommé dans le code.
    const famille = estAnnotation ? null : this.familleDuChemin(dest.path, dest.basename);
    if (!estAnnotation && !famille) return '';
    // Filtrage par type, uniquement pour l'aparté sur les liens.
    if (pourAparte) {
      if (estAnnotation && !this.settings.aparteAnnotations) return '';
      if (famille && !famille.aparte) return '';
    }
    const al = fm.aliases;
    if (Array.isArray(al) && al.length) return String(al[0]);
    if (typeof al === 'string') return al;
    return '';
  }

  // Post-traitement (lecture) : ajoute « (Titre) » discret après un lien
  // d'annotation qui affiche la clé. N'écrit rien dans les notes.
  enrichirLiensAnnotation(el, ctx) {
    if (!this.settings.aliasSurLiens) return;
    const liens = el.querySelectorAll('a.internal-link');
    liens.forEach((a) => {
      const suivant = a.nextElementSibling;
      if (suivant && suivant.classList && suivant.classList.contains('zfa-lien-alias')) return;
      const cible = a.getAttribute('data-href') || a.getAttribute('href') || '';
      if (!cible || cible.includes('#')) return;
      // Alias manuel présent ([[cible|affiché]]) -> pas d'aparté auto.
      const affiche = (a.textContent || '').trim();
      const base = cible.split('/').pop().replace(/\.md$/, '');
      if (affiche && affiche !== cible && affiche !== base) return;
      const titre = this.titreAnnotationCiblee(cible, ctx && ctx.sourcePath, true);
      if (!titre) return;
      // On n'ajoute rien si le lien affiche déjà le titre.
      if (affiche === titre) return;
      const span = document.createElement('span');
      span.className = 'zfa-lien-alias';
      span.textContent = this.formatAparte(titre, cible);
      a.insertAdjacentElement('afterend', span);
    });
  }

  // Explorateur de fichiers : ajoute l'alias (titre) à côté du nom des
  // annotations et notes conceptuelles, dont le nom de fichier est cryptique.
  installerDecorateurExplorateur() {
    const planifier = () => this.antirebond('explorateur', () => this.decorerExplorateur(), 200);
    this.registerEvent(this.app.workspace.on('layout-change', planifier));
    this.registerEvent(this.app.workspace.on('active-leaf-change', planifier));
    this.registerEvent(this.app.metadataCache.on('resolved', planifier));
    const cont = document.querySelector('.nav-files-container');
    if (cont && typeof MutationObserver !== 'undefined') {
      const obs = new MutationObserver(() => planifier());
      obs.observe(cont, { childList: true, subtree: true });
      this.register(() => obs.disconnect());
    }
    planifier();
  }

  decorerExplorateur() {
    const dossiers = this.dossiersDeFamille('alias');
    // Dossiers en police à largeur fixe : appartenance directe uniquement,
    // un sous-dossier n'hérite pas du réglage de son parent.
    const dossiersMono = new Set(this.dossiersDeFamille('monospace'));
    document.querySelectorAll('.nav-file-title').forEach((el) => {
      const ancien = el.querySelector('.zfa-explorer-alias');
      const path = el.getAttribute('data-path') || '';
      // Police à largeur fixe si la note est directement dans un dossier listé.
      const i = path.lastIndexOf('/');
      const dossierNote = i === -1 ? '' : path.slice(0, i);
      el.classList.toggle('zfa-nom-mono', !!(path.endsWith('.md') && dossiersMono.has(dossierNote)));
      if (!path.endsWith('.md') || !dossiers.some((d) => path === d + '.md' || path.startsWith(d + '/'))) {
        if (ancien) ancien.remove();
        return;
      }
      const alias = this.aliasDeFichier(path);
      if (!alias) { if (ancien) ancien.remove(); return; }
      if (ancien) { if (ancien.textContent !== alias) ancien.textContent = alias; return; }
      el.createSpan({ cls: 'zfa-explorer-alias', text: alias });
    });
  }

  // Premier alias du frontmatter d'un fichier, quel que soit son type.
  aliasDeFichier(path) {
    const f = this.app.vault.getAbstractFileByPath(path);
    if (!f) return '';
    const cache = this.app.metadataCache.getFileCache(f);
    const al = cache && cache.frontmatter ? cache.frontmatter.aliases : null;
    if (Array.isArray(al) && al.length) return String(al[0]);
    if (typeof al === 'string' && al) return al;
    return '';
  }

  formaterAuteurs(familles, annee) {
    familles = (familles || []).filter(Boolean);
    let court = '';
    if (familles.length === 1) court = familles[0];
    else if (familles.length === 2) court = familles[0] + ' et ' + familles[1];
    else if (familles.length >= 3) court = familles[0] + ' et al.';
    return { court, complet: familles.join(', '), annee: annee || '' };
  }

  // Auteurs déduits d'un lien de référence : via les « creators » si la
  // cible en a (source Zotero), sinon via l'analyse du nom « Auteur, Année ».
  auteursDepuisReference(lien, ctx) {
    const cible = String(lien)
      .replace(/^\[\[|\]\]$/g, '')
      .replace(/\|.*$/, '')
      .replace(/#.*$/, '')
      .trim();
    if (!cible) return null;
    const dest = this.app.metadataCache.getFirstLinkpathDest(cible, ctx || '');
    if (dest) {
      const cache = this.app.metadataCache.getFileCache(dest);
      const fm = cache ? cache.frontmatter : null;
      if (fm && fm.creators) {
        const creators = (Array.isArray(fm.creators) ? fm.creators : [fm.creators]).map(sansLien);
        // « Jean-Louis Le Moigne » : « Le Moigne », particule comprise.
        const familles = creators.map((c) => separerNomPrenom(c).nom).filter(Boolean);
        const an = String(fm.year || fm.date || '').match(/\d{4}/);
        return this.formaterAuteurs(familles, an ? an[0] : '');
      }
    }
    // Pas de creators : la cible est du type « Auteur(s), Année ».
    const ref = parseNomReference(cible, this.settings);
    if (ref) return { court: ref.auteurComplet, complet: ref.auteurComplet, annee: ref.annee };
    return null;
  }

  // Auteurs de l'annotation : d'abord la référence citée, puis la source.
  auteursAnnotation(cle) {
    const anno = this.app.metadataCache.getFirstLinkpathDest(cle, '');
    if (!anno) return null;
    const cache = this.app.metadataCache.getFileCache(anno);
    const fmA = cache ? cache.frontmatter : null;
    if (!fmA) return null;

    // 1) Référence(s) citée(s) en priorité.
    let refs = fmA['références-citées'];
    if (refs) {
      if (!Array.isArray(refs)) refs = [refs];
      if (refs.length) {
        const r = this.auteursDepuisReference(refs[0], anno.path);
        if (r && r.court) return r;
      }
    }
    // 2) Repli : la source de l'annotation.
    const src = String(fmA['zotflow-source'] || '')
      .replace(/^\[\[|\]\]$/g, '')
      .replace(/\|.*$/, '')
      .trim();
    if (src) {
      const r = this.auteursDepuisReference('[[' + src + ']]', anno.path);
      if (r && r.court) return r;
    }
    return null;
  }

  // Texte de l'aparté, à partir du modèle configurable.
  formatAparte(titre, cle) {
    const vars = { alias: titre, title: titre, key: cle || '', auteur: '', auteurs: '', annee: '' };
    if (/\{\{\s*(auteur|auteurs|annee)\s*\}\}/.test(this.settings.modeleAparte || '')) {
      const a = this.auteursAnnotation(cle);
      if (a) {
        vars.auteur = a.court;
        vars.auteurs = a.complet;
        vars.annee = a.annee;
      }
    }
    let out = appliquerModele(this.settings.modeleAparte || ' ({{alias}})', vars);
    // Retire une parenthèse d'auteurs restée vide (ex. « (, ) » pour les notes
    // conceptuelles, qui n'ont pas d'auteur), sans toucher au reste de l'alias.
    out = out.replace(/\s*\([\s,;]*\)/g, '').replace(/\s+$/, '');
    return out;
  }

  // Applique couleur et taille de l'aparté via des variables CSS globales.
  appliquerStyleAparte() {
    const b = document.body;
    if (!b) return;
    const taille = (this.settings.aparteTaille || '').trim();
    const couleur = (this.settings.aparteCouleur || '').trim();
    if (taille) b.style.setProperty('--zfa-aparte-taille', taille);
    else b.style.removeProperty('--zfa-aparte-taille');
    if (couleur) b.style.setProperty('--zfa-aparte-couleur', couleur);
    else b.style.removeProperty('--zfa-aparte-couleur');
    const police = (this.settings.nomsMonospaceFont || '').trim();
    if (police) b.style.setProperty('--zfa-nom-mono-font', police);
    else b.style.removeProperty('--zfa-nom-mono-font');
  }

  // Commande : retire l'alias affiché des liens d'annotation
  // (« [[clé|Titre]] » -> « [[clé]] »). Ne touche pas les notes d'annotation.
  async retirerAliasLiensAnnotation() {
    const cles = new Set();
    for (const f of this.app.vault.getMarkdownFiles()) {
      if (!f.path.startsWith(this.dossierA + '/')) continue;
      const cache = this.app.metadataCache.getFileCache(f);
      const fm = cache ? cache.frontmatter : null;
      if (fm && fm['zotflow-anno-key'] !== undefined) cles.add(f.basename);
    }
    if (cles.size === 0) {
      new obsidian.Notice(tr('Aucune annotation trouvée.'));
      return;
    }
    let modifs = 0;
    // Les liens à alias, hors images (« ![[…]] »).
    const re = /!\[(?=\[\[)|!?\[\[([^\]|#^\n]+)\|[^\]\n]*\]\]/g;
    for (const f of this.app.vault.getMarkdownFiles()) {
      if (f.path.startsWith(this.dossierA + '/')) continue;
      const contenu = await this.app.vault.read(f);
      const nouveau = contenu.replace(re, (m, cible) => {
        if (m[0] === '!') return m;   // une image
        const t = cible.trim();
        if (cles.has(t)) {
          modifs++;
          return '[[' + t + ']]';
        }
        return m;
      });
      if (nouveau !== contenu) await this.ecrire(f.path, nouveau, f);
    }
    new obsidian.Notice(tr('Ariane : ') + modifs + ' lien(s) nettoyé(s).');
  }

  //#endregion Ariane · notes & citations — rendu

  //#region Ariane · glisser-déposer & clés d'annotation
  // ── glisser-déposer & clés d'annotation ──────────────────────────────────

  /* ------------- Glisser une annotation sur un paragraphe --------------- */

  // Éditeur CodeMirror situé sous un point de l'écran (quel que soit le
  // volet actif), pour gérer le glisser depuis la base vers la note.
  // Document de l'événement (gère les fenêtres détachées / multi-moniteurs).
  docDeEvenement(e) {
    return (e && e.view && e.view.document) ||
      (e && e.target && e.target.ownerDocument) ||
      document;
  }

  // `e.target` : le navigateur l'a déjà résolu pour distribuer l'événement.
  // Repasser par `elementFromPoint` force un recalcul de mise en page
  // SYNCHRONE — à chaque tick d'un `dragover`, c'est ce qui faisait ramer le
  // glisser tant que le curseur restait au-dessus d'une base (table large,
  // frise/calendrier denses) : elementFromPoint n'était coûteux que là où la
  // mise en page était la plus lourde à recalculer.
  cmSousPoint(e, doc) {
    const d = doc || document;
    let el = e && e.target && e.target.nodeType === 1 ? e.target : null;
    if (!el) el = d.elementFromPoint(e ? e.clientX : NaN, e ? e.clientY : NaN);
    const editeur = el && el.closest ? el.closest('.cm-editor') : null;
    if (!editeur) return null;
    for (const leaf of this.app.workspace.getLeavesOfType('markdown')) {
      const view = leaf.view;
      const cm = view && view.editor ? view.editor.cm : null;
      if (cm && cm.dom === editeur) return cm;
    }
    return null;
  }

  estAnnotationCle(cle) {
    const dest = this.app.metadataCache.getFirstLinkpathDest(cle, '');
    if (!dest || !dest.path.startsWith(this.dossierA + '/')) return false;
    const cache = this.app.metadataCache.getFileCache(dest);
    const fm = cache ? cache.frontmatter : null;
    return !!(fm && fm['zotflow-anno-key'] !== undefined);
  }

  extraireCleDepuisTexte(text) {
    if (!text) return '';
    const s = String(text).trim();
    const m = s.match(/\[\[([^\]|#\n]+)/);
    return m ? cleDeLien(m[1]) : s.split('\n')[0].trim();
  }

  // Un glisser venu d'un panneau tiers — le chat de Claudian, par exemple —
  // n'est pas un glisser interne d'Obsidian : c'est un glisser HTML natif,
  // dont la charge peut prendre des formes très diverses. On les ramène
  // toutes à un nom de note.
  cleDepuisCharge(brut) {
    if (!brut) return '';
    let s = String(brut).trim().split('\n')[0].trim();
    if (!s) return '';

    // Lien interne, la forme la plus directe.
    const w = s.match(/\[\[([^\]|#\n]+)/);
    if (w) return cleDeLien(w[1]);

    // Lien markdown : on ne garde que la cible.
    const md = s.match(/\]\(([^)]+)\)/);
    if (md) s = md[1].trim();

    // URL Obsidian : le nom de la note est dans le paramètre « file ».
    const ob = s.match(/obsidian:\/\/[^\s]*[?&]file=([^&\s]+)/i);
    if (ob) {
      try { s = decodeURIComponent(ob[1]); } catch (e) { s = ob[1]; }
    } else if (/^app:\/\//i.test(s)) {
      // Forme interne d'Obsidian pour un fichier du coffre.
      try { s = decodeURIComponent(s.replace(/^app:\/\/[^/]*\//i, '')); } catch (e) { /* brut */ }
    } else if (/%[0-9a-f]{2}/i.test(s)) {
      try { s = decodeURIComponent(s); } catch (e) { /* brut */ }
    }

    return s.replace(/^<|>$/g, '')
      .replace(/#.*$/, '')
      .replace(/\|.*$/, '')
      .replace(/\.md$/i, '')
      .trim();
  }

  // Note la cible du lien d'où part le glisser. On interroge « data-href »
  // en premier : c'est la valeur qu'Obsidian et Claudian y inscrivent, non
  // résolue, donc exploitable telle quelle.
  noterSourceGlissee(e) {
    this._sourceGlissee = '';
    const cible = e && e.target;
    if (!cible || typeof cible.closest !== 'function') return;

    let a = cible.closest('a[data-href], a.internal-link, .claudian-file-link');
    // Le glisser peut partir de l'aparté qu'Ariane accole après le lien.
    if (!a) {
      const aparte = cible.closest('.zfa-lien-alias');
      if (aparte && aparte.previousElementSibling) a = aparte.previousElementSibling;
    }
    if (a && typeof a.getAttribute === 'function') {
      this._sourceGlissee = (a.getAttribute('data-href')
        || a.getAttribute('href')
        || a.textContent
        || '').trim();
      return;
    }

    // En édition, une citation déjà posée n'est pas une balise « a » : le lien
    // est rendu sans « data-href », seul l'alias est visible. On lit donc le
    // document sous le point de départ pour y retrouver le « [[…]] » englobant.
    const cle = this.lienSousPoint(e);
    if (!cle) return;
    this._sourceGlissee = cle;

    // Réutiliser une citation, c'est la copier : sans cela l'éditeur la
    // déplacerait, et elle disparaîtrait du paragraphe d'origine. On ne force
    // cet effet que sur une cible réellement citable, pour ne pas altérer le
    // déplacement ordinaire d'un lien quelconque.
    if (e.dataTransfer && this.noteCitable(cle)) {
      try { e.dataTransfer.effectAllowed = 'copy'; } catch (err) { /* selon la source */ }
    }
  }

  // Une note peut-elle servir d'appui : annotation, note de lecture, ou source Zotero ?
  noteCitable(cle) {
    if (!cle) return false;
    for (const c of [cle, String(cle).split('/').pop()]) {
      const f = this.app.metadataCache.getFirstLinkpathDest(c, '');
      if (!f || f.extension !== 'md') continue;
      if (this.settings.dropToutesNotes) return true;
      const fm = ((this.app.metadataCache.getFileCache(f) || {}).frontmatter) || {};
      if (f.path.startsWith(this.dossierA + '/') && fm['zotflow-anno-key'] !== undefined) return true;
      if (fm.citationKey !== undefined) return true;
      if (this.sourceDeNoteLecture(fm)) return true;
    }
    return false;
  }

  // Cible du lien interne situé sous les coordonnées d'un événement, lue dans
  // le texte source de l'éditeur. Rend '' si le point ne tombe pas dans un lien.
  lienSousPoint(e) {
    if (!e || e.clientX == null) return '';
    let cm = null;
    try {
      cm = this.cmSousPoint(e, this.docDeEvenement(e));
    } catch (err) { return ''; }
    if (!cm) return '';

    let pos = null;
    try { pos = cm.posAtCoords({ x: e.clientX, y: e.clientY }); } catch (err) { return ''; }
    if (pos == null) return '';

    const ligne = cm.state.doc.lineAt(pos);
    const rel = pos - ligne.from;
    for (const m of ligne.text.matchAll(/\[\[([^\]\n]+)\]\]/g)) {
      if (rel >= m.index && rel <= m.index + m[0].length) {
        return m[1].split('|')[0].split('#')[0].trim();
      }
    }
    return '';
  }

  // Quand la charge n'est pas un identifiant propre — une sélection de texte,
  // par exemple, où la clé se trouve collée au titre par l'aparté d'Ariane —
  // on y cherche les jetons qui ressemblent à une clé : citekey Zotero
  // « @auteurTitre2014 », ou clé d'annotation en capitales « TG7F24EE ».
  clesCandidates(brut) {
    const s = String(brut || '');
    const out = [];
    const ajouter = (x) => { if (x && out.indexOf(x) === -1) out.push(x); };
    for (const m of s.matchAll(/@[A-Za-zÀ-ÿ0-9_-]{4,}/g)) ajouter(m[0]);
    for (const m of s.matchAll(/\b[A-Z0-9]{6,12}\b/g)) ajouter(m[0]);
    return out;
  }

  // Récupère la clé de l'annotation glissée, en priorité via le
  // gestionnaire de glisser interne d'Obsidian (dragManager), sinon via
  // les données du presse-papier.
  // Toutes les notes markdown portées par un glisser (tâches ou non) :
  // fichier(s) du dragManager d'Obsidian, panier de notes, ou liens [[…]] du
  // presse-papier. Renvoie une liste de basenames, dédoublonnée.
  notesGlissees(e) {
    const noms = new Set();
    const add = (f) => { if (f && f.extension === 'md') noms.add(f.basename); };
    const parNom = (v) => {
      const cible = String(v || '').replace(/^\[\[|\]\]$/g, '').split('|')[0].split('#')[0].trim();
      if (!cible || cible === 'zfa-panier') return;
      add(this.app.metadataCache.getFirstLinkpathDest(cible, '')
        || this.app.vault.getMarkdownFiles().find((z) => z.basename === cible || z.path === cible));
    };
    if (this.glisseDepuisPanier && Array.isArray(this.panier)) this.panier.forEach(parNom);
    const d = this.app.dragManager && this.app.dragManager.draggable;
    if (d) {
      add(d.file);
      for (const arr of [d.files, d.items]) if (Array.isArray(arr)) arr.forEach(add);
      for (const k of ['linktext', 'link', 'title', 'name']) {
        const s = typeof d[k] === 'string' ? d[k] : '';
        if (s.includes('[[')) for (const m of s.matchAll(/\[\[([^\]|#\n]+)/g)) parNom(m[1]);
        else if (s) parNom(s);
      }
    }
    if (!noms.size && e && e.dataTransfer) {
      const t = e.dataTransfer.getData('text/plain') || '';
      if (t.includes('[[')) for (const m of t.matchAll(/\[\[([^\]|#\n]+)/g)) parNom(m[1]);
      else t.split(/\r?\n/).forEach(parNom);
    }
    return [...noms];
  }

  // `silencieux` : pendant le survol, un échec ne se signale pas.
  obtenirCleGlissee(e, silencieux) {
    const toutes = this.settings.dropToutesNotes;
    // Un fichier est-il acceptable comme appui ? Toute note markdown si
    // « toutes les notes », sinon seulement les annotations.
    const accepteFichier = (f) => {
      if (!f || !f.path || f.extension !== 'md') return false;
      if (toutes) return true;
      const cache = this.app.metadataCache.getFileCache(f);
      const fm = (cache ? cache.frontmatter : null) || {};
      // Annotation.
      if (f.path.startsWith(this.dossierA + '/') && fm['zotflow-anno-key'] !== undefined) return true;
      // Note de lecture : elle cite la source qu'elle commente.
      if (this.sourceDeNoteLecture(fm)) return true;
      // Note source : citer un travail sans passer par une annotation reste
      // légitime, et c'est précisément ce qu'on glisse depuis un panneau tiers.
      return fm.citationKey !== undefined;
    };
    const accepteCible = (cible) => {
      if (!cible) return false;
      // La charge peut porter un chemin complet comme un simple nom.
      const essais = [cible, cible.split('/').pop()];
      for (const c of essais) {
        if (accepteFichier(this.app.metadataCache.getFirstLinkpathDest(c, ''))) return true;
      }
      return false;
    };
    const normaliser = (cible) => {
      const essais = [cible, cible.split('/').pop()];
      for (const c of essais) {
        const f = this.app.metadataCache.getFirstLinkpathDest(c, '');
        if (accepteFichier(f)) return f.basename;
      }
      return '';
    };
    const dm = this.app.dragManager;
    const d = dm && dm.draggable;
    if (d) {
      if (accepteFichier(d.file)) return d.file.basename;
      const arr = d.files || d.items;
      if (Array.isArray(arr)) {
        for (const f of arr) if (accepteFichier(f)) return f.basename;
      }
      for (const k of ['linktext', 'link', 'title', 'name']) {
        if (typeof d[k] === 'string') {
          const cible = this.extraireCleDepuisTexte(d[k]);
          if (accepteCible(cible)) return cible;
        }
      }
    }
    // Élément d'origine, retenu au départ du glisser. C'est la seule voie
    // quand la charge est vide, ce qui est le cas depuis un panneau tiers.
    if (this._sourceGlissee) {
      const k = normaliser(this.cleDepuisCharge(this._sourceGlissee));
      if (k) return k;
      for (const jeton of this.clesCandidates(this._sourceGlissee)) {
        const j = normaliser(jeton);
        if (j) return j;
      }
    }

    // Glisser natif : on interroge chaque format proposé, du plus explicite
    // au plus vague. Un panneau tiers ne remplit pas forcément « text/plain ».
    const dt = e && e.dataTransfer;
    if (dt) {
      const formats = ['text/plain', 'text/uri-list', 'text/x-moz-url', 'text/html'];
      const vus = [];
      for (const fmt of formats) {
        let brut = '';
        try { brut = dt.getData(fmt); } catch (err) { brut = ''; }
        if (!brut) continue;
        vus.push(fmt);

        if (fmt === 'text/html') {
          // On tente d'abord les liens du fragment, puis son texte.
          const candidats = [];
          const re = /(?:href|data-href)\s*=\s*["']([^"']+)["']/gi;
          let m;
          while ((m = re.exec(brut)) !== null) candidats.push(m[1]);
          candidats.push(brut.replace(/<[^>]*>/g, ' '));
          for (const c of candidats) {
            const k = normaliser(this.cleDepuisCharge(c));
            if (k) return k;
          }
          for (const jeton of this.clesCandidates(brut)) {
            const k = normaliser(jeton);
            if (k) return k;
          }
          continue;
        }

        for (const ligne of String(brut).split('\n')) {
          const k = normaliser(this.cleDepuisCharge(ligne));
          if (k) return k;
        }
        // La charge entière n'a rien donné : on y cherche une clé isolée.
        for (const jeton of this.clesCandidates(brut)) {
          const k = normaliser(jeton);
          if (k) return k;
        }
      }
      if (silencieux) return '';
      // Aide au diagnostic : sans cela, un dépôt refusé reste muet.
      if (this.settings.dropSignalerRefus !== false) {
        const apercu = this._sourceGlissee || (() => {
          try { return dt.getData('text/plain'); } catch (err) { return ''; }
        })();
        new obsidian.Notice(tr("Dépôt non reconnu : ")
          + (apercu ? '« ' + String(apercu).slice(0, 80) + ' »' : 'charge vide')
          + '. Aucune note du coffre ne correspond.', 6000);
      }
      console.debug('[Ariane] glisser non reconnu. Formats reçus :',
        Array.from(dt.types || []), '| exploités :', vus,
        '| text/plain :', (() => { try { return dt.getData('text/plain'); } catch (err) { return '?'; } })());
    }
    if (d) console.debug('[Ariane] objet glissé non reconnu :', Object.keys(d), d);
    return '';
  }

  // La ligne appartient-elle à un paragraphe de corps (éligible au dépôt) ?
  ligneEstParagraphe(doc, n) {
    if (n < 1 || n > doc.lines) return false;
    const t = doc.line(n).text;
    if (t.trim() === '') return false;
    if (/^#{1,6}\s/.test(t)) return false; // titre
    if (/^\s*\[\^[^\]]+\]:/.test(t)) return false; // définition de note
    // Ligne indentée : une continuation ou un bloc de code, refusée ; mais une
    // puce ou une case à cocher indentée (sous-élément de liste) est un item
    // à part entière, qui reçoit sa citation comme une puce de premier niveau.
    if (/^[\t ]/.test(t) && !/^[\t ]+(?:[-*+]|\d+[.)])[\t ]+\S/.test(t)) return false;
    if (/^(?:!?\[\[[^\]]*\]\]\s*)+$/.test(t.trim())) return false; // ligne de liens seuls
    // exclure la zone des notes de bas de page (à partir de la 1re définition)
    for (let k = 1; k < n; k++) {
      if (/^\s*\[\^[^\]]+\]:/.test(doc.line(k).text)) return false;
    }
    return true;
  }

  // Rattache une ou plusieurs annotations à la note de bas de page du
  // paragraphe contenant la ligne donnée (création ou complément).
  // Notes concernées par une conversion : on écarte les annotations elles-mêmes
  // et les fiches Zotero, qui ne contiennent pas de rédaction.
  notesConvertibles() {
    // Les notes de lecture aussi : Ariane les tient, copies des notes Zotero.
    const exclus = [this.dossierA + '/', this.dossierR + '/', 'Références/', 'Auteurs/'];
    if (this.settings.dossierNotesLecture) exclus.push(this.settings.dossierNotesLecture + '/');
    return this.app.vault.getMarkdownFiles()
      .filter((f) => !exclus.some((d) => f.path.startsWith(d)));
  }

  //#endregion Ariane · glisser-déposer & clés d'annotation

  //#region Ariane · citations repliables
  // ── citations repliables ─────────────────────────────────────────────────

  /* --------------------- Citations repliables ---------------------------- */

  // En lecture, la citation est rendue par un « ( », des liens internes, des
  // « ; » et un « ) ». On enveloppe l'ensemble pour pouvoir le masquer par
  // CSS, en laissant une pastille cliquable à sa place.
  rendreCitationsRepliables(el) {
    if (!this.settings.citationsRepliables) return;
    // Une citation contient forcément un lien interne : en l'absence de tout
    // lien, il est inutile de parcourir les blocs. La grande majorité des
    // paragraphes sort ici, en une seule interrogation du DOM.
    if (!el.querySelector || !el.querySelector('a.internal-link')) return;

    const blocs = el.querySelectorAll('p, li, td, th, blockquote, h1, h2, h3, h4, h5, h6');
    for (const bloc of [el, ...blocs]) {
      if (!bloc.querySelector) continue;
      if (!bloc.querySelector('a.internal-link')) continue;
      if (bloc.querySelector('.zfa-cit')) continue;
      this.envelopperCitations(bloc);
    }
  }

  // Le tableau des enfants devient obsolète dès qu'une citation est
  // enveloppée : on relance donc une passe complète après chaque prise, plutôt
  // que de poursuivre sur une liste périmée. La borne évite toute boucle
  // infinie si un cas imprévu empêchait le repérage d'avancer.
  envelopperCitations(bloc) {
    for (let passe = 0; passe < 50; passe++) {
      if (!this.envelopperUneCitation(bloc)) return;
    }
  }

  envelopperUneCitation(bloc) {
    const enfants = Array.from(bloc.childNodes);
    for (let i = 0; i < enfants.length; i++) {
      const n = enfants[i];
      if (n.nodeType !== Node.TEXT_NODE || !n.nodeValue.endsWith('(')) continue;

      // On avance tant qu'on rencontre des liens internes et des séparateurs.
      let j = i + 1;
      let liens = 0;
      let ferme = null;
      while (j < enfants.length) {
        const suivant = enfants[j];
        if (suivant.nodeType === Node.ELEMENT_NODE
            && suivant.classList && suivant.classList.contains('internal-link')) {
          liens++; j++; continue;
        }
        if (suivant.nodeType === Node.TEXT_NODE) {
          const t = suivant.nodeValue;
          // « ; » entre ouvrages, « , » entre pages d'un même ouvrage.
          if (/^\s*[;,]\s*$/.test(t)) { j++; continue; }
          if (t.startsWith(')')) { ferme = suivant; break; }
        }
        break;
      }
      if (!liens || !ferme) continue;

      // On coupe les parenthèses des textes qui les portent.
      n.nodeValue = n.nodeValue.slice(0, -1);
      ferme.nodeValue = ferme.nodeValue.slice(1);

      const enveloppe = document.createElement('span');
      enveloppe.className = 'zfa-cit';

      const pastille = document.createElement('span');
      pastille.className = 'zfa-cit-pastille';
      pastille.textContent = String(liens);
      pastille.setAttribute('aria-label', liens > 1
        ? liens + ' références — cliquer pour déplier'
        : 'Une référence — cliquer pour déplier');
      pastille.addEventListener('click', (e) => {
        e.preventDefault(); e.stopPropagation();
        enveloppe.classList.toggle('zfa-cit--ouverte');
      });

      const contenu = document.createElement('span');
      contenu.className = 'zfa-cit-contenu';
      contenu.appendChild(document.createTextNode('('));
      for (let k = i + 1; k < j; k++) contenu.appendChild(enfants[k]);
      contenu.appendChild(document.createTextNode(')'));

      enveloppe.appendChild(pastille);
      enveloppe.appendChild(contenu);
      bloc.insertBefore(enveloppe, ferme);
      return true;
    }
    return false;
  }

  // L'état de repliement se lit sur le corps du document : le mode lecture est
  // ainsi piloté par la seule feuille de style, sans nouveau rendu.
  appliquerEtatCitations() {
    this._citVersion = (this._citVersion || 0) + 1;
    // Même reprise en main côté lecture : une citation dépliée d'un clic porte
    // sa propre exception, qui doit céder devant la commande globale.
    for (const e of document.querySelectorAll('.zfa-cit--ouverte')) {
      e.classList.remove('zfa-cit--ouverte');
    }
    document.body.classList.toggle(
      'zfa-citations-repliees',
      !!(this.settings.citationsRepliables && this.settings.citationsRepliees)
    );
    // En édition, il faut en revanche relancer le calcul des décorations.
    for (const feuille of this.app.workspace.getLeavesOfType('markdown')) {
      const cm = feuille.view && feuille.view.editor && feuille.view.editor.cm;
      if (cm && typeof cm.dispatch === 'function') {
        try { cm.dispatch({}); } catch (e) { /* vue non prête */ }
      }
    }
  }

  // L'affichage est modifié d'abord, l'enregistrement ensuite : attendre
  // l'écriture du fichier de réglages avant de rafraîchir ajoutait un délai
  // perceptible à chaque basculement.
  basculerCitations(replier) {
    this.settings.citationsRepliees = replier;
    if (this.noterEtapeTutoriel) this.noterEtapeTutoriel('replie');
    // Aucune notification : le changement se voit à l'écran, l'annoncer en
    // plus ne fait qu'encombrer.
    this.appliquerEtatCitations();
    this.saveSettings().catch((e) => console.error('[Ariane] réglages non enregistrés :', e));
  }

  //#endregion Ariane · citations repliables

  //#region Ariane · panier d'annotations & dépôt paragraphe
  // ── panier d'annotations & dépôt paragraphe ──────────────────────────────

  // Citer sans glisser-déposer : le téléphone ne glisse pas, et au clavier
  // c'est souvent plus vite. On choisit l'annotation dans une liste filtrable
  // (titre, auteur, année), et la citation se pose comme au dépôt sur la
  // phrase où se tient le curseur : avant sa ponctuation finale.
  citerAnnotation(editor) {
    const cm = editor && editor.cm;
    if (!cm) return;
    const pos = cm.state.selection.main.head;
    const items = this.annotationsCitables();
    if (!items.length) { new obsidian.Notice(tr('Aucune annotation à citer dans le coffre.')); return; }
    new ModaleCiterAnnotation(this.app, items, (it) => {
      const doc = cm.state.doc;
      const ligne = doc.lineAt(Math.min(pos, doc.length));
      this.attacherAnnotationParagraphe(cm, ligne.number, [it.cle],
        Ariane.positionCitationAuCurseur(ligne.text, pos - ligne.from, ligne.from));
    }).open();
  }

  // Où poser une citation pour un curseur à la colonne `col` d'une ligne :
  // avant la ponctuation qui clôt la phrase. Un curseur posé juste après
  // cette ponctuation (« … fin. | ») vise la phrase qu'il suit. Ligne vide :
  // undefined, la citation va en fin de ligne.
  static positionCitationAuCurseur(texte, col, debut) {
    if (!String(texte || '').trim()) return undefined;
    let k = Math.max(0, Math.min(col, texte.length));
    while (k > 0 && /[ \t\u00a0 ]/.test(texte[k - 1])) k--;
    const depart = k > 0 && /[.?!…]/.test(texte[k - 1]) ? k - 1 : col;
    return (debut || 0) + finDePhraseAvantPonct(texte, depart);
  }

  // Les notes que l'on peut citer : annotations et notes de lecture, les plus
  // récentes d'abord (ce que l'on vient de lire est ce que l'on cite).
  annotationsCitables() {
    const dossiers = [this.dossierA, this.settings.dossierNotesLecture]
      .filter(Boolean).map((d) => String(d).replace(/\/+$/, '') + '/');
    const out = [];
    for (const f of this.app.vault.getMarkdownFiles()) {
      if (!dossiers.some((d) => f.path.startsWith(d))) continue;
      const fm = (this.app.metadataCache.getFileCache(f) || {}).frontmatter || {};
      const alias = [].concat(fm.aliases || fm.alias || [])[0];
      let libelle = '';
      try { libelle = this.libelleCitation(f.basename) || ''; } catch (e) { libelle = ''; }
      out.push({ cle: f.basename, titre: String(alias || f.basename), libelle,
        recent: (f.stat && f.stat.mtime) || 0 });
    }
    return out.sort((a, b) => b.recent - a.recent);
  }

  attacherAnnotationParagraphe(cm, lineNumber, cles, insertOffset) {
    cles = (Array.isArray(cles) ? cles : [cles]).filter(Boolean);
    if (!cles.length) return false;
    return this.attacherCitation(cm, lineNumber, cles, insertOffset);
  }

  // Retire dynamiquement les définitions de notes de bas de page orphelines
  // (appel disparu) gérées par le plugin. Déclenché, avec anti-rebond, à
  // chaque modification de l'éditeur.
  nettoyageNotesOrphelines(editor) {
    if (!this.settings.nettoyerNotesOrphelines) return;
    if (!editor || !editor.cm) return;
    const cm = editor.cm;
    const docStr = cm.state.doc.toString();
    const ranges = rangesNotesOrphelines(docStr, this.settings.titreSectionNotes || '');
    if (!ranges.length) return;
    cm.dispatch({ changes: ranges.map((r) => ({ from: r.from, to: r.to })) });
  }

  /* ------------------------------ Événements DnD ------------------------- */

  // ── modes de dépôt d'une citation ──
  //  Les modes du registre MODES_DEPOT_CITATION que gardent les réglages :
  //  « (Auteur, année) », de départ sur un paragraphe ; « Auteur (année) »,
  //  pour parler d'un auteur à la troisième personne, de départ sur une
  //  ligne vide ; « Citation », le texte cité de l'annotation suivi de sa
  //  référence. Chaque appui sur la touche réglée (Maj par défaut), pendant
  //  le glisser, passe au mode suivant. Le clavier se tait pendant un
  //  glisser, mais chaque « dragover » porte l'état des touches : on guette
  //  le passage de la touche relâchée à la touche enfoncée. Une étiquette
  //  suit le curseur et montre le mode en cours ; hors parenthèse, une barre
  //  marque le point exact d'insertion, à la place du surlignage de la phrase.

  reinitialiserStyleGlisser() {
    this._pressionsGlisser = 0;
    this._majGlisser = false;
    this._glisserCitable = null;
    this._conceptsGlisses = null;
    this.retirerReperesStyle();
  }

  // La touche réglée (Maj par défaut). Seules les touches de modification
  // accompagnent un glisser : une lettre n'y parviendrait jamais.
  static toucheStyleGlisser(cle, mac) {
    const surMac = mac !== undefined ? mac : !!(obsidian.Platform && obsidian.Platform.isMacOS);
    return ({
      shift: { prop: 'shiftKey', nom: 'Maj' },
      alt: { prop: 'altKey', nom: surMac ? 'Option' : 'Alt' },
      ctrl: { prop: 'ctrlKey', nom: 'Contrôle' },
      meta: { prop: 'metaKey', nom: surMac ? 'Commande' : 'Windows' },
    })[cle] || { prop: 'shiftKey', nom: 'Maj' };
  }

  suivreMajGlisser(e) {
    const maj = !!(e && e[Ariane.toucheStyleGlisser(this.settings.dropToucheStyle).prop]);
    if (maj && !this._majGlisser) {
      this._pressionsGlisser = (this._pressionsGlisser || 0) + 1;
    }
    this._majGlisser = maj;
  }

  // Le glisser porte-t-il une note citable ? Établi une fois par glisser :
  // sans cela, déplacer un mot dans l'éditeur ferait paraître l'étiquette.
  glisserCitable(e) {
    if (this._glisserCitable == null) {
      const dt = e && e.dataTransfer;
      const zotflow = !!(dt && Array.from(dt.types || []).includes(Ariane.MIME_ZOTFLOW));
      this._glisserCitable = !!((this.glisseDepuisPanier && this.panier && this.panier.length)
        || zotflow || this.glisserTexteExterne(e) || this.obtenirCleGlissee(e, true));
    }
    return this._glisserCitable;
  }

  // Un texte venu d'une autre application : peut-être un surlignage glissé
  // depuis Zotero. Son contenu ne se lit qu'au dépôt (le navigateur le tient
  // secret pendant le survol) : on le tient donc pour citable dès l'entrée,
  // pour que l'étiquette paraisse et que la touche change de mode. Au dépôt,
  // un texte qui n'est pas une citation de Zotero se pose comme d'habitude.
  // Un glisser né dans Obsidian émet un dragstart (_glisserInterne) ; des
  // fichiers glissés depuis le Finder ne sont pas des citations.
  glisserTexteExterne(e) {
    if (this._glisserInterne) return false;
    const types = Array.from((e && e.dataTransfer && e.dataTransfer.types) || []);
    return !types.includes('Files') && (types.includes('text/html') || types.includes('text/plain'));
  }

  // Les modes de dépôt proposés, d'après les réglages. `sansCitation` : pour
  // une cellule de tableau, qui ne reçoit pas de citation textuelle.
  modesGlisser(sansCitation) {
    const modes = modesDepotRetenus(this.settings && this.settings.dropModes);
    const out = sansCitation ? modes.filter((m) => m !== 'citation') : modes;
    return out.length ? out : ['parenthese'];
  }

  // Le mode du dépôt : « (Auteur, année) » au départ sur un paragraphe,
  // « Auteur (année) » sur une ligne vide, où l'on commence une phrase ;
  // chaque appui sur la touche réglée passe au mode suivant.
  styleGlisser(e, ligneVide, sansCitation) {
    if (!this.glisserCitable(e)) return 'parenthese';
    return modeDepotCourant(this.modesGlisser(sansCitation), ligneVide ? 'narratif' : 'parenthese',
      this._pressionsGlisser || 0);
  }

  // La cellule de tableau sous le pointeur, dans l'éditeur : { cm, td, ligne
  // (ligne source), colonne, vide }, ou null. Le tableau est dessiné d'un
  // bloc : on remonte du rendu (rangée, colonne) à sa ligne source.
  celluleSousPoint(e) {
    const cible = e && e.target;
    if (!cible || typeof cible.closest !== 'function') return null;
    const td = cible.closest('.cm-table-widget td, .cm-table-widget th');
    const widget = td && td.closest('.cm-table-widget');
    const table = td && td.closest('table');
    if (!widget || !table) return null;
    let cm = null;
    for (const f of this.app.workspace.getLeavesOfType('markdown')) {
      const c = f.view && f.view.editor && f.view.editor.cm;
      if (c && c.dom && c.dom.contains(widget)) { cm = c; break; }
    }
    if (!cm) return null;
    let pos = null;
    try { pos = cm.posAtDOM(widget); } catch (err) { return null; }
    const doc = cm.state.doc;
    let n = doc.lineAt(pos).number;
    for (let k = 0; k < 3 && n < doc.lines && !doc.line(n).text.includes('|'); k++) n++;
    const rangee = Array.from(table.rows).indexOf(td.parentElement);
    const nl = n + ligneDeRangee(rangee);
    if (rangee < 0 || nl > doc.lines) return null;
    const ligne = doc.line(nl);
    const colonne = td.cellIndex;
    const c = cellulesDeLigne(ligne.text)[colonne];
    if (!c) return null;
    return { cm, td, ligne, colonne, vide: ligne.text.slice(c.debut, c.fin).trim() === '' };
  }

  // Une ligne vide où l'on peut déposer : hors entête, bloc de code et zone
  // des notes de bas de page.
  ligneVideDeposable(doc, n) {
    if (n < 1 || n > doc.lines || doc.line(n).text.trim() !== '') return false;
    let k = 1, fence = false;
    if (doc.line(1).text.trim() === '---') {
      for (k = 2; k <= doc.lines && doc.line(k).text.trim() !== '---'; k++) { /* entête */ }
      if (n <= k) return false;
      k += 1;
    }
    for (; k < n; k++) {
      const t = doc.line(k).text;
      if (/^\s*(`{3,}|~{3,})/.test(t)) fence = !fence;
      if (/^\s*\[\^[^\]]+\]:/.test(t)) return false;
    }
    return !fence;
  }

  // L'étiquette qui suit le curseur : les modes proposés, celui en cours
  // en relief. `modes` : la liste montrée (sans citation sur un tableau).
  montrerStyleGlisser(doc, e, mode, modes) {
    const liste = modes || this.modesGlisser();
    let b = this._etiquetteStyle;
    if (!b || b.ownerDocument !== doc || b._modes !== liste.join()) {
      if (b) b.remove();
      b = this._etiquetteStyle = doc.body.createDiv({ cls: 'zfa-drop-style' });
      b._choix = {};
      if (liste.length > 1) {
        for (const id of liste) {
          const m = MODES_DEPOT_CITATION.find((x) => x.id === id);
          b._choix[id] = b.createSpan({ cls: 'zfa-drop-style-choix', text: tr(m ? m.nom : id) });
        }
        b.createSpan({ cls: 'zfa-drop-style-aide',
          text: tr(Ariane.toucheStyleGlisser(this.settings.dropToucheStyle).nom) + tr(' : changer') });
      } else {
        const m = MODES_DEPOT_CITATION.find((x) => x.id === liste[0]);
        b._choix[liste[0]] = b.createSpan({ cls: 'zfa-drop-style-choix', text: tr(m ? m.nom : liste[0]) });
      }
      b._modes = liste.join();
      b._largeur = 0;
    }
    for (const [id, el] of Object.entries(b._choix)) el.toggleClass('est-actif', id === mode);
    if (!b._largeur) b._largeur = b.offsetWidth || 220;
    const win = doc.defaultView || window;
    b.style.left = Math.max(4, Math.min(e.clientX + 16, win.innerWidth - b._largeur - 8)) + 'px';
    b.style.top = (e.clientY + 20) + 'px';
  }

  montrerCurseurNarratif(doc, cm, pos) {
    const ligne = cm.state.doc.lineAt(pos);
    const off = ligne.from + insertionNarrative(ligne.text, pos - ligne.from, []).off;
    let c = null;
    try { c = cm.coordsAtPos(off); } catch (err) { c = null; }
    let el = this._curseurNarratif;
    if (!c) { if (el) el.classList.add('zfa-cache'); return; }
    if (!el || el.ownerDocument !== doc) {
      if (el) el.remove();
      el = this._curseurNarratif = doc.body.createDiv({ cls: 'zfa-drop-curseur' });
    }
    el.classList.remove('zfa-cache');
    el.style.left = (c.left - 1) + 'px';
    el.style.top = c.top + 'px';
    el.style.height = Math.max(12, c.bottom - c.top) + 'px';
  }

  retirerReperesStyle() {
    if (this._etiquetteStyle) { this._etiquetteStyle.remove(); this._etiquetteStyle = null; }
    if (this._curseurNarratif) { this._curseurNarratif.remove(); this._curseurNarratif = null; }
    if (this._etiquetteConcept) { this._etiquetteConcept.remove(); this._etiquetteConcept = null; }
  }

  surDragOverParagraphe(e) {
    if (!this.settings.dropSurParagraphe) return;
    this.suivreMajGlisser(e);
    const doc = this.docDeEvenement(e);
    const concepts = this.conceptsGlisses(e);
    if (concepts.length) { this.survolConcepts(e, doc, concepts); return; }
    // Une cellule de tableau : elle s'encadre, l'étiquette dit le style.
    const cel = this.glisserCitable(e) ? this.celluleSousPoint(e) : null;
    if (cel) {
      e.preventDefault();
      if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy';
      this.effacerSurlignagePhrase();
      if (this.zoneDrop) { this.zoneDrop.classList.remove('zfa-drop-cible'); this.zoneDrop = null; }
      if (this._curseurNarratif) this._curseurNarratif.classList.add('zfa-cache');
      if (this._celluleCible !== cel.td) {
        if (this._celluleCible) this._celluleCible.classList.remove('zfa-drop-cible-cellule');
        cel.td.classList.add('zfa-drop-cible-cellule');
        this._celluleCible = cel.td;
      }
      this.montrerStyleGlisser(doc, e, this.styleGlisser(e, cel.vide, true), this.modesGlisser(true));
      return;
    }
    if (this._celluleCible) { this._celluleCible.classList.remove('zfa-drop-cible-cellule'); this._celluleCible = null; }
    const cm = this.cmSousPoint(e, doc);
    if (!cm) { this.nettoyerZoneDrop(); return; }
    const pos = cm.posAtCoords({ x: e.clientX, y: e.clientY });
    const nLigne = pos == null ? 0 : cm.state.doc.lineAt(pos).number;
    const vide = pos != null && this.glisserCitable(e) && this.ligneVideDeposable(cm.state.doc, nLigne);
    if (pos == null || (!vide && !this.ligneEstParagraphe(cm.state.doc, nLigne))) {
      this.nettoyerZoneDrop();
      return;
    }
    e.preventDefault();
    if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy';
    if (this.glisserCitable(e)) {
      const mode = this.styleGlisser(e, vide);
      this.montrerStyleGlisser(doc, e, mode);
      // « Auteur (année) » et « Citation » : au point exact du dépôt.
      if (mode !== 'parenthese') {
        this.effacerSurlignagePhrase();
        if (this.zoneDrop) { this.zoneDrop.classList.remove('zfa-drop-cible'); this.zoneDrop = null; }
        this.montrerCurseurNarratif(doc, cm, pos);
        return;
      }
      if (vide) {
        // « (Auteur, année) » sur une ligne vide : au début de la ligne.
        this.effacerSurlignagePhrase();
        if (this.zoneDrop) { this.zoneDrop.classList.remove('zfa-drop-cible'); this.zoneDrop = null; }
        this.montrerCurseurNarratif(doc, cm, pos);
        return;
      }
      if (this._curseurNarratif) this._curseurNarratif.classList.add('zfa-cache');
    }
    // Sur le texte -> mode phrase ; dans la marge gauche du paragraphe -> mode paragraphe.
    if (this.modeDrop(e, doc) === 'phrase' && this.effetPhrase) {
      this.surlignerPhrase(cm, pos);
      return;
    }
    this.effacerSurlignagePhrase();
    const ligneDom = this.ligneDomPour(cm, cm.state.doc.lineAt(pos).from);
    if (ligneDom && ligneDom !== this.zoneDrop) {
      if (this.zoneDrop) this.zoneDrop.classList.remove('zfa-drop-cible');
      ligneDom.classList.add('zfa-drop-cible');
      this.zoneDrop = ligneDom;
    }
  }

  // Détermine le mode de dépôt selon la position du survol : sur le texte
  // (au-dessus d'une .cm-line) -> « phrase » ; dans la marge gauche -> « paragraphe ».
  modeDrop(e, doc) {
    const el = (e.target && e.target.nodeType === 1)
      ? e.target : doc.elementFromPoint(e.clientX, e.clientY);
    const surTexte = el && el.closest && el.closest('.cm-line');
    return surTexte ? 'phrase' : 'paragraphe';
  }

  // Retrouve l'élément .cm-line correspondant à une position, même quand le
  // survol a lieu dans la marge (hors de tout .cm-line sous le curseur).
  ligneDomPour(cm, pos) {
    try {
      const d = cm.domAtPos(pos);
      let n = d && d.node;
      if (n && n.nodeType === 3) n = n.parentElement;
      return n && n.closest ? n.closest('.cm-line') : null;
    } catch (e) {
      return null;
    }
  }

  // Surligne, via une décoration CodeMirror, la phrase visée sous le point de dépôt.
  surlignerPhrase(cm, pos) {
    const ligne = cm.state.doc.lineAt(pos);
    const localOff = pos - ligne.from;
    const from = ligne.from + debutPhrase(ligne.text, localOff);
    const to = ligne.from + finDePhrase(ligne.text, localOff);
    // Retire un éventuel surlignage de paragraphe hérité.
    if (this.zoneDrop) { this.zoneDrop.classList.remove('zfa-drop-cible'); this.zoneDrop = null; }
    if (to <= from) { this.effacerSurlignagePhrase(); return; }
    if (this.cmPhrase && this.cmPhrase !== cm) this.effacerSurlignagePhrase();
    if (this.cmPhrase === cm && this.phraseRange && this.phraseRange.from === from && this.phraseRange.to === to) return;
    this.cmPhrase = cm;
    this.phraseRange = { from, to };
    try { cm.dispatch({ effects: this.effetPhrase.of({ from, to }) }); } catch (e) { /* silencieux */ }
  }

  effacerSurlignagePhrase() {
    if (this.cmPhrase && this.effetPhrase) {
      try { this.cmPhrase.dispatch({ effects: this.effetPhrase.of(null) }); } catch (e) { /* silencieux */ }
    }
    this.cmPhrase = null;
    this.phraseRange = null;
  }

  // Un lien glissé depuis un panneau tiers (le chat de Claudian) arrive sur
  // un canevas comme une adresse « app://obsidian.md/… » : le canevas en
  // faisait une carte de texte. On y pose la note elle-même. Un glisser
  // interne d'Obsidian (explorateur, lien d'une note) reste à Obsidian, qui
  // sait faire. Rend vrai si le dépôt est pris en charge.
  surDropCanevas(e) {
    const cible = e && e.target;
    if (!cible || typeof cible.closest !== 'function' || !cible.closest('.canvas-wrapper')) return false;
    if (this.app.dragManager && this.app.dragManager.draggable) return false;
    const feuille = this.app.workspace.getLeavesOfType('canvas').find((l) => {
      const w = l.view && l.view.canvas && l.view.canvas.wrapperEl;
      return w && w.contains(cible);
    });
    const canvas = feuille && feuille.view.canvas;
    if (!canvas || typeof canvas.createFileNode !== 'function' || typeof canvas.posFromEvt !== 'function') return false;
    const depuis = (feuille.view.file && feuille.view.file.path) || '';
    const charges = [this._sourceGlissee];
    const dt = e.dataTransfer;
    for (const fmt of ['text/plain', 'text/uri-list']) {
      try { if (dt) charges.push(dt.getData(fmt)); } catch (err) { /* format absent */ }
    }
    let fichier = null;
    const zf = this.chargeDeposeeZotflow(e) || this.chargeDeposeeZotero(e);
    if (zf && !zf.annotations.length) fichier = this.sourceDeZotflow(zf, '');
    // Un surlignage glissé (lecteur de ZotFlow ou Zotero) : sa note d'annotation.
    if (zf && zf.annotations.length) fichier = this.indexAnnotationsParCle().get(zf.annotations[0].id) || null;
    for (const c of fichier ? [] : charges) {
      const cle = this.cleDepuisCharge(c);
      if (!cle || /^[a-z]+:\/\//i.test(cle)) continue;
      const f = this.app.metadataCache.getFirstLinkpathDest(cle, depuis);
      if (f instanceof obsidian.TFile) { fichier = f; break; }
    }
    if (!fichier) return false;
    e.preventDefault();
    e.stopPropagation();
    if (e.stopImmediatePropagation) e.stopImmediatePropagation();
    try {
      canvas.createFileNode({ pos: canvas.posFromEvt(e), file: fichier, save: true, focus: true });
      if (canvas.wrapperEl) canvas.wrapperEl.focus();
    } catch (err) {
      console.warn('[Ariane] dépôt sur le canevas :', err);
    }
    this._sourceGlissee = '';
    return true;
  }

  surDropParagraphe(e) {
    if (!this.settings.dropSurParagraphe) return;
    const doc = this.docDeEvenement(e);
    const concepts = this.conceptsGlisses(e);
    if (concepts.length) { this.deposerConcepts(e, doc, concepts); return; }
    // Une cellule de tableau, que l'éditeur dessine d'un bloc.
    const cel = this.celluleSousPoint(e);
    const cm = cel ? cel.cm : this.cmSousPoint(e, doc);
    if (!cm) { this.nettoyerZoneDrop(); return; }
    const pos = cel ? cel.ligne.from : cm.posAtCoords({ x: e.clientX, y: e.clientY });
    if (pos == null) { this.nettoyerZoneDrop(); return; }
    const n = cm.state.doc.lineAt(pos).number;
    // Surlignage glissé depuis l'application Zotero : son texte ne se lit
    // qu'au dépôt, le survol ne l'a donc pas compté comme citable.
    const zotero = this.chargeDeposeeZotflow(e) ? null : this.chargeDeposeeZotero(e);
    if (zotero) this._glisserCitable = true;
    const vide = cel ? cel.vide : (this.glisserCitable(e) && this.ligneVideDeposable(cm.state.doc, n));
    if (!cel && !vide && !this.ligneEstParagraphe(cm.state.doc, n)) {
      // Glisser venu d'une autre application : aucun dragend ne remettra l'état à zéro.
      if (zotero) this._glisserCitable = null;
      this.nettoyerZoneDrop();
      return;
    }
    // Annotations glissées depuis le lecteur de ZotFlow ou depuis Zotero,
    // dépôt groupé depuis le panier flottant, sinon note unique glissée.
    const zotflow = this.chargeDeposeeZotflow(e) || zotero;
    let cles = null;
    if (!zotflow) {
      if (this.glisseDepuisPanier && this.panier && this.panier.length) {
        cles = this.panier.slice();
      } else {
        const cle = this.obtenirCleGlissee(e);
        if (!cle) { this.nettoyerZoneDrop(); return; }
        cles = [cle];
      }
    }
    e.preventDefault();
    e.stopPropagation();
    if (e.stopImmediatePropagation) e.stopImmediatePropagation();
    // Tout ce qui dépend du geste se relève maintenant : la citation peut
    // n'être posée qu'après une atomisation.
    const ctx = { cm, pos, vide, style: this.styleGlisser(e, vide, !!cel), phrase: this.modeDrop(e, doc) === 'phrase',
      cellule: cel ? { ligne: cel.ligne.number, colonne: cel.colonne } : null };
    this.reinitialiserStyleGlisser();
    this.nettoyerZoneDrop();
    if (!zotflow) { this.poserCitations(ctx, cles); return; }
    let texte = '';
    try { texte = e.dataTransfer.getData('text/plain') || ''; } catch (err) { texte = ''; }
    this.clesDepuisZotflow(zotflow, texte).then((liste) => {
      if (liste.length) this.poserCitations(ctx, liste);
      else new obsidian.Notice(zotflow.annotations.length
        ? tr('Annotation introuvable dans le coffre, même après atomisation de sa source.')
        : tr('Cette source n’a pas encore de note dans le coffre : ZotFlow la crée à l’ouverture de la fiche.'));
    }).catch((err) => console.warn('[Ariane] dépôt depuis le lecteur ZotFlow :', err));
  }

  // Pose les citations d'un dépôt. `cles` : noms de notes, ou { cle, page }
  // pour une source citée à une page (annotation encore sans note).
  poserCitations(ctx, cles) {
    const cm = ctx.cm;
    const sep = this.settings.separateurCitation || ' ; ';
    const doc = cm.state.doc;
    const pos = Math.min(ctx.pos, doc.length);
    const ligne = doc.lineAt(pos);
    const lien = (c, narratif) => {
      const lib = this.libelleDeCitation(c);
      return '[[' + (typeof c === 'string' ? c : c.cle) + '|' + (narratif ? narratifDepuisLibelle(lib) : lib) + ']]';
    };
    // Dans une cellule de tableau : en fin de contenu, barre des liens échappée.
    if (ctx.cellule) {
      if (ctx.cellule.ligne > doc.lines) return;
      const l = doc.line(ctx.cellule.ligne);
      const c = cellulesDeLigne(l.text)[ctx.cellule.colonne];
      if (!c) return;
      const narratif = ctx.style === 'narratif';
      const r = insertionCellule(l.text, c, cles.map((x) => lien(x, narratif)), narratif, sep);
      cm.dispatch({ changes: { from: l.from + r.off, insert: r.insert } });
      this.fusionnerCitationsEditeur(cm);
      return;
    }
    // Le texte cité de chaque annotation, suivi de sa référence.
    if (ctx.style === 'citation') {
      this.poserCitationsTextuelles(ctx, cles, lien)
        .catch((err) => console.warn('[Ariane] dépôt d’une citation textuelle :', err));
      return;
    }
    // Style narratif : « Auteur (année) » au point exact du dépôt.
    if (ctx.style === 'narratif') {
      const r = insertionNarrative(ligne.text, pos - ligne.from, cles.map((c) => lien(c, true)), sep);
      const fin = ligne.from + r.off + r.insert.length;
      // Le curseur après l'espace : la phrase se poursuit aussitôt.
      cm.dispatch({ changes: { from: ligne.from + r.off, insert: r.insert }, selection: { anchor: fin } });
      try { cm.focus(); } catch (err) { /* éditeur fermé */ }
      return;
    }
    // Ligne vide, style inversé : « (Auteur, année) » posé sur la ligne.
    if (ctx.vide) {
      // Pas composerCitation : il rejoindrait le groupe qui clôt le paragraphe
      // précédent, par-dessus la ligne vide.
      const insert = '(' + cles.map((c) => lien(c, false)).join(sep) + ') ';
      cm.dispatch({ changes: { from: ligne.from, insert }, selection: { anchor: ligne.from + insert.length } });
      this.fusionnerCitationsEditeur(cm);
      try { cm.focus(); } catch (err) { /* éditeur fermé */ }
      return;
    }
    // Dépôt sur le texte -> fin de la phrase visée ; dans la marge -> paragraphe.
    const insertOffset = ctx.phrase ? ligne.from + finDePhraseAvantPonct(ligne.text, pos - ligne.from) : undefined;
    this.attacherAnnotationParagraphe(cm, ligne.number, cles, insertOffset);
  }

  // Le mode « Citation » : le texte cité de chaque annotation (son encadré
  // « quote »), suivi de sa référence. Sur une phrase, « texte » (Auteur,
  // année, p. X) au point du dépôt ; sur une ligne vide, un bloc de citation.
  // Aucune annotation n'a de texte cité : la référence seule, entre
  // parenthèses, comme au mode ordinaire.
  async poserCitationsTextuelles(ctx, cles, lien) {
    const entrees = [];
    for (const c of cles) {
      let texte = '';
      // Une note que l'atomisation vient de créer peut manquer encore au
      // cache des liens : on la cherche alors par son nom.
      const f = typeof c === 'string'
        ? (this.app.metadataCache.getFirstLinkpathDest(c, '')
          || this.app.vault.getMarkdownFiles().find((x) => x.basename === c) || null)
        : null;
      if (f instanceof obsidian.TFile) {
        try { texte = texteCitationAnnotation(await this.app.vault.cachedRead(f)); } catch (err) { texte = ''; }
      }
      entrees.push({ texte, lien: lien(c, false) });
    }
    if (!entrees.some((x) => x.texte)) {
      new obsidian.Notice(tr('Aucun texte cité dans cette annotation : seule la référence est posée.'));
      this.poserCitations(Object.assign({}, ctx, { style: 'parenthese' }), cles);
      return;
    }
    const cm = ctx.cm;
    const doc = cm.state.doc;
    const ligne = doc.lineAt(Math.min(ctx.pos, doc.length));
    if (ctx.vide && ligne.text.trim() === '') {
      const avant = ligne.number > 1 ? doc.line(ligne.number - 1).text : '';
      const apres = ligne.number < doc.lines ? doc.line(ligne.number + 1).text : '';
      const insert = blocCitations(entrees, avant, apres);
      const fin = ligne.from + insert.length - (apres.trim() ? 1 : 0);
      cm.dispatch({ changes: { from: ligne.from, to: ligne.to, insert }, selection: { anchor: fin } });
    } else {
      const pos = Math.min(ctx.pos, doc.length);
      const r = insertionNarrative(ligne.text, pos - ligne.from,
        entrees.map((x) => citationEnLigne(x.texte, x.lien)), this.settings.separateurCitation || ' ; ');
      cm.dispatch({ changes: { from: ligne.from + r.off, insert: r.insert },
        selection: { anchor: ligne.from + r.off + r.insert.length } });
    }
    try { cm.focus(); } catch (err) { /* éditeur fermé */ }
  }

  // Le libellé d'une citation : celui de la note, ou, pour une source citée
  // à une page, « Auteur, année, p. X ».
  libelleDeCitation(c) {
    if (typeof c === 'string') return this.libelleCitation(c);
    return this.formatCitation(this.auteursDepuisReference('[[' + c.cle + ']]', ''), c.page || '', c.cle) || c.cle;
  }

  // ── glisser une note conceptuelle ──
  //  Un concept n'est pas une citation : il se pose au point exact du dépôt,
  //  sous son alias et sans majuscule (debutDePhrase, libelleConcept), lié à
  //  sa note, comme un mot de la phrase. Ni parenthèses ni touche de style.

  // Les notes conceptuelles du glisser, établies une fois par glisser ; vide
  // dès qu'une note glissée n'en est pas une (elle reste une citation).
  conceptsGlisses(e) {
    if (this._conceptsGlisses == null) {
      const dossier = String(this.settings.dossierNotesConceptuelles || '').replace(/\/+$/, '');
      let out = [];
      if (dossier && !(this.glisseDepuisPanier && this.panier && this.panier.length)) {
        const fichiers = this.notesGlissees(e)
          .map((n) => this.app.metadataCache.getFirstLinkpathDest(n, '')).filter(Boolean);
        if (fichiers.length && fichiers.every((f) => f.path.startsWith(dossier + '/'))) out = fichiers;
      }
      this._conceptsGlisses = out;
    }
    return this._conceptsGlisses;
  }

  // L'alias d'une note conceptuelle ; à défaut, son nom (sauf `strict`).
  aliasConcept(f, strict) {
    const fm = (this.app.metadataCache.getFileCache(f) || {}).frontmatter || {};
    const al = Array.isArray(fm.aliases) ? fm.aliases[0] : fm.aliases;
    return String(al || (strict ? '' : f.basename));
  }

  // Un concept se pose sur toute ligne de texte, puce indentée ou titre
  // compris : seuls l'entête et les blocs de code le refusent.
  ligneAccepteConcept(doc, n) {
    if (n < 1 || n > doc.lines) return false;
    let k = 1, fence = false;
    if (doc.line(1).text.trim() === '---') {
      for (k = 2; k <= doc.lines && doc.line(k).text.trim() !== '---'; k++) { /* entête */ }
      if (n <= k) return false;
      k += 1;
    }
    for (; k < n; k++) if (/^\s*(`{3,}|~{3,})/.test(doc.line(k).text)) fence = !fence;
    return !fence && !/^\s*(`{3,}|~{3,})/.test(doc.line(n).text);
  }

  // ── liens vers les notes conceptuelles, dans tout le coffre ──
  //  Les liens posés avant le glisser (« [[NC-…]] » nu, « [[NC-…|Phénomène]] »)
  //  prennent le même format : l'alias, sans majuscule en cours de phrase.

  // Les notes à reprendre : [{ fichier, changements }], sans rien écrire.
  async liensConceptsAUniformiser() {
    const dossier = String(this.settings.dossierNotesConceptuelles || '').replace(/\/+$/, '');
    if (!dossier) return [];
    const out = [];
    for (const f of this.app.vault.getMarkdownFiles()) {
      // Sans lien, rien à lire.
      if (!((this.app.metadataCache.getFileCache(f) || {}).links || []).length) continue;
      const r = uniformiserLiensConcepts(await this.app.vault.cachedRead(f), this._aliasDeCible(f.path, dossier));
      if (r.changements.length) out.push({ fichier: f, changements: r.changements });
    }
    return out;
  }

  _aliasDeCible(depuis, dossier) {
    return (cible) => {
      const f = this.app.metadataCache.getFirstLinkpathDest(cible, depuis);
      return f && f.path.startsWith(dossier + '/') ? this.aliasConcept(f, true) : '';
    };
  }

  async uniformiserLiensConcepts(fichiers) {
    const dossier = String(this.settings.dossierNotesConceptuelles || '').replace(/\/+$/, '');
    let n = 0;
    for (const f of fichiers) {
      await this.app.vault.process(f, (t) => {
        const r = uniformiserLiensConcepts(t, this._aliasDeCible(f.path, dossier));
        n += r.changements.length;
        return r.texte;
      });
    }
    return n;
  }

  async revoirLiensConcepts() {
    if (!this.settings.dossierNotesConceptuelles) {
      new obsidian.Notice(tr('Aucun dossier de notes conceptuelles n’est réglé.'));
      return;
    }
    const l = await this.liensConceptsAUniformiser();
    if (!l.length) { new obsidian.Notice(tr('Tous les liens vers les notes conceptuelles sont déjà au format.')); return; }
    new ModaleLiensConcepts(this.app, this, l).open();
  }

  // Le point visé : { cm, pos, cel } sur une cellule, un paragraphe ou une
  // ligne vide, sinon null.
  cibleConcept(e, doc) {
    const cel = this.celluleSousPoint(e);
    if (cel) return { cm: cel.cm, pos: cel.ligne.from, cel };
    const cm = this.cmSousPoint(e, doc);
    const pos = cm ? cm.posAtCoords({ x: e.clientX, y: e.clientY }) : null;
    if (pos == null) return null;
    if (!this.ligneAccepteConcept(cm.state.doc, cm.state.doc.lineAt(pos).number)) return null;
    return { cm, pos, cel: null };
  }

  survolConcepts(e, doc, concepts) {
    const c = this.cibleConcept(e, doc);
    if (!c) { this.nettoyerZoneDrop(); return; }
    e.preventDefault();
    if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy';
    this.effacerSurlignagePhrase();
    if (this.zoneDrop) { this.zoneDrop.classList.remove('zfa-drop-cible'); this.zoneDrop = null; }
    if (c.cel) {
      if (this._curseurNarratif) this._curseurNarratif.classList.add('zfa-cache');
      if (this._celluleCible !== c.cel.td) {
        if (this._celluleCible) this._celluleCible.classList.remove('zfa-drop-cible-cellule');
        c.cel.td.classList.add('zfa-drop-cible-cellule');
        this._celluleCible = c.cel.td;
      }
    } else {
      if (this._celluleCible) { this._celluleCible.classList.remove('zfa-drop-cible-cellule'); this._celluleCible = null; }
      this.montrerCurseurNarratif(doc, c.cm, c.pos);
    }
    // L'étiquette montre ce qui s'écrira : l'alias, tel qu'en cours de phrase.
    let b = this._etiquetteConcept;
    if (!b || b.ownerDocument !== doc) {
      if (b) b.remove();
      b = this._etiquetteConcept = doc.body.createDiv({ cls: 'zfa-drop-style zfa-drop-concept' });
      b.createSpan({ cls: 'zfa-drop-style-choix', text: concepts.map((f) => libelleConcept(this.aliasConcept(f), false)).join(', ') });
      b._largeur = 0;
    }
    if (!b._largeur) b._largeur = b.offsetWidth || 220;
    const win = doc.defaultView || window;
    b.style.left = Math.max(4, Math.min(e.clientX + 16, win.innerWidth - b._largeur - 8)) + 'px';
    b.style.top = (e.clientY + 20) + 'px';
  }

  deposerConcepts(e, doc, concepts) {
    const c = this.cibleConcept(e, doc);
    if (!c) { this.nettoyerZoneDrop(); return; }
    e.preventDefault();
    e.stopPropagation();
    if (e.stopImmediatePropagation) e.stopImmediatePropagation();
    this.reinitialiserStyleGlisser();
    this.nettoyerZoneDrop();
    const cm = c.cm;
    const etat = cm.state.doc;
    const lien = (f, maj) => '[[' + f.basename + '|' + libelleConcept(this.aliasConcept(f), maj) + ']]';
    if (c.cel) {
      const l = c.cel.ligne;
      const cellule = cellulesDeLigne(l.text)[c.cel.colonne];
      if (!cellule) return;
      const vide = !l.text.slice(cellule.debut, cellule.fin).trim();
      const r = insertionCellule(l.text, cellule, concepts.map((f, i) => lien(f, vide && i === 0)), true, ', ');
      cm.dispatch({ changes: { from: l.from + r.off, insert: r.insert } });
      return;
    }
    const ligne = etat.lineAt(Math.min(c.pos, etat.length));
    const off = c.pos - ligne.from;
    const maj = debutDePhrase(ligne.text.slice(0, insertionNarrative(ligne.text, off, []).off));
    const r = insertionNarrative(ligne.text, off, concepts.map((f, i) => lien(f, maj && i === 0)), ', ');
    const fin = ligne.from + r.off + r.insert.length;
    cm.dispatch({ changes: { from: ligne.from + r.off, insert: r.insert }, selection: { anchor: fin } });
    try { cm.focus(); } catch (err) { /* éditeur fermé */ }
  }

  // ── glisser depuis le lecteur de ZotFlow ──
  //  Le lecteur joint au glisser un paquet « application/zotflow-citation » :
  //  la clé de l'élément Zotero et, pour chaque annotation, sa clé et sa page.
  //  ZotFlow en tire sa propre citation, mais s'efface devant un dépôt déjà
  //  pris en charge : Ariane le prend donc, et cite la note d'annotation du
  //  coffre, comme pour un glisser depuis le coffre.

  static get MIME_ZOTFLOW() { return 'application/zotflow-citation'; }

  // Le paquet lu dans le texte d'un glisser : { key, annotations: [{ id,
  // page }] }, ou null. Glissée depuis l'arborescence « Zotero Library » de
  // ZotFlow, une source arrive sans annotation : la clé est alors celle de
  // sa fiche, et c'est la source elle-même qui est citée.
  static lireChargeZotflow(brut) {
    let o = null;
    try { o = JSON.parse(brut); } catch (e) { return null; }
    if (!o || o.type !== 'zotflow-citation' || typeof o.key !== 'string') return null;
    const annotations = (Array.isArray(o.annotations) ? o.annotations : [])
      .filter((a) => a && a.id)
      .map((a) => ({ id: String(a.id), page: a.pageLabel != null ? String(a.pageLabel) : '' }));
    return { key: o.key, annotations };
  }

  // ── glisser depuis l'application Zotero ──
  //  Un surlignage glissé depuis le lecteur de Zotero n'arrive qu'en texte :
  //  « « passage » ([Auteur, 2015, p. 18](zotero://select/…/items/ÉLÉMENT))
  //  ([pdf](zotero://open-pdf/…?page=2&annotation=CLÉ)) commentaire ». Le
  //  lien « pdf » porte la clé du surlignage, celle de sa note d'annotation :
  //  on en tire le même paquet que celui du lecteur de ZotFlow, et le dépôt
  //  ne garde que la citation, liée à cette note, avec les mêmes styles.

  // Le paquet lu dans le texte (Markdown, ou HTML) d'un glisser depuis
  // Zotero : { key, annotations: [{ id, page }] }, ou null.
  static lireChargeZotero(brut) {
    let s = String(brut || '');
    // HTML : les liens repris sous leur forme Markdown, entités décodées.
    if (/<a\b/i.test(s)) {
      s = s.replace(/<a\b[^>]*href="([^"]*)"[^>]*>([\s\S]*?)<\/a>/gi,
        (m, href, lib) => '[' + lib.replace(/<[^>]+>/g, '') + '](' + href + ')')
        .replace(/<[^>]+>/g, '').replace(/&amp;/g, '&');
    }
    const reAnno = /zotero:\/\/open-pdf\/(?:library|groups\/\d+)\/items\/[A-Z0-9]{8}\?[^)\s"'<>]*?\bannotation=([A-Z0-9]{8})/g;
    const reCitation = /\[([^[\]]*)\]\(zotero:\/\/select\/(?:library|groups\/\d+)\/items\/([A-Z0-9]{8})\)/g;
    const annotations = [];
    const vues = new Set();
    let key = '';
    let debut = 0;
    let m;
    while ((m = reAnno.exec(s)) !== null) {
      // La citation de CE surlignage : la dernière depuis le lien précédent.
      const avant = s.slice(debut, m.index);
      debut = m.index + m[0].length;
      let lib = '', cit;
      reCitation.lastIndex = 0;
      while ((cit = reCitation.exec(avant)) !== null) { lib = cit[1]; key = key || cit[2]; }
      if (vues.has(m[1])) continue;
      vues.add(m[1]);
      const p = lib.match(/\bpp?\.\s*([^\s,;)]+)\s*$/);
      annotations.push({ id: m[1], page: p ? p[1] : '' });
    }
    return annotations.length ? { key, annotations } : null;
  }

  // Avec le gabarit « {{citation}} » seul, le glisser ne porte plus le lien
  // « pdf » : la clé du surlignage est dans la citation HTML, où Annota
  // l'inscrit (data-citation, citationItems[].annotationKey). Sans elle
  // (citation ancienne, Annota absent), restent la fiche et la page, en HTML
  // ou en texte (« ([Power, 2010, p. 3](zotero://select/…/items/CLÉ)) »).
  // Rend { key, annotations: [{ id, page }], sansCle: [{ key, page }] } ou null.
  static lireCitationsZotero(brut) {
    const s = String(brut || '');
    const annotations = [];
    const sansCle = [];
    const vues = new Set();
    let key = '';
    for (const m of s.matchAll(/data-citation="([^"]*)"/g)) {
      let c = null;
      try { c = JSON.parse(decodeURIComponent(m[1].replace(/&quot;/g, '"').replace(/&amp;/g, '&'))); } catch (e) { continue; }
      for (const ci of (c && c.citationItems) || []) {
        const uri = String((ci.uris || [])[0] || '');
        const k = (uri.match(/\/items\/([A-Z0-9]{8})$/) || [])[1] || '';
        key = key || k;
        const page = ci.locator != null ? String(ci.locator).trim() : '';
        const a = String(ci.annotationKey || '');
        if (/^[A-Z0-9]{8}$/.test(a)) { if (!vues.has(a)) { vues.add(a); annotations.push({ id: a, page }); } }
        else sansCle.push({ key: k, page });
      }
    }
    if (!annotations.length && !sansCle.length) {
      for (const m of s.matchAll(/\[([^[\]]*)\]\(zotero:\/\/select\/(?:library|groups\/\d+)\/items\/([A-Z0-9]{8})\)/g)) {
        const p = m[1].match(/\bpp?\.\s*([^\s,;)]+)\s*$/);
        key = key || m[2];
        sansCle.push({ key: m[2], page: p ? p[1] : '' });
      }
    }
    return annotations.length || sansCle.length ? { key, annotations, sansCle } : null;
  }

  chargeDeposeeZotero(e) {
    const dt = e && e.dataTransfer;
    if (!dt) return null;
    const lire = (fmt) => { try { return dt.getData(fmt) || ''; } catch (err) { return ''; } };
    const html = lire('text/html');
    const texte = lire('text/plain');
    // 1. L'ancienne forme, lien « pdf » compris : la clé y est explicite.
    for (const brut of [texte, html]) {
      const charge = brut.includes('zotero://open-pdf') ? Ariane.lireChargeZotero(brut) : null;
      if (charge) return charge;
    }
    // 2. La citation seule : la clé d'Annota en HTML, sinon la fiche et la page.
    const enHtml = html.includes('data-citation') ? Ariane.lireCitationsZotero(html) : null;
    if (enHtml && enHtml.annotations.length) return enHtml;
    const enTexte = texte.includes('zotero://select') ? Ariane.lireCitationsZotero(texte) : null;
    return enHtml || enTexte;
  }

  // Lequel de ces surlignages ? Rend la note choisie, ou null (on citera
  // alors la source à la page).
  choisirAnnotation(notes, page) {
    const tries = notes.slice().sort((a, b) => this.titreLisibleFichier(a).localeCompare(this.titreLisibleFichier(b), 'fr'));
    return new ModaleChoixNote(this.app, tries,
      tr('Plusieurs surlignages page ') + page + tr(' : lequel citer ? (Échap : la source à la page)'),
      (f) => this.titreLisibleFichier(f)).choisir();
  }

  // Les notes d'annotation d'une source à une page donnée.
  annotationsALaPage(source, page) {
    const out = [];
    if (!source || !page) return out;
    for (const f of this.app.vault.getMarkdownFiles()) {
      if (!f.path.startsWith(this.dossierA + '/')) continue;
      const fm = (this.app.metadataCache.getFileCache(f) || {}).frontmatter || {};
      if (!fm['zotflow-anno-key'] || sansLien(fm['zotflow-source']) !== source.basename) continue;
      if (String(fm.page == null ? '' : fm.page).trim() === String(page).trim()) out.push(f);
    }
    return out;
  }

  chargeDeposeeZotflow(e) {
    const dt = e && e.dataTransfer;
    if (!dt || !Array.from(dt.types || []).includes(Ariane.MIME_ZOTFLOW)) return null;
    try { return Ariane.lireChargeZotflow(dt.getData(Ariane.MIME_ZOTFLOW)); } catch (err) { return null; }
  }

  // La note source des annotations glissées : celle que vise le texte joint
  // par le lecteur (« ![[source#^clé]] »), sinon celle de l'élément Zotero.
  sourceDeZotflow(charge, texte) {
    const m = String(texte || '').match(/!?\[\[([^\]#|]+)#\^/);
    if (m) {
      const f = this.app.metadataCache.getFirstLinkpathDest(m[1].trim(), '');
      if (f instanceof obsidian.TFile) return f;
    }
    // Sans clé d'élément, pas de recherche : une clé vide désignerait
    // n'importe quelle note.
    if (!charge.key) return null;
    return this.app.vault.getMarkdownFiles().find((f) => {
      const fm = (this.app.metadataCache.getFileCache(f) || {}).frontmatter || {};
      return String(fm['zotero-key'] || '') === charge.key && !!fm.citationKey;
    }) || null;
  }

  // Les citations à poser pour un paquet du lecteur. Une annotation sans note
  // fait atomiser sa source, aussitôt ; si ZotFlow ne l'y a pas encore
  // écrite, c'est la source qui est citée, à la page de l'annotation.
  async clesDepuisZotflow(charge, texte) {
    // Des citations sans clé de surlignage (gabarit « {{citation}} » sans
    // Annota, ou citation ancienne) : le surlignage de cette page, s'il est
    // le seul de la source ; sinon, la source à la page.
    if (!charge.annotations.length && charge.sansCle && charge.sansCle.length) {
      const out = [];
      const vues = new Set();
      for (const c of charge.sansCle) {
        const src = this.sourceDeZotflow({ key: c.key || charge.key, annotations: [] }, texte);
        if (!src) continue;
        const notes = this.annotationsALaPage(src, c.page);
        let choisie = notes.length === 1 ? notes[0] : null;
        // Plusieurs surlignages à cette page : Zotero n'a pas dit lequel, on
        // le demande, titres à l'appui.
        if (!choisie && notes.length > 1 && typeof this.choisirAnnotation === 'function') choisie = await this.choisirAnnotation(notes, c.page);
        const x = choisie ? choisie.basename : { cle: src.basename, page: c.page };
        const k = typeof x === 'string' ? x : x.cle + '|' + x.page;
        if (!vues.has(k)) { vues.add(k); out.push(x); }
      }
      return out;
    }
    // Une source entière (arborescence de ZotFlow) : sa note de référence.
    if (!charge.annotations.length) {
      const src = this.sourceDeZotflow(charge, texte);
      return src ? [src.basename] : [];
    }
    let index = this.indexAnnotationsParCle();
    const manquent = () => charge.annotations.filter((a) => !index.has(a.id));
    const source = manquent().length ? this.sourceDeZotflow(charge, texte) : null;
    if (source) {
      try { await this.atomiseSource(source); } catch (err) { console.warn('[Ariane] atomisation au dépôt :', err); }
      // La note créée doit encore être indexée avant de se laisser citer.
      for (let i = 0; i < 20 && manquent().length; i++) {
        await new Promise((r) => setTimeout(r, 150));
        index = this.indexAnnotationsParCle();
      }
    }
    const vues = new Set();
    const out = [];
    for (const a of charge.annotations) {
      const f = index.get(a.id);
      const c = f ? f.basename : (source ? { cle: source.basename, page: a.page } : null);
      const k = c && (typeof c === 'string' ? c : c.cle + '|' + c.page);
      if (!c || vues.has(k)) continue;
      vues.add(k);
      out.push(c);
    }
    return out;
  }

  nettoyerZoneDrop() {
    this.retirerReperesStyle();
    if (this._celluleCible) { this._celluleCible.classList.remove('zfa-drop-cible-cellule'); this._celluleCible = null; }
    if (this.zoneDrop) {
      this.zoneDrop.classList.remove('zfa-drop-cible');
      this.zoneDrop = null;
    }
    this.effacerSurlignagePhrase();
  }

  /* --------------------------- Panier flottant --------------------------- */

  basculerPanier() {
    if (this.panierEl) this.fermerPanier();
    else this.creerPanier();
  }

  fermerPanier() {
    if (this.panierEl) {
      this.panierEl.remove();
      this.panierEl = null;
      this.panierListe = null;
    }
  }

  creerPanier() {
    const el = document.createElement('div');
    el.className = 'zfa-panier';

    const header = el.createDiv({ cls: 'zfa-panier-header' });
    this.panierTitre = header.createSpan({ cls: 'zfa-panier-titre', text: tr("Panier de notes") });
    const fermer = header.createSpan({ cls: 'zfa-panier-fermer', text: tr('✕') });
    fermer.onclick = () => this.fermerPanier();

    this.panierListe = el.createDiv({ cls: 'zfa-panier-liste' });

    const pied = el.createDiv({ cls: 'zfa-panier-pied' });
    const poignee = pied.createDiv({ cls: 'zfa-panier-deposer', text: tr('⇱ Glisser sur un paragraphe') });
    poignee.setAttribute('draggable', 'true');
    poignee.addEventListener('dragstart', (e) => {
      this.glisseDepuisPanier = true;
      if (e.dataTransfer) {
        e.dataTransfer.setData('text/plain', 'zfa-panier');
        e.dataTransfer.effectAllowed = 'copy';
      }
    });
    poignee.addEventListener('dragend', () => { this.glisseDepuisPanier = false; });

    const btns = pied.createDiv({ cls: 'zfa-panier-boutons' });
    const bDep = btns.createEl('button', { cls: 'zfa-panier-btn', text: tr('Déposer sur le curseur') });
    bDep.onclick = () => this.deposerPanierSurCurseur();
    const bVide = btns.createEl('button', { cls: 'zfa-panier-btn', text: tr('Vider') });
    bVide.onclick = () => this.viderPanier();

    this.rendreDeplacable(el, header);

    // Recevoir des notes / tâches glissées dans le panier (une ou plusieurs).
    el.addEventListener('dragover', (e) => {
      e.preventDefault();
      if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy';
      if (!this.glisseDepuisPanier) el.classList.add('zfa-panier-survol');
    });
    el.addEventListener('dragleave', () => el.classList.remove('zfa-panier-survol'));
    el.addEventListener('drop', (e) => {
      el.classList.remove('zfa-panier-survol');
      if (this.glisseDepuisPanier) return; // ne pas s'auto-recevoir
      const noms = this.notesGlissees(e);
      if (noms.length) {
        e.preventDefault();
        e.stopPropagation();
        for (const n of noms) this.ajouterAuPanier(n);
      }
    });

    document.body.appendChild(el);
    this.panierEl = el;
    this.rendrePanier();
  }

  rendreDeplacable(el, handle) {
    let sx = 0, sy = 0, ox = 0, oy = 0, actif = false;
    const surMouvement = (e) => {
      if (!actif) return;
      el.style.left = (ox + e.clientX - sx) + 'px';
      el.style.top = (oy + e.clientY - sy) + 'px';
      el.classList.add('est-deplace');
    };
    const surRelache = () => {
      actif = false;
      document.removeEventListener('mousemove', surMouvement);
      document.removeEventListener('mouseup', surRelache);
    };
    handle.addEventListener('mousedown', (e) => {
      if (e.target && e.target.classList && e.target.classList.contains('zfa-panier-fermer')) return;
      const rect = el.getBoundingClientRect();
      ox = rect.left; oy = rect.top; sx = e.clientX; sy = e.clientY;
      el.style.left = rect.left + 'px';
      el.style.top = rect.top + 'px';
      el.classList.add('est-deplace');
      actif = true;
      document.addEventListener('mousemove', surMouvement);
      document.addEventListener('mouseup', surRelache);
      e.preventDefault();
    });
  }

  ajouterAuPanier(cle) {
    if (!this.panier.includes(cle)) this.panier.push(cle);
    this.rendrePanier();
  }

  retirerDuPanier(cle) {
    this.panier = this.panier.filter((c) => c !== cle);
    this.rendrePanier();
  }

  viderPanier() {
    this.panier = [];
    this.rendrePanier();
  }

  rendrePanier() {
    if (this.panierTitre) {
      this.panierTitre.textContent = tr("Panier de notes") + " (" + this.panier.length + ")";
    }
    if (!this.panierListe) return;
    this.panierListe.empty();
    if (!this.panier.length) {
      this.panierListe.createDiv({ cls: 'zfa-panier-vide', text: tr("Glissez des notes ici…") });
      return;
    }
    for (const cle of this.panier) {
      const item = this.panierListe.createDiv({ cls: 'zfa-panier-item' });
      const titre = this.titreAnnotationCiblee(cle, '') || cle;
      item.createSpan({ cls: 'zfa-panier-item-txt', text: titre });
      const x = item.createSpan({ cls: 'zfa-panier-item-x', text: tr('✕') });
      x.onclick = () => this.retirerDuPanier(cle);
    }
  }

  deposerPanierSurCurseur() {
    const view = this.app.workspace.getActiveViewOfType(obsidian.MarkdownView);
    if (!view || !view.editor || !view.editor.cm) {
      new obsidian.Notice(tr('Ouvrez une note en mode édition.'));
      return;
    }
    if (!this.panier.length) {
      new obsidian.Notice(tr('Le panier est vide.'));
      return;
    }
    const cm = view.editor.cm;
    const n = view.editor.getCursor().line + 1;
    if (!this.ligneEstParagraphe(cm.state.doc, n)) {
      new obsidian.Notice(tr('Placez le curseur dans un paragraphe.'));
      return;
    }
    this.attacherAnnotationParagraphe(cm, n, this.panier.slice());
    new obsidian.Notice(this.panier.length + ' annotation(s) déposée(s) en note de bas de page.');
  }

  /* ------------- Tag « orpheline » et nombre d'appels ------------------- */
  //  Ce que Base.base comptait par file.backlinks, au prix d'un gel de près
  //  d'une seconde à chaque frappe (Bases recherchait les rétroliens dans tout
  //  le coffre, pour chaque ligne) : Ariane le tient ici, en propriétés,
  //  après chaque mise à jour des liens. « appels » sur une annotation : les
  //  notes distinctes qui la citent ; « nb-annotations » sur une fiche
  //  source : ses annotations. Une propriété n'est écrite qu'à partir de 1, et
  //  une note n'est réécrite que si l'un de ses chiffres a changé.

  // L'étiquette orpheline et les deux comptes, en une seule écriture.
  // `voulu` : { orpheline?: bool, appels?: n, annotations?: n } ; une clé
  // absente laisse la propriété telle quelle, 0 la retire.
  async appliquerAppels(file, voulu) {
    const tag = this.settings.tagOrpheline || 'orphelin';
    this.marquerEcriture(file.path);
    await this.app.fileManager.processFrontMatter(file, (fm) => {
      if (voulu.orpheline !== undefined) {
        let tags = fm.tags;
        if (Array.isArray(tags)) { /* garder */ }
        else if (typeof tags === 'string' && tags.trim()) tags = [tags];
        else tags = [];
        tags = tags.filter((t) => String(t).replace(/^#/, '') !== tag);
        if (voulu.orpheline) tags.push(tag);
        if (tags.length) fm.tags = tags;
        else delete fm.tags;
      }
      for (const [cle, n] of [['appels', voulu.appels], ['nb-annotations', voulu.annotations]]) {
        if (n === undefined) continue;
        if (n > 0) fm[cle] = n;
        else delete fm[cle];
      }
    });
  }

  // Ce qu'une note doit porter, comparé à ce qu'elle porte : null si rien ne
  // change. Un réglage coupé veut l'étiquette ou le compte absents.
  _appelsVoulus(f, fm, comptes) {
    const s = this.settings;
    const compter = s.compterAppels !== false;
    const voulu = {};
    const chiffre = (v) => (Number(v) > 0 ? Number(v) : 0);
    if (fm['zotflow-anno-key'] !== undefined && f.path.startsWith(this.dossierA + '/')) {
      const n = comptes.appels.get(f.path) || 0;
      const tag = s.tagOrpheline || 'orphelin';
      const tg = fm.tags;
      const present = Array.isArray(tg) ? tg.some((t) => String(t).replace(/^#/, '') === tag)
        : typeof tg === 'string' && tg.replace(/^#/, '') === tag;
      const orpheline = !!s.marquerOrphelines && n === 0;
      if (orpheline !== present) voulu.orpheline = orpheline;
      const appels = compter ? n : 0;
      if (appels !== chiffre(fm.appels)) voulu.appels = appels;
    } else if (fm['zotero-key'] !== undefined && fm.citationKey !== undefined) {
      const n = compter ? comptes.annotations.get(f.path) || 0 : 0;
      if (n !== chiffre(fm['nb-annotations'])) voulu.annotations = n;
    } else {
      return null;
    }
    return Object.keys(voulu).length ? voulu : null;
  }

  // Après chaque mise à jour des liens : un passage sur l'index (quelques
  // millisecondes), des écritures pour les seules notes qui changent.
  // `force` : passer même les deux réglages coupés, pour retirer ce qu'ils
  // avaient posé.
  async synchroniserAppels(force) {
    const s = this.settings;
    if (!force && !s.marquerOrphelines && s.compterAppels === false) return;
    const mc = this.app.metadataCache;
    const prefixe = this.dossierA + '/';
    const estAnnotation = (chemin) => {
      if (!chemin.startsWith(prefixe)) return false;
      const fm = (mc.getCache(chemin) || {}).frontmatter;
      return !!fm && fm['zotflow-anno-key'] !== undefined;
    };
    const comptes = compterAppels(mc.resolvedLinks || {}, estAnnotation);
    for (const f of this.app.vault.getMarkdownFiles()) {
      const cache = mc.getFileCache(f);
      const fm = cache ? cache.frontmatter : null;
      if (!fm) continue;
      const voulu = this._appelsVoulus(f, fm, comptes);
      if (voulu) await this.appliquerAppels(f, voulu);
    }
  }

  //#endregion Ariane · panier d'annotations & dépôt paragraphe
};
