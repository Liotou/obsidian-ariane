# Ariane — consignes de travail

Greffon Obsidian. Plusieurs IA éditent ce dépôt à tour de rôle : ce fichier
porte les invariants qu'aucune ne doit découvrir à ses dépens.

## main.js est produit, pas édité

`main.js` est la **concaténation d'octets** des fragments de `src/`, dans
l'ordre de `src/ordre.json`.

```bash
npm run build      # écrit main.js depuis src/
npm test           # construit, puis lance la suite
npm run verifier   # échoue si main.js diverge de src/
```

Éditer `main.js` directement, c'est perdre son travail à la construction
suivante. Éditer le fragment. `tests/build.test.js` le rappelle.

**Ce n'est pas un empaqueteur, et c'est délibéré** : l'export « frise vivante »
sérialise `MoteurVue` et `MoteurFrise` par `Function.prototype.toString()` et
réévalue ce texte dans la page produite — tout outil qui renomme ou réordonne
casserait cet export en silence, chez l'utilisateur. esbuild a été essayé puis
écarté : il supprime les commentaires, donc le balisage `//#region`, la carte du
fichier et le socle de `tests/structure.test.js`. Le raisonnement complet est en
tête de `scripts/build.mjs`.

Conséquences pratiques : les fragments partagent **une seule portée** — ni
`import` ni `export`, et les noms de premier niveau doivent rester uniques.
Chaque fragment doit être du JavaScript valide au premier niveau (`npm run
check`), sinon une coupure mal placée ne se voit qu'au chargement du greffon.

## Où vit quoi

Pour une fonction que l'utilisateur voit, le fragment où regarder d'abord.
La carte complète des sections est en tête de `src/00-entete.js`.

| Fonction | Fragments |
|---|---|
| Registre des modules et des fonctions IA, réglages par défaut, traductions | `01` |
| Notes d'annotation tirées de Zotero (atomisation, panier, glisser-déposer) | `05`, `11e`, `03` |
| Citations, bibliographie, repli des citations | `06`, `11f`, `11e` (lecture), `11z` (édition) |
| Export Word et PDF | `07` (préparation du markdown), `11f` (appel de pandoc, rôles, vérificateur de modèle), `07b` (`FinitionWord` : finition du .docx, styles, gabarits, Zotero), `pandoc/ariane.lua` (figures et tableaux) |
| Figures et titres de tableaux numérotés | `02` (repérage), `11e` (lecture), `11z` (édition), `07` et `pandoc/ariane.lua` (export) |
| Schémas draw.io | `08`, `11g` |
| Suggestions de notes voisines, IA d'encodage | `04`, `11c`, `19` (panneau) |
| Réglages, un onglet par module | `12` (`ArianeSettingTab.COMPOSITION`) |
| Tâches : notes, ressources, fusion, séances | `11h` (fonctions pures), `11k`, `13` (fenêtres), `10` (blocs tenus par Ariane) |
| Journal des tâches, tableau de bord de l'organisation | `11r` |
| Synchronisation Rappels, Calendrier, Google, Microsoft | `11x` |
| Notes d'événements, pièces et notes jointes | `11y` |
| Frise (Gantt) | `11i`, `14`, `15a`, `15b`, `15c` |
| Calendrier | `17`, `14`, `11y`, `11x` |
| Canevas, articulation des tâches | `16`, `11j` |
| Temps de travail et sessions dans Obsidian | `11k` (région « temps de travail ») |
| Activité hors d'Obsidian (ActivityWatch), catégories, résumés IA | `11m` |
| Chronologie, données par jour, iPhone, concentration | `11n`, `11o`, `11p`, `11q`, `19` (panneau) |
| Extensions de l'éditeur (insécables, légendes, renvois) | `11z` (`onload`) |
| Barre d'édition | `21` |
| Commentaires en marge | `23`, `11t` |
| Assistant IA, outils d'écriture | `24`, `11u` |
| Paragraphes numérotés et déplaçables | `25`, `11v` |
| Notes manuscrites (Boox) | `11w` |
| Sauvegarde quotidienne du coffre | `11wb` |
| Publication du site | `11l` |
| Présentation, tutoriel, premier lancement | `11s` |
| Correcteur Apple | `18` |
| Pont avec Claude (serveurs MCP, compétences) | `22`, `mcp/`, `competence/` |
| Fonctions pures exposées aux tests (`Ariane._test`) | `26` |

## class Ariane est assemblée de mixins

`class Ariane extends composer(obsidian.Plugin, avecSocle, avecIa, …)`. Chaque
mixin est une fonction `(Base) => class extends Base { … }` dans son propre
`src/11*.js`, un par domaine. Rien ne change côté appel : `this.machin()` et
`Ariane.machin()` se résolvent le long de la chaîne d'héritage.

Deux règles, chacune tenue par un test de `tests/structure.test.js` :

- **Un membre n'est défini que dans un seul mixin.** La composition applique
  de gauche à droite : deux définitions du même nom se masqueraient en
  silence, et le vainqueur dépendrait de `src/ordre.json`.
- **Tout mixin déclaré est composé**, dans le même ordre. Un mixin oublié dans
  la liste, ce sont ses méthodes absentes du greffon — sans erreur au chargement.

Une méthode nouvelle va dans le mixin de son domaine, et dans la sous-région
`//#region Ariane · …` qui la concerne — pas en fin de fichier.

## Ariane en modules (depuis 3.0.0)

Le registre `MODULES_ARIANE` (01) liste vingt modules ; le cœur
(`annotations`, `citations`) est toujours actif, le reste se coupe dans
l'onglet Modules, ce qui **recharge** Ariane (`appliquerModules`). Un module
coupé ne charge rien. D'où deux règles, tenues par des tests :

- **Toute commande porte `module:`** (un id, ou un tableau d'ids tous requis) ;
  `tests/modules.test.js` échoue sinon.
- **Tout autre enregistrement** (vue, ruban, extension, post-processeur,
  écoute, minuterie, composant) se place sous `if (this.module('…'))`.
  `tests/modules-chargement.test.js` exécute le vrai `onload` module par
  module coupé et vérifie que chaque coupure retire ses enregistrements.

L'IA : **plus de fournisseur principal** (depuis 3.3.0). Chaque fonction qui
emploie une IA générative est au registre `FONCTIONS_IA` (01) et appelle
`genererPour('id', …)` (ou `genererIA(…, 'id')`, `_genererActiviteIA(…, 'id')`) ;
son fournisseur et son modèle se règlent par ligne dans l'onglet IA
(`iaFonctions`). Une fonction jamais réglée suit les anciens réglages
(`Ariane.iaHeritee`). `tests/ia-fonctions.test.js` échoue si un appel
contourne le registre.

Les réglages : `ArianeSettingTab.COMPOSITION` range chaque rubrique (par son
titre, dans la méthode qui la dessine) dans l'onglet de son module ; une
rubrique nouvelle doit y être ajoutée, sinon le test des réglages échoue.
Installation existante sans `modules` : profil « Tout ». Première
installation : profil « Zotero et écriture » et note de présentation
(`avecAccueil`, 11s).

## Pièges déjà payés

- **Octets NUL.** `main.js` en contient (chaînes sentinelles : `SANS_GROUPE`
  vaut `'\0sans'`, plus la clé d'arête d'articulation). `grep` bascule en mode
  binaire : toujours `grep -a`. **Jamais `sed -i`**, qui les mange ; `perl -0pi`
  et les outils d'édition les préservent. Contrôle :
  `tr -cd '\000' < main.js | wc -c`.
- **Multi-fenêtre.** Dans un volet détaché, `document` et `window` globaux sont
  ceux de la fenêtre **principale**. Les deux moteurs de vue (frise,
  calendrier) héritent de `MoteurVue` et passent par `this._doc()` / `this._win()` pour tout
  `createElement`, tout écouteur `pointermove`/`pointerup` et tout
  `requestAnimationFrame`. Ne jamais réintroduire un `_doc()` local.
- **Index des tâches.** `Ariane.refDepuisChemin` ne lit que le **chemin** :
  `_indexTaches()` s'invalide donc sur `create`/`delete`/`rename` et
  `saveSettings`, pas sur `modify`.
- **Identifiants de vue gelés** : `ariane-frise`, `ariane-calendrier`,
  `zfa-references`, `zfa-taches-incoherences`, `zfa-suggestions`. Les fichiers
  `.base` de l'utilisateur les référencent.
- **Plus de vue « Graphe »** (`ariane-articulation`, retirée le 2026-10-11 à la
  demande de l'utilisateur) : les tâches s'articulent sur le canevas natif
  (section 16), dont les fichiers se rangent dans « Canevas » sous le dossier
  des tâches. `migrerVuesGraphe` convertit au démarrage toute vue Graphe
  restée dans un `.base`, puis l'en retire. Ne pas la réintroduire.
- **Téléphone (depuis 3.2.0).** Sur iPhone et Android, ni Node ni Electron :
  pas de `process` (un substitut, en tête de 02, le remplace), pas de `fs`,
  `path`, `child_process`. Un module qui en dépend porte `bureauSeul: true`
  dans `MODULES_ARIANE` ; une commande d'un module présent qui en dépend porte
  `bureau: true`. Et rien ne doit réagir aux notes qu'iCloud apporte de
  l'ordinateur : toute écoute qui **écrit** passe par
  `this.changementLocal(f)` (note ouverte, ou écrite par Ariane), ou se tait
  sous `surMobile()`. `tests/telephone.test.js` démarre Ariane sans aucun
  module de Node ; tout `require` de Node au chargement le fait échouer.
- **Outils d'écriture d'Apple : jamais lancés depuis le code.**
  `Menu.sendActionToFirstResponder('showWritingTools:')` fait planter
  Obsidian entier (exception AppKit non rattrapée, 2026-11-04). La commande
  « Outils d'écriture d'Apple (natifs) » a été retirée pour cela ;
  `tests/assistant-ia.test.js` vérifie que l'appel ne revient pas.
- **JXA / EventKit** (synchro Apple) : `authorizationStatusForEntityType`
  renvoie une **chaîne**, la passer par `Number()` ; `null` en argument objet
  ObjC devient `NSNull` et plante — utiliser `$(tableau)` ; lire la couleur d'un
  `EKCalendar` provoque un SIGBUS (les couleurs passent par AppleScript) ;
  le champ URL d'un événement est `e.URL`, pas `e.url` ; l'identité stable d'un
  `EKEvent` est `eventIdentifier`.

## Déploiement dans le coffre

```bash
cp main.js styles.css manifest.json "$HOME/Obsidian Vault/.obsidian/plugins/obsidian-ariane/"
```

Et, quand `mcp/` ou `competence/` ont changé (serveurs MCP et compétence
Claude, que la commande « Claude : installer ou mettre à jour… » va chercher
dans le dossier du greffon) :

```bash
cp -R mcp competence "$HOME/Obsidian Vault/.obsidian/plugins/obsidian-ariane/"
```

Et, quand `pandoc/` a changé (finition du Word, filtre Zotero, que l'export va
chercher dans le dossier du greffon) :

```bash
cp -R pandoc "$HOME/Obsidian Vault/.obsidian/plugins/obsidian-ariane/"
```

**Jamais `data.json`** : ce sont les réglages de l'utilisateur. Et ne pas
synchroniser le coffre sans que Monsieur l'ait demandé — il teste lui-même.

## Balisage

Deux niveaux, tous deux repliables :

- niveau 1, colonne 0 : `//#region N · Titre` … `//#endregion N · Titre`.
  Un fragment de `src/` = une section. Ajouter une section, c'est renuméroter
  les suivantes **et** la carte en tête de `src/00-entete.js`.
- niveau 2, indenté de 2 espaces, dans les grosses classes :
  `//#region Ariane · <domaine>`, `Frise · …`, `Articulation · …`,
  `Calendrier · …`.

`tests/structure.test.js` échoue si les bornes se dépareillent, si la
numérotation saute, si la carte diverge, ou si un garde-fou multi-fenêtre
retombe sur le `document` global. Il a déjà rattrapé plusieurs erreurs réelles :
le réparer, pas le contourner.

## Ariane est UN SEUL greffon

La scission en plusieurs greffons a été étudiée deux fois — quatre paquets en
août, trois en septembre — puis **abandonnée le 2026-09-07** : l'utilisateur ne
veut qu'un greffon. Les deux specs sont archivées dans `docs/superpowers/specs/`
avec la raison, pour qu'une troisième étude ne reparte pas de zéro.

Le découpage de `src/` et les mixins de `class Ariane` **restent** : ils ne
préparaient pas la scission, ils existaient pour eux-mêmes. Ne pas les défaire
sous prétexte que la scission est annulée, et ne rien échafouder du côté
`packages/` sans relance explicite de l'utilisateur.

## Ne pas toucher

`zotflow-*` et `famillesNotes` : ce sont d'autres greffons, ou des réglages qui
ne relèvent pas d'ici.
