// ── avecActivite ──────────────────────────────────────────────────────────
// Domaine : activité réelle hors d'Obsidian (calendrier).
// Lecture d'ActivityWatch (serveur local), classement des fenêtres par
// règles, agrégation en créneaux « réels » pour la vue semaine du calendrier.
//
// ActivityWatch enregistre l'application au premier plan, le titre de sa
// fenêtre, l'absence du clavier et, avec son extension, l'adresse de l'onglet
// actif. Ariane ne stocke rien de tout cela : les événements bruts restent en
// mémoire le temps de la session, et seuls les créneaux agrégés s'affichent.
const avecActivite = (Base) => class extends Base {
  //#region Ariane · static · activité réelle
  // ── static · activité réelle ─────────────────────────────────────────────

  // Choisit les seaux (« buckets ») utiles parmi ceux du serveur. Fenêtres et
  // absence doivent venir de la MÊME machine, sinon on croiserait l'activité
  // d'un ordinateur avec le clavier d'un autre : on prend l'hôte courant s'il
  // est connu du serveur, sinon celui dont le seau de fenêtres a bougé en
  // dernier. Les seaux du navigateur portent souvent un hôte « unknown » : on
  // les prend tous.
  //
  // Une machine se reconnaît à son nom sans domaine ni casse : le même Mac
  // s'appelle « MacBook-Pro.local » pour Obsidian et, selon le réseau,
  // « macbook-pro.home » pour ActivityWatch, qui ouvre alors des seaux neufs
  // et laisse les anciens figés. On lit les uns et les autres : l'historique
  // reste, et le jour courant n'est plus vide.
  static choisirBucketsAW(tous, hote) {
    const machine = (x) => String(x || '').trim().toLowerCase().split('.')[0];
    const liste = Object.values(tous || {}).filter((b) => b && b.id);
    const deType = (t) => liste.filter((b) => b.type === t);
    const fen = deType('currentwindow');
    let h = hote && fen.some((b) => machine(b.hostname) === machine(hote)) ? machine(hote) : '';
    if (!h && fen.length) {
      const recent = fen.slice().sort((a, b) =>
        String(b.last_updated || '').localeCompare(String(a.last_updated || '')))[0];
      h = machine(recent.hostname);
    }
    const deHote = (bs) => bs.filter((b) => !h || machine(b.hostname) === h).map((b) => b.id);
    return {
      hote: h,
      fenetre: deHote(fen),
      afk: deHote(deType('afkstatus')),
      web: deType('web.tab.current').map((b) => b.id),
    };
  }

  // Trie et fusionne des intervalles [début, fin] (ms) qui se touchent.
  static fusionnerIntervalles(iv) {
    const tri = (iv || []).filter((x) => x[1] > x[0]).sort((a, b) => a[0] - b[0]);
    const out = [];
    for (const [a, b] of tri) {
      const der = out[out.length - 1];
      if (der && a <= der[1]) der[1] = Math.max(der[1], b);
      else out.push([a, b]);
    }
    return out;
  }

  // Parties de [a, b] couvertes par une liste d'intervalles triés et fusionnés.
  static couperParIntervalles(a, b, actifs) {
    const out = [];
    for (const [x, y] of actifs) {
      if (y <= a) continue;
      if (x >= b) break;
      out.push([Math.max(a, x), Math.min(b, y)]);
    }
    return out;
  }

  // Segments d'activité d'une journée [d0, d1[ : chaque événement de fenêtre,
  // rogné à la journée, restreint aux plages où le clavier ou la souris ont
  // servi, et (pour un navigateur) découpé selon l'onglet actif, dont il
  // reprend l'adresse. Sans seau d'absence (afk === null), tout compte.
  static segmentsActivite(fenetres, afk, web, d0, d1) {
    const iv = (e) => {
      const a = Date.parse(e && e.timestamp);
      if (!Number.isFinite(a)) return [0, 0];
      const b = a + (Number(e.duration) || 0) * 1000;
      return [Math.max(a, d0), Math.min(b, d1)];
    };
    // La présence ne vaut que là où le relevé d'absence a parlé. Arrêté (il
    // l'a été une journée entière, le relevé des fenêtres tournant seul), il
    // ne dit pas « absent » : on garde alors les fenêtres telles quelles.
    let actifs = null;
    if (afk) {
      const couvert = Ariane.fusionnerIntervalles(afk.map(iv));
      const inconnu = [];
      let cur = d0;
      for (const [x, y] of couvert) { if (x > cur) inconnu.push([cur, x]); cur = Math.max(cur, y); }
      if (cur < d1) inconnu.push([cur, d1]);
      actifs = Ariane.fusionnerIntervalles(afk
        .filter((e) => e && e.data && e.data.status === 'not-afk').map(iv).concat(inconnu));
    }
    const onglets = (web || []).map((e) => {
      const [a, b] = iv(e);
      const d = (e && e.data) || {};
      return { a, b, url: String(d.url || ''), titre: String(d.title || '') };
    }).filter((w) => w.b > w.a).sort((x, y) => x.a - y.a);
    const navigateur = /chrome|chromium|safari|firefox|arc\b|brave|edge|vivaldi|opera|orion|zen\b/i;
    const out = [];
    for (const e of (fenetres || [])) {
      const [a, b] = iv(e);
      if (b <= a) continue;
      const d = (e && e.data) || {};
      const app = String(d.app || '');
      const titre = String(d.title || '');
      // Sur macOS, le relevé des fenêtres lit lui-même l'adresse de l'onglet
      // de Safari ou de Chrome (avec l'autorisation « Automatisation ») :
      // c'est la seule source pour Safari, qui n'a pas d'extension.
      const urlFenetre = String(d.url || '');
      const morceaux = actifs ? Ariane.couperParIntervalles(a, b, actifs) : [[a, b]];
      for (const [x, y] of morceaux) {
        if (!onglets.length || !navigateur.test(app)) {
          out.push({ deb: x, fin: y, app, titre, url: urlFenetre });
          continue;
        }
        let cur = x;
        for (const w of onglets) {
          if (w.b <= cur) continue;
          if (w.a >= y) break;
          const s = Math.max(cur, w.a);
          const t = Math.min(y, w.b);
          if (s > cur) out.push({ deb: cur, fin: s, app, titre, url: urlFenetre });
          out.push({ deb: s, fin: t, app, titre: w.titre || titre, url: w.url });
          cur = t;
        }
        if (cur < y) out.push({ deb: cur, fin: y, app, titre, url: urlFenetre });
      }
    }
    return out.sort((p, q) => p.deb - q.deb);
  }

  // Motifs d'une règle, séparés par des virgules. Un motif est un fragment de
  // texte (casse indifférente) ou une expression /…/ ; un préfixe app:,
  // titre: ou url: le restreint à ce champ.
  static motifsActivite(corps) {
    const s = String(corps || '');
    const out = [];
    let i = 0;
    while (i < s.length) {
      while (i < s.length && /[\s,]/.test(s[i])) i++;
      if (i >= s.length) break;
      let champ = '';
      const mp = /^(app|titre|title|url)\s*:\s*/i.exec(s.slice(i));
      if (mp) {
        champ = mp[1].toLowerCase() === 'title' ? 'titre' : mp[1].toLowerCase();
        i += mp[0].length;
      }
      if (s[i] === '/') {
        let j = i + 1;
        let echap = false;
        while (j < s.length && (echap || s[j] !== '/')) { echap = !echap && s[j] === '\\'; j++; }
        if (j < s.length) {
          let k = j + 1;
          while (k < s.length && /[a-z]/i.test(s[k])) k++;
          const drapeaux = s.slice(j + 1, k).replace(/[^msu]/g, '') + 'i';
          try { out.push({ champ, re: new RegExp(s.slice(i + 1, j), drapeaux) }); } catch (e) { /* motif invalide : ignoré */ }
          i = k;
          continue;
        }
      }
      let j = s.indexOf(',', i);
      if (j < 0) j = s.length;
      const txt = s.slice(i, j).trim().toLowerCase();
      if (txt) out.push({ champ, txt });
      i = j;
    }
    return out;
  }

  // Règles de classement, une par ligne : « Catégorie #couleur = motif, … ».
  // La couleur est facultative. La catégorie « - » écarte ce qui correspond.
  // Les lignes vides et celles qui commencent par # sont ignorées. La
  // première règle qui correspond l'emporte.
  static compilerReglesActivite(texte) {
    const regles = [];
    for (const brute of String(texte || '').split('\n')) {
      const l = brute.trim();
      if (!l || l.startsWith('#')) continue;
      const i = l.indexOf('=');
      if (i <= 0) continue;
      let tete = l.slice(0, i).trim();
      let couleur = '';
      const mc = tete.match(/\s(#[0-9a-fA-F]{3,8})$/);
      if (mc) { couleur = mc[1]; tete = tete.slice(0, mc.index).trim(); }
      if (!tete) continue;
      const motifs = Ariane.motifsActivite(l.slice(i + 1));
      if (!motifs.length) continue;
      const ignorer = tete === '-';
      regles.push({ categorie: ignorer ? '' : tete, couleur, ignorer, motifs });
    }
    return regles;
  }

  // Le travail sur les notes : les sessions d'Ariane, et le dessin dans
  // draw.io (au sein d'Obsidian), même catégorie partout.
  static get CATEGORIE_NOTES() { return 'Travail sur les notes'; }

  // Le fichier au premier plan d'Obsidian, lu dans le titre de sa fenêtre :
  // « FS035 - Méthodologie - Obsidian Vault - Obsidian 1.15.1 » donne
  // « FS035 - Méthodologie ». Le nom du coffre, s'il est connu, ôte toute
  // ambiguïté ; sans fichier (« Obsidian Vault - Obsidian 1.15.1 ») : ''.
  static fichierDeFenetreObsidian(titre, coffre) {
    const t = String(titre || '').replace(/ - Obsidian(?: v?[\d.]+)?\s*$/, '');
    if (coffre) {
      const fin = ' - ' + coffre;
      return t.endsWith(fin) ? t.slice(0, -fin.length).trim() : '';
    }
    const m = /^(.*) - [^\n]+$/.exec(t);
    return m ? m[1].trim() : '';
  }

  // Les catégories du temps passé dans Obsidian, par genre de fichier au
  // premier plan : une note, un document (OnlyOffice, draw.io), un PDF ou un
  // EPUB, le reste (bases, calendrier, paramètres). `choix` les règle (onglet
  // Temps, réglage activiteObsidian) : le nom d'une catégorie, « - » pour
  // écarter ce temps, vide pour la valeur d'origine. La couleur vient de la
  // catégorie de l'IA du même nom. Rend { note, document, lecture, reste },
  // chacun { nom, couleur, ignorer }.
  static get GENRES_OBSIDIAN() {
    return [
      { cle: 'note', defaut: /^r[ée]daction/i, nom: 'Rédaction', couleur: '#4a7fd6' },
      { cle: 'document', defaut: /^r[ée]daction/i, nom: 'Rédaction', couleur: '#4a7fd6' },
      { cle: 'lecture', defaut: /^lecture/i, nom: 'Lecture', couleur: '#4f9d69' },
      { cle: 'reste', defaut: /^organisation/i, nom: 'Organisation', couleur: '#7c5cbf' },
    ];
  }

  static categoriesObsidian(categoriesIA, choix) {
    const cats = categoriesIA || [];
    const ch = choix || {};
    const out = {};
    for (const g of Ariane.GENRES_OBSIDIAN) {
      const voulu = String(ch[g.cle] || '').trim();
      if (voulu === '-') { out[g.cle] = { nom: '', couleur: '', ignorer: true }; continue; }
      const c = voulu ? cats.find((x) => x.nom === voulu) : cats.find((x) => g.defaut.test(x.nom));
      const nom = voulu || (c ? c.nom : g.nom);
      out[g.cle] = { nom, couleur: (c && c.couleur) || (voulu ? Ariane.couleurActivite(nom) : g.couleur), ignorer: false };
    }
    return out;
  }

  // Les règles d'Ariane, avant celles de Monsieur, pour le temps passé dans
  // Obsidian, d'après le fichier au premier plan (le titre de la fenêtre) :
  //   - un PDF ou un EPUB (lecteur de PDF, ZotFlow) : lecture ;
  //   - une note du coffre, un document ouvert dans OnlyOffice (Word,
  //     PowerPoint, Excel…), un schéma draw.io : rédaction ; OnlyOffice
  //     hors d'Obsidian aussi ;
  //   - le reste (bases comme « Tâches », calendrier, frise, paramètres,
  //     nouvel onglet) : organisation.
  // Les catégories se règlent dans l'onglet Temps (`opts.choix`, voir
  // categoriesObsidian). `opts.estNote(nom)` dit si un nom désigne une note
  // du coffre ; `opts.coffre` est le nom du coffre, tel qu'il paraît dans le
  // titre.
  static reglesIntegrees(categoriesIA, opts) {
    const o = opts || {};
    const c = Ariane.categoriesObsidian(categoriesIA, o.choix);
    const dansObsidian = (ch) => /^obsidian$/i.test(ch.app);
    const fichier = (ch) => Ariane.fichierDeFenetreObsidian(ch.titre, o.coffre);
    const DOCUMENT = /\.(docx?|pptx?|xlsx?|od[tpsg]|rtf|csv|drawio(?:\.svg|\.png)?)$/i;
    const regle = (g, motifs) => ({ categorie: g.nom, couleur: g.couleur, ignorer: g.ignorer, motifs });
    return [
      regle(c.lecture, [{ fn: (ch) => dansObsidian(ch) && /\.(pdf|epub)$/i.test(fichier(ch)) }]),
      regle(c.document, [{ champ: 'app', re: /onlyoffice/i }, { fn: (ch) => {
        if (!dansObsidian(ch)) return false;
        const f = fichier(ch);
        return DOCUMENT.test(f) || /^draw\.io/i.test(f);
      } }]),
      regle(c.note, [{ fn: (ch) => {
        if (!dansObsidian(ch)) return false;
        const f = fichier(ch);
        return !!f && !!(o.estNote && o.estNote(f));
      } }]),
      regle(c.reste, [{ champ: 'app', re: /^obsidian$/i }]),
    ];
  }

  // Les règles en vigueur : celles d'Ariane, puis celles de Monsieur.
  reglesActivite() {
    const estNote = (nom) => {
      const f = this.app.metadataCache.getFirstLinkpathDest(nom, '');
      return !!f && f.extension === 'md';
    };
    const cats = this.categoriesIA ? this.categoriesIA() : [];
    // La couleur d'une règle est celle de sa catégorie, dans la liste unique.
    const vos = Ariane.compilerReglesActivite(this.settings.activiteRegles).map((x) => {
      const c = cats.find((k) => k.nom === x.categorie);
      return c ? Object.assign({}, x, { couleur: c.couleur }) : x;
    });
    return Ariane.reglesIntegrees(cats,
      { estNote, coffre: this.app.vault.getName ? this.app.vault.getName() : '', choix: this.settings.activiteObsidian })
      .concat(vos);
  }

  // Les règles et les catégories restent rangées en texte dans les réglages
  // (lisible, exportable) ; l'éditeur des réglages les manipule en lignes.
  static lignesReglesActivite(texte) {
    const out = [];
    for (const brute of String(texte || '').split('\n')) {
      const l = brute.trim();
      if (!l || l.startsWith('#')) continue;
      const i = l.indexOf('=');
      if (i <= 0) continue;
      let tete = l.slice(0, i).trim();
      let couleur = '';
      const mc = tete.match(/\s(#[0-9a-fA-F]{3,8})$/);
      if (mc) { couleur = mc[1]; tete = tete.slice(0, mc.index).trim(); }
      out.push({ categorie: tete, couleur, motifs: l.slice(i + 1).trim() });
    }
    return out;
  }

  static texteReglesActivite(lignes) {
    return (lignes || []).filter((r) => String(r.categorie || '').trim() && String(r.motifs || '').trim())
      .map((r) => r.categorie.trim() + (r.couleur && r.categorie.trim() !== '-' ? ' ' + r.couleur : '')
        + ' = ' + r.motifs.trim()).join('\n');
  }

  // ── la catégorie de la vie privée ──
  //  Désignée par un réglage (activiteCategoriePrivee, onglet Temps), jamais
  //  devinée d'après son nom : la renommer ne change rien. Toute la lecture
  //  du temps personnel passe par ces fonctions (résumés de l'IA, choix à la
  //  main, bilan, chronologie, concentration).

  // La catégorie désignée, si elle est dans la liste : { nom, couleur }, ou
  // null (aucune désignée, ou supprimée depuis).
  static categoriePriveeDe(categoriesIA, nom) {
    const norm = (x) => String(x || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
    const n = norm(nom);
    if (!n) return null;
    const c = (categoriesIA || []).find((x) => norm(x.nom) === n);
    return c ? { nom: c.nom, couleur: c.couleur || 'var(--text-faint)' } : null;
  }

  // Ce sous quoi se range le temps personnel : la catégorie désignée, ou à
  // défaut une étiquette neutre, « Personnel », jamais une catégorie de travail.
  static categoriePersonnelle(categoriesIA, nom) {
    return Ariane.categoriePriveeDe(categoriesIA, nom) || { nom: tr('Personnel'), couleur: 'var(--text-faint)' };
  }

  // Pour la reprise d'une installation d'avant le réglage : la catégorie que
  // son nom désigne (personnel, distraction, vie privée, loisir), ou ''.
  static devinerCategoriePrivee(categoriesIA) {
    const c = (categoriesIA || []).find((x) => /personnel|distraction|vie priv|loisir/i.test(x.nom));
    return c ? c.nom : '';
  }

  // Un créneau personnel range son temps sous la catégorie personnelle, et
  // la catégorie désignée fait un créneau personnel : l'IA (surtout un petit
  // modèle local) coche parfois « personnel » tout en choisissant une
  // catégorie de travail (« Lecture » pour une série téléchargée). Le drapeau
  // l'emporte. Un choix fait à la main n'est jamais retouché.
  static accorderPersonnel(ia, categoriesIA, nomPrive) {
    if (!ia || ia.manuel) return ia;
    const c = Ariane.categoriePriveeDe(categoriesIA, nomPrive);
    if (ia.personnel) {
      const p = c || Ariane.categoriePersonnelle(categoriesIA, nomPrive);
      return ia.categorie === p.nom ? ia : Object.assign({}, ia, { categorie: p.nom, couleur: p.couleur });
    }
    if (c && ia.categorie === c.nom) return Object.assign({}, ia, { personnel: true });
    return ia;
  }

  categoriePrivee() {
    return Ariane.categoriePriveeDe(this.categoriesIA(), this.settings.activiteCategoriePrivee);
  }

  // Une seule liste de catégories : celle de l'IA (nom, couleur, ce qu'elle
  // recouvre), où les règles prennent la leur. Fusionne une installation qui
  // avait deux listes : la catégorie d'une règle rejoint celle de même nom,
  // ou celle dont elle est le début (« Recherche » → « Recherche
  // documentaire ») ; « Notes » rejoint la rédaction ; une autre est ajoutée
  // à la liste, avec sa couleur. Rend { regles, categories, autre } en texte.
  static unifierCategoriesActivite(texteRegles, texteCategories, autre) {
    const cats = Ariane.compilerCategoriesIA(texteCategories);
    const norm = (x) => String(x || '').trim().toLowerCase();
    const trouver = (nom, couleur) => {
      const n = norm(nom);
      if (!n || n === '-') return nom;
      let c = cats.find((x) => norm(x.nom) === n)
        || cats.find((x) => norm(x.nom).startsWith(n + ' '))
        || (n === 'notes' ? cats.find((x) => /^r[ée]daction/i.test(x.nom)) : null);
      if (!c) { c = { nom: String(nom).trim(), couleur: couleur || Ariane.couleurActivite(nom), description: '' }; cats.push(c); }
      return c.nom;
    };
    const lignes = Ariane.lignesReglesActivite(texteRegles)
      .map((l) => ({ categorie: trouver(l.categorie, l.couleur), couleur: '', motifs: l.motifs }));
    return {
      regles: Ariane.texteReglesActivite(lignes),
      categories: Ariane.texteCategoriesIA(cats),
      autre: autre ? trouver(autre, '') : '',
    };
  }

  static texteCategoriesIA(cats) {
    return (cats || []).filter((c) => String(c.nom || '').trim())
      .map((c) => c.nom.trim().replace(/[#:]/g, ' ').replace(/\s+/g, ' ')
        + (c.couleur ? ' ' + c.couleur : '') + (String(c.description || '').trim() ? ' : ' + c.description.trim() : ''))
      .join('\n');
  }

  // Règle qui s'applique à un segment : la règle, null si elle l'écarte,
  // undefined si aucune ne correspond.
  static classerActivite(seg, regles) {
    const champs = { app: String(seg.app || ''), titre: String(seg.titre || ''), url: String(seg.url || '') };
    const tout = champs.app + '\n' + champs.titre + '\n' + champs.url;
    const toutBas = tout.toLowerCase();
    for (const r of (regles || [])) {
      for (const m of r.motifs) {
        const cible = m.champ ? champs[m.champ] : tout;
        const ok = m.fn ? m.fn(champs) : m.re ? m.re.test(cible)
          : (m.champ ? cible.toLowerCase() : toutBas).includes(m.txt);
        if (ok) return r.ignorer ? null : r;
      }
    }
    return undefined;
  }

  // Ce qui décrit un segment dans l'infobulle : le domaine pour une page web,
  // sinon l'application et le titre de sa fenêtre.
  static libelleActivite(seg) {
    if (seg.url) {
      const m = String(seg.url).match(/^[a-z][\w+.-]*:\/\/([^/?#]+)/i);
      if (m) return m[1].replace(/^www\./, '');
    }
    const t = String(seg.titre || '').trim();
    const l = t ? (seg.app ? seg.app + ' : ' + t : t) : String(seg.app || '');
    return l.length > 80 ? l.slice(0, 79) + '…' : l;
  }

  // Couleur stable d'une catégorie sans couleur déclarée.
  static couleurActivite(nom) {
    const pal = ['#4a7fd6', '#4f9d69', '#c08a2e', '#b5527a', '#7c5cbf', '#2a9d8f', '#d1603d', '#6c8ead'];
    let h = 0;
    for (const ch of String(nom || '')) h = (h * 31 + ch.codePointAt(0)) >>> 0;
    return pal[h % pal.length];
  }

  // « AAAA-MM-JJTHH:MM » en heure locale, la forme des créneaux du calendrier.
  // Les onglets de Safari relevés par Ariane ({ debut, fin, url, titre }, en
  // millisecondes) en événements au format des seaux de navigateur
  // d'ActivityWatch, rognés à la journée [d0, d1[ : segmentsActivite les
  // traite alors comme ceux d'une extension.
  static ongletsEnEvenements(releves, d0, d1) {
    const out = [];
    for (const r of (releves || [])) {
      const a = Math.max(Number(r && r.debut) || 0, d0);
      const b = Math.min(Number(r && r.fin) || 0, d1);
      if (!(b > a) || !r.url) continue;
      out.push({ timestamp: new Date(a).toISOString(), duration: (b - a) / 1000,
        data: { url: String(r.url), title: String(r.titre || '') } });
    }
    return out;
  }

  // Une ligne du relevé de Safari : « T \t ms \t url \t titre » (onglet vu)
  // ou « - \t ms » (Safari fermé), « E \t REFUS » (autorisation refusée).
  static lireLigneSafari(ligne) {
    const p = String(ligne || '').split('\t');
    if (p[0] === 'E') return { erreur: p[1] || '' };
    const ms = Number(p[1]);
    if (!Number.isFinite(ms)) return null;
    if (p[0] === '-') return { ms, url: '' };
    if (p[0] === 'T') return { ms, url: p[2] || '', titre: p.slice(3).join('\t') };
    return null;
  }

  static isoLocalMinute(ms) {
    const d = new Date(ms);
    const p = (n) => String(n).padStart(2, '0');
    return jourIsoDe(d) + 'T' + p(d.getHours()) + ':' + p(d.getMinutes());
  }

  // Agrège les segments d'une journée [d0, d1[ en créneaux réels. La journée
  // est découpée en grains (5 min par défaut) ; chaque grain prend la
  // catégorie qui l'a le plus occupé, s'il a été actif au moins un cinquième
  // du temps. Les grains voisins de même catégorie forment un créneau, borné
  // par la première et la dernière activité réelle ; un trou d'un grain au
  // plus ne le coupe pas. Les créneaux dont le temps ACTIF est trop court sont
  // écartés, puis leurs voisins de même catégorie se rejoignent : quatre
  // minutes de courriel au milieu d'une lecture ne la coupent pas en deux.
  static agregerActivite(segments, regles, opts) {
    const o = opts || {};
    const d0 = Number(o.d0);
    const d1 = Number(o.d1);
    const B = Math.max(1, Number(o.grainMin) || 5) * 60000;
    const tolerance = B;
    const dureeMin = Math.max(0, Number(o.dureeMin) || 0) * 60000;
    const autre = String(o.autre || '').trim();
    const grains = new Map(); // indice → Map(catégorie → { ms, a, b, couleur, det: Map(libellé → ms) })
    for (const s of (segments || [])) {
      let r = Ariane.classerActivite(s, regles);
      if (r === null) continue;
      if (r === undefined) {
        if (!autre) continue;
        r = { categorie: autre, couleur: '#8a8a8a' };
      }
      const lib = Ariane.libelleActivite(s);
      const deb = Math.max(s.deb, d0);
      const fin = Math.min(s.fin, d1);
      for (let k = Math.floor((deb - d0) / B); d0 + k * B < fin; k++) {
        const a = Math.max(deb, d0 + k * B);
        const b = Math.min(fin, d0 + (k + 1) * B);
        if (b <= a) continue;
        if (!grains.has(k)) grains.set(k, new Map());
        const g = grains.get(k);
        if (!g.has(r.categorie)) g.set(r.categorie, { ms: 0, iph: 0, a, b, couleur: r.couleur, det: new Map() });
        const c = g.get(r.categorie);
        c.ms += b - a;
        if (s.appareil === 'iphone') c.iph += b - a;
        c.a = Math.min(c.a, a);
        c.b = Math.max(c.b, b);
        c.det.set(lib, (c.det.get(lib) || 0) + (b - a));
      }
    }
    const fusionnerDet = (m1, m2) => { for (const [l, v] of m2) m1.set(l, (m1.get(l) || 0) + v); };
    const rejoindre = (liste) => {
      const out = [];
      for (const b of liste) {
        const der = out[out.length - 1];
        if (der && der.categorie === b.categorie && b.deb - der.fin <= tolerance) {
          der.fin = b.fin;
          der.actif += b.actif;
          der.iph += b.iph;
          fusionnerDet(der.det, b.det);
        } else {
          out.push(b);
        }
      }
      return out;
    };
    const bruts = [];
    for (const k of [...grains.keys()].sort((a, b) => a - b)) {
      const g = grains.get(k);
      let total = 0;
      let meilleur = null;
      for (const [cat, c] of g) {
        total += c.ms;
        if (!meilleur || c.ms > meilleur[1].ms) meilleur = [cat, c];
      }
      if (total < B / 5) continue;
      bruts.push({ categorie: meilleur[0], couleur: meilleur[1].couleur, actif: meilleur[1].ms, iph: meilleur[1].iph,
        deb: meilleur[1].a, fin: meilleur[1].b, det: new Map(meilleur[1].det) });
    }
    // Une distraction plus courte que le seuil n'a pas de créneau à elle :
    // elle se voit comme un trou dans le créneau de travail (voir
    // avecConcentration).
    const blocs = rejoindre(rejoindre(bruts).filter((b) => b.actif >= dureeMin));
    return blocs.map((b) => Object.assign({
      categorie: b.categorie,
      couleur: b.couleur || Ariane.couleurActivite(b.categorie),
      debut: Ariane.isoLocalMinute(b.deb),
      fin: Ariane.isoLocalMinute(b.fin),
      actifMin: Math.round(b.actif / 60000),
      details: [...b.det].sort((x, y) => y[1] - x[1]).slice(0, 5)
        .map(([libelle, ms]) => ({ libelle, min: Math.round(ms / 60000) })),
    }, b.iph >= 30000 ? { iphoneMin: Math.max(1, Math.round(b.iph / 60000)) } : {}));
  }

  // ── résumés par l'IA : fonctions pures ─────────────────────────────────

  // Les catégories de l'IA, une par ligne : « Nom #couleur : description ».
  // La couleur et la description sont facultatives ; la description dit à
  // l'IA ce que la catégorie recouvre. Une ligne commençant par # est un
  // commentaire.
  static compilerCategoriesIA(texte) {
    const out = [];
    for (const brut of String(texte || '').split('\n')) {
      const l = brut.trim();
      if (!l || l.startsWith('#')) continue;
      const m = /^([^#:]+?)\s*(#[0-9a-f]{3,8})?\s*(?::\s*(.*))?$/i.exec(l);
      if (!m) continue;
      const nom = m[1].trim();
      if (!nom || out.some((c) => c.nom === nom)) continue;
      out.push({ nom, couleur: m[2] || Ariane.couleurActivite(nom), description: (m[3] || '').trim() });
    }
    return out;
  }

  // Ce qui a occupé un créneau [debMs, finMs[, regroupé par application,
  // titre et site, du plus long au plus court : la matière que l'IA résume.
  static contenuActivite(segments, debMs, finMs, max) {
    const parCle = new Map();
    for (const s of (segments || [])) {
      const a = Math.max(s.deb, debMs);
      const b = Math.min(s.fin, finMs);
      if (!(b > a)) continue;
      const m = String(s.url || '').match(/^[a-z][\w+.-]*:\/\/([^/?#]+)/i);
      const domaine = m ? m[1].replace(/^www\./, '') : '';
      const titre = String(s.titre || '').replace(/\s+/g, ' ').trim().slice(0, 120);
      const cle = s.app + '\u0001' + titre + '\u0001' + domaine;
      const x = parCle.get(cle) || { app: String(s.app || ''), titre, domaine, ms: 0 };
      x.ms += b - a;
      parCle.set(cle, x);
    }
    return [...parCle.values()].sort((x, y) => y.ms - x.ms).slice(0, max || 15)
      .map((x) => ({ app: x.app, titre: x.titre, domaine: x.domaine, ms: x.ms, min: Math.max(1, Math.round(x.ms / 60000)) }));
  }

  // L'invite : qui est Monsieur, les catégories avec leur portée, puis les
  // créneaux avec ce qui les a occupés. L'IA rend, pour chacun, une catégorie
  // de la liste et un résumé factuel.
  static promptResumeActivite(blocs, categories, contexte, choixObsidian, profilSafariPrive, nomPrive) {
    const prive = Ariane.categoriePriveeDe(categories, nomPrive);
    const l = [];
    l.push('Tu résumes le travail réel d\'une journée, créneau par créneau, à partir du relevé automatique d\'ActivityWatch (application au premier plan, titre de la fenêtre, site web).');
    if (contexte) l.push('Contexte : ' + contexte);
    l.push('');
    l.push('CATÉGORIES (choisis le nom EXACT de l\'une d\'elles) :');
    for (const c of categories) l.push('- ' + c.nom + (c.description ? ' : ' + c.description : ''));
    l.push('');
    l.push('RÈGLES :');
    l.push('- Une seule catégorie par créneau : celle qui domine le temps passé.');
    l.push('- Vie privée et distractions' + (prive ? ' (catégorie « ' + prive.nom + ' »)' : '') + ' : tout ce qui n\'a rien à voir avec le travail, même bref s\'il domine : achats en ligne, vidéos de divertissement, réseaux sociaux, actualités générales, loisirs, messages privés. Juge sur le titre et le site, pas sur l\'application : une vidéo YouTube de conférence scientifique est du travail, une vidéo de divertissement non.');
    // Le profil Safari réservé à la vie privée (réglage activiteSafariProfilPrive).
    const profil = String(profilSafariPrive || '').trim();
    if (profil) l.push('- Un titre de fenêtre Safari commençant par « ' + profil + ' — » vient du profil Safari « ' + profil + ' », réservé à la vie privée : indice fort, mais pas une preuve, de navigation privée.');
    l.push('- « loginwindow » est l\'écran verrouillé : ce n\'est pas une activité.');
    {
      // Le classement réglé dans l'onglet Temps, que l'IA suit aussi.
      const c = Ariane.categoriesObsidian(categories, choixObsidian);
      const dit = (g) => (g.ignorer ? 'ne compte pas' : g.nom);
      l.push('- Obsidian : le titre de la fenêtre est « fichier - coffre - Obsidian ». Une note (un nom sans extension, comme « NP-261204-09 » ou « T076 ») : '
        + dit(c.note) + '. Un document Word, PowerPoint ou Excel (ouvert dans OnlyOffice) ou un schéma draw.io : ' + dit(c.document)
        + '. Un PDF ou un EPUB (lecteur de PDF, ZotFlow) : ' + dit(c.lecture)
        + '. Le reste d\'Obsidian (bases comme « Tâches », calendrier, paramètres, nouvel onglet) : ' + dit(c.reste)
        + '. Cette règle l\'emporte sur la description des catégories.');
    }
    l.push('- resume : une phrase factuelle en français, 140 caractères au plus, qui dit ce qui a été fait (par exemple « Animation du TD1 Atelier IA sur Teams, échanges avec les groupes 1 à 6 »). Reprends les noms propres, sigles et intitulés tels qu\'ils apparaissent. N\'invente rien qui ne soit dans le relevé. Pas de tiret cadratin ni demi-cadratin.');
    l.push('- personnel : true si le créneau relève de la vie privée ou de la distraction, sinon false.'
      + (prive ? ' Si true, la catégorie est « ' + prive.nom + ' », jamais une catégorie de travail.' : ''));
    l.push('');
    l.push('Réponds UNIQUEMENT par un tableau JSON, une entrée par créneau :');
    l.push('[{"id": 1, "categorie": "…", "resume": "…", "personnel": false}]');
    l.push('');
    l.push('CRÉNEAUX :');
    for (const b of blocs) {
      l.push('');
      l.push('id ' + b.id + ' · ' + b.debut.slice(11, 16) + ' à ' + b.fin.slice(11, 16) + ' · ' + b.actifMin + ' min actives');
      for (const x of (b.contenu || [])) {
        l.push('  ' + x.min + ' min | ' + x.app + (x.titre && x.titre !== x.app ? ' | ' + x.titre : '')
          + (x.domaine ? ' | ' + x.domaine : ''));
      }
    }
    return l.join('\n');
  }

  // La forme de la réponse, pour la génération guidée : la catégorie ne peut
  // être prise qu'à la liste. Enveloppée dans un objet (« creneaux »), que
  // lireResumesActivite sait lire.
  static schemaResumesActivite(categories) {
    return { type: 'object', ordre: ['creneaux'], properties: { creneaux: { type: 'array', items: {
      type: 'object', ordre: ['id', 'categorie', 'resume', 'personnel'], properties: {
        id: { type: 'integer' },
        categorie: { type: 'string', enum: (categories || []).map((c) => c.nom) },
        resume: { type: 'string' },
        personnel: { type: 'boolean' },
      } } } } };
  }

  // La réponse de l'IA, vérifiée : une catégorie de la liste (casse et accents
  // près), un résumé nettoyé. Rend Map(id → { categorie, couleur, resume,
  // personnel }) ; une entrée invalide est ignorée.
  static lireResumesActivite(reponse, categories, nomPrive) {
    const norm = (x) => String(x || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').trim();
    const liste = Array.isArray(reponse) ? reponse
      : (reponse && Array.isArray(reponse.creneaux) ? reponse.creneaux : []);
    const out = new Map();
    for (const r of liste) {
      if (!r || r.id == null) continue;
      const cat = (categories || []).find((c) => norm(c.nom) === norm(r.categorie));
      if (!cat) continue;
      const resume = String(r.resume || '').replace(/\s*[—–]\s*/g, ' : ').replace(/\s+/g, ' ').trim().slice(0, 200);
      out.set(Number(r.id), Ariane.accorderPersonnel({ categorie: cat.nom, couleur: cat.couleur, resume,
        personnel: r.personnel === true || /^true$/i.test(String(r.personnel)) }, categories, nomPrive));
    }
    return out;
  }

  // Le rail du réel d'un jour : les morceaux du temps passé dans Obsidian
  // (`obs`, prioritaires) et du temps relevé par ActivityWatch (`ext`), en
  // minutes depuis minuit. ActivityWatch voit aussi Obsidian : ses créneaux
  // sont donc coupés là où Obsidian a déjà compté ; les miettes de moins
  // d'une minute tombent. Rend [{ a, b, source, item }] trié.
  static fusionnerRailReel(obs, ext) {
    const out = (obs || []).filter((o) => o.b > o.a)
      .map((o) => ({ a: o.a, b: o.b, source: 'obsidian', item: o }));
    const occupe = Ariane.fusionnerIntervalles(out.map((o) => [o.a, o.b]));
    for (const e of (ext || [])) {
      for (const [a, b] of Ariane.couperParIntervallesInverses(e.a, e.b, occupe)) {
        if (b - a >= 1) out.push({ a, b, source: 'externe', item: e });
      }
    }
    return out.sort((x, y) => x.a - y.a || (x.source === 'obsidian' ? -1 : 1));
  }

  // Les sessions d'Obsidian du rail ({ a, b, x, t } en minutes, x la
  // session, t la tâche) réunies en plages continues : à moins de
  // `ecartMin` l'une de l'autre, quelle que soit la note ou la tâche (passer
  // de la note d'une tâche à une note préparatoire ne hache pas la colonne).
  // La plage prend la tâche qui l'a le plus occupée (hors tâche compris) ;
  // x est sa note la plus travaillée, aux bornes de l'ensemble ; `notes` et
  // `taches` disent le reste, `minutes` le temps réel.
  static reunirSessionsRail(obs, ecartMin) {
    const e = Number(ecartMin) >= 0 ? Number(ecartMin) : 3;
    const plages = [];
    for (const o of (obs || []).slice().sort((p, q) => p.a - q.a)) {
      const der = plages[plages.length - 1];
      if (der && o.a - der.b <= e) {
        der.b = Math.max(der.b, o.b);
        der.fin = o.x.fin > der.fin ? o.x.fin : der.fin;
        der.parties.push(o);
        continue;
      }
      plages.push({ a: o.a, b: o.b, debut: o.x.debut, fin: o.x.fin, parties: [o] });
    }
    return plages.map((r) => {
      const parNote = new Map();
      const parTache = new Map();
      let minutes = 0;
      for (const o of r.parties) {
        const d = o.b - o.a;
        minutes += d;
        parNote.set(o.x.chemin, (parNote.get(o.x.chemin) || 0) + d);
        const k = (o.t && o.t.ref) || '';
        const v = parTache.get(k) || { t: o.t || null, min: 0 };
        v.min += d;
        parTache.set(k, v);
      }
      const notes = [...parNote].sort((p, q) => q[1] - p[1]).map(([chemin, min]) => ({ chemin, min }));
      const taches = [...parTache.values()].sort((p, q) => q.min - p.min);
      return { a: r.a, b: r.b, t: taches[0].t, minutes, notes, taches,
        x: { chemin: notes[0].chemin, debut: r.debut, fin: r.fin, a: r.a, b: r.b } };
    });
  }

  // Ce qui reste de [a, b] une fois retirés les intervalles `pris` (triés,
  // disjoints).
  static couperParIntervallesInverses(a, b, pris) {
    const out = [];
    let cur = a;
    for (const [x, y] of (pris || [])) {
      if (y <= cur) continue;
      if (x >= b) break;
      if (x > cur) out.push([cur, Math.min(x, b)]);
      cur = Math.max(cur, y);
      if (cur >= b) break;
    }
    if (cur < b) out.push([cur, b]);
    return out;
  }

  // Le bilan d'un jour pour le tableau de bord, à partir du rail du réel :
  // `obs` = [{ a, b, ref }] (Obsidian, minutes depuis minuit), `ext` =
  // [{ a, b, bloc }] (ActivityWatch). Le temps hors Obsidian d'une pièce est
  // son temps ACTIF (au prorata du créneau), réparti entre les tâches qui
  // l'ont reçu en rattachement ; ce qui reste, hors personnel, est « non
  // rattaché ».
  static bilanJourReel(obs, ext) {
    const r = { obsidianMin: 0, externeMin: 0, personnelMin: 0, nonRattacheMin: 0,
      parCategorie: new Map(), parTache: new Map(), blocsNonRattaches: [] };
    const ajouter = (m, cle, v, extra) => {
      const x = m.get(cle) || Object.assign({ min: 0 }, extra || {});
      x.min += v;
      m.set(cle, x);
    };
    const vus = new Set();
    for (const p of Ariane.fusionnerRailReel(obs, ext)) {
      const duree = p.b - p.a;
      if (p.source === 'obsidian') {
        r.obsidianMin += duree;
        if (p.item.ref) ajouter(r.parTache, p.item.ref, duree);
        continue;
      }
      const bl = p.item.bloc;
      const mur = Math.max(1, p.item.b - p.item.a);
      const actif = duree * Math.min(1, (Number(bl.actifMin) || 0) / mur);
      const perso = !!(bl.ia && bl.ia.personnel);
      if (perso) { r.personnelMin += actif; continue; }
      r.externeMin += actif;
      ajouter(r.parCategorie, (bl.ia && bl.ia.categorie) || bl.categorie || '?', actif, { couleur: bl.couleur });
      const ratt = (bl.rattache || []);
      const totalRatt = ratt.reduce((sm, x) => sm + (Number(x.min) || 0), 0);
      const part = Math.min(1, totalRatt / Math.max(1, Number(bl.actifMin) || 1));
      for (const x of ratt) ajouter(r.parTache, x.ref, actif * part * ((Number(x.min) || 0) / Math.max(1, totalRatt)));
      r.nonRattacheMin += actif * (1 - part);
      if (part < 1 && !vus.has(bl)) { vus.add(bl); r.blocsNonRattaches.push(bl); }
    }
    return r;
  }

  // ── rattachement à des tâches : fonctions pures ─────────────────────────

  // Minutes de recouvrement entre deux intervalles « AAAA-MM-JJTHH:MM ».
  static recouvrementMin(a0, a1, b0, b1) {
    const ms = (x) => new Date(x).getTime();
    return Math.max(0, Math.round((Math.min(ms(a1), ms(b1)) - Math.max(ms(a0), ms(b0))) / 60000));
  }

  // Les tâches dont un créneau PRÉVU recouvre le créneau réel : le
  // rapprochement évident, sans IA. Rend [{ ref, min, raison }].
  static candidatsParCreneauPrevu(bloc, taches) {
    const out = [];
    for (const t of (taches || [])) {
      let min = 0;
      for (const c of Ariane.creneauxDeTache([].concat(t.creneaux || []))) {
        min += Ariane.recouvrementMin(bloc.debut, bloc.fin, c.debut, c.fin);
      }
      if (min >= 5) out.push({ ref: t.ref, min: Math.min(min, bloc.actifMin), raison: tr('créneau prévu à ce moment-là') });
    }
    return out.sort((a, b) => b.min - a.min);
  }

  // L'invite des suggestions de rattachement : les créneaux réels avec leur
  // contenu, et les tâches actives. L'IA rend, pour chaque créneau, zéro à
  // trois tâches avec la part du temps qui leur revient.
  static promptRattachement(blocs, taches, contexte) {
    const l = [];
    l.push('Tu rattaches des créneaux de travail réel (relevés hors d\'Obsidian par ActivityWatch) aux tâches de ' + appellationIA() + '.');
    if (contexte) l.push('Contexte : ' + contexte);
    l.push('');
    l.push('RÈGLES :');
    l.push('- Pour chaque créneau, propose de 0 à 3 tâches de la liste (référence EXACTE), celles auxquelles ce temps a servi.');
    l.push('- part : la fraction du temps actif du créneau qui revient à cette tâche (entre 0 et 1) ; la somme des parts d\'un créneau ne dépasse pas 1.');
    l.push('- raison : en quelques mots, l\'indice qui justifie (titre de fenêtre, site, document, intitulé qui correspond).');
    l.push('- Ne propose une tâche que sur un indice réel. Un créneau de courriels, de messagerie générale ou d\'organisation sans lien net reste sans tâche : rends une liste vide. N\'invente rien.');
    l.push('');
    l.push('Réponds UNIQUEMENT par un tableau JSON :');
    l.push('[{"id": 1, "taches": [{"ref": "T054", "part": 0.6, "raison": "…"}]}]');
    l.push('');
    l.push('TÂCHES ACTIVES :');
    for (const t of taches) {
      l.push('- ' + t.ref + ' : ' + (t.intitule || '') + (t.famille ? ' [' + t.famille + ']' : '')
        + (t.echeance ? ' (échéance ' + t.echeance + ')' : ''));
    }
    l.push('');
    l.push('CRÉNEAUX :');
    for (const b of blocs) {
      l.push('');
      l.push('id ' + b.id + ' · ' + b.debut.slice(0, 10) + ' ' + b.debut.slice(11, 16) + ' à ' + b.fin.slice(11, 16)
        + ' · ' + b.actifMin + ' min actives' + (b.ia && b.ia.resume ? ' · résumé : ' + b.ia.resume : ''));
      for (const x of (b.contenu || [])) {
        l.push('  ' + x.min + ' min | ' + x.app + (x.titre && x.titre !== x.app ? ' | ' + x.titre : '')
          + (x.domaine ? ' | ' + x.domaine : ''));
      }
    }
    return l.join('\n');
  }

  // La réponse vérifiée : seules les références connues, des parts bornées et
  // dont la somme ne dépasse pas 1. Rend Map(id → [{ ref, part, raison }]).
  static lireRattachements(reponse, refsConnues) {
    const connues = new Set(refsConnues || []);
    const liste = Array.isArray(reponse) ? reponse
      : (reponse && Array.isArray(reponse.creneaux) ? reponse.creneaux : []);
    const out = new Map();
    for (const r of liste) {
      if (!r || r.id == null) continue;
      const vus = new Set();
      let taches = (Array.isArray(r.taches) ? r.taches : [])
        .filter((x) => x && connues.has(String(x.ref)) && !vus.has(String(x.ref)) && vus.add(String(x.ref)))
        .slice(0, 3)
        .map((x) => ({ ref: String(x.ref), part: Math.min(1, Math.max(0, Number(x.part) || 0)),
          raison: String(x.raison || '').replace(/\s*[—–]\s*/g, ' : ').trim().slice(0, 140) }))
        .filter((x) => x.part > 0);
      const somme = taches.reduce((s, x) => s + x.part, 0);
      if (somme > 1) taches = taches.map((x) => Object.assign(x, { part: x.part / somme }));
      out.set(Number(r.id), taches);
    }
    return out;
  }

  // Infobulle d'un créneau réel.
  static infobulleActivite(b) {
    const ia = b.ia;
    const lignes = [(ia ? ia.categorie + tr(' (IA)') : b.categorie) + ', '
      + b.debut.slice(11, 16) + ' → ' + b.fin.slice(11, 16),
      tr('Actif : ') + dureeLisible(b.actifMin)];
    if (ia && ia.resume) lignes.splice(1, 0, ia.resume);
    for (const d of (b.details || [])) {
      if (d.min > 0) lignes.push('• ' + d.libelle + ' (' + dureeLisible(d.min) + ')');
    }
    return lignes.join('\n');
  }

  //#endregion Ariane · static · activité réelle

  //#region Ariane · activité réelle (ActivityWatch)
  // ── activité réelle (ActivityWatch) ──────────────────────────────────────

  // ActivityWatch tourne en local : rien à interroger sur mobile.
  activiteDisponible() {
    return !!(this.settings.activiteActif && obsidian.Platform.isDesktopApp);
  }

  async _awGet(chemin) {
    const base = String(this.settings.activiteUrl || 'http://localhost:5600').trim().replace(/\/+$/, '');
    const rep = await obsidian.requestUrl({ url: base + chemin, method: 'GET', throw: false });
    if (rep.status !== 200) throw new Error('HTTP ' + rep.status);
    return rep.json;
  }

  // Seaux du serveur, gardés cinq minutes.
  async _awBuckets(force) {
    const c = this._awBucketsCache;
    if (!force && c && Date.now() - c.le < 300000) return c.data;
    let hote = '';
    try { hote = require('os').hostname(); } catch (e) { /* pas de module os */ }
    const data = Ariane.choisirBucketsAW(await this._awGet('/api/0/buckets/'), hote);
    this._awBucketsCache = { le: Date.now(), data };
    return data;
  }

  // Segments bruts d'un jour local. Ceux du Mac, pour un jour passé, ne
  // changent plus : ils restent en mémoire pour la session ; le jour courant
  // est relu au plus toutes les deux minutes. Un jour futur n'a rien.
  // L'iPhone, lui, envoie ses relevés au Mac surtout la nuit : sa part est
  // rejointe à chaque lecture de ses fichiers, même pour un jour passé, et
  // même quand ActivityWatch est injoignable (une journée loin du Mac).
  async _segmentsDuJour(jour) {
    const auj = jourIsoDe(new Date());
    if (jour > auj) return [];
    const cache = this._activiteSegments || (this._activiteSegments = new Map());
    let c = cache.get(jour);
    let erreur = null;
    if (!c || !(jour < auj || Date.now() - c.le < 120000)) {
      try {
        c = { le: Date.now(), mac: await this._segmentsMac(jour) };
        cache.set(jour, c);
      } catch (e) {
        erreur = e;
        c = { le: 0, mac: (c && c.mac) || [] };
      }
    }
    const iph = this.iphoneActif && this.iphoneActif();
    const sigIp = iph ? (this.plagesIphoneLues(), (this._iphonePlages && this._iphonePlages.sig) || '') : '';
    if (!c.segs || c.sigIp !== sigIp) {
      // L'iPhone sur la même ligne, le Mac prioritaire : ce qui recouvre le
      // Mac devient une interruption du créneau du Mac (voir avecIphone).
      let segs = c.mac;
      let interruptions = [];
      if (iph) {
        const ip = this.iphoneDuJour(jour, segs);
        if (ip.segs.length) segs = segs.concat(ip.segs).sort((p, q) => p.deb - q.deb);
        interruptions = ip.interruptions;
      }
      c.segs = segs;
      c.sigIp = sigIp;
      c.interruptions = interruptions;
    }
    (this._iphoneInterruptions || (this._iphoneInterruptions = new Map())).set(jour, c.interruptions);
    // Le Mac illisible : l'avis vient d'activitePlage, l'iPhone reste montré.
    if (erreur) {
      if (!c.segs.length) throw erreur;
      this._activiteErreurDiffere = erreur;
    }
    return c.segs;
  }

  // Les segments du Mac d'un jour, lus d'ActivityWatch (et des onglets de
  // Safari relevés par Ariane).
  async _segmentsMac(jour) {
    const d0 = new Date(jour + 'T00:00:00').getTime();
    const d1 = new Date(Ariane.decalerJour(jour, 1) + 'T00:00:00').getTime();
    const b = await this._awBuckets();
    const plage = '/events?limit=-1&start=' + encodeURIComponent(new Date(d0).toISOString())
      + '&end=' + encodeURIComponent(new Date(d1).toISOString());
    const lire = async (ids) => {
      const lots = await Promise.all(ids.map((id) =>
        this._awGet('/api/0/buckets/' + encodeURIComponent(id) + plage)));
      return [].concat(...lots.map((l) => (Array.isArray(l) ? l : [])));
    };
    const [fen, afk, web] = await Promise.all([lire(b.fenetre), lire(b.afk), lire(b.web)]);
    // Safari n'a pas d'extension : ses onglets viennent du relevé d'Ariane.
    const safari = Ariane.ongletsEnEvenements(this.ongletsSafari(), d0, d1);
    return Ariane.segmentsActivite(fen, b.afk.length ? afk : null, web.concat(safari), d0, d1);
  }

  // Signature des réglages dont dépend l'agrégation : la changer invalide les
  // créneaux calculés, pas les segments lus.
  _signatureActivite() {
    const s = this.settings;
    return [s.activiteRegles, s.activiteAutre, s.activiteGrainMin, s.activiteDureeMin, s.activiteCategoriesIA,
      JSON.stringify(s.activiteObsidian || {})].join('\u0001');
  }

  // Créneaux réels de plusieurs jours : Map(jour → créneaux). Trois jours lus
  // à la fois. Un serveur injoignable donne une Map vide et un avis, une fois.
  async activitePlage(jours) {
    const out = new Map();
    if (!this.activiteDisponible()) return out;
    const sig = this._signatureActivite();
    if (!this._activiteRegles || this._activiteRegles.sig !== sig) {
      this._activiteRegles = { sig, regles: this.reglesActivite() };
      this._activiteBlocs = new Map();
    }
    const regles = this._activiteRegles.regles;
    const file = (jours || []).slice();
    const traiter = async (jour) => {
      const segs = await this._segmentsDuJour(jour);
      const memo = this._activiteBlocs.get(jour);
      if (memo && memo.segs === segs) { out.set(jour, this._decorerResumes(jour, memo.blocs)); return; }
      const d0 = new Date(jour + 'T00:00:00').getTime();
      const d1 = new Date(Ariane.decalerJour(jour, 1) + 'T00:00:00').getTime();
      const blocs = Ariane.agregerActivite(segs, regles, {
        d0, d1,
        grainMin: this.settings.activiteGrainMin,
        dureeMin: this.settings.activiteDureeMin,
        autre: this.settings.activiteAutre,
      });
      const inter = (this._iphoneInterruptions && this._iphoneInterruptions.get(jour)) || [];
      if (inter.length) {
        for (const bl of blocs) {
          const x = Ariane.interruptionsDuBloc(inter, new Date(bl.debut).getTime(), new Date(bl.fin).getTime() + 60000);
          if (x.length) bl.interruptions = x;
        }
      }
      this._activiteBlocs.set(jour, { segs, blocs });
      out.set(jour, this._decorerResumes(jour, blocs));
    };
    await this._chargerResumesActivite();
    try {
      this._activiteErreurDiffere = null;
      while (file.length) await Promise.all(file.splice(0, 3).map(traiter));
      if (this._activiteErreurDiffere) throw this._activiteErreurDiffere;
      this._activiteErreur = '';
      if (this.settings.activiteIAAuto) this._resumerAuto(out);
      if (this._classerDistractionsAuto) this._classerDistractionsAuto(jours || []);
    } catch (e) {
      const msg = (e && e.message) || String(e);
      if (this._activiteErreur !== msg) {
        this._activiteErreur = msg;
        new obsidian.Notice(tr('ActivityWatch injoignable : ') + msg, 6000);
      }
    }
    return out;
  }

  // Relit le jour courant dans les calendriers ouverts. Les jours passés
  // restent en mémoire : seul aujourd'hui est redemandé au serveur. Tout
  // oublier (réglage changé, test) relit tout et réautorise l'avis d'erreur ;
  // la relecture périodique, elle, ne le répète pas toutes les cinq minutes.
  _rafraichirActivite(toutOublier) {
    // La chronologie montre aussi les créneaux d'activité.
    if (typeof TYPE_VUE_CHRONOLOGIE !== 'undefined') {
      for (const f of this.app.workspace.getLeavesOfType(TYPE_VUE_CHRONOLOGIE)) {
        try { if (f.view && f.view.rafraichir) f.view.rafraichir(); } catch (e) { /* vue fermée */ }
      }
    }
    if (toutOublier) {
      this._activiteSegments = null;
      this._awBucketsCache = null;
      this._activiteErreur = '';
    }
    const dispo = this.activiteDisponible();
    for (const m of (this._moteursCalendrier || [])) {
      try {
        m._activiteCle = null;
        // Désactivée : la colonne déjà dessinée doit disparaître tout de suite.
        if (!dispo) { m._activite = new Map(); m.dessiner(); } else if (m._chargerActivite) m._chargerActivite();
      } catch (e) { /* vue fermée */ }
    }
  }

  // ── résumés par l'IA ───────────────────────────────────────────────────
  //  Chaque créneau réel peut recevoir de l'IA une catégorie (parmi celles des
  //  réglages, dont une pour la vie privée et les distractions) et une phrase
  //  qui dit ce qui a été fait. Les résumés sont gardés dans activite-ia.json,
  //  dans le dossier du greffon, par jour et bornes du créneau : un créneau
  //  déjà résumé ne repasse pas par l'IA. Avec un fournisseur en ligne
  //  (Mistral, Claude), titres de fenêtres et sites lui sont envoyés.

  get cheminResumesActivite() {
    const dossier = (this.manifest && this.manifest.dir) || '.obsidian/plugins/obsidian-ariane';
    return dossier + '/activite-ia.json';
  }

  static cleBlocActivite(jour, b) { return jour + '|' + b.debut + '|' + b.fin; }

  // Les résumés vivent dans les fichiers du jour (« activiteIA », clés
  // « jour|début|fin ») ; en mémoire, un seul objet pour toutes les vues.
  async _chargerResumesActivite() {
    if (this._resumesActivite) return;
    const r = {};
    for (const j of await this.joursAvecDonnees()) {
      const o = await this.donneesJour(j);
      if (o.activiteIA) Object.assign(r, o.activiteIA);
    }
    if (!this._resumesActivite) this._resumesActivite = r;
    this._joursResumes = new Set(Object.keys(r).map((k) => k.slice(0, 10)));
  }

  // Chaque résumé rejoint le fichier de son jour ; un jour dont tous les
  // résumés sont oubliés n'en garde plus.
  _sauverResumesActivite() {
    this.antirebond('activite-ia', async () => {
      try {
        const r = this._resumesActivite || {};
        const parJour = new Map();
        for (const [cle, v] of Object.entries(r)) {
          const j = cle.slice(0, 10);
          if (!parJour.has(j)) parJour.set(j, {});
          parJour.get(j)[cle] = v;
        }
        const jours = new Set([...parJour.keys(), ...(this._joursResumes || [])]);
        for (const j of jours) {
          const o = await this.donneesJour(j);
          const nv = parJour.get(j);
          if (nv) o.activiteIA = nv; else delete o.activiteIA;
          this.marquerJourSale(j);
        }
        this._joursResumes = new Set(parJour.keys());
        await this.ecrireDonneesJours();
      } catch (e) { console.warn('[Ariane] résumés d\'activité non écrits :', e); }
    }, 1500);
  }

  categoriesIA() {
    return Ariane.compilerCategoriesIA(this.settings.activiteCategoriesIA);
  }

  // Les créneaux d'un jour, avec leur résumé s'il existe, et la couleur de sa
  // catégorie (celle des réglages, qui a pu changer depuis).
  _decorerResumes(jour, blocs) {
    const r = this._resumesActivite || {};
    const cats = this.categoriesIA();
    const colorer = this.settings.activiteIACouleur !== false;
    const index = this.indexTempsReel();
    return blocs.map((b0) => {
      const empreinte = Ariane.empreinteActivite(b0.debut);
      const b = Object.assign({}, b0, { empreinte, rattache: index.get(empreinte) || [] });
      const cle = Ariane.cleBlocActivite(jour, b);
      // Les résumés gardés d'avant la règle : accordés à la lecture.
      const ia = Ariane.accorderPersonnel(r[cle], cats, this.settings.activiteCategoriePrivee);
      if (!ia) return Object.assign({}, b, { cle });
      const cat = cats.find((c) => c.nom === ia.categorie);
      return Object.assign({}, b, { cle, ia,
        couleur: colorer ? ((cat && cat.couleur) || ia.couleur || b.couleur) : b.couleur });
    });
  }

  // L'appel à l'IA d'une fonction de l'activité réelle (FONCTIONS_IA,
  // onglet IA) : résumés des créneaux et des journées, classement des
  // distractions, « Affiner avec l'IA » des rattachements (le premier jet de
  // ceux-ci est local, sans IA générative). Rend le JSON lu, ou lève.
  // `schema` : la forme de la réponse, que le modèle d'Apple suit à la lettre
  // (génération guidée) ; les autres fournisseurs n'ont que la consigne.
  async _genererActiviteIA(prompt, max, fonction, schema) {
    const f = this.iaPour(fonction).f;
    this._diagIA = '';
    const brut = await this.genererPour(fonction, prompt, max, { delai: 240000, schema });
    if (!brut) {
      throw new Error((this._diagIA || tr('aucune réponse')) + ' (' + f + ')');
    }
    const j = Ariane.extraireJson(brut);
    if (!j) throw new Error(tr('réponse illisible (JSON attendu)'));
    return j;
  }

  // Résume les créneaux d'un jour qui ne l'ont pas encore été (ou celui de
  // `o.cle`, même déjà résumé). Rend le nombre de créneaux résumés.
  async resumerActivite(jour, o) {
    const opt = o || {};
    if (!this.activiteDisponible()) return 0;
    await this._chargerResumesActivite();
    const cats = this.categoriesIA();
    if (!cats.length) { new obsidian.Notice(tr('Aucune catégorie pour l\'IA : voir les réglages d’Ariane, onglet IA.')); return 0; }
    const blocs = (await this.activitePlage([jour])).get(jour) || [];
    const segs = await this._segmentsDuJour(jour);
    const r = this._resumesActivite;
    const vises = blocs.filter((b) => (opt.cle ? b.cle === opt.cle : !r[b.cle]));
    if (!vises.length) {
      if (!opt.silencieux) new obsidian.Notice(tr('Rien à résumer ce jour-là.'));
      return 0;
    }
    const avis = opt.silencieux ? null
      : new obsidian.Notice(tr('Résumé de l\'activité (') + vises.length + tr(' créneau(x))…'), 0);
    let n = 0;
    try {
      for (let i = 0; i < vises.length; i += 12) {
        const lot = vises.slice(i, i + 12).map((b, k) => Object.assign({}, b, { id: k + 1,
          contenu: Ariane.contenuActivite(segs, new Date(b.debut).getTime(),
            new Date(b.fin).getTime() + 60000, 15) }));
        const prompt = Ariane.promptResumeActivite(lot, cats, this.settings.activiteIAContexte, this.settings.activiteObsidian,
          this.settings.activiteSafariProfilPrive, this.settings.activiteCategoriePrivee);
        const rep = await this._genererActiviteIA(prompt, 300 + 120 * lot.length, 'activite-creneaux',
          Ariane.schemaResumesActivite(cats));
        const lus = Ariane.lireResumesActivite(rep, cats, this.settings.activiteCategoriePrivee);
        const modele = this.iaPour('activite-creneaux').f;
        for (const b of lot) {
          const x = lus.get(b.id);
          if (!x) continue;
          r[b.cle] = Object.assign(x, { modele, le: jourIsoDe(new Date()) });
          n += 1;
        }
      }
    } catch (e) {
      if (avis) avis.hide();
      new obsidian.Notice(tr('Résumé de l\'activité impossible : ') + ((e && e.message) || e), 10000);
      return n;
    }
    if (avis) avis.hide();
    this._sauverResumesActivite();
    this._rafraichirActivite(false);
    if (!opt.silencieux) new obsidian.Notice(n + tr(' créneau(x) résumé(s).'));
    return n;
  }

  // Les jours visibles d'un calendrier ouvert, sinon la semaine en cours.
  async resumerSemaineAffichee() {
    let jours = [];
    for (const m of (this._moteursCalendrier || [])) {
      if (Array.isArray(m._joursSemaine) && m._joursSemaine.length) { jours = m._joursSemaine; break; }
    }
    if (!jours.length) {
      const lundi = Ariane.grilleSemaine(jourIsoDe(new Date())).lundi;
      for (let i = 0; i < 7; i++) jours.push(Ariane.decalerJour(lundi, i));
    }
    await this.resumerJoursActivite(jours);
  }

  // ── icônes des applications ────────────────────────────────────────────
  //  Les icônes que macOS montre dans le Finder, extraites une fois (AppKit,
  //  par osascript), réduites à 64 px (sips) et gardées dans icones-apps/ du
  //  dossier du greffon. iconeApplication() rend tout de suite ce qui est
  //  connu, et demande le reste : `apres` est rappelé quand il arrive.

  get dossierIconesApps() {
    const dossier = (this.manifest && this.manifest.dir) || '.obsidian/plugins/obsidian-ariane';
    return dossier + '/icones-apps';
  }

  static nomFichierIcone(nom) { return String(nom || '').replace(/[\/:\\]/g, '_') + '.png'; }

  iconeApplication(nom0, apres) {
    // Une application de l'iPhone prend l'icône de sa sœur du Mac, si elle
    // y est installée (WhatsApp, Messages, Téléphone…).
    const nom = String(nom0 || '').replace(/\s*\(iPhone\)\s*$/, '');
    if (!nom || !obsidian.Platform.isMacOS) return '';
    if (!this._iconesApps) {
      this._iconesApps = new Map();
      this._iconesInventaire = this.app.vault.adapter.list(this.dossierIconesApps)
        .then((l) => {
          for (const f of (l.files || [])) {
            const n = f.split('/').pop().replace(/\.png$/, '');
            if (!this._iconesApps.has(n)) this._iconesApps.set(n, this.app.vault.adapter.getResourcePath(f));
          }
        }).catch(() => { /* dossier pas encore créé */ });
    }
    const cle = Ariane.nomFichierIcone(nom).replace(/\.png$/, '');
    if (this._iconesApps.has(cle)) return this._iconesApps.get(cle);
    (this._iconesAttente || (this._iconesAttente = new Map())).set(nom, apres);
    clearTimeout(this._iconesMinuterie);
    this._iconesMinuterie = setTimeout(() => this._extraireIconesApps(), 30);
    return '';
  }

  async _extraireIconesApps() {
    const attente = this._iconesAttente || new Map();
    this._iconesAttente = new Map();
    if (this._iconesInventaire) await this._iconesInventaire;
    const noms = [...attente.keys()].filter((n) => !this._iconesApps.has(Ariane.nomFichierIcone(n).replace(/\.png$/, '')));
    const rappeler = () => { for (const f of attente.values()) { try { if (f) f(); } catch (e) { /* vue fermée */ } } };
    if (!noms.length) { rappeler(); return; }
    // Rien ne se retente dans la session : une application introuvable reste
    // sans icône (repli sur l'initiale).
    for (const n of noms) this._iconesApps.set(Ariane.nomFichierIcone(n).replace(/\.png$/, ''), '');
    const a = this.app.vault.adapter;
    try { if (!(await a.exists(this.dossierIconesApps))) await a.mkdir(this.dossierIconesApps); } catch (e) { return; }
    const absolu = a.getFullPath ? a.getFullPath(this.dossierIconesApps) : '';
    if (!absolu) return;
    const script = [
      "ObjC.import('AppKit');",
      'function run(argv) {',
      '  var dossier = argv[0], ws = $.NSWorkspace.sharedWorkspace, out = [];',
      '  for (var i = 1; i < argv.length; i++) {',
      '    var nom = argv[i];',
      '    try {',
      '      var chemin = ObjC.unwrap(ws.fullPathForApplication(nom));',
      '      if (!chemin) continue;',
      '      var img = ws.iconForFile(chemin);',
      '      var bmp = $.NSBitmapImageRep.alloc.initWithCGImage(img.CGImageForProposedRectContextHints($(), $(), $()));',
      '      var png = bmp.representationUsingTypeProperties($.NSBitmapImageFileTypePNG, $({}));',
      "      var cible = dossier + '/' + nom.replace(/[\\/:\\\\]/g, '_') + '.png';",
      '      if (png.writeToFileAtomically(cible, true)) out.push(nom + "\\t" + cible);',
      '    } catch (e) {}',
      '  }',
      '  return out.join("\\n");',
      '}',
    ].join('\n');
    const cp = require('child_process');
    const sortie = await new Promise((res) => cp.execFile('osascript', ['-l', 'JavaScript', '-e', script, absolu].concat(noms),
      { timeout: 30000 }, (err, out) => res(err ? '' : String(out || ''))));
    const faits = sortie.split('\n').map((l) => l.split('\t')).filter((p) => p[1]);
    if (faits.length) {
      await new Promise((res) => cp.execFile('sips', ['-Z', '64'].concat(faits.map((p) => p[1])),
        { timeout: 30000 }, () => res()));
    }
    for (const [nom] of faits) {
      const f = this.dossierIconesApps + '/' + Ariane.nomFichierIcone(nom);
      this._iconesApps.set(Ariane.nomFichierIcone(nom).replace(/\.png$/, ''), a.getResourcePath(f) + '?v=' + Date.now());
    }
    rappeler();
  }

  // Le temps d'un créneau par application, de la plus longue à la plus
  // courte, avec ce qui l'a le plus occupée : la carte de survol.
  async applicationsBlocActivite(jour, b) {
    const contenu = await this.contenuBlocActivite(jour, b);
    const parApp = new Map();
    // Les durées s'additionnent en millisecondes : arrondir chaque fenêtre à
    // la minute ferait de six coups d'œil de quatre secondes « 6 min ».
    for (const x of contenu) {
      const p = parApp.get(x.app) || { app: x.app, ms: 0, min: 0, principal: '' };
      p.ms += x.ms || x.min * 60000;
      p.min = Math.max(1, Math.round(p.ms / 60000));
      if (!p.principal) p.principal = x.domaine || (x.titre && x.titre !== x.app ? x.titre : '');
      parApp.set(x.app, p);
    }
    return [...parApp.values()].sort((x, y) => y.ms - x.ms);
  }

  // ── rattachement du temps réel aux tâches ──────────────────────────────
  //  La note de tâche porte la référence (« Temps réel », une ligne par
  //  créneau rattaché, terminée par l'empreinte du créneau) : c'est elle qui
  //  fait foi. Le calendrier en tire l'index inverse à chaque lecture.

  indexTempsReel() {
    const idx = new Map();
    for (const t of this.tachesPourGantt()) {
      for (const r of (t.tempsReel || [])) {
        if (!idx.has(r.id)) idx.set(r.id, []);
        idx.get(r.id).push({ ref: t.ref, intitule: t.intitule, min: r.min, ligne: Ariane.formatTempsReel(r) });
      }
    }
    return idx;
  }

  // Écrit (ou retire, `ligne` vide) la ligne de l'empreinte `id` dans la
  // propriété « Temps réel » d'une tâche. Rend la ligne qui s'y trouvait.
  async ecrireTempsReel(ref, id, ligne) {
    const f = this.fichierDeRef(ref);
    if (!f) return null;
    const cle = this.cleT('temps-reel');
    let avant = null;
    this.marquerEcriture(f.path);
    if (this.marquerOrigineTache) this.marquerOrigineTache(f.path);
    await this.app.fileManager.processFrontMatter(f, (fm) => {
      const brut = [].concat(this._lireT(fm, 'temps-reel') || []).map(String).filter(Boolean);
      const garde = [];
      for (const l of brut) {
        const x = Ariane.lireTempsReel(l);
        if (x && x.id === id) { avant = l; continue; }
        garde.push(l);
      }
      if (ligne) garde.push(ligne);
      garde.sort();
      fm[cle] = garde;
    });
    return avant;
  }

  // Applique une liste d'opérations { ref, id, apres } et rend celles qui les
  // annulent (pour ⌘Z).
  async appliquerRattachements(ops) {
    const inverse = [];
    for (const o of (ops || [])) {
      const avant = await this.ecrireTempsReel(o.ref, o.id, o.apres || '');
      inverse.push({ ref: o.ref, id: o.id, apres: avant || '' });
    }
    this._rafraichirActivite(false);
    return inverse;
  }

  // Une note travaillée devient une ressource de la tâche : le temps qui y
  // est passé compte alors pour elle (voir _cheminsLiesTache).
  async lierNoteATache(ref, chemin) {
    const note = this.app.vault.getAbstractFileByPath(chemin);
    if (!this.fichierDeRef(ref) || !note) return false;
    await this.ajouterRessourcesTache(ref, [note]);
    return true;
  }

  // Le travail réel de la semaine en cours, pour le tableau de bord : par
  // jour (Obsidian, hors Obsidian, personnel), par catégorie, par tâche, et
  // ce qui reste à rattacher. Rend null quand aucune source n'est active.
  async donneesTempsReel(lundi, auj) {
    const avecObsidian = this.settings.calTravailReel !== false && !!this.sessionsTravail;
    const avecExterne = this.activiteDisponible();
    if (!avecObsidian && !avecExterne) return null;
    const jours = [];
    for (let i = 0; i < 7; i++) {
      const j = Ariane.decalerJour(lundi, i);
      if (j <= auj) jours.push(j);
    }
    const taches = this.tachesPourGantt();
    const parRef = new Map(taches.map((t) => [t.ref, t]));
    const refsDeChemin = new Map();
    for (const t of taches) {
      if (!t.fichier) continue;
      for (const c of [t.fichier.path].concat(this._cheminsLiesTache(t))) {
        if (!refsDeChemin.has(c)) refsDeChemin.set(c, t.ref);
      }
    }
    const sessions = avecObsidian ? this.sessionsTravail() : [];
    let blocs = new Map();
    if (avecExterne) { try { blocs = await this.activitePlage(jours); } catch (e) { blocs = new Map(); } }
    const minutesDe = (iso, jour) => (String(iso).slice(0, 10) < jour ? 0
      : String(iso).slice(0, 10) > jour ? 24 * 60
        : Number(String(iso).slice(11, 13)) * 60 + Number(String(iso).slice(14, 16)));
    const parJour = [];
    const cats = new Map();
    const parTache = new Map();
    const aRattacher = [];
    for (const jour of jours) {
      const obs = Ariane.sessionsDuJour(jour, sessions, 1).map((x) => ({ a: x.a, b: x.b, ref: refsDeChemin.get(x.chemin) || '' }));
      const ext = (blocs.get(jour) || []).map((bl) => ({ a: minutesDe(bl.debut, jour), b: minutesDe(bl.fin, jour), bloc: bl }))
        .filter((e) => e.b > e.a);
      const r = Ariane.bilanJourReel(obs, ext);
      parJour.push({ jour, obsidian: Math.round(r.obsidianMin), externe: Math.round(r.externeMin),
        personnel: Math.round(r.personnelMin) });
      for (const [nom, x] of r.parCategorie) {
        const c = cats.get(nom) || { nom, couleur: x.couleur, min: 0 };
        c.min += x.min;
        cats.set(nom, c);
      }
      for (const [ref, x] of r.parTache) parTache.set(ref, (parTache.get(ref) || 0) + x.min);
      if (r.nonRattacheMin >= 5) aRattacher.push({ jour, min: Math.round(r.nonRattacheMin), blocs: r.blocsNonRattaches });
    }
    const somme = (k) => parJour.reduce((sm, j) => sm + j[k], 0);
    return {
      avecObsidian, avecExterne, parJour,
      obsidian: somme('obsidian'), externe: somme('externe'), personnel: somme('personnel'),
      parCategorie: [...cats.values()].map((c) => Object.assign(c, { min: Math.round(c.min) }))
        .filter((c) => c.min > 0).sort((a, b) => b.min - a.min),
      parTache: [...parTache].map(([ref, min]) => ({ ref, min: Math.round(min), tache: parRef.get(ref) }))
        .filter((x) => x.tache && x.min > 0).sort((a, b) => b.min - a.min).slice(0, 8),
      aRattacher,
    };
  }

  // ── actions sur le temps réel, communes aux vues ───────────────────────
  //  Le calendrier et la chronologie proposent les mêmes gestes sur un
  //  créneau d'activité : ils passent tous par ici. Chaque vue fournit son
  //  `hote` :
  //    apres()                     redessiner après un changement ;
  //    blocsDuJour(jour)           les créneaux du jour qu'elle affiche ;
  //    ecrireCreneau(ref, d, f)    écrire un créneau prévu (le calendrier y
  //                                met son annulation) ;
  //    surRattache(ops, inverse)   après un rattachement (annulation).

  _normaliserHote(hote) {
    const h = hote || {};
    return {
      apres: h.apres || (() => {}),
      blocsDuJour: h.blocsDuJour || (() => []),
      ecrireCreneau: h.ecrireCreneau || (async (ref, debut, fin) => {
        await this.majCreneau(ref, { avant: '', debut, fin });
        (h.apres || (() => {}))();
      }),
      surRattache: h.surRattache || (() => {}),
    };
  }

  // Le menu d'un créneau d'activité (clic droit), dans un obsidian.Menu.
  remplirMenuActivite(m, jour, b, hote) {
    const h = this._normaliserHote(hote);
    const resume = b.ia && b.ia.resume ? b.ia.resume : '';
    m.addItem((i) => i.setTitle(b.ia ? tr('Résumer à nouveau ce créneau (IA)') : tr('Résumer ce créneau (IA)'))
      .setIcon('sparkles').onClick(() => this.resumerActivite(jour, { cle: b.cle })));
    m.addItem((i) => i.setTitle(tr('Résumer la journée (IA)')).setIcon('calendar-check')
      .onClick(() => this.resumerActivite(jour)));
    m.addSeparator();
    m.addItem((i) => i.setTitle(b.rattache && b.rattache.length ? tr('Modifier les rattachements…') : tr('Rattacher à une tâche…'))
      .setIcon('link').onClick(() => this.ouvrirRattachementActivite(jour, [b], hote)));
    m.addItem((i) => i.setTitle(tr('Rattacher la journée…')).setIcon('list-checks')
      .onClick(() => this.ouvrirRattachementActivite(jour, h.blocsDuJour(jour), hote)));
    m.addItem((i) => i.setTitle(tr('Créer une tâche associée…')).setIcon('file-plus')
      .onClick(() => this.creerTacheDepuisTemps(resume, (ref) => this.appliquerRattachements([{ ref, id: b.empreinte,
        apres: Ariane.formatTempsReel({ debut: b.debut, fin: b.fin, min: b.actifMin,
          quoi: (b.ia ? b.ia.categorie : b.categorie), id: b.empreinte }) }]), hote)));
    // Déjà rattaché : le créneau va droit à sa tâche (ou au choix parmi
    // les siennes) ; le choix libre reste possible.
    const ratt = (b.rattache || []).filter((r, k, l) => l.findIndex((y) => y.ref === r.ref) === k);
    for (const r of ratt) {
      m.addItem((i) => i.setTitle(tr('Poser comme créneau de ') + r.ref).setIcon('calendar-plus')
        .onClick(() => this.poserCreneauDepuisTemps(jour, b.debut, b.fin, resume, r.ref, hote)));
    }
    m.addItem((i) => i.setTitle(ratt.length ? tr('Poser comme créneau d’une autre tâche…') : tr('Poser comme créneau de tâche…'))
      .setIcon(ratt.length ? 'calendar-search' : 'calendar-plus')
      .onClick(() => this.poserCreneauDepuisTemps(jour, b.debut, b.fin, resume, '', hote)));
    m.addSeparator();
    m.addItem((i) => i.setTitle(tr('Ouvrir la fiche')).setIcon('panel-top-open')
      .onClick(() => this.ouvrirFicheActivite(jour, b, hote)));
    if (resume) {
      m.addItem((i) => i.setTitle(tr('Copier le résumé')).setIcon('copy')
        .onClick(() => { navigator.clipboard.writeText(resume); new obsidian.Notice(tr('Résumé copié.')); }));
    }
    if (b.ia) {
      m.addItem((i) => i.setTitle(tr('Oublier ce résumé')).setIcon('eraser')
        .onClick(() => this.oublierResumesActivite(b.cle)));
    }
  }

  ouvrirFicheActivite(jour, b, hote) {
    new ModaleActiviteReelle(this, { jour, bloc: b,
      surRattacher: () => this.ouvrirRattachementActivite(jour, [b], hote) }).open();
  }

  // Rattacher le temps d'un ou plusieurs créneaux d'un jour à des tâches
  // (suggestions, IA, choix à la main). Les créneaux personnels sont écartés.
  ouvrirRattachementActivite(jour, blocs, hote) {
    const h = this._normaliserHote(hote);
    const liste = [].concat(blocs || []).filter((x) => !(x.ia && x.ia.personnel));
    if (!liste.length) { new obsidian.Notice(tr('Rien à rattacher : créneaux personnels.')); return; }
    new ModaleRattacherActivite(this, { jour, blocs: liste,
      surFait: (ops, inverse) => { h.surRattache(ops, inverse); h.apres(); } }).open();
  }

  // Choisir une tâche active (recherche floue).
  choisirTacheActive(titre, surChoix) {
    const items = this.tachesRattachables().map((t) => ({ nom: t.ref + ' ' + t.intitule, ref: t.ref }));
    new ChoixListeModal(this.app, titre, items, (it) => surChoix(it.ref)).open();
  }

  // Créer une tâche (formulaire pré-rempli), puis `apres(ref)`.
  creerTacheDepuisTemps(intitule, apres, hote) {
    const h = this._normaliserHote(hote);
    new ModaleTache(this.app, this, {
      defauts: { intitule: intitule || '' },
      apres: async (ref) => { if (ref && apres) await apres(ref); h.apres(); },
    }).open();
  }

  // Poser un créneau PRÉVU aux mêmes horaires sur une tâche (la proposée, ou
  // celle qu'on choisit) : reporter après coup un travail fait hors plan.
  poserCreneauDepuisTemps(jour, debut, fin, libelle, refProposee, hote) {
    const h = this._normaliserHote(hote);
    const ecrire = (ref) => Promise.resolve(h.ecrireCreneau(ref, debut, fin))
      .catch((e) => new obsidian.Notice(String((e && e.message) || e)));
    if (refProposee) { ecrire(refProposee); return; }
    const jl = new Date(jour + 'T12:00:00').toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
    new ModaleTacheDuCreneau(this.app, this, {
      taches: this.tachesPourGantt(), jour,
      horaire: jl.charAt(0).toUpperCase() + jl.slice(1) + ', ' + debut.slice(11, 16) + ' → ' + fin.slice(11, 16)
        + (libelle ? ' (' + libelle + ')' : ''),
      surChoix: (ref) => ecrire(ref),
      surAbandon: () => {},
      surNouvelle: (texte) => this.creerTacheDepuisTemps(texte || libelle, (ref) => ecrire(ref), hote),
    }).open();
  }

  // Résumer plusieurs journées (seulement les jours passés ou le jour même).
  async resumerJoursActivite(jours) {
    const auj = jourIsoDe(new Date());
    const vises = (jours || []).filter((j) => j <= auj);
    if (!vises.length) return 0;
    const avis = new obsidian.Notice(tr('Résumé de l\'activité de ') + vises.length + tr(' jour(s)…'), 0);
    let n = 0;
    try {
      for (const j of vises) n += await this.resumerActivite(j, { silencieux: true });
    } finally { avis.hide(); }
    new obsidian.Notice(n + tr(' créneau(x) résumé(s).'));
    return n;
  }

  // Tâches actives, pour les suggestions.
  tachesRattachables() {
    return this.tachesPourGantt()
      .filter((t) => t.statut !== 'terminée' && t.statut !== 'abandonnée' && !t.jalon);
  }

  // Les candidats d'un créneau réel : ses rattachements actuels, puis les
  // tâches au créneau prévu à ce moment-là, puis celles dont la note a été
  // ouverte pendant ce temps dans Obsidian.
  candidatsRattachement(bloc) {
    const taches = this.tachesRattachables();
    const out = [];
    const ajouter = (c) => { if (!out.some((x) => x.ref === c.ref)) out.push(c); };
    for (const r of (bloc.rattache || [])) ajouter({ ref: r.ref, min: r.min, raison: tr('déjà rattaché'), coche: true });
    for (const c of Ariane.candidatsParCreneauPrevu(bloc, taches)) ajouter(Object.assign(c, { coche: !bloc.rattache || !bloc.rattache.length }));
    if (this.sessionsTravail) {
      const sessions = this.sessionsTravail();
      for (const t of taches) {
        const chemins = [t.fichier && t.fichier.path].concat(this._cheminsLiesTache(t)).filter(Boolean);
        let min = 0;
        for (const x of sessions) {
          if (!chemins.includes(x.chemin)) continue;
          min += Ariane.recouvrementMin(bloc.debut, bloc.fin, x.debut.slice(0, 16), x.fin.slice(0, 16));
        }
        if (min >= 2) ajouter({ ref: t.ref, min: Math.min(bloc.actifMin, min), raison: tr('sa note était ouverte dans Obsidian'), coche: false });
      }
    }
    return out;
  }

  // ── suggestions locales (premier jet, sans IA générative) ──────────────
  //  Comme les suggestions d'annotations : le sens des textes, encodé en
  //  local par Ollama (bge-m3), sans rien envoyer au-dehors, en moins d'une
  //  seconde. Un créneau est comparé à chaque tâche active (intitulé,
  //  famille, notes liées) et aux créneaux qu'on lui a déjà rattachés :
  //  plus on rattache, plus le premier jet est juste. L'IA réglée n'est
  //  appelée qu'à la demande (« Affiner avec l'IA »). Sans Ollama, repli sur
  //  les mots en commun.

  // Le texte d'un créneau pour le comparer aux tâches : son résumé, puis les
  // titres de fenêtres et les sites, débarrassés de ce qui les alourdit sans
  // les éclairer (nom de l'application, « | Microsoft Teams », « - Zotero »).
  // La catégorie des règles (« Messagerie », « Autre ») n'y entre pas :
  // elle rapprochait tout de tout.
  static texteCreneauRattachement(b) {
    const vus = new Set();
    const l = [];
    if (b.ia && b.ia.resume) l.push(b.ia.resume);
    for (const d of (b.details || [])) {
      const x = String(d.libelle || '').replace(/^[^:]{1,40} : /, '')
        .replace(/\s*\|\s*(Microsoft Teams|Microsoft Outlook)\s*$/i, '')
        .replace(/\s+-\s+(Zotero|Microsoft Excel|Microsoft Word|Microsoft PowerPoint|YouTube|Google Docs)\s*$/i, '')
        .trim();
      if (x && !vus.has(x)) { vus.add(x); l.push(x); }
    }
    return l.join('\n');
  }

  _texteTacheRattachement(t) {
    const lies = (t.fichier ? this._cheminsLiesTache(t) : []).map((c) => c.split('/').pop().replace(/\.md$/, ''));
    return [t.intitule].concat(lies).filter(Boolean).join('\n');
  }

  get cheminRattachementsAppris() {
    const dossier = (this.manifest && this.manifest.dir) || '.obsidian/plugins/obsidian-ariane';
    return dossier + '/rattachements-appris.json';
  }

  async _chargerAppris() {
    if (this._appris) return this._appris;
    this._appris = {};
    try {
      const a = this.app.vault.adapter;
      if (await a.exists(this.cheminRattachementsAppris)) {
        const j = JSON.parse(await a.read(this.cheminRattachementsAppris));
        if (j && typeof j === 'object') this._appris = j;
      }
    } catch (e) { /* fichier abîmé : on repart de zéro */ }
    return this._appris;
  }

  // Retient qu'un créneau de ce contenu va à cette tâche (30 exemples au
  // plus par tâche, les plus récents).
  async apprendreRattachement(ref, texte) {
    const t = String(texte || '').trim();
    if (!ref || !t) return;
    const a = await this._chargerAppris();
    const l = (a[ref] || []).filter((x) => x !== t);
    l.push(t);
    a[ref] = l.slice(-30);
    this.antirebond('rattachements-appris', async () => {
      try { await this.app.vault.adapter.write(this.cheminRattachementsAppris, JSON.stringify(this._appris)); } catch (e) { /* rien */ }
    }, 1500);
  }

  // Vecteurs des textes, gardés en mémoire pour la session. null si
  // l'encodage local est indisponible.
  async _vecteursRattachement(textes) {
    if (!this._vecRatt) this._vecRatt = new Map();
    const manque = [...new Set(textes.filter((x) => !this._vecRatt.has(hacherTexte(x))))];
    for (let i = 0; i < manque.length; i += 64) {
      const lot = manque.slice(i, i + 64);
      const v = await this.encoderTextes(lot);
      if (!v || v.length !== lot.length) return null;
      lot.forEach((x, k) => this._vecRatt.set(hacherTexte(x), normaliserVecteur(v[k])));
    }
    return (x) => this._vecRatt.get(hacherTexte(x));
  }

  // Rend { parBloc: Map(empreinte → [{ ref, min, raison, score }]), mode }.
  async suggererRattachementsLocal(blocs) {
    const taches = this.tachesRattachables();
    const out = new Map();
    if (!taches.length || !blocs.length) return { parBloc: out, mode: 'aucun' };
    const appris = await this._chargerAppris();
    const tTache = new Map(taches.map((t) => [t.ref, this._texteTacheRattachement(t)]));
    const tBloc = new Map(blocs.map((b) => [b.empreinte, Ariane.texteCreneauRattachement(b)]));
    const tous = [...tTache.values(), ...tBloc.values()];
    for (const t of taches) for (const x of (appris[t.ref] || [])) tous.push(x);
    let sim;
    let mode = 'sens';
    const vec = await this._vecteursRattachement(tous.filter(Boolean));
    if (vec) {
      sim = (a, b) => { const va = vec(a); const vb = vec(b); return va && vb ? cosinusVecteurs(va, vb) : 0; };
    } else {
      // Repli : les mots en commun (TF-IDF), sans Ollama.
      mode = 'mots';
      const docs = tous.map((x) => frequenceTermes(tokeniser(x)));
      const idf = calculerIdf(docs);
      const cache = new Map();
      const v = (x) => { if (!cache.has(x)) cache.set(x, vecteurTfIdf(frequenceTermes(tokeniser(x)), idf)); return cache.get(x); };
      sim = (a, b) => { const va = v(a); const vb = v(b); return cosinusTfIdf(va.vec, va.norme, vb.vec, vb.norme); };
    }
    // Une tâche n'est retenue que si elle se détache nettement des autres
    // pour ce créneau (le sens d'un intitulé court rapproche un peu tout de
    // tout), ou si elle a déjà reçu des créneaux très semblables. Seuils
    // éprouvés sur les créneaux réels de Monsieur avec bge-m3.
    const S = mode === 'sens'
      ? { ecart: 0.15, absolu: 0.62, exemple: 0.75 }
      : { ecart: 0.12, absolu: 0.3, exemple: 0.45 };
    for (const b of blocs) {
      const tb = tBloc.get(b.empreinte);
      if (!tb) continue;
      const directs = taches.map((t) => sim(tb, tTache.get(t.ref)));
      const moyenne = directs.reduce((x, y) => x + y, 0) / Math.max(1, directs.length);
      const scores = taches.map((t, k) => {
        const direct = directs[k];
        const exemples = (appris[t.ref] || []).map((x) => sim(tb, x));
        const vu = exemples.length ? Math.max(...exemples) : 0;
        const parExemple = vu >= S.exemple && vu >= direct;
        const retenu = parExemple || direct - moyenne >= S.ecart || direct >= S.absolu;
        return { ref: t.ref, score: parExemple ? vu : direct, parExemple, retenu };
      }).filter((x) => x.retenu).sort((x, y) => y.score - x.score);
      const meilleur = scores.length ? scores[0].score : 0;
      out.set(b.empreinte, scores.filter((x) => x.score >= meilleur - 0.08).slice(0, 3).map((x) => ({
        ref: x.ref, min: b.actifMin, score: x.score,
        raison: (x.parExemple ? tr('semblable à des créneaux déjà rattachés') : tr('proche par le sens'))
          + ' (' + Math.round(x.score * 100) + ' %)',
      })));
    }
    return { parBloc: out, mode };
  }

  // Suggestions de l'IA pour une liste de créneaux d'un même jour. Rend
  // Map(empreinte → [{ ref, min, raison }]).
  async suggererRattachements(jour, blocs) {
    const taches = this.tachesRattachables();
    if (!taches.length || !blocs.length) return new Map();
    const segs = await this._segmentsDuJour(jour);
    const lot = blocs.map((b, k) => Object.assign({}, b, { id: k + 1,
      contenu: Ariane.contenuActivite(segs, new Date(b.debut).getTime(), new Date(b.fin).getTime() + 60000, 12) }));
    const prompt = Ariane.promptRattachement(lot, taches.slice(0, 80), this.settings.activiteIAContexte);
    const rep = await this._genererActiviteIA(prompt, 200 + 150 * lot.length, 'activite-rattacher');
    const lus = Ariane.lireRattachements(rep, taches.map((t) => t.ref));
    const out = new Map();
    for (const b of lot) {
      out.set(b.empreinte, (lus.get(b.id) || []).map((x) => ({ ref: x.ref,
        min: Math.max(1, Math.round(x.part * b.actifMin)), raison: x.raison })));
    }
    return out;
  }

  // Tout ce qui a occupé un créneau réel, pour sa fiche.
  async contenuBlocActivite(jour, b) {
    const segs = await this._segmentsDuJour(jour);
    return Ariane.contenuActivite(segs, new Date(b.debut).getTime(), new Date(b.fin).getTime() + 60000, 25);
  }

  // Catégorie choisie à la main : gardée comme un résumé, marquée « manuel ».
  async corrigerCategorieActivite(cle, nom) {
    await this._chargerResumesActivite();
    const cat = this.categoriesIA().find((c) => c.nom === nom);
    if (!cat || !cle) return;
    const r = this._resumesActivite;
    const av = r[cle] || {};
    r[cle] = { categorie: cat.nom, couleur: cat.couleur, resume: av.resume || '',
      personnel: (this.categoriePrivee() || {}).nom === cat.nom, manuel: true, le: jourIsoDe(new Date()) };
    this._sauverResumesActivite();
    this._rafraichirActivite(false);
  }

  oublierResumesActivite(cle) {
    const r = this._resumesActivite || {};
    if (cle) delete r[cle]; else this._resumesActivite = {};
    this._sauverResumesActivite();
    this._rafraichirActivite(false);
  }

  // Résumé automatique : seulement les journées passées (closes), une à la
  // fois, une fois par session.
  _resumerAuto(parJour) {
    const auj = jourIsoDe(new Date());
    if (!this._iaJoursTentes) this._iaJoursTentes = new Set();
    for (const [jour, blocs] of parJour) {
      if (jour >= auj || this._iaJoursTentes.has(jour)) continue;
      if (!blocs.some((b) => !b.ia)) continue;
      this._iaJoursTentes.add(jour);
      this._iaFile = (this._iaFile || Promise.resolve())
        .then(() => this.resumerActivite(jour, { silencieux: true }))
        .catch(() => { /* signalé par resumerActivite */ });
    }
  }

  // Une saisie dans les règles ne relance le calcul qu'une fois la frappe
  // finie : chaque touche ne doit pas redessiner les calendriers.
  _rafraichirActiviteDiffere() {
    clearTimeout(this._activiteMinuterie);
    this._activiteMinuterie = setTimeout(() => this._rafraichirActivite(false), 1200);
  }

  // Le jour courant avance : toutes les cinq minutes, les calendriers ouverts
  // relisent aujourd'hui, et ne se redessinent que si quelque chose a changé.
  demarrerActivite() {
    this.registerInterval(window.setInterval(() => {
      if (this.activiteDisponible()) this._rafraichirActivite(false);
      this.demarrerReleveSafari();
    }, 300000));
    this.demarrerReleveSafari();
    this.register(() => this.arreterReleveSafari());
  }

  // ── onglets de Safari ──────────────────────────────────────────────────
  //  ActivityWatch 0.13 sait lire l'adresse de l'onglet Safari, mais il est
  //  signé sans le droit de piloter une autre application : macOS refuse ses
  //  demandes en silence, sans jamais rien proposer. Ariane fait donc ce
  //  relevé elle-même, depuis Obsidian (qui a ce droit) : un petit script
  //  osascript qui vit à côté d'Obsidian, lit toutes les cinq secondes
  //  l'onglet actif de Safari quand Safari tourne (jamais il ne le lance),
  //  et n'écrit qu'aux changements. Les relevés restent sur l'ordinateur,
  //  dans onglets-safari.jsonl du dossier du greffon.

  get cheminOngletsSafari() {
    const dossier = (this.manifest && this.manifest.dir) || '.obsidian/plugins/obsidian-ariane';
    return dossier + '/onglets-safari.jsonl';
  }

  // Tous les onglets relevés, celui en cours compris (jusqu'à maintenant).
  ongletsSafari() {
    const l = (this._ongletsSafari || []).slice();
    const c = this._ongletSafariCourant;
    if (c && c.url) l.push({ debut: c.debut, fin: Date.now(), url: c.url, titre: c.titre });
    return l;
  }

  // Les onglets des deux derniers mois, lus dans les fichiers du jour.
  async _chargerOngletsSafari() {
    if (this._ongletsSafari) return;
    this._ongletsSafari = [];
    const seuilJour = Ariane.decalerJour(jourIsoDe(new Date()), -62);
    for (const x of await this.listesDepuis('onglets', seuilJour)) {
      if (x && x.url) this._ongletsSafari.push(x);
    }
  }

  _noterLigneSafari(ligne) {
    const x = Ariane.lireLigneSafari(ligne);
    if (!x) return;
    if (x.erreur) {
      if (!this._safariRefusSignale) {
        this._safariRefusSignale = true;
        new obsidian.Notice(tr('Ariane ne peut pas lire les onglets de Safari : autorisez Obsidian à contrôler Safari (Réglages Système > Confidentialité et sécurité > Automatisation).'), 15000);
      }
      return;
    }
    const c = this._ongletSafariCourant;
    if (c && c.url && x.ms - c.debut >= 5000) {
      const rec = { debut: c.debut, fin: x.ms, url: c.url, titre: c.titre };
      this._ongletsSafari.push(rec);
      this.ajouterDonneeJour(jourIsoDe(new Date(rec.debut)), 'onglets', rec)
        .catch((e) => console.warn('[Ariane] onglets Safari :', e));
    }
    this._ongletSafariCourant = x.url ? { debut: x.ms, url: x.url, titre: x.titre || '' } : null;
  }

  async demarrerReleveSafari() {
    if (this._releveSafari || !this.activiteDisponible() || !obsidian.Platform.isMacOS) return;
    if (this.settings.activiteSafari === false) return;
    await this._chargerOngletsSafari();
    const script = [
      'var safari = Application("Safari");',
      'var sortie = $.NSFileHandle.fileHandleWithStandardOutput;',
      'function ecrire(s) { sortie.writeData($(s + "\\n").dataUsingEncoding($.NSUTF8StringEncoding)); }',
      'var avant = null;',
      'while (true) {',
      '  var cle = "-";',
      '  try {',
      '    if (safari.running() && safari.windows.length) {',
      '      var t = safari.windows[0].currentTab();',
      '      cle = "T\\t" + (t.url() || "") + "\\t" + String(t.name() || "").replace(/[\\t\\n]/g, " ");',
      '    }',
      '  } catch (e) {',
      '    if (/-1743|not allowed|autoris/i.test(String(e))) { ecrire("E\\tREFUS"); delay(120); continue; }',
      '  }',
      '  if (cle !== avant) {',
      '    var i = cle.indexOf("\\t");',
      '    ecrire(i < 0 ? cle + "\\t" + Date.now() : cle.slice(0, i) + "\\t" + Date.now() + cle.slice(i));',
      '    avant = cle;',
      '  }',
      '  delay(5);',
      '}',
    ].join('\n');
    let enfant;
    try {
      enfant = require('child_process').spawn('osascript', ['-l', 'JavaScript', '-e', script],
        { stdio: ['ignore', 'pipe', 'ignore'] });
    } catch (e) { console.warn('[Ariane] relevé Safari :', e); return; }
    this._releveSafari = enfant;
    let tampon = '';
    enfant.stdout.setEncoding('utf8');
    enfant.stdout.on('data', (morceau) => {
      tampon += morceau;
      let i;
      while ((i = tampon.indexOf('\n')) >= 0) {
        const l = tampon.slice(0, i);
        tampon = tampon.slice(i + 1);
        this._noterLigneSafari(l);
      }
    });
    enfant.on('exit', () => {
      if (this._releveSafari === enfant) this._releveSafari = null;
      // L'onglet en cours se clôt ; le relevé repart au prochain battement
      // de cinq minutes s'il le faut.
      this._noterLigneSafari('-\t' + Date.now());
    });
  }

  arreterReleveSafari() {
    const e = this._releveSafari;
    this._releveSafari = null;
    if (e) { try { e.kill(); } catch (x) { /* déjà fini */ } }
    this._noterLigneSafari('-\t' + Date.now());
  }

  // Bouton « Tester » des réglages : ce que le serveur expose, en clair.
  async testerActivityWatch() {
    try {
      const b = await this._awBuckets(true);
      if (!b.fenetre.length) {
        return tr("ActivityWatch répond, mais aucun seau de fenêtres n'existe : aw-watcher-window tourne-t-il ?");
      }
      // Les adresses des onglets peuvent venir du relevé des fenêtres (Safari,
      // Chrome sur macOS) : on regarde ce qu'il a noté récemment.
      let nav = 0;
      let avecAdresse = 0;
      try {
        const ev = await this._awGet('/api/0/buckets/' + encodeURIComponent(b.fenetre[0]) + '/events?limit=300');
        for (const e of (ev || [])) {
          const d = (e && e.data) || {};
          if (!/chrome|chromium|safari|firefox|arc\b|brave|edge|vivaldi|opera|orion|zen\b/i.test(String(d.app || ''))) continue;
          nav += 1;
          if (String(d.url || '').trim()) avecAdresse += 1;
        }
      } catch (e) { /* relevé illisible : on n'en dit rien */ }
      let web;
      if (this.ongletsSafari().length) web = tr('onglets de Safari relevés par Ariane.');
      else if (b.web.length) web = b.web.length + tr(' extension(s) de navigateur.');
      else if (avecAdresse) web = tr('adresses des onglets lues par le relevé des fenêtres.');
      else if (nav) web = tr('onglets du navigateur sans adresse : autorisez ActivityWatch à piloter le navigateur (Réglages Système > Confidentialité et sécurité > Automatisation).');
      else web = tr('aucun navigateur relevé.');
      return tr('ActivityWatch joint') + (b.hote ? ' (' + b.hote + ')' : '') + ' : '
        + b.fenetre.length + tr(' seau(x) de fenêtres, ')
        + (b.afk.length ? tr("absence détectée, ") : tr("pas de seau d'absence, ")) + web;
    } catch (e) {
      return tr('ActivityWatch injoignable : ') + ((e && e.message) || String(e));
    }
  }

  //#endregion Ariane · activité réelle (ActivityWatch)
};
