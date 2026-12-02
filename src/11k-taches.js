
// ── avecTaches ────────────────────────────────────────────────────────────
// Domaine : tâches (frise, canevas, calendrier).
// Lecture et écriture des notes de tâche, index ref→fichier, ressources,
// fusion, séances, habillage des notes, temps de travail. La synchronisation
// des agendas (11x), les notes d'événements (11y) et le journal des tâches
// (11r) ont leur propre mixin.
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
    const ranger = (el, rangEl) => { el.style.order = String(rangEl); };
    const pre = this.settings.prefixeTaches || '';
    for (const row of cont.querySelectorAll('.metadata-property')) {
      const cpt = row.dataset.zfaConcept || '';
      const cleBrute = String(row.dataset.propertyKey || '').toLowerCase();
      row.classList.toggle('zfa-note-tache-cle', cpt === 'famille');
      if (cpt === 'famille') { ranger(row, 0); continue; }
      const technique = Ariane.proprieteTechnique(cpt, Ariane.cleFamilleNue(cleBrute, pre));
      row.classList.toggle('zfa-prop-technique', technique);
      if (technique) { ranger(row, 901); aTechnique = true; continue; }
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
      if (estFamille) { ranger(row, 700); row.dataset.zfaGroupe = 'famille'; if (!row.classList.contains('zfa-champ-famille-masque')) aFamille = true; continue; }
      ranger(row, 950);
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
      ranger(h, 699);
    }
    // Les propriétés techniques, repliées derrière un seul titre.
    cont.classList.toggle('zfa-details-ouverts', !!this._detailsTacheOuverts);
    let d = cont.querySelector(':scope > .zfa-note-tache-details');
    if (!aTechnique) { if (d) d.remove(); return; }
    if (!d) {
      d = cont.createDiv({ cls: 'zfa-note-tache-groupe zfa-note-tache-details', text: tr('Détails techniques') });
      d.dataset.zfaGroupe = 'details';
      ranger(d, 900);
      d.addEventListener('click', () => {
        this._detailsTacheOuverts = !this._detailsTacheOuverts;
        this.habillerNotesTache();
      });
    }
  }

  // L'ancien réglage « CSS personnalisé », injecté par Ariane : son contenu
  // devient un extrait CSS d'Obsidian (Réglages, Apparence), une fois.
  async migrerCssPersonnalise() {
    const css = String(this.settings.cssPersonnalise || '');
    if (!css.trim() || surMobile()) return;
    try {
      const a = this.app.vault.adapter;
      const dossier = obsidian.normalizePath(this.app.vault.configDir + '/snippets');
      if (!(await a.exists(dossier))) await a.mkdir(dossier);
      const chemin = dossier + '/ariane-css-personnalise.css';
      if (!(await a.exists(chemin))) await a.write(chemin, css);
      this.settings.cssPersonnalise = '';
      await this.saveSettings();
      new obsidian.Notice(tr('Votre CSS personnalisé est devenu l’extrait « ariane-css-personnalise » : activez-le dans les réglages d’Obsidian, Apparence.'), 0);
    } catch (e) { console.warn('[Ariane] CSS personnalisé :', e); }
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

  //#endregion Ariane · tâches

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
    const dossier = this.dossierGreffon;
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
