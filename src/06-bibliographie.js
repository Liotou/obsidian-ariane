//#region 6 · Bibliographie
// ═══════════════════════════════════════════════════════════════════════════
//  6 · BIBLIOGRAPHIE
//  Marqueurs de bloc biblio, formatage d'une entrée, construction et
//  injection de la bibliographie, composition d'une citation.
// ═══════════════════════════════════════════════════════════════════════════

/* ------------------------ Citations repliables ---------------------------
 * Une citation a la forme « ([[CLE|Libellé]] ; [[CLE2|Libellé2]]) ». Repliée,
 * elle laisse une pastille portant le nombre de références.
 * ------------------------------------------------------------------------ */

// Un groupe entre parenthèses fait de liens internes séparés par « ; », ou
// par « , » : c'est ainsi qu'Ariane écrit plusieurs pages d'un même ouvrage
// (« [[A|Canonne, 2025, p. 47]], [[B|p. 48]] »). La parenthèse ne doit
// contenir aucune parenthèse imbriquée, ce qui écarte les incises ordinaires
// du texte.
const ZFA_RE_CITATION = /\((\s*\[\[[^[\]\n]+\]\](?:\s*[;,]\s*\[\[[^[\]\n]+\]\])*\s*)\)/g;

function citationsDuTexte(texte) {
  const out = [];
  // L'expression est réutilisée : la recompiler à chaque appel coûtait cher,
  // cette fonction étant appelée à chaque frappe et à chaque défilement.
  const re = ZFA_RE_CITATION;
  re.lastIndex = 0;
  let m;
  while ((m = re.exec(texte)) !== null) {
    const n = (m[1].match(/\[\[/g) || []).length;
    out.push({ index: m.index, longueur: m[0].length, nombre: n });
  }
  return out;
}

const ZFA_BIBLIO_DEBUT = '%% ariane:biblio %%';
const ZFA_BIBLIO_FIN = '%% /ariane:biblio %%';

// « Céline Kermisch » -> « Kermisch, C. » ; « Kermisch, Céline » aussi.
function auteurBiblio(nom) {
  const t = sansLien(String(nom || '')).trim();
  if (!t) return '';
  let famille, prenoms;
  if (t.includes(',')) {
    famille = t.split(',')[0].trim();
    prenoms = t.split(',').slice(1).join(' ').trim();
  } else {
    const parts = t.split(/\s+/).filter(Boolean);
    famille = parts.length > 1 ? parts[parts.length - 1] : t;
    prenoms = parts.slice(0, -1).join(' ');
  }
  const initiales = prenoms
    .split(/[\s-]+/).filter(Boolean)
    .map((x) => x.charAt(0).toUpperCase() + '.')
    .join(' ');
  return initiales ? famille + ', ' + initiales : famille;
}

function listeAuteursBiblio(creators) {
  const noms = (Array.isArray(creators) ? creators : (creators ? [creators] : []))
    .map(auteurBiblio).filter(Boolean);
  if (!noms.length) return '';
  if (noms.length === 1) return noms[0];
  return noms.slice(0, -1).join(', ') + ' & ' + noms[noms.length - 1];
}

// Une entrée de bibliographie à partir du frontmatter d'une note source.
function entreeBiblio(cle, fm, modele) {
  const val = (x) => String(x == null ? '' : x).replace(/^["']|["']$/g, '').trim();
  const annee = (val(fm.year) || val(fm.date)).match(/\d{4}/);
  const vars = {
    auteurs: listeAuteursBiblio(fm.creators),
    auteursComplets: (Array.isArray(fm.creators) ? fm.creators : (fm.creators ? [fm.creators] : []))
      .map((x) => sansLien(String(x)).trim()).filter(Boolean).join(', '),
    annee: annee ? annee[0] : '',
    titre: val(fm.title),
    publication: val(fm.publication),
    doi: val(fm.doi),
    url: val(fm.url),
    type: val(fm.itemType),
    cle: cle,
  };
  let out = appliquerModele(modele || '{{auteurs}} ({{annee}}). {{titre}}. *{{publication}}*.', vars);
  // Retire les fragments restés vides : « (). », « ** », doubles espaces…
  out = out
    .replace(/\*\s*\*/g, '')
    .replace(/\(\s*\)/g, '')
    .replace(/\s*\.\s*(?=\.)/g, '')
    .replace(/\s{2,}/g, ' ')
    .replace(/^[\s.,;]+/, '')
    .replace(/[\s,;]+$/, '')
    .trim();
  if (out && !/[.!?]$/.test(out)) out += '.';
  return out;
}

// Une entrée rendue par Zotero peut porter une numérotation de style (IEEE :
// « [1] », Vancouver : « 1. »). On la retire, et on neutralise les caractères
// qui casseraient un alias de lien.
function nettoyerEntreeBiblio(texte) {
  return String(texte == null ? '' : texte)
    .replace(/\s+/g, ' ')
    .replace(/^\s*(?:\[\d+\]|\(\d+\)|\d+\.)\s*/, '')
    .trim();
}

// Le renvoi vers la note source est ajouté APRÈS la référence, et non autour :
// dans un alias de lien, Obsidian ne rend pas le markdown, si bien que les
// italiques du style bibliographique resteraient des astérisques littérales.
function entreeCliquable(texte, cle, marqueur) {
  const t = String(texte == null ? '' : texte).replace(/\s+$/, '');
  if (!cle) return t;
  const m = String(marqueur == null || marqueur === '' ? '↗' : marqueur);
  return t + ' [[' + cle + '|' + m + ']]';
}

// Bloc complet : le filet et le titre d'abord, puis les marqueurs autour des
// seules entrées. Placés avant le titre, les marqueurs s'affichaient au bout
// de la section précédente (souvent « Journal »), comme s'ils lui
// appartenaient. Le filet n'a plus besoin d'une ligne vide après le
// marqueur : c'est le texte d'avant qui la fournit (injecterBibliographie).
function construireBibliographie(entrees, titre) {
  const out = ['---', '## ' + (titre || 'Bibliographie'), ZFA_BIBLIO_DEBUT];
  if (entrees.length) {
    for (const e of entrees) out.push('- ' + e);
  } else {
    out.push('*Aucune source citée.*');
  }
  out.push(ZFA_BIBLIO_FIN);
  return out.join('\n');
}

// Remplace le bloc s'il existe, sinon l'ajoute en fin de note. Le filet et
// le titre qui précèdent le marqueur (forme actuelle) sont repris dans le
// remplacement ; un bloc de l'ancienne forme (marqueur, filet, titre) est
// réécrit dans la nouvelle.
function injecterBibliographie(contenu, bloc) {
  const texte = String(contenu == null ? '' : contenu);
  let i = texte.indexOf(ZFA_BIBLIO_DEBUT);
  const j = texte.indexOf(ZFA_BIBLIO_FIN);
  if (i !== -1 && j !== -1 && j > i) {
    const tete = /(^|\n)---[ \t]*\n#{1,6}[ \t][^\n]*\n$/.exec(texte.slice(0, i));
    if (tete) i -= tete[0].length - tete[1].length;
    let avant = texte.slice(0, i);
    // Le filet doit suivre une ligne vide : collé à du texte, il en ferait un
    // titre souligné (syntaxe setext).
    if (avant && !/\n\n$/.test(avant)) avant = avant.replace(/\n*$/, '') + '\n\n';
    return avant + bloc + texte.slice(j + ZFA_BIBLIO_FIN.length);
  }
  return texte.replace(/\s*$/, '') + '\n\n' + bloc + '\n';
}

// Texte de la note privé de son frontmatter et de ses blocs synchronisés,
// pour ne repérer que les citations réellement écrites dans le corps.
// Le plus long début commun à des noms de fichiers, arrêté sur un séparateur.
// « NP-260826-07 » et « NP-260727-06 » donnent « NP- ». Un début qui n'est pas
// suivi d'un séparateur ne serait pas un préfixe mais une coïncidence.
function prefixeCommun(noms) {
  const l = (noms || []).filter(Boolean);
  if (l.length < 2) return '';
  let commun = l[0];
  for (const n of l.slice(1)) {
    let i = 0;
    while (i < commun.length && i < n.length && commun[i] === n[i]) i++;
    commun = commun.slice(0, i);
    if (!commun) return '';
  }
  const m = commun.match(/^(.*?[-_ ])/);
  const p = m ? m[1] : '';
  return p.length >= 2 && p.length <= 12 ? p : '';
}

// Une valeur de propriété destinée à Word : les liens d'Obsidian n'y ont pas
// leur place. « [[Camille Rouvier]] » devient « Camille Rouvier », « [[cible|nom]] »
// devient « nom », « [texte](url) » devient « texte ». Le reste est intact.
function valeurLisible(texte) {
  return String(texte == null ? '' : texte)
    .replace(/\[\[([^\]\n]*?)\\?\|([^\]\n]+)\]\]/g, '$2')       // [[cible|alias]]
    .replace(/\[\[([^\]|#\n]+)\]\]/g,
      (m, t) => String(t).split('/').pop().replace(/^@/, '').trim())  // [[cible]]
    .replace(/\[([^\]\n]+)\]\(([^)\n]+)\)/g, '$1')                  // [texte](url)
    .replace(/\s{2,}/g, ' ')
    .trim();
}

function corpsCitable(contenu) {
  let t = String(contenu == null ? '' : contenu).replace(/^---\n[\s\S]*?\n---\n?/, '');
  const coupe = (deb, fin) => {
    const i = t.indexOf(deb), j = t.indexOf(fin);
    if (i !== -1 && j !== -1 && j > i) t = t.slice(0, i) + t.slice(j + fin.length);
  };
  coupe(ZFA_BIBLIO_DEBUT, ZFA_BIBLIO_FIN);
  coupe(ZFA_SCHEMA_DEBUT, ZFA_SCHEMA_FIN);
  return t;
}

/* ---- Conversion entre notes de bas de page et citations classiques ------ */

// Réécrit l'alias des citations « [[clé|libellé]] » du corps, sans toucher au
// frontmatter ni aux blocs synchronisés (bibliographie, contenu de schéma) —
// où le lien « ↗ » doit rester tel quel.
function rafraichirLibelles(contenu, libelle, citable) {
  const texte = String(contenu == null ? '' : contenu);
  const zones = [];
  const mfm = texte.match(/^---\n[\s\S]*?\n---\n?/);
  if (mfm) zones.push([0, mfm[0].length]);
  for (const [d, f] of [[ZFA_BIBLIO_DEBUT, ZFA_BIBLIO_FIN], [ZFA_SCHEMA_DEBUT, ZFA_SCHEMA_FIN]]) {
    const i = texte.indexOf(d), j = texte.indexOf(f);
    if (i !== -1 && j !== -1 && j > i) zones.push([i, j + f.length]);
  }
  const protege = (pos) => zones.some(([a, b]) => pos >= a && pos < b);

  let n = 0;
  const out = texte.replace(/\[\[([^\]|#\n]+)\|([^\]\n]*)\]\]/g, (tout, cle, alias, pos) => {
    if (protege(pos)) return tout;
    const k = cleDeLien(cle);
    if (!citable(k)) return tout;
    let neuf = libelle(k);
    // La page d'une citation de la source entière (« Adner, 2017, p. 40 ») :
    // le libellé de la fiche n'en sait rien, elle se garde.
    const page = (String(alias).match(/,\s*(pp?\.\s*[^,;()[\]]+?)\s*\)?\s*$/) || [])[1];
    if (neuf && page && !/\bpp?\.\s/.test(neuf)) neuf += ', ' + page;
    // Une citation narrative garde sa forme « Auteur (année) ».
    if (neuf && estLibelleNarratif(alias)) neuf = narratifDepuisLibelle(neuf);
    if (!neuf || neuf === alias) return tout;
    n++;
    // Dans un tableau, la barre du lien est échappée : elle le reste.
    return '[[' + k + (/\\$/.test(cle) ? '\\|' : '|') + neuf + ']]';
  });
  return { texte: out, n };
}

// ── Citation narrative : « Auteur (année) » ──
//  Le second style du glisser-déposer, pour parler d'un auteur à la troisième
//  personne : « Ackoff et al. (2006, p. 12) montre que… ». Il s'écrit
//  [[clé|Ackoff et al. (2006, p. 12)]], sans parenthèses autour, à l'endroit
//  même du dépôt. Son libellé se tire du libellé ordinaire, quel qu'en soit
//  le modèle : tout ce qui suit l'année passe dans la parenthèse.

// « Ackoff et al., 2006, p. 12 » -> « Ackoff et al. (2006, p. 12) ». Chaque
// référence d'un libellé composé (« A, 2000 ; B, 2001 ») est traitée à part ;
// une référence sans année reste telle quelle.
function narratifDepuisLibelle(libelle) {
  return String(libelle == null ? '' : libelle).split(/\s*;\s*/).map((r) => {
    const m = r.match(/^(.*?),\s*((?:\d{4}[a-z]?|s\.\s?d\.|n\.\s?d\.)(?=$|[\s,]).*)$/);
    return m ? m[1].trim() + ' (' + m[2].trim() + ')' : r.trim();
  }).filter(Boolean).join(' ; ');
}

// Un alias de citation est-il narratif ? Le libellé ordinaire ne finit
// jamais par une parenthèse ; le narratif, toujours.
function estLibelleNarratif(alias) {
  return /\S\s*\([^()]*\)\s*$/.test(String(alias || ''));
}

// Où et quoi insérer pour une citation narrative déposée à `off` dans une
// ligne : jamais au milieu d'un mot (on recule à son début) ni d'un lien (on
// passe après lui), avec une espace avant si le texte l'exige, et une après,
// sauf devant une ponctuation ou une espace : on enchaîne la phrase aussitôt.
// `entrees` : les liens « [[clé|libellé]] » à poser. Rend { off, insert }.
function insertionNarrative(ligne, off, entrees, sep) {
  const t = String(ligne || '');
  let o = Math.max(0, Math.min(t.length, off | 0));
  for (const m of t.matchAll(/\[\[[^\]\n]*\]\]/g)) {
    if (o > m.index && o < m.index + m[0].length) { o = m.index + m[0].length; break; }
  }
  const lettre = /[\p{L}\p{N}'’-]/u;
  if (o > 0 && o < t.length && lettre.test(t[o - 1]) && lettre.test(t[o])) {
    while (o > 0 && lettre.test(t[o - 1])) o--;
  }
  const avant = o > 0 ? t[o - 1] : '';
  const apres = o < t.length ? t[o] : '';
  const corps = (entrees || []).join(sep || ' ; ');
  const insert = (avant && !/[\s(\[«\u00a0\u202f]/.test(avant) ? ' ' : '')
    + corps + (!apres || !/[\s.,;:!?)\]»\u00a0\u202f]/.test(apres) ? ' ' : '');
  return { off: o, insert };
}

// ── Modes de dépôt d'une citation ──
//  Les modes que propose le glisser-déposer (registre MODES_DEPOT_CITATION,
//  section 1), dans l'ordre et parmi ceux que les réglages gardent. Le mode
//  de départ dépend du lieu : « (Auteur, année) » sur un paragraphe,
//  « Auteur (année) » sur une ligne vide ; chaque appui sur la touche réglée
//  passe au suivant, en boucle.

// Les modes retenus par les réglages : ids connus, sans doublon, dans
// l'ordre donné. Aucun réglage : tous ; liste vidée : la parenthèse seule.
function modesDepotRetenus(liste) {
  const connus = MODES_DEPOT_CITATION.map((m) => m.id);
  if (!Array.isArray(liste)) return connus.slice();
  const out = [];
  for (const id of liste) if (connus.includes(id) && !out.includes(id)) out.push(id);
  return out.length ? out : ['parenthese'];
}

// Le mode en cours : celui du lieu (`naturel`), avancé d'autant de crans que
// la touche a été pressée. Un mode naturel écarté des réglages : le premier.
function modeDepotCourant(modes, naturel, pressions) {
  const m = modes && modes.length ? modes : ['parenthese'];
  const depart = Math.max(0, m.indexOf(naturel));
  return m[(depart + Math.max(0, pressions | 0)) % m.length];
}

// Le texte cité d'une note d'annotation : le contenu de son premier encadré
// « > [!quote] », lignes réunies en un paragraphe. Rien si la note n'en a pas.
function texteCitationAnnotation(md) {
  const lignes = String(md || '').split('\n');
  const i = lignes.findIndex((l) => /^\s*>\s*\[!quote\][-+]?/i.test(l));
  if (i < 0) return '';
  const morceaux = [];
  const titre = lignes[i].replace(/^\s*>\s*\[!quote\][-+]?/i, '').trim();
  if (titre) morceaux.push(titre);
  for (let k = i + 1; k < lignes.length && /^\s*>/.test(lignes[k]); k++) {
    const t = lignes[k].replace(/^\s*>\s?/, '').trim();
    if (t) morceaux.push(t);
  }
  return morceaux.join(' ').replace(/\s+/g, ' ').trim();
}

// Une citation en ligne : « texte » (référence). Sans texte, la référence seule.
function citationEnLigne(texte, lien) {
  const t = String(texte || '').trim();
  return (t ? '« ' + t + ' » ' : '') + '(' + lien + ')';
}

// Une citation en bloc, déposée sur une ligne vide : un paragraphe « > » par
// entrée ({ texte, lien }), la référence au bout, séparé du texte voisin par
// une ligne vide (sans quoi la ligne suivante prolongerait le bloc).
// `avant` et `apres` : les lignes qui entourent la ligne vide.
function blocCitations(entrees, avant, apres) {
  const corps = (entrees || []).map((x) => {
    const t = String(x.texte || '').trim();
    return '> ' + (t ? t + ' ' : '') + '(' + x.lien + ')';
  }).join('\n>\n');
  return (String(avant || '').trim() ? '\n' : '') + corps + (String(apres || '').trim() ? '\n' : '');
}

// ── Notes conceptuelles glissées dans le texte ──
//  Un concept s'écrit comme un mot de la phrase : son alias, en minuscule,
//  sauf en tête de phrase ou pour un sigle (« ICPE »), qui garde sa casse.

// Le texte qui précède le point de dépôt ouvre-t-il une phrase ? Les
// marques de début de ligne (liste, citation, titre, case) ne comptent pas.
function debutDePhrase(avant) {
  const s = String(avant || '')
    .replace(/^\s*(?:>\s*)*(?:[-*+]\s+(?:\[.\]\s+)?|\d+[.)]\s+|#{1,6}\s+)?/, '').trim();
  return !s || /[.!?…][)\]»”"]*$/.test(s);
}

// Le libellé d'un concept : `majuscule` vrai en tête de phrase.
function libelleConcept(alias, majuscule) {
  const t = String(alias || '').replace(/[\[\]|]/g, '').trim();
  if (!t) return t;
  if (majuscule) return t.charAt(0).toLocaleUpperCase('fr') + t.slice(1);
  if (/^\p{Lu}[\p{Lu}\p{N}]/u.test(t)) return t;
  // Deux mots capitalisés (« Design Science ») : un nom propre, gardé tel quel.
  if (/^\S+\s+\p{Lu}/u.test(t)) return t;
  return t.charAt(0).toLocaleLowerCase('fr') + t.slice(1);
}

// Les liens vers des notes conceptuelles d'un texte, mis au format d'un mot
// de la phrase : « [[NC-…|alias]] », sans majuscule sauf en tête de phrase
// ou pour un sigle. `aliasDe(cible)` rend l'alias de la note visée, ou ''
// si elle n'est pas une note conceptuelle (ou n'a pas d'alias). Un libellé
// choisi à la main garde ses mots : seule sa majuscule suit la phrase.
// L'entête, les blocs de code, les incorporations et les liens vers un titre
// ou un bloc restent tels quels. Rend { texte, changements: [{ avant, apres }] }.
function uniformiserLiensConcepts(texte, aliasDe) {
  const lignes = String(texte == null ? '' : texte).split('\n');
  const changements = [];
  let entete = lignes[0] === '---';
  let code = false;
  for (let i = 0; i < lignes.length; i++) {
    const l = lignes[i];
    if (entete) { if (i > 0 && l.trim() === '---') entete = false; continue; }
    if (/^\s*(`{3,}|~{3,})/.test(l)) { code = !code; continue; }
    if (code || l.indexOf('[[') < 0) continue;
    lignes[i] = l.replace(/(!?)\[\[([^\]\n]+?)\]\]/g, (m, inc, dedans, off) => {
      if (inc) return m;
      const k = dedans.search(/\\?\|/);
      const cible = (k < 0 ? dedans : dedans.slice(0, k)).trim();
      const sep = k < 0 ? (/^\s*\|/.test(l) ? '\\|' : '|') : dedans.slice(k).match(/^\\?\|/)[0];
      const lib = k < 0 ? '' : dedans.slice(k + sep.length);
      if (!cible || /[#^]/.test(cible)) return m;
      const alias = aliasDe(cible);
      if (!alias) return m;
      const base = lib.trim() && lib.trim() !== cible ? lib.trim() : alias;
      const nouveau = '[[' + cible + sep + libelleConcept(base, debutDePhrase(l.slice(0, off))) + ']]';
      if (nouveau !== m) changements.push({ avant: m, apres: nouveau });
      return nouveau;
    });
  }
  return { texte: lignes.join('\n'), changements };
}

// ── Citations dans un tableau ──
//  Dans l'éditeur, Obsidian dessine un tableau d'un bloc : le dépôt vise une
//  cellule, qu'il faut retrouver dans la ligne source. Dans une cellule, la
//  barre d'un lien s'écrit « \\| » : sans cela, elle couperait la cellule.

// Les cellules d'une ligne de tableau : [{ debut, fin }], bornes de leur
// contenu (espaces comprises), barres d'encadrement exclues. Une barre
// échappée (« \\| ») ne sépare pas.
function cellulesDeLigne(ligne) {
  const t = String(ligne == null ? '' : ligne);
  const barres = [];
  for (let i = 0; i < t.length; i++) {
    if (t[i] === '\\') { i++; continue; }
    if (t[i] === '|') barres.push(i);
  }
  const bornes = [-1].concat(barres, [t.length]);
  const out = [];
  for (let k = 0; k + 1 < bornes.length; k++) out.push({ debut: bornes[k] + 1, fin: bornes[k + 1] });
  // Barres d'encadrement : le segment vide avant la première, après la dernière.
  if (out.length > 1 && t.slice(0, out[0].fin).trim() === '') out.shift();
  if (out.length > 1 && t.slice(out[out.length - 1].debut).trim() === '') out.pop();
  return out;
}

// La ligne source d'une rangée du tableau affiché : l'en-tête est la
// première, puis vient la ligne de séparation, que le rendu n'affiche pas.
function ligneDeRangee(rangee) {
  return rangee === 0 ? 0 : rangee + 1;
}

// Où et quoi insérer dans une cellule (bornes `c` dans la ligne `ligne`) :
// en fin de contenu, avant la ponctuation finale pour « (Auteur, année) ».
// Les liens prennent la barre échappée. Rend { off, insert }.
function insertionCellule(ligne, c, entrees, narratif, sep) {
  const t = String(ligne || '');
  const contenu = t.slice(c.debut, c.fin);
  const liens = (entrees || []).map((l) => l.replace(/\|/, '\\|')).join(sep || ' ; ');
  let fin = c.debut + contenu.replace(/\s+$/, '').length;
  if (fin === c.debut) return { off: c.debut + (contenu.length ? 1 : 0), insert: (contenu.length ? '' : ' ') + (narratif ? liens : '(' + liens + ')') + (contenu.length > 1 ? '' : ' ') };
  if (!narratif) {
    const m = t.slice(c.debut, fin).match(/[.?!…]+$/);
    if (m) fin -= m[0].length;
    return { off: fin, insert: ' (' + liens + ')' };
  }
  return { off: fin, insert: ' ' + liens };
}

// Où insérer un groupe de citations « (…) » à la position visée, et sous
// quelle forme : nouveau groupe, ou ajout dans le groupe déjà présent.
// Renvoie null si rien à insérer. Fonction pure, donc testable.
function composerCitation(docStr, pos, entrees, sep) {
  const separateur = sep || ' ; ';
  const avant = String(docStr).slice(0, pos);
  const groupe = avant.match(/\(([^()]*\[\[[^()]*)\)\s*$/);
  const dedans = groupe ? groupe[1] : '';
  const retenues = (entrees || []).filter((e) => {
    const cle = (e.match(/^\[\[([^|\]]+)/) || [])[1];
    return cle ? dedans.indexOf('[[' + cle) === -1 : true;
  });
  if (!retenues.length) return null;
  if (groupe) {
    const iFerme = avant.lastIndexOf(')');
    return { from: iFerme, to: iFerme, insert: separateur + retenues.join(separateur) };
  }
  const espace = /\s$/.test(avant) || avant === '' ? '' : ' ';
  return { from: pos, to: pos, insert: espace + '(' + retenues.join(separateur) + ')' };
}

// ── Citations d'une même source, et ordre chronologique ──
//  Dans un groupe « ( … ) », les références se suivent de la plus ancienne à
//  la plus récente (à année égale, par ordre alphabétique des auteurs), et
//  deux annotations d'une même source ne répètent
//  pas son nom : il vient une fois, puis les pages à la suite, par ordre
//  croissant, chacune gardant le lien vers sa note d'annotation :
//  ([[K1|Amsterdamski et al., 1990, p. 156]], [[K2|p. 164]]).
//  Deux annotations d'une même page se distinguent par une lettre, dans
//  l'ordre du texte : ([[K1|Adner, 2017, p. 41a]], [[K2|p. 41b]]). La lettre
//  se recalcule à chaque passage : restée seule, la page la perd.
//  `infoDe(cle)` rend { source, libelle } (la source commune, le libellé
//  complet) ou null pour un lien qui n'est pas une citation. Un groupe qui
//  contient autre chose que des liens et des séparateurs n'est pas touché.
//  Rend { texte, changements: [{ from, to, insert }] } (positions dans
//  le texte d'origine).
function fusionnerCitations(texte, infoDe, sep) {
  const t = String(texte == null ? '' : texte);
  const separateur = sep || ' ; ';
  const changements = [];
  const pageDe = (p) => { const m = String(p).match(/\d+/); return m ? Number(m[0]) : Infinity; };
  // La page sans la lettre qu'un passage précédent a pu lui donner.
  const sansLettre = (p) => String(p).replace(/(\d)[a-z]$/, '$1');
  // L'année d'une référence : la première de son libellé ; sans année, après les autres.
  const anneeDe = (s) => { const m = String(s).match(/(?:^|[^\d])(1[4-9]\d\d|20\d\d)(?!\d)/); return m ? Number(m[1]) : Infinity; };
  const decouper = (alias) => {
    if (estLibelleNarratif(alias)) return null;
    let m = alias.match(/^(.*\S),\s*(pp?\.\s*\S.*)$/);
    if (m && !/;/.test(m[1])) return { tete: m[1], page: m[2] };
    m = alias.match(/^(pp?\.\s*\S.*)$/);
    return m ? { tete: null, page: m[1] } : null;
  };
  for (const g of t.matchAll(/\(([^()]*\[\[[^()]*)\)/g)) {
    const dedans = g[1];
    const debut = g.index + 1;
    const liens = [...dedans.matchAll(/\[\[([^\]|#\n]+?)(\\?\|)([^\]\n]*)\]\]/g)];
    if (!liens.length) continue;
    // Entre les liens, des séparateurs seulement.
    let reste = dedans;
    for (const l of liens) reste = reste.replace(l[0], '');
    if (!/^[\s;,]*$/.test(reste)) continue;
    const entrees = [];
    const parSource = new Map();
    for (const l of liens) {
      const cle = cleDeLien(l[1]);
      const info = infoDe(cle);
      const morceaux = info && info.source ? decouper(l[3]) : null;
      if (!morceaux) { entrees.push({ seul: l[0], annee: anneeDe(l[3]), nom: l[3], citation: !!(info && info.source) }); continue; }
      const it = { cle, barre: l[2], tete: morceaux.tete, page: morceaux.page, libelle: info.libelle };
      if (!parSource.has(info.source)) {
        const e = { items: [], annee: anneeDe(morceaux.tete || info.libelle || ''), nom: morceaux.tete || info.libelle || '', citation: true };
        parSource.set(info.source, e);
        entrees.push(e);
      }
      parSource.get(info.source).items.push(it);
    }
    const lien = (it, alias) => '[[' + it.cle + it.barre + alias + ']]';
    // À année égale, l'ordre alphabétique des auteurs, sans égard aux
    // accents ni aux majuscules. Un groupe qui relie autre chose que des
    // citations garde son ordre.
    if (entrees.every((e) => e.citation)) {
      entrees.sort((a, b) => a.annee - b.annee || String(a.nom).localeCompare(String(b.nom), 'fr', { sensitivity: 'base' }));
    }
    const rendu = entrees.map((e) => {
      if (e.seul) return e.seul;
      const items = e.items.slice().sort((a, b) => pageDe(a.page) - pageDe(b.page));
      const parPage = new Map();
      for (const i of items) {
        i.page = sansLettre(i.page);
        parPage.set(i.page, (parPage.get(i.page) || 0) + 1);
      }
      const vus = new Map();
      for (const i of items) {
        if (parPage.get(i.page) < 2) continue;
        const k = vus.get(i.page) || 0;
        vus.set(i.page, k + 1);
        i.page += String.fromCharCode(97 + Math.min(k, 25));
      }
      const tete = (items.find((i) => i.tete) || {}).tete
        || (decouper(items[0].libelle || '') || {}).tete;
      if (items.length === 1) {
        const i = items[0];
        return lien(i, i.tete ? i.tete + ', ' + i.page : (i.libelle || (tete ? tete + ', ' + i.page : i.page)));
      }
      if (!tete) return items.map((i) => lien(i, i.tete ? i.tete + ', ' + i.page : i.page)).join(separateur);
      return items.map((i, k) => lien(i, k === 0 ? tete + ', ' + i.page : i.page)).join(', ');
    }).join(separateur);
    if (rendu !== dedans) changements.push({ from: debut, to: debut + dedans.length, insert: rendu });
  }
  let out = t;
  for (const c of changements.slice().reverse()) out = out.slice(0, c.from) + c.insert + out.slice(c.to);
  return { texte: out, changements };
}

//#endregion 6 · Bibliographie

