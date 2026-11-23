
// ── avecNoteSchemas ───────────────────────────────────────────────────────
// Domaine : notes (Zotero, biblio, schémas).
// Schémas draw.io : synchronisation vers la note, index des cartes. Le produit
// « graphes » a été retiré ; ce qui reste convertit un schéma en texte.
const avecNoteSchemas = (Base) => class extends Base {
  //#region Ariane · schémas draw.io
  // ── schémas draw.io ──────────────────────────────────────────────────────

  /* ----------------------- Module Cartes (Canvas) ------------------------ */

  vocabCartes() {
    return {
      relations: this.settings.cartesRelations || [],
      types: this.settings.cartesTypesBlocs || [],
      strict: !!this.settings.cartesStrict,
    };
  }

  // Fichier de schéma draw.io actif (.drawio.svg ou .drawio).
  estSchemaDrawio(f) {
    return !!f && (/\.drawio\.svg$/i.test(f.path) || f.extension === 'drawio');
  }

  fichierSchemaActif() {
    const f = this.app.workspace.getActiveFile();
    return this.estSchemaDrawio(f) ? f : null;
  }

  // Graphe d'un schéma draw.io : toutes les pages fusionnées.
  async grapheSchema(file) {
    let contenu = '';
    try { contenu = await this.app.vault.read(file); } catch (e) { return { nodes: [], edges: [] }; }
    const pages = pagesDepuisDrawio(contenu);
    const nodes = [], edges = [];
    pages.forEach((pg, i) => {
      const pref = pages.length > 1 ? 'p' + i + ':' : '';
      for (const n of pg.graphe.nodes) nodes.push(Object.assign({}, n, { id: pref + n.id, page: pg.nom }));
      for (const e of pg.graphe.edges) edges.push(Object.assign({}, e, { id: pref + e.id, fromNode: pref + e.fromNode, toNode: pref + e.toNode, page: pg.nom }));
    });
    // Étiquettes implicites : voir propagerEtiquettes.
    const brut = { nodes, edges, pages: pages.map((x) => x.nom) };
    return this.settings.schemaPropagerEtiquettes === false ? brut : propagerEtiquettes(brut);
  }

  async validerCarte() {
    const schema = this.fichierSchemaActif();
    if (!schema) { new obsidian.Notice(tr('Ouvrez un schéma draw.io (.drawio.svg).')); return; }
    const g = await this.grapheSchema(schema);
    new RapportCarteModal(this.app, schema.basename, analyserCarte(g, this.vocabCartes(), {})).open();
  }

  /* ------------------------- Verrou d'édition --------------------------- */

  // Les notes portant « locked: true » deviennent non modifiables. Le verrou
  // est purement visuel (contenteditable) : le fichier reste accessible aux
  // outils, notamment à la synchronisation des schémas.
  installerVerrouLecture() {
    const appliquer = () => this.appliquerVerrouLecture();
    this.registerEvent(this.app.workspace.on('file-open', appliquer));
    this.registerEvent(this.app.workspace.on('active-leaf-change', appliquer));
    this.registerEvent(this.app.workspace.on('layout-change', appliquer));
    this.registerEvent(this.app.metadataCache.on('resolved', appliquer));
    this.app.workspace.onLayoutReady(appliquer);
  }

  appliquerVerrouLecture() {
    if (this.settings.verrouLecture === false) return;
    for (const leaf of this.app.workspace.getLeavesOfType('markdown')) {
      const vue = leaf ? leaf.view : null;
      if (!vue || !vue.file || !vue.contentEl) continue;
      const fm = (this.app.metadataCache.getFileCache(vue.file) || {}).frontmatter;
      const verrou = !!(fm && (fm.locked === true || fm['zotflow-locked'] === true));
      const zone = vue.contentEl.querySelector('.cm-content');
      if (zone) zone.setAttribute('contenteditable', verrou ? 'false' : 'true');
      vue.contentEl.toggleClass('zfa-verrouillee', verrou);
    }
  }

  // Note associée à un schéma : d'abord par la propriété « graphique »,
  // sinon par la référence (nom de note = préfixe du nom du schéma).
  noteDeSchema(file) {
    const base = file.basename.replace(/\.drawio$/i, '');
    for (const f of this.app.vault.getMarkdownFiles()) {
      const fm = (this.app.metadataCache.getFileCache(f) || {}).frontmatter;
      if (!fm || !fm.graphique) continue;
      const cible = String(fm.graphique).replace(/^\[\[|\]\]$/g, '').replace(/\|.*$/, '').trim();
      if (cible === base + '.drawio.svg' || cible === base || cible === file.path) return f;
    }
    // À défaut, par la référence : « FS007 - Contingence » -> note « FS007 ».
    // Les schémas peuvent vivre dans un sous-dossier (ex. « Graphiques ») et
    // les notes dans le dossier parent : on élargit donc la recherche, du plus
    // proche au plus lointain.
    const sep = base.match(/^(.*?)\s+-\s+/);
    const reference = (sep ? sep[1] : base).trim();
    if (!reference) return null;

    const dossierSchema = file.parent ? file.parent.path : '';
    const dossierParent = file.parent && file.parent.parent ? file.parent.parent.path : '';
    const homonymes = this.app.vault.getMarkdownFiles().filter((f) => f.basename === reference);
    if (!homonymes.length) return null;

    const dans = (d) => homonymes.find((f) => (f.parent ? f.parent.path : '') === d);
    return dans(dossierSchema) || dans(dossierParent) || homonymes[0];
  }

  // Recopie l'extrait lisible du schéma dans sa note. Renvoie true si écrit.
  async synchroniserSchema(file, silencieux) {
    if (!this.estSchemaDrawio(file)) return false;
    const note = this.noteDeSchema(file);
    if (!note) {
      if (!silencieux) new obsidian.Notice(tr('Aucune note associée à « ') + file.basename + ' ».');
      return false;
    }
    const graphe = await this.grapheSchema(file);
    const base = file.basename.replace(/\.drawio$/i, '');
    const sep = base.match(/^.*?\s+-\s+(.*)$/);
    const extrait = extraitSchema(graphe, sep ? sep[1].trim() : base);
    const actuel = await this.app.vault.read(note);
    const nouveau = injecterExtrait(actuel, extrait);
    if (nouveau === actuel) return false;
    await this.ecrire(note.path, nouveau, note);
    if (!silencieux) new obsidian.Notice(tr('Note « ') + note.basename + ' » synchronisée.');
    return true;
  }

  async synchroniserTousSchemas() {
    const schemas = this.app.vault.getFiles().filter((f) => this.estSchemaDrawio(f));
    if (!schemas.length) { new obsidian.Notice(tr('Aucun schéma draw.io trouvé.')); return; }
    const notice = new obsidian.Notice(tr('Synchronisation des schémas…'), 0);
    let majes = 0, sansNote = 0;
    try {
      for (const f of schemas) {
        if (!this.noteDeSchema(f)) { sansNote++; continue; }
        if (await this.synchroniserSchema(f, true)) majes++;
      }
    } finally { notice.hide(); }
    new obsidian.Notice(tr('Schémas : ') + majes + ' note(s) mise(s) à jour sur ' + schemas.length
      + (sansNote ? ', ' + sansNote + ' sans note associée.' : '.')
    );
  }

  // ── copie d'un schéma en image ──
  //  « Copy diagram as image », du greffon draw.io, dessine le SVG sur une
  //  toile (canvas) : Chromium interdit d'en relire une où l'on a dessiné un
  //  SVG à textes HTML, ce que sont ceux de draw.io, et la copie échoue
  //  toujours. Il effaçait aussi les fonds blancs. Ariane reprend ce geste
  //  (voir installerCopieDrawio) : le SVG est dessiné par Obsidian lui-même,
  //  comme il l'affiche, forcé au mode clair (les schémas déclarent aussi
  //  des couleurs sombres), sur fond blanc, à l'échelle réglée dans le
  //  greffon draw.io. L'image est contrôlée (taille, fond blanc opaque, mode
  //  clair) avant d'aller dans le presse-papiers.

  static get ECHELLE_IMAGE_SCHEMA() { return 4; }
  static get MARGE_IMAGE_SCHEMA() { return 4; } // en points du schéma, blanche

  // La taille déclarée d'un SVG ({ w, h } en points), ou null.
  static tailleSvg(texte) {
    const m = /<svg\b[^>]*>/i.exec(String(texte || ''));
    if (!m) return null;
    const lire = (a) => { const x = new RegExp('\\s' + a + '="([\\d.]+)(px)?"', 'i').exec(m[0]); return x ? Number(x[1]) : null; };
    const w = lire('width');
    const h = lire('height');
    return w && h ? { w, h } : null;
  }

  // Les pixels d'un PNG 8 bits non entrelacé : { largeur, hauteur, pixel(x, y)
  // → [r, v, b, a] }, ou null pour un format qu'on ne lit pas.
  static decoderPng(donnees) {
    const b = Buffer.from(donnees);
    if (b.length < 33 || b.readUInt32BE(0) !== 0x89504e47) return null;
    let i = 8, w = 0, h = 0, prof = 0, type = 0, entrelace = 0, palette = null, trns = null;
    const idat = [];
    while (i + 8 <= b.length) {
      const n = b.readUInt32BE(i);
      const t = b.toString('ascii', i + 4, i + 8);
      const d = b.subarray(i + 8, i + 8 + n);
      if (t === 'IHDR') { w = d.readUInt32BE(0); h = d.readUInt32BE(4); prof = d[8]; type = d[9]; entrelace = d[12]; }
      else if (t === 'PLTE') palette = d;
      else if (t === 'tRNS') trns = d;
      else if (t === 'IDAT') idat.push(d);
      else if (t === 'IEND') break;
      i += 12 + n;
    }
    const canaux = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 }[type];
    if (!w || !h || prof !== 8 || entrelace || !canaux || (type === 3 && !palette)) return null;
    const brut = require('zlib').inflateSync(Buffer.concat(idat));
    const ligne = w * canaux;
    if (brut.length < (ligne + 1) * h) return null;
    const px = Buffer.alloc(ligne * h);
    for (let y = 0; y < h; y++) {
      const f = brut[y * (ligne + 1)];
      const src = y * (ligne + 1) + 1;
      const o = y * ligne;
      for (let x = 0; x < ligne; x++) {
        const a = x >= canaux ? px[o + x - canaux] : 0;
        const bb = y ? px[o - ligne + x] : 0;
        const c = y && x >= canaux ? px[o - ligne + x - canaux] : 0;
        let v = brut[src + x];
        if (f === 1) v += a;
        else if (f === 2) v += bb;
        else if (f === 3) v += (a + bb) >> 1;
        else if (f === 4) {
          const p = a + bb - c;
          const pa = Math.abs(p - a), pb = Math.abs(p - bb), pc = Math.abs(p - c);
          v += pa <= pb && pa <= pc ? a : (pb <= pc ? bb : c);
        }
        px[o + x] = v & 255;
      }
    }
    const pixel = (x, y) => {
      const k = y * ligne + x * canaux;
      if (type === 0) return [px[k], px[k], px[k], 255];
      if (type === 4) return [px[k], px[k], px[k], px[k + 1]];
      if (type === 2) return [px[k], px[k + 1], px[k + 2], 255];
      if (type === 6) return [px[k], px[k + 1], px[k + 2], px[k + 3]];
      const j = px[k];
      return [palette[3 * j], palette[3 * j + 1], palette[3 * j + 2], trns && j < trns.length ? trns[j] : 255];
    };
    return { largeur: w, hauteur: h, alpha: type === 4 || type === 6 || (type === 3 && !!trns), pixel };
  }

  // Le contrôle d'un export : la taille attendue (schéma et marge à
  // l'échelle), aucun pixel transparent, une marge blanche tout autour.
  // Rend { ok, raison, largeur, hauteur }.
  static controleImageSchema(donnees, taille, echelle, marge) {
    let img = null;
    try { img = Ariane.decoderPng(donnees); } catch (e) { img = null; }
    if (!img) return { ok: false, raison: tr('image illisible') };
    const { largeur, hauteur } = img;
    if (taille) {
      const ew = (taille.w + 2 * (marge || 0)) * echelle;
      const eh = (taille.h + 2 * (marge || 0)) * echelle;
      const loin = (v, e) => Math.abs(v - e) > Math.max(12, e * 0.02);
      if (loin(largeur, ew) || loin(hauteur, eh)) {
        return { ok: false, largeur, hauteur, raison: tr('taille ') + largeur + ' × ' + hauteur + tr(', attendue ') + Math.round(ew) + ' × ' + Math.round(eh) };
      }
    }
    if (img.alpha) {
      for (let y = 0; y < hauteur; y++) {
        for (let x = 0; x < largeur; x++) {
          if (img.pixel(x, y)[3] < 255) return { ok: false, largeur, hauteur, raison: tr('fond transparent') };
        }
      }
    }
    // La marge : son bord extérieur doit être blanc, sur tout le tour.
    const blanc = (p) => p[0] >= 250 && p[1] >= 250 && p[2] >= 250;
    for (let x = 0; x < largeur; x++) {
      if (!blanc(img.pixel(x, 0)) || !blanc(img.pixel(x, hauteur - 1))) return { ok: false, largeur, hauteur, raison: tr('fond qui n’est pas blanc') };
    }
    for (let y = 0; y < hauteur; y++) {
      if (!blanc(img.pixel(0, y)) || !blanc(img.pixel(largeur - 1, y))) return { ok: false, largeur, hauteur, raison: tr('fond qui n’est pas blanc') };
    }
    // Le mode clair : un schéma est surtout du fond blanc. Un rendu passé
    // au mode sombre serait surtout noir.
    let blancs = 0, vus = 0;
    for (let y = 0; y < hauteur; y += 3) {
      for (let x = 0; x < largeur; x += 3) { vus += 1; if (blanc(img.pixel(x, y))) blancs += 1; }
    }
    if (vus && blancs / vus < 0.4) return { ok: false, largeur, hauteur, raison: tr('rendu sombre') };
    return { ok: true, largeur, hauteur, raison: '' };
  }

  // Le SVG en mode clair seulement : ses couleurs sombres (light-dark(),
  // règles « prefers-color-scheme: dark ») ne peuvent plus l'emporter.
  static svgEnClair(texte) {
    const t = String(texte || '')
      .replace(/color-scheme\s*:\s*light\s+dark/gi, 'color-scheme: light')
      .replace(/prefers-color-scheme\s*:\s*dark/gi, 'prefers-color-scheme: ariane-jamais');
    return t.replace(/(<svg\b[^>]*>)/i, '$1<style>:root, * { color-scheme: light !important; }</style>');
  }

  // La page qui montre le schéma (fichier `src`) à l'échelle, dans sa
  // marge blanche : une image, comme Obsidian l'affiche dans une note.
  static pageImageSchema(src, taille, echelle, marge) {
    const px = (v) => Math.round(v * echelle) + 'px';
    return '<!doctype html><html><head><meta charset="utf-8"><style>'
      + 'html, body { margin: 0; padding: 0; background: #ffffff; overflow: hidden; color-scheme: light; }'
      + 'img { display: block; position: absolute; left: ' + px(marge) + '; top: ' + px(marge) + '; width: ' + px(taille.w) + '; height: ' + px(taille.h) + '; }'
      + '</style></head><body><img src="' + src + '"></body></html>';
  }

  // Le PNG d'un schéma, dessiné par Obsidian lui-même : une fenêtre
  // invisible montre le SVG (en mode clair) à l'échelle, puis on la
  // photographie. Pas de toile (canvas) : Chromium interdit d'en relire une
  // où l'on a dessiné un SVG à textes HTML, ce que sont ceux de draw.io.
  // Rend un Uint8Array.
  async rendreImageSchema(texte, echelle, marge) {
    const taille = Ariane.tailleSvg(texte);
    if (!taille) throw new Error(tr('taille du schéma illisible'));
    const remote = window.electron && window.electron.remote;
    if (!remote || !remote.BrowserWindow) throw new Error(tr('rendu indisponible dans cette version d’Obsidian'));
    const fs = require('fs');
    const pathMod = require('path');
    const W = Math.round((taille.w + 2 * marge) * echelle);
    const H = Math.round((taille.h + 2 * marge) * echelle);
    const tmp = fs.mkdtempSync(pathMod.join(require('os').tmpdir(), 'ariane-schema-'));
    let fen = null;
    try {
      fs.writeFileSync(pathMod.join(tmp, 'schema.svg'), Ariane.svgEnClair(texte), 'utf8');
      fs.writeFileSync(pathMod.join(tmp, 'page.html'), Ariane.pageImageSchema('schema.svg', taille, echelle, marge), 'utf8');
      fen = new remote.BrowserWindow({
        show: false, width: W, height: H, useContentSize: true, enableLargerThanScreen: true, frame: false,
        webPreferences: { offscreen: true, nodeIntegration: false, contextIsolation: true, backgroundThrottling: false },
      });
      await fen.loadFile(pathMod.join(tmp, 'page.html'));
      const wc = fen.webContents;
      const largeurLue = await wc.executeJavaScript('new Promise((r) => { const i = document.images[0]; const fin = () => r(i.naturalWidth || 0); if (i.complete) fin(); else { i.onload = fin; i.onerror = () => r(0); } })');
      if (!largeurLue) throw new Error(tr('schéma illisible comme image'));
      // Deux images de l'écran, le temps que le dessin soit posé.
      await wc.executeJavaScript('new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(r, 150))))');
      let im = await wc.capturePage({ x: 0, y: 0, width: W, height: H });
      if (!im || im.isEmpty()) throw new Error(tr('rendu impossible'));
      const t = im.getSize();
      // Un écran Retina photographie au double : on revient à l'échelle voulue.
      if (t.width !== W || t.height !== H) im = im.resize({ width: W, height: H, quality: 'best' });
      return new Uint8Array(im.toPNG());
    } finally {
      try { if (fen && !fen.isDestroyed()) fen.destroy(); } catch (e) { /* déjà fermée */ }
      try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) { /* temporaire */ }
    }
  }

  // Copie le schéma en image dans le presse-papiers. Rend true si fait.
  async copierImageSchema(file) {
    if (!file || !/\.drawio\.svg$/i.test(file.path)) return false;
    const dw = this.app.plugins && this.app.plugins.plugins && this.app.plugins.plugins.drawio;
    const reglee = Number(dw && dw.settings && dw.settings.scaleCopyDiagramAsImage);
    const echelle = reglee > 0 && reglee <= 8 ? reglee : Ariane.ECHELLE_IMAGE_SCHEMA;
    const marge = Ariane.MARGE_IMAGE_SCHEMA;
    try {
      const texte = await this.app.vault.read(file);
      const png = await this.rendreImageSchema(texte, echelle, marge);
      const ctl = Ariane.controleImageSchema(png, Ariane.tailleSvg(texte), echelle, marge);
      if (!ctl.ok) throw new Error(ctl.raison);
      const { clipboard, nativeImage } = require('electron');
      // À l'échelle de l'écran : collé dans Word ou PowerPoint, le schéma
      // garde sa taille, avec quatre fois plus de points.
      clipboard.writeImage(nativeImage.createFromBuffer(Buffer.from(png), { scaleFactor: echelle }));
      new obsidian.Notice(tr('Schéma copié en image (') + ctl.largeur + ' × ' + ctl.hauteur + tr(', fond blanc).'));
      return true;
    } catch (e) {
      console.error('[Ariane] copie du schéma en image :', e);
      new obsidian.Notice(tr('Copie du schéma impossible : ') + ((e && e.message) || e), 10000);
      return false;
    }
  }

  // Le geste « Copy diagram as image » du greffon draw.io passe par Ariane.
  // Rien n'est modifié dans ses fichiers : sa méthode est remplacée en
  // mémoire, et rendue à la fermeture d'Ariane. Refait avant chaque menu,
  // pour suivre un greffon rechargé. Le réglage « drawioCopieAriane » (onglet
  // Greffons liés) le coupe : le greffon retrouve alors sa méthode.
  installerCopieDrawio() {
    this.app.workspace.onLayoutReady(() => this.appliquerCopieDrawio());
    this.registerEvent(this.app.workspace.on('file-menu', (_m, f) => {
      if (f && /\.drawio\.svg$/i.test(f.path || '')) this.appliquerCopieDrawio();
    }));
    this.register(() => this._rendreCopieDrawio());
  }

  _rendreCopieDrawio() {
    for (const r of (this._copieDrawioRendue || [])) r();
    this._copieDrawioRendue = [];
  }

  appliquerCopieDrawio() {
    if (this.settings && this.settings.drawioCopieAriane === false) { this._rendreCopieDrawio(); return; }
    const g = this;
    try {
      const dw = this.app.plugins && this.app.plugins.plugins && this.app.plugins.plugins.drawio;
      const utils = dw && dw.initter && dw.initter.utils;
      const proto = utils && Object.getPrototypeOf(utils);
      if (!proto || typeof proto.copySvgAsPng !== 'function' || proto.copySvgAsPng.__ariane) return;
      const origine = proto.copySvgAsPng;
      const remplacant = function (file) { return g.copierImageSchema(file); };
      remplacant.__ariane = true;
      proto.copySvgAsPng = remplacant;
      (this._copieDrawioRendue || (this._copieDrawioRendue = [])).push(() => {
        if (proto.copySvgAsPng === remplacant) proto.copySvgAsPng = origine;
      });
    } catch (e) { /* greffon draw.io absent ou changé : son geste reste le sien */ }
  }

  // Agrège toutes les cartes du coffre en un graphe unique.
  async indexerCartes() {
    const vocab = this.vocabCartes();
    const noeuds = new Map();  // texte -> { texte, type, cartes:Set }
    const liens = [];
    for (const f of this.app.vault.getFiles()) {
      if (!this.estSchemaDrawio(f)) continue;
      const data = await this.grapheSchema(f);
      const a = analyserCarte(data, vocab, { blocs: {} });
      const parId = {};
      for (const b of a.blocs) {
        parId[b.id] = b.texte;
        if (!b.texte) continue;
        if (!noeuds.has(b.texte)) noeuds.set(b.texte, { texte: b.texte, type: b.type, cartes: new Set() });
        const n = noeuds.get(b.texte);
        n.cartes.add(f.basename);
        if (!n.type && b.type) n.type = b.type;
      }
      for (const l of a.liens) {
        if (!l.deTexte || !l.versTexte) continue;
        liens.push({ de: l.deTexte, vers: l.versTexte, etiquette: l.etiquette, relation: l.relation, carte: f.basename });
      }
    }
    return { noeuds: [...noeuds.values()], liens };
  }

  async interrogerGraphe() {
    const notice = new obsidian.Notice(tr('Indexation des cartes…'), 0);
    let g;
    try { g = await this.indexerCartes(); } finally { notice.hide(); }
    if (!g.noeuds.length) { new obsidian.Notice(tr('Aucun schéma draw.io trouvé (.drawio.svg).')); return; }
    const choix = g.noeuds
      .sort((a, b) => a.texte.localeCompare(b.texte))
      .map((n) => ({ nom: n.texte + (n.cartes.size > 1 ? '  (' + n.cartes.size + ' cartes)' : ''), valeur: n.texte }));
    new ChoixListeModal(this.app, 'Concept (' + g.noeuds.length + ')', choix, (c) => {
      const sortants = g.liens.filter((l) => l.de === c.valeur);
      const entrants = g.liens.filter((l) => l.vers === c.valeur);
      new VoisinageModal(this.app, c.valeur, sortants, entrants, this).open();
    }).open();
  }

  //#endregion Ariane · schémas draw.io
};
