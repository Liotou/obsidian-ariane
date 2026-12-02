# Ariane

> 🤖 **Écrit en vibe coding avec Claude.** Ce greffon a été conçu et programmé en
> conversation avec Claude (Anthropic), à partir des besoins réels d'un
> doctorant. Je ne suis pas développeur. Je décris ce dont j'ai besoin, je
> teste, je corrige, et le code prend forme au fil des échanges. Je le dis
> d'emblée, par honnêteté, pour que vous sachiez ce que vous installez. Le code
> est lisible, commenté, et sans dépendance : un seul fichier `main.js`, ni
> TypeScript, ni bundler, ni `npm`.
>
> *English: see [README.md](README.md).*

🔗 **Ariane est le compagnon d'aval de [ZotFlow](https://github.com/duanxianpi/zotflow).**
ZotFlow fait entrer Zotero dans Obsidian : références, pièces jointes,
annotations, notes. Ariane prend le relais et travaille cette matière. Elle
l'atomise, la relie, la cite et l'exporte. Sans ZotFlow, Ariane n'a rien à se
mettre sous la dent.

✍️ **En amont, [Annota](https://github.com/Liotou/zotero-annota) prépare la
matière.** C'est mon greffon pour Zotero : vous attribuez une consigne à chaque
couleur de surlignage et, dès que vous surlignez un passage, un modèle rédige le
commentaire de l'annotation, déjà structuré en titre, paraphrase et références.
Or c'est précisément cette structure qu'Ariane attend pour titrer ses notes.
Annota reste facultatif, Ariane n'en a jamais besoin, mais les deux forment une
chaîne : Annota écrit, ZotFlow transporte, Ariane exploite.

🌍 Interface disponible en **français et en anglais**.

---

## 🧭 Sommaire

- [🚀 Premiers pas](#-premiers-pas)
- [🧩 Les modules](#-les-modules)
- [⚠️ Avant de commencer](#-avant-de-commencer)
- [⚛️ Atomiser](#-atomiser)
- [🧮 Une base pour vos annotations](#-une-base-pour-vos-annotations)
- [🔖 Citer Zotero, en direct](#-citer-zotero-en-direct)
- [🖱️ Glisser-déposer](#-glisser-déposer)
- [🪗 Replier les citations](#-replier-les-citations)
- [🏷️ L'aparté](#-laparté-ou-comment-lire-les-noms-codés)
- [✨ Suggestions](#-suggestions)
- [↩️ Retour vers Zotero](#-retour-vers-zotero)
- [📚 Bibliographies](#-bibliographies)
- [⏳ Références en attente](#-références-en-attente)
- [👥 Auteurs](#-auteurs)
- [📝 Exporter vers Word](#-exporter-vers-word)
- [⏱️ Compter le temps](#-compter-le-temps)
- [🕰️ Chronologie d'activité](#-chronologie-dactivité)
- [🧹 Outils d'entretien](#-outils-dentretien)
- [🗂️ S'adapter à votre organisation](#-sadapter-à-votre-organisation)
- [✅ Tâches](#-tâches)
- [⌨️ Commandes](#-commandes)
- [📦 Installation](#-installation)
- [🔐 Ce que le greffon peut faire](#-ce-que-le-greffon-peut-faire-sur-votre-machine)
- [☕ Offrez-moi un café](#-offrez-moi-un-café)

---

## 🚀 Premiers pas

Ariane est faite pour les chercheurs qui lisent dans Zotero et écrivent dans
Obsidian. Le parcours qu'elle tient, du surlignage à la citation :

1. **Dans Zotero**, vous surlignez un passage et vous le commentez.
2. **ZotFlow** amène la source et ses annotations dans le coffre.
3. **Ariane** fait de chaque annotation une note à part, nommée d'après votre
   commentaire, et verrouillée : c'est Zotero qui fait foi.
4. **Vous écrivez** : glissez une note d'annotation sur une phrase, la citation
   « (Auteur, année, p. X) » s'y pose.
5. **La bibliographie** de la note se construit d'elle-même, en bas de page.
6. **L'export Word** produit un document avec des citations Zotero vivantes.

**À l'installation**, une note de présentation s'ouvre, en français ou en
anglais selon la langue d'Obsidian. Elle dit ce qui est prêt et ce qui manque
(ZotFlow, Zotero, Better BibTeX, pandoc), et propose de choisir un profil. Un
**tutoriel** pas à pas crée un dossier d'exemple, avec une source fictive et un
brouillon, pour faire le parcours en cinq minutes sans toucher à vos notes ;
ses étapes se cochent d'elles-mêmes, et un bouton le supprime ensuite. La
commande « Ariane : ouvrir la présentation » rouvre la note à tout moment.

Les **réglages** commencent par l'onglet **Accueil** (ce qui est prêt, les
portes vers la présentation et le tutoriel), puis **Modules**, puis un onglet
par module actif. Dans chacun, l'essentiel vient en haut ; les réglages experts
sont rangés sous « Réglages avancés ».

## 🧩 Les modules

Le cœur, les annotations Zotero et les citations, est toujours actif. Le reste
s'active à la carte, dans l'onglet **Modules** des réglages : un module coupé
ne charge rien, ni commande, ni panneau, ni réglage, et Ariane se recharge en
une seconde pour l'appliquer.

| Module | Ce qu'il apporte | Zotero et écriture | Gestion de la thèse |
|---|---|:-:|:-:|
| Annotations Zotero *(cœur)* | atomisation, verrouillage, notes de lecture, références, auteurs | ✓ | ✓ |
| Citations et bibliographie *(cœur)* | glisser-déposer, citations repliables, notes de bas de page, bibliographies, panier | ✓ | ✓ |
| Export Word | document mis en forme, citations Zotero vivantes | ✓ | ✓ |
| Familles de notes | notes conceptuelles, réflexives et autres, aparté des liens | ✓ | ✓ |
| Typographie | ponctuation soudée à son mot, numérotation des titres | ✓ | ✓ |
| Suggestions d'annotations | les annotations proches de ce que vous écrivez | | |
| Barre d'édition | barre de mise en forme sous les onglets | | |
| Tâches | notes de tâche, tableau de bord, frise, calendrier | | ✓ |
| Canevas | notes en cartes compactes, cartes de tâches | | ✓ |
| Rappels et agendas | Apple, Google, Microsoft | | ✓ |
| Temps et activité | temps par note, chronologie, ActivityWatch, iPhone | | ✓ |
| Correcteur Apple *(Mac)* | relecture et orthographe du système | | |
| Schémas draw.io | schémas tenus à jour dans les notes | | |
| Pont avec Claude | serveurs MCP et compétences | | |
| Publication de site | miroir du coffre vers un site | | |
| Notes manuscrites | cahiers de la tablette Boox relus sur un WebDAV, une note et le PDF par cahier | | |
| Sauvegarde | une archive vérifiée du coffre par jour, envoyée à tour de rôle vers plusieurs destinations | | |

Les deux colonnes sont des profils de départ ; le profil « Tout » active
l'ensemble. Les sections qui suivent décrivent chaque fonction ; celle d'un
module facultatif le dit en tête.

---

## ⚠️ Avant de commencer

À lire en premier. Tout le reste en dépend. 🧱

Ariane ne lit pas votre PDF, elle lit ce que **vous** avez écrit dans Zotero. La
manière dont vous rédigez le commentaire de vos annotations est donc le contrat
entre les deux outils, et la pièce maîtresse de ce contrat, c'est le **titre**.

La forme attendue, avec le profil livré par défaut, est celle-ci :

```
**Un titre court pour cette idée**
Votre paraphrase, avec vos mots, sur autant de lignes que vous voulez.
*(Ferrand et al., 2022 ; Strand et al., 2023)*
```

Trois lignes, trois rôles :

1. 🏷️ **Le titre, en gras, sur la première ligne. Celui-là est obligatoire.**
   Il devient le nom de la note, l'étiquette que vous lisez dans l'explorateur,
   dans le panneau de suggestions et dans chaque lien qui pointe vers cette
   annotation.
2. ✍️ **La paraphrase**, sur les lignes suivantes. Facultative, et libre.
3. 📎 **Les références citées, en italique, sur la dernière ligne.** Facultatives
   elles aussi. Voir plus bas.

Sachez ce qui se passe sans titre : par défaut, une annotation dont le
commentaire ne commence pas par une ligne en gras n'est **pas atomisée du tout**.
Elle ne devient pas une note mal nommée, elle est simplement écartée, et le
passage reste dans Zotero sans jamais rejoindre votre coffre.

🩹 Ce comportement se lève. Dans *Avancé → Annotations sans titre*, activez
**Atomiser les annotations sans titre** : le commentaire entier devient alors la
paraphrase, et Ariane en déduit un titre, en coupant à la fin de la première
phrase ou au dernier mot entier. Vous choisissez si le titre vient du
commentaire ou du texte surligné, et sur quelle longueur. Cela fonctionne bien,
et cela reste un repli : un titre que vous avez écrit vaudra toujours mieux
qu'un titre deviné.

L'habitude à prendre est donc toujours la même : surligner, écrire un titre en
gras, puis paraphraser. Cela coûte quelques secondes par annotation, et c'est ce
qui rend tout le coffre navigable ensuite.

🤖 **Vous n'êtes pas obligé de l'écrire à la main.** C'est le rôle
d'[Annota](https://github.com/Liotou/zotero-annota), présenté plus haut : la
consigne académique qu'il fournit produit exactement la structure décrite ici,
ce qui n'est pas un hasard. C'est lui qui transforme la discipline en réflexe.

📐 **Cette forme n'est pas imposée.** Si votre propre convention diffère,
l'onglet *Analyse* permet de la décrire : un profil, c'est un couple
d'expressions régulières, une pour le titre et une pour la ligne de référence.
Vous pouvez en déclarer plusieurs, et Ariane retient le premier qui correspond.
Le profil par défaut ne fait que suivre ce qu'écrit ZotFlow.

### 📎 Les références citées, entièrement facultatives

La dernière ligne en italique sert aux travaux que le passage **rapporte** sans
en être l'auteur, ceux que vous écririez avec un « cité dans ».

```
**Deux modes de production de la connaissance**
Les auteurs distinguent le mode 1 du mode 2 et reprennent le cadrage antérieur.
*(Delmas, 1994 ; Navarre et al., 2001)*
```

N'y écrivez rien et vous ne perdez rien : l'annotation est atomisée comme
d'habitude, avec son titre et sa paraphrase. Écrivez-la et Ariane la prend en
charge. Elle transforme chaque nom en référence en attente, regroupe en une
seule citation les travaux rapportés par la même source, vérifie si le travail
rapporté figure déjà dans votre bibliothèque Zotero et le cite directement le
cas échéant. Elle en tire aussi les pages d'auteurs et de références en attente.

C'est un ajout, jamais une obligation. 🙂

---

## ⚛️ Atomiser

Chaque annotation Zotero devient une note autonome, à l'identité stable, qui
survit aux régénérations. Renommez la note, retouchez sa paraphrase, déplacez-la :
le lien vers la source tient.

Les **notes-filles Zotero**, celles attachées à la référence entière plutôt qu'à
un passage, deviennent des notes de lecture à part entière, citables et reliées
à leur source. Les citations Zotero qu'elles contiennent sont converties au
passage, si bien qu'elles nourrissent votre bibliographie comme les autres.

Trois comportements, activables séparément :

- la **régénération** : quand la source change, les annotations sont refaites ;
- la **propagation des suppressions** : quand une annotation disparaît de
  Zotero, sa note est supprimée et ses liens retirés. Destructif, donc désactivé
  par défaut ;
- le **verrouillage** : les notes produites portent `locked: true` et ne peuvent
  pas être modifiées par inadvertance.

Les annotations qu'aucune note ne cite peuvent être **taguées** automatiquement,
ce qui permet de les colorer dans le graphe et de voir d'un coup d'œil ce que
vous avez lu sans jamais l'employer.

## 🧮 Une base pour vos annotations

L'atomisation vous donne des milliers de petites notes. Pour les voir vraiment,
Obsidian dispose des **Bases**, sa vue en base de données intégrée, et Ariane
écrit précisément les propriétés dont une base a besoin. Cette vue **n'est pas
livrée avec le plugin** : une base est un fichier de votre coffre, à vous de la
façonner, voici donc tout ce qu'il faut pour la construire. Une base toute faite
se trouve dans [`docs/annotations.base`](docs/annotations.base), à copier dans
votre coffre et à ouvrir telle quelle. 📋

### Ce qu'Ariane écrit sur chaque note d'annotation

| Propriété | Contenu |
| --- | --- |
| `aliases` | le titre de l'annotation, le nom lisible |
| `zotflow-anno-key` | la clé Zotero de l'annotation, stable d'une régénération à l'autre |
| `zotflow-source` | un lien vers la fiche source, `[[@auteurTitre2020]]` |
| `ordre` | position de l'annotation dans le document |
| `page` | page dans le PDF |
| `couleur` | couleur du surlignage Zotero, en toutes lettres |
| `références-citées` | liens vers les travaux secondaires que le passage rapporte |
| `références-pages` | la page indiquée pour chacun d'eux |
| `collections` | les collections Zotero, de la racine à la feuille |
| `zotflow-auto`, `zotflow-locked` | note générée, note verrouillée |
| `tags: orphelin` | ajouté aux annotations qu'aucune note ne cite |

Les fiches source viennent de ZotFlow et portent `citationKey`, `title`,
`creators`, `year`, `itemType`, `zotero-key` et `collections`. Depuis une
annotation, une base les atteint par `asFile()`, et c'est ce qui fait tenir
l'ensemble.

### Les formules

```yaml
formulas:
  source: note["zotflow-source"]
  appels: file.backlinks.length
  auteurs: note["zotflow-source"].asFile().properties["creators"]
  annee: note["zotflow-source"].asFile().properties["year"]
```

`source` vous donne un lien cliquable vers la référence. `appels` compte combien
de notes citent cette annotation, et c'est la colonne la plus utile de toutes :
elle sépare la matière que vous avez exploitée de celle que vous avez seulement
récoltée. Les deux dernières vont chercher dans la fiche source l'auteur et
l'année, ce qui permet de trier les annotations par auteur sans quitter le
tableau.

### Trier par collection Zotero

`collections` est une liste qui va de la racine jusqu'au dossier le plus
profond, par exemple `My Library`, `Doctorat`, `04 - Risques`, `Risque
systémique`. Les deux premières ne portent aucune information, on les écarte, et
ce qui reste est votre véritable chemin thématique :

```yaml
formulas:
  chemin: note["collections"].filter(value.toString().containsAny("My Library", "Doctorat") == false).join(" › ")
  collection: note["collections"].filter(value.toString().containsAny("My Library", "Doctorat") == false).reverse().slice(0, 1).join("")
```

`chemin` affiche le chemin entier, `collection` ne garde que le dernier élément,
la sous-collection la plus fine, qui est la bonne clé de regroupement. Remplacez
les deux noms par ce que votre propre bibliothèque place en tête.

```yaml
    groupBy:
      property: formula.collection
      direction: ASC
```

Regroupez un tableau ainsi et vous lisez votre corpus par thème plutôt que par
référence : toutes les annotations sur le risque systémique ensemble, quel que
soit l'ouvrage d'où elles viennent. **Obsidian inscrit le nombre de lignes dans
l'en-tête de chaque groupe : regrouper, c'est déjà compter.** 🔢

### Compter les annotations par source

L'autre sens, c'est un tableau dont les lignes sont les **sources**, avec le
nombre d'annotations que chacune a produites. Les rétroliens vous le donnent :

```yaml
formulas:
  annotations: file.backlinks.filter(value.asFile().path.startsWith("1 - Annotations/")).map(value.asFile().path).unique().length
  jamaisCitees: file.backlinks.filter(value.asFile().path.startsWith("1 - Annotations/")).filter(value.asFile().hasTag("orphelin")).map(value.asFile().path).unique().length
```

Cela se lit de l'intérieur vers l'extérieur : prendre tout ce qui pointe vers
cette source, ne garder que ce qui vit dans le dossier des annotations, réduire
chaque élément à son chemin, retirer les doublons, compter. Les étapes `map` et
`unique` ne sont pas décoratives : une annotation pointe deux fois vers sa
source, une fois dans ses propriétés et une fois dans son corps, et sans elles
chaque source compterait double. `jamaisCitees` ajoute un filtre et vous dit
quelle part de vos lectures n'a jamais servi.

Filtrez la vue sur `file.hasProperty("zotero-key")` pour ne garder que les
fiches source de ZotFlow, puis triez sur `formula.annotations` en ordre
décroissant. Vous obtenez votre effort de lecture classé, du plus annoté au
moins annoté, avec la part inexploitée à côté. Adaptez `"1 - Annotations/"` au
nom de votre propre dossier.

### Les vues qui valent la peine

- **par source**, regroupée sur `formula.source` et triée sur `ordre` : les
  annotations d'un ouvrage dans l'ordre de lecture ;
- **par collection Zotero**, regroupée sur `formula.collection` et triée sur
  `formula.appels` en décroissant : vos thèmes, du plus exploité au moins ;
- **jamais citées**, filtrée sur `file.backlinks.length == 0` : ce que vous avez
  lu et jamais réemployé ;
- **compteur par source**, décrite ci-dessus ;
- **par couleur**, regroupée sur `note.couleur`, en cartes : utile si vos
  couleurs de surlignage portent un sens, définition, objection, méthode.

## 🔖 Citer Zotero, en direct

Les citations s'écrivent en clair dans vos notes :

```
([[CLE|Garnier et al., 2015, p. 63]] ; [[AUTRE|Delmas, 1994, p. 12]])
```

Le libellé vient d'un modèle que vous réglez, par exemple
`{{auteurs}}, {{annee}}, p. {{page}}`. La citation se place avant la ponctuation
finale, comme le veut la typographie française.

**Les sources de seconde main.** Quand une annotation rapporte un travail que
vous n'avez pas lu, Ariane écrit « Ferrand et al., 2022 et Strand et al., 2023, cité
dans Berthier & Lanoix, 2025, p. 1 ». Plusieurs travaux rapportés par une même
source sont réunis en une seule citation, ce qui empêche le style de citation
d'effacer le nom d'auteur du second. Si le travail rapporté figure lui-même dans
Zotero, il est cité directement, puisque vous pouvez le lire.

Plutôt que de nommer tous les travaux rapportés dans le fil du texte, la source
peut porter un **compteur**, dont le survol les affiche en liens cliquables.

## 🖱️ Glisser-déposer

C'est la façon la plus rapide de citer en écrivant.

![Des annotations glissées sur une phrase : les citations s'insèrent en ligne et la bibliographie se construit](docs/drag-and-drop.gif)

**Glissez une annotation, ou une source, sur une phrase.** Sa référence
s'insère en ligne, entre parenthèses, avant la ponctuation finale. Vous ne
quittez pas le fil de la frappe plus d'une seconde.

Dans l'enregistrement ci-dessus, trois annotations sont déposées l'une après
l'autre sur la même phrase. Chacune insère sa citation avant le point, et la
bibliographie de fin de note se construit à mesure.

La cible suit votre curseur : en survolant le **texte**, la citation se place en
fin de la phrase visée ; en survolant la **marge gauche** du paragraphe, elle se
place en fin de paragraphe. La zone visée est surlignée pendant le glisser, si
bien que vous voyez où elle tombera avant de lâcher.

Le **panier d'annotations**, ouvert depuis le ruban, permet d'en rassembler au
fil de la lecture, puis de poser l'ensemble d'un coup au moment d'écrire.
Glissez le panier sur un paragraphe, ou déposez-le au curseur, et toutes les
annotations qu'il contient arrivent en une seule citation.

![Des annotations rassemblées dans le panier, puis déposées d'un coup sur une phrase en une seule citation](docs/annotation-basket.gif)

Quatre annotations sont réunies ici, venues de trois sources différentes, et
tombent d'un seul geste en `(Valmont et Ferrat, 2010, p. 49 ; Valmont et Ferrat, 2010,
p. 65 ; Valmont et Varenne, 2019, p. 285 ; Bastide, 2025)`. La bibliographie suit
d'elle-même.

**Une note conceptuelle, elle, n'est pas une citation.** Glissée dans le
texte, elle se pose au point exact du dépôt, sous son alias et sans majuscule,
comme un mot de la phrase : « on retient la [[NC-…|résilience organisationnelle]]
dans ce cas ». La majuscule reste en tête de phrase, et un sigle garde sa casse.
L'étiquette qui suit le curseur montre ce qui s'écrira.

Deux détails qui ont demandé du travail :

- réutiliser une citation est une **copie**, jamais un déplacement. Sans le
  forcer, l'éditeur la retirait du paragraphe d'origine ;
- un lien rendu hors d'une vue markdown arrive avec un contenu vide, si bien
  qu'Ariane note l'élément glissé au départ du glisser, seul moment sûr.

Vous choisissez si n'importe quelle note peut être déposée ou seulement les
annotations, et si Ariane vous prévient quand un dépôt ne correspond à rien dans
le coffre, plutôt que de ne rien faire en silence.

## 🪗 Replier les citations

Une citation longue encombre la lecture. Repliée, elle cède la place à une
pastille portant le nombre de références qu'elle contient.

![Des citations repliées en pastilles numérotées en fin de phrase, qui se déplient au survol](docs/folding-citations.gif)

La note ci-dessus porte cinq citations et se lit d'un trait. Les pastilles
comptent respectivement deux, sept, deux, trois et une référence, et les
rendent dès qu'on en a besoin.

- un clic sur la pastille déplie cette citation seule ;
- les commandes, ou le bouton du ruban, replient ou déplient toute la note ;
- en édition, une citation se déplie d'elle-même dès que le curseur y entre, et
  se replie quand vous en sortez.

## 🏷️ L'aparté, ou comment lire les noms codés

*Module « Familles de notes ».*

Un coffre construit ainsi se remplit de noms que personne ne peut lire. Les
notes d'annotation portent le nom de leur clé Zotero, `6BH5SHHB`. Les notes
conceptuelles portent un horodatage, `NC-202607041635`. Ces noms sont excellents
pour la machine, stables et sans collision, et illisibles pour vous. L'aparté
vous rend la lecture sans toucher un seul caractère de vos fichiers. ✨

**Dans une note**, l'aparté affiche le titre juste après le lien, en lecture
comme en édition. Vous écrivez `[[6BH5SHHB]]` et vous lisez `[[6BH5SHHB]] Deux
modes de production`. Son format, sa couleur et sa taille se règlent, et vous
décidez famille par famille quelles notes en reçoivent un.

**Dans l'explorateur**, la même idée s'applique aux noms de fichiers. Ariane
peut afficher l'**alias plutôt que le nom de fichier**, et présenter les
dossiers de votre choix en **police à largeur fixe**, pour que la partie codée
s'aligne colonne par colonne.

![L'explorateur de fichiers affichant des noms de notes codés en police à largeur fixe, chacun suivi de son alias en italique](docs/explorer-alias.png)

Le dossier ci-dessus contient des notes conceptuelles. La référence est à
gauche, alignée et balayable du regard, et l'alias se lit à côté :
`NC-202607060948`, c'est *Design Science (Research)*, `NC-202607061244`, c'est
*Pensée systémique*. Vous gardez en même temps un identifiant stable et un nom
lisible, sans avoir à choisir entre les deux.

Les deux affichages ne sont que de la décoration. Le fichier sur le disque n'est
pas modifié, son nom non plus : la recherche, le tri, les rétroliens et les
autres plugins continuent de voir exactement ce qui a toujours été là. Coupez
l'option et tout revient à son nom codé.

## ✨ Suggestions

*Module « Suggestions d'annotations ».*

Un panneau latéral propose les notes les plus proches au fil de l'écriture.

Trois moteurs : **lexical** (mots en commun, aucune dépendance), **sémantique**
(le sens, par embeddings locaux) et **hybride**, qui combine les deux et reste
le choix recommandé. Tout est local, hors ligne et gratuit, par **Ollama ou
LM Studio**.

![Le panneau de suggestions, filtré par famille de notes, proposant des notes avec leur score de pertinence](docs/suggestions.gif)

- filtrez le panneau par famille de notes, avec la couleur et l'icône que vous
  leur avez données ;
- **clic droit sur un passage** pour obtenir des suggestions sur ce passage
  seul, et non sur la note entière ;
- **glissez une suggestion** directement dans votre texte pour la citer ;
- le bouton ✨ fait relire les meilleurs candidats par un modèle de langue
  local, à la demande seulement.

⚡ Ce dernier point compte. Le reclassement est de loin le poste le plus lourd du
greffon : il ne part jamais seul, il est borné en longueur de réponse comme en
durée, et rien n'est calculé tant que le panneau n'est pas réellement visible.

## ↩️ Retour vers Zotero

Un bouton dans le lecteur ZotFlow, et une commande, vous ramènent à Zotero au
bon endroit :

- depuis le **lecteur**, Zotero ouvre le même PDF à la page où vous étiez ;
- depuis une **note d'annotation**, Zotero ouvre le PDF et se place sur le
  surlignage même ;
- depuis une **fiche source**, Zotero ouvre sa pièce jointe, ou sélectionne la
  référence s'il n'y en a pas.

## 📚 Bibliographies

**En fin de note.** Ariane relève les sources citées dans le corps et entretient
une bibliographie entre deux marqueurs, à la manière de Zotero dans Word. La
mise en forme est celle que ZotFlow a déjà produite, donc votre style de
citation est respecté. Chaque entrée reçoit un lien cliquable placé à sa suite,
jamais autour, afin de préserver les italiques du style.

Tri par auteur ou par ordre d'apparition, régénération dans la note active ou
dans tout le coffre.

**Par source.** Ariane peut récupérer les travaux qu'une source cite elle-même,
via Crossref et OpenAlex, et les inscrire dans une note dédiée. Renseignez une
adresse électronique et les deux services vous accordent de meilleures limites.

## ⏳ Références en attente

Une référence citée par une de vos annotations mais absente de Zotero n'est pas
perdue. Ariane la garde comme note provisoire et tente de la rattacher à une
vraie fiche Zotero, par auteurs et année.

Les correspondances certaines, où un seul appariement est possible, sont
rattachées sans rien demander. Pour les cas **ambigus**, vous choisissez :
les ignorer, laisser un modèle de langue local trancher, ou être interrogé à
chaque fois. Une décision prise à la main est retenue et jamais reposée, et un
bouton permet d'effacer ces souvenirs.

Une commande traite aussi le cas classique du **2005a et 2005b**, où vous liez
vous-même une référence à la bonne fiche Zotero.

## 👥 Auteurs

Ariane peut tenir une note par auteur, listant ses sources. Les noms d'auteurs
arrivent sous bien des formes : une commande repère les **doublons**, regroupe
les variantes, et vous laisse cocher celles à fusionner et la fiche à conserver.

## 📝 Exporter vers Word

*Module « Export Word ».*

Le point le plus délicat, et le plus abouti : un export `.docx` **avec des
champs Zotero actualisables**, et non du texte figé. Vous rouvrez le document
dans Word, vous cliquez « Actualiser », et Zotero refait la mise en forme.

La mise en page est **pilotée par votre modèle Word**, non par le code. Vous y
posez des jetons, le greffon les remplit :

| Jeton | Rempli par |
|---|---|
| `{{titre}}` | le titre de la note |
| `{{dossier}}` | son dossier, sans numéro de rangement |
| `{{date}}` `{{date:long}}` | sa date de création, courte ou en toutes lettres |
| `{{réf}}` | sa référence, prise dans une propriété ou dans le nom du fichier |
| `{{propriété:clé}}` | une propriété nommée |
| `{{propriétés.nom}}` / `{{propriétés.valeur}}` | un rang répété par propriété restante |
| `{{encadré.titre}}` / `{{encadré.contenu}}` | vos encadrés `> [!info]`, enfermés dans le cadre que vous avez dessiné |

Déplacer un jeton, ajouter une ligne, changer un style, redessiner le cadre :
tout cela se fait dans Word. Une commande **vérifie votre modèle** et vous dit
ce qu'elle y a trouvé, quels jetons elle ne reconnaît pas, et quels gabarits
manquent.

L'export, au passage :

- décale les titres d'un cran, si bien que `##` devient Titre 1, et retire la
  numérotation saisie à la main, laissant Word numéroter seul ;
- transforme les encadrés `> [!info]` en tableau encadré, selon votre modèle ;
- convertit les tableaux markdown, avec filets et vos styles de tableau ;
- retire les crochets des valeurs de propriétés, si bien que `[[Jane Doe]]` sort
  `Jane Doe` ;
- rend insécables les espaces déjà présentes devant `;` `:` `!` `?`, sans jamais
  en ajouter, ce qui laisse adresses et heures intactes ;
- pose le champ de bibliographie Zotero à la fin, pour que vous n'ayez pas à
  l'insérer vous-même.

Sur Mac, avec Word installé, l'export demande s'il faut **ajouter un PDF**. Le
`.docx` reste relié à Zotero ; le PDF, lui, est un document distinct : citations
et bibliographie y sont écrites une fois pour toutes dans le style de votre
modèle, sans commentaires, puis Word l'enregistre. Zotero doit être lancé, et
Obsidian avoir l'accès complet au disque pour reprendre le fichier.

⚠️ Demande pandoc, le filtre Lua de Better BibTeX, et Zotero ouvert.

## ⏱️ Compter le temps

*Module « Temps et activité ».*

Le temps passé dans chaque note, en minutes, reporté en propriété.

La mesure se met en pause dès que le clavier et la souris se taisent, ou que la
fenêtre perd le focus : elle compte le travail effectif, non la présence devant
l'écran. Vous réglez la durée du silence.

Le total de référence est tenu en secondes et la propriété n'en est qu'une vue
arrondie, car arrondir à chaque report, en repartant d'une valeur déjà arrondie,
gonfle le total de plusieurs pour cent. Les écritures sont espacées pour ne pas
agiter la synchronisation, et le temps en attente n'est jamais perdu.

Un **journal quotidien** peut s'écrire au changement de jour, et un élément de
barre d'état affiche le temps de la note en cours, le point plein quand le
compteur tourne, vide en pause. Le journal est une note ordinaire : il reste
cherchable et renvoie au travail dont il rend compte.

```markdown
---
type: journal-temps
date: 2026-08-21
total-minutes: 34
---
# Temps de travail du 2026-08-21

**Total : 34 min** sur 3 note(s).

| Note | Temps |
| --- | --- |
| [[3 - Notes conceptuelles/NC-202608210937]] | 29 min |
| [[3 - Notes conceptuelles/NC-202607231002]] | 4 min |
| [[Modification à apporter au modèle documentaire]] | 1 min |
```

![Le journal quotidien tel qu'Obsidian le rend, avec ses propriétés et le tableau des notes et des minutes](docs/time-journal.png)

Chaque ligne étant un vrai lien, le journal apparaît dans les rétroliens des
notes qu'il cite. Rouvrir une note des mois plus tard vous dit le temps qu'elle
a coûté.

## 🕰️ Chronologie d'activité

*Module « Temps et activité ».*

Ce qui s'est passé dans le coffre, jour par jour : notes **créées** ou
**modifiées**, **captures**, tâches **terminées** ou **abandonnées**,
**canevas & extraits**. Commande *Ouvrir la chronologie d'activité*, ou l'icône
d'horloge du ruban ; la vue s'ouvre dans un onglet.

- **Jour, Semaine, Mois, Année**, avec des flèches pour remonter le temps.
- **Pastilles** pour ne garder qu'un genre : Notes, Tâches, Captures, Canevas &
  extraits.
- Chaque événement a son heure, son genre en couleur, le titre et le chemin de
  la note. Une modification montre **le début de ce qui a changé** et le nombre
  de lignes touchées ; une capture, ses premières lignes ; une tâche, le passage
  de statut (`en cours → terminée`) et, si la note porte une propriété
  `raison` ou `motif`, la raison de l'abandon. Un clic ouvre la note.
- À droite : une **carte de chaleur des dix dernières semaines** (un clic sur
  une case ouvre ce jour), les **comptes par type** de la période (un clic
  filtre), et un **filtre par dossier** de premier niveau.

Le journal est tenu **au fil de l'eau**, par mois, dans le dossier du greffon
(`.obsidian/plugins/ariane/chronologie/`) : jamais dans le coffre, ni
dans les réglages. Deux règles le gardent lisible :

- une modification qui ne touche que l'**entête** n'est pas une activité (le
  compteur de temps réécrit `temps-passe` toutes les cinq minutes) ;
- ce qu'**Ariane écrit elle-même** (atomisation, bibliographies, tableau des
  créneaux) n'en est pas une non plus.

Les modifications d'une même note se fondent en **une séance** tant qu'elles se
suivent à moins d'une demi-heure.

Les **captures** se reconnaissent à leur dossier, déclaré dans les réglages :

```text
Raindrop (bookmark) = Raindrop
MacWhisper (mic) = Transcripts
```

L'icône entre parenthèses est un nom [Lucide](https://lucide.dev), facultatif.
Les mises à jour ultérieures d'une capture (sa propre synchronisation) ne
comptent pas.

**Avant le journal**, la chronologie se reconstitue d'après les dates des
fichiers : création, dernière modification, date d'achèvement des tâches. Ces
événements, sans extrait et à l'heure approximative, s'affichent en **pointillés**.
Réglages : onglet **Temps passé**, section **Chronologie d'activité**.

## 🧹 Outils d'entretien

- **Renommer une propriété** dans tout le coffre. Changer un nom dans les
  réglages ne vaut que pour les écritures à venir : cet outil reporte l'ancienne
  valeur sur la nouvelle. Il compte d'abord, et n'écrase jamais une note qui
  porte déjà la nouvelle propriété.
- **Exporter et importer un profil de réglages**. Les chemins propres à votre
  machine n'y figurent jamais, et un profil importé ne les touche pas.
- **Vérifier le modèle Word**, avant l'export plutôt qu'après.
- **Restaurer** toute note produite qui aurait été modifiée à la main.

## 🗂️ S'adapter à votre organisation

Ariane ne présume rien de votre coffre. Vous décrivez vos **familles de notes**
dans les réglages, avec pour chacune un libellé, un ou plusieurs dossiers, un
préfixe éventuel, et ce qu'Ariane doit en faire : afficher le titre après les
liens, nourrir les suggestions, changer l'apparence dans l'explorateur. Les
lignes se réordonnent au glisser-déposer. Aucun type de note n'est nommé dans le
code.

Un bouton propose les familles de votre coffre et **devine leurs préfixes** à
partir des noms de fichiers. Un autre détecte les dossiers qui jouent chacun des
rôles : où sont rangées les annotations, où vont les notes de lecture, où
tombent les exports, et ainsi de suite.

## ✅ Tâches

*Modules « Tâches », « Canevas » et « Rappels et agendas ».*

Une tâche est **une note** de votre dossier de tâches, nommée d'après un
compteur incrémental habillé par un gabarit : `T-{n:3}` par défaut, soit
`T-001`, `T-002`… Le gabarit se règle dans l'onglet **Tâches** (`{n}` = le
numéro, `{n:3}` = sur trois chiffres, le reste littéral) ; un aperçu montre le
résultat en direct, et un coffre déjà numéroté à l'ancienne (`T26-041`) reprend
la série là où elle en était. Son intitulé va en `aliases`, comme dans vos
autres familles de notes.

Chaque propriété s'écrit **préfixe + nom lisible** (`Tâche - Échéance`), pour
qu'un champ de tâche n'entre jamais en collision avec une propriété de même nom
sur une autre note. Le préfixe et les noms lisibles se règlent dans l'onglet
**Tâches** ; « Masquer le préfixe à l'affichage » le retire des colonnes de
frise, des cartes d'articulation et des en-têtes de colonnes des bases, sans
toucher aux données.

Le formulaire **« Tâches : créer une tâche »** porte un champ **note de travail**,
écrit sous le titre de la note (la note de travail en est le corps, sans titre de section), et tous les champs de
planning dont une **heure** facultative sur l'échéance. Deux propriétés sont
tenues à jour toutes seules, sans se saisir : `Terminée le` suit le statut, et
`Sans échéance` (une case) vaut vrai tant que la tâche n'a pas d'échéance, de
quoi filtrer ou trier une base dessus comme sur n'importe quelle propriété.

### Familles

Une tâche porte un champ `famille`. Les familles vivent dans l'onglet **Dossiers
& familles** : un nom, une couleur, une icône Lucide, les propriétés qu'elles
ajoutent à l'en-tête, une **description** utilisée par l'assistant IA et une
**liste Apple Rappels**. Lecture, production et action sont préchargées.

### Frise (Gantt) et Articulation

Ce sont des **vues de base** (`ariane-frise`, `ariane-articulation`) : elles
respectent le filtre, le tri et le regroupement natifs de Bases, et chaque vue
d'un `.base` garde ses propres réglages.

La colonne de gauche de la **frise** est un tableau à plat : toutes les tâches
traitées pareil, quels que soient leurs liens. L'ordre suit le tri actif (les
tâches ne se rangent sous leur parent qu'en tri par date) ; une **tâche sans
date suit le tri comme les autres**, sa ligne simplement hachurée. Les colonnes
sont celles de la vue de base : on les réordonne en glissant leur en-tête, on
les renomme par vue via *Modifier la propriété…*, on les masque depuis le menu
d'en-tête. Les barres prennent la couleur de la famille, se redimensionnent aux
deux bords, et glisser une fille qui sort des bornes de sa mère étend la mère.
Une tâche dont l'échéance est passée et qui n'est pas terminée reçoit un
**repère d'alerte** sur sa barre, avec un compte dans la barre d'outils.
Survoler une barre révèle sa **lignée** (parents et sous-tâches, reliés par un
trait) sans rien de permanent à l'écran. Le bouton **Exporter** de la barre
d'outils écrit la frise telle qu'affichée (mêmes colonnes, même ordre de
lignes) dans un `.xlsx` du dossier de pièces jointes, et l'ouvre : les colonnes
de données, puis un **damier Gantt** (une colonne par période, l'échelle suit le
zoom courant), barres à la couleur de la famille, en retard en rouge, jalons
marqués ; en-tête et colonnes de données figées, filtre automatique, vraies
dates Excel.

L'**articulation** dessine le graphe des liens. Un trait **gris** est une
composition (parent → sous-tâche), un trait **d'accent** un blocage ; les flèches
contournent la carte cible. Les cartes créées pendant que la vue est ouverte s'y
posent ; les relatives bloquantes et hiérarchiques se replient en badges qu'on
déplie dans le plan.

### Vue calendrier

Une troisième vue de base, `ariane-calendrier` : grille **mois** ou **semaine**.
Les tâches s'y posent sur leurs dates : plage `début → échéance` en journée
entière, ou un **bloc par créneau** si la tâche porte des `Créneaux`. `Créneaux`
est une **liste** (`2026-09-08 14:00-16:00`, …) : une tâche se travaille en
plusieurs sessions. Ariane entretient dans la note un tableau `## Créneaux` avec
les statistiques de durée (sessions, temps planifié, à venir), pour que
l'information reste **autoportée par la note**.

Une **séance** retient, sur un créneau, des sous-tâches prises à n'importe quel
étage de la descendance. Chacune en garde la mémoire dans sa propriété
`Séances` (`2026-11-13 14:00-16:00 T070`, le créneau puis la tâche d'origine),
distincte de ses propres `Créneaux`, et les échelons intermédiaires aussi. Son
tableau de sessions dit alors de chaque ligne si le créneau est **principal**
ou **une séance de** telle tâche. Ces créneaux secondaires suivent la séance
(déplacée, supprimée, sous-tâche retirée) ; ils n'ont ni agenda, ni bloc au
calendrier, et leur temps reste compté dans la tâche d'origine.

Les **pièces jointes d'un événement** (nom, type, taille) paraissent dans sa
carte de survol et dans sa note. Un clic ouvre le fichier, ou l'événement dans
Calendrier si macOS le refuse : ce dossier est protégé, et l'ouverture directe
comme « Importer les pièces jointes » (copie dans le dossier des pièces jointes
du coffre, lien dans la note) demandent d'accorder à Obsidian l'accès complet
au disque. Seuls les documents courants s'ouvrent ou s'importent, jamais un
programme ou un script.

Les **ressources** d'une tâche sont les notes et fichiers dont elle se sert (ce
qu'elle produit va dans `Livrable`), et le temps passé dans ces notes compte pour
elle. Une tâche n'affiche que les champs de sa famille, plus ceux qui sont
remplis. Inutile d'écrire dans la
propriété : bouton `+` sur sa ligne, glisser-déposer depuis l'explorateur ou le
Finder, clic droit sur un fichier, fenêtre de la tâche, ou commande. Un fichier
venu du Finder est copié dans le dossier des pièces jointes.

Chaque **événement** a sa note, créée dès qu'il existe, jusqu'à un an à l'avance,
pour les calendriers choisis (ou à la demande), depuis l'origine du coffre. Elle garde date, horaires,
calendrier, lieu, participants, lien et description, et suit l'agenda ; votre
texte n'est jamais touché. Un événement disparu n'efface rien : après deux
relectures complètes, la note est marquée `supprimé de Calendrier`. Tout s'y relie
par de simples liens : `Événement(s) lié(s)` sur une tâche, `Ressources` sur la
note, `Événement` sur un compte rendu. Une tâche qui **prépare** un événement prend
sa date pour **échéance** et la suit s'il est déplacé ; une tâche qui lui **fait
suite** garde la sienne. Une séance d'une série a sa propre note.

Glisser une carte la reprogramme ; en vue semaine, glisser ou redimensionner
un bloc réécrit ce créneau, Suppr le retire. **Glisser le lien d'une ligne
depuis la colonne de gauche de la frise** (ou un lien `[[T26-001]]` depuis
n'importe où) sur un jour du calendrier ajoute un créneau à l'heure du lâcher.
Empilez frise et calendrier en scindant un volet.

Les cartes reprennent les **propriétés visibles de la base** (comme la frise) :
intitulé, heure, puis une ligne par propriété selon la hauteur du bloc. La
**barre d'outils** est réduite (flèches en icônes, titre cliquable qui ramène à
aujourd'hui, segment Mois/Semaine, bouton **« + Nouveau »**). On **navigue au
trackpad** : deux doigts à l'horizontale font glisser la grille d'une période à
l'autre, calage au relâchement. Le **bandeau « tout le jour »** de la vue
semaine se replie et disparaît quand il est vide. **Clic droit** sur une carte
(statut, priorité, supprimer le créneau, retirer du calendrier) ou sur une case
vide (nouvelle tâche ce jour, coller un lien en créneau). Un clic sur un jour le
sélectionne : « + Nouveau » date alors la tâche sur ce jour.

Pour poser un créneau depuis la frise, on **glisse le lien de la colonne de
gauche** d'une ligne vers un jour du calendrier (les barres SVG ne sont plus
elles-mêmes glissables).

### Liens entre tâches

`Rattachement` donne **un parent** à une tâche ; `Bloquée par` liste ses
bloqueurs. Les deux se posent depuis les formulaires, l'articulation, ou à la
main dans une cellule de base.

- **Les cycles sont refusés** au moment où on les crée, sur le graphe *fusionné*
  : une tâche qui se retrouverait parent *et* bloquée par la même branche est
  écartée, avec un message, quelle que soit l'origine du lien.
- Une mère affiche un **statut « bloquée » dérivé** quand une de ses sous-tâches
  l'est, et gèle son sous-arbre quand elle est elle-même bloquée. Jamais écrit.
- L'**avancement** d'une mère est la moyenne de ses sous-tâches pondérée par leur
  durée (récursif). Jamais écrit.
- La barre d'une mère couvre l'**union** de ses dates propres et de celles de ses
  sous-tâches.

Un jalon ne peut pas être parent. Supprimer une mère rattache ses sous-tâches au
grand-parent, ou les laisse racines.

### Assistant IA

Local (Ollama, LM Studio, Apple Intelligence) ou distant (Mistral, CLI Claude) :
chaque fonction a sa propre IA, choisie dans l'onglet IA des réglages (« L'IA de
chaque fonction » : un fournisseur et un modèle par ligne ; la clé Mistral, la
commande de Claude et l'adresse des services locaux se saisissent une fois, dans
« Comptes et services »). Chaque proposition est **revue avant d'être appliquée**. Commandes et entrées de menu contextuel :

| Fonction | Ce qu'elle fait |
|---|---|
| Structurer un brouillon | un plan indenté → un arbre de tâches (indentation = hiérarchie, « Jalon : » → jalon, « BONUS » → priorité basse, parenthèses gardées en note, aucune date inventée) |
| Découper une tâche | propose des sous-tâches pour la tâche sous le curseur |
| Normaliser les intitulés | réécrit les intitulés dans un style cohérent, en lot, ligne à ligne |
| Vérifier les familles | signale les tâches dont la famille paraît mal choisie |
| Ajouter en langage naturel | une phrase → une tâche, avec un bloqueur rattaché par son nom |
| Résoudre les sources | rapproche la source en clair d'une tâche de lecture d'un `@citekey` |

### Apple Rappels (macOS)

Synchronisation bidirectionnelle via **EventKit**, si bien que toutes les listes
sont vues, y compris celles rangées dans un groupe. Chaque tâche datée devient un
rappel dans la liste de sa famille : titre selon un gabarit (`[{ref}] - {intitule}`
par défaut, jetons `{ref}`, `{intitule}`, `{famille}`), date et heure d'échéance,
priorité, un lien retour vers la note. Cocher un rappel termine la tâche ; un
rappel ajouté à la main dans une liste surveillée devient une nouvelle tâche, ou
se rattache à une tâche existante si son titre en porte la référence. Quand les
deux côtés ont changé, la note fait foi. Tourne à la sauvegarde et sur minuterie
quand la section **Apple Rappels** des réglages l'active ; la première
synchronisation demande l'accès à Rappels.

### Apple Agenda (macOS)

Aussi via **EventKit**, en parallèle et sans se croiser avec les rappels. Chaque
famille peut viser un **calendrier Apple** (plusieurs familles peuvent partager
le même, ou en avoir chacune un) ; une famille sans calendrier n'est pas
synchronisée. Chaque **créneau** d'une tâche devient un **événement** dans ce
calendrier : titre selon un gabarit, un suffixe `(session N)` si la tâche a
plusieurs créneaux, un lien retour vers la note. Déplacer ou redimensionner
l'événement dans Calendar réécrit le créneau (la durée réelle revient dans les
stats) ; le supprimer retire le créneau. La note fait foi si elle a bougé depuis
la dernière synchro. Les événements des calendriers surveillés (y compris ceux
qui ne viennent pas d'Ariane) s'affichent **en fond** de la vue calendrier :
une **barre verticale gauche à la couleur du calendrier**, un clic les ouvre
dans Calendar.app ; un événement et un créneau au même horaire scindent la
colonne. Tourne à la sauvegarde et sur minuterie quand la section **Apple
Agenda** des réglages l'active ; la première synchronisation demande l'accès à
Calendrier.

### Google Agenda

Au choix d'Apple Agenda (Réglages, Tâches, **Agenda en fond**, « Source ») :

- **par l'adresse secrète iCal** d'un agenda : ses événements s'affichent en
  fond du calendrier, en lecture seule, sur tout système ; répétitions,
  exceptions et fuseaux horaires compris ;
- **synchronisé**, par votre propre application Google : chaque créneau
  devient un événement dans le calendrier Google de sa famille, et un
  événement déplacé dans Google déplace le créneau. Le guide pas à pas est
  dans [docs/google-agenda.md](docs/google-agenda.md).

### Google Tasks et Microsoft To Do

Au choix d'Apple Rappels (Réglages, Tâches, **Rappels**, « Destination »), et
sur tout système : les rappels suivent les mêmes règles. Chaque tâche datée
devient une tâche dans la liste de sa famille (créée au besoin), cocher la
termine, une tâche ajoutée à la main dans une liste surveillée devient une
tâche du coffre, et la note fait foi quand les deux côtés ont changé.

- **Google Tasks** passe par le même compte Google que l'agenda synchronisé.
  Il ne garde que le jour de l'échéance : l'heure reste dans la note. Guide :
  [docs/google-agenda.md](docs/google-agenda.md).
- **Microsoft To Do** passe par votre propre application Microsoft. L'heure
  devient l'alerte du rappel, la priorité son importance. Guide :
  [docs/microsoft-todo.md](docs/microsoft-todo.md).

L'identifiant gardé dans la note porte le nom du service : changer de
destination ne fait jamais prendre le rappel de l'un pour celui de l'autre.

### Activité réelle hors d'Obsidian (ActivityWatch)

Le compteur de temps ne voit que les notes. Pour savoir ce qui se passe
ailleurs sur l'ordinateur, Ariane lit [ActivityWatch](https://activitywatch.net),
logiciel libre installé à part, qui relève l'application au premier plan, le
titre de sa fenêtre, l'absence du clavier et, avec son extension, l'onglet actif
du navigateur. Ariane interroge son serveur local (`http://localhost:5600`),
classe ce relevé selon vos **règles** et l'affiche dans la **vue semaine** du
calendrier : une **mince colonne à gauche de chaque jour**, à la couleur de la
catégorie, que les créneaux prévus laissent libre. Le survol donne la catégorie,
les horaires, le temps actif et ce qui l'a occupé (fenêtres, domaines). Le prévu
et le réel se lisent ainsi côte à côte.

Une règle par ligne, la première qui correspond l'emporte :

```text
Notes #7c5cbf = app:Obsidian
Lecture #4f9d69 = app:Zotero, app:Aperçu, .pdf
Rédaction #4a7fd6 = app:Microsoft Word, docs.google.com
Recherche #c08a2e = scholar.google, cairn.info, persee.fr, hal.science
Messagerie = app:Mail, app:Slack, mail.google.com
- = app:loginwindow
```

Un motif est un fragment de texte, sans égard à la casse, cherché dans
l'application, le titre de la fenêtre et l'adresse de la page ; `app:`, `titre:`
ou `url:` le restreint à ce champ, `/…/` en fait une expression régulière. La
couleur est facultative. La catégorie `-` écarte ce qui correspond, et ce
qu'aucune règle ne classe va dans une **catégorie par défaut** (vide : non
affiché).

La journée est découpée en **grains** de cinq minutes ; chacun prend la
catégorie qui l'a le plus occupé. Un créneau réel est borné par la première et
la dernière activité, une interruption plus courte qu'un grain ne le coupe pas,
et un créneau de moins de dix minutes actives est écarté : quatre minutes de
courriel au milieu d'une lecture ne la coupent pas en deux. Les deux durées se
règlent.

**Rien n'est écrit dans le coffre.** Les événements bruts restent en mémoire le
temps de la session ; un jour passé n'est lu qu'une fois, le jour courant toutes
les cinq minutes. Ordinateur seulement. La colonne se masque vue par vue depuis
le menu **Calendriers à afficher**. Réglages : onglet **Temps passé**, section
**Activité hors d'Obsidian**, avec un bouton **Tester** qui dit ce que le serveur
expose.

## ⌨️ Commandes

| Commande | Ce qu'elle fait |
|---|---|
| Atomiser la note source active | une note par annotation |
| Ré-atomiser toutes les sources | tout le coffre |
| Notes de lecture : atomiser les notes-filles Zotero | notes attachées à la référence même |
| Citations : tout replier, tout déplier, replier ou déplier | les pastilles |
| Citations : rafraîchir les libellés | après changement du modèle de citation |
| Bibliographie : régénérer dans la note active, ou dans toutes | bibliographie de fin de note |
| Générer la bibliographie citée de cette source, ou de toutes | via Crossref et OpenAlex |
| Rattacher les références en attente aux sources Zotero | par auteurs et année |
| Lier cette référence à une fiche Zotero | le cas 2005a et 2005b |
| Fusionner les doublons d'auteurs | regroupe les variantes de nom |
| Ouvrir dans Zotero | lecteur, annotation ou source |
| Vérifier le modèle Word | jetons et gabarits |
| Exporter en Word avec citations Zotero | toute la chaîne |
| Temps : écrire le journal du jour, reporter dans les notes | le compteur |
| Panier d'annotations : afficher ou masquer | pour le glisser-déposer |
| Suggestions : ouvrir le panneau, reconstruire l'index | le panneau latéral |
| Tâches : créer une tâche, modifier une tâche | formulaire avec note de travail |
| Tâches : incohérences | cycles, dates contredites, parents concurrents |
| Tâches : structurer un brouillon, découper la tâche active (IA) | plan → arbre de tâches |
| Tâches : normaliser les intitulés, vérifier les familles (IA) | revue en lot |
| Tâches : ajouter (langage naturel, IA) | une phrase → une tâche |
| Tâches : résoudre les sources des tâches de lecture | texte → `@citekey` |
| Tâches : synchroniser les rappels, relever les rappels | bidirectionnel ; Apple Rappels, Google Tasks ou Microsoft To Do |
| Tâches : synchroniser vers Apple Agenda, relever Apple Agenda | créneaux ↔ événements, macOS |

---

## 🔐 Ce que le greffon peut faire sur votre machine

La revue automatique d'Obsidian signale trois accès. Ils sont réels, ils sont
nécessaires, et vous méritez de savoir pourquoi.

**Lancer des programmes** (`child_process`, ordinateur seulement). Rien ne tourne
avant que vous n'employiez la fonction concernée : `pandoc` pour l'**export
Word** (et Word lui-même pour le PDF) ; la ligne de commande `claude` si vous la
choisissez comme **IA** ; `git` pour la **publication du site** ; sur Mac,
`osascript` pour **Rappels**, **Calendrier** et l'activité, de petits outils du
système (`mdls`, `ioreg`, `lsappinfo`, `sips`) pour le suivi du temps, et
`swiftc`, qui compile une fois les aides du **correcteur Apple** et d'**Apple
Intelligence**, dont Ariane porte le code source. Sur téléphone, ces chemins sont
refusés. Ariane ne télécharge jamais de code et ne se met jamais à jour seule.

**Fichiers hors de vos notes** (`fs`, ordinateur seulement). Pandoc travaille sur
de vrais fichiers, dans un dossier temporaire ; le modèle Word, les styles et le
dossier de Zotero sont lus là où ils sont ; le **suivi du temps** peut lire
l'usage de l'iPhone relayé au Mac ; le **pont avec Claude** écrit `~/.ariane-mcp`
et le dossier `.claude` du coffre, seulement quand vous lancez sa commande ; la
**publication** écrit dans le dossier choisi ; la **sauvegarde** écrit une archive
du coffre vers vos destinations, et n'efface que ses propres archives. Ariane
porte les fichiers qu'exigent l'export Word et le pont avec Claude, et les pose
dans son propre dossier.

**Réseau.** Rien n'est contacté avant que vous n'activiez ou ne régliez la fonction :

| Service | Pourquoi | Compte |
|---|---|---|
| Zotero et Better BibTeX, sur l'ordinateur | citations, bibliographie | aucun |
| Ollama, LM Studio, sur l'ordinateur | IA locale et suggestions | aucun |
| ActivityWatch, sur l'ordinateur | chronologie d'activité (lecture seule) | aucun |
| Crossref, OpenAlex | chercher une référence | aucun |
| Mistral | IA, si vous la choisissez : le texte concerné, les titres de fenêtres pour les résumés d'activité | clé d'API |
| Claude, par sa ligne de commande | de même | compte Claude |
| Google (Agenda, Tasks), Microsoft (To Do) | synchronisation des tâches, par votre propre application | le vôtre |
| Adresses iCal que vous indiquez | afficher un agenda | aucun |
| Un serveur WebDAV de votre choix | cahiers Boox, sauvegarde | celui du serveur |

Aucune télémétrie, aucune publicité, et toutes les fonctions sont gratuites.

**Parcours du coffre.** L'atomisation, l'index des suggestions et les
bibliographies doivent savoir quelles notes existent.

**Presse-papiers.** En écriture seulement, et seulement quand vous cliquez sur
un bouton « copier ». Le greffon ne lit jamais ce que vous avez copié ailleurs.

**Stockage local.** Une seule lecture, celle de la langue de votre interface,
pour savoir s'il faut vous parler français ou anglais. Les réglages du greffon
passent par l'API de données d'Obsidian, comme il se doit.

Le code est en un seul fichier lisible et commenté, sans dépendance ni
minification : vous pouvez tout vérifier vous-même.

---

## 💻 Mac, Windows et Linux

Ariane fonctionne sur les trois systèmes. Les programmes externes (pandoc,
Git, le CLI de Claude) sont cherchés aux emplacements usuels de chaque
système, et la base de Zotero est lue par le module SQLite intégré à Node, sans
rien installer.

Restent propres au Mac, et sans effet ailleurs (les réglages le signalent) :
la synchronisation avec Apple Rappels et Apple Agenda, Apple Intelligence, le
correcteur Apple, le temps d'écran de l'iPhone, le relevé des onglets de Safari
et les icônes des applications. Chacune a son intermédiaire :

| Sur Mac | Ailleurs |
|---|---|
| Apple Rappels | Google Tasks ou Microsoft To Do |
| Apple Agenda | Google Agenda (adresse iCal, ou synchronisation) |
| Apple Intelligence (assistant, IA des tâches) | Mistral, Claude ou Ollama |
| Correcteur Apple | La vérification orthographique d'Obsidian (Réglages, Éditeur) |

Un coffre partagé entre un Mac et un PC garde les mêmes réglages : sur le PC,
un réglage « Apple » passe de lui-même à son intermédiaire (Google pour
l'agenda et les rappels ; pour l'IA, Mistral si sa clé est saisie, Claude si
Claude Code est installé, sinon Ollama). Sous Windows, « Ouvrir avec Word »
(PowerPoint, Excel) lance l'application installée par Microsoft 365 ou Office,
et l'export Word trouve draw.io dans « Program Files » pour ses schémas.

Pour l'export Word : installez pandoc (pandoc.org). Python n'est plus
nécessaire.

---

## 📱 Sur iPhone et Android

Ariane se charge aussi dans Obsidian sur téléphone, avec le coffre partagé
par iCloud Drive, Obsidian Sync ou tout autre moyen. Ses réglages sont ceux
de l'ordinateur : rien à refaire.

**Ce qui marche sur le téléphone** : lire et écrire avec vos annotations
(aparté des liens, citations repliables, numérotation des titres et des
figures, typographie), la barre d'édition, les commentaires en marge, les
paragraphes déplaçables, les bibliographies de note, le sommaire de lecture,
les tâches (création, y compris en langage naturel, frise, calendrier, vues
Bases) et l'assistant IA, par Mistral : un téléphone ne fait tourner ni
Claude Code, ni Ollama, ni Apple Intelligence pour un greffon.

**Citer sans glisser-déposer** : la commande « Citations : citer une
annotation… », aussi dans la barre d'édition, ouvre une liste filtrable de
vos annotations et notes de lecture (titre, auteur, année). La citation se
pose comme au dépôt, avant la ponctuation de la phrase où se tient le
curseur. Elle sert aussi sur ordinateur, au clavier.

**Ce qui reste à l'ordinateur** : tout ce qui touche à Zotero (atomisation,
rattachement des références, pages), l'export Word, Claude, la publication
du site, les suggestions, le temps et l'activité, les rappels et agendas, la
mise à jour des schémas draw.io (qui restent visibles comme images). Ces
modules et commandes n'apparaissent pas sur le téléphone.

**Ce que le téléphone ne fait jamais** : réagir aux notes que la
synchronisation apporte de l'ordinateur. Pas de régénération des
annotations, pas de suppression en cascade, pas de journal des tâches, pas
de réécriture des tâches au démarrage : seule la note ouverte, ou celle
qu'Ariane vient d'écrire à votre demande, est réputée changée sur place.
Ainsi le même travail ne se fait pas deux fois, et les deux copies ne se
heurtent pas. Le téléphone ne réécrit pas non plus les réglages partagés
tant que vous ne les changez pas.

---

## 📦 Installation

Ariane ne figure pas dans le catalogue officiel d'Obsidian. Deux voies :

**Par BRAT** ✅ (recommandé, mises à jour automatiques)
1. installez le greffon [BRAT](https://github.com/TfTHacker/obsidian42-brat) ;
2. lancez la commande « BRAT: Add a beta plugin for testing » ;
3. collez `Liotou/obsidian-ariane`.

BRAT suivra les publications de ce dépôt et vous proposera les mises à jour.

**À la main**
Téléchargez `main.js`, `manifest.json` et `styles.css` depuis la
[dernière publication](../../releases/latest) et déposez-les dans
`VotreCoffre/.obsidian/plugins/ariane/`.

### Pour l'export Word
- [pandoc](https://pandoc.org/) ;
- le filtre Lua de [Better BibTeX](https://retorque.re/zotero-better-bibtex/)
  (`pandoc-zotero-live-citemarkers.lua`) ;
- Zotero ouvert, avec Better BibTeX ;
- votre modèle `.docx`, porteur des jetons.

### Pour les suggestions sémantiques
[Ollama](https://ollama.com/) ou [LM Studio](https://lmstudio.ai/), avec un
modèle d'embeddings. `bge-m3` convient bien au français.

---

## 🙏 Remerciements

**[ZotFlow](https://github.com/duanxianpi/zotflow)** d'abord et avant tout. Ariane
ne serait rien sans lui. C'est ZotFlow qui fait vivre Zotero dans Obsidian, et
tout ce que fait Ariane part de ce qu'il dépose. Merci à
[Xianpi Duan](https://github.com/duanxianpi), qui l'a développé.

Merci également à [Better BibTeX](https://retorque.re/zotero-better-bibtex/) et
à son filtre pandoc, sans lequel les citations vivantes dans Word resteraient un
vœu pieux.

---

## ☕ Offrez-moi un café

Si Ariane vous fait gagner du temps, vous pouvez m'offrir un café.

[![Offrez-moi un café](https://img.buymeacoffee.com/button-api/?text=Buy%20me%20a%20coffee&emoji=&slug=liotou&button_colour=FFDD00&font_colour=000000&font_family=Cookie&outline_colour=000000&coffee_colour=ffffff)](https://buymeacoffee.com/liotou)

Je dis en tête de page que ce plugin est écrit en vibe coding avec Claude, et je
le maintiens. Mais un modèle ne sait pas à quoi doit ressembler une note de
lecture, ni pourquoi une citation se place avant le point, ni ce qui casse quand
on régénère une annotation dont on a retouché la paraphrase. Tout cela vient de
mois passés à rédiger ma propre thèse, à tester, à trouver ce qui n'allait pas et
à le dire, encore et encore. Le code n'est pas de moi. Le plugin, si. ☕

---

## ⚖️ Licence

MIT, voir [LICENSE](LICENSE). Ce qui vient d’autres projets : [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md).
