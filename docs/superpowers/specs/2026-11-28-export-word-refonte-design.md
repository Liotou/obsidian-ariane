# Export Word : refonte de la chaîne et du système de modèle

Date : 2026-11-28. Approuvée par Monsieur (« vas-y, je te fais confiance »)
sur la proposition faite en conversation le même jour.

## Constat

La chaîne actuelle compte cinq étages : préparation du markdown en
JavaScript (`src/07`), pandoc avec le modèle en `--reference-doc`, le filtre
Lua de Better BibTeX (copié hors du dépôt, dans `~/.ariane-mcp/bbt/pandoc`),
`pandoc/remap-styles.py`, puis `pandoc/finition.py` (1 300 lignes).

Ce qui n'est pas pérenne :

- la finition retouche le XML de Word par expressions régulières ; deux
  défauts de conformité (ordre des enfants de `w:pPr` et de `w:tblPr`) en sont
  sortis la même semaine ;
- le modèle obéit à des conventions implicites (jetons `{{…}}` dans le texte,
  gabarits devinés, styles retrouvés par nom ou par identifiant), et les
  valeurs de repli sont écrites à trois endroits (réglages, JavaScript,
  Python) ;
- la mise en forme des figures, légendes et titres de tableaux est imposée
  par formatage direct : elle écrase le modèle au lieu de le suivre ;
- deux dépendances fragiles : Python 3 sur la machine, et un filtre Lua
  externe, non versionné ;
- les styles se règlent à deux endroits de l'onglet d'export, et
  `remap-styles.py` applique les correspondances une première fois, que la
  finition réapplique sans effet.

## Architecture visée

1. **Des rôles et un profil d'export.** Ariane ne connaît que des rôles :
   corps, titres 1 à 4, citation, encadré, légende de figure, titre de
   tableau, en-tête de tableau, case de tableau, style de tableau. Le profil
   d'export associe chaque rôle à un style du modèle, et porte les libellés
   (« Figure », « Tableau ») et les options. Plusieurs profils pourront
   coexister (étape 4), une note choisissant le sien par sa propriété
   `export:`.
2. **La mise en forme par les styles.** Un filtre Lua propre à Ariane,
   versionné dans `pandoc/`, donne leur style aux figures, légendes, titres
   de tableaux et encadrés dès la conversion, et pose les champs `SEQ`. Le
   centrage, l'espacement et les filets viennent des styles, donc de Word.
3. **Des gabarits balisés.** Le tableau des propriétés et l'encadré du
   modèle sont repérés par des contrôles de contenu Word étiquetés
   (`ariane:proprietes`, `ariane:encadre`) ; les jetons restent acceptés en
   secours.
4. **Un vérificateur de modèle** dans les réglages : par rôle, ce que le
   modèle fournit, ce qui manque, ce qu'Ariane fera. Un bouton ajoute au
   modèle les styles manquants, après une copie. À l'export, un style absent
   est créé dans le document produit, jamais dans le modèle.
5. **Des tests sur de vrais exports** : notes types passées par toute la
   chaîne (pandoc, filtres, finition), contrôle du document produit, et
   contrôle de l'ordre des éléments imposé par la norme.
6. **Plus de Python** (étape 4) : la finition réduite passe en JavaScript,
   dans Ariane même.

Ce qui ne change pas : pandoc reste le moteur ; les citations restent des
champs Zotero actualisables dans Word ; le modèle actuel reste valable à
chaque étape.

## Étapes

| Étape | Contenu | Visible pour Monsieur |
|---|---|---|
| 1. Fondations | rôles (repris des réglages actuels), filtre Zotero dans le dépôt, fin de la double application des styles, tests de chaîne et de conformité | l'onglet d'export regroupe les styles par rôle ; l'export est le même |
| 2. Styles | filtre Lua d'Ariane (figures, tableaux, légendes, encadrés, libellés, champs `SEQ`) ; vérificateur de modèle ; finition réduite | l'apparence se règle dans Word ; libellés réglables |
| 3. Gabarits | contrôles de contenu pour les propriétés et l'encadré | une retouche du modèle, une fois |
| 4. Autonomie | finition en JavaScript, sans Python ; profils multiples par note | un profil « article » à côté du profil « thèse » |

## Étape 1 : détail

### 1a. Le filtre Zotero dans le dépôt

- `pandoc/zotero/` reçoit les fichiers du filtre de Better BibTeX
  (`pandoc-zotero-live-citemarkers.lua`, `zotero.lua`, `utils.lua`,
  `locator.lua`, `lunajson.lua`, `lunajson/`), sa licence MIT et une note de
  provenance (dépôt, commit `974a6f0c9d64…`, 2026-07-21).
- Ariane l'emploie quand le réglage « Filtre Lua » est vide ou désigne un
  fichier absent ; un chemin réglé et présent reste prioritaire.
- Le déploiement copie le dossier `pandoc/` dans celui du greffon
  (CLAUDE.md mis à jour).

### 1b. Les rôles

- Réglage `exportRoles` : `{ corps, titre1, titre2, titre3, titre4,
  citation, encadre, legende, titreTableau, enteteTableau, caseTableau,
  tableau }`, chaque valeur un nom de style du modèle, vide pour le style de
  pandoc.
- Migration depuis `exportMapStyles` (titres, corps, citation),
  `exportStyleEncadre`, `exportStyleTableau`, `exportStyleEnteteTableau`,
  `exportStyleCelluleTableau`. Les anciennes clés restent lues tant que la
  migration n'a pas eu lieu, puis ne servent plus.
- Une table unique, dans la finition, relie les styles de pandoc aux rôles
  (`BodyText`, `FirstParagraph`, `Compact` → corps ; `Heading1..4` →
  titres ; `BlockText` → citation ; `ImageCaption` → légende ;
  `TableCaption` → titre de tableau). La finition reçoit `roles` dans ses
  ordres et ne reçoit plus `styles`, `styleTableau`, `styleEnteteTableau`,
  `styleCelluleTableau`.
- La passe `remap-styles.py --remap` disparaît ; `--list` reste pour
  « Voir les styles ».
- Les deux rubriques de styles de l'onglet d'export n'en font plus qu'une,
  « Styles du modèle employés », un rôle par ligne.

### 1c. Les tests

- `tests/export-chaine.test.js` : une note type (titres, corps, citation,
  encadré, figure légendée et sans légende, tableaux titré et sans titre,
  formule) passe par `preparerMarkdownExport`, pandoc (le modèle de
  référence de pandoc, enrichi des styles des rôles), puis la finition. On
  contrôle les styles appliqués, la numérotation, la conformité de l'ordre
  des enfants de `w:pPr` et `w:tblPr`. Sauté si pandoc ou Python manquent.
- Un contrôle de conformité réutilisable (`tests/ooxml-ordre.js`).

### Hors étape 1

Le filtre Lua d'Ariane, les libellés réglables, le vérificateur de modèle
(étape 2) ; les contrôles de contenu (étape 3) ; la finition en JavaScript et
les profils multiples (étape 4).

## Avancement

Les quatre étapes sont faites (2026-11-28) :

- étape 1 : `dad32e5` ;
- étape 2 : `5afc622` (filtre `pandoc/ariane.lua`, styles fournis au
  document, vérificateur de modèle) ;
- étape 3 : `6a358d1` (gabarits balisés) ;
- étape 4 : `5375588` (finition en JavaScript, `FinitionWord`, section 7 ;
  comparée à la version Python sur les mêmes documents, toutes pièces XML
  identiques, avant le retrait du Python) et `f93afb1` (profils d'export).

Le modèle de Monsieur a reçu les styles « Figure », « Légende de figure »,
« Légende de tableau » et ses deux gabarits balisés ; les copies d'avant sont
gardées à côté de lui.

