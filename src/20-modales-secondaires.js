//#region 20 · Modales secondaires
// ═══════════════════════════════════════════════════════════════════════════
//  20 · MODALES SECONDAIRES
//  Choix de liste, rapport de carte, texte, voisinage, styles de modèle,
//  fusion d'auteurs.
// ═══════════════════════════════════════════════════════════════════════════

// Sélecteur générique à filtre (relations, types, concepts).
class ChoixListeModal extends obsidian.FuzzySuggestModal {
  constructor(app, titre, items, onChoix) {
    super(app);
    this.items = items || [];
    this.onChoix = onChoix;
    this.setPlaceholder(titre);
  }
  getItems() { return this.items; }
  getItemText(it) { return it.nom; }
  onChooseItem(it) { if (this.onChoix) this.onChoix(it); }
}

// Avant l'export Word : y ajouter un PDF ? Rend 'word', 'pdf', ou null.
class ModaleExportWord extends obsidian.Modal {
  constructor(app, surChoix) {
    super(app);
    this.surChoix = surChoix;
    this.choix = null;
  }
  onOpen() {
    const { contentEl } = this;
    this.setTitle(tr('Exporter en Word'));
    contentEl.createEl('p', { text: tr('Ajouter aussi un PDF ? Il reprend votre modèle, avec des citations et une bibliographie définitives, sans lien avec Zotero.') });
    const pied = contentEl.createDiv({ cls: 'modal-button-container' });
    const bouton = (texte, valeur, cls) => {
      const b = pied.createEl('button', { text: texte, cls });
      b.addEventListener('click', () => { this.choix = valeur; this.close(); });
      return b;
    };
    bouton(tr('Annuler'), null);
    bouton(tr('Word seul'), 'word');
    bouton(tr('Word et PDF'), 'pdf', 'mod-cta').focus();
  }
  onClose() {
    this.contentEl.empty();
    this.surChoix(this.choix);
  }
}

// Le choix d'une annotation à citer (commande « Citer une annotation »).
// Le filtre porte sur le titre et sur « Auteur, année » à la fois.
class ModaleCiterAnnotation extends obsidian.FuzzySuggestModal {
  constructor(app, items, onChoix) {
    super(app);
    this.items = items || [];
    this.onChoix = onChoix;
    this.setPlaceholder(tr('Annotation à citer (titre, auteur, année)'));
  }
  getItems() { return this.items; }
  getItemText(it) { return it.titre + (it.libelle ? ' (' + it.libelle + ')' : ''); }
  onChooseItem(it) { if (this.onChoix) this.onChoix(it); }
}

// Rapport de conformité d'une carte.
class RapportCarteModal extends obsidian.Modal {
  constructor(app, nom, analyse) { super(app); this.nom = nom; this.a = analyse; }
  onOpen() {
    const c = this.contentEl;
    c.createEl('h3', { text: 'Carte « ' + this.nom + ' »' });
    const a = this.a;
    const typés = a.blocs.filter((b) => b.type).length;
    const relTypées = a.liens.filter((l) => l.relation).length;
    c.createEl('p', {
      cls: 'zfa-dedup-info',
      text: a.blocs.length + ' bloc(s), dont ' + typés + ' typé(s) · '
        + a.liens.length + ' relation(s), dont ' + relTypées + ' conforme(s).',
    });
    if (!a.problemes.length) { c.createEl('p', { text: tr('Aucun problème détecté.') }); return; }
    const groupes = {
      'lien-muet': tr('Flèches sans étiquette'),
      'hors-vocabulaire': tr('Étiquettes hors vocabulaire'),
      soupape: tr('Liens non typés (soupape)'),
      'bloc-sans-type': tr('Blocs sans type'),
      'type-inconnu': tr('Types inconnus'),
    };
    const liste = c.createDiv();
    liste.style.maxHeight = '50vh';
    liste.style.overflow = 'auto';
    for (const [cle, titre] of Object.entries(groupes)) {
      const items = a.problemes.filter((p) => p.type === cle);
      if (!items.length) continue;
      liste.createEl('h4', { text: titre + ' (' + items.length + ')' });
      const ul = liste.createEl('ul');
      for (const it of items.slice(0, 60)) ul.createEl('li', { text: it.texte });
      if (items.length > 60) liste.createEl('p', { cls: 'zfa-dedup-info', text: '…et ' + (items.length - 60) + ' autre(s).' });
    }
  }
  onClose() { this.contentEl.empty(); }
}

// Affichage d'un texte (DSL) avec copie.
class TexteModal extends obsidian.Modal {
  constructor(app, titre, texte, avisCopie) { super(app); this.titre = titre; this.texte = texte; this.avisCopie = avisCopie; }
  onOpen() {
    const c = this.contentEl;
    c.createEl('h3', { text: this.titre });
    const ta = c.createEl('textarea', { cls: 'zfa-dsl-zone' });
    ta.value = this.texte;
    ta.rows = 18;
    const pied = c.createDiv({ cls: 'zfa-dedup-pied' });
    const b = pied.createEl('button', { text: tr('Copier') });
    b.onclick = () => { navigator.clipboard.writeText(this.texte); new obsidian.Notice(this.avisCopie || tr('DSL copié.')); };
  }
  onClose() { this.contentEl.empty(); }
}

// Voisinage d'un concept dans le graphe agrégé.
class VoisinageModal extends obsidian.Modal {
  constructor(app, concept, sortants, entrants, plugin) {
    super(app); this.concept = concept; this.sortants = sortants; this.entrants = entrants; this.plugin = plugin;
  }
  onOpen() {
    const c = this.contentEl;
    c.createEl('h3', { text: this.concept });
    const bloc = (titre, liens, sens) => {
      c.createEl('h4', { text: titre + ' (' + liens.length + ')' });
      if (!liens.length) { c.createEl('p', { cls: 'zfa-dedup-info', text: tr('—') }); return; }
      const ul = c.createEl('ul');
      for (const l of liens) {
        const et = l.etiquette && l.etiquette.trim() ? l.etiquette.trim() : '?';
        const autre = sens === 'sortant' ? l.vers : l.de;
        const li = ul.createEl('li');
        li.createSpan({ text: sens === 'sortant' ? '— ' + et + ' → ' : '← ' + et + ' — ' });
        li.createSpan({ text: autre, cls: 'zfa-voisin-cible' });
        li.createSpan({ cls: 'zfa-dedup-info', text: '   [' + l.carte + ']' });
      }
    };
    const zone = c.createDiv();
    zone.style.maxHeight = '55vh';
    zone.style.overflow = 'auto';
    bloc(tr('Relations sortantes'), this.sortants, 'sortant');
    bloc(tr('Relations entrantes'), this.entrants, 'entrant');
  }
  onClose() { this.contentEl.empty(); }
}

class StylesModeleModal extends obsidian.Modal {
  constructor(app, noms) { super(app); this.noms = Array.isArray(noms) ? noms : []; }
  onOpen() {
    const { contentEl } = this;
    contentEl.createEl('h3', { text: 'Styles du modèle Word (' + this.noms.length + ')' });
    contentEl.createEl('p', { text: tr('Copiez le nom exact du style voulu dans les champs de mapping des réglages.'), cls: 'zfa-dedup-info' });
    const liste = contentEl.createDiv();
    liste.style.maxHeight = '52vh';
    liste.style.overflow = 'auto';
    for (const n of this.noms) {
      const row = liste.createDiv({ cls: 'zfa-style-row' });
      row.createSpan({ text: n });
      const b = row.createEl('button', { text: tr('Copier') });
      b.onclick = () => { navigator.clipboard.writeText(n); new obsidian.Notice(tr('Copié : ') + n); };
    }
  }
  onClose() { this.contentEl.empty(); }
}

// Le vérificateur de modèle (export Word) : pour chaque rôle, le style
// employé et d'où il vient ; un bouton ajoute au modèle ceux qu'Ariane
// fournit, après une copie.
class ModaleVerificationModele extends obsidian.Modal {
  constructor(app, plugin, lignes, gabarits) { super(app); this.plugin = plugin; this.lignes = lignes || []; this.gabarits = gabarits; }
  onOpen() {
    const { contentEl } = this;
    contentEl.empty();
    contentEl.createEl('h3', { text: tr('Le modèle Word, rôle par rôle') });
    const etats = {
      modele: tr('dans le modèle'),
      ariane: tr('absent : Ariane le fournit au document'),
      pandoc: tr('style de pandoc'),
    };
    const liste = contentEl.createDiv({ cls: 'zfa-verif-modele' });
    for (const l of this.lignes) {
      const row = liste.createDiv({ cls: 'zfa-verif-modele-l est-' + l.etat });
      row.createSpan({ cls: 'zfa-verif-modele-role', text: tr(l.libelle) });
      row.createSpan({ cls: 'zfa-verif-modele-nom', text: l.nom || tr('(vide)') });
      row.createSpan({ cls: 'zfa-verif-modele-etat', text: etats[l.etat] });
    }
    const manquants = this.lignes.filter((l) => l.etat === 'ariane').length;
    contentEl.createEl('p', { cls: 'zfa-dedup-info', text: manquants
      ? tr('Les styles absents sont fournis par Ariane à chaque export, dans le document seulement. Les ajouter au modèle permet de les retoucher dans Word.')
      : tr('Le modèle fournit tous les styles réglés.') });
    if (manquants) {
      new obsidian.Setting(contentEl).addButton((b) => b.setButtonText(tr('Ajouter au modèle les styles manquants')).setCta()
        .onClick(async () => {
          b.setDisabled(true);
          await this.plugin.ajouterStylesManquantsAuModele();
          this.close();
          this.plugin.verifierModeleExport();
        }));
    }
    // Les gabarits : balisés (contrôle de contenu étiqueté), reconnus à
    // leurs jetons, ou absents.
    if (this.gabarits) {
      contentEl.createEl('h4', { text: tr('Gabarits du modèle') });
      const g = contentEl.createDiv({ cls: 'zfa-verif-modele' });
      const noms = { proprietes: tr('Tableau des propriétés'), encadre: tr('Encadré') };
      const etats = { balise: tr('balisé'), jetons: tr('reconnu à ses jetons'), absent: tr('absent') };
      for (const genre of ['proprietes', 'encadre']) {
        const e = this.gabarits[genre] || 'absent';
        const row = g.createDiv({ cls: 'zfa-verif-modele-l est-' + (e === 'balise' ? 'modele' : e === 'jetons' ? 'ariane' : 'pandoc') });
        row.createSpan({ cls: 'zfa-verif-modele-role', text: noms[genre] });
        row.createSpan({ cls: 'zfa-verif-modele-nom', text: '' });
        row.createSpan({ cls: 'zfa-verif-modele-etat', text: etats[e] });
      }
      if (Object.values(this.gabarits).includes('jetons')) {
        contentEl.createEl('p', { cls: 'zfa-dedup-info',
          text: tr('Un gabarit balisé est enveloppé d’un contrôle de contenu Word étiqueté : Ariane le reconnaît sans se fier à ses jetons, et Word en affiche le titre à qui ouvre le modèle.') });
        new obsidian.Setting(contentEl).addButton((b) => b.setButtonText(tr('Baliser les gabarits')).onClick(async () => {
          b.setDisabled(true);
          await this.plugin.baliserGabaritsModele();
          this.close();
          this.plugin.verifierModeleExport();
        }));
      }
    }
  }
  onClose() { this.contentEl.empty(); }
}

class FusionAuteursModal extends obsidian.Modal {
  constructor(app, plugin, conflits, clusters, dossier) {
    super(app);
    this.plugin = plugin; this.conflits = conflits; this.dossier = dossier;
    this.choix = clusters.map((grp) => ({ membres: grp, inclure: true, canon: meilleurCanonique(grp) }));
  }
  onOpen() {
    const c = this.contentEl;
    c.createEl('h3', { text: tr("Fusionner les doublons d'auteurs") });
    if (this.conflits.length) {
      c.createEl('p', { text: this.conflits.length + ' copie(s) de conflit à supprimer :' });
      const ul = c.createEl('ul');
      for (const cf of this.conflits) ul.createEl('li', { text: cf.nom });
    }
    if (this.choix.length) {
      c.createEl('p', { text: this.choix.length + ' groupe(s) de variantes. Décochez ceux à ne pas fusionner ; choisissez la fiche à conserver.' });
      this.choix.forEach((ch) => {
        const box = c.createDiv({ cls: 'zfa-dedup-ligne' });
        const cb = box.createEl('input', { type: 'checkbox' }); cb.checked = ch.inclure;
        cb.onchange = () => { ch.inclure = cb.checked; };
        const sel = box.createEl('select', { cls: 'dropdown' });
        for (const m of ch.membres) { const o = sel.createEl('option', { text: m, value: m }); if (m === ch.canon) o.selected = true; }
        sel.onchange = () => { ch.canon = sel.value; };
        box.createSpan({ cls: 'zfa-dedup-info', text: ' ← conserver ; fusionne : ' + ch.membres.join(', ') });
      });
    } else {
      c.createEl('p', { text: tr('Aucune variante de nom détectée.') });
    }
    const pied = c.createDiv({ cls: 'zfa-dedup-pied' });
    const ok = pied.createEl('button', { text: tr('Fusionner'), cls: 'mod-cta' });
    ok.onclick = () => this.executer();
    pied.createEl('button', { text: tr('Annuler') }).onclick = () => this.close();
  }
  async executer() {
    this.close();
    const notice = new obsidian.Notice(tr('Fusion des auteurs…'), 0);
    try {
      if (this.conflits.length) await this.plugin.supprimerConflitsAuteurs(this.conflits, this.dossier);
      let n = 0;
      for (const ch of this.choix) {
        if (!ch.inclure) continue;
        const variantes = ch.membres.filter((m) => m !== ch.canon);
        if (variantes.length) { await this.plugin.fusionnerCluster(ch.canon, variantes, this.dossier); n += variantes.length; }
      }
      notice.hide();
      new obsidian.Notice(tr('Auteurs : ') + this.conflits.length + ' conflit(s) supprimé(s), ' + n + ' variante(s) fusionnée(s).');
    } catch (e) { notice.hide(); new obsidian.Notice(tr('Fusion — échec : ') + (e && e.message ? e.message : e)); console.error('[Ariane] fusion auteurs', e); }
  }
  onClose() { this.contentEl.empty(); }
}

// Choix de l'icône d'une vue de base : une grille de toutes les icônes
// qu'Obsidian connaît, filtrée au fil de la frappe. La liste vient du
// logiciel (getIconIds), pas d'un catalogue recopié ici : les icônes
// qu'un autre greffon ajoute s'y trouvent donc aussi.
class ModaleChoixIcone extends obsidian.Modal {
  constructor(app, sujet, valeur, onChoix) {
    super(app);
    this.sujet = String(sujet || '');
    this.valeur = String(valeur || '');
    this.onChoix = onChoix;
    this.PLAFOND = 240;
  }

  // Les noms d'icônes, « lucide- » retiré : c'est ainsi qu'on les écrit.
  static disponibles() {
    const brut = typeof obsidian.getIconIds === 'function' ? obsidian.getIconIds() : [];
    const noms = new Set();
    for (const id of brut) noms.add(String(id).replace(/^lucide-/, ''));
    return [...noms].sort();
  }

  onOpen() {
    const { contentEl } = this;
    contentEl.addClass('zfa-icones');
    contentEl.createEl('h3', { text: tr('Icône de la vue') });
    contentEl.createEl('p', { cls: 'zfa-aide', text: this.sujet });

    const champ = contentEl.createEl('input', { cls: 'zfa-icones-recherche', type: 'text' });
    champ.placeholder = tr('Chercher une icône : livre, users, flask…');
    const compte = contentEl.createDiv({ cls: 'zfa-aide zfa-icones-compte' });
    const grille = contentEl.createDiv({ cls: 'zfa-icones-grille' });

    const tous = ModaleChoixIcone.disponibles();
    const choisir = (nom) => { this.close(); this.onChoix(nom); };

    const dessiner = () => {
      grille.empty();
      const q = champ.value.trim().toLowerCase();
      const trouves = q ? tous.filter((n) => n.includes(q)) : tous;
      for (const nom of trouves.slice(0, this.PLAFOND)) {
        const b = grille.createEl('button', { cls: 'zfa-icone-case' });
        obsidian.setIcon(b, nom);
        b.setAttribute('aria-label', nom);
        if (typeof obsidian.setTooltip === 'function') obsidian.setTooltip(b, nom);
        b.toggleClass('est-choisie', nom === this.valeur);
        b.onclick = () => choisir(nom);
      }
      compte.textContent = trouves.length > this.PLAFOND
        ? trouves.length + tr(' icônes trouvées, les ') + this.PLAFOND + tr(' premières sont montrées.')
        : trouves.length + tr(' icône(s).');
    };
    champ.addEventListener('input', dessiner);
    champ.addEventListener('keydown', (e) => {
      // Entrée sur une recherche qui ne laisse qu'une icône : on la prend.
      if (e.key !== 'Enter') return;
      e.preventDefault();
      const seule = grille.querySelector('.zfa-icone-case');
      if (seule && grille.children.length === 1) choisir(seule.getAttribute('aria-label'));
    });
    dessiner();

    const boutons = contentEl.createDiv({ cls: 'modal-button-container' });
    boutons.createEl('button', { text: tr('Rendre l’icône d’origine') }).onclick = () => choisir('');
    boutons.createEl('button', { text: tr('Annuler') }).onclick = () => this.close();
    window.setTimeout(() => champ.focus(), 0);
  }

  onClose() { this.contentEl.empty(); }
}

// ── Fiche d'un créneau d'activité réelle (ActivityWatch) ─────────────────
//  Ouverte d'un clic sur la bande d'activité de la vue semaine : ce qui a
//  occupé le créneau, son résumé, et ce qu'on peut en faire. Le corriger
//  (catégorie), le faire résumer, ou le rattacher à une tâche, pour que ce
//  temps réel devienne un créneau de la tâche.
//  o : { jour, bloc, surRattacher() }

class ModaleActiviteReelle extends obsidian.Modal {
  constructor(greffon, o) {
    super(greffon.app);
    this.greffon = greffon;
    this.o = o || {};
  }

  async onOpen() {
    const { contentEl } = this;
    const b = this.o.bloc;
    const jour = this.o.jour;
    if (this.modalEl) this.modalEl.addClass('zfa-act-modale');
    const jl = new Date(jour + 'T12:00:00').toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
    this.titleEl.setText(jl.charAt(0).toUpperCase() + jl.slice(1) + ', '
      + b.debut.slice(11, 16) + ' → ' + b.fin.slice(11, 16));
    contentEl.empty();

    const tete = contentEl.createDiv({ cls: 'zfa-act-tete' });
    const ia = b.ia;
    const puce = tete.createSpan({ cls: 'zfa-act-cat', text: ia ? ia.categorie : b.categorie });
    puce.style.setProperty('--zfa-cal-coul', b.couleur);
    tete.createSpan({ cls: 'zfa-act-meta', text: dureeLisible(b.actifMin) + tr(' actives')
      + (ia ? (ia.manuel ? tr(', catégorie corrigée') : tr(', classé par l\'IA')) : tr(', classé par vos règles')) });
    if (ia && ia.personnel) tete.createSpan({ cls: 'zfa-act-perso', text: tr('personnel') });

    const res = contentEl.createDiv({ cls: 'zfa-act-resume' });
    if (ia && ia.resume) res.setText(ia.resume);
    else res.createSpan({ cls: 'zfa-act-vide', text: tr('Pas encore résumé.') });
    this.greffon.marquesIphone(tete, contentEl, b);

    if (b.rattache && b.rattache.length) {
      contentEl.createDiv({ cls: 'zfa-act-sous-titre', text: tr('Rattaché à') });
      const rt = contentEl.createDiv({ cls: 'zfa-act-survol-ratt' });
      for (const r of b.rattache) {
        const l = rt.createDiv({ cls: 'zfa-act-survol-ratt-l' });
        obsidian.setIcon(l.createSpan({ cls: 'zfa-act-survol-bt-ic' }), 'link');
        l.createSpan({ text: r.ref + ' ' + (r.intitule || '') + ' (' + dureeLisible(r.min) + ')' });
        l.addEventListener('click', () => {
          const f = this.greffon.fichierDeRef && this.greffon.fichierDeRef(r.ref);
          if (f) { this.close(); this.app.workspace.getLeaf(false).openFile(f); }
        });
      }
    }

    // Corriger la catégorie : le choix est gardé comme un résumé, et l'IA ne
    // repasse plus dessus.
    const cats = this.greffon.categoriesIA();
    if (cats.length) {
      new obsidian.Setting(contentEl)
        .setName(tr('Catégorie'))
        .addDropdown((d) => {
          d.addOption('', ia ? '' : tr('(celle des règles : ') + b.categorie + ')');
          for (const c of cats) d.addOption(c.nom, c.nom);
          d.setValue(ia ? ia.categorie : '');
          d.onChange(async (v) => {
            if (!v) return;
            await this.greffon.corrigerCategorieActivite(b.cle, v);
            this.close();
          });
        });
    }

    contentEl.createDiv({ cls: 'zfa-act-sous-titre', text: tr('Ce qui a occupé ce créneau') });
    const liste = contentEl.createDiv({ cls: 'zfa-act-liste' });
    liste.createDiv({ cls: 'zfa-act-vide', text: tr('Lecture du relevé…') });
    try {
      const contenu = await this.greffon.contenuBlocActivite(jour, b);
      liste.empty();
      if (!contenu.length) liste.createDiv({ cls: 'zfa-act-vide', text: tr('Rien dans le relevé.') });
      for (const x of contenu) {
        const l = liste.createDiv({ cls: 'zfa-act-ligne' });
        l.createSpan({ cls: 'zfa-act-min', text: x.min + ' min' });
        l.createSpan({ cls: 'zfa-act-app', text: x.app });
        const t = l.createSpan({ cls: 'zfa-act-titre', text: x.titre && x.titre !== x.app ? x.titre : '' });
        if (x.domaine) t.createSpan({ cls: 'zfa-act-domaine', text: x.domaine });
      }
    } catch (e) {
      liste.empty();
      liste.createDiv({ cls: 'zfa-act-vide', text: tr('Relevé illisible : ') + ((e && e.message) || e) });
    }

    const pied = contentEl.createDiv({ cls: 'zfa-act-pied' });
    const btIA = pied.createEl('button', { text: ia ? tr('Résumer à nouveau (IA)') : tr('Résumer (IA)') });
    btIA.onclick = async () => {
      btIA.disabled = true; btIA.setText(tr('Résumé…'));
      await this.greffon.resumerActivite(jour, { cle: b.cle });
      this.close();
    };
    if (this.o.surRattacher) {
      const btT = pied.createEl('button', { cls: 'mod-cta', text: b.rattache && b.rattache.length ? tr('Modifier les rattachements…') : tr('Rattacher à une tâche…') });
      btT.onclick = () => { this.close(); this.o.surRattacher(); };
    }
  }

  onClose() { this.contentEl.empty(); }
}

// Sommaire de lecture : l'aperçu de la page à imprimer, ses quelques
// réglages, et l'impression (dialogue de macOS, qui enregistre aussi en PDF).
class ModaleSommaireLecture extends obsidian.Modal {
  constructor(app, greffon, source) {
    super(app);
    this.greffon = greffon;
    this.source = source;
    this.tri = 'page';
    this.colonnes = Number(greffon.settings.sommaireColonnes) === 2 ? 2 : 1;
    this.sortie = greffon.settings.sommaireSortie === 'a4' ? 'a4' : 'fiche';
    this.tirages = [];
    this.seulementNouvelles = false;
  }

  // L'état du suivi d'après les entrées connues et les tirages notés.
  _etat() {
    return Ariane.etatSommaire(this.entrees || this.greffon.annotationsPourSommaire(this.source.cle), this.tirages);
  }

  // Les entrées à imprimer : toutes, ou les seules nouvelles quand on
  // complète un sommaire déjà imprimé. Les nouvelles sont marquées pour
  // l'aperçu.
  _aImprimer() {
    const etat = this._etat();
    const neuves = new Set(etat.nouvelles);
    let l = (this.entrees || this.greffon.annotationsPourSommaire(this.source.cle))
      .map((e) => Object.assign({}, e, etat.etat === 'a-completer' && neuves.has(Ariane.cleEntreeSommaire(e)) ? { nouvelle: true } : {}));
    if (this.seulementNouvelles && etat.etat === 'a-completer') l = l.filter((e) => e.nouvelle);
    return Ariane.trierSommaire(l, this.tri);
  }

  _html(imprimer) {
    const d = new Date();
    const p2 = (n) => String(n).padStart(2, '0');
    const entrees = this._aImprimer();
    return Ariane.pageSommaireLecture({
      titre: Ariane.titreCourtOuvrage(this.source.titre), citation: this.source.citation,
      date: p2(d.getDate()) + '/' + p2(d.getMonth() + 1) + '/' + d.getFullYear(),
      entrees, colonnes: this.colonnes, sortie: this.sortie, imprimer,
    });
  }

  onOpen() {
    const { contentEl, modalEl } = this;
    modalEl.addClass('zfa-sommaire-modale');
    this.setTitle ? this.setTitle(tr('Sommaire de lecture')) : contentEl.createEl('h3', { text: tr('Sommaire de lecture') });
    const aide = contentEl.createDiv({ cls: 'setting-item-description zfa-sommaire-aide' });
    const majAide = () => aide.setText(this.sortie === 'a4'
      ? tr('Fiches de 10 × 15 cm, trois par feuille A4 à découper. Imprimez en recto verso, reliure bord long, à 100 % (sans ajustement à la page) : chaque verso tombe au dos de son recto.')
      : tr('Au format des fiches graphiques (10 × 15 cm), une fiche par page, recto verso.'));
    majAide();
    this.zoneSuivi = contentEl.createDiv({ cls: 'zfa-sommaire-suivi' });
    const reglages = contentEl.createDiv({ cls: 'zfa-sommaire-reglages' });
    new obsidian.Setting(reglages).setName(tr('Sortie'))
      .addDropdown((d) => d.addOptions({ fiche: tr('Fiche 10 × 15'), a4: tr('A4 à découper') }).setValue(this.sortie).onChange(async (v) => {
        this.sortie = v;
        this.greffon.settings.sommaireSortie = v;
        await this.greffon.saveSettings();
        majAide();
        this._apercu();
      }));
    new obsidian.Setting(reglages).setName(tr('Colonnes'))
      .addDropdown((d) => d.addOptions({ 1: '1', 2: '2' }).setValue(String(this.colonnes)).onChange(async (v) => {
        this.colonnes = Number(v);
        this.greffon.settings.sommaireColonnes = this.colonnes;
        await this.greffon.saveSettings();
        this._apercu();
      }));
    new obsidian.Setting(reglages).setName(tr('Ordre'))
      .addDropdown((d) => d.addOptions({ page: tr('Par page'), ordre: tr('Ordre de lecture') }).setValue(this.tri)
        .onChange((v) => { this.tri = v; this._apercu(); }));
    // Compléter un sommaire déjà imprimé : une fiche des seules nouvelles.
    this.reglageQuoi = new obsidian.Setting(reglages).setName(tr('Annotations'))
      .addDropdown((d) => d.addOptions({ toutes: tr('Toutes'), nouvelles: tr('Nouvelles seulement') }).setValue('toutes')
        .onChange((v) => { this.seulementNouvelles = v === 'nouvelles'; this._apercu(); }));
    this.cadre = contentEl.createEl('iframe', { cls: 'zfa-sommaire-apercu', attr: { title: tr('Aperçu') } });
    this._apercu();
    // Les pages manquantes (annotations d'EPUB) se lisent dans Zotero : l'aperçu
    // se refait quand elles arrivent.
    this.greffon.entreesSommaire(this.source.cle).then((l) => { this.entrees = l; if (this.cadre.isConnected) { this._apercu(); this._dessinerSuivi(); } });
    this._dessinerSuivi();
    this.greffon.tiragesSommaire(this.source.cle).then((t) => { this.tirages = t; if (this.cadre.isConnected) { this._apercu(); this._dessinerSuivi(); } });
    const pied = contentEl.createDiv({ cls: 'modal-button-container' });
    const saisir = pied.createEl('button', { text: tr('Saisir les pages…') });
    saisir.onclick = async () => {
      const l = (this.entrees || await this.greffon.entreesSommaire(this.source.cle)).slice()
        .sort((a, b) => (Number(a.ordre) || 0) - (Number(b.ordre) || 0));
      new ModalePagesSaisies(this.app, this.greffon, l, async () => {
        this.entrees = await this.greffon.entreesSommaire(this.source.cle);
        this._apercu();
      }).open();
    };
    const nav = pied.createEl('button', { text: tr('Ouvrir dans le navigateur') });
    nav.onclick = () => this._navigateur();
    const imp = pied.createEl('button', { cls: 'mod-cta', text: tr('Imprimer…') });
    imp.onclick = () => {
      const sortie = this._aImprimer();
      try { this.cadre.contentWindow.focus(); this.cadre.contentWindow.print(); } catch (e) { this._navigateur(); return; }
      this._proposerMarquage(sortie);
    };
  }

  _apercu() {
    this.cadre.srcdoc = this._html(false);
    if (this.reglageQuoi) this.reglageQuoi.settingEl.toggle(this._etat().etat === 'a-completer');
  }

  // L'état du suivi, l'historique des tirages (chacun s'oublie d'un clic,
  // s'il a été noté par erreur) et le marquage à la main.
  _dessinerSuivi() {
    const z = this.zoneSuivi;
    if (!z) return;
    z.empty();
    const e = this._etat();
    const ligne = z.createDiv({ cls: 'zfa-sommaire-suivi-etat est-' + e.etat });
    const texte = ligne.createSpan({ cls: 'zfa-sommaire-suivi-texte' });
    if (e.etat === 'jamais') texte.setText(tr('Pas encore imprimé.'));
    else if (e.etat === 'a-jour') texte.setText(tr('Imprimé le ') + Ariane.dateSommaire(e.dernier.date) + tr(', à jour.'));
    else {
      const n = e.nouvelles.length;
      texte.setText(tr('Imprimé le ') + Ariane.dateSommaire(e.dernier.date) + ' : ' + n + ' '
        + (n > 1 ? tr('annotations nouvelles depuis, surlignées dans l’aperçu.') : tr('annotation nouvelle depuis, surlignée dans l’aperçu.')));
    }
    if (e.changees.length) {
      const n = e.changees.length;
      ligne.createSpan({ cls: 'zfa-sommaire-suivi-pages', text: n + ' ' + (n > 1 ? tr('pages ont changé depuis le papier.') : tr('page a changé depuis le papier.')) });
    }
    if (e.etat !== 'a-jour') {
      const b = ligne.createEl('button', { cls: 'zfa-sommaire-suivi-bt', text: tr('Marquer comme imprimé') });
      b.onclick = () => this._marquer(this._aImprimer());
    }
    if (!e.tirages.length) return;
    const hist = z.createEl('details', { cls: 'zfa-sommaire-historique' });
    hist.createEl('summary', { text: tr('Tirages') + ' (' + e.tirages.length + ')' });
    const ul = hist.createEl('ul');
    // L'ordre du fichier, pour retirer le bon tirage.
    this.tirages.forEach((t, rang) => {
      const li = ul.createEl('li');
      li.createSpan({ text: Ariane.dateSommaire(t.date) + ' : ' + t.n + ' ' + (t.n > 1 ? tr('annotations') : tr('annotation'))
        + (t.partiel ? ' ' + tr('(nouvelles seulement)') : '') });
      const x = li.createEl('button', { cls: 'clickable-icon zfa-sommaire-historique-x', attr: { 'aria-label': tr('Oublier ce tirage') } });
      obsidian.setIcon(x, 'x');
      x.onclick = async () => {
        this.tirages = await this.greffon.retirerTirageSommaire(this.source.cle, rang);
        this._apercu();
        this._dessinerSuivi();
      };
    });
  }

  // Après le dialogue d'impression, dont on ne sait pas s'il a été annulé :
  // la question, posée dans la fenêtre même.
  _proposerMarquage(sortie) {
    const z = this.zoneSuivi;
    if (!z) return;
    z.querySelectorAll('.zfa-sommaire-confirmer').forEach((x) => x.remove());
    const c = z.createDiv({ cls: 'zfa-sommaire-confirmer' });
    c.createSpan({ text: tr('Le sommaire est-il imprimé ?') });
    const oui = c.createEl('button', { cls: 'mod-cta', text: tr('Marquer comme imprimé') });
    oui.onclick = () => this._marquer(sortie);
    const non = c.createEl('button', { text: tr('Pas encore') });
    non.onclick = () => c.remove();
  }

  async _marquer(sortie) {
    const partiel = this.seulementNouvelles && this._etat().etat === 'a-completer';
    this.tirages = await this.greffon.enregistrerTirageSommaire(this.source.cle, sortie, partiel);
    this.seulementNouvelles = false;
    const d = this.reglageQuoi && this.reglageQuoi.settingEl.querySelector('select');
    if (d) d.value = 'toutes';
    this._apercu();
    this._dessinerSuivi();
    new obsidian.Notice(tr('Sommaire marqué comme imprimé.'));
  }

  // Repli : la page dans le navigateur, qui ouvre aussitôt son impression.
  async _navigateur() {
    try {
      const os = require('os');
      const path = require('path');
      const fs = require('fs');
      const nom = 'Sommaire ' + this.source.reference.replace(/[\\/:*?"<>|]+/g, ' ') + '.html';
      const chemin = path.join(os.tmpdir(), nom);
      const sortie = this._aImprimer();
      fs.writeFileSync(chemin, this._html(true), 'utf8');
      await require('electron').shell.openPath(chemin);
      this._proposerMarquage(sortie);
    } catch (e) {
      new obsidian.Notice(tr('Ouverture impossible : ') + ((e && e.message) || e));
    }
  }

  onClose() { this.contentEl.empty(); }
}

// Le choix de la source d'un sommaire : chaque source porte l'état de son
// sommaire (pas imprimé, imprimé le…, nouvelles depuis…), et des puces
// filtrent la liste par état.
class ModaleChoixSourceSommaire extends ChoixListeModal {
  constructor(app, sources, onChoix) {
    super(app, tr('Sommaire de lecture : quelle source ?'),
      (sources || []).map((s) => Object.assign({ nom: s.reference + '  ' + (s.titre ? s.titre.slice(0, 80) + '  ' : '') + '(' + s.n + ')' }, s)),
      onChoix);
    if (!ModaleChoixSourceSommaire.filtre) ModaleChoixSourceSommaire.filtre = 'toutes';
  }

  getItems() {
    const f = ModaleChoixSourceSommaire.filtre;
    if (f === 'toutes') return this.items;
    if (f === 'a-imprimer') return this.items.filter((s) => s.etat !== 'a-jour');
    return this.items.filter((s) => s.etat === f);
  }

  renderSuggestion(m, el) {
    super.renderSuggestion(m, el);
    const s = m.item || m;
    el.addClass('zfa-sommaire-choix');
    el.createSpan({ cls: 'zfa-sommaire-choix-etat est-' + (s.etat || 'jamais'), text: Ariane.libelleEtatSommaire(s) });
  }

  onOpen() {
    super.onOpen();
    const compte = (f) => (f === 'toutes' ? this.items.length : f === 'a-imprimer' ? this.items.filter((s) => s.etat !== 'a-jour').length
      : this.items.filter((s) => s.etat === f).length);
    const barre = this.modalEl.createDiv({ cls: 'zfa-sommaire-filtres' });
    const puces = [['toutes', tr('Toutes')], ['a-imprimer', tr('À imprimer')], ['a-completer', tr('À compléter')], ['jamais', tr('Jamais imprimées')], ['a-jour', tr('À jour')]];
    // Un filtre retenu qui ne garde plus rien retombe sur « Toutes ».
    if (!compte(ModaleChoixSourceSommaire.filtre)) ModaleChoixSourceSommaire.filtre = 'toutes';
    for (const [f, nom] of puces) {
      const n = compte(f);
      if (!n && f !== 'toutes') continue;
      const b = barre.createEl('button', { cls: 'zfa-sommaire-filtre' + (ModaleChoixSourceSommaire.filtre === f ? ' est-actif' : ''), text: nom + ' (' + n + ')' });
      b.onclick = () => {
        ModaleChoixSourceSommaire.filtre = f;
        barre.querySelectorAll('.zfa-sommaire-filtre').forEach((x) => x.toggleClass('est-actif', x === b));
        this.inputEl.dispatchEvent(new Event('input'));
        this.inputEl.focus();
      };
    }
    this.resultContainerEl.parentElement.insertBefore(barre, this.resultContainerEl);
  }
}

// Pages saisies à la main pour un livre papier : les numéros notés sur
// papier, dans l'ordre de lecture, une page par annotation ; l'aperçu les
// montre face à leurs annotations, et l'enregistrement attend le compte juste.
class ModalePagesSaisies extends obsidian.Modal {
  constructor(app, greffon, entrees, apres) {
    super(app);
    this.greffon = greffon;
    this.entrees = entrees || [];
    this.apres = apres;
  }

  onOpen() {
    const { contentEl, modalEl } = this;
    modalEl.addClass('zfa-pages-modale');
    this.setTitle ? this.setTitle(tr('Saisir les pages')) : contentEl.createEl('h3', { text: tr('Saisir les pages') });
    contentEl.createDiv({ cls: 'setting-item-description', text: tr('Tapez les numéros de page notés sur papier, dans l’ordre de lecture, séparés par des espaces, des virgules ou des retours à la ligne. Une page par annotation : deux annotations sur la même page, deux fois le numéro.') });
    const zone = contentEl.createEl('textarea', { cls: 'zfa-pages-saisie' });
    zone.rows = 4;
    // Pages déjà sûres pour toutes les annotations : on les reprend, à
    // corriger ; sinon seules celles déjà saisies à la main.
    const sure = (e) => e.manuelle || (e.page && !String(e.page).startsWith('≈'));
    zone.value = (this.entrees.every(sure) ? this.entrees : this.entrees.filter((e) => e.manuelle)).map((e) => e.page).join(' ');
    const etat = contentEl.createDiv({ cls: 'zfa-pages-etat' });
    const liste = contentEl.createDiv({ cls: 'zfa-pages-liste' });
    const pied = contentEl.createDiv({ cls: 'modal-button-container' });
    const oublier = pied.createEl('button', { text: tr('Oublier les pages saisies') });
    const ok = pied.createEl('button', { cls: 'mod-cta', text: tr('Enregistrer') });
    const rendre = () => {
      const r = Ariane.associerPagesSaisies(zone.value, this.entrees);
      etat.empty();
      etat.toggleClass('est-juste', r.ok);
      etat.setText(r.ok ? r.n + ' ' + tr('pages pour') + ' ' + r.attendu + ' ' + tr('annotations : le compte est juste.')
        : r.n < r.attendu ? r.n + ' ' + tr('pages pour') + ' ' + r.attendu + ' ' + tr('annotations : il en manque') + ' ' + (r.attendu - r.n) + '.'
          : r.n + ' ' + tr('pages pour') + ' ' + r.attendu + ' ' + tr('annotations : il y en a') + ' ' + (r.n - r.attendu) + ' ' + tr('de trop.'));
      ok.disabled = !r.ok;
      liste.empty();
      this.entrees.forEach((e, k) => {
        const l = liste.createDiv({ cls: 'zfa-pages-ligne' + (r.pages[k] ? '' : ' est-vide') });
        l.createSpan({ cls: 'zfa-pages-num', text: r.pages[k] ? r.pages[k] + '.' : '?' });
        l.createSpan({ cls: 'zfa-pages-titre', text: e.titre });
      });
    };
    zone.addEventListener('input', rendre);
    rendre();
    ok.onclick = async () => {
      const r = Ariane.associerPagesSaisies(zone.value, this.entrees);
      if (!r.ok) return;
      const parCle = {};
      this.entrees.forEach((e, k) => { if (e.cle) parCle[e.cle] = r.pages[k]; });
      await this.greffon.enregistrerPagesManuelles(parCle);
      new obsidian.Notice(tr('Pages enregistrées.'));
      this.close();
      if (this.apres) this.apres();
    };
    oublier.onclick = async () => {
      const parCle = {};
      for (const e of this.entrees) if (e.cle) parCle[e.cle] = '';
      await this.greffon.enregistrerPagesManuelles(parCle);
      new obsidian.Notice(tr('Pages saisies oubliées.'));
      this.close();
      if (this.apres) this.apres();
    };
    zone.focus();
  }

  onClose() { this.contentEl.empty(); }
}

// Notes de références dont la fiche Zotero n'existe plus. Une note encore
// citée ailleurs n'est pas cochée d'office : on montre qui la cite.
class ModaleReferencesOrphelines extends obsidian.Modal {
  constructor(app, greffon, orphelines) {
    super(app);
    this.greffon = greffon;
    this.l = orphelines || [];
    this.choix = new Set(this.l.filter((o) => !(o.citee || []).length).map((o) => o.fichier.path));
  }

  onOpen() {
    const { contentEl, modalEl } = this;
    modalEl.addClass('zfa-orphelins-modale');
    if (this.setTitle) this.setTitle(tr('Notes de références orphelines'));
    else contentEl.createEl('h3', { text: tr('Notes de références orphelines') });
    contentEl.createDiv({ cls: 'setting-item-description', text: tr('Leur fiche n’existe plus dans Zotero (ou n’y est plus qu’à la corbeille), et ZotFlow ne les retire pas. Les notes cochées iront à la corbeille d’Obsidian, d’où elles se récupèrent.') });
    const liste = contentEl.createDiv({ cls: 'zfa-orphelins-liste' });
    const pied = contentEl.createDiv({ cls: 'modal-button-container' });
    const bouton = pied.createEl('button', { cls: 'mod-warning' });
    const maj = () => {
      bouton.setText(tr('Mettre à la corbeille') + ' (' + this.choix.size + ')');
      bouton.disabled = !this.choix.size;
    };
    for (const o of this.l) {
      const ligne = liste.createEl('label', { cls: 'zfa-orphelins-ligne' });
      const c = ligne.createEl('input', { type: 'checkbox' });
      c.checked = this.choix.has(o.fichier.path);
      c.addEventListener('change', () => {
        if (c.checked) this.choix.add(o.fichier.path); else this.choix.delete(o.fichier.path);
        maj();
      });
      const txt = ligne.createDiv({ cls: 'zfa-orphelins-texte' });
      txt.createDiv({ cls: 'zfa-orphelins-nom', text: o.fichier.basename });
      const info = [o.titre, o.etat === 'corbeille' ? tr('fiche à la corbeille de Zotero') : tr('fiche supprimée de Zotero')]
        .filter(Boolean).join(', ');
      txt.createDiv({ cls: 'zfa-orphelins-info', text: info });
      if ((o.citee || []).length) {
        const cit = txt.createDiv({ cls: 'zfa-orphelins-citee' });
        cit.setText(tr('Encore citée par : ') + o.citee.map((p) => p.split('/').pop().replace(/\.md$/, '')).slice(0, 4).join(', ')
          + (o.citee.length > 4 ? '…' : ''));
      }
      const ouvrir = ligne.createEl('button', { cls: 'clickable-icon', attr: { 'aria-label': tr('Ouvrir la note') } });
      obsidian.setIcon(ouvrir, 'file-text');
      ouvrir.addEventListener('click', (e) => { e.preventDefault(); this.app.workspace.getLeaf('tab').openFile(o.fichier); });
    }
    pied.createEl('button', { text: tr('Annuler') }).onclick = () => this.close();
    pied.appendChild(bouton);
    bouton.onclick = async () => {
      let n = 0;
      for (const o of this.l) {
        if (!this.choix.has(o.fichier.path)) continue;
        try { await this.app.fileManager.trashFile(o.fichier); n += 1; } catch (e) { console.error('[Ariane] corbeille :', e); }
      }
      this.greffon._orphelinsSignales = '';
      new obsidian.Notice(n + ' ' + tr('note(s) mise(s) à la corbeille.'));
      this.close();
    };
    maj();
  }

  onClose() { this.contentEl.empty(); }
}

// Un choix parmi quelques notes, rendu par une promesse : la note choisie,
// ou null si la fenêtre se ferme sans choix. (Obsidian ferme la fenêtre
// avant d'annoncer le choix : la réponse « rien » attend donc un instant.)
class ModaleChoixNote extends obsidian.SuggestModal {
  constructor(app, notes, titre, libelle) {
    super(app);
    this.notes = notes || [];
    this.libelle = libelle || ((f) => f.basename);
    this.setPlaceholder(titre || '');
    this.promesse = new Promise((r) => { this._rendre = r; });
    this._fait = false;
  }
  getSuggestions(q) {
    const t = String(q || '').toLowerCase();
    return this.notes.filter((f) => !t || this.libelle(f).toLowerCase().includes(t));
  }
  renderSuggestion(f, el) { el.createDiv({ text: this.libelle(f) }); }
  onChooseSuggestion(f) { this._fait = true; this._rendre(f); }
  onClose() { setTimeout(() => { if (!this._fait) this._rendre(null); }, 50); }
  choisir() { this.open(); return this.promesse; }
}

// Les autres sources que vos commentaires d'annotation mentionnent : cochées,
// elles deviennent des sources associées ; écartées, elles ne reviennent plus.
// Les dossiers dont les notes reçoivent la numérotation des titres. Valider
// enregistre le choix et numérote aussitôt toutes leurs notes.
class ModaleNumerotationDossiers extends obsidian.Modal {
  constructor(app, greffon, dossiers, coches) {
    super(app);
    this.greffon = greffon;
    this.l = dossiers || [];
    this.choix = new Set(coches || []);
  }

  onOpen() {
    const { contentEl, modalEl } = this;
    modalEl.addClass('zfa-orphelins-modale');
    const titre = tr('Numérotation des titres');
    if (this.setTitle) this.setTitle(titre); else contentEl.createEl('h3', { text: titre });
    contentEl.createDiv({ cls: 'setting-item-description', text: tr('Les notes des dossiers cochés reçoivent la numérotation 1., 1.1., 1.1.1., écrite dans le texte et tenue à jour. Une numérotation saisie à la main y est remplacée. Les tâches et les notes produites par ZotFlow ou Ariane restent à l’écart.') });
    const liste = contentEl.createDiv({ cls: 'zfa-orphelins-liste' });
    const pied = contentEl.createDiv({ cls: 'modal-button-container' });
    const bouton = pied.createEl('button', { cls: 'mod-cta' });
    const maj = () => {
      const n = this.l.filter((d) => this.choix.has(d.dossier)).reduce((t, d) => t + d.notes, 0);
      bouton.setText(tr('Numéroter') + ' (' + n + ' ' + tr('note(s)') + ')');
    };
    for (const d of this.l) {
      const ligne = liste.createEl('label', { cls: 'zfa-orphelins-ligne' });
      const c = ligne.createEl('input', { type: 'checkbox' });
      c.checked = this.choix.has(d.dossier);
      c.addEventListener('change', () => { if (c.checked) this.choix.add(d.dossier); else this.choix.delete(d.dossier); maj(); });
      const txt = ligne.createDiv({ cls: 'zfa-orphelins-texte' });
      txt.createDiv({ cls: 'zfa-orphelins-nom', text: d.dossier });
      txt.createDiv({ cls: 'zfa-orphelins-info', text: d.notes + ' ' + tr('note(s) à titres') });
      ligne.createDiv();
    }
    pied.createEl('button', { text: tr('Annuler') }).onclick = () => this.close();
    pied.appendChild(bouton);
    bouton.onclick = async () => {
      bouton.disabled = true;
      this.close();
      await this.greffon.convertirNumerotation(this.l.map((d) => d.dossier).filter((d) => this.choix.has(d)));
    };
    maj();
  }

  onClose() { this.contentEl.empty(); }
}

class ModaleMentionsSources extends obsidian.Modal {
  constructor(app, greffon, lignes) {
    super(app);
    this.greffon = greffon;
    this.l = lignes || [];
    this.choix = new Set(this.l.map((_, i) => i));
    this.ecartees = new Set();
  }

  static raison(r) {
    return r === 'clé' ? tr('clé de citation') : r === 'auteur' ? tr('auteur et année') : tr('titre');
  }

  onOpen() {
    const { contentEl, modalEl } = this;
    modalEl.addClass('zfa-mentions-modale');
    const titre = tr('Sources mentionnées dans vos annotations');
    if (this.setTitle) this.setTitle(titre); else contentEl.createEl('h3', { text: titre });
    contentEl.createDiv({ cls: 'setting-item-description', text: tr('Votre commentaire cite une autre source de votre bibliothèque. Cochée, elle devient une source associée de l’annotation (propriété « sources-associées » et ligne « Voir aussi »). Écartée, elle ne vous sera plus proposée pour cette annotation.') });
    const liste = contentEl.createDiv({ cls: 'zfa-orphelins-liste' });
    const pied = contentEl.createDiv({ cls: 'modal-button-container' });
    const bouton = pied.createEl('button', { cls: 'mod-cta' });
    const maj = () => {
      bouton.setText(tr('Associer') + ' (' + this.choix.size + ')');
      bouton.disabled = !this.choix.size && !this.ecartees.size;
    };
    this.l.forEach((o, i) => {
      const ligne = liste.createEl('label', { cls: 'zfa-orphelins-ligne' });
      const c = ligne.createEl('input', { type: 'checkbox' });
      c.checked = true;
      c.addEventListener('change', () => {
        if (c.checked) this.choix.add(i); else this.choix.delete(i);
        maj();
      });
      const txt = ligne.createDiv({ cls: 'zfa-orphelins-texte' });
      txt.createDiv({ cls: 'zfa-orphelins-nom', text: o.titreAnnotation });
      txt.createDiv({ cls: 'zfa-orphelins-info', text: tr('Mentionne ') + '« ' + o.titre + ' » (' + ModaleMentionsSources.raison(o.raison) + ')' });
      const ouvrir = ligne.createEl('button', { cls: 'clickable-icon', attr: { 'aria-label': tr('Ouvrir l’annotation') } });
      obsidian.setIcon(ouvrir, 'file-text');
      ouvrir.addEventListener('click', (e) => { e.preventDefault(); this.app.workspace.getLeaf('tab').openFile(o.fichier); });
      const ecarter = ligne.createEl('button', { cls: 'clickable-icon', attr: { 'aria-label': tr('Écarter cette proposition') } });
      obsidian.setIcon(ecarter, 'x');
      ecarter.addEventListener('click', (e) => {
        e.preventDefault();
        const oui = !this.ecartees.has(i);
        if (oui) { this.ecartees.add(i); this.choix.delete(i); c.checked = false; } else this.ecartees.delete(i);
        c.disabled = oui;
        ligne.toggleClass('est-ecartee', oui);
        maj();
      });
    });
    pied.createEl('button', { text: tr('Annuler') }).onclick = () => this.close();
    pied.appendChild(bouton);
    bouton.onclick = async () => {
      bouton.disabled = true;
      const choix = [];
      this.l.forEach((ligne, i) => {
        if (this.choix.has(i)) choix.push({ ligne, action: 'associer' });
        else if (this.ecartees.has(i)) choix.push({ ligne, action: 'ecarter' });
      });
      const n = await this.greffon.appliquerMentions(choix);
      new obsidian.Notice(n + ' ' + tr('annotation(s) reliée(s) à une autre source.'));
      this.close();
    };
    maj();
  }

  onClose() { this.contentEl.empty(); }
}

// Les liens vers les notes conceptuelles à mettre au format de la phrase,
// note par note : cochée, la note est reprise.
class ModaleLiensConcepts extends obsidian.Modal {
  constructor(app, greffon, notes) {
    super(app);
    this.greffon = greffon;
    this.l = notes || [];
    this.choix = new Set(this.l.map((_, i) => i));
  }

  onOpen() {
    const { contentEl, modalEl } = this;
    modalEl.addClass('zfa-orphelins-modale');
    const titre = tr('Liens vers les notes conceptuelles');
    if (this.setTitle) this.setTitle(titre); else contentEl.createEl('h3', { text: titre });
    contentEl.createDiv({ cls: 'setting-item-description', text: tr('Chaque lien prend l’alias de sa note, sans majuscule en cours de phrase, comme un concept glissé dans le texte. Un libellé choisi à la main garde ses mots ; seule sa majuscule suit la phrase.') });
    const liste = contentEl.createDiv({ cls: 'zfa-orphelins-liste' });
    const pied = contentEl.createDiv({ cls: 'modal-button-container' });
    const bouton = pied.createEl('button', { cls: 'mod-cta' });
    const maj = () => {
      const n = this.l.filter((_, i) => this.choix.has(i)).reduce((t, o) => t + o.changements.length, 0);
      bouton.setText(tr('Mettre au format') + ' (' + n + ' ' + tr('lien(s)') + ')');
      bouton.disabled = !n;
    };
    this.l.forEach((o, i) => {
      const ligne = liste.createEl('label', { cls: 'zfa-orphelins-ligne' });
      const c = ligne.createEl('input', { type: 'checkbox' });
      c.checked = true;
      c.addEventListener('change', () => { if (c.checked) this.choix.add(i); else this.choix.delete(i); maj(); });
      const txt = ligne.createDiv({ cls: 'zfa-orphelins-texte' });
      txt.createDiv({ cls: 'zfa-orphelins-nom', text: o.fichier.basename });
      for (const ch of o.changements) txt.createDiv({ cls: 'zfa-orphelins-info', text: ch.avant + '  →  ' + ch.apres });
      const ouvrir = ligne.createEl('button', { cls: 'clickable-icon', attr: { 'aria-label': tr('Ouvrir la note') } });
      obsidian.setIcon(ouvrir, 'file-text');
      ouvrir.addEventListener('click', (e) => { e.preventDefault(); this.app.workspace.getLeaf('tab').openFile(o.fichier); });
    });
    pied.createEl('button', { text: tr('Annuler') }).onclick = () => this.close();
    pied.appendChild(bouton);
    bouton.onclick = async () => {
      bouton.disabled = true;
      const n = await this.greffon.uniformiserLiensConcepts(this.l.filter((_, i) => this.choix.has(i)).map((o) => o.fichier));
      new obsidian.Notice(n + ' ' + tr('lien(s) mis au format.'));
      this.close();
    };
    maj();
  }

  onClose() { this.contentEl.empty(); }
}

// Les notes jointes à un événement (leurs méthodes : 11k, tâches) : ce qui y
// est joint, à ouvrir ou détacher ; puis un onglet par type de note, une
// recherche, et un clic pour joindre. L'onglet choisi reste d'une fois à
// l'autre. Avec `o.tache`, la même fenêtre sert une tâche (depuis un de ses
// créneaux) : tout va dans ses « Ressources », pour tous ses créneaux.
class ModaleNotesEvenement extends obsidian.Modal {
  constructor(greffon, noteEv, o) {
    super(greffon.app);
    this.g = greffon;
    this.ev = noteEv;
    this.tache = (o && o.tache) || '';
    this.requete = '';
  }

  // Les gestes, selon la cible.
  _jointesDe() { return this.tache ? this.g.notesJointesTache(this.tache) : this.g.notesJointesDe(this.ev); }
  _joindre(it) { return this.tache ? this.g.joindreRessourceTache(this.tache, it) : this.g.joindreNoteEvenement(this.ev, it); }
  _detacher(j) { return this.tache ? this.g.detacherRessourceTache(this.tache, j) : this.g.detacherNoteEvenement(this.ev, j); }
  _deposer(fichiers) {
    return this.tache ? this.g.ajouterRessourcesTache(this.tache, fichiers) : this.g.joindreFichiersEvenement(this.ev, fichiers);
  }

  // « vendredi 20 novembre 2026, 9 h 00 à 18 h 00 », d'après la note.
  static quandLisible(fm) {
    const x = fm || {};
    const debut = String(x['Début'] || x.Date || '');
    const d = new Date(/T\d/.test(debut) ? debut : debut + 'T12:00');
    if (!debut || isNaN(d.getTime())) return '';
    const jour = d.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
    if (!/T\d/.test(debut)) return jour;
    const h = (z) => z.getHours() + ' h ' + String(z.getMinutes()).padStart(2, '0');
    const f = new Date(String(x.Fin || ''));
    return jour + ', ' + h(d) + (/T\d/.test(String(x.Fin || '')) && !isNaN(f.getTime()) ? tr(' à ') + h(f) : '');
  }

  onOpen() {
    const fm = (this.app.metadataCache.getFileCache(this.ev) || {}).frontmatter || {};
    this.modalEl.addClass('zfa-nj');
    this.setTitle(tr('Notes et fichiers joints'));
    const c = this.contentEl;
    const tete = c.createDiv({ cls: 'zfa-nj-evt' });
    tete.createDiv({ cls: 'zfa-nj-evt-titre', text: String(fm.Titre || [].concat(fm.aliases || [])[0] || this.ev.basename) });
    const quand = this.tache ? this.tache + tr(', pour tous ses créneaux') : ModaleNotesEvenement.quandLisible(fm);
    if (quand) tete.createDiv({ cls: 'zfa-nj-evt-quand', text: quand });
    this.zJointes = c.createDiv({ cls: 'zfa-nj-jointes' });
    // Une tâche ne se joint pas à une tâche : ses sous-tâches ont leur place.
    this.onglets = this.g.ongletsNotesJointes().filter((o) => !this.tache || o.type !== 'taches');
    if (!this.onglets.some((o) => o.id === ModaleNotesEvenement.onglet)) ModaleNotesEvenement.onglet = this.onglets[0].id;
    this.zOnglets = c.createDiv({ cls: 'zfa-nj-onglets' });
    this.recherche = c.createEl('input', { type: 'search', cls: 'zfa-nj-recherche', attr: { placeholder: tr('Rechercher…') } });
    this.recherche.addEventListener('input', () => { this.requete = this.recherche.value; this._liste(); });
    this.zListe = c.createDiv({ cls: 'zfa-nj-liste' });
    c.createDiv({ cls: 'zfa-nj-aide', text: tr('Glissez ici des notes ou des fichiers, du coffre ou du Finder.') });
    // Tout l'intérieur de la fenêtre reçoit les dépôts.
    this.g.brancherDepotRessources(this.modalEl, null, (fichiers) => {
      this._deposer(fichiers)
        .catch((e) => new obsidian.Notice(tr('Échec : ') + (e && e.message ? e.message : e)))
        .then(() => this._tout());
    });
    this._tout();
    setTimeout(() => this.recherche.focus(), 0);
  }

  _tout() {
    this.jointes = this._jointesDe();
    this._jointes();
    this._onglets();
    this._liste();
  }

  _icone(hote, icone, couleur) {
    const ic = hote.createSpan({ cls: 'zfa-nj-ic' });
    obsidian.setIcon(ic, icone || 'file-text');
    if (couleur) ic.style.color = couleur;
    return ic;
  }

  _ouvrir(f) {
    if (!f) return;
    this.close();
    // Un fichier qui n'est pas une note s'ouvre comme ailleurs dans Ariane
    // (OnlyOffice, lecteur PDF, ou l'application du Mac).
    if (f.extension !== 'md' && this.g.ouvrirFichierCoffre) { this.g.ouvrirFichierCoffre(f).catch(() => {}); return; }
    this.app.workspace.getLeaf('tab').openFile(f);
  }

  _jointes() {
    const z = this.zJointes;
    z.empty();
    if (!this.jointes.length) {
      z.createDiv({ cls: 'zfa-nj-vide', text: tr('Rien de joint pour l’instant.') });
      return;
    }
    z.createDiv({ cls: 'zfa-nj-section', text: tr('Jointes') + ' (' + this.jointes.length + ')' });
    for (const j of this.jointes) {
      const l = z.createDiv({ cls: 'zfa-nj-ligne est-jointe' });
      this._icone(l, j.icone, j.couleur);
      const t = l.createDiv({ cls: 'zfa-nj-txt' });
      t.createDiv({ cls: 'zfa-nj-titre', text: j.titre });
      if (j.sous) t.createDiv({ cls: 'zfa-nj-sous', text: j.sous });
      t.addEventListener('click', () => this._ouvrir(j.f));
      const x = l.createEl('button', { cls: 'clickable-icon', attr: { 'aria-label': this.tache ? tr('Détacher de la tâche') : tr('Détacher de l’événement') } });
      obsidian.setIcon(x, 'x');
      x.addEventListener('click', async () => {
        try { await this._detacher(j); } catch (e) { new obsidian.Notice(tr('Échec : ') + (e && e.message ? e.message : e)); }
        this._tout();
      });
    }
  }

  _onglets() {
    const z = this.zOnglets;
    z.empty();
    for (const o of this.onglets) {
      const b = z.createEl('button', { cls: 'zfa-nj-onglet' + (o.id === ModaleNotesEvenement.onglet ? ' est-actif' : '') });
      this._icone(b, o.icone, o.couleur);
      b.createSpan({ text: o.nom });
      b.addEventListener('click', () => {
        ModaleNotesEvenement.onglet = o.id;
        this._onglets();
        this._liste();
        this.recherche.focus();
      });
    }
  }

  _liste() {
    const z = this.zListe;
    z.empty();
    const onglet = this.onglets.find((o) => o.id === ModaleNotesEvenement.onglet) || this.onglets[0];
    const tous = this.g.candidatsNotesJointes(this.ev, onglet, this.jointes)
      .filter((it) => Ariane.correspondRecherche(it.titre + ' ' + it.sous + ' ' + it.f.basename, this.requete));
    if (!tous.length) {
      z.createDiv({ cls: 'zfa-nj-vide', text: this.requete ? tr('Rien ne correspond.') : tr('Rien à joindre dans cet onglet.') });
      return;
    }
    const MAX = 60;
    for (const it of tous.slice(0, MAX)) {
      const l = z.createDiv({ cls: 'zfa-nj-ligne est-candidate', attr: { 'aria-label': this.tache ? tr('Joindre à la tâche') : tr('Joindre à l’événement') } });
      this._icone(l, it.type === 'fichier' ? Ariane.iconeFichier(it.f.extension) : 'plus', '');
      const t = l.createDiv({ cls: 'zfa-nj-txt' });
      t.createDiv({ cls: 'zfa-nj-titre', text: it.titre });
      if (it.sous) t.createDiv({ cls: 'zfa-nj-sous', text: it.sous });
      l.addEventListener('click', async () => {
        try { await this._joindre(it); } catch (e) { new obsidian.Notice(tr('Échec : ') + (e && e.message ? e.message : e)); }
        this._tout();
      });
    }
    if (tous.length > MAX) z.createDiv({ cls: 'zfa-nj-vide', text: (tous.length - MAX) + tr(' autres : précisez la recherche.') });
  }

  onClose() { this.contentEl.empty(); }
}

//#endregion 20 · Modales secondaires

