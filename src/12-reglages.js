//#region 12 · ArianeSettingTab
// ═══════════════════════════════════════════════════════════════════════════
//  12 · ARIANESETTINGTAB
//  L'onglet de réglages du greffon : Accueil, Modules, puis un onglet par
//  module actif, composé (COMPOSITION) des rubriques que dessinent les
//  méthodes ongletGeneral, ongletAnnotations, ongletTaches… ; les rubriques
//  expertes sous « Réglages avancés ». Un champ de recherche en tête, plus
//  les fabriques de tableaux de familles.
// ═══════════════════════════════════════════════════════════════════════════

class ArianeSettingTab extends obsidian.PluginSettingTab {
  constructor(app, plugin) {
    super(app, plugin);
    this.plugin = plugin;
  }

  // La composition des onglets. Après « Accueil » et « Modules », un onglet
  // par module actif : ses rubriques, prises par leur titre dans la méthode
  // qui les dessine ; celles d'« avance » sont rangées à part, sous
  // « Réglages avancés ». Puis les onglets communs. Un titre est en français :
  // il est traduit au moment de la comparaison. « * » : la méthode entière.
  static get COMPOSITION() {
    return [
      { id: 'annotations', module: 'annotations', icone: 'highlighter',
        rubriques: [['ongletAnnotations', 'Atomisation'], ['ongletGeneral', 'Automatisation'], ['ongletAnnotations', 'Contenu des notes']],
        avance: [['ongletAnnotations', 'Nommage des annotations'], ['ongletAnnotations', 'Références et auteurs'],
          ['ongletCitations', 'Graphe'], ['ongletAvance', 'Notes de référence provisoires']] },
      { id: 'citations', module: 'citations', icone: 'quote',
        rubriques: [['ongletCitations', 'Glisser-déposer et notes de bas de page'], ['ongletCitations', 'Repliement des citations'],
          ['ongletCitations', 'Bibliographies citées']],
        avance: [['ongletCitations', 'Citations indirectes']] },
      { id: 'export', module: 'export', icone: 'file-output',
        rubriques: [['ongletExport', 'Mise en forme du document']],
        avance: [['ongletExport', 'Styles du modèle employés'], ['ongletExport', 'Référence de la note']] },
      { id: 'familles', module: 'familles', icone: 'folder-tree',
        rubriques: [['ongletFamilles', 'Familles de notes'], ['ongletEcriture', 'Aparté et noms codés']] },
      { id: 'typographie', module: 'typographie', icone: 'type', rubriques: [['ongletEcriture', 'Typographie']] },
      { id: 'suggestions', module: 'suggestions', icone: 'sparkles',
        rubriques: [['ongletSuggestions', "Suggestions dynamiques d'annotations"]],
        avance: [['ongletSuggestions', 'Moteur de pertinence'], ['ongletSuggestions', 'Reclassement par modèle de langue'],
          ['ongletSuggestions', 'Maintenance']] },
      { id: 'barre', module: 'barre', icone: 'pen-line',
        rubriques: [['ongletBarre', 'La barre'], ['ongletBarre', 'Les boutons']], avance: [['ongletBarre', 'Couleurs proposées']] },
      { id: 'commentaires', module: 'commentaires', icone: 'message-square',
        rubriques: [['ongletCommentaires', 'Commentaires en marge']] },
      { id: 'paragraphes', module: 'paragraphes', icone: 'list-ordered',
        rubriques: [['ongletParagraphes', 'Paragraphes']] },
      { id: 'manuscrites', module: 'manuscrites', icone: 'notebook-pen',
        rubriques: [['ongletManuscrites', 'Notes manuscrites']] },
      { id: 'sauvegarde', module: 'sauvegarde', icone: 'archive',
        rubriques: [['ongletSauvegarde', 'Sauvegarde']] },
      { id: 'taches', module: 'taches', icone: 'list-checks',
        rubriques: [['ongletTaches', 'Tâches'], ['ongletTaches', 'Familles de tâches'], ['ongletTaches', 'Tableau de bord'],
          ['ongletVues', 'Calendrier'], ['ongletVues', 'Vue Frise']],
        avance: [['ongletTaches', 'Clés des propriétés de tâche'], ['ongletTaches', 'Note de tâche']] },
      { id: 'canevas', module: 'canevas', icone: 'layout-dashboard', rubriques: [['ongletVues', 'Canevas']] },
      { id: 'rappels', module: 'rappels', icone: 'bell',
        rubriques: [['ongletTaches', 'Rappels'], ['ongletTaches', 'Agenda en fond'], ['ongletTaches', 'Apple Agenda']] },
      { id: 'temps', module: 'temps', icone: 'timer',
        rubriques: [['ongletTemps', 'Compteur'], ['ongletTemps', "Chronologie d'activité"],
          ['ongletTemps', "Activité hors d'Obsidian (ActivityWatch)"]],
        avance: [['ongletTemps', 'iPhone'], ['ongletTemps', 'Micro-interruptions']] },
      { id: 'correcteur', module: 'correcteur', icone: 'spell-check', rubriques: [['ongletEcriture', 'Correcteur Apple']] },
      { id: 'schemas', module: 'schemas', icone: 'shapes',
        rubriques: [['ongletVues', 'Vocabulaire des schémas'], ['ongletVues', 'Export SVG des schémas']] },
      { id: 'publication', module: 'publication', icone: 'globe', rubriques: [['ongletExport', 'Publication du site']] },
      // Toute l'IA dans un seul onglet : les comptes, l'IA de chaque
      // fonction, puis l'assistant (si son module est actif), la proximité
      // des notes (suggestions), l'activité. Un troisième terme : le module
      // dont dépend la rubrique.
      { id: 'ia', nom: 'IA', icone: 'bot',
        rubriques: [['ongletIA', 'Comptes et services'], ['ongletIA', 'L’IA de chaque fonction'],
          ['ongletAssistant', 'Assistant IA', 'assistant'], ['ongletIA', 'Proximité des notes', 'suggestions'],
          ['ongletIA', "IA de l'activité"]] },
      { id: 'greffons', nom: 'Greffons liés', icone: 'plug', rubriques: [['ongletGreffons', '*']] },
      { id: 'avance', nom: 'Avancé', icone: 'wrench',
        rubriques: [['ongletAnnotations', 'Dossiers des productions'], ['ongletGeneral', 'Maintenance'], ['ongletVues', 'Icônes des vues de base']] },
    ];
  }

  // Les onglets affichés : [nom, icône, (conteneur) => rendu].
  _onglets(s, maj) {
    const rendus = new Map();   // méthode -> tranches, le temps d'un affichage
    const tranches = (meth) => {
      if (!rendus.has(meth)) {
        const tmp = this.containerEl.createDiv();
        tmp.style.display = 'none';
        try { this[meth](tmp, s, maj); } catch (e) { console.warn('[Ariane] réglages, ' + meth + ' :', e); }
        rendus.set(meth, this._decouper(tmp));
        tmp.remove();
      }
      return rendus.get(meth);
    };
    const poser = (c, meth, titre, avance) => {
      const liste = tranches(meth);
      const choisies = titre === '*' ? liste : liste.filter((ch) => ch.titre === tr(titre) || ch.titre === titre);
      for (const ch of choisies) {
        ch.els.forEach((el, k) => {
          // Une rubrique avancée garde son titre, mais ne fait plus un sous-onglet.
          if (avance && k === 0 && el.classList && el.classList.contains('setting-item-heading')) {
            el.classList.remove('setting-item-heading', 'zfa-sous-titre');
            el.classList.add('zfa-rubrique-avancee');
          }
          c.appendChild(el);
        });
      }
    };
    const onglets = [
      [tr('Accueil'), 'home', (c) => this.ongletAccueil(c, s, maj)],
      [tr('Modules'), 'blocks', (c) => this.ongletModules(c, s, maj)],
    ];
    const noms = new Map(MODULES_ARIANE.map((m) => [m.id, m.nom]));
    for (const def of ArianeSettingTab.COMPOSITION) {
      if (def.module && !this.plugin.module(def.module)) continue;
      onglets.push([tr(def.nom || noms.get(def.module)), def.icone, (c) => {
        for (const [meth, titre, mod] of def.rubriques) if (!mod || this.plugin.module(mod)) poser(c, meth, titre, false);
        if (def.avance && def.avance.length) {
          this._section(c, tr('Réglages avancés'), tr('À ne modifier qu’en connaissance de cause : les valeurs par défaut conviennent à la plupart des usages.'));
          for (const [meth, titre] of def.avance) poser(c, meth, titre, true);
        }
      }]);
    }
    return onglets;
  }

  // ── Accueil ──
  //  Ce qu'Ariane fait, ce qui est prêt et ce qui manque, puis les portes :
  //  présentation, tutoriel, modules. Et la langue.
  ongletAccueil(c, s, maj) {
    this._section(c, tr('Bienvenue'));
    this._aide(c, tr("Ariane relie vos annotations Zotero à votre écriture : chaque surlignage commenté devient une note, que vous glissez dans votre texte pour le citer ; la bibliographie et l'export Word suivent. Le reste (tâches, temps, canevas…) s'ajoute à la carte, dans l'onglet Modules."));
    const portes = new obsidian.Setting(c).setName(tr('Pour commencer'));
    if (typeof this.plugin.ouvrirPresentation === 'function') {
      portes.addButton((b) => b.setButtonText(tr('Ouvrir la présentation')).setCta()
        .onClick(() => { this.app.setting.close(); this.plugin.ouvrirPresentation(); }));
    }
    if (typeof this.plugin.creerTutoriel === 'function') {
      portes.addButton((b) => b.setButtonText(tr('Lancer le tutoriel'))
        .onClick(() => { this.app.setting.close(); this.plugin.creerTutoriel(); }));
    }
    portes.addButton((b) => b.setButtonText(tr('Choisir les modules')).onClick(() => {
      this._ongletActif = 1;
      this.display();
    }));

    this._section(c, tr('Ce qui est prêt'));
    const etat = (nom, ok, desc) => {
      const st = new obsidian.Setting(c).setName((ok ? '✓ ' : '○ ') + nom).setDesc(desc);
      st.settingEl.addClass('zfa-etat-greffon', ok ? 'est-actif' : 'est-absent');
      return st;
    };
    for (const e of this.plugin.etatPrerequis()) etat(tr(e.nom), e.ok, tr(e.ok ? e.siOk : e.sinon));
    const r = new obsidian.Setting(c).addButton((b) => b.setButtonText(tr('Vérifier de nouveau')).onClick(() => this.display()));
    r.settingEl.addClass('zfa-reglages-sans-nom');

    const mieux = [['ongletGeneral', 'Langue'], ['ongletGeneral', 'Affichage des notes']];
    const tmp = c.createDiv();
    tmp.style.display = 'none';
    this.ongletGeneral(tmp, s, maj);
    for (const ch of this._decouper(tmp)) if (mieux.some(([, titre]) => ch.titre === tr(titre))) for (const el of ch.els) c.appendChild(el);
    tmp.remove();
  }

  // ── Modules ──
  //  Un interrupteur par module ; les dépendances suivent ; « Appliquer »
  //  enregistre et recharge Ariane. Les profils remplissent les interrupteurs.
  ongletModules(c, s, maj) {
    const actifs = Array.isArray(s.modules) ? s.modules : PROFILS_ARIANE.tout;
    if (!this._modulesVoulus) this._modulesVoulus = new Set(actifs);
    const voulus = this._modulesVoulus;
    const mac = !!(obsidian.Platform && obsidian.Platform.isMacOS);
    const change = () => {
      const a = new Set(Ariane.modulesAvecDependances([...voulus]));
      const b = new Set(Ariane.modulesAvecDependances(actifs));
      return a.size !== b.size || [...a].some((x) => !b.has(x));
    };
    this._section(c, tr('Modules'));
    this._aide(c, tr("Le cœur, l'intégration des annotations Zotero et des citations, est toujours actif. Le reste s'active à la carte : un module coupé ne charge rien, ni commande, ni panneau, ni réglage. Appliquer recharge Ariane, en une seconde."));
    const mobile = surMobile();
    if (mobile) this._aide(c, tr('Sur téléphone, les modules choisis ici valent aussi pour l’ordinateur : les réglages sont partagés par le coffre.'));
    const profils = new obsidian.Setting(c).setName(tr('Profils')).setDesc(tr('Un point de départ ; chaque module reste réglable ensuite.'));
    for (const [id, nom] of [['zotero', 'Zotero et écriture'], ['these', 'Gestion de la thèse'], ['tout', 'Tout']]) {
      profils.addButton((b) => b.setButtonText(tr(nom)).onClick(() => {
        voulus.clear();
        for (const m of PROFILS_ARIANE[id]) voulus.add(m);
        this.display();
      }));
    }
    const pied = new obsidian.Setting(c)
      .setName(change() ? tr('Changements en attente') : tr('Aucun changement'))
      .setDesc(change() ? tr('Appliquer enregistre ce choix et recharge Ariane.') : '')
      .addButton((b) => {
        b.setButtonText(tr('Appliquer')).setCta().setDisabled(!change()).onClick(async () => {
          const liste = [...voulus];
          this._modulesVoulus = null;
          new obsidian.Notice(tr('Ariane se recharge avec les modules choisis…'));
          this.app.setting.close();
          await this.plugin.appliquerModules(liste);
        });
      })
      .addExtraButton((b) => b.setIcon('rotate-ccw').setTooltip(tr('Annuler les changements')).onClick(() => {
        this._modulesVoulus = null;
        this.display();
      }));
    pied.settingEl.addClass('zfa-modules-pied');
    const groupes = [
      ['Le cœur', MODULES_ARIANE.filter((m) => m.coeur)],
      ['Écriture et recherche', MODULES_ARIANE.filter((m) => ['export', 'familles', 'typographie', 'suggestions', 'barre', 'commentaires', 'assistant', 'paragraphes', 'correcteur', 'schemas'].includes(m.id))],
      ['Gestion de la thèse', MODULES_ARIANE.filter((m) => ['taches', 'canevas', 'rappels', 'temps'].includes(m.id))],
      ['Liens et diffusion', MODULES_ARIANE.filter((m) => ['claude', 'publication'].includes(m.id))],
    ];
    const noms = new Map(MODULES_ARIANE.map((m) => [m.id, tr(m.nom)]));
    for (const [titre, liste] of groupes) {
      this._sousTitre(c, tr(titre));
      for (const m of liste) {
        const desc = [tr(m.description)];
        if (m.dependances.length) desc.push(tr('Demande : ') + m.dependances.map((d) => noms.get(d)).join(', ') + '.');
        if (m.macSeul) desc.push(tr('Mac uniquement.'));
        if (m.macSeul && !mac && m.horsMac) desc.push(tr(m.horsMac));
        if (m.bureauSeul && mobile) desc.push(tr(m.horsBureau || 'Ordinateur uniquement.'));
        const st = new obsidian.Setting(c).setName(noms.get(m.id)).setDesc(desc.join(' '));
        st.settingEl.addClass('zfa-module');
        if (m.coeur) { st.addExtraButton((b) => b.setIcon('lock').setTooltip(tr('Toujours actif')).setDisabled(true)); continue; }
        st.addToggle((tg) => {
          tg.setValue(voulus.has(m.id) && (mac || !m.macSeul) && !(mobile && m.bureauSeul));
          if ((m.macSeul && !mac) || (mobile && m.bureauSeul)) tg.setDisabled(true);
          tg.onChange((v) => {
            if (v) {
              for (const id of Ariane.modulesAvecDependances([m.id])) voulus.add(id);
            } else {
              voulus.delete(m.id);
              for (const id of Ariane.modulesDependants(m.id, [...voulus])) voulus.delete(id);
            }
            this.display();
          });
        });
      }
    }
  }

  // Coupe le contenu d'un onglet en tranches délimitées par ses titres de
  // section (Setting.setHeading -> .setting-item-heading).
  _decouper(hote) {
    const chunks = [];
    let cur = { titre: null, els: [] };
    for (const el of Array.from(hote.children)) {
      if (el.classList && el.classList.contains('setting-item-heading')) {
        if (cur.els.length || cur.titre !== null) chunks.push(cur);
        const nomEl = el.querySelector('.setting-item-name');
        cur = { titre: nomEl ? nomEl.textContent : '', els: [] };
        el.addClass('zfa-sous-titre');
      }
      cur.els.push(el);
    }
    if (cur.els.length) chunks.push(cur);
    // Un préambule sans titre est rattaché à la première section titrée.
    if (chunks.length > 1 && chunks[0].titre === null) {
      chunks[1].els = chunks[0].els.concat(chunks[1].els);
      chunks.shift();
    }
    return chunks;
  }

  display() {
    const { containerEl } = this;
    containerEl.empty();
    const s = this.plugin.settings;
    const maj = async () => this.plugin.saveSettings();
    const onglets = this._onglets(s, maj);
    if (typeof this._ongletActif !== 'number' || this._ongletActif >= onglets.length) this._ongletActif = 0;
    this._sousOngletActif = this._sousOngletActif || {};

    // La recherche, en tête : elle remplace les onglets tant qu'elle est remplie.
    const champ = containerEl.createDiv({ cls: 'zfa-reglages-recherche' });
    obsidian.setIcon(champ.createSpan({ cls: 'zfa-reglages-recherche-ic' }), 'search');
    const saisie = champ.createEl('input', { type: 'search', attr: { placeholder: tr('Chercher un réglage') } });
    saisie.value = this._recherche || '';
    // Rangée 1 : les onglets, icône et nom.
    const barre = containerEl.createDiv({ cls: 'zfa-onglets zfa-onglets-primaire' });
    // Rangée 2 : sous-onglets, un par section (titre en gras) de l'onglet actif.
    const sousBarre = containerEl.createDiv({ cls: 'zfa-sous-onglets' });
    const corps = containerEl.createDiv({ cls: 'zfa-reglages-corps' });

    const decouper = (hote) => this._decouper(hote);

    const rendreSous = (chunks, prim) => {
      sousBarre.empty();
      corps.empty();
      if (chunks.length <= 1) {
        sousBarre.style.display = 'none';
        for (const ch of chunks) for (const el of ch.els) corps.appendChild(el);
        return;
      }
      sousBarre.style.display = '';
      let sel = this._sousOngletActif[prim] || 0;
      if (sel >= chunks.length) sel = 0;
      chunks.forEach((ch, k) => {
        const b = sousBarre.createEl('button', { cls: 'zfa-sous-onglet',
          text: ch.titre || tr('Général') });
        b.toggleClass('is-active', k === sel);
        b.onclick = () => { this._sousOngletActif[prim] = k; rendreSous(chunks, prim); };
      });
      for (const el of chunks[sel].els) corps.appendChild(el);
    };

    const rendre = (i) => {
      this._ongletActif = i;
      barre.style.display = '';
      Array.from(barre.children).forEach((b, k) => b.toggleClass('is-active', k === i));
      const tmp = containerEl.createDiv();
      tmp.style.display = 'none';
      onglets[i][2](tmp);
      const chunks = decouper(tmp);
      rendreSous(chunks, i);
      tmp.remove();
    };

    // La recherche : tous les onglets sont construits, et seuls les réglages
    // dont le nom ou la description contient le texte cherché restent, sous
    // le nom de leur onglet et de leur section.
    const chercher = (q) => {
      barre.style.display = 'none';
      sousBarre.style.display = 'none';
      corps.empty();
      let n = 0;
      onglets.forEach(([nom], i) => {
        const tmp = containerEl.createDiv();
        tmp.style.display = 'none';
        try { onglets[i][2](tmp); } catch (e) { tmp.remove(); return; }
        let section = '';
        let posee = '';
        for (const el of Array.from(tmp.children)) {
          if (el.classList.contains('setting-item-heading')) {
            const ne = el.querySelector('.setting-item-name');
            section = ne ? ne.textContent : '';
            continue;
          }
          if (!el.classList.contains('setting-item')) continue;
          if (!el.textContent.toLowerCase().includes(q)) continue;
          const ou = nom + (section ? ' : ' + section : '');
          if (ou !== posee) {
            posee = ou;
            const t = corps.createDiv({ cls: 'zfa-reglages-trouve' });
            t.setText(ou);
            t.onclick = () => { saisie.value = ''; this._recherche = ''; rendre(i); };
          }
          corps.appendChild(el);
          n++;
        }
        tmp.remove();
      });
      if (!n) corps.createDiv({ cls: 'setting-item-description', text: tr('Aucun réglage ne correspond.') });
    };

    onglets.forEach(([nom, icone], i) => {
      const b = barre.createEl('button', { cls: 'zfa-onglet' });
      obsidian.setIcon(b.createSpan({ cls: 'zfa-onglet-icone' }), icone);
      b.createSpan({ cls: 'zfa-onglet-nom', text: nom });
      b.onclick = () => rendre(i);
    });
    saisie.addEventListener('input', () => {
      this._recherche = saisie.value;
      const q = saisie.value.trim().toLowerCase();
      if (q.length >= 2) chercher(q); else rendre(this._ongletActif);
    });
    const q0 = (this._recherche || '').trim().toLowerCase();
    if (q0.length >= 2) chercher(q0); else rendre(this._ongletActif);
  }


  /* ---------------- Table des familles de notes (réglages) --------------- */

  // Une ligne par famille, réordonnable au glisser-déposer. C'est le cœur de
  // la généralisation : plus aucun type de note n'est nommé dans le code, tout
  // vient d'ici.
  _tableFamilles(parent, s, maj) {
    const rendre = () => {
      hote.empty();
      const familles = Array.isArray(s.famillesNotes) ? s.famillesNotes : (s.famillesNotes = []);
      if (!familles.length) {
        hote.createDiv({ cls: 'zfa-fam-vide', text: tr("Aucune famille. Ajoutez-en une, ou laissez Ariane proposer celles de votre coffre.") });
      }
      familles.forEach((f, i) => {
        const ligne = hote.createDiv({ cls: 'zfa-fam' });
        ligne.setAttribute('draggable', 'true');

        // Réordonnancement : on ne transporte que le rang, jamais l'objet.
        ligne.addEventListener('dragstart', (ev) => {
          ev.dataTransfer.setData('text/zfa-famille', String(i));
          ev.dataTransfer.effectAllowed = 'move';
          ligne.addClass('zfa-fam-glissee');
        });
        ligne.addEventListener('dragend', () => ligne.removeClass('zfa-fam-glissee'));
        ligne.addEventListener('dragover', (ev) => {
          if (!ev.dataTransfer.types.includes('text/zfa-famille')) return;
          ev.preventDefault(); ligne.addClass('zfa-fam-cible');
        });
        ligne.addEventListener('dragleave', () => ligne.removeClass('zfa-fam-cible'));
        ligne.addEventListener('drop', async (ev) => {
          ligne.removeClass('zfa-fam-cible');
          const depuis = parseInt(ev.dataTransfer.getData('text/zfa-famille'), 10);
          if (isNaN(depuis) || depuis === i) return;
          ev.preventDefault();
          const [x] = familles.splice(depuis, 1);
          familles.splice(i, 0, x);
          await maj(); rendre();
        });

        const tete = ligne.createDiv({ cls: 'zfa-fam-tete' });
        const poignee = tete.createSpan({ cls: 'zfa-fam-poignee' });
        obsidian.setIcon(poignee, 'grip-vertical');
        poignee.setAttribute('aria-label', tr('Glisser pour réordonner'));

        const nom = tete.createEl('input', { cls: 'zfa-fam-nom', type: 'text' });
        nom.placeholder = tr('Nom de la famille');
        nom.value = f.nom || '';
        nom.onchange = async () => { f.nom = nom.value.trim(); await maj(); };

        const pastille = tete.createEl('input', { cls: 'zfa-fam-couleur', type: 'color' });
        pastille.value = f.couleur || '#888888';
        pastille.setAttribute('aria-label', tr('Couleur dans le panneau de suggestions'));
        pastille.onchange = async () => { f.couleur = pastille.value; await maj(); };

        const icone = tete.createEl('input', { cls: 'zfa-fam-icone', type: 'text' });
        icone.placeholder = tr('icône');
        icone.value = f.icone || '';
        icone.setAttribute('aria-label', tr("Nom d'icône Lucide, ex. « book »"));
        icone.onchange = async () => { f.icone = icone.value.trim(); await maj(); };

        const monter = tete.createEl('button', { cls: 'zfa-fam-bouton' });
        obsidian.setIcon(monter, 'chevron-up');
        monter.setAttribute('aria-label', tr('Monter'));
        monter.onclick = async () => {
          if (i === 0) return;
          familles.splice(i - 1, 0, familles.splice(i, 1)[0]); await maj(); rendre();
        };
        const descendre = tete.createEl('button', { cls: 'zfa-fam-bouton' });
        obsidian.setIcon(descendre, 'chevron-down');
        descendre.setAttribute('aria-label', tr('Descendre'));
        descendre.onclick = async () => {
          if (i >= familles.length - 1) return;
          familles.splice(i + 1, 0, familles.splice(i, 1)[0]); await maj(); rendre();
        };
        const suppr = tete.createEl('button', { cls: 'zfa-fam-bouton zfa-fam-suppr' });
        obsidian.setIcon(suppr, 'trash-2');
        suppr.setAttribute('aria-label', tr('Retirer cette famille'));
        suppr.onclick = async () => { familles.splice(i, 1); await maj(); rendre(); this.plugin.decorerExplorateur(); };

        const corps = ligne.createDiv({ cls: 'zfa-fam-corps' });
        const champ = (libelle, valeur, aide, sur) => {
          const bloc = corps.createDiv({ cls: 'zfa-fam-champ' });
          bloc.createEl('label', { text: libelle });
          const e = bloc.createEl('input', { type: 'text' });
          e.value = valeur; e.placeholder = aide;
          e.onchange = async () => { await sur(e.value); };
          return e;
        };
        champ(tr('Dossiers'), (f.dossiers || []).join(', '),
          tr('un ou plusieurs, séparés par des virgules'),
          async (v) => {
            f.dossiers = v.split(',').map((x) => x.trim().replace(/^\/+|\/+$/g, '')).filter(Boolean);
            await maj(); this.plugin.invaliderIndexSuggestions(); this.plugin.decorerExplorateur();
          });
        champ(tr('Préfixe'), f.prefixe || '', 'ex. NC-  (facultatif)',
          async (v) => { f.prefixe = v.trim(); await maj(); });

        const cases = ligne.createDiv({ cls: 'zfa-fam-cases' });
        const bascule = (libelle, cle, aide, apres) => {
          const et = cases.createEl('label', { cls: 'zfa-fam-case' });
          const cb = et.createEl('input', { type: 'checkbox' });
          cb.checked = !!f[cle];
          et.createSpan({ text: libelle });
          if (aide) et.setAttribute('aria-label', aide);
          cb.onchange = async () => { f[cle] = cb.checked; await maj(); if (apres) apres(); };
        };
        bascule(tr('Aparté'), 'aparte', tr("Afficher le titre après un lien vers une note de cette famille"));
        bascule(tr('Suggestions'), 'suggestions', tr('Ces notes nourrissent le panneau de suggestions'),
          () => this.plugin.invaliderIndexSuggestions());
        bascule(tr('Chasse fixe'), 'monospace', tr("Police à largeur fixe dans l'explorateur"),
          () => this.plugin.decorerExplorateur());
        bascule(tr('Alias'), 'alias', tr("Afficher l'alias plutôt que le nom de fichier"),
          () => this.plugin.decorerExplorateur());
      });
    };

    const hote = parent.createDiv({ cls: 'zfa-familles' });
    const barre = parent.createDiv({ cls: 'zfa-fam-barre' });
    new obsidian.Setting(barre)
      .addButton((b) => b.setButtonText(tr('Ajouter une famille')).setCta().onClick(async () => {
        (s.famillesNotes = s.famillesNotes || []).push({
          nom: '', dossiers: [], prefixe: '', aparte: true,
          suggestions: false, couleur: '', icone: '', monospace: false, alias: false,
        });
        await maj(); rendre();
      }))
      .addButton((b) => b.setButtonText(tr('Proposer depuis mon coffre')).onClick(async () => {
        const proposees = this.plugin.familiesProposees();
        if (!proposees.length) { new obsidian.Notice(tr('Aucun dossier à proposer.')); return; }
        s.famillesNotes = (s.famillesNotes || []).concat(proposees);
        await maj(); rendre();
        new obsidian.Notice(proposees.length + ' famille(s) proposée(s), à ajuster.');
      }));
    rendre();
  }

  // Éditeur de lignes : chaque ligne a ses champs (couleur, texte), se
  // déplace et se supprime ; « Ajouter » en crée une. `o.ecrire` reçoit la
  // liste à chaque changement ; la liste ne se redessine qu'à l'ajout, au
  // déplacement et à la suppression, pour ne pas voler le curseur en cours de
  // saisie.
  _editeurLignes(c, o) {
    const hote = c.createDiv({ cls: 'zfa-lignes' });
    let lignes = o.lire();
    const enregistrer = () => o.ecrire(lignes);
    const dessiner = () => {
      hote.empty();
      lignes.forEach((l, i) => {
        const row = hote.createDiv({ cls: 'zfa-lignes-l' });
        for (const ch of o.champs) {
          if (ch.type === 'choix') {
            const sel = row.createEl('select', { cls: 'dropdown zfa-lignes-choix' });
            if (ch.largeur) sel.style.width = ch.largeur;
            const opts = ch.options();
            const v = l[ch.cle] || '';
            if (v && !opts.some((x) => x[0] === v)) opts.push([v, v]);
            for (const [val, lib] of opts) sel.createEl('option', { value: val, text: lib });
            sel.value = v;
            sel.onchange = () => { l[ch.cle] = sel.value; enregistrer(); };
            continue;
          }
          if (ch.type === 'couleur') {
            const inp = row.createEl('input', { type: 'color', cls: 'zfa-lignes-couleur' });
            inp.value = /^#[0-9a-f]{6}$/i.test(l[ch.cle] || '') ? l[ch.cle] : '#888888';
            inp.oninput = () => { l[ch.cle] = inp.value; };
            inp.onchange = () => { l[ch.cle] = inp.value; enregistrer(); };
            continue;
          }
          const inp = row.createEl('input', { type: 'text', cls: 'zfa-lignes-texte' + (ch.large ? ' est-large' : ''),
            attr: { placeholder: ch.place || '' } });
          if (ch.largeur) inp.style.width = ch.largeur;
          inp.value = l[ch.cle] || '';
          inp.oninput = () => { l[ch.cle] = inp.value; };
          inp.onchange = () => enregistrer();
        }
        const outils = row.createDiv({ cls: 'zfa-lignes-outils' });
        const bt = (icone, libelle, faire, inactif) => {
          const b = outils.createDiv({ cls: 'clickable-icon' + (inactif ? ' is-disabled' : ''), attr: { 'aria-label': libelle } });
          obsidian.setIcon(b, icone);
          b.onclick = () => { if (!inactif) faire(); };
        };
        bt('arrow-up', tr('Monter'), () => { [lignes[i - 1], lignes[i]] = [lignes[i], lignes[i - 1]]; enregistrer(); dessiner(); }, i === 0);
        bt('arrow-down', tr('Descendre'), () => { [lignes[i + 1], lignes[i]] = [lignes[i], lignes[i + 1]]; enregistrer(); dessiner(); }, i === lignes.length - 1);
        bt('trash-2', tr('Supprimer'), () => { lignes.splice(i, 1); enregistrer(); dessiner(); });
      });
      const ajout = hote.createEl('button', { cls: 'zfa-lignes-ajout' });
      obsidian.setIcon(ajout.createSpan({ cls: 'zfa-lignes-ajout-ic' }), 'plus');
      ajout.createSpan({ text: o.ajout || tr('Ajouter') });
      ajout.onclick = () => {
        lignes.push(o.nouvelle());
        dessiner();
        const champs = hote.querySelectorAll('.zfa-lignes-l:last-of-type input[type=text]');
        if (champs[0]) champs[0].focus();
      };
    };
    dessiner();
  }

  // Une fonction de FONCTIONS_IA : son fournisseur, son modèle, un essai.
  // La première retouche fige toutes les fonctions dans iaFonctions, chacune
  // avec ce qu'elle suivait : les autres ne bougent donc pas.
  _ligneIA(c, s, maj, def) {
    const g = this.plugin;
    const propre = s.iaFonctions && s.iaFonctions[def.id];
    const choix = propre && propre.f ? { f: propre.f, m: String(propre.m || '') } : Ariane.iaHeritee(def, s);
    const ecrire = async (f, m) => {
      const tout = {};
      for (const d of FONCTIONS_IA) {
        const x = s.iaFonctions && s.iaFonctions[d.id];
        tout[d.id] = x && x.f ? { f: x.f, m: String(x.m || '') } : Ariane.iaHeritee(d, s);
      }
      tout[def.id] = { f, m };
      s.iaFonctions = tout;
      if (def.id === 'assistant') g._appleIndisponible = false;
      await maj();
    };
    const four = FOURNISSEURS_IA.find((x) => x.id === choix.f);
    const ligne = new obsidian.Setting(c).setName(tr(def.nom)).setDesc(tr(def.desc))
      .addDropdown((d) => {
        for (const x of FOURNISSEURS_IA) {
          if (x.id === 'apple' && !MoteurAppleIA.disponible() && choix.f !== 'apple') continue;
          d.addOption(x.id, tr(x.nom));
        }
        d.setValue(choix.f).onChange(async (v) => { await ecrire(v, ''); this.display(); });
      });
    if (choix.f !== 'apple') {
      ligne.addText((t) => {
        t.setPlaceholder(choix.f === 'claude' ? tr('par défaut') : (four ? four.modele : ''))
          .setValue(choix.m || '')
          .onChange(async (v) => { await ecrire(choix.f, v.trim()); });
        t.inputEl.style.width = '11em';
        t.inputEl.setAttr('aria-label', tr('Modèle'));
      });
    }
    ligne.addExtraButton((b) => b.setIcon('zap').setTooltip(tr('Essayer')).onClick(async () => {
      const avis = new obsidian.Notice(tr('Essai…'), 0);
      const r = await g.genererIA('Réponds exactement ceci : {"ok":true}', 60, def.id);
      avis.hide();
      if (r) new obsidian.Notice(tr(def.nom) + ' : ' + g.iaPour(def.id).f + tr(' répond.'));
    }));
  }

  // Les canevas ouverts reprennent aussitôt les réglages de leurs liens.
  _rafraichirCanevas() {
    if (this.plugin.canevas) this.plugin.canevas.invalider();
  }

  _section(parent, titre, desc) {
    const st = new obsidian.Setting(parent).setName(titre).setHeading();
    if (desc) st.setDesc(desc);
    return st;
  }
  // Sous Windows et Linux, une fonction propre au Mac le dit d'emblée.
  _reserveMac(parent) {
    if (obsidian.Platform && obsidian.Platform.isMacOS) return false;
    const p = this._aide(parent, tr('Réservé au Mac : ces réglages restent sans effet sur ce système.'));
    p.style.color = 'var(--text-warning)';
    return true;
  }
  _aide(parent, txt) {
    const p = parent.createEl('div', { text: txt, cls: 'setting-item-description' });
    p.style.margin = '2px 0 10px';
    return p;
  }
  // Un intertitre à l'intérieur d'un sous-onglet (pas un nouveau sous-onglet).
  _sousTitre(parent, titre) {
    return parent.createDiv({ cls: 'zfa-reglages-intertitre', text: titre });
  }


  _sectionProfil(c, s, maj) {
    this._sousTitre(c, tr('Profil de réglages'));
    this._aide(c, tr("Un profil rassemble vos réglages pour les partager ou les retrouver ailleurs. Les chemins propres à cette machine (pandoc, filtre Lua, modèle Word, adresses des services d'inférence) n'y figurent jamais, et un profil importé ne les touche pas."));
    new obsidian.Setting(c)
      .setName(tr('Exporter'))
      .setDesc(tr("Écrit un fichier JSON dans le dossier du greffon. « Avec organisation » y ajoute vos dossiers et vos familles de notes ; sans, le profil ne contient que les réglages de fonctionnement."))
      .addButton((b) => b.setButtonText(tr('Exporter')).onClick(async () => {
        try {
          const chemin = await this.plugin.ecrireProfil(false);
          new obsidian.Notice(tr('Profil écrit : ') + chemin);
        } catch (e) { new obsidian.Notice(tr('Échec : ') + (e && e.message ? e.message : e)); }
      }))
      .addButton((b) => b.setButtonText(tr('Avec organisation')).onClick(async () => {
        try {
          const chemin = await this.plugin.ecrireProfil(true);
          new obsidian.Notice(tr('Profil écrit : ') + chemin);
        } catch (e) { new obsidian.Notice(tr('Échec : ') + (e && e.message ? e.message : e)); }
      }));
    new obsidian.Setting(c)
      .setName(tr('Importer'))
      .setDesc(tr("Collez ici le contenu d'un fichier de profil. Les réglages inconnus sont ignorés."))
      .addTextArea((t) => {
        t.inputEl.rows = 3;
        t.setPlaceholder(tr('{ "ariane": "…", "profil": { … } }'));
        this._profilColle = '';
        t.onChange((v) => { this._profilColle = v; });
      })
      .addButton((b) => b.setButtonText(tr('Importer')).setWarning().onClick(async () => {
        if (!this._profilColle || !this._profilColle.trim()) { new obsidian.Notice(tr('Rien à importer.')); return; }
        const r = await this.plugin.importerProfil(this._profilColle);
        if (r.erreur) { new obsidian.Notice(r.erreur); return; }
        new obsidian.Notice(r.poses + ' réglage(s) repris' + (r.version ? ' (profil Ariane ' + r.version + ')' : '') + '.');
        this.display();
      }));
  }

  // Le tableau de résolution des icônes de vue : une ligne par vue, avec le
  // dossier retenu et l'origine de l'icône.
  async _etatIcones(hote) {
    const centre = this.plugin.iconesBases;
    hote.empty();
    if (!centre) { hote.createDiv({ cls: 'zfa-aide', text: tr('Les vues de base ne sont pas actives.') }); return; }
    await centre.lireIconize();
    hote.createDiv({ cls: 'zfa-aide', text: centre.iconizeEtat || tr('Iconize : rien lu pour le moment.') });
    const bases = this.plugin.app.vault.getFiles().filter((f) => f && f.extension === 'base');
    if (!bases.length) { hote.createDiv({ cls: 'zfa-aide', text: tr('Aucun fichier .base dans le coffre.') }); return; }
    for (const f of bases) {
      await centre.lireBase(f.path);
      const info = centre.basesConnues.get(f.path);
      if (!info || !info.vues.size) continue;
      hote.createEl('h5', { cls: 'zfa-icones-base', text: f.basename });
      for (const [nom, dossiers] of info.vues) {
        const ligne = hote.createDiv({ cls: 'zfa-icones-ligne' });
        const pastille = ligne.createSpan({ cls: 'zfa-icone-apercu est-en-ligne' });
        const icone = centre.iconeDeVue(f.path, nom);
        if (icone) { try { obsidian.setIcon(pastille, icone); } catch (e) { pastille.setText(icone); } }
        ligne.createSpan({ cls: 'zfa-icones-nom', text: nom });
        const liste = dossiers.length ? dossiers : info.communs;
        const sienne = (this.plugin.settings.basesIcones || {})[basesCleIcone(f.path, nom)];
        ligne.createSpan({ cls: 'zfa-icones-source', text: sienne ? tr('posée à la main')
          : (icone ? liste.join(', ') : (liste.length ? tr('dossier sans icône : ') + liste.join(', ') : tr('aucun filtre de dossier'))) });
      }
    }
  }

  ongletGeneral(c, s, maj) {
    this._section(c, tr('Langue'));
    new obsidian.Setting(c)
      .setName(tr('Langue'))
      .setDesc(tr("« Automatique » suit la langue d'Obsidian. Le greffon parle français et anglais ; toute autre langue affiche l'anglais."))
      .addDropdown((d) => d
        .addOption('auto', tr('Automatique'))
        .addOption('fr', tr('Français'))
        .addOption('en', tr('English'))
        .setValue(s.langue || 'auto')
        .onChange(async (v) => { s.langue = v; definirLangue(v); await maj(); this.display(); }));
    this._section(c, tr('Affichage des notes'));
    new obsidian.Setting(c)
      .setName(tr('Propriétés repliées à l’ouverture'))
      .setDesc(tr('Chaque note s’ouvre avec ses propriétés repliées sous une ligne « Propriétés », qu’un clic déplie.'))
      .addToggle((t) => t.setValue(s.proprietesRepliees !== false).onChange(async (v) => { s.proprietesRepliees = v; await maj(); }));
    new obsidian.Setting(c)
      .setName(tr('Toujours ouvrir les notes dans un nouvel onglet'))
      .setDesc(tr('Une note ouverte depuis l’explorateur, un lien ou une vue ne remplace plus celle de l’onglet courant. Une note déjà ouverte n’est pas dédoublée : on rejoint son onglet.'))
      .addToggle((t) => t.setValue(s.toujoursNouvelOnglet !== false).onChange(async (v) => { s.toujoursNouvelOnglet = v; await maj(); }));
    this._section(c, tr('Automatisation'));
    this._aide(c, tr("Ce qu'Ariane fait seule quand une source Zotero change."));
    new obsidian.Setting(c)
      .setName(tr('Régénération automatique'))
      .setDesc(tr('Régénère les annotations à chaque modification de la source.'))
      .addToggle((t) => t.setValue(s.regenerationAuto).onChange(async (v) => { s.regenerationAuto = v; await maj(); }));
    new obsidian.Setting(c)
      .setName(tr('Verrouiller les notes automatiques'))
      .setDesc(tr('Restaure toute édition manuelle des notes générées.'))
      .addToggle((t) => t.setValue(s.verrouillage).onChange(async (v) => { s.verrouillage = v; await maj(); }));
    new obsidian.Setting(c)
      .setName(tr('Notes verrouillées non modifiables'))
      .setDesc(tr('Les notes portant « locked: true » (fiches graphiques, notes importées) ne peuvent pas être éditées par inadvertance.'))
      .addToggle((t) => t.setValue(s.verrouLecture !== false).onChange(async (v) => {
        s.verrouLecture = v; await maj(); this.plugin.appliquerVerrouLecture();
      }));
    new obsidian.Setting(c)
      .setName(tr('Propager les suppressions'))
      .setDesc(tr("Supprime la note quand l'annotation disparaît de la source et retire ses liens. Action destructive."))
      .addToggle((t) => t.setValue(s.propagerSuppressions).onChange(async (v) => { s.propagerSuppressions = v; await maj(); }));
    this._section(c, tr('Maintenance'));
    this._aide(c, tr("Les opérations sur tout le coffre, et les réglages eux-mêmes."));
    new obsidian.Setting(c)
      .setName(tr('Ré-atomiser tout le coffre'))
      .setDesc(tr('Régénère toutes les annotations à partir des sources.'))
      .addButton((b) => b.setButtonText(tr('Lancer')).setCta().onClick(() => this.plugin.atomiserTout()));
    this._sousTitre(c, tr('Renommer une propriété'));
    this._aide(c, tr("Changer le nom d'une propriété dans les réglages ne vaut que pour les écritures à venir : les notes déjà écrites gardent l'ancien nom. Cet outil reporte l'ancienne valeur sur la nouvelle dans tout le coffre. Une note qui porte déjà la nouvelle propriété n'est jamais écrasée."));
    this._renAncien = this._renAncien || '';
    this._renNouveau = this._renNouveau || '';
    new obsidian.Setting(c)
      .setName(tr('Ancien nom → nouveau nom'))
      .addText((t) => t.setPlaceholder(tr('temps-passe')).setValue(this._renAncien).onChange((v) => { this._renAncien = v.trim(); }))
      .addText((t) => t.setPlaceholder(tr('temps')).setValue(this._renNouveau).onChange((v) => { this._renNouveau = v.trim(); }))
      .addButton((b) => b.setButtonText(tr('Compter')).onClick(() => {
        const n = this.plugin.notesAvecPropriete(this._renAncien).length;
        new obsidian.Notice(this._renAncien
          ? n + ' note(s) portent « ' + this._renAncien + ' ».'
          : tr('Indiquez le nom actuel de la propriété.'));
      }))
      .addButton((b) => b.setButtonText(tr('Renommer')).setWarning().onClick(async () => {
        if (!this._renAncien || !this._renNouveau) { new obsidian.Notice(tr('Indiquez les deux noms.')); return; }
        const avis = new obsidian.Notice(tr('Renommage en cours…'), 0);
        const r = await this.plugin.renommerPropriete(this._renAncien, this._renNouveau);
        avis.hide();
        new obsidian.Notice(r.faites + ' note(s) renommée(s)'
          + (r.ignorees ? ', ' + r.ignorees + ' laissée(s) intacte(s)' : '')
          + (r.echecs ? ', ' + r.echecs + ' en échec' : '') + '.');
      }));
    this._sectionProfil(c, s, maj);
    this._sousTitre(c, tr('Réinitialisation'));
    new obsidian.Setting(c)
      .setName(tr('Rétablir les réglages par défaut'))
      .addButton((b) =>
        b.setButtonText(tr('Réinitialiser')).setWarning().onClick(async () => {
          this.plugin.settings = JSON.parse(JSON.stringify(DEFAULT_SETTINGS));
          await this.plugin.saveSettings();
          this.display();
        })
      );
  }

  ongletAnnotations(c, s, maj) {
    // ---- Les RÔLES : les emplacements dont Ariane a besoin pour travailler.
    // Ils sont vides par défaut : le greffon ne présume d'aucune organisation.
    this._section(c, tr('Dossiers des productions'));
    this._aide(c, tr("Ces dossiers ne décrivent pas vos types de notes, mais les emplacements dont Ariane a besoin. Laissez vide ce dont vous ne vous servez pas."));
    const role = (nom, cle, desc) => new obsidian.Setting(c)
      .setName(nom).setDesc(desc)
      .addText((t) => t.setValue(s[cle] || '').setPlaceholder(tr('chemin dans le coffre'))
        .onChange(async (v) => { s[cle] = v.trim().replace(/^\/+|\/+$/g, ''); await maj(); }));
    role(tr('Annotations atomisées'), 'dossierAnnotations', tr("Une note par annotation Zotero."));
    role(tr('Notes de lecture'), 'dossierNotesLecture', tr("Notes-filles Zotero, attachées à la référence entière."));
    role(tr('Références en attente'), 'dossierReferences', tr("Références citées mais pas encore dans Zotero."));
    role(tr('Bibliographies citées'), 'dossierBibliographies', tr("Une note de bibliographie par source."));
    role(tr('Documents exportés'), 'exportDossier', tr("Sortie de l'export Word."));
    role(tr("Notes d'événements"), 'dossierNotesEvenements', tr("Notes créées depuis un clic droit sur un événement de la vue calendrier (pas les tâches)."));
    new obsidian.Setting(c)
      .setName(tr("Nom des notes d'événements"))
      .setDesc(tr("Jetons : {{date}} (AAAAMMJJ), {{heure}} (HHMM), {{titre}}, ou {{AAAA}}, {{MM}}, {{JJ}}, {{HH}}, {{mm}}. Un séparateur laissé seul par un jeton vide disparaît. Les notes déjà créées gardent leur nom. Le titre est celui de l'événement ; l'heure est vide pour une journée entière."))
      .addText((t) => t.setPlaceholder('EV-{{date}}-{{heure}}').setValue(s.noteEvenementFormat || '')
        .onChange(async (v) => { s.noteEvenementFormat = v.trim() || 'EV-{{date}}-{{heure}}'; await maj(); }));
    new obsidian.Setting(c)
      .setName(tr('Détecter les dossiers de mon coffre'))
      .setDesc(tr("Propose un rôle par dossier dont le nom s'en approche. Rien n'est écrit sans votre relecture."))
      .addButton((b) => b.setButtonText(tr('Proposer')).onClick(async () => {
        const n = this.plugin.proposerRoles();
        await maj(); this.display();
        new obsidian.Notice(n ? n + ' rôle(s) proposé(s) : vérifiez-les.' : tr('Rien à proposer.'));
      }));
    this._section(c, tr('Atomisation'));
    this._aide(c, tr("Ce qui devient une note à part : chaque annotation Zotero, et, au choix, les notes de lecture et les annotations sans titre."));
    new obsidian.Setting(c)
      .setName(tr('Sources à ne jamais atomiser'))
      .setDesc(tr("Une clé de citation par ligne. Certains modules de Zotero rangent leurs réglages dans un élément de la bibliothèque, qui remonte alors comme une source : « AddonItem » en est le cas le plus courant. Les notes sans prose sont déjà écartées d'elles-mêmes."))
      .addTextArea((t) => {
        t.inputEl.rows = 3;
        t.setPlaceholder('AddonItem');
        t.setValue((s.sourcesExclues || []).join('\n'));
        t.onChange(async (v) => {
          s.sourcesExclues = v.split('\n').map((x) => x.trim().replace(/^@/, '')).filter(Boolean);
          await maj();
        });
      });
    new obsidian.Setting(c)
      .setName(tr('Atomiser les notes de lecture'))
      .setDesc(tr("Les notes-filles Zotero (attachées à la référence entière, non à un passage) deviennent des notes à part, citables et reliées à leur source."))
      .addToggle((t) => t.setValue(s.atomiserNotesLecture !== false).onChange(async (v) => { s.atomiserNotesLecture = v; await maj(); }));
    this._sousTitre(c, tr('Annotations sans titre'));
    this._aide(c, tr("Par défaut, une annotation dont le commentaire ne correspond à aucun profil est ignorée : elle ne devient pas une note. Activez l'option ci-dessous pour l'atomiser quand même, avec un titre déduit de son contenu."));
    new obsidian.Setting(c)
      .setName(tr('Atomiser les annotations sans titre'))
      .setDesc(tr('Le commentaire entier devient la paraphrase et le titre est déduit.'))
      .addToggle((t) => t.setValue(s.titreFacultatif === true).onChange(async (v) => { s.titreFacultatif = v; await maj(); }));
    new obsidian.Setting(c)
      .setName(tr('Déduire le titre à partir de'))
      .setDesc(tr("À défaut, l'autre source est utilisée, puis la clé Zotero."))
      .addDropdown((d) => {
        d.addOption('paraphrase', tr('Le commentaire'));
        d.addOption('surlignage', tr('Le texte surligné'));
        d.setValue(s.titreReplSource === 'surlignage' ? 'surlignage' : 'paraphrase');
        d.onChange(async (v) => { s.titreReplSource = v; await maj(); });
      });
    new obsidian.Setting(c)
      .setName(tr('Longueur maximale du titre déduit'))
      .setDesc(tr('En caractères. La coupe se fait à la fin de la première phrase, sinon au dernier mot entier.'))
      .addText((t) => {
        t.setValue(String(s.titreReplLongueur || 60)).onChange(async (v) => {
          const n = parseInt(v, 10);
          s.titreReplLongueur = isNaN(n) ? 60 : Math.max(10, Math.min(200, n));
          await maj();
        });
        t.inputEl.type = 'number';
      });
    this._section(c, tr("Nommage des annotations"));
    this._aide(c, tr("Le nom de fichier et l'alias de chaque note d'annotation."));
    new obsidian.Setting(c)
      .setName(tr('Regrouper par source'))
      .setDesc(tr('Range chaque annotation dans un sous-dossier au nom de sa source (@citekey).'))
      .addToggle((t) => t.setValue(s.regrouperParSource).onChange(async (v) => { s.regrouperParSource = v; await maj(); }));
    new obsidian.Setting(c)
      .setName(tr('Format du nom de fichier'))
      .setDesc(tr('Variables : {{key}}, {{title}}. Ex. « {{key}}_{{title}} » (recommandé), « {{title}} » ou « {{key}} ».'))
      .addText((t) => t.setValue(s.formatNomFichier).onChange(async (v) => { s.formatNomFichier = v.trim() || '{{key}}_{{title}}'; await maj(); }));
    new obsidian.Setting(c)
      .setName(tr("Modèle d'alias"))
      .setDesc(tr("Variables : {{key}}, {{title}}. Vide = pas d'alias."))
      .addText((t) => t.setValue(s.aliasTemplate).onChange(async (v) => { s.aliasTemplate = v; await maj(); }));
    this._section(c, tr('Contenu des notes'));
    this._aide(c, tr('Variables : {{title}}, {{titleLink}} (titre cliquable vers l’annotation dans le PDF), {{annotationUrl}}, {{key}}, {{paraphrase}}, {{image}}, {{citation}}, {{highlight}}, {{source}}, {{page}}, {{pageLine}}, {{references}}, {{referenceLinks}}, {{seeAlso}} (sources associées, ajoutées en fin de note si le modèle ne les place pas), {{seeAlsoLinks}}, {{sourceName}}.'));
    new obsidian.Setting(c)
      .setName(tr('Modèle de corps de note'))
      .addTextArea((t) => {
        t.setValue(s.modeleNote).onChange(async (v) => { s.modeleNote = v; await maj(); });
        t.inputEl.rows = 6;
        t.inputEl.style.width = '100%';
        t.inputEl.style.fontFamily = 'monospace';
      });
    new obsidian.Setting(c)
      .setName(tr('Inclure le texte surligné (citation)'))
      .setDesc(tr('Intègre le surlignage via {{citation}} (encadré) ou {{highlight}} (brut).'))
      .addToggle((t) => t.setValue(s.inclureCitation).onChange(async (v) => { s.inclureCitation = v; await maj(); }));
    new obsidian.Setting(c)
      .setName(tr("Type d'encadré de citation"))
      .setDesc(tr('Callout pour {{citation}} : quote, cite, note, info…'))
      .addText((t) => t.setValue(s.calloutCitation).onChange(async (v) => { s.calloutCitation = v.trim() || 'quote'; await maj(); }));
    new obsidian.Setting(c)
      .setName(tr('Libellé des références'))
      .addText((t) => t.setValue(s.labelReferences).onChange(async (v) => { s.labelReferences = v; await maj(); }));
    new obsidian.Setting(c)
      .setName(tr('Libellé des sources associées'))
      .setDesc(tr("Les autres sources rattachées à une annotation par la commande « Annotations : revoir les sources mentionnées dans mes commentaires »."))
      .addText((t) => t.setValue(s.labelVoirAussi == null ? 'Voir aussi : ' : s.labelVoirAussi).onChange(async (v) => { s.labelVoirAussi = v; await maj(); }));
    new obsidian.Setting(c)
      .setName(tr('Libellé de la page'))
      .addText((t) => t.setValue(s.labelPage).onChange(async (v) => { s.labelPage = v; await maj(); }));
    this._section(c, tr('Références et auteurs'));
    this._aide(c, tr("Les références citées dans vos annotations, leur rattachement aux sources Zotero, et les fiches auteurs."));
    new obsidian.Setting(c)
      .setName(tr('Référence par défaut = source'))
      .setDesc(tr('Si une annotation ne cite aucune référence, utilise sa source Zotero.'))
      .addToggle((t) => t.setValue(s.referenceParDefautSource).onChange(async (v) => { s.referenceParDefautSource = v; await maj(); }));
    new obsidian.Setting(c)
      .setName(tr('Rattachement aux sources Zotero'))
      .setDesc(tr('Relie les références en attente aux fiches Zotero par auteurs + année. Les correspondances certaines (un seul appariement possible) sont toujours rattachées sans rien demander ; ce réglage ne concerne que les cas ambigus.'))
      .addDropdown((d) => {
        d.addOption('desactive', tr('Désactivé'));
        d.addOption('certain', tr('Certaines seulement, ignorer les ambiguës'));
        d.addOption('ia', tr('Trancher les ambiguës par l’IA (onglet IA)'));
        d.addOption('manuel', tr('Me demander pour les ambiguës'));
        const v = s.rattachementZotero === false ? 'desactive'
          : (s.rattachementIA !== false ? 'ia'
            : (s.validationRattachement ? 'manuel' : 'certain'));
        d.setValue(v);
        d.onChange(async (val) => {
          s.rattachementZotero = val !== 'desactive';
          s.rattachementAutoCertain = true;
          s.rattachementIA = val === 'ia';
          s.validationRattachement = val === 'manuel';
          await maj();
        });
      });
    new obsidian.Setting(c)
      .setName(tr('Oublier les décisions enregistrées'))
      .setDesc('Une décision prise sur un couple référence/fiche n’est jamais reposée. Ce bouton remet le compteur à zéro (' + Object.keys(s.rattachementsDecides || {}).length + ' décision(s) en mémoire).')
      .addButton((b) => b.setButtonText(tr('Oublier')).onClick(async () => {
        s.rattachementsDecides = {};
        await maj();
        new obsidian.Notice(tr('Décisions de rattachement oubliées.'));
        this.display();
      }));
    new obsidian.Setting(c)
      .setName(tr('Fiches auteurs'))
      .setDesc(tr('Maintient une note par auteur pointant vers ses sources.'))
      .addToggle((t) => t.setValue(s.liensAuteurs).onChange(async (v) => { s.liensAuteurs = v; await maj(); }));

    new obsidian.Setting(c)
      .setName(tr('Dossier des auteurs'))
      .addText((t) => t.setValue(s.dossierAuteurs).onChange(async (v) => { s.dossierAuteurs = v.trim() || 'Auteurs'; await maj(); }));
    new obsidian.Setting(c)
      .setName(tr('Correspondances de références mémorisées'))
      .setDesc(tr("Les rapprochements que vous avez confirmés à la main entre une référence en attente et une source Zotero. Les oublier vous fera reposer la question."))
      .addButton((b) => b.setButtonText(tr('Oublier')).setWarning().onClick(async () => {
        const n = Object.keys(s.correspondancesSuffixe || {}).length;
        s.correspondancesSuffixe = {};
        await maj();
        new obsidian.Notice(n + ' correspondance(s) oubliée(s).');
      }));
  }

  ongletFamilles(c, s, maj) {
    this._section(c, tr('Familles de notes'));
    this._aide(c, tr("Décrivez vos types de notes. Une famille couvre un ou plusieurs dossiers, éventuellement un préfixe de nom, et dit ce qu'Ariane doit en faire : afficher le titre après les liens, nourrir les suggestions, changer l'apparence dans l'explorateur. Glissez les lignes pour les réordonner : la première qui couvre une note l'emporte."));
    this._tableFamilles(c, s, maj);
  }

  ongletCitations(c, s, maj) {
    this._section(c, tr('Citations indirectes'));
    this._aide(c, tr("Quand une annotation rapporte des travaux que vous n'avez pas consultés, la source consultée porte un compteur des travaux qu'elle rapporte, au lieu de les nommer tous dans le fil du texte. Le survol du compteur les affiche en liens cliquables. Les références déjà présentes dans Zotero restent citées en clair, puisque vous les avez lues. Après changement, lancer « Citations : rafraîchir les libellés » pour réécrire les notes."));
    new obsidian.Setting(c)
      .setName(tr('Abréger les citations indirectes'))
      .setDesc(tr("Décoché, tous les auteurs rapportés sont nommés, suivis de « cité dans » et de la source."))
      .addToggle((t) => t.setValue(s.citationsIndirectesAbregees !== false).onChange(async (v) => {
        s.citationsIndirectesAbregees = v; await maj();
      }));
    new obsidian.Setting(c)
      .setName(tr('Forme du compteur'))
      .setDesc(tr("{{n}} tient la place du nombre de travaux rapportés."))
      .addText((t) => t.setValue(s.citationsMarqueEmprunt || '⟨{{n}}⟩').onChange(async (v) => {
        s.citationsMarqueEmprunt = v.trim() || '⟨{{n}}⟩'; await maj();
      }));

    this._section(c, tr('Repliement des citations'));
    this._aide(c, tr("Une citation entre parenthèses cède la place à une pastille portant le nombre de références. Un clic sur la pastille déplie cette citation seule ; les commandes « Citations : tout replier » et « tout déplier » agissent sur l'ensemble, comme le bouton de la barre latérale. En édition, une citation se déplie d'elle-même dès que le curseur y entre."));
    new obsidian.Setting(c)
      .setName(tr('Activer le repliement'))
      .setDesc(tr('Décoché, les citations restent toujours visibles et les commandes sans effet.'))
      .addToggle((t) => t.setValue(s.citationsRepliables !== false).onChange(async (v) => {
        s.citationsRepliables = v; await maj(); this.plugin.appliquerEtatCitations();
      }));
    new obsidian.Setting(c)
      .setName(tr('Replier par défaut'))
      .setDesc(tr("État au démarrage. Les commandes le modifient et l'enregistrent."))
      .addToggle((t) => t.setValue(s.citationsRepliees === true).onChange(async (v) => {
        s.citationsRepliees = v; await maj(); this.plugin.appliquerEtatCitations();
      }));

    this._section(c, tr('Glisser-déposer et notes de bas de page'));
    new obsidian.Setting(c)
      .setName(tr('Déposer une note sur un paragraphe'))
      .setDesc(tr("Glisser un lien de note sur un paragraphe l'ajoute à sa note de bas de page. Déposer ailleurs reste normal."))
      .addToggle((t) => t.setValue(s.dropSurParagraphe).onChange(async (v) => { s.dropSurParagraphe = v; await maj(); }));
    new obsidian.Setting(c)
      .setName(tr('Signaler les dépôts non reconnus'))
      .setDesc(tr("Affiche un message quand un élément déposé ne correspond à aucune note du coffre, au lieu de ne rien faire."))
      .addToggle((t) => t.setValue(s.dropSignalerRefus !== false).onChange(async (v) => { s.dropSignalerRefus = v; await maj(); }));
    new obsidian.Setting(c)
      .setName(tr("Accepter n'importe quelle note"))
      .setDesc(tr("Si activé, tout lien de note peut être déposé. Sinon, seules les annotations."))
      .addToggle((t) => t.setValue(s.dropToutesNotes).onChange(async (v) => { s.dropToutesNotes = v; await maj(); }));
    this._aide(c, tr('Cible automatique : en survolant le texte, l’appel de note se place en fin de la phrase visée ; en survolant la marge gauche du paragraphe, il se place en fin de paragraphe. La zone visée est surlignée pendant le glisser.'));
    new obsidian.Setting(c)
      .setName(tr('Titre de la section des notes'))
      .addText((t) => t.setValue(s.titreSectionNotes).onChange(async (v) => { s.titreSectionNotes = v.trim() || 'Annotations de lecture associées'; await maj(); }));

    new obsidian.Setting(c).setName(tr('Citations')).setHeading();
    this._aide(c, tr('Une annotation ou une source déposée sur une phrase insère sa référence en ligne, entre parenthèses, avant la ponctuation finale.'));
    new obsidian.Setting(c)
      .setName(tr('Format de la citation'))
      .setDesc(tr('Variables : {{auteurs}}, {{auteursComplets}}, {{annee}}, {{page}}, {{key}}. Les fragments restés vides sont retirés.'))
      .addText((t) => t.setValue(s.modeleCitation || '').onChange(async (v) => { s.modeleCitation = v.trim() || '{{auteurs}}, {{annee}}, p. {{page}}'; await maj(); }));
    new obsidian.Setting(c)
      .setName(tr('Touche qui change de mode'))
      .setDesc(tr("Pendant le glisser, chaque appui passe au mode suivant parmi ceux que vous gardez ci-dessous. Seules les touches de modification sont possibles : le clavier se tait pendant un glisser. Sur Mac, Commande peut changer l'effet du glisser dans certaines fenêtres."))
      .addDropdown((d) => d
        .addOption('shift', tr('Maj'))
        .addOption('alt', obsidian.Platform.isMacOS ? tr('Option (⌥)') : 'Alt')
        .addOption('ctrl', obsidian.Platform.isMacOS ? tr('Contrôle (⌃)') : tr('Contrôle (Ctrl)'))
        .addOption('meta', obsidian.Platform.isMacOS ? tr('Commande (⌘)') : 'Windows')
        .setValue(s.dropToucheStyle || 'shift')
        .onChange(async (v) => { s.dropToucheStyle = v; await maj(); }));
    {
      // Les modes de dépôt (registre MODES_DEPOT_CITATION) : chacun se garde
      // ou s'écarte, et se range ; la touche les fait défiler dans cet ordre.
      new obsidian.Setting(c)
        .setName(tr('Modes proposés au glisser'))
        .setDesc(tr('La touche les fait défiler dans cet ordre. Une cellule de tableau ne reçoit pas de citation textuelle.'));
      const boite = c.createDiv({ cls: 'zfa-reglage-modes-depot' });
      const dessiner = () => {
        boite.empty();
        const gardes = modesDepotRetenus(s.dropModes);
        const ordre = gardes.concat(MODES_DEPOT_CITATION.map((m) => m.id).filter((id) => !gardes.includes(id)));
        const ecrire = async (liste) => { s.dropModes = liste; await maj(); dessiner(); };
        ordre.forEach((id, i) => {
          const m = MODES_DEPOT_CITATION.find((x) => x.id === id);
          const garde = gardes.includes(id);
          const r = new obsidian.Setting(boite).setName(tr(m.nom)).setDesc(tr(m.desc));
          if (garde && i > 0) {
            r.addExtraButton((b) => b.setIcon('arrow-up').setTooltip(tr('Monter')).onClick(() => {
              const l = gardes.slice();
              [l[i - 1], l[i]] = [l[i], l[i - 1]];
              ecrire(l);
            }));
          }
          if (garde && i < gardes.length - 1) {
            r.addExtraButton((b) => b.setIcon('arrow-down').setTooltip(tr('Descendre')).onClick(() => {
              const l = gardes.slice();
              [l[i + 1], l[i]] = [l[i], l[i + 1]];
              ecrire(l);
            }));
          }
          r.addToggle((t) => t.setValue(garde).onChange((v) => {
            const l = v ? gardes.concat([id]) : gardes.filter((x) => x !== id);
            ecrire(l.length ? l : ['parenthese']);
          }));
        });
      };
      dessiner();
    }
    new obsidian.Setting(c)
      .setName(tr('Apparat « cité dans »'))
      .setDesc(tr("Quand une annotation cite un travail absent de Zotero (donc non consulté directement), la citation prend la forme « Auteur A, 2020, p. 45, cité dans Auteur B, 2015, p. 12 ». Si ce travail figure dans Zotero, il est cité directement. Texte inséré entre les deux références :"))
      .addText((t) => t.setValue(s.citeDans != null ? s.citeDans : ', cité dans ').onChange(async (v) => { s.citeDans = v; await maj(); }));
    new obsidian.Setting(c)
      .setName(tr('Séparateur entre citations'))
      .addText((t) => t.setValue(s.separateurCitation || '').onChange(async (v) => { s.separateurCitation = v || ' ; '; await maj(); }));

    new obsidian.Setting(c).setName(tr('Bibliographie de fin de note')).setHeading();
    this._aide(c, tr('Ariane relève les annotations et les sources citées dans le corps de la note, puis entretient une bibliographie en fin de note, à la manière de Zotero dans Word.'));
    new obsidian.Setting(c)
      .setName(tr('Mise à jour automatique'))
      .setDesc(tr('Régénère la bibliographie après une pause dans la frappe.'))
      .addToggle((t) => t.setValue(s.biblioAuto !== false).onChange(async (v) => { s.biblioAuto = v; await maj(); }));
    {
      // Dossiers exclus : choisis dans la liste des dossiers du coffre,
      // retirés d'un clic.
      const reglage = new obsidian.Setting(c)
        .setName(tr('Dossiers sans bibliographie'))
        .setDesc(tr('Les notes de ces dossiers, et de leurs sous-dossiers, ne reçoivent pas de bibliographie de fin de note, ni automatiquement ni par les commandes. Un bloc déjà présent y est laissé tel quel.'));
      const puces = c.createDiv({ cls: 'zfa-reglage-dossiers' });
      const dessiner = () => {
        puces.empty();
        const liste = s.biblioDossiersExclus || [];
        if (!liste.length) puces.createSpan({ cls: 'zfa-reglage-dossiers-vide', text: tr('Aucun dossier exclu.') });
        for (const d of liste) {
          const p = puces.createSpan({ cls: 'zfa-reglage-dossier' });
          obsidian.setIcon(p.createSpan({ cls: 'zfa-reglage-dossier-ic' }), 'folder');
          p.createSpan({ text: d });
          const x = p.createSpan({ cls: 'zfa-reglage-dossier-x clickable-icon', attr: { 'aria-label': tr('Retirer') } });
          obsidian.setIcon(x, 'x');
          x.onclick = async () => {
            s.biblioDossiersExclus = liste.filter((y) => y !== d);
            await maj();
            dessiner();
          };
        }
      };
      reglage.addButton((b) => b.setButtonText(tr('Ajouter un dossier')).setIcon('folder-plus').onClick(() => {
        const deja = new Set(s.biblioDossiersExclus || []);
        const items = this.app.vault.getAllLoadedFiles()
          .filter((f) => f instanceof obsidian.TFolder && f.path && f.path !== '/' && !deja.has(f.path))
          .map((f) => ({ nom: f.path }))
          .sort((a, b) => a.nom.localeCompare(b.nom, 'fr'));
        new ChoixListeModal(this.app, tr('Ajouter un dossier'), items, async (it) => {
          s.biblioDossiersExclus = (s.biblioDossiersExclus || []).concat([it.nom]);
          await maj();
          dessiner();
        }).open();
      }));
      dessiner();
    }
    new obsidian.Setting(c)
      .setName(tr('Titre de la section'))
      .addText((t) => t.setValue(s.biblioTitre || '').onChange(async (v) => { s.biblioTitre = v.trim() || 'Bibliographie'; await maj(); }));
    new obsidian.Setting(c)
      .setName(tr('Renvoi vers la note source'))
      .setDesc(tr('Ajoute un lien après chaque référence. Il est placé à la suite, et non autour du texte, afin de préserver les italiques du style bibliographique.'))
      .addToggle((t) => t.setValue(s.biblioLien !== false).onChange(async (v) => { s.biblioLien = v; await maj(); }));
    new obsidian.Setting(c)
      .setName(tr('Libellé du renvoi'))
      .addText((t) => t.setValue(s.biblioLienTexte != null ? s.biblioLienTexte : '↗').onChange(async (v) => { s.biblioLienTexte = v || '↗'; await maj(); }));
    new obsidian.Setting(c)
      .setName(tr('Format des entrées (repli, si le champ est absent)'))
      .setDesc(tr('Variables : {{auteurs}}, {{auteursComplets}}, {{annee}}, {{titre}}, {{publication}}, {{doi}}, {{url}}, {{type}}, {{cle}}. Les fragments vides sont retirés.'))
      .addTextArea((t) => {
        t.inputEl.rows = 2;
        t.setValue(s.biblioModele || '');
        t.onChange(async (v) => { s.biblioModele = v.trim() || '{{auteurs}} ({{annee}}). {{titre}}. *{{publication}}*.'; await maj(); });
      });
    new obsidian.Setting(c)
      .setName(tr('Ordre'))
      .addDropdown((d) => {
        d.addOption('auteur', tr('Alphabétique (auteur, année)'));
        d.addOption('apparition', tr('Ordre d’apparition dans la note'));
        d.setValue(s.biblioTri === 'apparition' ? 'apparition' : 'auteur');
        d.onChange(async (v) => { s.biblioTri = v; await maj(); });
      });
    new obsidian.Setting(c)
      .setName(tr('Supprimer les notes de bas de page orphelines'))
      .setDesc(tr("Quand l'appel [^n] disparaît, retire sa définition. N'agit que sur les notes contenant des liens d'annotation."))
      .addToggle((t) => t.setValue(s.nettoyerNotesOrphelines).onChange(async (v) => { s.nettoyerNotesOrphelines = v; await maj(); }));

    this._section(c, tr('Bibliographies citées'));
    this._aide(c, tr("Récupère la bibliographie d'une source via Crossref/OpenAlex (commandes « Confirmer les références en attente » et « Générer la bibliographie citée »)."));
    new obsidian.Setting(c)
      .setName(tr('Activer la récupération via API'))
      .addToggle((t) => t.setValue(s.apiReferencesCitees).onChange(async (v) => { s.apiReferencesCitees = v; await maj(); }));
    new obsidian.Setting(c)
      .setName(tr('Source des données'))
      .setDesc(tr('« auto » = Crossref puis OpenAlex. OpenAlex couvre mieux, Crossref est plus direct.'))
      .addDropdown((d) => d
        .addOption('auto', tr('Auto (Crossref puis OpenAlex)'))
        .addOption('crossref', tr('Crossref'))
        .addOption('openalex', tr('OpenAlex'))
        .setValue(s.apiSource || 'auto')
        .onChange(async (v) => { s.apiSource = v; await maj(); }));
    new obsidian.Setting(c)
      .setName(tr('Email (pool poli)'))
      .setDesc(tr('Recommandé : de meilleures limites de débit avec un email.'))
      .addText((t) => t.setPlaceholder(tr('vous@exemple.fr')).setValue(s.apiEmail || '').onChange(async (v) => { s.apiEmail = v.trim(); await maj(); }));
    new obsidian.Setting(c)
      .setName(tr('Dossier des bibliographies'))
      .addText((t) => t.setValue(s.dossierBibliographies || '').onChange(async (v) => { s.dossierBibliographies = v.trim() || '6 - Bibliographies citées'; await maj(); }));
    new obsidian.Setting(c)
      .setName(tr('Préfixe des notes de bibliographie'))
      .setDesc(tr("Ajouté devant le nom de la source (ex. « Biblio - @cle »). Peut être vide."))
      .addText((t) => t.setValue(s.prefixeBibliographie || '').onChange(async (v) => { s.prefixeBibliographie = v; await maj(); }));

    new obsidian.Setting(c)
      .setName(tr('Dossier des références citées'))
      .addText((t) => t.setValue(s.dossierReferences).onChange(async (v) => { s.dossierReferences = v.trim() || 'Références citées'; await maj(); }));
    this._sousTitre(c, tr('Entrées en texte brut'));
    this._aide(c, tr("Une entrée de bibliographie sur six n'existe qu'en texte brut, qu'aucune expression régulière ne découpe. Un modèle s'en charge. Il propose, il ne décide pas : chaque extraction est recoupée avec le texte d'origine, l'année, le nom et le titre devant s'y retrouver, sinon elle est jetée."));
    this._aide(c, tr("L’IA se choisit dans l’onglet IA, ligne « Découper les bibliographies citées »."));
    new obsidian.Setting(c)
      .setName(tr('Lancer le découpage'))
      .setDesc(tr("Une passe sur les entrées en texte brut, mise en cache. Interruptible, et reprise là où elle s'était arrêtée."))
      .addButton((b) => b.setButtonText(tr('Découper')).setCta()
        .onClick(() => this.plugin.decouperBibliographies()))
      .addButton((b) => b.setButtonText(tr('Arrêter'))
        .onClick(() => { this.plugin.decoupageEnCours = false; }));
    this._sousTitre(c, tr('Bibliographies lues dans les PDF'));
    this._aide(c, tr("Crossref ne connaît que ce qui porte un DOI, or les livres n'en ont souvent pas et ce sont eux qui portent les références les plus citées. Zotero garde le texte extrait de chaque PDF : Ariane y lit la bibliographie directement. Le dossier de données de Zotero se règle dans l'onglet « Greffons liés »."));
    this._section(c, tr('Graphe'));
    new obsidian.Setting(c)
      .setName(tr('Compter les appels'))
      .setDesc(tr("Chaque annotation porte « appels » (les notes qui la citent), chaque fiche source « nb-annotations », tenus en direct. Dans une base, préférez note.appels à file.backlinks.length : les rétroliens se recherchent dans tout le coffre à chaque frappe, et figent l'écriture."))
      .addToggle((t) => t.setValue(s.compterAppels !== false).onChange(async (v) => {
        s.compterAppels = v;
        await maj();
        this.plugin.synchroniserAppels(true);
      }));
    new obsidian.Setting(c)
      .setName(tr('Taguer les annotations non citées'))
      .setDesc(tr('Ajoute un tag aux annotations à zéro appel, pour les colorer dans le graphe.'))
      .addToggle((t) => t.setValue(s.marquerOrphelines).onChange(async (v) => {
        s.marquerOrphelines = v;
        await maj();
        this.plugin.synchroniserAppels(true);
      }));
    new obsidian.Setting(c)
      .setName(tr('Nom du tag « orpheline »'))
      .setDesc('Sans le #. Utilisez « tag:#' + (s.tagOrpheline || 'orphelin') + ' » dans un groupe du graphe.')
      .addText((t) => t.setValue(s.tagOrpheline).onChange(async (v) => { s.tagOrpheline = v.trim().replace(/^#/, '') || 'orphelin'; await maj(); }));
  }

  ongletEcriture(c, s, maj) {
    this.ongletBarre(c, s, maj);
    this._section(c, tr('Typographie'));
    new obsidian.Setting(c)
      .setName(tr('Ponctuation jamais séparée de son mot'))
      .setDesc(tr("En texte justifié, une parenthèse, un guillemet, un point-virgule ou un deux-points ne se retrouve plus seul en début ou en fin de ligne. Rien n'est modifié dans vos notes : seul l'affichage change, en édition comme en lecture."))
      .addToggle((t) => t.setValue(s.ponctuationInsecable !== false)
        .onChange(async (v) => { s.ponctuationInsecable = v; await maj(); this.plugin.rafraichirPonctuation(); }));
    const nbDossiers = (s.numerotationDossiers || []).length;
    new obsidian.Setting(c)
      .setName(tr('Numéroter les titres'))
      .setDesc(tr("« ## » vaut 1., « ### » 1.1., « #### » 1.1.1. Les numéros sont écrits dans la note et tenus à jour par Ariane quand vous ajoutez, retirez ou déplacez un titre ; une numérotation saisie à la main est remplacée. Dans l'éditeur, ils sont grisés et protégés de la frappe. L'export Word les retire, son modèle numérotant lui-même. Une note s'en dispense par la propriété « numérotation: false »."))
      .addToggle((t) => t.setValue(s.numerotationTitres !== false)
        .onChange(async (v) => { s.numerotationTitres = v; await maj(); this.plugin.rafraichirPonctuation(); }));
    new obsidian.Setting(c)
      .setName(tr('Numéroter les figures'))
      .setDesc(tr("Toute image seule sur sa ligne devient une figure numérotée, une image glissée dans la note comprise : « Figure 1 » s'affiche dessous, en édition comme en lecture. Un clic dessus en saisit la légende, écrite dans le lien de l'image : « ![[image.png|Ma légende]] » ou « ![Ma légende](image.png) ». À l'export Word, la légende prend le style Légende du modèle et un vrai numéro de figure, que la table des illustrations de Word sait relever."))
      .addToggle((t) => t.setValue(s.figuresNumerotees !== false)
        .onChange(async (v) => { s.figuresNumerotees = v; await maj(); }));
    new obsidian.Setting(c)
      .setName(tr('Numéroter les tableaux'))
      .setDesc(tr("Chaque tableau reçoit un numéro, « Tableau 1 » au-dessus de lui, en édition comme en lecture. Son titre s'écrit sur la ligne au-dessus du tableau, séparée de lui par une ligne vide : « Tableau : Mon titre ». Un clic sur « Tableau N », ou le bouton « Tableau : titrer… » de la barre d'édition, le saisit. À l'export Word, le titre prend le style Légende du modèle, centré au-dessus du tableau, et un vrai numéro de tableau, que la table des tableaux de Word sait relever."))
      .addToggle((t) => t.setValue(s.tableauxNumerotes !== false)
        .onChange(async (v) => { s.tableauxNumerotes = v; await maj(); }));
    new obsidian.Setting(c)
      .setName(tr('Dossiers numérotés'))
      .setDesc(nbDossiers ? (s.numerotationDossiers || []).join(', ') : tr('Aucun pour l’instant.'))
      .addButton((b) => b.setButtonText(tr('Choisir et numéroter…')).onClick(() => this.plugin.choisirDossiersNumerotation()));
    this._section(c, tr('Correcteur Apple'));
    if (this._reserveMac(c)) this._aide(c, tr('Sur ce système, la vérification orthographique intégrée à Obsidian en tient lieu : Réglages, Éditeur, « Vérification orthographique ».'));
    this._aide(c, tr("La relecture du système, celle de Mail et de Pages, appliquée à vos notes : accords, conjugaisons, participes passés, accents et mots erronés, soulignés aux couleurs d'Apple Intelligence, ou en pointillés bleus. Survolez une faute pour lire l'explication et la corriger d'un clic. Les mots isolés que la relecture ne couvre pas sont soulignés en rouge. Tout se passe sur votre Mac, rien n'est envoyé ailleurs. Comptez quelques secondes par paragraphe inédit ; une fois relu, il ne coûte plus rien. La première fois, le greffon prépare un petit programme ; il faut pour cela les outils de ligne de commande Apple (xcode-select --install). Deux façons de tout reprendre : « relire la note, faute par faute » pose une fenêtre près de chaque remarque, « ouvrir le volet de relecture » les range toutes dans un volet latéral. Le double chevron, dans la bulle comme dans le volet, ouvre cette fenêtre à partir de la faute qu'il accompagne."));
    const relancerCorrecteur = (vider) => { if (this.plugin.correcteur) this.plugin.correcteur.relancer(vider); };
    new obsidian.Setting(c)
      .setName(tr('Activer le correcteur Apple'))
      .addToggle((t) => t.setValue(s.correcteurApple !== false)
        .onChange(async (v) => { s.correcteurApple = v; await maj(); relancerCorrecteur(false); }));
    new obsidian.Setting(c)
      .setName(tr('Relecture contextuelle (pointillés bleus)'))
      .setDesc(tr('Accords, conjugaisons, participes passés, accents, mots erronés : le moteur de relecture du système, celui de Mail.'))
      .addToggle((t) => t.setValue(s.correcteurGrammaire !== false)
        .onChange(async (v) => { s.correcteurGrammaire = v; await maj(); relancerCorrecteur(false); }));
    new obsidian.Setting(c)
      .setName(tr('Orthographe seule (pointillés rouges)'))
      .setDesc(tr("Les mots que la relecture ne signale pas et que le dictionnaire ne connaît pas. Obsidian sait aussi le faire de son côté : désactivez sa « Correction orthographique » pour éviter le double soulignement."))
      .addToggle((t) => t.setValue(s.correcteurOrthographe === true)
        .onChange(async (v) => { s.correcteurOrthographe = v; await maj(); relancerCorrecteur(false); }));
    new obsidian.Setting(c)
      .setName(tr('Langue de relecture'))
      .setDesc(tr("Devinée sur la note entière, ce qui convient à un coffre mêlant les langues. Imposez-la si une note courte ou très citée est mal reconnue."))
      .addDropdown((d) => d
        .addOption('auto', tr('Automatique'))
        .addOption('fr', tr('Français'))
        .addOption('en', tr('Anglais'))
        .setValue(s.correcteurLangue || 'auto')
        .onChange(async (v) => { s.correcteurLangue = v; await maj(); relancerCorrecteur(true); }));
    new obsidian.Setting(c)
      .setName(tr('Relire aussi les tableaux'))
      .setDesc(tr("Laissés de côté par défaut, pour deux raisons : un tableau bilingue, un glossaire par exemple, fait lire de l'anglais à la note entière ; et en aperçu, Obsidian dessine le tableau lui-même, si bien que les soulignements n'y apparaissent pas. En mode source, ils s'affichent normalement."))
      .addToggle((t) => t.setValue(s.correcteurTableaux === true)
        .onChange(async (v) => { s.correcteurTableaux = v; await maj(); relancerCorrecteur(true); }));
    new obsidian.Setting(c)
      .setName(tr('Zones exclues'))
      .setDesc(tr("Une par ligne. Soit une paire de balises « début -> fin », soit un titre de section (« ## Bibliographie », ou « Bibliographie » à tout niveau), auquel cas la section est sautée jusqu'au titre de rang égal ou supérieur qui suit. La bibliographie d'Ariane y figure d'office : ses références, souvent en anglais, fausseraient la langue de toute la note."))
      .addTextArea((t) => {
        t.inputEl.rows = 4;
        t.setPlaceholder('%% ariane:biblio %% -> %% /ariane:biblio %%\n## Bibliographie')
          .setValue(s.correcteurZonesExclues || '')
          .onChange(async (v) => { s.correcteurZonesExclues = v; await maj(); relancerCorrecteur(true); });
      });
    new obsidian.Setting(c)
      .setName(tr('Expliquer la faute dans la bulle'))
      .setDesc(tr("Sans cela, la bulle se borne à nommer la catégorie et à proposer la correction."))
      .addToggle((t) => t.setValue(s.correcteurExplication !== false)
        .onChange(async (v) => { s.correcteurExplication = v; await maj(); }));
    new obsidian.Setting(c)
      .setName(tr('Apparence Apple Intelligence'))
      .setDesc(tr('La relecture prend l’allure des outils d’écriture d’Apple : passages à revoir soulignés aux couleurs d’Apple Intelligence, bulle et fenêtre de relecture en verre, bordées d’un liseré lumineux. Sans cela, l’allure sobre d’Obsidian, pointillés bleus.'))
      .addToggle((t) => t.setValue(s.correcteurApparenceIA !== false).onChange(async (v) => {
        s.correcteurApparenceIA = v;
        await maj();
        if (this.plugin.correcteur) this.plugin.correcteur.appliquerApparence();
      }));
    new obsidian.Setting(c)
      .setName(tr('Délai avant vérification (ms)'))
      .setDesc(tr('Attente après la dernière frappe avant de souligner.'))
      .addSlider((sl) => sl.setLimits(300, 2000, 100).setDynamicTooltip()
        .setValue(Number.isFinite(s.correcteurDelai) ? s.correcteurDelai : 700)
        .onChange(async (v) => { s.correcteurDelai = v; await maj(); }));
    this._section(c, tr('Aparté et noms codés'));
    this._aide(c, tr("Le titre affiché après un lien qui ne montre qu'une clé, et la police des noms codés."));
    new obsidian.Setting(c)
      .setName(tr('Afficher le titre en aparté'))
      .setDesc(tr("Ajoute le titre après un lien d'annotation ou de note conceptuelle qui affiche la clé (lecture et édition)."))
      .addToggle((t) => t.setValue(s.aliasSurLiens).onChange(async (v) => { s.aliasSurLiens = v; await maj(); }));
    new obsidian.Setting(c)
      .setName(tr('Aparté sur les annotations'))
      .setDesc(tr('Afficher l’aparté pour les liens vers des notes d’annotation.'))
      .addToggle((t) => t.setValue(s.aparteAnnotations).setDisabled(!s.aliasSurLiens).onChange(async (v) => { s.aparteAnnotations = v; await maj(); }));
    this._aide(c, tr("L'aparté sur les autres notes, et l'affichage de l'alias dans l'explorateur, se règlent famille par famille, dans l'onglet « Familles de notes »."));

    this._sousTitre(c, tr('Noms codés en police monospace'));
    this._aide(c, tr("Affiche en police à largeur fixe les notes des dossiers listés. Liste vide : aucun. Le texte reste normal (recherche et tri intacts)."));
    new obsidian.Setting(c)
      .setName(tr('Police'))
      .setDesc(tr('Nom de la police monospace (vide = police de code d’Obsidian).'))
      .addText((t) => t.setPlaceholder(tr('var(--font-monospace)')).setValue(s.nomsMonospaceFont || '').onChange(async (v) => { s.nomsMonospaceFont = v.trim(); await maj(); this.plugin.appliquerStyleAparte(); }));
    this._aide(c, tr("Les dossiers concernés se cochent famille par famille, dans l'onglet « Familles de notes »."));
    new obsidian.Setting(c)
      .setName(tr("Format de l'aparté"))
      .setDesc(tr("Variables : {{alias}} (titre), {{key}}, {{auteur}}, {{auteurs}}, {{annee}}. Ex. « ({{alias}}) », « ({{auteur}}, {{annee}}) »."))
      .addText((t) => t.setValue(s.modeleAparte).onChange(async (v) => { s.modeleAparte = v; await maj(); }));
    new obsidian.Setting(c)
      .setName(tr("Couleur de l'aparté"))
      .setDesc(tr("Couleur CSS. Vide = atténuée. Ex. « #999 », « var(--text-faint) »."))
      .addText((t) => t.setValue(s.aparteCouleur).onChange(async (v) => { s.aparteCouleur = v.trim(); await maj(); this.plugin.appliquerStyleAparte(); }));
    new obsidian.Setting(c)
      .setName(tr("Taille de l'aparté"))
      .setDesc(tr("Ex. « 0.8em », « 11px »."))
      .addText((t) => t.setValue(s.aparteTaille).onChange(async (v) => { s.aparteTaille = v.trim() || '0.8em'; await maj(); this.plugin.appliquerStyleAparte(); }));

  }

  // ── Assistant IA (section 24) ────────────────────────────────────────
  ongletAssistant(c, s, maj) {
    const g = this.plugin;
    const mac = MoteurAppleIA.disponible();
    this._section(c, tr('Assistant IA'));
    this._aide(c, tr("Sélectionnez un passage, puis « Outils d’écriture » (barre d’édition, clic droit dans le sous-menu Ariane, ou palette) : le modifier par une consigne, le relire, le réécrire (plus clair, plus soutenu, plus concis, résumé, points clés, liste, tableau) ou demander « Qu’en pensez-vous ? », dont les remarques arrivent en commentaires dans la marge. Les liens, citations et notes de bas de page sont protégés : l’IA ne peut pas les altérer. Les outils d’écriture d’Apple eux-mêmes restent au clic droit."));
    this._aide(c, mac
      ? tr('Son IA se choisit plus haut, ligne « Assistant IA ». Apple Intelligence travaille sur ce Mac, sans connexion ni compte ; son modèle est modeste, mais suffit à la relecture et aux reformulations. Si elle manque, l’assistant passe à Mistral, sinon à Claude, sinon à Ollama.')
      : tr('Son IA se choisit plus haut, ligne « Assistant IA ». Apple Intelligence n’existe que sur Mac.'));
    if (mac) {
      new obsidian.Setting(c)
        .setName(tr('Vérifier Apple Intelligence'))
        .setDesc(tr('La première fois, Ariane prépare son lien avec le modèle d’Apple (quelques secondes).'))
        .addButton((b) => b.setButtonText(tr('Vérifier')).onClick(() => g.verifierAppleIA()));
    }
    new obsidian.Setting(c)
      .setName(tr('Filet de sécurité des citations'))
      .setDesc(tr('Quand une réécriture venue d’ailleurs (les outils d’écriture d’Apple, un collage) fait disparaître des liens, des citations ou des notes, Ariane le signale et propose de l’annuler. Les outils d’Apple ne savent pas protéger ces éléments, et rien ne permet de le leur apprendre dans Obsidian.'))
      .addToggle((t) => t.setValue(s.assistantFilet !== false).onChange(async (v) => { s.assistantFilet = v; await maj(); }));
    new obsidian.Setting(c)
      .setName(tr('Effets lumineux'))
      .setDesc(tr('Un halo aux couleurs d’Apple Intelligence borde la fenêtre où l’IA travaille tant qu’elle travaille, et le passage réécrit miroite.'))
      .addToggle((t) => t.setValue(s.assistantEffets !== false).onChange(async (v) => { s.assistantEffets = v; await maj(); }));
    new obsidian.Setting(c)
      .setName(tr('Raccourcis'))
      .setDesc(tr('Attribuez un raccourci à « Outils d’écriture (IA) » dans Réglages, Raccourcis clavier.'));
  }

  // ── Paragraphes (section 25) ─────────────────────────────────────────
  ongletParagraphes(c, s, maj) {
    const g = this.plugin;
    this._section(c, tr('Paragraphes'));
    this._aide(c, tr('Chaque paragraphe porte son numéro dans la marge de gauche. Saisissez-le et faites-le glisser : un trait montre où le paragraphe se posera, et la page défile près des bords. Un clic sur le numéro sélectionne le paragraphe ; Échap annule le glisser. Les titres, listes, citations et blocs de code se déplacent de même, par la poignée qui paraît au survol. Au clavier : « Monter le paragraphe » et « Descendre le paragraphe ».'));
    new obsidian.Setting(c)
      .setName(tr('Numéros des paragraphes'))
      .setDesc(tr('Toujours visibles, au survol du paragraphe seulement, ou jamais (une poignée paraît alors au survol). Aussi par la commande « Numéros des paragraphes : changer l’affichage ».'))
      .addDropdown((d) => {
        d.addOption('toujours', tr('Toujours'));
        d.addOption('survol', tr('Au survol'));
        d.addOption('poignee', tr('Jamais : une poignée au survol'));
        d.setValue(GlisserParagraphes.mode(g)).onChange(async (v) => {
          s.paragraphesMode = v;
          await maj();
          if (g.redessinerParagraphes) g.redessinerParagraphes();
        });
      });
  }

  // ── Sauvegarde (11wb) ──
  ongletSauvegarde(c, s, maj) {
    const g = this.plugin;
    this._section(c, tr('Sauvegarde'));
    this._aide(c, tr('Une fois par jour, Obsidian ouvert, Ariane fait une archive zip du coffre, la relit en entier, puis l’envoie à la destination dont c’est le tour. Si elle ne répond pas, la suivante la remplace. Un jour manqué se rattrape à l’ouverture. L’archive contient aussi les réglages d’Obsidian et de ses greffons, donc d’éventuelles clés. Un dossier iCloud Drive ou OneDrive est rempli par Ariane, puis envoyé par son application.'));
    new obsidian.Setting(c)
      .setName(tr('Destinations'))
      .setDesc(tr('Dans l’ordre de la rotation. Dossier : son chemin complet (son dossier parent doit exister). WebDAV : son adresse en https.'));
    const lignes = (s.sauvegardeDestinations || []).map((d) => Object.assign({}, d));
    const ecrire = async () => {
      s.sauvegardeDestinations = lignes.map((d) => ({ nom: String(d.nom || '').trim(), genre: d.genre === 'webdav' ? 'webdav' : 'dossier',
        adresse: String(d.adresse || '').trim(), utilisateur: d.genre === 'webdav' ? String(d.utilisateur || '').trim() : '' }));
      await maj();
    };
    const hoteAcces = { el: null };
    // Un identifiant par destination WebDAV.
    const dessinerAcces = () => {
      if (!hoteAcces.el) return;
      hoteAcces.el.empty();
      for (const d of lignes) {
        if (d.genre !== 'webdav' || !String(d.adresse || '').trim()) continue;
        new obsidian.Setting(hoteAcces.el)
          .setName(tr('Accès : ') + (String(d.nom || '').trim() || d.adresse))
          .setDesc(tr('Identifiant et mot de passe de ce serveur. Le mot de passe est gardé dans le trousseau d’Obsidian, jamais dans les réglages du greffon.')
            + (g.identifiantPartageSauvegarde(d) ? ' ' + tr('Vide : l’identifiant déjà réglé dans Ariane pour ce serveur.') : ''))
          .addText((t) => {
            t.setPlaceholder(tr('Identifiant')).setValue(d.utilisateur || '');
            t.inputEl.addEventListener('change', async () => { d.utilisateur = t.getValue().trim(); await ecrire(); dessinerAcces(); });
          })
          .addText((t) => {
            t.inputEl.type = 'password';
            t.setPlaceholder(tr('Mot de passe')).setValue(g.motDePasseSauvegarde(d)).setDisabled(!d.utilisateur);
            t.onChange((v) => g.enregistrerMotDePasseSauvegarde(d, v));
          });
      }
    };
    this._editeurLignes(c, {
      lire: () => lignes,
      ecrire: async () => { await ecrire(); dessinerAcces(); },
      nouvelle: () => ({ nom: '', genre: 'dossier', adresse: '', utilisateur: '' }),
      ajout: tr('Ajouter une destination'),
      champs: [
        { cle: 'nom', place: tr('Nom'), largeur: '130px' },
        { cle: 'genre', type: 'choix', largeur: '110px', options: () => [['dossier', tr('Dossier')], ['webdav', 'WebDAV']] },
        { cle: 'adresse', place: tr('Chemin ou adresse'), large: true },
      ],
    });
    hoteAcces.el = c.createDiv();
    dessinerAcces();
    new obsidian.Setting(c)
      .setName(tr('Copies gardées'))
      .setDesc(tr('Par destination. Les plus anciennes ne sont effacées qu’une fois la nouvelle vérifiée.'))
      .addText((t) => t.setValue(String(s.sauvegardeGarder || 3)).onChange(async (v) => {
        s.sauvegardeGarder = Math.max(1, parseInt(v, 10) || 3);
        await maj();
      }));
    new obsidian.Setting(c)
      .setName(tr('Dossiers exclus'))
      .setDesc(tr('Un chemin par ligne, depuis la racine du coffre.'))
      .addTextArea((t) => t.setValue(s.sauvegardeExclus || '').onChange(async (v) => { s.sauvegardeExclus = v; await maj(); }));
    const etat = new obsidian.Setting(c).setName(tr('Dernières sauvegardes'));
    const dire = async () => {
      const l = await g.etatSauvegardes();
      etat.setDesc(l.length ? l.map((h) => h.jour + ', ' + h.nom + ' : ' + (h.ok
        ? h.fichiers + tr(' fichiers, ') + Math.round(h.taille / 1e6) + tr(' Mo') : h.erreur)).join(' ; ') : tr('Aucune pour l’instant.'));
    };
    dire().catch(() => {});
    etat.addButton((b) => b.setButtonText(tr('Sauvegarder maintenant')).setCta().onClick(async () => {
      await g.sauvegarderCoffre(true);
      await dire();
    }));
  }

  // ── Notes manuscrites (11w) ──────────────────────────────────────────
  ongletManuscrites(c, s, maj) {
    const g = this.plugin;
    this._section(c, tr('Notes manuscrites'));
    this._aide(c, tr('Sur la Boox : Paramètres, Comptes, WebDAV, avec l’adresse d’un dossier où vous pouvez écrire ; puis, dans l’appli Notes, ≡, Paramètres de synchronisation : export en PDF vectoriel à la fermeture. Chaque cahier fermé part alors sur le serveur, et Ariane le relit depuis l’ordinateur : une note « NM-AAAAMMJJHHMM » par cahier, le PDF dans le dossier des pièces jointes, et les séances d’écriture repérées par les traits nouveaux. Rien n’est supprimé : un cahier retiré de la Boox est seulement signalé. Supprimer une note manuscrite arrête le suivi de son cahier.'));
    new obsidian.Setting(c)
      .setName(tr('Adresse du WebDAV'))
      .setDesc(tr('Le dossier où la Boox crée « onyx », par exemple https://sharedocs.huma-num.fr/dav.php/@Home/boox/'))
      .addText((t) => t.setPlaceholder('https://…/').setValue(s.manuscritesUrl || '').onChange(async (v) => {
        s.manuscritesUrl = v.trim();
        await maj();
      }));
    new obsidian.Setting(c)
      .setName(tr('Identifiant'))
      .addText((t) => t.setValue(s.manuscritesUtilisateur || '').onChange(async (v) => {
        s.manuscritesUtilisateur = v.trim();
        await maj();
      }));
    new obsidian.Setting(c)
      .setName(tr('Mot de passe'))
      .setDesc(tr('Gardé dans le trousseau d’Obsidian, jamais dans les réglages du greffon.'))
      .addText((t) => {
        t.inputEl.type = 'password';
        t.setValue(g.motDePasseWebdav()).onChange((v) => g.enregistrerMotDePasseWebdav(v));
      });
    new obsidian.Setting(c)
      .setName(tr('Dossier des notes'))
      .addText((t) => t.setValue(s.manuscritesDossier || '').onChange(async (v) => {
        s.manuscritesDossier = v.trim() || '12 - Notes manuscrites';
        await maj();
      }));
    new obsidian.Setting(c)
      .setName(tr('Nom des notes'))
      .setDesc(tr("Jetons : {{date}} (AAAAMMJJ), {{heure}} (HHMM), {{titre}}, ou {{AAAA}}, {{MM}}, {{JJ}}, {{HH}}, {{mm}}. Un séparateur laissé seul par un jeton vide disparaît. Les notes déjà créées gardent leur nom."))
      .addText((t) => t.setPlaceholder('NM-{{date}}{{heure}}').setValue(s.manuscritesFormatNom || '')
        .onChange(async (v) => { s.manuscritesFormatNom = v.trim() || 'NM-{{date}}{{heure}}'; await maj(); }));
    new obsidian.Setting(c)
      .setName(tr('Relève (minutes)'))
      .setDesc(tr('Ariane relit le WebDAV au démarrage, à cet intervalle, et quand vous revenez dans Obsidian. Seule la liste des fichiers est demandée ; un cahier n’est téléchargé que s’il a changé. Prend effet au prochain démarrage.'))
      .addText((t) => t.setValue(String(s.manuscritesIntervalle || 1)).onChange(async (v) => {
        s.manuscritesIntervalle = Math.max(1, parseInt(v, 10) || 1);
        await maj();
      }));
    new obsidian.Setting(c)
      .setName(tr('Transcrire l’écriture'))
      .setDesc(tr('Après chaque séance, le passage écrit est lu par l’IA de « Transcrire les cahiers » (onglet IA ; Claude par défaut) et son texte s’ajoute à la note, sous la page. L’image du passage est envoyée à cette IA. Rien n’est remplacé : vos corrections restent.'))
      .addToggle((tg) => tg.setValue(s.manuscritesTranscrire !== false).onChange(async (v) => {
        s.manuscritesTranscrire = v;
        await maj();
      }));
    const etat = new obsidian.Setting(c).setName(tr('Connexion'));
    etat.addButton((b) => b.setButtonText(tr('Vérifier')).onClick(async () => {
      etat.setDesc(tr('Vérification…'));
      etat.setDesc(await g.verifierWebdav());
    }));
    etat.addButton((b) => b.setButtonText(tr('Synchroniser maintenant')).setCta()
      .onClick(() => g.synchroniserNotesManuscrites(true)));
  }

  // ── Commentaires en marge (section 23) ───────────────────────────────
  ongletCommentaires(c, s, maj) {
    const g = this.plugin;
    this._section(c, tr('Commentaires en marge'));
    this._aide(c, tr("Sélectionnez un passage, puis « Commenter le passage » (clic droit, barre d’édition ou palette) : il se surligne, et le commentaire s'écrit dans une carte du volet de droite, face au texte, avec réponses et résolution. Le commentaire vit dans la note elle-même, dans deux balises invisibles à la lecture."));
    new obsidian.Setting(c)
      .setName(tr('Couleur par défaut'))
      .setDesc(tr('Proposée pour chaque nouveau commentaire ; chacun peut ensuite changer de couleur.'))
      .addDropdown((d) => {
        for (const coul of CommentairesMarge.COULEURS) d.addOption(coul.cle, tr(coul.nom));
        d.setValue(CommentairesMarge.normaliserCouleur(s.commentairesCouleur))
          .onChange(async (v) => { s.commentairesCouleur = v; await maj(); });
      });
    new obsidian.Setting(c)
      .setName(tr('Nom de l’auteur'))
      .setDesc(tr('Affiché sur les commentaires et les réponses. Vide : « Moi ».'))
      .addText((t) => t.setValue(s.commentairesAuteur || '')
        .onChange(async (v) => { s.commentairesAuteur = v; await maj(); }));
    new obsidian.Setting(c)
      .setName(tr('Cartes face au passage'))
      .setDesc(tr('Activé : chaque carte se tient face à son passage et suit le défilement. Désactivé : une liste dans l’ordre du texte, où un clic mène au passage.'))
      .addToggle((t) => t.setValue(s.commentairesSuivre !== false).onChange(async (v) => {
        s.commentairesSuivre = v;
        await maj();
        if (g.margeCommentaires) g.margeCommentaires.synchroniser(true);
      }));
    new obsidian.Setting(c)
      .setName(tr('Masquer les commentaires résolus'))
      .setDesc(tr('Le volet ne montre que les commentaires ouverts ; leur passage reste souligné en pointillé. Aussi au bouton de l’en-tête du volet.'))
      .addToggle((t) => t.setValue(s.commentairesResolusMasques === true).onChange(async (v) => {
        s.commentairesResolusMasques = v;
        await maj();
        if (g.margeCommentaires) g.margeCommentaires.synchroniser(true);
      }));
    new obsidian.Setting(c)
      .setName(tr('Masquer les balises en aperçu en direct'))
      .setDesc(tr('Le mode source les montre toujours, en pâle.'))
      .addToggle((t) => t.setValue(s.commentairesMasquer !== false).onChange(async (v) => {
        s.commentairesMasquer = v;
        await maj();
        if (g.appliquerMasqueBalises) g.appliquerMasqueBalises();
      }));
    new obsidian.Setting(c)
      .setName(tr('Le volet des commentaires'))
      .setDesc(tr('S’ouvre de lui-même au premier commentaire ; aussi par l’icône du ruban, la barre d’édition ou la palette.'))
      .addButton((b) => b.setButtonText(tr('Ouvrir le volet')).onClick(() => {
        if (g.ouvrirVueCommentaires) g.ouvrirVueCommentaires(true);
      }));
  }

  // ── Barre d'édition (section 21) ─────────────────────────────────────
  //  La disposition est une simple liste : un bouton, un séparateur ou un
  //  groupe. Tant que l'utilisateur n'y touche pas, `barreBoutons` reste
  //  vide et la barre suit la disposition d'origine, qui peut donc évoluer
  //  avec le greffon. Le premier changement la fige.
  ongletBarre(c, s, maj) {
    const redessiner = async () => { await maj(); if (this.plugin.barre) this.plugin.barre.redessiner(); };

    this._section(c, tr('La barre'));
    this._aide(c, tr("Une barre de mise en forme par volet de note, posée sous la barre d’onglets et au-dessus du titre. Chaque bouton lance une commande de la palette : celles d’Ariane, celles d’Obsidian, ou celles d’un autre greffon. Un volet détaché a la sienne."));
    new obsidian.Setting(c)
      .setName(tr('Afficher la barre'))
      .addToggle((t) => t.setValue(s.barreActive !== false)
        .onChange(async (v) => { s.barreActive = v; await redessiner(); this.display(); }));
    if (s.barreActive === false) return;

    new obsidian.Setting(c)
      .setName(tr('Aussi en mode lecture'))
      .setDesc(tr("En lecture il n’y a pas d’éditeur : seuls les boutons qui portent sur le volet (pleine page) restent utiles."))
      .addToggle((t) => t.setValue(s.barreEnLecture === true)
        .onChange(async (v) => { s.barreEnLecture = v; await redessiner(); }));
    new obsidian.Setting(c)
      .setName(tr('Boutons resserrés'))
      .setDesc(tr('Moins d’air autour des icônes : la barre tient sur une rangée plus souvent.'))
      .addToggle((t) => t.setValue(s.barreCompacte === true)
        .onChange(async (v) => { s.barreCompacte = v; await redessiner(); }));
    new obsidian.Setting(c)
      .setName(tr('Quand la barre est trop longue'))
      .addDropdown((d) => d
        .addOption('enrouler', tr('Passer à la ligne'))
        .addOption('defiler', tr('Défiler horizontalement'))
        .setValue(s.barreDefilement === 'defiler' ? 'defiler' : 'enrouler')
        .onChange(async (v) => { s.barreDefilement = v; await redessiner(); }));
    new obsidian.Setting(c)
      .setName(tr('Taille des icônes'))
      .setDesc(tr('En pixels. 17 par défaut.'))
      .addSlider((sl) => sl.setLimits(12, 26, 1).setDynamicTooltip()
        .setValue(Number(s.barreTailleIcone) || 17)
        .onChange(async (v) => { s.barreTailleIcone = v; await redessiner(); }));

    this._section(c, tr('Les boutons'));
    this._aide(c, tr("L’ordre ici est l’ordre dans la barre. Un groupe rassemble plusieurs commandes derrière un seul bouton, qui ouvre un menu."));
    this._aide(c, touchesSysteme(tr("Les commandes qui travaillent par lignes (trier, dédoublonner, nettoyer les espaces) portent sur la sélection ; sans sélection, elles portent sur la note entière. Un ⌘Z les annule.")));
    this._listeBarre(c, s, redessiner);

    this._section(c, tr('Couleurs proposées'));
    this._aide(c, tr("Les pastilles des deux boutons de couleur. Une couleur choisie librement vient s’ajouter en tête. Les valeurs « var(--…) » suivent le thème."));
    this._couleursBarre(c, s, 'barreCouleursTexte', tr('Couleur du texte'), maj);
    this._couleursBarre(c, s, 'barreCouleursFond', tr('Couleur de fond'), maj);
  }

  // La liste modifiable des boutons, groupes compris.
  //  Tant que l'utilisateur n'a rien changé, `barreBoutons` reste vide et la
  //  barre suit la disposition d'origine, qui peut donc évoluer avec le
  //  greffon. Les réglages travaillent sur une copie de cette disposition :
  //  le premier changement l'enregistre, et la fige par le fait même.
  _listeBarre(c, s, redessiner) {
    const hote = c.createDiv({ cls: 'zfa-barre-reglage' });
    const travail = Array.isArray(s.barreBoutons) && s.barreBoutons.length
      ? s.barreBoutons : barreDefaut();
    let rendre = () => {};
    // Deux gestes : « enregistrer » écrit et redessine les barres des volets ;
    // « appliquer » fait cela puis reconstruit la liste ci-dessous. Renommer
    // un groupe ne passe que par le premier, sinon le champ de saisie perdrait
    // le focus à chaque lettre.
    const enregistrer = async () => { s.barreBoutons = travail; await redessiner(); };
    const appliquer = async () => { await enregistrer(); rendre(); };
    const ctx = { appliquer, enregistrer };
    rendre = () => {
      hote.empty();
      this._rangeesBarre(hote, travail, 0, ctx);
      const pied = new obsidian.Setting(hote);
      pied.addButton((b) => b.setButtonText(tr('Ajouter une commande')).onClick(() => {
        new ModaleChoixCommande(this.app, async (id) => {
          travail.push({ cmd: id });
          await appliquer();
        }).open();
      }));
      pied.addButton((b) => b.setButtonText(tr('Séparateur')).onClick(async () => {
        travail.push({ separateur: true });
        await appliquer();
      }));
      pied.addButton((b) => b.setButtonText(tr('Groupe')).onClick(async () => {
        travail.push({ groupe: tr('Nouveau groupe'), icone: 'folder', elements: [] });
        await appliquer();
      }));
      pied.addButton((b) => b.setButtonText(tr('Disposition d’origine')).setWarning()
        .onClick(async () => {
          s.barreBoutons = [];
          await redessiner();
          this.display();
        }));
    };
    rendre();
  }

  // Une rangée par entrée, et les enfants d'un groupe juste en dessous.
  _rangeesBarre(hote, liste, profondeur, ctx) {
    const appliquer = ctx.appliquer;
    const differer = () => {
      if (this._barreMinuterie) clearTimeout(this._barreMinuterie);
      this._barreMinuterie = setTimeout(() => { this._barreMinuterie = null; ctx.enregistrer(); }, 500);
    };
    liste.forEach((e, i) => {
      const r = new obsidian.Setting(hote);
      r.settingEl.addClass('zfa-barre-rangee');
      if (profondeur) r.settingEl.addClass('est-enfant');
      if (e.separateur) r.setName(tr('· séparateur ·'));
      else if (e.groupe) {
        r.setName(tr(e.groupe));
        r.setDesc((e.elements || []).length + ' ' + tr('commande(s)'));
        r.addText((t) => t.setValue(e.groupe).setPlaceholder(tr('Nom du groupe'))
          .onChange((v) => { e.groupe = v; differer(); }));
        r.addText((t) => t.setValue(e.icone || '').setPlaceholder(tr('icône lucide'))
          .onChange((v) => { e.icone = v.trim(); differer(); }));
        r.addButton((b) => b.setIcon('plus').setTooltip(tr('Ajouter dans ce groupe')).onClick(() => {
          new ModaleChoixCommande(this.app, async (id) => {
            if (!Array.isArray(e.elements)) e.elements = [];
            e.elements.push({ cmd: id });
            await appliquer();
          }).open();
        }));
      } else {
        const cmd = this.app.commands.commands[e.cmd];
        const mienne = barreCommandeAriane(e.cmd);
        r.setName(cmd ? cmd.name : (mienne ? tr(mienne.nom) : e.cmd));
        if (!cmd && !mienne) {
          r.setDesc(tr('Commande absente : le greffon qui la fournit est peut-être désactivé.'));
          r.settingEl.addClass('est-absente');
        } else r.setDesc(e.cmd);
      }
      r.addExtraButton((b) => b.setIcon('arrow-up').setTooltip(tr('Monter')).onClick(async () => {
        if (!i) return;
        const [x] = liste.splice(i, 1);
        liste.splice(i - 1, 0, x);
        await appliquer();
      }));
      r.addExtraButton((b) => b.setIcon('arrow-down').setTooltip(tr('Descendre')).onClick(async () => {
        if (i >= liste.length - 1) return;
        const [x] = liste.splice(i, 1);
        liste.splice(i + 1, 0, x);
        await appliquer();
      }));
      r.addExtraButton((b) => b.setIcon('trash-2').setTooltip(tr('Retirer')).onClick(async () => {
        liste.splice(i, 1);
        await appliquer();
      }));
      if (e.groupe) this._rangeesBarre(hote, e.elements || [], profondeur + 1, ctx);
    });
  }

  _couleursBarre(c, s, cle, titre, maj) {
    const liste = Array.isArray(s[cle]) && s[cle].length ? s[cle] : DEFAULT_SETTINGS[cle];
    new obsidian.Setting(c)
      .setName(titre)
      .setDesc(tr('Une couleur CSS par ligne.'))
      .addTextArea((t) => {
        t.inputEl.rows = 4;
        t.setValue(liste.join('\n')).onChange(async (v) => {
          s[cle] = v.split('\n').map((x) => x.trim()).filter((x) => x !== '');
          await maj();
        });
      });
  }

  ongletSuggestions(c, s, maj) {
    const rafraichir = () => this.plugin.majSuggestions(false, true);
    const reindexer = () => { this.plugin.invaliderIndexSuggestions(); this.plugin.majSuggestions(false, true); };

    this._section(c, tr("Suggestions dynamiques d'annotations"));
    this._aide(c, tr("Un panneau latéral propose, au fil de ce que vous écrivez, les notes les plus proches. Tout est local, gratuit et hors-ligne. Ouvrez-le via l'icône ✦ du ruban ou la commande dédiée."));
    new obsidian.Setting(c)
      .setName(tr('Activer les suggestions'))
      .addToggle((t) => t.setValue(s.suggActif).onChange(async (v) => { s.suggActif = v; await maj(); rafraichir(); }));
    new obsidian.Setting(c)
      .setName(tr('Suggestions par argument (clic droit)'))
      .setDesc(tr('Où afficher les suggestions déclenchées par clic droit sur une sélection.'))
      .addDropdown((d) => d.addOption('panneau', tr('Panneau latéral (ancré)')).addOption('flottant', tr('Fenêtre flottante'))
        .setValue(s.suggArgAffichage || 'panneau').onChange(async (v) => { s.suggArgAffichage = v; await maj(); }));
    this._aide(c, tr("Les dossiers puisés par les suggestions, leur couleur et leur icône se règlent famille par famille, dans l'onglet « Familles de notes » (case « Suggestions »)."))
    new obsidian.Setting(c)
      .setName(tr('Nombre de suggestions'))
      .addSlider((sl) => sl.setLimits(3, 20, 1).setValue(s.suggK).setDynamicTooltip().onChange(async (v) => { s.suggK = v; await maj(); rafraichir(); }));
    new obsidian.Setting(c)
      .setName(tr('Seuil de pertinence'))
      .setDesc(tr('Score final minimal (en %) pour qu\'une note soit proposée. Plus haut = plus sélectif.'))
      .addSlider((sl) => sl.setLimits(1, 60, 1).setValue(Math.round((s.suggSeuil || 0.18) * 100)).setDynamicTooltip().onChange(async (v) => { s.suggSeuil = v / 100; await maj(); rafraichir(); }));
    new obsidian.Setting(c)
      .setName(tr('Délai avant recalcul (ms)'))
      .setDesc(tr('Temps d’inactivité dans la frappe avant de rafraîchir.'))
      .addText((t) => t.setValue(String(s.suggAntirebond)).onChange(async (v) => { const n = parseInt(v, 10); s.suggAntirebond = Number.isFinite(n) && n >= 100 ? n : 900; await maj(); }));

    this._section(c, tr('Moteur de pertinence'));
    this._aide(c, tr("Lexical : mots en commun (aucune dépendance). Sémantique : comprend le sens via des embeddings locaux (Ollama). Hybride : combine les deux (recommandé). En l'absence d'Ollama, le moteur bascule automatiquement sur le lexical."));
    new obsidian.Setting(c)
      .setName(tr('Moteur'))
      .addDropdown((d) => d
        .addOption('lexical', tr('Lexical (mots)'))
        .addOption('semantique', tr('Sémantique (embeddings)'))
        .addOption('hybride', tr('Hybride (recommandé)'))
        .setValue(s.suggMoteur || 'hybride')
        .onChange(async (v) => { s.suggMoteur = v; await maj(); reindexer(); this.display(); }));
    if (s.suggMoteur === 'hybride') {
      new obsidian.Setting(c)
        .setName(tr('Poids du sémantique'))
        .setDesc(tr('Part du score sémantique dans l’hybride (le reste est lexical).'))
        .addSlider((sl) => sl.setLimits(0, 100, 5).setValue(Math.round((s.suggPoidsSemantique || 0.7) * 100)).setDynamicTooltip().onChange(async (v) => { s.suggPoidsSemantique = v / 100; await maj(); rafraichir(); }));
    }

    if (s.suggMoteur === 'semantique' || s.suggMoteur === 'hybride') {
      this._section(c, tr('Reclassement par modèle de langue'));
      this._aide(c, tr("Un modèle de langue relit les meilleurs candidats et les remet en ordre. C'est de loin le poste le plus lourd du greffon : il ne part que sur demande, par le bouton ✨ du panneau."));
      new obsidian.Setting(c)
        .setName(tr('Activer le reclassement'))
        .addToggle((t) => t.setValue(s.suggRerank).onChange(async (v) => { s.suggRerank = v; await maj(); this.display(); }));
      if (s.suggRerank) {
        new obsidian.Setting(c)
          .setName(tr('Modèle de langue'))
          .setDesc(tr('Il se choisit dans l’onglet IA, ligne « Reclasser les suggestions ».'))
          .addButton((b) => b.setButtonText(tr('Tester')).onClick(async () => {
            new obsidian.Notice(tr('Test du modèle…'));
            const ok = await this.plugin.testerLLM();
            const ia = this.plugin.iaPour('sugg-reclasser');
            new obsidian.Notice(ok
              ? tr('Le modèle répond : le reclassement est disponible.')
              : tr('Échec : ') + ia.f + (ia.m ? ' (' + ia.m + ')' : '') + tr(' ne répond pas. ') + (this.plugin._diagIA || ''));
          }));
        new obsidian.Setting(c)
          .setName(tr('Reclasser automatiquement'))
          .setDesc(tr("Déconseillé. Activé, le modèle repart à chaque changement de note, ce qui fait tourner la ventilation sans répit."))
          .addToggle((t) => t.setValue(s.suggRerankAuto === true).onChange(async (v) => { s.suggRerankAuto = v; await maj(); }));
        new obsidian.Setting(c)
          .setName(tr('Candidats soumis'))
          .setDesc(tr('Nombre de meilleurs candidats relus par le modèle.'))
          .addSlider((sl) => sl.setLimits(5, 30, 1).setValue(s.suggRerankTopN || 12).setDynamicTooltip().onChange(async (v) => { s.suggRerankTopN = v; await maj(); }));
        new obsidian.Setting(c)
          .setName(tr('Afficher la justification'))
          .setDesc(tr("Une phrase expliquant pourquoi chaque note est proposée. Sans elle, le reclassement est un peu plus rapide."))
          .addToggle((t) => t.setValue(s.suggRerankJustif !== false).onChange(async (v) => { s.suggRerankJustif = v; await maj(); this.plugin.majSuggestions(false, true); }));

        this._aide(c, tr("Garde-fous. Sans borne de longueur, un modèle qui ne referme pas sa réponse peut tourner plusieurs minutes à pleine charge : c'est arrivé, et mesuré."));
        new obsidian.Setting(c)
          .setName(tr('Longueur maximale de la réponse'))
          .setDesc(tr('En jetons.'))
          .addText((t) => t.setValue(String(s.suggRerankJetons || 400)).onChange(async (v) => { s.suggRerankJetons = Math.max(60, parseInt(v, 10) || 400); await maj(); }));
        new obsidian.Setting(c)
          .setName(tr('Délai maximal'))
          .setDesc(tr("En secondes. Au-delà, Ariane rend la main et garde le classement sans le modèle."))
          .addText((t) => t.setValue(String(s.suggRerankDelaiSec || 45)).onChange(async (v) => { s.suggRerankDelaiSec = Math.max(5, parseInt(v, 10) || 45); await maj(); }));
      }
    }

    this._section(c, tr('Maintenance'));
    new obsidian.Setting(c)
      .setName(tr("Reconstruire l'index maintenant"))
      .setDesc(tr('Réindexe les dossiers candidats et réencode si nécessaire.'))
      .addButton((b) => b.setButtonText(tr('Reconstruire')).onClick(async () => {
        const n = await this.plugin.construireIndexSuggestions();
        new obsidian.Notice(tr('Index reconstruit (') + n + ' notes).');
        this.plugin.majSuggestions(false, true);
      }));
  }

  ongletTaches(c, s, maj) {
    this._section(c, tr('Tâches'));
    this._aide(c, tr("Ariane crée une note par tâche (référence selon la forme réglée ci-dessous), lit les liens entre tâches pour en déduire compositions et blocages, et affiche le rétroplanning dans la frise."));

    new obsidian.Setting(c)
      .setName(tr('Dossier des tâches'))
      .setDesc(tr("Où Ariane crée les nouvelles tâches et où elle les cherche. Vide : « 8 - Tâches »."))
      .addText((t) => t.setValue(s.dossierTaches || '').setPlaceholder(tr('chemin dans le coffre'))
        .onChange(async (v) => { s.dossierTaches = v.trim().replace(/^\/+|\/+$/g, ''); await maj(); }));

    {
      const reg = new obsidian.Setting(c)
        .setName(tr('Forme de la référence'))
        .setDesc(tr("Numérotation incrémentale. {n} = le numéro, {n:3} = sur 3 chiffres. Le reste est littéral. Ne change que les tâches créées ensuite."));
      const apercu = reg.descEl.createDiv({ cls: 'zfa-gabarit-apercu' });
      const rendreApercu = (val) => {
        const ok = !!Ariane.analyserGabaritRef(val);
        apercu.setText(ok
          ? tr('Aperçu : ') + Ariane.referenceTacheSuivante([], val)
          : tr('Il faut exactement un jeton {n} ou {n:3}.'));
        apercu.toggleClass('est-invalide', !ok);
      };
      reg.addText((t) => {
        t.setValue(s.refGabarit || 'T-{n:3}').setPlaceholder('T-{n:3}');
        rendreApercu(t.getValue());
        t.onChange(async (v) => {
          rendreApercu(v);
          if (Ariane.analyserGabaritRef(v)) { s.refGabarit = v.trim(); await maj(); }
        });
      });
    }
    this._section(c, tr('Familles de tâches'));
    this._aide(c, tr("Chaque famille porte une couleur et une icône (cartes du canevas) et déclare les propriétés qu'elle ajoute à une tâche. La famille d'une tâche vit dans son champ « famille »."));
    this._tableFamillesTaches(c, s, maj);
    new obsidian.Setting(c)
      .setName(tr('Famille par défaut'))
      .setDesc(tr("Appliquée quand le champ « famille » est vide et qu'aucune règle ne tranche."))
      .addDropdown((d) => {
        for (const f of (s.famillesTaches || [])) d.addOption(f.id, f.nom || f.id);
        d.setValue(s.familleTacheDefaut || 'action')
          .onChange(async (v) => { s.familleTacheDefaut = v; await maj(); });
      });
    this._section(c, tr('Clés des propriétés de tâche'));
    this._aide(c, tr("Chaque propriété est écrite « préfixe + nom lisible » (« Tâche - Échéance »). Le préfixe évite les collisions avec d'autres notes. Le nom lisible se remplace ci-dessous ; le préfixe reste devant. « Renommer dans les notes » reporte ensuite l'ancien nom sur le nouveau."));
    // Les lignes « Clé : … » se rafraîchissent en direct, sans redessiner.
    const lignesCles = [];
    const rafraichirCles = () => {
      for (const { st, cle } of lignesCles) {
        st.setDesc(tr('Clé : ') + this.plugin.cleT(cle));
      }
    };
    new obsidian.Setting(c)
      .setName(tr('Préfixe'))
      .setDesc(tr('Vide = pas de préfixe. L\'espace final compte : « Tâche - ».'))
      .addText((t) => t.setPlaceholder('Tâche - ').setValue(s.prefixeTaches || '')
        .onChange(async (v) => {
          s.prefixeTaches = v; await maj(); rafraichirCles();
          this.plugin.harmoniserNomsColonnesBases().catch(() => {});
        }));
    new obsidian.Setting(c)
      .setName(tr('Masquer le préfixe à l\'affichage'))
      .setDesc(tr('Colonnes de frise, cartes du canevas et colonnes des bases affichent le nom sans le préfixe.'))
      .addToggle((t) => t.setValue(s.masquerPrefixeAffichage !== false)
        .onChange(async (v) => { s.masquerPrefixeAffichage = v; await maj(); }));
    {
      const ct = s.clesTaches || (s.clesTaches = {});
      const iconeAutre = {
        'bloque-par': 'ban', 'termine-le': 'calendar-check', source: 'book-marked',
        livrable: 'package', fichier: 'file', liste: 'list', 'rappel-id': 'bell',
        seances: 'users', evenements: 'calendar-clock', ressources: 'paperclip',
      };
      const genPar = {};
      for (const p of Ariane.PROPS_GENERIQUES) genPar[p.cle] = p;
      for (const cle of Ariane.CONCEPTS_TACHE) {
        if (cle === 'intitule') continue;
        const g = genPar[cle];
        const st = new obsidian.Setting(c).setName(g ? tr(g.defaut) : Ariane.libelleConcept(cle));
        const ic = createSpan({ cls: 'zfa-tache-ic' });
        obsidian.setIcon(ic, g ? g.icone : (iconeAutre[cle] || 'tag'));
        st.nameEl.prepend(ic);
        st.setDesc(tr('Clé : ') + this.plugin.cleT(cle));
        st.addText((t) => t
          .setPlaceholder(Ariane.libelleConcept(cle))
          .setValue(ct[cle] || '')
          .onChange(async (v) => {
            const t2 = v.trim();
            if (t2 && t2 !== Ariane.libelleConcept(cle)) ct[cle] = t2; else delete ct[cle];
            await maj();
            rafraichirCles();
          }));
        lignesCles.push({ st, cle });
      }
    }
    new obsidian.Setting(c)
      .setName(tr('Appliquer aux notes existantes'))
      .setDesc(tr("Renomme les propriétés dans toutes les notes de tâches (et elles seules). Une note qui porte déjà la nouvelle clé n'est pas touchée."))
      .addButton((b) => b.setButtonText(tr('Renommer dans les notes')).setWarning().onClick(async () => {
        const g = this.plugin;
        const avis = new obsidian.Notice(tr('Renommage en cours…'), 0);
        // Anciennes clés possibles : le concept nu, le préfixe déjà appliqué,
        // et d'éventuels anciens intitulés personnalisés restés en réglages.
        const stale = s.libellesTaches || {};
        const pa = (s.prefixeTachesApplique || '');
        let total = 0;
        for (const f of g.app.vault.getMarkdownFiles()) {
          if (!g.refDeChemin(f.path)) continue;
          const fm = (g.app.metadataCache.getFileCache(f) || {}).frontmatter || {};
          const aFaire = [];
          const cles = Object.keys(fm);
          for (const con of Ariane.CONCEPTS_TACHE) {
            const nk = g.cleT(con);
            if (nk in fm) continue;
            const lab = Ariane.libelleConcept(con);
            const perso = String((s.clesTaches || {})[con] || '').trim();
            const candidats = new Set([con, lab]);
            for (const base of [con, lab, perso, stale[con] && String(stale[con]).trim()]) {
              if (!base) continue;
              candidats.add(base);
              for (const p of [pa, s.prefixeTaches]) if (p) candidats.add(p + base);
            }
            // Toute clé « <préfixe finissant par un séparateur><concept ou libellé> ».
            const esc = (x) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
            const alts = [con, lab, perso].filter(Boolean).map(esc).join('|');
            const re = new RegExp('^.*[\\s\\-\u2013\u2014](?:' + alts + ')$', 'i');
            for (const k of cles) if (re.test(k)) candidats.add(k);
            for (const ancien of candidats) {
              if (ancien && ancien !== nk && (ancien in fm)) { aFaire.push([ancien, nk]); break; }
            }
          }
          if (!aFaire.length) continue;
          g.marquerEcriture(f.path);
          await g.app.fileManager.processFrontMatter(f, (x) => {
            for (const [a, nk] of aFaire) { x[nk] = x[a]; delete x[a]; }
          });
          total += aFaire.length;
        }
        s.prefixeTachesApplique = s.prefixeTaches || '';
        s.libellesTaches = {};
        await maj();
        avis.hide();
        new obsidian.Notice(total + tr(' propriété(s) renommée(s) dans les notes.'));
      }));
    new obsidian.Setting(c)
      .setName(tr('Nettoyer les clés résiduelles'))
      .setDesc(tr("Supprime des notes de tâches les propriétés en double laissées par un ancien nommage (ex. « Statut » quand « Tâche - statut » existe déjà). Ne touche qu'une clé reconnue comme variante d'un concept, et seulement si la clé actuelle est déjà là."))
      .addButton((b) => b.setButtonText(tr('Nettoyer')).setWarning().onClick(async () => {
        const g = this.plugin;
        const avis = new obsidian.Notice(tr('Nettoyage en cours…'), 0);
        const pa = s.prefixeTachesApplique || '';
        const esc = (x) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        let total = 0;
        for (const f of g.app.vault.getMarkdownFiles()) {
          if (!g.refDeChemin(f.path)) continue;
          const fm = (g.app.metadataCache.getFileCache(f) || {}).frontmatter || {};
          const cles = Object.keys(fm);
          const aSupprimer = new Set();
          for (const con of Ariane.CONCEPTS_TACHE) {
            const nk = g.cleT(con);
            if (!(nk in fm)) continue; // clé actuelle absente : on n'y touche pas
            const lab = Ariane.libelleConcept(con);
            const perso = String((s.clesTaches || {})[con] || '').trim();
            const variantes = new Set();
            for (const base of [con, lab, perso]) {
              if (!base) continue;
              variantes.add(base);
              for (const p of [pa, s.prefixeTaches]) if (p) variantes.add(p + base);
            }
            const alts = [con, lab, perso].filter(Boolean).map(esc).join('|');
            const re = new RegExp('^.*[\\s\\-\u2013\u2014](?:' + alts + ')$', 'i');
            for (const k of cles) {
              if (k === nk) continue;
              if (variantes.has(k) || re.test(k)) aSupprimer.add(k);
            }
          }
          if (!aSupprimer.size) continue;
          g.marquerEcriture(f.path);
          await g.app.fileManager.processFrontMatter(f, (x) => {
            for (const k of aSupprimer) delete x[k];
          });
          total += aSupprimer.size;
        }
        avis.hide();
        new obsidian.Notice(total + tr(' clé(s) résiduelle(s) supprimée(s).'));
      }));
    this._section(c, tr('Note de tâche'));
    new obsidian.Setting(c)
      .setName(tr('Habillage de la note de tâche'))
      .setDesc(tr('Dans une note de tâche : propriétés en grille ordonnée avec icônes. Le texte de la note garde son apparence native.'))
      .addToggle((t) => t.setValue(s.styleNoteTache === true)
        .onChange(async (v) => { s.styleNoteTache = v; await maj(); this.plugin.habillerNotesTache(); }));
    new obsidian.Setting(c)
      .setName(tr('CSS personnalisé'))
      .setDesc(tr("Injecté globalement dans Obsidian. Vise entre autres « .zfa-note-tache » (note de tâche), « .zfa-cnv-* » (canevas), « .zfa-gantt-* » (frise). Laisser vide pour ne rien injecter."))
      .setClass('zfa-css-perso-reglage')
      .addTextArea((t) => {
        t.setPlaceholder('.zfa-note-tache .metadata-container { ... }')
          .setValue(s.cssPersonnalise || '')
          .onChange(async (v) => {
            s.cssPersonnalise = v;
            await maj();
            this.plugin.appliquerCssPersonnalise();
          });
        t.inputEl.rows = 10;
        t.inputEl.style.width = '100%';
        t.inputEl.style.fontFamily = 'var(--font-monospace)';
      });
    this._section(c, tr('Tableau de bord'));
    this._aide(c, tr("La note « Gestion de l’organisation » compte le temps libre qui reste dans la semaine : la plage de travail de chaque jour, moins vos créneaux et vos rendez-vous."));
    const heure = (v, defaut) => (/^([01]\d|2[0-3]):[0-5]\d$/.test(String(v || '').trim()) ? String(v).trim() : defaut);
    new obsidian.Setting(c)
      .setName(tr('Plage de travail'))
      .setDesc(tr('Début et fin de journée, HH:MM.'))
      .addText((t) => t.setPlaceholder('09:00').setValue(s.organisationHeureDebut || '09:00')
        .onChange(async (v) => { s.organisationHeureDebut = heure(v, '09:00'); await maj(); }))
      .addText((t) => t.setPlaceholder('18:00').setValue(s.organisationHeureFin || '18:00')
        .onChange(async (v) => { s.organisationHeureFin = heure(v, '18:00'); await maj(); }));
    new obsidian.Setting(c)
      .setName(tr('Pause déjeuner'))
      .setDesc(tr('Retirée du temps libre, et jamais occupée par la répartition. Videz les deux champs pour n’en compter aucune.'))
      .addText((t) => t.setPlaceholder('12:00').setValue(s.organisationPauseDebut || '')
        .onChange(async (v) => { s.organisationPauseDebut = v.trim() ? heure(v, '12:00') : ''; await maj(); }))
      .addText((t) => t.setPlaceholder('13:00').setValue(s.organisationPauseFin || '')
        .onChange(async (v) => { s.organisationPauseFin = v.trim() ? heure(v, '13:00') : ''; await maj(); }));
    new obsidian.Setting(c)
      .setName(tr('Compter le week-end'))
      .addToggle((t) => t.setValue(s.organisationWeekend === true)
        .onChange(async (v) => { s.organisationWeekend = v; await maj(); }));
    this._aide(c, tr("« Répartir sur la semaine » : l’IA estime la taille de vos tâches (titre, famille, échéance, durée de vie, ce qui est déjà fait), puis Ariane place leurs créneaux dans vos plages libres. Rien n’est appliqué sans votre accord. Son IA se choisit dans l’onglet IA, ligne « Répartir la semaine »."));
    new obsidian.Setting(c)
      .setName(tr('Au plus, par jour'))
      .setDesc(tr('Heures de tâches par jour, créneaux déjà posés compris.'))
      .addSlider((sl) => sl.setLimits(2, 9, 0.5).setDynamicTooltip()
        .setValue(Number(s.organisationMaxJourH) || 6)
        .onChange(async (v) => { s.organisationMaxJourH = v; await maj(); }));
    new obsidian.Setting(c)
      .setName(tr('Temps laissé libre'))
      .setDesc(tr('Part du temps libre que la répartition ne remplit pas, pour l’imprévu (%).'))
      .addSlider((sl) => sl.setLimits(0, 50, 5).setDynamicTooltip()
        .setValue(Number.isFinite(Number(s.organisationReserve)) ? Number(s.organisationReserve) : 20)
        .onChange(async (v) => { s.organisationReserve = v; await maj(); }));
    new obsidian.Setting(c)
      .setName(tr('Abandon probable après'))
      .setDesc(tr('Semaines sans créneau, sans modification ni temps passé, avant qu’une tâche soit signalée comme probablement abandonnée.'))
      .addSlider((sl) => sl.setLimits(2, 12, 1).setDynamicTooltip()
        .setValue(Number(s.tachesSemainesAbandon) || 4)
        .onChange(async (v) => { s.tachesSemainesAbandon = v; await maj(); }));
    this._section(c, tr('Rappels'));
    this._aide(c, tr("Chaque tâche datée devient un rappel dans la liste de sa famille. Synchronisation bidirectionnelle : cocher un rappel termine la tâche, un rappel ajouté à la main dans une liste surveillée devient une tâche. Trois destinations, l'une ou l'autre : Apple Rappels (Mac), Google Tasks ou Microsoft To Do (tout système)."));
    const dest = this.plugin.destinationRappels();
    new obsidian.Setting(c)
      .setName(tr('Destination'))
      .addDropdown((d) => {
        if (obsidian.Platform.isMacOS) d.addOption('apple', 'Apple Rappels');
        d.addOption('google', 'Google Tasks');
        d.addOption('microsoft', 'Microsoft To Do');
        d.setValue(dest).onChange(async (v) => {
          s.rappelsDestination = v;
          this.plugin._listesDistantes = null;
          await maj();
          this.display();
        });
      });
    if (dest === 'apple') {
      this._reserveMac(c);
      this._aide(c, tr("La première synchronisation demande l'accès à Rappels."));
    } else if (dest === 'google') {
      this._aide(c, tr("Google Tasks ne garde que le jour de l'échéance : l'heure reste dans la note. Un compte Google relié avant l'arrivée de Google Tasks dans Ariane doit être relié à nouveau, pour autoriser les tâches. Pensez aussi à activer l'API Google Tasks dans votre projet Google (docs/google-agenda.md)."));
      if (this.plugin.sourceAgenda() === 'google-sync') {
        this._aide(c, tr('Le compte Google est celui de l’agenda synchronisé, réglé plus bas (Agenda en fond).'));
      } else {
        this._googleCompte(c, s, maj);
      }
    } else {
      this._microsoftCompte(c, s, maj);
    }
    // Suggestions de listes Apple Rappels, partagées par la liste par défaut et
    // les familles. Chargées à la volée sur macOS.
    if (dest === 'apple') {
      const dl = c.createEl('datalist');
      dl.id = 'zfa-dl-listes-rappels';
      for (const nom of (this.plugin._listesRappels || [])) dl.createEl('option', { value: nom });
      if (obsidian.Platform && obsidian.Platform.isMacOS && this.plugin._listesRappels === undefined) {
        this.plugin.chargerListesRappels().then(() => this.display());
      }
    }
    new obsidian.Setting(c)
      .setName(tr('Liste de rappels par défaut'))
      .setDesc(dest === 'apple' ? tr("Liste Apple Rappels d'une tâche quand sa famille n'en précise pas.")
        : tr("Liste d'une tâche quand sa famille n'en précise pas ; créée au besoin. Vide : la liste par défaut du compte."))
      .addText((t) => {
        t.inputEl.setAttribute('list', 'zfa-dl-listes-rappels');
        t.setValue(s.listeRappelsDefaut || '')
          .onChange(async (v) => { s.listeRappelsDefaut = v.trim(); await maj(); });
      });
    new obsidian.Setting(c)
      .setName(tr('Activer'))
      .addToggle((t) => t.setValue(s.rappelsActif === true)
        .onChange(async (v) => { s.rappelsActif = v; await maj(); this.display(); }));
    if (s.rappelsActif) {
      {
        const reg = new obsidian.Setting(c)
          .setName(tr('Titre du rappel'))
          .setDesc(tr("Jetons : {ref}, {intitule}, {famille}. Le reste est littéral."));
        const apercu = reg.descEl.createDiv({ cls: 'zfa-gabarit-apercu' });
        const echRef = Ariane.referenceTacheSuivante([], s.refGabarit);
        const rendreApercu = (val) => apercu.setText(tr('Aperçu : ') + Ariane.formatModele(
          val || '[{ref}] - {intitule}',
          { ref: echRef, intitule: tr('Relire le chapitre 2'), famille: tr('Lecture') }));
        reg.addText((t) => {
          t.setValue(s.rappelsFormatTitre || '[{ref}] - {intitule}')
            .setPlaceholder('[{ref}] - {intitule}');
          rendreApercu(t.getValue());
          t.onChange(async (v) => {
            rendreApercu(v);
            s.rappelsFormatTitre = v.trim() || '[{ref}] - {intitule}';
            await maj();
          });
        });
      }
      new obsidian.Setting(c)
        .setName(tr('Synchroniser automatiquement'))
        .addToggle((t) => t.setValue(s.rappelsAuto !== false)
          .onChange(async (v) => { s.rappelsAuto = v; await maj(); this.display(); }));
      if (s.rappelsAuto !== false) {
        new obsidian.Setting(c)
          .setName(tr('Intervalle de relève (minutes)'))
          .addText((t) => t.setValue(String(s.rappelsReleveMin || 10))
            .onChange(async (v) => {
              const n = parseInt(v, 10);
              s.rappelsReleveMin = Number.isFinite(n) && n >= 2 ? n : 10;
              await maj();
            }));
      }
      new obsidian.Setting(c)
        .setName(tr('Synchroniser maintenant'))
        .addButton((b) => b.setButtonText(tr('Pousser')).onClick(() => this.plugin.pousserRappels(false)))
        .addButton((b) => b.setButtonText(tr('Relever')).onClick(() => this.plugin.releverRappels(false)))
        .addExtraButton((b) => b.setIcon(dest === 'apple' ? 'refresh-cw' : 'list')
          .setTooltip(dest === 'apple' ? tr('Recharger la liste des listes') : tr('Voir les listes du compte'))
          .onClick(async () => {
            if (dest === 'apple') { await this.plugin.chargerListesRappels(); this.display(); return; }
            const svc = this.plugin._serviceRappels(dest);
            try {
              const l = await this.plugin.listesDistantes(svc, true);
              new obsidian.Notice(svc.nom + tr(' : listes ') + ([...l.parNom.keys()].join(', ') || tr('aucune')), 12000);
            } catch (e) { new obsidian.Notice(svc.nom + ' : ' + ((e && e.message) || e), 9000); }
          }));
    }
    new obsidian.Setting(c)
      .setName(tr('Retirer les tâches abandonnées'))
      .setDesc(tr("Une tâche passée en « abandonnée » voit son rappel supprimé, au lieu d'y rester ouvert. Une tâche terminée, elle, reste cochée."))
      .addToggle((t) => t.setValue(s.rappelsSupprimerAbandonnees !== false)
        .onChange(async (v) => { s.rappelsSupprimerAbandonnees = v; await maj(); }));
    this._section(c, tr('Agenda en fond'));
    this._aide(c, tr("Les événements d'un agenda s'affichent en fond de la vue calendrier. Deux sources, l'une ou l'autre : Apple Agenda (Mac), synchronisé avec les créneaux des tâches ; ou Google Agenda, en lecture seule, par l'adresse secrète iCal de chaque agenda (Google Agenda, puis Paramètres de l'agenda, « Adresse secrète au format iCal »)."));
    const source = this.plugin.sourceAgenda();
    new obsidian.Setting(c)
      .setName(tr('Source'))
      .addDropdown((d) => {
        if (obsidian.Platform.isMacOS) d.addOption('apple', tr('Apple Agenda (synchronisé)'));
        d.addOption('google', tr('Google Agenda (adresse iCal, lecture seule)'));
        d.addOption('google-sync', tr('Google Agenda (synchronisé, compte Google)'));
        d.setValue(source).onChange(async (v) => {
          s.agendaSource = v;
          await maj();
          this.plugin._fondCache = null;
          this.plugin._rafraichirFond();
          this.display();
        });
      });
    new obsidian.Setting(c).setName(tr('Notes d’événement automatiques'))
      .setDesc(tr('Calendriers dont chaque événement reçoit une note, jusqu’à un an à l’avance, séparés par des virgules. Vide : aucune note automatique.'))
      .addText((t) => t.setValue([].concat(s.notesEvenementsCalendriers || []).join(', '))
        .onChange(async (v) => {
          s.notesEvenementsCalendriers = v.split(',').map((x) => x.trim()).filter(Boolean);
          await maj();
        }));
    if (source === 'google-sync') {
      this._googleSynchro(c, s, maj);
      this._sousTitre(c, tr('Agendas affichés en fond'));
      this._aide(c, tr("Pour voir en fond d'autres agendas Google (ou les événements de vos calendriers de familles qui ne viennent pas d'Ariane), ajoutez leur adresse secrète iCal. Les événements créés par Ariane n'y figurent pas deux fois."));
    }
    if (source === 'google' || source === 'google-sync') this._agendasIcs(c, s, maj);

    this._section(c, tr('Apple Agenda'));
    this._reserveMac(c);
    if (this.plugin.sourceAgenda() !== 'apple') {
      this._aide(c, tr("La source choisie est Google Agenda : la synchronisation avec Apple Agenda est suspendue."));
      return;
    }
    this._aide(c, tr("macOS. Chaque créneau d'une tâche devient un événement dans le calendrier de sa famille. Synchro bidirectionnelle automatique : à chaque modif d'un côté (et au changement de fenêtre), déplacer/redimensionner l'événement dans Calendar réécrit le créneau. Les calendriers cochés s'affichent en fond de la vue calendrier."));
    // Suggestions de calendriers Apple, partagées par le calendrier par défaut
    // et les familles. Chargées à la volée sur macOS.
    {
      const dl = c.createEl('datalist');
      dl.id = 'zfa-dl-agendas';
      for (const nom of (this.plugin._agendas || [])) dl.createEl('option', { value: nom });
      if (obsidian.Platform && obsidian.Platform.isMacOS && this.plugin._agendas === undefined) {
        this.plugin.chargerAgendas().then(() => this.display());
      }
    }
    new obsidian.Setting(c)
      .setName(tr('Activer'))
      .addToggle((t) => t.setValue(s.agendaActif === true)
        .onChange(async (v) => { s.agendaActif = v; await maj(); this.display(); }));
    if (s.agendaActif) {
      new obsidian.Setting(c)
        .setName(tr('Calendrier par défaut'))
        .setDesc(tr("Calendrier Apple d'une tâche quand sa famille n'en précise pas."))
        .addText((t) => {
          t.inputEl.setAttribute('list', 'zfa-dl-agendas');
          t.setValue(s.agendaCalendrierDefaut || '')
            .onChange(async (v) => { s.agendaCalendrierDefaut = v.trim(); await maj(); });
        });
      {
        const reg = new obsidian.Setting(c)
          .setName(tr('Calendriers à afficher'))
          .setDesc(tr("Cochez les calendriers Apple à montrer en fond de la vue calendrier (Apple → Obsidian, lecture seule ; clic → Calendar.app). Rien n'y est écrit."));
        reg.addExtraButton((b) => b.setIcon('refresh-cw').setTooltip(tr('Recharger la liste des calendriers'))
          .onClick(async () => { this.plugin._agendas = undefined; await this.plugin.chargerAgendas(); this.display(); }));
        const boite = c.createDiv({ cls: 'zfa-agenda-coches' });
        const noms = this.plugin._agendas;
        if (noms === undefined) {
          boite.createDiv({ cls: 'zfa-agenda-coches-vide', text: tr('Chargement des calendriers…') });
          if (obsidian.Platform && obsidian.Platform.isMacOS) this.plugin.chargerAgendas().then(() => this.display());
        } else if (!noms.length) {
          const st = this.plugin._agendaStatut;
          boite.createDiv({ cls: 'zfa-agenda-coches-vide',
            text: (st === 2 || st === 1 || st === 4)
              ? tr('Accès Calendriers : ') + this.plugin._libelleStatutAgenda(st) + '. '
                + tr('Autorisez « Calendriers » pour Obsidian dans Réglages système → Confidentialité et sécurité.')
              : tr('Aucun calendrier détecté.') });
        } else {
          const coches = new Set(this.plugin._agendasCoches());
          for (const nom of noms) {
            const l = boite.createEl('label', { cls: 'zfa-agenda-coche' });
            const cb = l.createEl('input', { type: 'checkbox' });
            cb.checked = coches.has(nom);
            l.createSpan({ text: nom });
            cb.addEventListener('change', async () => {
              const cur = new Set(this.plugin._agendasCoches());
              if (cb.checked) cur.add(nom); else cur.delete(nom);
              s.agendaCalendriersAffiches = [...cur];
              await maj();
              this.plugin._rafraichirFond();
            });
          }
        }
      }
      {
        const reg = new obsidian.Setting(c)
          .setName(tr("Titre de l'événement"))
          .setDesc(tr("Jetons : {ref}, {intitule}, {famille}. Le reste est littéral."));
        const apercu = reg.descEl.createDiv({ cls: 'zfa-gabarit-apercu' });
        const echRef = Ariane.referenceTacheSuivante([], s.refGabarit);
        const rendreApercu = (val) => apercu.setText(tr('Aperçu : ') + Ariane.formatModele(
          val || '[{ref}] - {intitule}',
          { ref: echRef, intitule: tr('Relire le chapitre 2'), famille: tr('Lecture') }));
        reg.addText((t) => {
          t.setValue(s.agendaFormatTitre || '[{ref}] - {intitule}')
            .setPlaceholder('[{ref}] - {intitule}');
          rendreApercu(t.getValue());
          t.onChange(async (v) => {
            rendreApercu(v);
            s.agendaFormatTitre = v.trim() || '[{ref}] - {intitule}';
            await maj();
          });
        });
      }
      new obsidian.Setting(c)
        .setName(tr('Synchroniser automatiquement'))
        .addToggle((t) => t.setValue(s.agendaAuto !== false)
          .onChange(async (v) => { s.agendaAuto = v; await maj(); this.display(); }));
      if (s.agendaAuto !== false) {
        new obsidian.Setting(c)
          .setName(tr('Intervalle de relève (minutes)'))
          .addText((t) => t.setValue(String(s.agendaReleveMin || 10))
            .onChange(async (v) => {
              const n = parseInt(v, 10);
              s.agendaReleveMin = Number.isFinite(n) && n >= 2 ? n : 10;
              await maj();
            }));
      }
      new obsidian.Setting(c)
        .setName(tr('Fenêtre de relève (jours)'))
        .addText((t) => t.setValue(String(s.agendaFenetreJours || 120))
          .onChange(async (v) => {
            const n = parseInt(v, 10);
            s.agendaFenetreJours = Number.isFinite(n) && n >= 7 ? n : 120;
            await maj();
          }));
      new obsidian.Setting(c)
        .setName(tr('Synchroniser maintenant'))
        .addButton((b) => b.setButtonText(tr('Pousser')).onClick(() => this.plugin.pousserAgenda(false)))
        .addButton((b) => b.setButtonText(tr('Relever')).onClick(() => this.plugin.releverAgenda(false)))
        .addExtraButton((b) => b.setIcon('refresh-cw').setTooltip(tr('Recharger la liste des calendriers'))
          .onClick(async () => { this.plugin._agendas = undefined; await this.plugin.chargerAgendas(); this.display(); }));
    }
  }

  ongletVues(c, s, maj) {
    this._section(c, tr('Calendrier'));
    this._aide(c, tr("La vue calendrier des bases de tâches."));
    new obsidian.Setting(c)
      .setName(tr('Travail réel sur le calendrier'))
      .setDesc(tr('Dans la vue semaine : chaque créneau entamé se remplit du temps réellement passé sur sa tâche, et le rail à gauche de chaque jour montre quand vous avez travaillé, à la couleur de la tâche (plein dans Obsidian, pâle hors Obsidian avec ActivityWatch).'))
      .addToggle((t) => t.setValue(s.calTravailReel !== false).onChange(async (v) => {
        s.calTravailReel = v; await maj();
        if (this.plugin._peindreTravailCalendriers) this.plugin._peindreTravailCalendriers();
      }));
    this._section(c, tr('Vue Frise'));
    new obsidian.Setting(c)
      .setName(tr('Couleur des barres'))
      .setDesc(tr('Famille, statut, arborescence (une couleur par tâche racine), priorité ou avancement. Réglable aussi dans la barre de la vue.'))
      .addDropdown((d) => {
        for (const [v, lib] of Ariane.MODES_COULEUR_FRISE) d.addOption(v, tr(lib));
        return d.setValue(s.friseBarreCouleur || 'famille')
          .onChange(async (v) => { s.friseBarreCouleur = v; await maj(); });
      });
    new obsidian.Setting(c)
      .setName(tr('Révéler la lignée au survol'))
      .setDesc(tr('Survoler une barre met en valeur ses parents et ses sous-tâches, reliés par un trait.'))
      .addToggle((t) => t.setValue(s.friseLignageSurvol !== false)
        .onChange(async (v) => { s.friseLignageSurvol = v; await maj(); }));
    this._section(c, tr('Canevas'));
    this._aide(c, tr("Les tâches se posent sur n'importe quel canevas Obsidian (fichier .canvas) : clic droit sur le fond, connexion tirée d'une carte, ou panneau « Tâches Ariane » dans les commandes du canevas. Sélectionner une arête entre deux tâches propose, dans la barre du canevas, d'en faire une relation mère / sous-tâche ou un blocage. Un canevas par thème, ou un seul : à votre guise."));
    new obsidian.Setting(c)
      .setName(tr('Dossier des canevas'))
      .setDesc(tr('Où se rangent les canevas de tâches, et où les commandes les cherchent. Vide : un dossier « Canevas » dans le dossier des tâches.'))
      .addText((t) => t.setValue(s.canevasDossier || '')
        .setPlaceholder(((s.dossierTaches || '') ? s.dossierTaches + '/' : '') + 'Canevas')
        .onChange(async (v) => { s.canevasDossier = v.trim(); await maj(); }));
    new obsidian.Setting(c)
      .setName(tr('Notes en cartes compactes'))
      .setDesc(tr('Une note ordinaire posée sur un canevas montre seulement son alias et sa référence, aux couleurs de sa famille ; le chevron l’agrandit sur son contenu, puis la referme. Coupé : l’affichage natif du canevas.'))
      .addToggle((t) => t.setValue(s.canevasNotesCompactes !== false)
        .onChange(async (v) => { s.canevasNotesCompactes = v; await maj(); this._rafraichirCanevas(); }));
    new obsidian.Setting(c)
      .setName(tr('Forme des liens entre tâches'))
      .setDesc(tr('Angulaire : à angles droits, en contournant les cartes, comme dans l’ancien graphe. Courbe : le tracé du canevas. Droite : un trait direct. Les liens vers d’autres nœuds gardent le tracé du canevas.'))
      .addDropdown((d) => d
        .addOption('angulaire', tr('Angulaire'))
        .addOption('courbe', tr('Courbe'))
        .addOption('droite', tr('Droite'))
        .setValue(s.canevasLiens || 'angulaire')
        .onChange(async (v) => { s.canevasLiens = v; await maj(); this._rafraichirCanevas(); this.display(); }));
    new obsidian.Setting(c)
      .setName(tr('Côtés selon la disposition'))
      .setDesc(tr('Un lien part du flanc de la carte quand les deux sont côte à côte, du bas quand elles sont empilées, et change de côté quand on les déplace. Plusieurs liens sur un même côté s’y répartissent.'))
      .addToggle((t) => t.setValue(s.canevasCotesAuto !== false)
        .onChange(async (v) => { s.canevasCotesAuto = v; await maj(); this._rafraichirCanevas(); }));
    if ((s.canevasLiens || 'angulaire') === 'angulaire') {
      new obsidian.Setting(c)
        .setName(tr('Ponts aux croisements'))
        .setDesc(tr('Là où deux liens se croisent, le lien horizontal enjambe l’autre par un petit arc.'))
        .addToggle((t) => t.setValue(s.canevasPonts !== false)
          .onChange(async (v) => { s.canevasPonts = v; await maj(); this._rafraichirCanevas(); }));
    }
    new obsidian.Setting(c)
      .setName(tr('Style par relation'))
      .setDesc(tr('La hiérarchie en trait plein discret, le blocage en rouge et en pointillés.'))
      .addToggle((t) => t.setValue(s.canevasStyleRelation !== false)
        .onChange(async (v) => { s.canevasStyleRelation = v; await maj(); this._rafraichirCanevas(); }));
    new obsidian.Setting(c)
      .setName(tr('Confirmer avant de supprimer une tâche'))
      .setDesc(tr('Demander une validation quand on supprime une tâche depuis le canevas (clic droit). Retirer une carte du canevas, elle, ne supprime rien.'))
      .addToggle((t) => t.setValue(s.articulationConfirmerSuppression !== false)
        .onChange(async (v) => { s.articulationConfirmerSuppression = v; await maj(); }));
    new obsidian.Setting(c)
      .setName(tr('Largeur des cartes (px)'))
      .setDesc(tr('Largeur d’une carte à sa pose. Chaque carte reste redimensionnable ; sa hauteur suit son contenu.'))
      .addSlider((sl) => sl.setLimits(240, 640, 10).setDynamicTooltip()
        .setValue(Number.isFinite(s.canevasLargeurCarte) ? s.canevasLargeurCarte : 400)
        .onChange(async (v) => { s.canevasLargeurCarte = v; await maj(); }));
    new obsidian.Setting(c)
      .setName(tr('Tracer les relations à la pose'))
      .setDesc(tr('Poser une carte trace aussitôt ses liens (mère, sous-tâches, blocages) avec les cartes déjà présentes.'))
      .addToggle((t) => t.setValue(s.canevasRelierAuto !== false)
        .onChange(async (v) => { s.canevasRelierAuto = v; await maj(); }));
    this._section(c, tr('Icônes des vues de base'));
    this._aide(c, tr("Obsidian n'attache qu'une icône par type de vue : toutes les vues « tableau » d'une base portent la même. Clic droit sur l'icône d'une vue, dans la barre d'outils de la base ou dans son menu déroulant, pour en choisir une autre. La commande « Bases : icône de la vue affichée… » fait la même chose. Les icônes posées se retrouvent ici."));
    new obsidian.Setting(c)
      .setName(tr('Reprendre les icônes de dossier'))
      .setDesc(tr("Une vue qui filtre sur un dossier prend l'icône que vous avez donnée à ce dossier avec Iconize. Une icône posée à la main sur la vue reste prioritaire. Les jeux d'icônes autres que Lucide, et les emojis mis à part, ne se dessinent pas ici."))
      .addToggle((t) => t.setValue(s.basesIconesDossiers !== false)
        .onChange(async (v) => {
          s.basesIconesDossiers = v;
          await maj();
          if (this.plugin.iconesBases) this.plugin.iconesBases.repeindreTout();
        }));

    // Ce que la résolution donne, base par base : d'où vient chaque icône, et
    // pourquoi une vue n'en a pas. C'est le premier endroit où regarder.
    const etat = c.createDiv({ cls: 'zfa-icones-etat' });
    const relire = new obsidian.Setting(c);
    relire.setName(tr('Vérifier la résolution'))
      .setDesc(tr('Relit les fichiers .base et les réglages d’Iconize, puis montre ce que chaque vue obtient.'))
      .addButton((b2) => b2.setButtonText(tr('Relire')).onClick(async () => {
        if (this.plugin.iconesBases) this.plugin.iconesBases.oublierCaches();
        await this._etatIcones(etat);
      }));
    this._etatIcones(etat);

    const icones = s.basesIcones || {};
    const cles = Object.keys(icones).sort();
    if (!cles.length) {
      this._aide(c, tr('Aucune icône posée pour le moment.'));
    } else {
      for (const cle of cles) {
        const coupe = cle.split('::');
        const nom = coupe.pop();
        const base = coupe.join('::').split('/').pop().replace(/\.base$/, '');
        const reglage = new obsidian.Setting(c).setName(nom).setDesc(base);
        const apercu = reglage.nameEl.createSpan({ cls: 'zfa-icone-apercu est-en-ligne' });
        try { obsidian.setIcon(apercu, icones[cle]); } catch (e) { /* nom inconnu */ }
        reglage.addExtraButton((b) => b.setIcon('trash-2').setTooltip(tr('Retirer'))
          .onClick(async () => {
            const table = Object.assign({}, s.basesIcones || {});
            delete table[cle];
            s.basesIcones = table;
            await maj();
            if (this.plugin.iconesBases) this.plugin.iconesBases.definir('', '', '');
            this.display();
          }));
      }
    }
    this._section(c, tr('Vocabulaire des schémas'));
    this._aide(c, tr("Les étiquettes admises sur vos schémas. Une liste vide n'impose rien. Un terme par ligne."));
    new obsidian.Setting(c)
      .setName(tr('Relations admises'))
      .setDesc(tr("Étiquettes portées par les flèches, ex. « précède », « contredit »."))
      .addTextArea((t) => {
        t.inputEl.rows = 4;
        t.setValue((s.cartesRelations || []).join('\n'));
        t.onChange(async (v) => { s.cartesRelations = v.split('\n').map((x) => x.trim()).filter(Boolean); await maj(); });
      });
    new obsidian.Setting(c)
      .setName(tr('Types de blocs admis'))
      .setDesc(tr('Étiquettes portées par les formes, ex. « concept », « acteur ».'))
      .addTextArea((t) => {
        t.inputEl.rows = 4;
        t.setValue((s.cartesTypesBlocs || []).join('\n'));
        t.onChange(async (v) => { s.cartesTypesBlocs = v.split('\n').map((x) => x.trim()).filter(Boolean); await maj(); });
      });
    new obsidian.Setting(c)
      .setName(tr('Vocabulaire strict'))
      .setDesc(tr("Signale en erreur toute étiquette hors des listes ci-dessus. Sans cela, elles sont seulement signalées comme inconnues."))
      .addToggle((t) => t.setValue(!!s.cartesStrict).onChange(async (v) => { s.cartesStrict = v; await maj(); }));

    this._aide(c, tr('Schémas draw.io (.drawio.svg) et notes associées. L’éditeur lui-même est fourni par un greffon draw.io, qu’Ariane ne remplace pas.'));

    new obsidian.Setting(c)
      .setName(tr('Recopier le contenu dans la note'))
      .setDesc(tr('Entretient un encart « Contenu du schéma » dans la note associée, ce qui rend les blocs et relations cherchables.'))
      .addToggle((t) => t.setValue(s.schemaSyncAuto !== false).onChange(async (v) => { s.schemaSyncAuto = v; await maj(); }));
    new obsidian.Setting(c)
      .setName(tr('Étiquettes implicites'))
      .setDesc(tr('Quand plusieurs flèches partent d’un même bloc et qu’une seule porte une étiquette, elle vaut pour tout le faisceau. Sans effet si deux étiquettes différentes coexistent.'))
      .addToggle((t) => t.setValue(s.schemaPropagerEtiquettes !== false).onChange(async (v) => { s.schemaPropagerEtiquettes = v; await maj(); }));

    this._section(c, tr('Export SVG des schémas'));
    new obsidian.Setting(c)
      .setName(tr('Police'))
      .addText((t) => t.setValue(s.cartesSvgPolice || 'Helvetica').onChange(async (v) => { s.cartesSvgPolice = v.trim() || 'Helvetica'; await maj(); }));
    new obsidian.Setting(c)
      .setName(tr('Corps (pt)'))
      .addText((t) => t.setValue(String(s.cartesSvgTaille || 10)).onChange(async (v) => { s.cartesSvgTaille = Number(v) || 10; await maj(); }));
  }

  ongletTemps(c, s, maj) {
    this._section(c, tr('Compteur'));
    this._aide(c, tr("Le compteur mesure le temps passé dans une note ouverte en édition. Il se met en pause dès que le clavier et la souris se taisent, ou que la fenêtre perd le focus : il compte donc le travail effectif, non la présence devant l'écran. Le total est inscrit en minutes dans une propriété de la note."));

    new obsidian.Setting(c)
      .setName(tr('Activer le compteur'))
      .addToggle((t) => t.setValue(s.tempsActif !== false).onChange(async (v) => { s.tempsActif = v; await maj(); }));
    new obsidian.Setting(c)
      .setName(tr('Propriété où inscrire le total'))
      .setDesc(tr('En minutes, dans le frontmatter de chaque note.'))
      .addText((t) => t.setValue(s.tempsPropriete || 'temps-passe').onChange(async (v) => { s.tempsPropriete = v.trim() || 'temps-passe'; await maj(); }));
    new obsidian.Setting(c)
      .setName(tr("Pause après ce silence"))
      .setDesc(tr("En secondes, sans clavier ni souris. 120 convient à la rédaction, où l'on s'arrête pour réfléchir ; 30 ne compte que la frappe."))
      .addText((t) => t.setValue(String(s.tempsInactiviteSec || 120)).onChange(async (v) => { s.tempsInactiviteSec = Math.max(10, parseInt(v, 10) || 120); await maj(); }));
    new obsidian.Setting(c)
      .setName(tr('Écrire dans la note au plus tous les'))
      .setDesc(tr("En secondes. Espacer les écritures évite d'agiter la synchronisation ; le temps en attente n'est jamais perdu, il est reporté en quittant la note."))
      .addText((t) => t.setValue(String(s.tempsEcritureSec || 300)).onChange(async (v) => { s.tempsEcritureSec = Math.max(60, parseInt(v, 10) || 300); await maj(); }));
    new obsidian.Setting(c)
      .setName(tr('Ignorer les notes verrouillées'))
      .setDesc(tr("Les notes portant « locked: true » ne sont pas chronométrées."))
      .addToggle((t) => t.setValue(s.tempsIgnorerVerrouillees !== false).onChange(async (v) => { s.tempsIgnorerVerrouillees = v; await maj(); }));
    new obsidian.Setting(c)
      .setName(tr('Dossiers exclus du compteur'))
      .setDesc(tr("Un chemin de dossier par ligne. Les notes de ces dossiers, et de leurs sous-dossiers, ne sont pas chronométrées."))
      .addTextArea((t) => {
        t.setPlaceholder('08 - Tâches\n99 - Archives')
          .setValue(s.tempsDossiersExclus || '')
          .onChange(async (v) => { s.tempsDossiersExclus = v; await maj(); });
        t.inputEl.rows = 3;
        t.inputEl.style.width = '100%';
      });
    new obsidian.Setting(c)
      .setName(tr("Barre d'état"))
      .setDesc(tr("Temps de la note en cours. Le point est plein quand le compteur tourne, vide en pause. Un clic ouvre la chronologie."))
      .addToggle((t) => t.setValue(s.tempsBarreEtat !== false).onChange(async (v) => { s.tempsBarreEtat = v; await maj(); }));
    new obsidian.Setting(c)
      .setName(tr("Créneau en cours dans la barre d'état"))
      .setDesc(tr("La tâche du créneau en cours, une jauge, le temps passé et le temps restant ; hors créneau, le prochain de la journée. Un clic ouvre la tâche."))
      .addToggle((t) => t.setValue(s.creneauBarreEtat !== false).onChange(async (v) => {
        s.creneauBarreEtat = v; await maj(); this.plugin.rafraichirBarreCreneau();
      }));
    new obsidian.Setting(c)
      .setName(tr("Infobulle dans l'explorateur"))
      .addToggle((t) => t.setValue(s.tempsInfobulleExplorateur !== false).onChange(async (v) => { s.tempsInfobulleExplorateur = v; await maj(); }));
    this._aide(c, tr("Le temps de chaque jour est gardé dans « .ariane/jours/AAAA-MM-JJ.json », un dossier caché à la racine du coffre, avec les sessions, l'activité hors Obsidian et le bilan de la journée. La chronologie l'affiche, jour par jour."));
    new obsidian.Setting(c)
      .setName(tr('Jours gardés en mémoire'))
      .setDesc(tr("Les jours récents dont le temps est rechargé au démarrage, pour les vues et les analyses. Les fichiers du jour, eux, restent tous."))
      .addText((t) => t.setValue(String(s.tempsRetenirJours || 120)).onChange(async (v) => { s.tempsRetenirJours = Math.max(7, parseInt(v, 10) || 120); await maj(); }));
    this._section(c, tr("Activité hors d'Obsidian (ActivityWatch)"));
    this._aide(c, tr("ActivityWatch, logiciel libre installé à part, relève l'application au premier plan, le titre de sa fenêtre, l'absence du clavier et, avec son extension, l'onglet actif du navigateur. Ariane interroge son serveur local, classe ce relevé selon vos règles et l'affiche en créneaux « réels » dans la vue semaine du calendrier, en mince colonne à gauche de chaque jour. Rien n'est écrit dans le coffre, et rien ne quitte l'ordinateur."));
    new obsidian.Setting(c)
      .setName(tr('Activer'))
      .addToggle((t) => t.setValue(s.activiteActif === true).onChange(async (v) => {
        s.activiteActif = v; await maj(); this.plugin._rafraichirActivite(true); this.display();
      }));
    if (s.activiteActif) {
      new obsidian.Setting(c)
        .setName(tr('Adresse du serveur'))
        .setDesc(tr("Celle d'ActivityWatch sur cette machine. Propre à cette machine : jamais reprise dans un profil exporté."))
        .addText((t) => t.setPlaceholder('http://localhost:5600').setValue(s.activiteUrl || '')
          .onChange(async (v) => { s.activiteUrl = v.trim() || 'http://localhost:5600'; await maj(); this.plugin._awBucketsCache = null; }))
        .addButton((b) => b.setButtonText(tr('Tester')).onClick(async () => {
          new obsidian.Notice(await this.plugin.testerActivityWatch(), 8000);
          this.plugin._rafraichirActivite(true);
        }));
      // Une seule liste de catégories, pour les règles et pour l'IA.
      const nomsCategories = () => Ariane.compilerCategoriesIA(s.activiteCategoriesIA).map((x) => x.nom);
      new obsidian.Setting(c)
        .setName(tr('Catégories'))
        .setDesc(tr("Le nom, la couleur, et ce que la catégorie recouvre : cette description guide l'IA, soyez précis. Les règles ci-dessous et les résumés de l'IA rangent le temps dans ces catégories. Désignez ensuite celle de la vie privée et des distractions."))
        .addButton((b) => b.setButtonText(tr('Rétablir les catégories par défaut')).onClick(async () => {
          s.activiteCategoriesIA = DEFAULT_SETTINGS.activiteCategoriesIA;
          s.activiteCategoriePrivee = Ariane.devinerCategoriePrivee(Ariane.compilerCategoriesIA(s.activiteCategoriesIA));
          await maj(); this.plugin._rafraichirActiviteDiffere(); this.display();
        }));
      // La catégorie de la vie privée suit sa ligne : renommée, déplacée,
      // elle reste désignée ; supprimée, plus aucune ne l'est.
      const hotePrivee = { el: null };
      const dessinerPrivee = () => {
        if (!hotePrivee.el) return;
        hotePrivee.el.empty();
        const cats = Ariane.compilerCategoriesIA(s.activiteCategoriesIA);
        const actuelle = Ariane.categoriePriveeDe(cats, s.activiteCategoriePrivee);
        new obsidian.Setting(hotePrivee.el)
          .setName(tr('Catégorie de la vie privée'))
          .setDesc(tr("Celle où vont la vie privée et les distractions : ses créneaux sont rayés au calendrier, comptés à part dans le bilan, et ses sites relevés comme distractions. Son nom est libre. Aucune : les créneaux personnels s'affichent sous « Personnel »."))
          .addDropdown((d) => {
            d.addOption('', tr('Aucune'));
            for (const x of cats) d.addOption(x.nom, x.nom);
            d.setValue(actuelle ? actuelle.nom : '');
            d.onChange(async (v) => { s.activiteCategoriePrivee = v; await maj(); this.plugin._rafraichirActiviteDiffere(); });
          });
      };
      this._editeurLignes(c, {
        lire: () => Ariane.compilerCategoriesIA(s.activiteCategoriesIA).map((x) => Object.assign(x,
          { _privee: !!Ariane.categoriePriveeDe([x], s.activiteCategoriePrivee) })),
        ecrire: async (l) => {
          s.activiteCategoriesIA = Ariane.texteCategoriesIA(l);
          const p = l.find((x) => x._privee);
          const gardees = l.filter((x) => String(x.nom || '').trim());
          if (!p) s.activiteCategoriePrivee = '';
          else if (gardees.includes(p)) s.activiteCategoriePrivee = (Ariane.compilerCategoriesIA(s.activiteCategoriesIA)[gardees.indexOf(p)] || {}).nom || '';
          await maj(); this.plugin._rafraichirActiviteDiffere(); dessinerPrivee();
        },
        nouvelle: () => ({ nom: '', couleur: '#6c8ead', description: '' }),
        ajout: tr('Ajouter une catégorie'),
        champs: [
          { cle: 'couleur', type: 'couleur' },
          { cle: 'nom', place: tr('Nom'), largeur: '170px' },
          { cle: 'description', place: tr('Ce qu\'elle recouvre, pour guider l\'IA'), large: true },
        ],
      });
      hotePrivee.el = c.createDiv({ cls: 'zfa-reglage-categorie-privee' });
      dessinerPrivee();
      new obsidian.Setting(c)
        .setName(tr('Règles de classement'))
        .setDesc(tr("Une règle par ligne, la première qui correspond l'emporte ; elle range le temps dans une des catégories ci-dessus, ou l'écarte. Motifs séparés par des virgules, cherchés sans égard à la casse dans l'application, le titre de la fenêtre et l'adresse ; « app: », « titre: » ou « url: » restreint à ce champ, /…/ est une expression régulière."));
      this._editeurLignes(c, {
        lire: () => Ariane.lignesReglesActivite(s.activiteRegles),
        ecrire: async (l) => { s.activiteRegles = Ariane.texteReglesActivite(l.map((x) => Object.assign({}, x, { couleur: '' }))); await maj(); this.plugin._rafraichirActiviteDiffere(); },
        nouvelle: () => ({ categorie: nomsCategories()[0] || '', couleur: '', motifs: '' }),
        ajout: tr('Ajouter une règle'),
        champs: [
          { cle: 'categorie', type: 'choix', largeur: '200px',
            options: () => nomsCategories().map((n) => [n, n]).concat([['-', tr('Écarter')]]) },
          { cle: 'motifs', place: tr('app:Zotero, .pdf, cairn.info'), large: true },
        ],
      });
      // Le temps passé dans Obsidian, par genre de fichier au premier plan :
      // ces règles d'Ariane passent avant les vôtres.
      this._sousTitre(c, tr('Temps passé dans Obsidian'));
      this._aide(c, tr("Ariane lit dans le titre de la fenêtre le fichier au premier plan et classe ce temps d'après lui, avant vos règles. L'IA suit le même classement quand elle résume un créneau. Chaque liste propose vos catégories de l'IA."));
      const choixObs = Object.assign({}, s.activiteObsidian || {});
      const nomsCats = Ariane.compilerCategoriesIA(s.activiteCategoriesIA).map((x) => x.nom);
      const defauts = Ariane.categoriesObsidian(Ariane.compilerCategoriesIA(s.activiteCategoriesIA), {});
      const libelles = {
        note: [tr('Une note du coffre'), tr('Une note ouverte, quel que soit son dossier.')],
        document: [tr('Un document'), tr('Word, PowerPoint ou Excel ouvert dans OnlyOffice (et OnlyOffice lui-même), un schéma draw.io.')],
        lecture: [tr('Un PDF ou un EPUB'), tr('Lecteur de PDF d’Obsidian ou de ZotFlow.')],
        reste: [tr('Le reste d’Obsidian'), tr('Bases (« Tâches »), calendrier, frise, paramètres, nouvel onglet.')],
      };
      for (const g of Ariane.GENRES_OBSIDIAN) {
        new obsidian.Setting(c)
          .setName(libelles[g.cle][0])
          .setDesc(libelles[g.cle][1])
          .addDropdown((d) => {
            d.addOption('', tr('Par défaut : ') + defauts[g.cle].nom);
            for (const n of nomsCats) d.addOption(n, n);
            d.addOption('-', tr('Ne pas compter'));
            const v = String(choixObs[g.cle] || '');
            if (v && v !== '-' && !nomsCats.includes(v)) d.addOption(v, v);
            d.setValue(v).onChange(async (x) => {
              choixObs[g.cle] = x;
              s.activiteObsidian = Object.assign({}, choixObs);
              await maj(); this.plugin._rafraichirActiviteDiffere();
            });
          });
      }
      new obsidian.Setting(c)
        .setName(tr('Catégorie par défaut'))
        .setDesc(tr("Pour ce qu'aucune règle ne classe."))
        .addDropdown((d) => {
          d.addOption('', tr('Ne pas afficher ce temps'));
          const noms = nomsCategories();
          for (const n of noms) d.addOption(n, n);
          if (s.activiteAutre && !noms.includes(s.activiteAutre)) d.addOption(s.activiteAutre, s.activiteAutre);
          d.setValue(s.activiteAutre || '').onChange(async (v) => { s.activiteAutre = v; await maj(); this.plugin._rafraichirActiviteDiffere(); });
        });
      new obsidian.Setting(c)
        .setName(tr('Grain'))
        .setDesc(tr("En minutes. La journée est découpée en tranches de cette durée ; chacune prend la catégorie qui l'a le plus occupée. Une interruption plus courte qu'une tranche ne coupe pas un créneau."))
        .addText((t) => t.setValue(String(s.activiteGrainMin || 5))
          .onChange(async (v) => { s.activiteGrainMin = Math.min(60, Math.max(1, parseInt(v, 10) || 5)); await maj(); this.plugin._rafraichirActiviteDiffere(); }));
      new obsidian.Setting(c)
        .setName(tr('Durée minimale'))
        .setDesc(tr('En minutes de temps actif. Un créneau réel qui en compte moins est écarté, et ses voisins de même catégorie se rejoignent.'))
        .addText((t) => t.setValue(String(s.activiteDureeMin == null ? 10 : s.activiteDureeMin))
          .onChange(async (v) => { const n = parseInt(v, 10); s.activiteDureeMin = Number.isFinite(n) ? Math.max(0, n) : 10; await maj(); this.plugin._rafraichirActiviteDiffere(); }));
    }
    if (obsidian.Platform.isMacOS) {
      this._section(c, tr('iPhone'));
      new obsidian.Setting(c)
        .setName(tr('Temps d’écran de l’iPhone'))
        .setDesc(tr("Ajoute aux créneaux hors Obsidian ceux de l'iPhone, sur la même ligne. Il faut activer « Partager entre les appareils » dans Temps d'écran (iPhone et Mac) et donner à Obsidian l'« Accès complet au disque ». L'iPhone envoie ses relevés au Mac surtout la nuit : sa journée apparaît le lendemain. Quand le Mac est utilisé en même temps, il l'emporte ; le téléphone est noté comme une interruption."))
        .addToggle((t) => t.setValue(s.iphoneActif !== false).onChange(async (v) => {
          s.iphoneActif = v; await maj(); this.plugin._rafraichirActivite(true);
        }));
    }
    if (s.activiteActif) {
      this._section(c, tr('Micro-interruptions'));
      this._aide(c, tr("Un coup d'œil de quelques secondes à un site sans rapport, ou au téléphone, coupe la concentration sans former de créneau. Ariane les relève dès quelques secondes et les marque d'un trou dans la bande du créneau de travail, au calendrier (détail au survol) ; la synthèse de la chronologie et le résumé de la journée en tirent la concentration de la journée. Une distraction : un site ou une application de la liste ci-dessous, ou d'une catégorie de distraction de vos règles, ou appris de l'IA (commande « Distractions : classer les sites et applications inconnus »). Le téléphone utilisé pendant que le Mac l'est en est toujours une."));
      new obsidian.Setting(c)
        .setName(tr('Micro-interruption la plus courte'))
        .setDesc(tr('En secondes.'))
        .addText((t) => t.setValue(String(s.distractionSeuilSec || 5))
          .onChange(async (v) => { s.distractionSeuilSec = Math.max(1, parseInt(v, 10) || 5); await maj(); this.plugin._rafraichirActiviteDiffere(); }));
      const liste = (cle, nom, desc, exemple) => new obsidian.Setting(c).setName(nom).setDesc(desc)
        .addTextArea((t) => {
          t.setPlaceholder(exemple).setValue(s[cle] || '').onChange(async (v) => { s[cle] = v; await maj(); this.plugin._rafraichirActiviteDiffere(); });
          t.inputEl.rows = 4;
          t.inputEl.style.width = '100%';
        });
      liste('distractionsListe', tr('Distractions'), tr("Un site (domaine) ou une application par ligne ; un domaine vaut pour ses sous-domaines."), 'reddit.com\nyoutube.com\nWhatsApp');
      liste('distractionsExceptions', tr('Jamais des distractions'), tr("Ceux-ci ne distraient jamais, quoi qu'en disent les règles ou l'IA."), 'scholar.google.com\nTeams');
      new obsidian.Setting(c)
        .setName(tr('Classer les inconnus par l’IA'))
        .setDesc(tr("Les sites et applications des sept derniers jours que rien ne juge encore, quarante au plus, sont classés une fois pour toutes. Avec le résumé automatique, c'est fait seul, toutes les six heures au plus."))
        .addButton((b) => b.setButtonText(tr('Classer maintenant')).onClick(() => {
          const jours = [];
          for (let k = 0; k < 7; k++) jours.push(Ariane.decalerJour(jourIsoDe(new Date()), -k));
          this.plugin.classerDistractionsInconnues(jours, false);
        }));
    }
    this._section(c, tr("Chronologie d'activité"));
    this._aide(c, tr("Un journal de ce qui se passe dans le coffre : notes créées ou modifiées (avec le début de la modification), captures, tâches terminées ou abandonnées, canevas. Il est tenu jour par jour dans « .ariane/jours », un dossier caché du coffre, jamais dans les réglages. Une modification qui ne touche que l'entête, ou qu'Ariane fait elle-même, n'est pas une activité. Avant le journal, la chronologie se reconstitue d'après les dates des fichiers."));
    new obsidian.Setting(c)
      .setName(tr("Tenir le journal d'activité"))
      .addToggle((t) => t.setValue(s.chronoActif !== false).onChange(async (v) => { s.chronoActif = v; await maj(); }))
      .addButton((b) => b.setButtonText(tr('Ouvrir la chronologie')).onClick(() => this.plugin.ouvrirChronologie()));
    new obsidian.Setting(c)
      .setName(tr('Sources de capture'))
      .setDesc(tr("Une par ligne : « Nom (icône) = dossier, dossier ». Une note créée dans l'un de ces dossiers est une capture de cette source ; ses mises à jour ultérieures ne comptent pas. L'icône, facultative, est un nom Lucide (bookmark, mic, scissors…)."))
      .addTextArea((t) => {
        t.setValue(s.chronoCaptures || '').onChange(async (v) => { s.chronoCaptures = v; await maj(); });
        t.inputEl.rows = 3;
        t.inputEl.style.width = '100%';
        t.inputEl.style.fontFamily = 'var(--font-monospace)';
      });
    new obsidian.Setting(c)
      .setName(tr('Dossiers des extraits'))
      .setDesc(tr("Un chemin par ligne. Leurs notes sont rangées avec les canevas, sous « Canevas & extraits »."))
      .addTextArea((t) => {
        t.setValue(s.chronoExtraits || '').onChange(async (v) => { s.chronoExtraits = v; await maj(); });
        t.inputEl.rows = 2;
        t.inputEl.style.width = '100%';
      });
    new obsidian.Setting(c)
      .setName(tr('Dossiers ignorés par la chronologie'))
      .setDesc(tr('Un chemin par ligne, sous-dossiers compris. Les dossiers cachés sont toujours ignorés.'))
      .addTextArea((t) => {
        t.setValue(s.chronoDossiersExclus || '').onChange(async (v) => { s.chronoDossiersExclus = v; await maj(); });
        t.inputEl.rows = 2;
        t.inputEl.style.width = '100%';
      });
  }

  ongletIA(c, s, maj) {
    const mobile = surMobile();
    this._section(c, tr('Comptes et services'));
    this._aide(c, tr('Saisis une fois, pour toutes les fonctions qui les emploient.'));
    new obsidian.Setting(c)
      .setName(tr('Clé Mistral'))
      .setDesc(tr('Pour les fonctions confiées à Mistral, et pour toutes sur téléphone. Conservée localement, dans les réglages du greffon.'))
      .addText((t) => {
        t.setValue(s.refsCleMistral || '')
          .onChange(async (v) => { s.refsCleMistral = v.trim(); await maj(); });
        t.inputEl.type = 'password';
      });
    if (!mobile) {
      new obsidian.Setting(c)
        .setName(tr('Commande de Claude'))
        .setDesc(tr('Claude Code, en ligne de commande : chemin du binaire, si « claude » ne suffit pas.'))
        .addText((t) => t.setValue(s.refsCheminClaude || 'claude')
          .onChange(async (v) => { s.refsCheminClaude = v.trim() || 'claude'; await maj(); }));
      const adresse = (nom, cle, defaut) => new obsidian.Setting(c)
        .setName(tr('Adresse de ') + nom)
        .setDesc(tr('Propre à cette machine : jamais reprise dans un profil exporté.'))
        .addText((t) => t.setPlaceholder(defaut).setValue(s[cle] || '')
          .onChange(async (v) => { s[cle] = v.trim() || defaut; await maj(); }));
      adresse('Ollama', 'suggOllamaUrl', 'http://localhost:11434');
      adresse('LM Studio', 'suggLmStudioUrl', 'http://localhost:1234');
    }

    this._section(c, tr('L’IA de chaque fonction'));
    new obsidian.Setting(c)
      .setName(tr('Votre appellation'))
      .setDesc(tr("Comment les consignes de l'IA vous désignent : « Monsieur », un prénom… Vide : « l'utilisateur »."))
      .addText((t) => t.setPlaceholder(tr('l’utilisateur')).setValue(s.iaAppellation || '')
        .onChange(async (v) => { s.iaAppellation = v.trim(); definirAppellationIA(s.iaAppellation); await maj(); }));
    this._aide(c, mobile
      ? tr('Sur ce téléphone, toutes passent par Mistral, quel que soit le choix fait ici : ni Claude Code, ni Ollama, ni LM Studio, ni Apple Intelligence n’y tournent pour un greffon.')
      : tr('Le fournisseur et le modèle de chaque fonction. Modèle vide : celui du fournisseur par défaut (mistral-small-latest, llama3.2, ou celui de Claude Code). Mistral et Claude reçoivent le texte en jeu ; Ollama, LM Studio et Apple Intelligence restent sur l’ordinateur. Chaque proposition est revue avant d’être appliquée.'));
    let domaine = null;
    for (const def of FONCTIONS_IA) {
      if (def.module && !this.plugin.module(def.module)) continue;
      if (def.domaine !== domaine) { domaine = def.domaine; this._sousTitre(c, tr(domaine)); }
      this._ligneIA(c, s, maj, def);
    }

    this._section(c, tr('Proximité des notes'));
    const reindexer = () => { this.plugin.invaliderIndexSuggestions(); this.plugin.majSuggestions(false, true); };
    const lm = (s.suggFournisseur || 'ollama') === 'lmstudio';
    const nomService = lm ? 'LM Studio' : 'Ollama';
    this._aide(c, tr("Les suggestions mesurent la proximité de sens entre vos notes par des embeddings, qu’Ollama ou LM Studio calculent sur l’ordinateur."));
    this._aide(c, lm
      ? "LM Studio, par son API compatible OpenAI. Chargez un modèle d'embeddings dans l'onglet « Developer », serveur démarré. Identifiant tel que LM Studio l'affiche, par exemple « text-embedding-bge-m3-latest »."
      : "Ollama. Dans un terminal : « ollama pull bge-m3 ». Modèle conseillé en français : bge-m3, multilingue ; plus léger : nomic-embed-text.");
    new obsidian.Setting(c)
      .setName(tr('Service'))
      .setDesc(tr("Changer de service réencode l'index : les vecteurs de deux modèles ne se comparent pas."))
      .addDropdown((d) => d
        .addOption('ollama', tr('Ollama'))
        .addOption('lmstudio', tr('LM Studio'))
        .setValue(s.suggFournisseur || 'ollama')
        .onChange(async (v) => { s.suggFournisseur = v; await maj(); this.display(); }));
    new obsidian.Setting(c)
      .setName(tr("Modèle d'embeddings"))
      .setDesc(tr("Sert à mesurer la proximité de sens entre vos notes."))
      .addText((t) => t.setValue(s.suggModeleEmbed).onChange(async (v) => { s.suggModeleEmbed = v.trim() || 'bge-m3'; await maj(); reindexer(); }))
      .addButton((b) => b.setButtonText(tr('Tester')).onClick(async () => {
        new obsidian.Notice(tr('Test en cours…'));
        const ok = await this.plugin.testerEncodage();
        new obsidian.Notice(ok
          ? nomService + ' répond : encodage disponible.'
          : 'Échec : ' + nomService + ' injoignable, ou modèle « ' + (s.suggModeleEmbed || 'bge-m3') + ' » absent.');
      }));
    if (!this.plugin.module('temps')) { /* l'IA de l'activité suit le module Temps */ } else if (s.activiteActif) {
      this._section(c, tr('IA de l\'activité'));
      this._aide(c, tr("Sur chaque créneau réel, l'IA écrit ce qui a été fait et le range dans une de vos catégories, dont une pour la vie privée et les distractions (rayée dans le calendrier). Clic droit sur un créneau réel : résumer ce créneau ou la journée ; commande « Activité réelle : résumer la semaine affichée (IA) ». Les résumés sont gardés dans les fichiers du jour (« .ariane/jours »). Avec un fournisseur en ligne (Mistral, Claude), les titres de fenêtres et les sites lui sont envoyés ; Ollama et LM Studio restent sur l'ordinateur."));
      this._aide(c, tr('L’IA de chacune de ces tâches se choisit plus haut, sous « Activité ». Le premier jet des rattachements est local, sans IA.'));
      this._aide(c, tr("Les catégories, avec leur couleur et ce qu'elles recouvrent, se règlent dans l'onglet Temps, rubrique « Activité hors d'Obsidian » : une seule liste, pour les règles comme pour l'IA."));
      new obsidian.Setting(c)
        .setName(tr('Profil Safari privé'))
        .setDesc(tr("Le nom du profil Safari réservé à la vie privée : l'IA de l'activité y voit un indice de navigation personnelle. Vide : aucun."))
        .addText((t) => t.setPlaceholder('Personnel').setValue(s.activiteSafariProfilPrive || '')
          .onChange(async (v) => { s.activiteSafariProfilPrive = v.trim(); await maj(); }));
      new obsidian.Setting(c)
        .setName(tr('Contexte donné à l\'IA'))
        .setDesc(tr('Qui vous êtes et sur quoi vous travaillez : de quoi distinguer le travail du reste.'))
        .addTextArea((t) => {
          t.setValue(s.activiteIAContexte || '').onChange(async (v) => { s.activiteIAContexte = v; await maj(); });
          t.inputEl.rows = 3;
          t.inputEl.style.width = '100%';
        });
      new obsidian.Setting(c)
        .setName(tr('Couleur de la catégorie IA'))
        .setDesc(tr('Un créneau résumé prend la couleur de sa catégorie IA plutôt que celle des règles.'))
        .addToggle((t) => t.setValue(s.activiteIACouleur !== false)
          .onChange(async (v) => { s.activiteIACouleur = v; await maj(); this.plugin._rafraichirActivite(false); }));
      new obsidian.Setting(c)
        .setName(tr('Résumer automatiquement'))
        .setDesc(tr('Les journées passées affichées dans le calendrier sont résumées sans le demander, une fois. La journée en cours, encore ouverte, attend votre demande.'))
        .addToggle((t) => t.setValue(s.activiteIAAuto === true)
          .onChange(async (v) => { s.activiteIAAuto = v; await maj(); this.plugin._rafraichirActivite(false); }));
      new obsidian.Setting(c)
        .setName(tr('Oublier tous les résumés'))
        .setDesc(tr('Après un changement de catégories, pour tout faire refaire.'))
        .addButton((b) => b.setButtonText(tr('Oublier')).setWarning()
          .onClick(async () => { await this.plugin._chargerResumesActivite(); this.plugin.oublierResumesActivite(); new obsidian.Notice(tr('Résumés oubliés.')); }));
    } else {
      this._section(c, tr('IA de l\'activité'));
      this._aide(c, tr('Activez d’abord ActivityWatch (onglet Temps et activité) : l’IA résume et classe ses créneaux.'));
    }
  }

  ongletExport(c, s, maj) {
    this._aide(c, tr('Exporte la note active en .docx où chaque note de bas de page devient une citation Zotero vivante (via Pandoc + filtre BetterBibTeX). Zotero doit tourner ; pandoc doit être installé (macOS : brew install pandoc ; Windows : installeur de pandoc.org). La mise en forme se fait dans Ariane, sans autre programme. Commande : « Exporter en Word avec citations Zotero (Pandoc) ».'));

    new obsidian.Setting(c).setName(tr('Moteur')).setHeading();
    this._aide(c, tr("Le filtre Lua de Better BibTeX se règle dans l'onglet « Greffons liés »."));
    new obsidian.Setting(c)
      .setName(tr('Chemin de pandoc'))
      .addText((t) => t.setValue(s.exportPandocBin).onChange(async (v) => { s.exportPandocBin = v.trim() || 'pandoc'; await maj(); }));

    new obsidian.Setting(c).setName(tr('Mise en page (modèle Word)')).setHeading();
    // Les profils d'export : chacun son modèle, ses styles par rôle, ses
    // libellés. Les réglages qui suivent sont ceux du profil actif.
    const g = this.plugin;
    const profils = g.profilsExport();
    const actif = g.profilActif();
    this._aide(c, tr('Un profil d’export réunit un modèle Word, ses styles par rôle et ses libellés : « Thèse », « Article »… Une note choisit le sien par sa propriété « export: Nom du profil » ; sans elle, le profil actif. Les réglages ci-dessous sont ceux du profil actif.'));
    const demanderNom = (titre, valeur, faire) => ModaleBarreTexte.demander(g, {
      titre, bouton: tr('Enregistrer'), champs: [{ cle: 'nom', nom: tr('Nom du profil'), valeur }],
    }, async (v) => {
      const nom = String(v.nom || '').trim();
      if (!nom) return;
      if (profils.some((p) => p.id !== actif.id && Ariane.cleProfil(p.nom) === Ariane.cleProfil(nom))) {
        new obsidian.Notice(tr('Un profil porte déjà ce nom.')); return;
      }
      await faire(nom);
      this.display();
    });
    new obsidian.Setting(c)
      .setName(tr('Profil d’export'))
      .addDropdown((d) => {
        for (const p of profils) d.addOption(p.id, p.nom);
        d.setValue(actif.id).onChange(async (v) => { s.exportProfilActif = v; await maj(); this.display(); });
      })
      .addButton((b) => b.setButtonText(tr('Nouveau')).onClick(() => demanderNom(tr('Nouveau profil d’export'), '', async (nom) => {
        const neuf = Object.assign(JSON.parse(JSON.stringify(actif)), { id: 'p' + Date.now().toString(36), nom });
        s.exportProfils = profils.concat([neuf]);
        s.exportProfilActif = neuf.id;
        await maj();
      })))
      .addButton((b) => b.setButtonText(tr('Renommer')).onClick(() => demanderNom(tr('Renommer le profil'), actif.nom,
        async (nom) => { await g.modifierProfilActif({ nom }); })))
      .addButton((b) => b.setButtonText(tr('Supprimer')).setDisabled(profils.length < 2).onClick(async () => {
        if (profils.length < 2) return;
        s.exportProfils = profils.filter((p) => p.id !== actif.id);
        s.exportProfilActif = s.exportProfils[0].id;
        await maj();
        new obsidian.Notice(tr('Profil supprimé : ') + actif.nom);
        this.display();
      }));
    new obsidian.Setting(c)
      .setName(tr('Modèle Word (styles)'))
      .setDesc(tr('.docx dont les styles seront appliqués (titres, corps, citation, etc.).'))
      .addText((t) => t.setValue(g.modeleExport() || '').onChange(async (v) => { await g.modifierProfilActif({ modele: v.trim() }); }))
      .addButton((b) => b.setButtonText(tr('Voir les styles')).onClick(() => this.plugin.listerStylesModele()));
    this._aide(c, tr('Les styles employés pour chaque élément de la note se règlent plus bas, rubrique « Styles du modèle employés ».'));

    new obsidian.Setting(c).setName(tr('Références citées (apparat « cité dans »)')).setHeading();
    this._aide(c, tr("Quand une annotation cite une référence absente de Zotero, la citation prend la forme : « Auteurs, année<texte ci-dessous>Source, p. XX ». Si la référence citée existe dans Zotero, elle est citée directement."));
    new obsidian.Setting(c)
      .setName(tr('Espaces insécables'))
      .setDesc(tr("Rend insécables les espaces déjà présentes devant « ; », « : », « ! », « ? » et « » », et après « « ». Aucune espace n'est ajoutée : les adresses, les heures et les grappes de citation restent intactes."))
      .addToggle((t) => t.setValue(s.exportInsecables !== false).onChange(async (v) => { s.exportInsecables = v; await maj(); }));
    new obsidian.Setting(c)
      .setName(tr("Apparat « cité dans » à l'export"))
      .setDesc(tr("Activé, un travail rapporté mais absent de Zotero est cité sous la forme « Auteur A et al., 2020, cité dans Auteur B, 2015, p. 12 ». Désactivé, seule la source réellement consultée est citée. Sans effet sur les travaux présents dans Zotero, toujours cités directement."))
      .addToggle((t) => t.setValue(s.exportCiteDansActif !== false).onChange(async (v) => { s.exportCiteDansActif = v; await maj(); }));
    this._section(c, tr('Mise en forme du document'));
    new obsidian.Setting(c)
      .setName(tr('Décaler les titres d’un cran'))
      .setDesc(tr("« # » est le titre du document, pas une partie : « ## » devient donc Titre 1 dans Word."))
      .addToggle((t) => t.setValue(s.exportDecalerTitres !== false).onChange(async (v) => { s.exportDecalerTitres = v; await maj(); }));
    new obsidian.Setting(c)
      .setName(tr('Retirer la numérotation saisie à la main'))
      .setDesc(tr("« 2.1 Titre » devient « Titre » : Word numérote seul."))
      .addToggle((t) => t.setValue(s.exportRetirerNumerotation !== false).onChange(async (v) => { s.exportRetirerNumerotation = v; await maj(); }));
    new obsidian.Setting(c)
      .setName(tr('Commentaires en marge'))
      .setDesc(tr("Deviennent des commentaires Word sur le même passage, avec leur auteur, leur date et leurs réponses. Un commentaire résolu l'est aussi dans Word."))
      .addDropdown((d) => d
        .addOption('tous', tr('Tous'))
        .addOption('ouverts', tr('Sauf les résolus'))
        .addOption('aucun', tr('Aucun'))
        .setValue(s.exportCommentaires || 'tous')
        .onChange(async (v) => { s.exportCommentaires = v; await maj(); }));
    new obsidian.Setting(c)
      .setName(tr('Rattacher les en-têtes du modèle'))
      .setDesc(tr("Pandoc écrit sa propre section et laisse les en-têtes orphelins. Désactiver ne se justifie qu'en cas de difficulté."))
      .addToggle((t) => t.setValue(s.exportEntetes !== false).onChange(async (v) => { s.exportEntetes = v; await maj(); }));
    new obsidian.Setting(c)
      .setName(tr('Retirer les crochets des propriétés'))
      .setDesc(tr("Une propriété « [[Prénom Nom]] » sort « Prénom Nom ». Vaut pour les liens simples, les liens à alias et les liens markdown."))
      .addToggle((t) => t.setValue(s.exportNettoyerLiens !== false).onChange(async (v) => { s.exportNettoyerLiens = v; await maj(); }));

    this._section(c, tr('Styles du modèle employés'));
    this._aide(c, tr("Pour chaque élément de la note, le style de votre modèle Word, par son nom tel que Word l'affiche. Vide : le style de pandoc. Ariane résout les noms en identifiants : « Corps de texte » se range sous « Corpsdetexte »."));
    new obsidian.Setting(c)
      .setName(tr('Vérifier le modèle'))
      .setDesc(tr("Pour chaque rôle, d'où vient son style : du modèle, d'Ariane (qui le fournit au document quand le modèle ne l'a pas), ou de pandoc. Les styles qu'Ariane fournit peuvent être ajoutés au modèle, après une copie, pour être retouchés dans Word."))
      .addButton((b) => b.setButtonText(tr('Vérifier')).onClick(() => this.plugin.verifierModeleExport()));
    // Un rôle par ligne (Ariane.ROLES_EXPORT), rangé dans exportRoles.
    for (const role of Ariane.ROLES_EXPORT) {
      new obsidian.Setting(c)
        .setName(tr(role.nom)).setDesc(role.aide ? tr(role.aide) : '')
        .addText((t) => t.setPlaceholder(tr('style de pandoc')).setValue(this.plugin.rolesExport()[role.cle] || '')
          .onChange(async (v) => {
            await this.plugin.modifierProfilActif({ roles: Object.assign({}, this.plugin.rolesExport(), { [role.cle]: v.trim() }) });
          }));
    }
    // Les mots qui ouvrent les légendes (« Figure 1. … », « Tableau 2. … »).
    for (const [cle, nom, defaut] of [['figure', tr('Libellé des figures'), 'Figure'], ['tableau', tr('Libellé des tableaux'), 'Tableau']]) {
      new obsidian.Setting(c)
        .setName(nom).setDesc(tr('Le mot qui précède le numéro, dans le document Word.'))
        .addText((t) => t.setPlaceholder(defaut).setValue(this.plugin.libellesExport()[cle] || '')
          .onChange(async (v) => {
            await this.plugin.modifierProfilActif({ libelles: Object.assign({}, this.plugin.libellesExport(), { [cle]: v.trim() || defaut }) });
          }));
    }

    this._section(c, tr('Référence de la note'));
    this._aide(c, tr("Le jeton {{réf}} de votre modèle. Ariane cherche les propriétés ci-dessous, dans l'ordre, accents et majuscules indifférents."));
    new obsidian.Setting(c)
      .setName(tr('Propriétés à consulter'))
      .setDesc(tr('Séparées par des virgules.'))
      .addText((t) => t.setPlaceholder(tr('ref, reference, réf')).setValue(s.exportProprieteReference || '')
        .onChange(async (v) => { s.exportProprieteReference = v.trim() || 'ref'; await maj(); }));
    new obsidian.Setting(c)
      .setName(tr('À défaut, le nom du fichier'))
      .setDesc(tr("Si le nom de vos notes porte un code (« CR-261013-08 », par exemple), il fait alors référence. Désactivé, le champ reste vide si aucune propriété n'est trouvée."))
      .addToggle((t) => t.setValue(s.exportRefDepuisNom !== false).onChange(async (v) => { s.exportRefDepuisNom = v; await maj(); }));

    this._aide(c, tr("Le texte de liaison (« , cité dans ») se règle une seule fois, dans l'onglet « Citations et bibliographie ». Il vaut pour les citations en ligne comme pour l'export."));

    new obsidian.Setting(c).setName(tr('Sortie')).setHeading();
    new obsidian.Setting(c)
      .setName(tr('Dossier de sortie'))
      .addText((t) => t.setValue(s.exportDossier).onChange(async (v) => { s.exportDossier = v.trim() || '5 - Livrables'; await maj(); }));
    new obsidian.Setting(c)
      .setName(tr('Emplacement de bibliographie'))
      .setDesc(tr('Ajoute un titre « Bibliographie » où insérer la bibliographie dans Word (Zotero > Add Bibliography).'))
      .addToggle((t) => t.setValue(s.exportBibliographie !== false).onChange(async (v) => { s.exportBibliographie = v; await maj(); }));
    this._section(c, tr('Publication du site'));
    this._aide(c, tr("Miroir intégral d'un dossier du coffre vers content/ d'un dépôt Git (site Quartz) : tout ce que contient ce dossier est publié, et rien d'autre. La commande « Site : publier » (palette de commandes) synchronise, commit et pousse en un geste."));
    new obsidian.Setting(c)
      .setName(tr('Dépôt du site'))
      .setDesc(tr('Chemin absolu, sur ce Mac, du dépôt Git déjà cloné (par exemple « mon-site.github.io »).'))
      .addText((t) => t.setValue(s.publicationDepot || '').setPlaceholder('/Users/…/mon-site.github.io')
        .onChange(async (v) => { s.publicationDepot = v.trim(); await maj(); }));
    new obsidian.Setting(c)
      .setName(tr('Dossier du coffre à publier'))
      .setDesc(tr('Chemin dans le coffre. Son contenu entier devient content/ du dépôt : le dossier EST la sélection.'))
      .addText((t) => t.setValue(s.publicationDossierVault || '').setPlaceholder('95 - Dépôt public')
        .onChange(async (v) => { s.publicationDossierVault = v.trim().replace(/^\/+|\/+$/g, '') || '95 - Dépôt public'; await maj(); }));
    new obsidian.Setting(c)
      .setName(tr('Branche'))
      .addText((t) => t.setValue(s.publicationBranche || 'main')
        .onChange(async (v) => { s.publicationBranche = v.trim() || 'main'; await maj(); }));
    new obsidian.Setting(c)
      .setName(tr('Publier maintenant'))
      .setDesc(tr('Synchronise, commit et pousse, sans attendre un raccourci.'))
      .addButton((b) => b.setButtonText(tr('Publier le site')).setCta().onClick(() => this.plugin.publierSite()));
  }

  ongletAvance(c, s, maj) {
    this._section(c, tr('Notes de référence provisoires'));
    new obsidian.Setting(c)
      .setName(tr('Modèle'))
      .setDesc(tr('Variables : {{authorLinks}}, {{name}}, {{year}}, {{firstAuthor}}.'))
      .addTextArea((t) => {
        t.setValue(s.modeleReference).onChange(async (v) => { s.modeleReference = v; await maj(); });
        t.inputEl.rows = 4;
        t.inputEl.style.width = '100%';
        t.inputEl.style.fontFamily = 'monospace';
      });
  }

  // ── Greffons liés ──
  //  Les réglages qui n'existent que par un autre greffon, d'Obsidian ou de
  //  Zotero : un sous-onglet chacun, avec son état d'installation. Ariane
  //  dépend de ZotFlow sans le remplacer ; Annota, greffon de Zotero, écrit
  //  le commentaire des surlignages qu'Ariane lit ; OnlyOffice ouvre les
  //  documents Office qu'Ariane lui confie.

  // L'état d'un greffon d'Obsidian : installé, activé, version.
  _etatGreffon(c, id) {
    const p = this.app.plugins;
    const m = p && p.manifests ? p.manifests[id] : null;
    const actif = !!(p && p.enabledPlugins && p.enabledPlugins.has(id));
    const txt = !m ? tr('Non installé.')
      : (actif ? tr('Installé et activé') : tr('Installé, mais désactivé')) + tr(', version ') + m.version + '.';
    const st = new obsidian.Setting(c).setName(tr('État')).setDesc(txt);
    st.settingEl.addClass('zfa-etat-greffon', !m ? 'est-absent' : actif ? 'est-actif' : 'est-inactif');
  }

  // L'état d'un greffon de Zotero : son paquet dans un profil de Zotero.
  _etatGreffonZotero(c, id) {
    const present = this.plugin.greffonZoteroPresent(id);
    const st = new obsidian.Setting(c).setName(tr('État'))
      .setDesc(present ? tr('Installé dans Zotero.') : tr('Introuvable dans les profils de Zotero.'));
    st.settingEl.addClass('zfa-etat-greffon', present ? 'est-actif' : 'est-absent');
  }

  ongletGreffons(c, s, maj) {
    this._section(c, 'ZotFlow');
    this._etatGreffon(c, 'zotflow');
    this._aide(c, tr("ZotFlow synchronise Zotero avec le coffre : notes de références, notes sources des annotations, lecteur de PDF. Ariane part de ce qu'il écrit : elle atomise les annotations de ses notes sources et cite ses notes de références. Les réglages de ZotFlow lui-même (synchronisation, modèles de notes, style de citation) restent dans son propre onglet."));
    new obsidian.Setting(c)
      .setName(tr('Champ de référence formatée'))
      .setDesc(tr('Propriété des notes sources contenant la référence mise en forme par ZotFlow (filtre « bibliography »). Le style se règle dans ZotFlow. Champ absent : Ariane utilise le modèle libre ci-dessous.'))
      .addText((t) => t.setValue(s.biblioChamp || '').onChange(async (v) => { s.biblioChamp = v.trim() || 'bibliographie'; await maj(); }));
    this._sousTitre(c, tr('Notes de références orphelines'));
    this._aide(c, tr("ZotFlow retire la note d'une fiche mise à la corbeille de Zotero, mais pas celle d'une fiche supprimée pour de bon : la note reste dans le coffre. Ariane compare les notes de références à la base de Zotero et propose de mettre à la corbeille celles qui n'ont plus de fiche. Rien n'est supprimé sans votre accord."));
    new obsidian.Setting(c)
      .setName(tr('Signaler les notes orphelines'))
      .setDesc(tr('Au démarrage et après une synchronisation de ZotFlow, un avis dit combien de notes n’ont plus de fiche, avec un lien pour les revoir.'))
      .addToggle((t) => t.setValue(s.zoteroOrphelinsAuto !== false)
        .onChange(async (v) => { s.zoteroOrphelinsAuto = v; await maj(); }))
      .addButton((b) => b.setButtonText(tr('Revoir maintenant')).onClick(() => this.plugin.revoirReferencesOrphelines(false)));
    this._sousTitre(c, tr('Lecture des notes de ZotFlow'));
    this._aide(c, tr("Comment Ariane reconnaît une note source de ZotFlow et y découpe les annotations. À ne modifier qu'en connaissance de cause, par exemple si ZotFlow change la forme de ses notes."));
    new obsidian.Setting(c)
      .setName(tr('Marqueur de source'))
      .setDesc(tr('Chaîne détectant une note source à traiter.'))
      .addText((t) => t.setValue(s.marqueurSource).onChange(async (v) => { s.marqueurSource = v; await maj(); }));
    new obsidian.Setting(c)
      .setName(tr('Regex de bloc'))
      .setDesc(tr('Groupe 1 = clé stable, groupe 2 = contenu.'))
      .addText((t) => t.setValue(s.blocRegex).onChange(async (v) => { s.blocRegex = v; await maj(); }));
    new obsidian.Setting(c)
      .setName(tr('Regex de page'))
      .addText((t) => t.setValue(s.pageRegex).onChange(async (v) => { s.pageRegex = v; await maj(); }));
    new obsidian.Setting(c)
      .setName(tr("Regex d'image"))
      .addText((t) => t.setValue(s.imageRegex).onChange(async (v) => { s.imageRegex = v; await maj(); }));

    this._section(c, tr('Zotero et Better BibTeX'));
    this._etatGreffonZotero(c, 'better-bibtex@iris-advies.com');
    this._aide(c, tr("Ariane lit la base de Zotero (pages, textes extraits des PDF, fiches disparues), et l'export Word passe par le filtre de Better BibTeX pour poser des citations Zotero vivantes."));
    new obsidian.Setting(c)
      .setName(tr('Dossier de données Zotero'))
      .setDesc(tr('Vide : détection automatique dans votre dossier personnel.'))
      .addText((t) => t.setValue(s.dossierZotero || '')
        .setPlaceholder(surMobile() ? '' : require('path').join(require('os').homedir(), 'Zotero'))
        .onChange(async (v) => { s.dossierZotero = v.trim(); this.plugin._textesPdf = null; await maj(); }));
    new obsidian.Setting(c)
      .setName(tr('Filtre Lua (BetterBibTeX)'))
      .setDesc(tr("Vide : celui que porte Ariane, copie du filtre de Better BibTeX. Un chemin vers une autre version reste prioritaire."))
      .addText((t) => t.setPlaceholder(tr('celui d’Ariane')).setValue(s.exportFiltreLua || '').onChange(async (v) => { s.exportFiltreLua = v.trim(); await maj(); }));

    this._section(c, 'Annota');
    this._etatGreffonZotero(c, 'annota@equiriconi');
    this._aide(c, tr("Annota, greffon de Zotero, rédige le commentaire de chaque surlignage : titre, paraphrase, références citées. C'est ce commentaire qu'Ariane lit pour nommer les notes d'annotation et les relier à leurs références. Les invites et le modèle de langue d'Annota se règlent dans Zotero (Réglages, Annota) ; ici, la façon dont Ariane lit son commentaire."));
    new obsidian.Setting(c)
      .setName(tr('Retirer les parenthèses des références'))
      .addToggle((t) => t.setValue(s.retirerParentheses).onChange(async (v) => { s.retirerParentheses = v; await maj(); }));
    new obsidian.Setting(c)
      .setName(tr('Séparateur de citations'))
      .addText((t) => t.setValue(s.separateurCitations).onChange(async (v) => { s.separateurCitations = v; await maj(); }));
    new obsidian.Setting(c)
      .setName(tr("Séparateur d'auteurs (regex)"))
      .addText((t) => t.setValue(s.separateurAuteurs).onChange(async (v) => { s.separateurAuteurs = v; await maj(); }));

    this._sousTitre(c, tr('Profils de standard'));
    this._aide(c, tr('Liste JSON. Pour chaque bloc, le premier profil dont « titreRegex » correspond est retenu.'));
    let profilsErreur;
    new obsidian.Setting(c)
      .setName(tr('Profils (JSON)'))
      .addTextArea((t) => {
        t.setValue(JSON.stringify(s.profils, null, 2)).onChange(async (v) => {
          try {
            const p = JSON.parse(v);
            if (Array.isArray(p) && p.length > 0) {
              s.profils = p;
              if (profilsErreur) profilsErreur.setText('');
              await maj();
            } else if (profilsErreur) {
              profilsErreur.setText(tr('Le JSON doit être un tableau non vide.'));
            }
          } catch (e) {
            if (profilsErreur) profilsErreur.setText(tr('JSON invalide : ') + e.message);
          }
        });
        t.inputEl.rows = 8;
        t.inputEl.style.width = '100%';
        t.inputEl.style.fontFamily = 'monospace';
      });
    profilsErreur = c.createEl('div', { text: tr(''), cls: 'setting-item-description' });
    profilsErreur.style.color = 'var(--text-error)';

    this._section(c, 'Claudian');
    this._etatGreffon(c, 'realclaudian');
    this._aide(c, tr("Claude, dans Claudian, lit vos tâches par le serveur MCP « ariane-taches », qui passe par un relais local d’Ariane : il n’écoute que sur cette machine, derrière un jeton renouvelé à chaque démarrage. Coupé, Claude n’a plus accès aux tâches."));
    new obsidian.Setting(c)
      .setName(tr('Relais pour Claude'))
      .setDesc(tr('Bureau seulement.'))
      .addToggle((t) => t.setValue(s.claudePont !== false).onChange(async (v) => {
        s.claudePont = v;
        await maj();
        if (!this.plugin.pont) return;
        if (v) this.plugin.pont.demarrer(); else this.plugin.pont.arreter();
      }));
    new obsidian.Setting(c)
      .setName(tr('Compétence et outils des tâches pour Claude'))
      .setDesc(tr('Installe ou met à jour la compétence « ariane-taches » et le serveur MCP dans Claude.'))
      .addButton((b) => b.setButtonText(tr('Installer ou mettre à jour'))
        .onClick(() => this.app.commands.executeCommandById(this.plugin.manifest.id + ':claude-installer')));
    new obsidian.Setting(c)
      .setName(tr('Aperçu au survol hors éditeur'))
      .setDesc(tr("Affiche l'aperçu natif au survol des liens internes dans les vues qui ne le font pas (ex. chat Claudian, panneaux)."))
      .addToggle((t) => t.setValue(s.hoverPartout !== false).onChange(async (v) => { s.hoverPartout = v; await maj(); }));

    this._section(c, 'draw.io');
    this._etatGreffon(c, 'drawio');
    this._aide(c, tr("L'éditeur de schémas est celui du greffon draw.io, qu'Ariane ne remplace pas. Son vocabulaire de schémas et l'export SVG se règlent dans l'onglet « Schémas draw.io »."));
    new obsidian.Setting(c)
      .setName(tr('« Copy diagram as image » fait par Ariane'))
      .setDesc(tr("La copie du greffon échoue toujours (Chromium refuse de relire une toile où l'on a dessiné un schéma à textes HTML) et efface les fonds blancs. Ariane la reprend : le schéma est dessiné par Obsidian tel qu'il l'affiche, forcé au mode clair, sur fond blanc avec une marge, à l'échelle réglée dans le greffon draw.io (4 pour 400 %). L'image est contrôlée (taille, fond blanc opaque, aucun rendu sombre) avant d'aller dans le presse-papiers ; collée dans Word ou PowerPoint, elle garde la taille du schéma. Les fichiers du greffon ne sont pas modifiés : coupé ici, il retrouve son propre geste."))
      .addToggle((t) => t.setValue(s.drawioCopieAriane !== false).onChange(async (v) => {
        s.drawioCopieAriane = v; await maj();
        if (this.plugin.appliquerCopieDrawio) this.plugin.appliquerCopieDrawio();
      }));

    this._section(c, 'OnlyOffice');
    this._etatGreffon(c, 'onlyoffice');
    this._aide(c, tr("OnlyOffice ouvre les documents Office (Word, PowerPoint, Excel) dans Obsidian, avec son serveur de documents. Ariane lui confie ceux qu'on ouvre depuis le calendrier, une tâche ou les notes et fichiers joints d'un événement : sans lui, ils s'ouvrent dans l'application du Mac. Ses réglages (adresse du serveur, enregistrement) restent dans son propre onglet."));
    new obsidian.Setting(c)
      .setName(tr('Compter le temps passé dans ses documents'))
      .setDesc(tr("Le travail dans un fichier ouvert dans Obsidian qui n'est pas une note (document OnlyOffice, PDF…) entre dans les sessions de travail : rattaché à une tâche, il compte dans la jauge de ses créneaux. Sur Mac, l'activité du clavier et l'application au premier plan se lisent auprès du système, la frappe dans OnlyOffice échappant à Obsidian."))
      .addToggle((t) => t.setValue(s.tempsFichiers !== false).onChange(async (v) => { s.tempsFichiers = v; await maj(); }));

    this._section(c, 'Templater');
    this._etatGreffon(c, 'templater-obsidian');
    this._aide(c, tr("Ariane propose les modèles de Templater (et ceux des modèles natifs d'Obsidian) quand elle crée une note : compte rendu, note préparatoire, note d'événement. Aucun réglage ici : le dossier des modèles est celui de Templater."));
  }

  // Google Agenda synchronisé : l'application Google de l'utilisateur
  // (identifiant et secret client), la connexion au compte, le calendrier
  // par défaut, l'automatisme, et les gestes à la main.
  _googleSynchro(c, s, maj) {
    this._aide(c, tr("Chaque créneau d'une tâche devient un événement dans le calendrier Google de sa famille (le champ « calendrier » de la famille, ou le calendrier par défaut ci-dessous) ; un événement déplacé dans Google déplace le créneau. La connexion passe par votre propre application Google : aucune adresse ni aucun compte n'est partagé. Le guide pas à pas est dans docs/google-agenda.md du dépôt d'Ariane."));
    this._googleCompte(c, s, maj);
    new obsidian.Setting(c)
      .setName(tr('Calendrier par défaut'))
      .setDesc(tr("Nom du calendrier Google d'une tâche quand sa famille n'en précise pas."))
      .addText((t) => t.setValue(s.agendaCalendrierDefaut || '')
        .onChange(async (v) => { s.agendaCalendrierDefaut = v.trim(); await maj(); }));
    new obsidian.Setting(c)
      .setName(tr('Synchronisation automatique'))
      .setDesc(tr('À chaque créneau modifié, et une relève toutes les cinq minutes.'))
      .addToggle((t) => t.setValue(s.googleAuto !== false).onChange(async (v) => { s.googleAuto = v; await maj(); }));
    new obsidian.Setting(c)
      .setName(tr('Maintenant'))
      .addButton((b) => b.setButtonText(tr('Synchroniser')).onClick(() => this.plugin.pousserGoogle(false)))
      .addButton((b) => b.setButtonText(tr('Relever')).onClick(() => this.plugin.releverGoogle(false)))
      .addButton((b) => b.setButtonText(tr('Voir les calendriers')).onClick(async () => {
        try {
          const m = await this.plugin.calendriersGoogle(true);
          const noms = [...m.keys()].filter((k) => k !== '__principal__');
          new obsidian.Notice(tr('Calendriers modifiables : ') + (noms.join(', ') || tr('aucun')), 12000);
        } catch (e) { new obsidian.Notice(tr('Google Agenda : ') + ((e && e.message) || e), 9000); }
      }));
  }

  // Le compte Google (votre application : identifiant, secret), commun à
  // l'agenda synchronisé et à Google Tasks.
  _googleCompte(c, s, maj) {
    new obsidian.Setting(c)
      .setName(tr('Identifiant client'))
      .setDesc(tr('De votre application Google (type « Application de bureau »).'))
      .addText((t) => t.setPlaceholder('…apps.googleusercontent.com').setValue(s.googleClientId || '')
        .onChange(async (v) => { s.googleClientId = v.trim(); await maj(); }));
    new obsidian.Setting(c)
      .setName(tr('Code secret du client'))
      .addText((t) => {
        t.setValue(s.googleClientSecret || '').onChange(async (v) => { s.googleClientSecret = v.trim(); await maj(); });
        t.inputEl.type = 'password';
      });
    const relie = this.plugin.googleRelie();
    new obsidian.Setting(c)
      .setName(tr('Compte Google'))
      .setDesc(relie ? tr('Relié.') : tr('Non relié : une page de connexion Google s’ouvrira dans le navigateur.'))
      .addButton((b) => b.setButtonText(relie ? tr('Relier à nouveau') : tr('Relier mon compte Google')).setCta()
        .onClick(async () => { await this.plugin.relierGoogle(); this.display(); }))
      .addExtraButton((b) => b.setIcon('unlink').setTooltip(tr('Délier le compte'))
        .onClick(async () => { await this.plugin.oublierGoogle(); this.display(); }));
  }

  // Le compte Microsoft (votre application Microsoft Entra, publique, sans
  // secret) pour Microsoft To Do.
  _microsoftCompte(c, s, maj) {
    this._aide(c, tr("La connexion passe par votre propre application Microsoft (Microsoft Entra) : aucune adresse ni aucun compte n'est partagé. Le guide pas à pas est dans docs/microsoft-todo.md du dépôt d'Ariane."));
    new obsidian.Setting(c)
      .setName(tr("Identifiant de l'application"))
      .setDesc(tr('« ID d’application (client) » de votre application, de type « Client public/natif » avec l’adresse de retour http://localhost.'))
      .addText((t) => t.setPlaceholder('00000000-0000-0000-0000-000000000000').setValue(s.microsoftClientId || '')
        .onChange(async (v) => { s.microsoftClientId = v.trim(); await maj(); }));
    new obsidian.Setting(c)
      .setName(tr('Annuaire'))
      .setDesc(tr('« common » pour tout compte Microsoft ; l’identifiant de votre annuaire si votre application n’accepte que lui.'))
      .addText((t) => t.setPlaceholder('common').setValue(s.microsoftLocataire || 'common')
        .onChange(async (v) => { s.microsoftLocataire = v.trim() || 'common'; await maj(); }));
    const relie = this.plugin.microsoftRelie();
    new obsidian.Setting(c)
      .setName(tr('Compte Microsoft'))
      .setDesc(relie ? tr('Relié.') : tr('Non relié : une page de connexion Microsoft s’ouvrira dans le navigateur.'))
      .addButton((b) => b.setButtonText(relie ? tr('Relier à nouveau') : tr('Relier mon compte Microsoft')).setCta()
        .onClick(async () => { await this.plugin.relierMicrosoft(); this.display(); }))
      .addExtraButton((b) => b.setIcon('unlink').setTooltip(tr('Délier le compte'))
        .onClick(async () => { await this.plugin.oublierMicrosoft(); this.display(); }));
  }

  // Les agendas Google (iCal) affichés en fond : nom, adresse secrète,
  // couleur, actif ; un essai lit l'adresse et compte les événements à venir.
  _agendasIcs(c, s, maj) {
    const liste = Array.isArray(s.agendasIcs) ? s.agendasIcs : (s.agendasIcs = []);
    const changer = async () => { await maj(); this.plugin._fondCache = null; this.plugin._icsCache = null; this.plugin._rafraichirFond(); };
    liste.forEach((cal, i) => {
      const st = new obsidian.Setting(c)
        .setName(cal.nom || tr('Agenda ') + (i + 1))
        .addToggle((t) => t.setTooltip(tr('Afficher')).setValue(cal.actif !== false)
          .onChange(async (v) => { cal.actif = v; await changer(); }))
        .addText((t) => t.setPlaceholder(tr('Nom')).setValue(cal.nom || '')
          .onChange(async (v) => { cal.nom = v.trim(); await changer(); }))
        .addText((t) => {
          t.setPlaceholder('https://calendar.google.com/calendar/ical/…/basic.ics').setValue(cal.url || '')
            .onChange(async (v) => { cal.url = v.trim(); await changer(); });
          // L'adresse est secrète : masquée hors de la saisie.
          t.inputEl.type = 'password';
          t.inputEl.addEventListener('focus', () => { t.inputEl.type = 'text'; });
          t.inputEl.addEventListener('blur', () => { t.inputEl.type = 'password'; });
        })
        .addColorPicker((cp) => cp.setValue(cal.couleur || '#4285f4')
          .onChange(async (v) => { cal.couleur = v; await changer(); }))
        .addExtraButton((b) => b.setIcon('flask-conical').setTooltip(tr('Tester l\'adresse')).onClick(async () => {
          const texte = await this.plugin.lireIcsDistant(cal.url, true);
          if (!texte) { new obsidian.Notice(tr('Adresse illisible : ') + (this.plugin._icsErreur || tr('réponse vide'))); return; }
          const auj = new Date().toISOString().slice(0, 10);
          const fin = new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10);
          const n = Ariane.evenementsIcs(texte, auj, fin, {}).length;
          new obsidian.Notice((cal.nom || tr('Agenda')) + tr(' : ') + n + tr(' événement(s) dans les trente prochains jours.'));
        }))
        .addExtraButton((b) => b.setIcon('trash').setTooltip(tr('Retirer cet agenda')).onClick(async () => {
          liste.splice(i, 1); await changer(); this.display();
        }));
      st.settingEl.addClass('zfa-agenda-ics');
    });
    new obsidian.Setting(c)
      .addButton((b) => b.setButtonText(tr('Ajouter un agenda Google')).onClick(async () => {
        liste.push({ nom: '', url: '', couleur: '#4285f4', actif: true });
        await maj();
        this.display();
      }));
  }

  // Éditeur des familles de tâches. Même esprit que _tableFamilles (familles
  // de notes) : liste répétable, réordonnable, chaque ligne portant en plus
  // une sous-liste de propriétés { cle, libelle, type }.
  _tableFamillesTaches(parent, s, maj) {
    const TYPES = Object.keys(Ariane.TYPE_FR_VERS_OBSIDIAN); // texte, nombre, …
    const slug = (v) => String(v || '').toLowerCase().trim()
      .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
    const hote = parent.createDiv({ cls: 'zfa-famt-hote' });

    const rendre = () => {
      hote.empty();
      const familles = Array.isArray(s.famillesTaches) ? s.famillesTaches : (s.famillesTaches = []);
      if (!familles.length) {
        hote.createDiv({ cls: 'zfa-fam-vide', text: tr('Aucune famille de tâches.') });
      } else {
        hote.createDiv({ cls: 'zfa-famt-avert', text:
          tr("Renommer l'identifiant d'une famille ne migre pas les tâches déjà rattachées.") });
      }
      familles.forEach((f, i) => {
        const ligne = hote.createDiv({ cls: 'zfa-famt' });
        const tete = ligne.createDiv({ cls: 'zfa-famt-tete' });

        const apercu = tete.createSpan({ cls: 'zfa-famt-apercu' });
        const peindreApercu = () => {
          apercu.empty();
          apercu.style.setProperty('--zfa-fam-couleur', f.couleur || '#888888');
          obsidian.setIcon(apercu, f.icone || 'circle');
        };
        peindreApercu();

        const id = tete.createEl('input', { cls: 'zfa-famt-id', type: 'text' });
        id.placeholder = tr('identifiant'); id.value = f.id || '';
        id.onchange = async () => {
          const v = slug(id.value); id.value = v;
          const collision = (familles || []).some((g, j) => j !== i && g.id === v);
          id.toggleClass('zfa-famt-collision', !!collision || !v);
          if (v && !collision) { f.id = v; await maj(); }
        };

        const nom = tete.createEl('input', { cls: 'zfa-famt-nom', type: 'text' });
        nom.placeholder = tr('Nom affiché'); nom.value = f.nom || '';
        nom.onchange = async () => { f.nom = nom.value.trim(); await maj(); };

        const couleur = tete.createEl('input', { cls: 'zfa-famt-couleur', type: 'color' });
        couleur.value = f.couleur || '#888888';
        couleur.onchange = async () => { f.couleur = couleur.value; peindreApercu(); await maj(); };

        const icone = tete.createEl('input', { cls: 'zfa-famt-icone', type: 'text' });
        icone.placeholder = tr('icône Lucide'); icone.value = f.icone || '';
        icone.onchange = async () => { f.icone = icone.value.trim(); peindreApercu(); await maj(); };

        const monter = tete.createEl('button', { cls: 'zfa-fam-bouton' });
        obsidian.setIcon(monter, 'chevron-up');
        monter.onclick = async () => { if (i === 0) return;
          familles.splice(i - 1, 0, familles.splice(i, 1)[0]); await maj(); rendre(); };
        const descendre = tete.createEl('button', { cls: 'zfa-fam-bouton' });
        obsidian.setIcon(descendre, 'chevron-down');
        descendre.onclick = async () => { if (i >= familles.length - 1) return;
          familles.splice(i + 1, 0, familles.splice(i, 1)[0]); await maj(); rendre(); };
        const suppr = tete.createEl('button', { cls: 'zfa-fam-bouton zfa-fam-suppr' });
        obsidian.setIcon(suppr, 'trash-2');
        suppr.onclick = async () => { familles.splice(i, 1); await maj(); rendre(); };

        const corps = ligne.createDiv({ cls: 'zfa-famt-props' });
        corps.createEl('div', { cls: 'zfa-famt-props-titre', text: tr('Description (pour l\'IA)') });
        const desc = corps.createEl('textarea', { cls: 'zfa-famt-desc' });
        desc.rows = 3;
        desc.placeholder = tr('Quelques phrases : ce que recouvre la famille, des exemples, ce qui la distingue. Utilisé par l\'IA pour classer les brouillons.');
        desc.value = f.description || '';
        desc.onchange = async () => { f.description = desc.value.trim(); await maj(); };
        {
          const lr = corps.createDiv({ cls: 'zfa-famt-prop' });
          lr.createEl('label', { text: tr('Liste de rappels'), cls: 'zfa-famt-prop-lbl' });
          const inp = lr.createEl('input', { type: 'text' });
          inp.setAttribute('list', 'zfa-dl-listes-rappels');
          inp.placeholder = this.plugin.settings.listeRappelsDefaut || tr('(liste par défaut)');
          inp.value = f.listeRappels || '';
          inp.onchange = async () => { f.listeRappels = inp.value.trim(); await maj(); };
        }
        {
          const la = corps.createDiv({ cls: 'zfa-famt-prop' });
          // Le même champ sert à la source choisie : Apple ou Google.
          la.createEl('label', { text: this.plugin.sourceAgenda() === 'apple' ? tr('Calendrier Apple') : tr('Calendrier Google'), cls: 'zfa-famt-prop-lbl' });
          const inp = la.createEl('input', { type: 'text' });
          inp.setAttribute('list', 'zfa-dl-agendas');
          inp.placeholder = this.plugin.settings.agendaCalendrierDefaut || tr('(calendrier par défaut)');
          inp.value = f.agendaCalendrier || '';
          inp.onchange = async () => { f.agendaCalendrier = inp.value.trim(); await maj(); };
        }
        corps.createEl('div', { cls: 'zfa-famt-props-titre', text: tr('Propriétés ajoutées') });
        (f.proprietes = Array.isArray(f.proprietes) ? f.proprietes : []).forEach((p, j) => {
          const pr = corps.createDiv({ cls: 'zfa-famt-prop' });
          const cle = pr.createEl('input', { type: 'text' });
          cle.placeholder = tr('clé'); cle.value = p.cle || '';
          cle.onchange = async () => { p.cle = cle.value.trim(); await maj(); };
          const lib = pr.createEl('input', { type: 'text' });
          lib.placeholder = tr('libellé'); lib.value = p.libelle || '';
          lib.onchange = async () => { p.libelle = lib.value.trim(); await maj(); };
          const typ = pr.createEl('select');
          for (const t of TYPES) typ.createEl('option', { value: t, text: tr(t[0].toUpperCase() + t.slice(1)) });
          typ.value = p.type || 'texte';
          typ.onchange = async () => { p.type = typ.value; await maj(); };
          const del = pr.createEl('button', { cls: 'zfa-fam-bouton zfa-fam-suppr' });
          obsidian.setIcon(del, 'x');
          del.onclick = async () => { f.proprietes.splice(j, 1); await maj(); rendre(); };
        });
        const plus = corps.createEl('button', { cls: 'zfa-famt-prop-plus' });
        plus.setText(tr('Ajouter une propriété'));
        plus.onclick = async () => { f.proprietes.push({ cle: '', libelle: '', type: 'texte' }); await maj(); rendre(); };
      });
    };

    const barre = parent.createDiv({ cls: 'zfa-fam-barre' });
    new obsidian.Setting(barre)
      .addButton((b) => b.setButtonText(tr('Ajouter une famille')).setCta().onClick(async () => {
        (s.famillesTaches = s.famillesTaches || []).push({
          id: '', nom: '', couleur: '#888888', icone: 'circle', proprietes: [],
        });
        await maj(); rendre();
      }))
      .addButton((b) => b.setButtonText(tr('Recharger les familles par défaut')).onClick(async () => {
        s.famillesTaches = JSON.parse(JSON.stringify(DEFAULT_SETTINGS.famillesTaches));
        await maj(); rendre();
      }));
    rendre();
  }
}

//#endregion 12 · ArianeSettingTab

