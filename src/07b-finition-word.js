
// ── finition du .docx produit par pandoc ─────────────────────────────────────
//  Portage en JavaScript de pandoc/finition.py (étape 4 de la refonte de
//  l'export Word, spec du 2026-11-28) : plus besoin de Python sur la machine.
//  Fonction pour fonction, dans le même ordre ; une suite de tests a comparé
//  les deux versions sur les mêmes documents avant le retrait du Python.
//
//  Pandoc reprend les styles du modèle, mais il écrit sa propre section : les
//  en-têtes du modèle restent dans le fichier mal référencés. Il écrase aussi
//  les préférences Zotero du modèle, si bien que Word ne reconnaît plus un
//  « document Zotero » et refuse d'actualiser. La finition répare ces points
//  en retouchant le document produit, jamais en le regénérant, ce qui
//  détruirait les champs Zotero. Elle remplit aussi les gabarits du modèle
//  (tableau des propriétés, encadré), applique les styles de rôle, habille les
//  tableaux et rattache les fils de commentaires.
//
//  On travaille sur le texte du XML plutôt que sur un arbre : un analyseur
//  réécrirait les espaces de noms qu'il croit inutiles, ce qui casse
//  l'attribut mc:Ignorable des en-têtes de Word.
//
//  Tout tient dans l'objet FinitionWord : les fragments partagent une seule
//  portée, et des noms aussi communs qu'« elements » ou « echapper » y
//  entreraient en collision.

const FinitionWord = (() => {
  // ── archive zip (le .docx) ──
  //  Lecture et écriture minimales : entrées stockées ou compressées
  //  (deflate), sans zip64. Les pièces sont tenues en Buffer, dans l'ordre de
  //  l'archive ; une pièce ajoutée va à la fin.

  let TABLE_CRC = null;
  function crc32(buf) {
    if (!TABLE_CRC) {
      TABLE_CRC = new Uint32Array(256);
      for (let n = 0; n < 256; n++) {
        let c = n;
        for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
        TABLE_CRC[n] = c >>> 0;
      }
    }
    let c = 0xffffffff;
    for (let i = 0; i < buf.length; i++) c = TABLE_CRC[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  }

  // Les entrées d'une archive : [{ nom, donnees (Buffer), methode }].
  function lireZip(octets) {
    const zlib = require('zlib');
    const b = Buffer.isBuffer(octets) ? octets : Buffer.from(octets);
    let eocd = -1;
    for (let i = b.length - 22; i >= Math.max(0, b.length - 22 - 65535); i--) {
      if (b.readUInt32LE(i) === 0x06054b50) { eocd = i; break; }
    }
    if (eocd < 0) throw new Error('archive zip illisible');
    const nb = b.readUInt16LE(eocd + 10);
    let p = b.readUInt32LE(eocd + 16);
    const out = [];
    for (let k = 0; k < nb; k++) {
      if (b.readUInt32LE(p) !== 0x02014b50) throw new Error('répertoire zip endommagé');
      const methode = b.readUInt16LE(p + 10);
      const taille = b.readUInt32LE(p + 20);
      const lNom = b.readUInt16LE(p + 28), lExtra = b.readUInt16LE(p + 30), lCom = b.readUInt16LE(p + 32);
      const local = b.readUInt32LE(p + 42);
      const nom = b.toString('utf8', p + 46, p + 46 + lNom);
      const debut = local + 30 + b.readUInt16LE(local + 26) + b.readUInt16LE(local + 28);
      const brut = b.subarray(debut, debut + taille);
      const donnees = methode === 8 ? zlib.inflateRawSync(brut) : Buffer.from(brut);
      out.push({ nom, donnees, methode });
      p += 46 + lNom + lExtra + lCom;
    }
    return out;
  }

  // Une archive depuis [{ nom, donnees, methode }] (deflate par défaut).
  function ecrireZip(entrees) {
    const zlib = require('zlib');
    const locaux = [], centraux = [];
    let decalage = 0;
    const d = new Date();
    const heure = (d.getHours() << 11) | (d.getMinutes() << 5) | Math.floor(d.getSeconds() / 2);
    const jour = ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();
    for (const e of entrees) {
      const nom = Buffer.from(e.nom, 'utf8');
      const donnees = Buffer.isBuffer(e.donnees) ? e.donnees : Buffer.from(String(e.donnees), 'utf8');
      const methode = e.methode === 0 ? 0 : 8;
      const comp = methode === 8 ? zlib.deflateRawSync(donnees) : donnees;
      const crc = crc32(donnees);
      const l = Buffer.alloc(30);
      l.writeUInt32LE(0x04034b50, 0); l.writeUInt16LE(20, 4); l.writeUInt16LE(0x0800, 6); l.writeUInt16LE(methode, 8);
      l.writeUInt16LE(heure, 10); l.writeUInt16LE(jour, 12); l.writeUInt32LE(crc, 14);
      l.writeUInt32LE(comp.length, 18); l.writeUInt32LE(donnees.length, 22); l.writeUInt16LE(nom.length, 26);
      const c = Buffer.alloc(46);
      c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(20, 4); c.writeUInt16LE(20, 6); c.writeUInt16LE(0x0800, 8);
      c.writeUInt16LE(methode, 10); c.writeUInt16LE(heure, 12); c.writeUInt16LE(jour, 14); c.writeUInt32LE(crc, 16);
      c.writeUInt32LE(comp.length, 20); c.writeUInt32LE(donnees.length, 24); c.writeUInt16LE(nom.length, 28);
      c.writeUInt32LE(decalage, 42);
      locaux.push(l, nom, comp);
      centraux.push(c, nom);
      decalage += 30 + nom.length + comp.length;
    }
    const rep = Buffer.concat(centraux);
    const fin = Buffer.alloc(22);
    fin.writeUInt32LE(0x06054b50, 0); fin.writeUInt16LE(entrees.length, 8); fin.writeUInt16LE(entrees.length, 10);
    fin.writeUInt32LE(rep.length, 12); fin.writeUInt32LE(decalage, 16);
    return Buffer.concat(locaux.concat([rep, fin]));
  }

  // Les pièces d'un .docx : { nom → Buffer }, et l'ordre de l'archive.
  function lirePieces(chemin) {
    const entrees = lireZip(require('fs').readFileSync(chemin));
    const pieces = new Map();
    const methodes = new Map();
    for (const e of entrees) { pieces.set(e.nom, e.donnees); methodes.set(e.nom, e.methode); }
    return { pieces, methodes };
  }
  function ecrirePieces(chemin, pieces, methodes) {
    const entrees = [...pieces.entries()].map(([nom, donnees]) => ({ nom, donnees,
      methode: methodes && methodes.has(nom) ? methodes.get(nom) : 8 }));
    require('fs').writeFileSync(chemin, ecrireZip(entrees));
  }
  const texte = (pieces, nom) => (pieces.has(nom) ? pieces.get(nom).toString('utf8') : '');
  const poser = (pieces, nom, xml) => pieces.set(nom, Buffer.from(xml, 'utf8'));
  // Une pièce d'un .docx, sans garder les autres (le modèle).
  function pieceDe(chemin, nom) {
    for (const e of lireZip(require('fs').readFileSync(chemin))) if (e.nom === nom) return e.donnees.toString('utf8');
    return null;
  }
  const existe = (chemin) => !!chemin && require('fs').existsSync(chemin);

  // ── petits outils XML ──

  // Remplace la première occurrence de `a` par `b`, sans interpréter `b`
  // (String.replace lirait « $& » ou « $1 » dans une valeur de propriété).
  function remplacerPremier(s, a, b) {
    const i = s.indexOf(a);
    return i < 0 ? s : s.slice(0, i) + b + s.slice(i + a.length);
  }
  const remplacerTout = (s, a, b) => s.split(a).join(b);
  const echapRe = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

  // La première correspondance de `re` (globale) à partir de `i`, finissant
  // au plus à `fin` : l'équivalent de re.search(xml, i, fin), sans recopier
  // le texte. `regard` : le motif finit par un regard en avant, qui doit
  // lui aussi tomber avant `fin`.
  function chercher(re, xml, i, fin, regard) {
    re.lastIndex = i;
    const m = re.exec(xml);
    if (!m) return null;
    const bout = m.index + m[0].length;
    return bout > fin || (regard && bout >= fin) ? null : m;
  }

  // Les couples [début, fin] des éléments « nom » du premier niveau rencontré
  // à partir de « depart ». Les éléments de même nom imbriqués dans l'un
  // d'eux ne sont pas rendus.
  function elements(xml, nom, depart, fin) {
    const borne = fin == null ? xml.length : fin;
    const ouvre = new RegExp('<' + echapRe(nom) + '(?=[\\s/>])', 'g');
    const ferme = new RegExp('</' + echapRe(nom) + '>', 'g');
    const trouves = [];
    let i = depart || 0;
    for (;;) {
      const m = chercher(ouvre, xml, i, borne, true);
      if (!m) return trouves;
      const j = xml.indexOf('>', m.index + m[0].length);
      if (j < 0) return trouves;
      if (xml[j - 1] === '/') { trouves.push([m.index, j + 1]); i = j + 1; continue; }
      let profondeur = 1, k = j + 1;
      while (profondeur) {
        const a = chercher(ouvre, xml, k, borne, true);
        const b = chercher(ferme, xml, k, borne);
        if (!b) return trouves;
        if (a && a.index < b.index) {
          const ja = xml.indexOf('>', a.index + a[0].length);
          if (xml[ja - 1] !== '/') profondeur += 1;
          k = ja + 1;
        } else {
          profondeur -= 1;
          k = b.index + b[0].length;
        }
      }
      trouves.push([m.index, k]);
      i = k;
    }
  }

  const echapper = (t) => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const desechapper = (t) => String(t).replace(/&lt;/g, '<').replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');

  // <w:t[^>]*> attraperait aussi <w:tcPr> et <w:tab/> : la balise de texte
  // s'écrit <w:t> ou <w:t suivi d'une espace.
  const BALISE_TEXTE = '<w:t(?:\\s[^>]*)?>';

  // Texte visible d'un fragment : le contenu des <w:t>, rien d'autre.
  function texteDe(xml) {
    const re = new RegExp(BALISE_TEXTE + '([\\s\\S]*?)</w:t>', 'g');
    let t = '', m;
    while ((m = re.exec(xml))) t += m[1];
    return desechapper(t);
  }

  const sansAccents = (t) => String(t).normalize('NFD').replace(/\p{Mn}/gu, '');
  // « Réf. » et « ref » se rejoignent : minuscules, sans accent ni ponctuation.
  const normaliser = (t) => sansAccents(t).toLowerCase().replace(/[^a-z0-9]+/g, '');

  // ── styles ──

  // { nom en minuscules ou id : styleId }.
  function stylesDuXml(xml) {
    const table = Object.create(null);
    const re = /<w:style\b[^>]*?w:styleId="([^"]+)"[^>]*?>([\s\S]*?)<\/w:style>/g;
    let m;
    while ((m = re.exec(xml))) {
      const sid = m[1], corps = m[2];
      const nm = /<w:name\s+w:val="([^"]*)"/.exec(corps);
      if (nm) {
        const nom = nm[1].trim().toLowerCase();
        table[nom] = sid;
        const c = nom.split(' ').join('');
        if (!(c in table)) table[c] = sid;
      }
      const l = sid.toLowerCase();
      if (!(l in table)) table[l] = sid;
    }
    return table;
  }
  const stylesDu = (pieces) => stylesDuXml(texte(pieces, 'word/styles.xml'));

  // Word attend un styleId, jamais le nom affiché du style. Le modèle français
  // range « Corps de texte » sous le nom anglais « Body Text » : seul
  // l'identifiant porte le libellé français, sans espaces (« Corpsdetexte »).
  function identifiant(table, voulu, defaut) {
    if (!voulu) return defaut || '';
    const v = String(voulu).trim().toLowerCase();
    return table[v] || table[v.split(' ').join('')] || defaut || voulu;
  }

  // L'identifiant du style `nom` s'il est dans le modèle, sinon ''.
  function styleDuModele(table, nom) {
    const v = String(nom || '').trim().toLowerCase();
    return v ? (table[v] || table[v.split(' ').join('')] || '') : '';
  }

  // Les styles que pandoc invente, par rôle d'Ariane (réglage exportRoles).
  const ROLES_PANDOC = {
    BodyText: 'corps', FirstParagraph: 'corps', Compact: 'corps',
    Heading1: 'titre1', Heading2: 'titre2', Heading3: 'titre3', Heading4: 'titre4',
    BlockText: 'citation',
  };

  function correspondancesDesRoles(roles) {
    const out = {};
    for (const [pandoc, role] of Object.entries(ROLES_PANDOC)) {
      const v = String(((roles || {})[role]) || '').trim();
      if (v) out[pandoc] = v;
    }
    return out;
  }

  // Remplace les styles inventés par pandoc par ceux du modèle.
  function remapperStyles(doc, table, correspondances) {
    const conv = {};
    for (const [depuis, vers] of Object.entries(correspondances || {})) {
      const cible = identifiant(table, vers);
      if (cible) conv[depuis] = cible;
    }
    if (!Object.keys(conv).length) return [doc, 0];
    let n = 0;
    const r = doc.replace(/<w:pStyle w:val="([^"]+)"\s*\/>/g, (m, a) => {
      if (Object.prototype.hasOwnProperty.call(conv, a)) { n += 1; return '<w:pStyle w:val="' + conv[a] + '"/>'; }
      return m;
    });
    return [r, n];
  }

  // ── styles des rôles absents du modèle ──
  //  Un style que le modèle n'a pas, pandoc le crée nu (hérité du corps de
  //  texte) ou pas du tout (styles de tableau, de cases) : on y met la
  //  définition fournie par Ariane (DEFINITIONS_STYLES), dans le document
  //  produit seulement. Un style que le modèle définit n'est jamais touché.

  const compacter = (nom) => String(nom || '').replace(/\s+/g, '');

  // Les noms (et formes compactées) des styles du modèle, en minuscules.
  function nomsDuModele(modele) {
    if (!existe(modele)) return new Set();
    return new Set(Object.keys(stylesDuXml(pieceDe(modele, 'word/styles.xml') || '')));
  }

  function definitionStyle(d, sid, base) {
    return '<w:style w:type="' + (d.type || 'paragraph') + '" w:customStyle="1" w:styleId="' + sid
      + '"><w:name w:val="' + echapper(d.nom) + '"/>' + (base ? '<w:basedOn w:val="' + base + '"/>' : '')
      + '<w:qFormat/>' + (d.corps || '') + '</w:style>';
  }

  // Installe dans le document les styles de rôle que le modèle n'a pas. Rend
  // le nombre de styles installés.
  function installerStyles(pieces, nomsModele, definitions) {
    let xml = texte(pieces, 'word/styles.xml');
    if (!xml || !definitions || !definitions.length) return 0;
    let n = 0;
    for (const d of definitions) {
      const nom = String(d.nom || '').trim();
      if (!nom) continue;
      const cle = nom.toLowerCase();
      if (nomsModele.has(cle) || nomsModele.has(cle.split(' ').join(''))) continue;
      const table = stylesDuXml(xml);
      const sid = table[cle] || compacter(nom);
      const base = table[String(d.base || '').toLowerCase()] || '';
      const neuf = definitionStyle(Object.assign({}, d, { nom }), sid, base);
      const ancien = new RegExp('<w:style\\b[^>]*w:styleId="' + echapRe(sid) + '"[^>]*>[\\s\\S]*?</w:style>').exec(xml);
      xml = ancien ? xml.slice(0, ancien.index) + neuf + xml.slice(ancien.index + ancien[0].length)
        : remplacerPremier(xml, '</w:styles>', neuf + '</w:styles>');
      n += 1;
    }
    poser(pieces, 'word/styles.xml', xml);
    return n;
  }

  // ── préférences Zotero ──
  //  Le module Zotero de Word ne reconnaît un document que s'il y trouve ses
  //  préférences, rangées dans docProps/custom.xml sous ZOTERO_PREF_1, _2, …
  //  Pandoc ne les écrit pas pour le .docx : on recopie celles du modèle, en
  //  renouvelant seulement l'identifiant de session.

  const TAILLE_TRANCHE = 255; // découpe retenue par Zotero, relevée dans le modèle
  const FMTID = '{D5CDD505-2E9C-101B-9397-08002B2CF9AE}';

  function prefsDuModele(modele) {
    if (!existe(modele)) return '';
    let xml;
    try { xml = pieceDe(modele, 'docProps/custom.xml'); } catch (e) { return ''; }
    if (!xml) return '';
    const tranches = [...xml.matchAll(/name="ZOTERO_PREF_(\d+)"[^>]*>\s*<vt:lpwstr>([\s\S]*?)<\/vt:lpwstr>/g)]
      .map((m) => [Number(m[1]), m[2]]);
    if (!tranches.length) return '';
    tranches.sort((a, b) => a[0] - b[0]);
    return desechapper(tranches.map((t) => t[1]).join(''));
  }

  // Chaque document porte sa propre session : deux documents ouverts sous le
  // même identifiant se confondraient du point de vue de Zotero.
  function sessionNeuve(data) {
    const signes = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
    let jeton = '';
    for (let i = 0; i < 8; i++) jeton += signes[Math.floor(Math.random() * signes.length)];
    return data.replace(/(<session id=")[^"]*(")/, (m, a, b) => a + jeton + b);
  }

  // Inscrit les préférences dans docProps/custom.xml, en tranches de 255
  // caractères, avec des pid uniques et consécutifs.
  function injecterPrefsZotero(pieces, data) {
    if (!data) return 0;
    let xml = texte(pieces, 'docProps/custom.xml');
    if (!xml.trim()) {
      xml = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\r\n'
        + '<Properties xmlns="http://schemas.openxmlformats.org/officeDocument'
        + '/2006/custom-properties" xmlns:vt="http://schemas.openxmlformats.org'
        + '/officeDocument/2006/docPropsVTypes"></Properties>';
    }
    // Les propriétés Zotero déjà présentes, y compris la propriété vide
    // « zotero » que pandoc laisse derrière lui, avant de poser les nôtres.
    xml = xml.replace(/<property\b[^>]*name="(?:ZOTERO_PREF_\d+|zotero)"[^>]*>[\s\S]*?<\/property>/g, '');
    const pids = [...xml.matchAll(/\bpid="(\d+)"/g)].map((m) => Number(m[1]));
    let pid = pids.length ? Math.max(...pids) + 1 : 2;
    const points = Array.from(data); // par caractère, non par moitié de paire UTF-16
    const tranches = [];
    for (let i = 0; i < points.length; i += TAILLE_TRANCHE) tranches.push(points.slice(i, i + TAILLE_TRANCHE).join(''));
    const ajouts = tranches.map((t, k) => '<property fmtid="' + FMTID + '" pid="' + (pid + k) + '" name="ZOTERO_PREF_' + (k + 1)
      + '"><vt:lpwstr>' + echapper(t) + '</vt:lpwstr></property>');
    pid += tranches.length;
    poser(pieces, 'docProps/custom.xml', remplacerPremier(xml, '</Properties>', ajouts.join('') + '</Properties>'));
    return tranches.length;
  }

  // ── la section du modèle ──
  //  Pandoc écrit sa propre section : on y rétablit exactement les références
  //  d'en-têtes et de pieds du modèle, sans rien inventer.

  // { rId : nom de fichier } pour les en-têtes et les pieds.
  function ciblesDesRelations(rels) {
    const out = {};
    for (const m of String(rels).matchAll(/<Relationship Id="([^"]+)"[^>]*Target="((?:header|footer)\d+\.xml)"/g)) out[m[1]] = m[2];
    return out;
  }

  // [[genre, type, fichier]] tels que le modèle les pose, et son titlePg.
  function sectionDuModele(modele) {
    if (!existe(modele)) return [[], false];
    let doc, rels;
    try { doc = pieceDe(modele, 'word/document.xml'); rels = pieceDe(modele, 'word/_rels/document.xml.rels'); } catch (e) { return [[], false]; }
    if (doc == null || rels == null) return [[], false];
    const cibles = ciblesDesRelations(rels);
    const sect = /<w:sectPr\b[\s\S]*?<\/w:sectPr>/.exec(doc);
    if (!sect) return [[], false];
    const bloc = sect[0];
    const refs = [];
    for (const m of bloc.matchAll(/<w:(header|footer)Reference\b([^>]*)\/>/g)) {
      const typ = /w:type="([^"]+)"/.exec(m[2]);
      const rid = /r:id="([^"]+)"/.exec(m[2]);
      if (typ && rid && rid[1] in cibles) refs.push([m[1], typ[1], cibles[rid[1]]]);
    }
    return [refs, bloc.includes('<w:titlePg/>')];
  }

  // Rétablit dans la section de pandoc les références du modèle.
  function rattacherEntetes(doc, rels, refsModele, titlepg) {
    if (!refsModele.length) return [doc, []];
    const parFichier = {};
    for (const [k, v] of Object.entries(ciblesDesRelations(rels))) parFichier[v] = k;
    const refs = [], resume = [];
    for (const [genre, typ, fichier] of refsModele) {
      const rid = parFichier[fichier];
      if (!rid) continue;
      refs.push('<w:' + genre + 'Reference w:type="' + typ + '" r:id="' + rid + '"/>');
      resume.push(typ + '=' + fichier);
    }
    const r = doc.replace(/<w:sectPr\b[\s\S]*?<\/w:sectPr>/g, (bloc0) => {
      // Les références de pandoc effacées avant d'inscrire celles du modèle :
      // les compléter au cas par cas produisait des doublons.
      let bloc = bloc0.replace(/<w:(?:header|footer)Reference\b[^>]*\/>/g, '');
      bloc = bloc.replace(/<w:titlePg\s*\/>/g, '');
      bloc = bloc.replace(/(<w:sectPr\b[^>]*>)/, (m) => m + refs.join(''));
      if (titlepg) bloc = remplacerTout(bloc, '</w:sectPr>', '<w:titlePg/></w:sectPr>');
      return bloc;
    });
    return [r, resume];
  }

  // ── les jetons du modèle ──
  //  Partout où le modèle attend une donnée, il porte un jeton entre doubles
  //  accolades ; la finition le remplace, sans rien connaître de la mise en
  //  page.
  //    {{titre}} {{dossier}} {{date}} {{date:long}} {{réf}}
  //    {{propriété:clé}}       une propriété nommée de l'en-tête de la note
  //    {{propriétés.nom}}      dans un rang répétable : le nom de la propriété
  //    {{propriétés.valeur}}   dans le même rang : sa valeur
  //  Un rang qui porte {{propriétés.…}} est cloné autant de fois qu'il reste
  //  de propriétés, et disparaît s'il n'en reste aucune. Un jeton inconnu
  //  s'efface, jamais en silence. Une cellule ou un paragraphe portant un
  //  champ Word n'est jamais touché.

  const JETON = /\{\{\s*([^{}]+?)\s*\}\}/g;
  const PREFIXE_REPETE = 'proprietes.';
  const PREFIXE_ENCADRE = 'encadre.';
  const PREFIXE_NOMME = 'propriete:';
  // <w:p> ne s'imbrique jamais : une expression paresseuse suffit à les isoler.
  const RE_PARAGRAPHE = /<w:p(?:\s[^>]*)?\/>|<w:p(?:\s[^>]*)?>[\s\S]*?<\/w:p>/g;

  // « Réf. » et « ref », « Propriétés.nom » et « proprietes.nom » se
  // rejoignent : sans accent, en minuscules, sans espaces.
  const cleJeton = (t) => sansAccents(t).toLowerCase().replace(/\s+/g, '');

  // Les jetons d'un fragment, lus sur son TEXTE et non sur son XML : Word
  // scinde un jeton saisi en plusieurs runs.
  function clesDuFragment(xml) {
    const s = new Set();
    for (const m of texteDe(xml).matchAll(JETON)) s.add(cleJeton(m[1]));
    return s;
  }

  const celluleAChamp = (f) => f.includes('fldChar') || f.includes('<w:fldSimple') || f.includes('<w:sdt>');

  // Met « texte » dans le fragment, cellule ou paragraphe, sans toucher à sa
  // mise en forme : le premier run porteur de texte garde ses rPr, les
  // suivants s'effacent.
  function remplacerTexte(fragment, t) {
    const reTexte = new RegExp(BALISE_TEXTE);
    const porteurs = elements(fragment, 'w:r')
      .filter(([a, b]) => reTexte.test(fragment.slice(a, b)) && !fragment.slice(a, b).includes('instrText'));
    if (porteurs.length) {
      const [a, b] = porteurs[0];
      const rpr = /<w:rPr>[\s\S]*?<\/w:rPr>/.exec(fragment.slice(a, b));
      const neuf = '<w:r>' + (rpr ? rpr[0] : '') + '<w:t xml:space="preserve">' + echapper(t) + '</w:t></w:r>';
      let sortie = fragment;
      for (const [c, d] of porteurs.slice(1).reverse()) sortie = sortie.slice(0, c) + sortie.slice(d);
      return sortie.slice(0, a) + neuf + sortie.slice(b);
    }
    const finPr = fragment.indexOf('</w:pPr>');
    let pos;
    if (finPr !== -1) pos = finPr + '</w:pPr>'.length;
    else {
      const i = fragment.indexOf('>');
      if (i < 0) throw new Error('fragment sans balise');
      pos = i + 1;
    }
    return fragment.slice(0, pos) + '<w:r><w:t xml:space="preserve">' + echapper(t) + '</w:t></w:r>' + fragment.slice(pos);
  }

  // Les éléments « nom » à toute profondeur, imbrications comprises.
  function tousLesElements(xml, nom) {
    const trouves = [];
    const descendre = (a, b) => {
      for (const [x, y] of elements(xml, nom, a, b)) { trouves.push([x, y]); descendre(x + 1, y); }
    };
    descendre(0, xml.length);
    return trouves;
  }

  // Remplace les jetons dans chaque paragraphe. Rend [xml, nombre posé].
  // `inconnus` reçoit les jetons effacés faute d'être reconnus.
  function substituerParagraphes(xml, valeurs, effacerInconnus, inconnus) {
    const effacer = effacerInconnus !== false;
    let poses = 0;
    const r = xml.replace(RE_PARAGRAPHE, (para) => {
      if (!para.includes('{{') || celluleAChamp(para)) return para;
      const t = texteDe(para);
      if (!t.includes('{{')) return para;
      let touche = false;
      const neuf = t.replace(JETON, (j, k) => {
        const cle = cleJeton(k);
        if (Object.prototype.hasOwnProperty.call(valeurs, cle)) { touche = true; poses += 1; return valeurs[cle]; }
        if (effacer) { touche = true; if (inconnus) inconnus.add(cle); return ''; }
        return j;
      });
      return touche ? remplacerTexte(para, neuf) : para;
    });
    return [r, poses];
  }

  // Un fragment recopié n'emporte ni signets (leurs identifiants entreraient
  // en conflit avec ceux de pandoc) ni identifiants de révision.
  const nettoyerClone = (xml) => xml.replace(/<w:bookmark(?:Start|End)\b[^>]*\/>/g, '')
    .replace(/\sw14:(?:paraId|textId)="[^"]*"/g, '');

  // Clone le rang portant {{propriétés.…}}, une fois par propriété.
  function repeterRangs(xml, proprietes) {
    let cibles = tousLesElements(xml, 'w:tr')
      .filter(([a, b]) => [...clesDuFragment(xml.slice(a, b))].some((c) => c.startsWith(PREFIXE_REPETE)));
    if (!cibles.length) return [xml, 0];
    // Un rang extérieur contient les rangs du tableau qu'il abrite : on ne
    // garde que les plus intérieurs, seuls à répéter.
    cibles = cibles.filter(([a, b]) => !cibles.some(([c, d]) => (c !== a || d !== b) && a <= c && d <= b));
    let poses = 0;
    for (const [a, b] of cibles.slice().sort((x, y) => (y[0] - x[0]) || (y[1] - x[1]))) {
      const gabarit = nettoyerClone(xml.slice(a, b));
      const clones = [];
      for (const [nom, valeur] of proprietes) {
        clones.push(substituerParagraphes(gabarit,
          { [PREFIXE_REPETE + 'nom']: String(nom), [PREFIXE_REPETE + 'valeur']: String(valeur) }, false)[0]);
        poses += 1;
      }
      xml = xml.slice(0, a) + clones.join('') + xml.slice(b);
    }
    return [xml, poses];
  }

  // Répète les rangs, puis substitue les jetons. Rend [xml, rangs, jetons].
  function remplirGabarit(xml, valeurs, proprietes, inconnus) {
    const [x1, rangs] = repeterRangs(xml, proprietes);
    const [x2, jetons] = substituerParagraphes(x1, valeurs, true, inconnus);
    return [x2, rangs, jetons];
  }

  // Ce que chaque jeton consomme dans l'en-tête de la note : si le modèle
  // porte {{date}}, la propriété « date » ne revient pas dans les rangs.
  const CONSOMME = {
    titre: ['titre', 'aliases'], dossier: ['type'], date: ['date'], 'date:long': ['date'], ref: ['ref', 'reference'],
  };

  // Les jetons réellement posés : ceux des en-têtes et des pieds, et ceux du
  // seul tableau des propriétés.
  function jetonsDuModele(modele, gabarits) {
    if (!existe(modele)) return new Set();
    const morceaux = Object.values(gabarits || {}).filter(Boolean).map((g) => g.tbl);
    try {
      for (const e of lireZip(require('fs').readFileSync(modele))) {
        if (/^word\/(?:header|footer)\d+\.xml$/.test(e.nom)) morceaux.push(e.donnees.toString('utf8'));
      }
    } catch (e) { return new Set(); }
    const poses = new Set();
    for (const x of morceaux) for (const c of clesDuFragment(x)) poses.add(c);
    return poses;
  }

  // Retire des rangs répétés les propriétés que le modèle place déjà.
  function filtrerProprietes(proprietes, jetons) {
    const prises = new Set();
    for (const j of jetons) {
      for (const c of (CONSOMME[j] || [])) prises.add(normaliser(c));
      if (j.startsWith('propriete:')) prises.add(normaliser(j.split(':').slice(1).join(':')));
    }
    return proprietes.filter(([e]) => !prises.has(normaliser(e)));
  }

  const VOCABULAIRE = new Set(['titre', 'dossier', 'date', 'date:long', 'ref',
    'proprietes.nom', 'proprietes.valeur', 'encadre.titre', 'encadre.contenu']);
  const jetonConnu = (c) => VOCABULAIRE.has(c) || c.startsWith(PREFIXE_NOMME);

  // ── gabarits du modèle ──
  //  Balisés (un contrôle de contenu étiqueté « ariane:proprietes » ou
  //  « ariane:encadre » enveloppe le tableau), sinon reconnus aux jetons
  //  qu'ils portent.

  const GENRES_GABARIT = { proprietes: 'Ariane : tableau des propriétés', encadre: 'Ariane : encadré' };

  function corpsDuModele(modele) {
    if (!existe(modele)) return [null, -1];
    let doc;
    try { doc = pieceDe(modele, 'word/document.xml'); } catch (e) { return [null, -1]; }
    if (doc == null) return [null, -1];
    return [doc, doc.indexOf('<w:body>')];
  }

  function tableauxBalises(doc, corps) {
    const out = {};
    for (const [a, b] of elements(doc, 'w:sdt', corps)) {
      const frag = doc.slice(a, b);
      const i = frag.indexOf('<w:sdtContent>');
      const tete = i >= 0 ? frag.slice(0, i) : frag;
      const m = /<w:tag w:val="ariane:(\w+)"\s*\/>/.exec(tete);
      if (!m || !(m[1] in GENRES_GABARIT) || m[1] in out) continue;
      const tbls = elements(doc, 'w:tbl', a, b);
      if (tbls.length) out[m[1]] = tbls[0];
    }
    return out;
  }

  function tableauxParJetons(doc, corps) {
    const out = {};
    for (const [a, b] of elements(doc, 'w:tbl', corps)) {
      const cles = [...clesDuFragment(doc.slice(a, b))];
      if (!cles.length) continue;
      const genre = cles.some((c) => c.startsWith(PREFIXE_ENCADRE)) ? 'encadre' : 'proprietes';
      if (!(genre in out)) out[genre] = [a, b];
    }
    return out;
  }

  // Les gabarits du modèle : balisés d'abord, sinon reconnus à leurs jetons.
  // Chaque gabarit emporte le paragraphe qui le suit : sans lui, deux
  // tableaux voisins se colleraient dans Word.
  function gabaritsDuModele(modele) {
    const vide = { proprietes: null, encadre: null };
    const [doc, corps] = corpsDuModele(modele);
    if (doc == null || corps === -1) return vide;
    const balises = tableauxBalises(doc, corps);
    const jetons = tableauxParJetons(doc, corps);
    for (const genre of Object.keys(vide)) {
      const pos = balises[genre] || jetons[genre];
      if (!pos) continue;
      const [a, b] = pos;
      const tbl = nettoyerClone(doc.slice(a, b));
      const suivants = elements(doc, 'w:p', b);
      const para = suivants.length ? nettoyerClone(doc.slice(suivants[0][0], suivants[0][1])) : '';
      vide[genre] = { tbl, para, balise: genre in balises,
        numids: [...new Set([...tbl.matchAll(/<w:numId w:val="(\d+)"/g)].map((m) => m[1]))].sort() };
    }
    return vide;
  }

  // { genre : 'balise' | 'jetons' | 'absent' }.
  function etatGabarits(modele) {
    const [doc, corps] = corpsDuModele(modele);
    const out = {};
    if (doc == null || corps === -1) { for (const g of Object.keys(GENRES_GABARIT)) out[g] = 'absent'; return out; }
    const balises = tableauxBalises(doc, corps);
    const jetons = tableauxParJetons(doc, corps);
    for (const g of Object.keys(GENRES_GABARIT)) out[g] = g in balises ? 'balise' : g in jetons ? 'jetons' : 'absent';
    return out;
  }

  // Enveloppe d'un contrôle de contenu étiqueté chaque gabarit reconnu à ses
  // jetons et pas encore balisé (la copie de sauvegarde est faite avant
  // l'appel). Rend le nombre de gabarits balisés.
  function baliserModele(modele) {
    let [doc, corps] = corpsDuModele(modele);
    if (doc == null || corps === -1) return 0;
    const balises = tableauxBalises(doc, corps);
    const aFaire = Object.entries(tableauxParJetons(doc, corps)).filter(([g]) => !(g in balises))
      .sort((x, y) => (y[1][0] - x[1][0]) || (y[1][1] - x[1][1]));
    for (const [genre, [a, b]] of aFaire) {
      const ident = 1e8 + Math.floor(Math.random() * (2147483647 - 1e8));
      const sdt = '<w:sdt><w:sdtPr><w:alias w:val="' + echapper(GENRES_GABARIT[genre]) + '"/><w:tag w:val="ariane:' + genre
        + '"/><w:id w:val="' + ident + '"/></w:sdtPr><w:sdtContent>';
      doc = doc.slice(0, a) + sdt + doc.slice(a, b) + '</w:sdtContent></w:sdt>' + doc.slice(b);
    }
    if (aFaire.length) {
      const fautes = malForme(doc);
      if (fautes) throw new Error('XML mal formé après balisage : ' + fautes);
      const { pieces, methodes } = lirePieces(modele);
      poser(pieces, 'word/document.xml', doc);
      const tmp = modele + '.tmp';
      ecrirePieces(tmp, pieces, methodes);
      require('fs').renameSync(tmp, modele);
    }
    return aFaire.length;
  }

  // Ce que le modèle porte, et ce qui cloche : [constats, anomalies].
  function controlerModele(modele) {
    const constats = [], anomalies = [];
    if (!existe(modele)) return [constats, ['modèle introuvable : ' + (modele || '(aucun)')]];
    let entetes = {};
    try {
      for (const e of lireZip(require('fs').readFileSync(modele))) {
        if (/^word\/(?:header|footer)\d+\.xml$/.test(e.nom)) entetes[e.nom] = e.donnees.toString('utf8');
      }
    } catch (e) { return [constats, ['modèle illisible (archive endommagée)']]; }
    const gabarits = gabaritsDuModele(modele);
    for (const [genre, libelle] of [['proprietes', 'tableau des propriétés'], ['encadre', "gabarit d'encadré"]]) {
      if (gabarits[genre]) constats.push(libelle + ' : trouvé, jetons ' + [...clesDuFragment(gabarits[genre].tbl)].sort().join(', '));
      else anomalies.push(libelle + ' : ABSENT du corps du modèle');
    }
    for (const nom of Object.keys(entetes).sort()) {
      const cles = [...clesDuFragment(entetes[nom])].sort();
      if (cles.length) constats.push(nom.split('/').pop() + ' : jetons ' + cles.join(', '));
    }
    const toutes = new Set();
    for (const g of Object.values(gabarits)) if (g) for (const c of clesDuFragment(g.tbl)) toutes.add(c);
    for (const x of Object.values(entetes)) for (const c of clesDuFragment(x)) toutes.add(c);
    const inconnus = [...toutes].filter((c) => !jetonConnu(c)).sort();
    if (inconnus.length) anomalies.push('jetons non reconnus, qui seront effacés : ' + inconnus.map((c) => '{{' + c + '}}').join(', '));
    if (!prefsDuModele(modele)) anomalies.push("préférences Zotero (ZOTERO_PREF) absentes du modèle : Word refusera d'actualiser les citations");
    const [refs] = sectionDuModele(modele);
    if (!refs.length) anomalies.push("aucune référence d'en-tête dans la section du modèle");
    else constats.push('section : ' + refs.map(([, t, f]) => t + '=' + f).join(', '));
    return [constats, anomalies];
  }

  // ── mises en avant Obsidian ──
  //  Un encadré « > [!info] » devient, dans le markdown, deux blocs bornés par
  //  des marques ; ici, on les enferme dans le gabarit d'encadré du modèle. Le
  //  contenu est DÉPLACÉ tel quel, jamais reconstruit.

  const MARQUE_DEBUT = '⟦ariane:encadre⟧';
  const MARQUE_FIN = '⟦/ariane:encadre⟧';

  function paragrapheDuJeton(xml, cle) {
    for (const [a, b] of tousLesElements(xml, 'w:p')) if (clesDuFragment(xml.slice(a, b)).has(cle)) return [a, b];
    return null;
  }
  const retirerParagrapheDuJeton = (xml, cle) => {
    const ou = paragrapheDuJeton(xml, cle);
    return ou ? xml.slice(0, ou[0]) + xml.slice(ou[1]) : xml;
  };
  const remplacerParagrapheDuJeton = (xml, cle, fragment) => {
    const ou = paragrapheDuJeton(xml, cle);
    return ou ? xml.slice(0, ou[0]) + fragment + xml.slice(ou[1]) : xml;
  };

  function encadrerMisesEnAvant(doc, gabarit) {
    const ouverture = doc.indexOf('<w:body>');
    if (ouverture < 0) return [doc, 0];
    const debut = ouverture + '<w:body>'.length;
    const fin = doc.includes('</w:body>') ? doc.lastIndexOf('</w:body>') : doc.length;
    const blocs = [];
    let ouvert = null;
    for (const [a, b] of elements(doc, 'w:p', debut, fin)) {
      const t = texteDe(doc.slice(a, b));
      if (t.includes(MARQUE_DEBUT)) ouvert = [a, b, t.split(MARQUE_DEBUT).slice(1).join(MARQUE_DEBUT).trim()];
      else if (t.includes(MARQUE_FIN) && ouvert) { blocs.push([ouvert[0], ouvert[1], a, b, ouvert[2]]); ouvert = null; }
    }
    if (!blocs.length) return [doc, 0];
    let poses = 0;
    for (const [d0, d1, f0, f1, titre] of blocs.slice().reverse()) {
      const contenu = doc.slice(d1, f0);
      if (!gabarit) {
        // Sans gabarit d'encadré : les marques retirées, le titre gardé.
        const entete = titre ? remplacerTexte(doc.slice(d0, d1), titre) : '';
        doc = doc.slice(0, d0) + entete + contenu + doc.slice(f1);
        continue;
      }
      let cadre = gabarit.tbl;
      if (titre) cadre = substituerParagraphes(cadre, { [PREFIXE_ENCADRE + 'titre']: titre }, false)[0];
      else cadre = retirerParagrapheDuJeton(cadre, PREFIXE_ENCADRE + 'titre');
      cadre = remplacerParagrapheDuJeton(cadre, PREFIXE_ENCADRE + 'contenu', contenu);
      doc = doc.slice(0, d0) + cadre + gabarit.para + doc.slice(f1);
      poses += 1;
    }
    return [doc, poses];
  }

  // Le tableau des propriétés, en tête du corps, gabarit rempli.
  function insererEnteteSecondaire(doc, gabarit, valeurs, proprietes, inconnus) {
    if (!gabarit) return [doc, 0, 0];
    const [tbl, rangs, jetons] = remplirGabarit(gabarit.tbl, valeurs, proprietes, inconnus);
    const i = doc.indexOf('<w:body>');
    if (i < 0) return [doc, 0, 0];
    const j = i + '<w:body>'.length;
    return [doc.slice(0, j) + tbl + gabarit.para + doc.slice(j), rangs, jetons];
  }

  // La numérotation automatique du titre « Propriétés du document » tient à
  // un numId du modèle ; pandoc écrit sa propre numbering.xml et le perd. On
  // recopie les définitions manquantes, en évitant les identifiants pris.
  function fusionnerNumerotation(pieces, modele, numids) {
    if (!numids.length || !existe(modele) || !pieces.has('word/numbering.xml')) return 0;
    let source;
    try { source = pieceDe(modele, 'word/numbering.xml'); } catch (e) { return 0; }
    if (source == null) return 0;
    let cible = texte(pieces, 'word/numbering.xml');
    const presents = new Set([...cible.matchAll(/<w:num w:numId="(\d+)"/g)].map((m) => m[1]));
    const abstraitsPris = new Set([...cible.matchAll(/<w:abstractNum w:abstractNumId="(\d+)"/g)].map((m) => m[1]));
    const ajoutsAbstraits = [], ajoutsNums = [];
    for (const nid of numids) {
      if (presents.has(nid)) continue;
      const mn = new RegExp('<w:num w:numId="' + nid + '"[^>]*>[\\s\\S]*?</w:num>').exec(source);
      if (!mn) continue;
      let blocNum = mn[0];
      const ma = /<w:abstractNumId w:val="(\d+)"/.exec(blocNum);
      if (!ma) continue;
      let aid = ma[1];
      const mabs = new RegExp('<w:abstractNum w:abstractNumId="' + aid + '"[^>]*>[\\s\\S]*?</w:abstractNum>').exec(source);
      if (!mabs) continue;
      let blocAbs = mabs[0];
      if (abstraitsPris.has(aid)) {
        const neuf = String(Math.max(...[...abstraitsPris].map(Number)) + 1);
        blocAbs = remplacerPremier(blocAbs, 'w:abstractNumId="' + aid + '"', 'w:abstractNumId="' + neuf + '"');
        blocNum = remplacerPremier(blocNum, '<w:abstractNumId w:val="' + aid + '"/>', '<w:abstractNumId w:val="' + neuf + '"/>');
        aid = neuf;
      }
      abstraitsPris.add(aid);
      ajoutsAbstraits.push(blocAbs);
      ajoutsNums.push(blocNum);
    }
    if (!ajoutsNums.length) return 0;
    // Le schéma veut tous les <w:abstractNum> avant les <w:num>.
    const m = /<w:num\b/.exec(cible);
    cible = m ? cible.slice(0, m.index) + ajoutsAbstraits.join('') + cible.slice(m.index)
      : remplacerPremier(cible, '</w:numbering>', ajoutsAbstraits.join('') + '</w:numbering>');
    cible = remplacerPremier(cible, '</w:numbering>', ajoutsNums.join('') + '</w:numbering>');
    poser(pieces, 'word/numbering.xml', cible);
    return ajoutsNums.length;
  }

  // ── champs Zotero : entités doublement échappées, et bibliographie ──
  //  Le filtre Lua rend les préfixes de citation en HTML : « & » y devient
  //  « &amp;amp; » une fois échappé pour le XML. Zotero ne décode pas ces
  //  entités ; on les ramène à leur caractère, dans les seules instructions
  //  de champ Zotero et dans leur texte d'attente.

  const ENTITES_DOUBLES = [['&amp;amp;', '&amp;'], ['&amp;lt;', '&lt;'], ['&amp;gt;', '&gt;'],
    ['&amp;quot;', '&quot;'], ['&amp;apos;', '&apos;'], ['&amp;#39;', '&apos;']];

  function desechapperChampsZotero(doc) {
    let n = 0;
    const redresser = (bloc) => {
      for (const [double, simple] of ENTITES_DOUBLES) {
        if (bloc.includes(double)) { n += bloc.split(double).length - 1; bloc = remplacerTout(bloc, double, simple); }
      }
      return bloc;
    };
    doc = doc.replace(/<w:instrText[^>]*>[\s\S]*?<\/w:instrText>/g, (b) => (b.includes('ZOTERO_') ? redresser(b) : b));
    doc = doc.replace(/<w:t(?:\s[^>]*)?>[\s\S]*?<\/w:t>/g, (b) => (b.includes('Do Zotero Refresh') ? redresser(b) : b));
    return [doc, n];
  }

  // Le champ de bibliographie de Zotero, à la fin du corps : sans lui, Zotero
  // ne sait pas où écrire la bibliographie.
  function poserBibliographie(doc, style) {
    if (doc.includes('ZOTERO_BIBL')) return [doc, false];
    const m = /<w:sectPr\b/.exec(doc);
    if (!m) return [doc, false];
    const champ = '<w:p><w:pPr><w:pStyle w:val="' + style + '"/></w:pPr>'
      + '<w:r><w:fldChar w:fldCharType="begin"/></w:r>'
      + '<w:r><w:instrText xml:space="preserve"> ADDIN ZOTERO_BIBL '
      + '{"uncited":[],"omitted":[],"custom":[]} CSL_BIBLIOGRAPHY '
      + '</w:instrText></w:r>'
      + '<w:r><w:fldChar w:fldCharType="separate"/></w:r>'
      + '<w:r><w:t xml:space="preserve">' + echapper('<Bibliographie : Actualiser dans Zotero>') + '</w:t></w:r>'
      + '<w:r><w:fldChar w:fldCharType="end"/></w:r></w:p>';
    return [doc.slice(0, m.index) + champ + doc.slice(m.index), true];
  }

  // ── tableaux : style, filets et styles de cellule ──

  const bordures = () => '<w:tblBorders>' + ['top', 'left', 'bottom', 'right', 'insideH', 'insideV']
    .map((c) => '<w:' + c + ' w:val="single" w:sz="4" w:space="0" w:color="000000"/>').join('') + '</w:tblBorders>';

  // Ordre imposé des enfants de <w:tblPr> : <w:tblBorders> vient avant ceux-ci.
  const APRES_BORDURES = ['shd', 'tblLayout', 'tblCellMar', 'tblLook', 'tblCaption', 'tblDescription'];

  function poserBordures(t) {
    if (!t.includes('<w:tblPr>')) return remplacerPremier(t, '<w:tbl>', '<w:tbl><w:tblPr>' + bordures() + '</w:tblPr>');
    const debut = t.indexOf('<w:tblPr>');
    const fin = t.indexOf('</w:tblPr>', debut);
    const ppr = t.slice(debut, fin);
    const m = new RegExp('<w:(?:' + APRES_BORDURES.join('|') + ')\\b').exec(ppr);
    const i = debut + (m ? m.index : ppr.length);
    return t.slice(0, i) + bordures() + t.slice(i);
  }

  // Les tableaux de la note prennent le style de tableau du rôle, s'il est
  // dans le document (le modèle, ou installé par Ariane) : ses bordures et son
  // alignement font foi. Sans lui, la grille du modèle, bordures noires.
  function habillerTableaux(doc, styleEntete, styleCellule, styleTableau, connus, stylePropre) {
    return doc.replace(/<w:tbl>[\s\S]*?<\/w:tbl>/g, (t0) => {
      let t = t0.replace(/<w:tblStyle w:val="([^"]+)"\s*\/>/g, (m, v) => '<w:tblStyle w:val="'
        + (stylePropre ? styleTableau : (connus.has(v) ? v : styleTableau)) + '"/>');
      if (stylePropre) {
        if (!t.includes('<w:tblStyle ')) {
          t = t.includes('<w:tblPr>')
            ? remplacerPremier(t, '<w:tblPr>', '<w:tblPr><w:tblStyle w:val="' + styleTableau + '"/>')
            : remplacerPremier(t, '<w:tbl>', '<w:tbl><w:tblPr><w:tblStyle w:val="' + styleTableau + '"/></w:tblPr>');
        }
      } else if (!t.includes('<w:tblBorders>')) {
        t = poserBordures(t);
      }
      const rangs = [...t.matchAll(/<w:tr\b[\s\S]*?<\/w:tr>/g)].map((m) => m[0]);
      rangs.forEach((rang, i) => {
        const style = i === 0 ? styleEntete : styleCellule;
        let neuf = rang.replace(/<w:pStyle w:val="[^"]*"\s*\/>/g, () => '<w:pStyle w:val="' + style + '"/>');
        // Un paragraphe sans style n'en reçoit un que s'il n'en avait pas.
        neuf = neuf.replace(/<w:p>(?!<w:pPr)/g, () => '<w:p><w:pPr><w:pStyle w:val="' + style + '"/></w:pPr>');
        t = remplacerPremier(t, rang, neuf);
      });
      return t;
    });
  }

  // ── bonne forme du XML ──
  //  Un XML mal formé ne se voit qu'à l'ouverture dans Word : on le voit ici.
  //  Contrôle des balises ouvrantes et fermantes, assez pour une retouche
  //  maladroite. Rend '' ou la première faute.
  function malForme(xml) {
    const pile = [];
    const re = /<!--[\s\S]*?-->|<!\[CDATA\[[\s\S]*?\]\]>|<\?[\s\S]*?\?>|<!DOCTYPE[^>]*>|<(\/?)([\w:.-]+)((?:\s+[^\s=>/]+\s*=\s*(?:"[^"]*"|'[^']*'))*)\s*(\/?)>|</g;
    let m;
    while ((m = re.exec(xml))) {
      if (m[0] === '<') return 'balise illisible à ' + m.index;
      if (!m[2]) continue;
      if (m[1]) {
        const haut = pile.pop();
        if (haut !== m[2]) return 'fermeture </' + m[2] + '> pour <' + (haut || '(rien)') + '>';
      } else if (!m[4]) pile.push(m[2]);
    }
    return pile.length ? 'élément non fermé : <' + pile[pile.length - 1] + '>' : '';
  }
  function verifierXml(pieces, noms) {
    for (const nom of noms) {
      if (!pieces.has(nom)) continue;
      const f = malForme(texte(pieces, nom));
      if (f) throw new Error(nom + ' : ' + f);
    }
  }

  // ── fils de commentaires ──
  //  Pandoc écrit chaque commentaire à part. Word tient le rattachement d'une
  //  réponse et la résolution dans commentsExtended.xml, qui désigne chaque
  //  commentaire par l'identifiant (w14:paraId) de son dernier paragraphe.

  const NS_W14 = 'http://schemas.microsoft.com/office/word/2010/wordml';
  const NS_W15 = 'http://schemas.microsoft.com/office/word/2012/wordml';
  const NS_MC = 'http://schemas.openxmlformats.org/markup-compatibility/2006';
  const TYPE_CX = 'http://schemas.microsoft.com/office/2011/relationships/commentsExtended';
  const CONTENU_CX = 'application/vnd.openxmlformats-officedocument.wordprocessingml.commentsExtended+xml';

  // Déclare l'espace « prefixe » sur la balise racine et le range parmi ceux
  // qu'un lecteur ancien peut ignorer.
  function ignorerEspace(racine, prefixe, uri) {
    if (!racine.includes('xmlns:' + prefixe + '=')) racine = racine.slice(0, -1) + ' xmlns:' + prefixe + '="' + uri + '">';
    if (!racine.includes('xmlns:mc=')) racine = racine.slice(0, -1) + ' xmlns:mc="' + NS_MC + '">';
    const m = /mc:Ignorable="([^"]*)"/.exec(racine);
    if (!m) return racine.slice(0, -1) + ' mc:Ignorable="' + prefixe + '">';
    if (m[1].split(/\s+/).includes(prefixe)) return racine;
    const debut = m.index + 'mc:Ignorable="'.length;
    return racine.slice(0, debut) + m[1] + ' ' + prefixe + racine.slice(debut + m[1].length);
  }

  // fils : [{ id, parent, fait }]. Rend le nombre de commentaires rattachés à
  // un fil ou marqués résolus.
  function enfilerCommentaires(pieces, fils) {
    const nom = 'word/comments.xml';
    if (!pieces.has(nom)) return 0;
    let xml = texte(pieces, nom);
    const parId = {};
    for (const f of fils) parId[String(f.id)] = f;
    const pris = new Set([...xml.matchAll(/w14:paraId="([0-9A-Fa-f]{8})"/g)].map((m) => m[1]));
    const para = new Map();
    const nouveau = () => {
      for (;;) {
        const v = (1 + Math.floor(Math.random() * 0x7FFFFFFE)).toString(16).toUpperCase().padStart(8, '0');
        if (!pris.has(v)) { pris.add(v); return v; }
      }
    };
    const morceaux = [];
    let i = 0;
    for (const [debut, fin] of elements(xml, 'w:comment')) {
      const bloc = xml.slice(debut, fin);
      const tete = /^<w:comment\b[^>]*>/.exec(bloc)[0];
      const cid = /w:id="([^"]*)"/.exec(tete);
      const ps = [...bloc.matchAll(/<w:p(?=[\s>/])/g)].map((m) => m.index);
      if (!cid || !ps.length) continue;
      const p = debut + ps[ps.length - 1] + '<w:p'.length;
      const existant = /^[^>]*w14:paraId="([0-9A-Fa-f]{8})"/.exec(xml.slice(p));
      if (existant) { para.set(cid[1], existant[1]); continue; }
      para.set(cid[1], nouveau());
      morceaux.push(xml.slice(i, p), ' w14:paraId="' + para.get(cid[1]) + '" w14:textId="77777777"');
      i = p;
    }
    morceaux.push(xml.slice(i));
    xml = morceaux.join('');
    const racine = /<w:comments\b[^>]*>/.exec(xml);
    xml = xml.slice(0, racine.index) + ignorerEspace(racine[0], 'w14', NS_W14) + xml.slice(racine.index + racine[0].length);
    poser(pieces, nom, xml);
    const lignes = [];
    let touches = 0;
    for (const [cid, pid] of para) {
      const f = parId[cid] || {};
      const parent = f.parent != null ? para.get(String(f.parent)) : null;
      const fait = f.fait ? '1' : '0';
      if (parent || fait === '1') touches += 1;
      lignes.push('<w15:commentEx w15:paraId="' + pid + '"' + (parent ? ' w15:paraIdParent="' + parent + '"' : '') + ' w15:done="' + fait + '"/>');
    }
    poser(pieces, 'word/commentsExtended.xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
      + '<w15:commentsEx xmlns:w15="' + NS_W15 + '" xmlns:mc="' + NS_MC + '" mc:Ignorable="w15">' + lignes.join('') + '</w15:commentsEx>');
    const relsNom = 'word/_rels/document.xml.rels';
    let rels = texte(pieces, relsNom);
    if (rels && !rels.includes(TYPE_CX)) {
      rels = remplacerTout(rels, '</Relationships>', '<Relationship Id="rIdArianeCx" Type="' + TYPE_CX + '" Target="commentsExtended.xml"/></Relationships>');
      poser(pieces, relsNom, rels);
    }
    let types = texte(pieces, '[Content_Types].xml');
    if (types && !types.includes('/word/commentsExtended.xml')) {
      types = remplacerTout(types, '</Types>', '<Override PartName="/word/commentsExtended.xml" ContentType="' + CONTENU_CX + '"/></Types>');
      poser(pieces, '[Content_Types].xml', types);
    }
    return touches;
  }

  // ── les commandes ──

  // Rattache réponses et résolutions des commentaires d'un .docx.
  function fils(chemin, donnees) {
    const { pieces, methodes } = lirePieces(chemin);
    const n = enfilerCommentaires(pieces, donnees || []);
    verifierXml(pieces, ['word/comments.xml', 'word/commentsExtended.xml', 'word/_rels/document.xml.rels', '[Content_Types].xml']);
    ecrirePieces(chemin, pieces, methodes);
    return n;
  }

  // Les noms des styles du modèle, triés (ce que montre « Voir les styles »).
  function nomsStyles(modele) {
    const xml = pieceDe(modele, 'word/styles.xml') || '';
    const noms = new Set();
    for (const m of xml.matchAll(/<w:style\b[^>]*?w:styleId="[^"]+"[^>]*?>([\s\S]*?)<\/w:style>/g)) {
      const nm = /<w:name\s+w:val="([^"]*)"/.exec(m[1]);
      if (nm) noms.add(nm[1]);
    }
    return [...noms].sort();
  }

  // Écrit dans le modèle les styles de rôle qu'il n'a pas (la copie de
  // sauvegarde est faite avant l'appel). Rend leur nombre.
  function ajouterStylesAuModele(modele, definitions) {
    const { pieces, methodes } = lirePieces(modele);
    const n = installerStyles(pieces, nomsDuModele(modele), definitions || []);
    if (n) {
      verifierXml(pieces, ['word/styles.xml']);
      const tmp = modele + '.tmp';
      ecrirePieces(tmp, pieces, methodes);
      require('fs').renameSync(tmp, modele);
    }
    return n;
  }

  // La finition d'un .docx produit par pandoc. `ordres` : { modele, valeurs,
  // proprietes, roles, definitions, bibliographie }. Rend { resume, alertes }.
  // Le document n'est réécrit qu'une fois tout réussi.
  function finir(chemin, ordres) {
    const o = ordres || {};
    const modele = o.modele || '';
    const valeurs = {};
    for (const [c, v] of Object.entries(o.valeurs || {})) valeurs[cleJeton(c)] = String(v);
    let proprietes = (o.proprietes || []).map(([e, v]) => [String(e), String(v)]);
    const roles = o.roles || {};
    const inconnus = new Set();
    const { pieces, methodes } = lirePieces(chemin);
    if (!pieces.has('word/document.xml')) throw new Error('document.xml introuvable');
    let doc = texte(pieces, 'word/document.xml');
    const rels = texte(pieces, 'word/_rels/document.xml.rels');
    const zoteroAvant = doc.split('ZOTERO_ITEM').length - 1;

    // Les styles de rôle que le modèle n'a pas, avant de lire la table des
    // styles : le tableau et ses cases les trouvent ainsi.
    const installes = installerStyles(pieces, nomsDuModele(modele), o.definitions || []);
    const table = stylesDu(pieces);
    const [refsModele, titlepg] = sectionDuModele(modele);
    let resume;
    [doc, resume] = rattacherEntetes(doc, rels, refsModele, titlepg);
    // Figures et tableaux : numérotés par le filtre pandoc/ariane.lua.
    const figures = doc.split('SEQ Figure').length - 1;
    const tableaux = doc.split('SEQ Tableau').length - 1;
    let remappes;
    [doc, remappes] = remapperStyles(doc, table, correspondancesDesRoles(roles));
    const stTableau = styleDuModele(table, roles.tableau || '');
    doc = habillerTableaux(doc,
      styleDuModele(table, roles.enteteTableau || '') || identifiant(table, 'Titre de tableau', 'Titredetableau'),
      styleDuModele(table, roles.caseTableau || '') || identifiant(table, 'Champ de tableau', 'Champdetableau'),
      stTableau || identifiant(table, 'Table Grid', 'Grilledutableau'),
      new Set(Object.values(table)), !!stTableau);

    // Les gabarits du modèle. L'en-tête secondaire vient APRÈS l'habillage des
    // tableaux : il porte ses propres styles.
    const gabarits = gabaritsDuModele(modele);
    const encadresVus = doc.includes(MARQUE_DEBUT);
    let encadres;
    [doc, encadres] = encadrerMisesEnAvant(doc, gabarits.encadre);
    // Le modèle décide : une propriété qu'il place déjà par un jeton nommé ne
    // revient pas dans les rangs répétés.
    proprietes = filtrerProprietes(proprietes, jetonsDuModele(modele, gabarits));
    let rangs, jetonsCorps;
    [doc, rangs, jetonsCorps] = insererEnteteSecondaire(doc, gabarits.proprietes, valeurs, proprietes, inconnus);
    const numids = [...new Set(Object.values(gabarits).filter(Boolean).flatMap((g) => g.numids))].sort();
    const numeros = fusionnerNumerotation(pieces, modele, numids);
    let entites;
    [doc, entites] = desechapperChampsZotero(doc);
    let biblio = false;
    if (o.bibliographie !== false) [doc, biblio] = poserBibliographie(doc, identifiant(table, 'Références bib', 'Rfrencesbib'));
    if (doc.split('ZOTERO_ITEM').length - 1 !== zoteroAvant) throw new Error('ANOMALIE : champs Zotero perdus');
    poser(pieces, 'word/document.xml', doc);

    // Préférences Zotero, sans lesquelles Word refuse d'actualiser.
    const data = prefsDuModele(modele);
    const tranches = injecterPrefsZotero(pieces, data ? sessionNeuve(data) : '');

    // Les en-têtes de Word : mêmes jetons, même moteur.
    let jetonsEntetes = 0;
    for (const nom of [...pieces.keys()].filter((n) => /^word\/header\d+\.xml$/.test(n)).sort()) {
      let xml = texte(pieces, nom);
      if (!xml.includes('{{')) continue;
      let n;
      [xml, , n] = remplirGabarit(xml, valeurs, proprietes, inconnus);
      jetonsEntetes += n;
      poser(pieces, nom, xml);
    }
    verifierXml(pieces, [...pieces.keys()].filter((n) => n.endsWith('.xml')));

    // Garde-fous : le modèle est retouché à la main, rien ne doit se dérégler
    // en silence.
    const alertes = controlerModele(modele)[1].slice();
    if (inconnus.size) alertes.push("jetons effacés faute d'être reconnus : " + [...inconnus].sort().map((c) => '{{' + c + '}}').join(', '));
    if (doc.includes('{{')) alertes.push('des accolades {{ subsistent dans le document produit');
    if (doc.includes(MARQUE_DEBUT) || doc.includes(MARQUE_FIN)) alertes.push("des marques d'encadré subsistent dans le document produit");
    if (!gabarits.encadre && encadresVus) {
      alertes.push("le document contient des mises en avant, mais le modèle n'a plus de gabarit d'encadré : elles restent en paragraphes simples");
    }
    ecrirePieces(chemin, pieces, methodes);
    const r = 'section : ' + (resume.join(', ') || '(aucune)') + ' | jetons : ' + jetonsEntetes + ' en-tête(s), ' + jetonsCorps
      + ' corps | rangs répétés : ' + rangs + ' | numérotations recopiées : ' + numeros + ' | préférences Zotero : ' + tranches
      + ' tranche(s) | styles remappés : ' + remappes + ' | entités redressées : ' + entites + ' | encadrés : ' + encadres
      + ' | figures : ' + figures + ' | tableaux : ' + tableaux + ' | styles installés : ' + installes
      + ' | bibliographie : ' + (biblio ? 'posée' : '(non)');
    return { resume: r, alertes };
  }

  return {
    finir, fils, controlerModele, etatGabarits, baliserModele, ajouterStylesAuModele, nomsStyles,
    // Pour les tests.
    _: { lireZip, ecrireZip, elements, texteDe, clesDuFragment, cleJeton, normaliser, remplacerTexte,
      substituerParagraphes, repeterRangs, installerStyles, stylesDuXml, styleDuModele, habillerTableaux,
      gabaritsDuModele, filtrerProprietes, enfilerCommentaires, malForme, lirePieces, ecrirePieces },
  };
})();

//#endregion 7 · Export Pandoc / Word
