#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Ariane — finition du .docx produit par pandoc.

Pandoc reprend les styles du modèle, mais il écrit sa propre section : les
en-têtes du modèle restent dans le fichier mal référencés, et la première page
distincte est perdue. Il écrase aussi les préférences Zotero du modèle, si bien
que Word ne reconnaît plus un « document Zotero » et refuse d'actualiser.

Ce script répare ces points en retouchant le document produit — jamais en le
regénérant, ce qui détruirait les champs Zotero.

Usage : finition.py document.docx ordres.json
  ordres.json = {"modele": "/chemin/Modèle exportation word.docx",
                 "valeurs": {"titre": "...", "dossier": "...",
                             "date": "17/08/2026",
                             "date:long": "Lundi 17 août 2026", "réf": ""},
                 "proprietes": [["Statut", "brouillon"], ...],
                 "styleEnteteTableau": "Titre de tableau",
                 "styleCelluleTableau": "Champ de tableau"}

Le greffon ne sait pas où vont les données : c'est le MODÈLE qui le dit, par
des jetons {{…}} posés dans ses cellules. Voir plus bas la liste des jetons.
"""

import io
import json
import os
import random
import re
import shutil
import string
import sys
import unicodedata
import xml.etree.ElementTree as ET
import zipfile


# --------------------------------------------------------------------------
# Petits outils XML
#
# On travaille sur le texte du XML plutôt que sur un arbre : ElementTree ne
# réécrit que les espaces de noms qu'il croit utiles, ce qui casse l'attribut
# mc:Ignorable des en-têtes de Word. Les fonctions ci-dessous suffisent à
# retrouver les éléments d'un niveau donné, imbrications comprises.
# --------------------------------------------------------------------------

def elements(xml, nom, depart=0, fin=None):
    """Rend les couples (début, fin) des éléments « nom » du premier niveau
    rencontré à partir de « depart ». Les éléments de même nom imbriqués dans
    l'un d'eux ne sont pas rendus."""
    if fin is None:
        fin = len(xml)
    ouvre = re.compile(r"<%s(?=[\s/>])" % re.escape(nom))
    ferme = re.compile(r"</%s>" % re.escape(nom))
    trouves = []
    i = depart
    while True:
        m = ouvre.search(xml, i, fin)
        if not m:
            return trouves
        try:
            j = xml.index(">", m.end())
        except ValueError:
            return trouves
        if xml[j - 1] == "/":            # élément auto-fermant
            trouves.append((m.start(), j + 1))
            i = j + 1
            continue
        profondeur, k = 1, j + 1
        while profondeur:
            a = ouvre.search(xml, k, fin)
            b = ferme.search(xml, k, fin)
            if not b:
                return trouves
            if a and a.start() < b.start():
                ja = xml.index(">", a.end())
                if xml[ja - 1] != "/":
                    profondeur += 1
                k = ja + 1
            else:
                profondeur -= 1
                k = b.end()
        trouves.append((m.start(), k))
        i = k


def echapper(t):
    return (str(t).replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;"))


def desechapper(t):
    return (t.replace("&lt;", "<").replace("&gt;", ">")
             .replace("&quot;", '"').replace("&apos;", "'").replace("&amp;", "&"))


# <w:t[^>]*> attraperait aussi <w:tcPr> et <w:tab/> : la balise de texte
# s'écrit <w:t> ou <w:t suivi d'une espace.
BALISE_TEXTE = r"<w:t(?:\s[^>]*)?>"


def texte_de(xml):
    """Texte visible d'un fragment : le contenu des <w:t>, rien d'autre."""
    return desechapper("".join(
        re.findall(BALISE_TEXTE + r"(.*?)</w:t>", xml, re.S)))


def normaliser(t):
    """« Réf. » et « ref » se rejoignent : minuscules, sans accent ni ponctuation."""
    t = unicodedata.normalize("NFD", str(t))
    t = "".join(c for c in t if unicodedata.category(c) != "Mn")
    return re.sub(r"[^a-z0-9]+", "", t.lower())


# --------------------------------------------------------------------------
# Styles
# --------------------------------------------------------------------------

def styles_du_docx(pieces):
    """Rend un dictionnaire { nom en minuscules ou id : styleId }."""
    xml = pieces.get("word/styles.xml", b"").decode("utf-8")
    table = {}
    for m in re.finditer(r'<w:style\b[^>]*?w:styleId="([^"]+)"[^>]*?>(.*?)</w:style>', xml, re.S):
        sid, corps = m.group(1), m.group(2)
        nm = re.search(r'<w:name\s+w:val="([^"]*)"', corps)
        if nm:
            nom = nm.group(1).strip().lower()
            table[nom] = sid
            table.setdefault(nom.replace(" ", ""), sid)
        table.setdefault(sid.lower(), sid)
    return table


def identifiant(table, voulu, defaut=""):
    """Word attend un styleId, jamais le nom affiché du style.

    Le modèle français range « Corps de texte » sous le nom anglais « Body
    Text » : seul l'identifiant porte le libellé français, et il s'écrit sans
    espaces (« Corpsdetexte »). On essaie donc aussi la forme compactée.
    """
    if not voulu:
        return defaut
    v = str(voulu).strip().lower()
    return table.get(v) or table.get(v.replace(" ", "")) or defaut or voulu


# Les styles que pandoc invente, par rôle d'Ariane (réglage exportRoles). Les
# légendes, titres de tableaux et cases de tableau ont leur propre passe.
ROLES_PANDOC = {
    "BodyText": "corps", "FirstParagraph": "corps", "Compact": "corps",
    "Heading1": "titre1", "Heading2": "titre2", "Heading3": "titre3", "Heading4": "titre4",
    "BlockText": "citation",
}


def correspondances_des_roles(roles):
    """{ style de pandoc : nom de style du modèle } d'après les rôles."""
    out = {}
    for pandoc, role in ROLES_PANDOC.items():
        v = str((roles or {}).get(role) or "").strip()
        if v:
            out[pandoc] = v
    return out


# Une installation d'avant les rôles envoie encore « styles » et les
# « style…Tableau » : on en tire les rôles.
def roles_des_ordres(ordres):
    if ordres.get("roles"):
        return ordres["roles"]
    m = ordres.get("styles") or {}
    r = {"corps": m.get("BodyText", ""), "citation": m.get("BlockText", ""),
         "legende": m.get("ImageCaption", ""), "titreTableau": m.get("TableCaption", ""),
         "tableau": ordres.get("styleTableau", ""),
         "enteteTableau": ordres.get("styleEnteteTableau", ""),
         "caseTableau": ordres.get("styleCelluleTableau", "")}
    for n in (1, 2, 3, 4):
        r["titre%d" % n] = m.get("Heading%d" % n, "")
    return r


def remapper_styles(doc, table, correspondances):
    """Remplace les styles inventés par pandoc par ceux du modèle."""
    if not correspondances:
        return doc, 0
    conv = {}
    for depuis, vers in correspondances.items():
        cible = identifiant(table, vers)
        if cible:
            conv[depuis] = cible
    if not conv:
        return doc, 0
    n = [0]

    def sur_style(m):
        a = m.group(1)
        if a in conv:
            n[0] += 1
            return '<w:pStyle w:val="%s"/>' % conv[a]
        return m.group(0)

    return re.sub(r'<w:pStyle w:val="([^"]+)"\s*/>', sur_style, doc), n[0]


# --------------------------------------------------------------------------
# Styles des rôles absents du modèle
#
# Les figures et les tableaux sont numérotés et mis en forme par le filtre
# pandoc/ariane.lua, par des styles de rôle (« Figure », « Légende de
# figure », « Légende de tableau », « Tableau académique »…). Un style que le
# modèle n'a pas, pandoc le crée nu (hérité du corps de texte) ou pas du tout
# (styles de tableau, de cases) : on y met la définition fournie par Ariane
# (réglage exportRoles, DEFINITIONS_STYLES), dans le document produit
# seulement. Un style que le modèle définit n'est jamais touché.
# --------------------------------------------------------------------------

def compacter(nom):
    return re.sub(r"\s+", "", str(nom or ""))


def noms_du_modele(chemin_modele):
    """Les noms (et formes compactées) des styles du modèle, en minuscules."""
    if not chemin_modele or not os.path.exists(chemin_modele):
        return set()
    with zipfile.ZipFile(chemin_modele) as z:
        t = styles_du_docx({"word/styles.xml": z.read("word/styles.xml")})
    return set(t.keys())


def definition_style(d, sid, base):
    return ('<w:style w:type="%s" w:customStyle="1" w:styleId="%s"><w:name w:val="%s"/>%s<w:qFormat/>%s</w:style>'
            % (d.get("type", "paragraph"), sid, echapper(d["nom"]),
               ('<w:basedOn w:val="%s"/>' % base) if base else "", d.get("corps", "")))


def installer_styles(pieces, noms_modele, definitions):
    """Installe dans le document les styles de rôle que le modèle n'a pas.
    Rend le nombre de styles installés."""
    xml = pieces.get("word/styles.xml", b"").decode("utf-8")
    if not xml or not definitions:
        return 0
    n = 0
    for d in definitions:
        nom = str(d.get("nom") or "").strip()
        if not nom:
            continue
        cle = nom.lower()
        if cle in noms_modele or cle.replace(" ", "") in noms_modele:
            continue
        table = styles_du_docx({"word/styles.xml": xml.encode("utf-8")})
        sid = table.get(cle) or compacter(nom)
        base = table.get(str(d.get("base") or "").lower(), "")
        neuf = definition_style(d, sid, base)
        ancien = re.search(r'<w:style\b[^>]*w:styleId="%s"[^>]*>.*?</w:style>' % re.escape(sid), xml, re.S)
        if ancien:
            xml = xml[:ancien.start()] + neuf + xml[ancien.end():]
        else:
            xml = xml.replace("</w:styles>", neuf + "</w:styles>", 1)
        n += 1
    pieces["word/styles.xml"] = xml.encode("utf-8")
    return n


# --------------------------------------------------------------------------
# Préférences Zotero
#
# Le module Zotero de Word ne reconnaît un document que s'il y trouve ses
# préférences, rangées dans docProps/custom.xml sous ZOTERO_PREF_1, _2, …
# Pandoc n'écrit pas ces propriétés pour le .docx : le filtre Lua ne les pose
# que pour l'ODT. Sans elles, « Actualiser » répond « Vous devez insérer une
# citation avant d'effectuer cette opération ». On recopie donc celles du
# modèle, en renouvelant seulement l'identifiant de session.
# --------------------------------------------------------------------------

TAILLE_TRANCHE = 255      # découpe retenue par Zotero, relevée dans le modèle
FMTID = "{D5CDD505-2E9C-101B-9397-08002B2CF9AE}"


def prefs_du_modele(chemin_modele):
    """Rend la chaîne <data …>…</data> des préférences Zotero du modèle."""
    if not chemin_modele or not os.path.exists(chemin_modele):
        return ""
    try:
        with zipfile.ZipFile(chemin_modele) as z:
            xml = z.read("docProps/custom.xml").decode("utf-8")
    except (KeyError, zipfile.BadZipFile):
        return ""
    tranches = re.findall(
        r'name="ZOTERO_PREF_(\d+)"[^>]*>\s*<vt:lpwstr>(.*?)</vt:lpwstr>', xml, re.S)
    if not tranches:
        return ""
    tranches.sort(key=lambda t: int(t[0]))
    return desechapper("".join(t[1] for t in tranches))


def session_neuve(data):
    """Chaque document doit porter sa propre session : deux documents ouverts
    sous le même identifiant se confondraient du point de vue de Zotero."""
    jeton = "".join(random.choice(string.ascii_letters + string.digits)
                    for _ in range(8))
    return re.sub(r'(<session id=")[^"]*(")', r"\g<1>%s\g<2>" % jeton, data, count=1)


def injecter_prefs_zotero(pieces, data):
    """Inscrit les préférences dans docProps/custom.xml, en tranches de 255
    caractères, avec des pid uniques et consécutifs."""
    if not data:
        return 0
    xml = pieces.get("docProps/custom.xml", b"").decode("utf-8")
    if not xml.strip():
        xml = ('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\r\n'
               '<Properties xmlns="http://schemas.openxmlformats.org/officeDocument'
               '/2006/custom-properties" xmlns:vt="http://schemas.openxmlformats.org'
               '/officeDocument/2006/docPropsVTypes"></Properties>')

    # On retire les propriétés Zotero déjà présentes, y compris la propriété
    # vide « zotero » que pandoc laisse derrière lui, avant de poser les nôtres.
    xml = re.sub(r'<property\b[^>]*name="(?:ZOTERO_PREF_\d+|zotero)"[^>]*>.*?</property>',
                 "", xml, flags=re.S)

    pids = [int(p) for p in re.findall(r'\bpid="(\d+)"', xml)]
    pid = max(pids) + 1 if pids else 2

    tranches = [data[i:i + TAILLE_TRANCHE]
                for i in range(0, len(data), TAILLE_TRANCHE)]
    ajouts = []
    for n, tranche in enumerate(tranches, start=1):
        ajouts.append('<property fmtid="%s" pid="%d" name="ZOTERO_PREF_%d">'
                      '<vt:lpwstr>%s</vt:lpwstr></property>'
                      % (FMTID, pid, n, echapper(tranche)))
        pid += 1

    xml = xml.replace("</Properties>", "".join(ajouts) + "</Properties>", 1)
    pieces["docProps/custom.xml"] = xml.encode("utf-8")
    return len(tranches)


# --------------------------------------------------------------------------
# La section du modèle
#
# Le modèle désigne header2.xml comme en-tête « default » — l'en-tête
# principal, celui au bandeau et aux logos, qui se répète à chaque page — et
# header1.xml en « even », inerte puisque le modèle n'active pas les en-têtes
# pairs et impairs. Il n'y a pas de <w:titlePg/>. Pandoc écrit sa propre
# section : on y rétablit exactement les références du modèle, sans rien
# inventer.
# --------------------------------------------------------------------------

def cibles_des_relations(rels):
    """Rend { rId : nom de fichier } pour les en-têtes et les pieds."""
    return dict(re.findall(
        r'<Relationship Id="([^"]+)"[^>]*Target="((?:header|footer)\d+\.xml)"', rels))


def section_du_modele(chemin_modele):
    """Rend ([(genre, type, fichier)], titlePg) tels que le modèle les pose."""
    if not chemin_modele or not os.path.exists(chemin_modele):
        return [], False
    try:
        with zipfile.ZipFile(chemin_modele) as z:
            doc = z.read("word/document.xml").decode("utf-8")
            rels = z.read("word/_rels/document.xml.rels").decode("utf-8")
    except (KeyError, zipfile.BadZipFile):
        return [], False
    cibles = cibles_des_relations(rels)
    sect = re.search(r"(?s)<w:sectPr\b.*?</w:sectPr>", doc)
    if not sect:
        return [], False
    bloc = sect.group(0)
    refs = []
    for genre, attrs in re.findall(r"<w:(header|footer)Reference\b([^>]*)/>", bloc):
        typ = re.search(r'w:type="([^"]+)"', attrs)
        rid = re.search(r'r:id="([^"]+)"', attrs)
        if typ and rid and rid.group(1) in cibles:
            refs.append((genre, typ.group(1), cibles[rid.group(1)]))
    return refs, "<w:titlePg/>" in bloc


def rattacher_entetes(doc, rels, refs_modele, titlepg):
    """Rétablit dans la section de pandoc les références du modèle."""
    if not refs_modele:
        return doc, []
    par_fichier = {v: k for k, v in cibles_des_relations(rels).items()}
    refs, resume = [], []
    for genre, typ, fichier in refs_modele:
        rid = par_fichier.get(fichier)
        if not rid:
            continue
        refs.append('<w:%sReference w:type="%s" r:id="%s"/>' % (genre, typ, rid))
        resume.append("%s=%s" % (typ, fichier))

    def sur_sect(m):
        bloc = m.group(0)
        # On efface les références de pandoc avant d'inscrire celles du modèle :
        # les compléter au cas par cas produisait des doublons.
        bloc = re.sub(r"<w:(?:header|footer)Reference\b[^>]*/>", "", bloc)
        bloc = re.sub(r"<w:titlePg\s*/>", "", bloc)
        bloc = re.sub(r"(<w:sectPr\b[^>]*>)", r"\1" + "".join(refs), bloc, count=1)
        if titlepg:
            bloc = bloc.replace("</w:sectPr>", "<w:titlePg/></w:sectPr>")
        return bloc

    return re.sub(r"(?s)<w:sectPr\b.*?</w:sectPr>", sur_sect, doc), resume


# --------------------------------------------------------------------------
# Les jetons du modèle
#
# Les consignes vivent dans le modèle Word, pas dans le greffon.
# Partout où le modèle attend une donnée, il porte un jeton entre doubles
# accolades ; la finition le remplace, sans rien connaître de la mise en page.
# Ajouter un rang au modèle avec un nouveau jeton suffit : le code ne bouge pas.
#
#   {{titre}}               titre de la note
#   {{dossier}}             dossier du coffre, sans son numéro de rangement
#   {{date}}                date de création, 17/08/2026
#   {{date:long}}           date de création, Lundi 17 août 2026
#   {{réf}}                 référence de la note, si elle existe
#   {{propriété:clé}}       une propriété nommée de l'en-tête de la note
#   {{propriétés.nom}}      dans un rang répétable : le nom de la propriété
#   {{propriétés.valeur}}   dans le même rang : sa valeur
#
# Un rang qui porte {{propriétés.…}} est cloné autant de fois qu'il reste de
# propriétés, et disparaît s'il n'en reste aucune. Un jeton inconnu s'efface.
# Une cellule ou un paragraphe portant un champ Word — « Page » et ses champs
# PAGE et NUMPAGES — n'est jamais touché.
# --------------------------------------------------------------------------

JETON = re.compile(r"\{\{\s*([^{}]+?)\s*\}\}")

# Jetons rencontrés dans le modèle et que le greffon ne sait pas honorer. Ils
# sont effacés du document, mais jamais en silence.
JETONS_INCONNUS = set()
PREFIXE_REPETE = "proprietes."

# <w:p> ne s'imbrique jamais : une expression paresseuse suffit à les isoler.
RE_PARAGRAPHE = re.compile(r"(?s)<w:p(?:\s[^>]*)?/>|<w:p(?:\s[^>]*)?>.*?</w:p>")


def cle_jeton(t):
    """« Réf. » et « ref », « Propriétés.nom » et « proprietes.nom » se
    rejoignent : sans accent, en minuscules, sans espaces."""
    t = unicodedata.normalize("NFD", str(t))
    t = "".join(c for c in t if unicodedata.category(c) != "Mn")
    return re.sub(r"\s+", "", t.lower())


def cles_du_fragment(xml):
    """Les jetons d'un fragment, lus sur son TEXTE et non sur son XML.

    Dès que le modèle est retouché dans Word, Word scinde les jetons en
    plusieurs runs et y glisse ses marques de correction :
    « <w:r><w:t>{{</w:t></w:r><w:proofErr/><w:r><w:t>encadré.titre</w:t></w:r> ».
    Un jeton saisi dans Word ne se retrouve donc jamais d'un seul tenant dans le
    XML : le chercher là serait perdre le gabarit au premier remaniement."""
    return {cle_jeton(m.group(1)) for m in JETON.finditer(texte_de(xml))}


def cellule_a_champ(fragment):
    return (("fldChar" in fragment) or ("<w:fldSimple" in fragment)
            or ("<w:sdt>" in fragment))


def remplacer_texte(fragment, texte):
    """Met « texte » dans le fragment — cellule ou paragraphe — sans toucher à
    sa mise en forme : on reprend le premier run porteur de texte, on garde ses
    rPr, on efface les suivants. Un paragraphe reste toujours un paragraphe."""
    runs = elements(fragment, "w:r")
    porteurs = [(a, b) for a, b in runs
                if re.search(BALISE_TEXTE, fragment[a:b])
                and "instrText" not in fragment[a:b]]
    if porteurs:
        a, b = porteurs[0]
        rpr = re.search(r"<w:rPr>.*?</w:rPr>", fragment[a:b], re.S)
        neuf = ('<w:r>%s<w:t xml:space="preserve">%s</w:t></w:r>'
                % (rpr.group(0) if rpr else "", echapper(texte)))
        sortie = fragment
        for c, d in reversed(porteurs[1:]):      # de la fin vers le début,
            sortie = sortie[:c] + sortie[d:]     # pour ne pas décaler a et b
        return sortie[:a] + neuf + sortie[b:]

    # Fragment sans run : on en insère un après les propriétés du paragraphe.
    fin_pr = fragment.find("</w:pPr>")
    if fin_pr != -1:
        pos = fin_pr + len("</w:pPr>")
    else:
        pos = fragment.index(">") + 1
    run = '<w:r><w:t xml:space="preserve">%s</w:t></w:r>' % echapper(texte)
    return fragment[:pos] + run + fragment[pos:]


def tous_les_elements(xml, nom):
    """Les éléments « nom » à toute profondeur, imbrications comprises."""
    trouves = []

    def descendre(a, b):
        for x, y in elements(xml, nom, a, b):
            trouves.append((x, y))
            descendre(x + 1, y)

    descendre(0, len(xml))
    return trouves


def substituer_paragraphes(xml, valeurs, effacer_inconnus=True):
    """Remplace les jetons dans chaque paragraphe. Rend (xml, nombre posé)."""
    poses = [0]
    inconnus = set()

    def sur_paragraphe(m):
        para = m.group(0)
        if "{{" not in para or cellule_a_champ(para):
            return para
        texte = texte_de(para)
        if "{{" not in texte:
            return para
        touche = [False]

        def sur_jeton(j):
            cle = cle_jeton(j.group(1))
            if cle in valeurs:
                touche[0] = True
                poses[0] += 1
                return valeurs[cle]
            if effacer_inconnus:
                touche[0] = True
                inconnus.add(cle)
                return ""
            return j.group(0)

        neuf = JETON.sub(sur_jeton, texte)
        return remplacer_texte(para, neuf) if touche[0] else para

    resultat = RE_PARAGRAPHE.sub(sur_paragraphe, xml)
    if inconnus:
        JETONS_INCONNUS.update(inconnus)
    return resultat, poses[0]


def nettoyer_clone(xml):
    """Un fragment recopié ne doit emporter ni signets — leurs identifiants
    entreraient en conflit avec ceux de pandoc — ni identifiants de révision."""
    xml = re.sub(r"<w:bookmark(?:Start|End)\b[^>]*/>", "", xml)
    return re.sub(r'\sw14:(?:paraId|textId)="[^"]*"', "", xml)


def repeter_rangs(xml, proprietes):
    """Clone le rang portant {{propriétés.…}}, une fois par propriété."""
    rangs = tous_les_elements(xml, "w:tr")
    cibles = [(a, b) for a, b in rangs
              if any(c.startswith(PREFIXE_REPETE) for c in cles_du_fragment(xml[a:b]))]
    if not cibles:
        return xml, 0
    # Un rang extérieur contient les rangs du tableau qu'il abrite : on ne
    # garde que les plus intérieurs, seuls à répéter.
    cibles = [(a, b) for a, b in cibles
              if not any((c, d) != (a, b) and a <= c and d <= b for c, d in cibles)]

    poses = 0
    for a, b in sorted(cibles, reverse=True):
        gabarit = nettoyer_clone(xml[a:b])
        clones = []
        for nom, valeur in proprietes:
            copie, _ = substituer_paragraphes(
                gabarit,
                {PREFIXE_REPETE + "nom": str(nom),
                 PREFIXE_REPETE + "valeur": str(valeur)},
                effacer_inconnus=False)
            clones.append(copie)
            poses += 1
        xml = xml[:a] + "".join(clones) + xml[b:]
    return xml, poses


def remplir_gabarit(xml, valeurs, proprietes):
    """Répète les rangs, puis substitue les jetons. Rend (xml, rangs, jetons)."""
    xml, rangs = repeter_rangs(xml, proprietes)
    xml, jetons = substituer_paragraphes(xml, valeurs)
    return xml, rangs, jetons


# --------------------------------------------------------------------------
# En-tête secondaire — le tableau « Propriétés du document »
#
# Ce n'est pas un en-tête au sens de Word : c'est le premier bloc du corps,
# donc il n'apparaît que sur la première page. Le document de référence de
# pandoc ne transporte que des styles, jamais de structure : on recopie donc
# le gabarit depuis le modèle, jetons compris, et on le remplit.
# --------------------------------------------------------------------------

# Ce que chaque jeton consomme dans l'en-tête de la note. Si le modèle porte
# {{date}}, la propriété « date » ne revient pas dans les rangs répétés ; s'il
# ne le porte pas, elle y revient. C'est donc encore le modèle qui décide, le
# greffon ne faisant que dire ce que chaque jeton désigne.
CONSOMME = {
    "titre": ("titre", "aliases"),
    "dossier": ("type",),
    "date": ("date",),
    "date:long": ("date",),
    "ref": ("ref", "reference"),
}


def jetons_du_modele(chemin_modele, gabarits=None):
    """Les jetons réellement posés : ceux des en-têtes et des pieds, et ceux du
    seul tableau des propriétés. La légende en fin de modèle cite les jetons
    pour les expliquer : elle ne doit pas être prise pour une consigne."""
    if not chemin_modele or not os.path.exists(chemin_modele):
        return set()
    morceaux = [g["tbl"] for g in (gabarits or {}).values() if g]
    try:
        with zipfile.ZipFile(chemin_modele) as z:
            for nom in z.namelist():
                if re.match(r"word/(?:header|footer)\d+\.xml$", nom):
                    morceaux.append(z.read(nom).decode("utf-8"))
    except zipfile.BadZipFile:
        return set()
    poses = set()
    for xml in morceaux:
        poses |= cles_du_fragment(xml)
    return poses


def filtrer_proprietes(proprietes, jetons):
    """Retire des rangs répétés les propriétés que le modèle place déjà.

    La comparaison passe par normaliser(), qui efface aussi les traits d'union :
    « temps-passe » dans le jeton et « Temps passe » dans le libellé désignent
    la même propriété."""
    prises = set()
    for jeton in jetons:
        for cle in CONSOMME.get(jeton, ()):
            prises.add(normaliser(cle))
        if jeton.startswith("propriete:"):
            prises.add(normaliser(jeton.split(":", 1)[1]))
    return [(e, v) for e, v in proprietes if normaliser(e) not in prises]


PREFIXE_ENCADRE = "encadre."

# Le vocabulaire que le greffon sait honorer. Tout jeton hors de cette liste
# est signalé : le modèle se retouche dans Word, et une faute de frappe
# dans un jeton s'effacerait sans bruit si l'on ne la disait pas.
VOCABULAIRE = {
    "titre", "dossier", "date", "date:long", "ref",
    "proprietes.nom", "proprietes.valeur",
    "encadre.titre", "encadre.contenu",
}
PREFIXE_NOMME = "propriete:"


def jeton_connu(cle):
    return cle in VOCABULAIRE or cle.startswith(PREFIXE_NOMME)


def controler_modele(chemin_modele):
    """Rend (constats, anomalies). Le modèle est la source des consignes : s'il
    se dérègle, tout le reste se dérègle en silence. On le dit."""
    constats, anomalies = [], []
    if not chemin_modele or not os.path.exists(chemin_modele):
        return constats, ["modèle introuvable : %s" % (chemin_modele or "—")]
    try:
        with zipfile.ZipFile(chemin_modele) as z:
            noms = z.namelist()
            entetes = {n: z.read(n).decode("utf-8") for n in noms
                       if re.match(r"word/(?:header|footer)\d+\.xml$", n)}
    except zipfile.BadZipFile:
        return constats, ["modèle illisible (archive endommagée)"]

    gabarits = gabarits_du_modele(chemin_modele)
    for genre, libelle in (("proprietes", "tableau des propriétés"),
                           ("encadre", "gabarit d'encadré")):
        if gabarits[genre]:
            cles = sorted(cles_du_fragment(gabarits[genre]["tbl"]))
            constats.append("%s : trouvé, jetons %s" % (libelle, ", ".join(cles)))
        else:
            anomalies.append("%s : ABSENT du corps du modèle" % libelle)

    for nom, xml in sorted(entetes.items()):
        cles = sorted(cles_du_fragment(xml))
        if cles:
            constats.append("%s : jetons %s" % (nom.split("/")[-1], ", ".join(cles)))

    toutes = set()
    for g in gabarits.values():
        if g:
            toutes |= cles_du_fragment(g["tbl"])
    for xml in entetes.values():
        toutes |= cles_du_fragment(xml)
    inconnus = sorted(c for c in toutes if not jeton_connu(c))
    if inconnus:
        anomalies.append("jetons non reconnus, qui seront effacés : %s"
                         % ", ".join("{{%s}}" % c for c in inconnus))

    if not prefs_du_modele(chemin_modele):
        anomalies.append("préférences Zotero (ZOTERO_PREF) absentes du modèle : "
                         "Word refusera d'actualiser les citations")
    refs, _ = section_du_modele(chemin_modele)
    if not refs:
        anomalies.append("aucune référence d'en-tête dans la section du modèle")
    else:
        constats.append("section : %s" % ", ".join("%s=%s" % (t, f) for _, t, f in refs))
    return constats, anomalies


# Les gabarits du modèle se désignent de deux façons :
#   - balisés (étape 3 de la refonte, 2026-11-28) : un contrôle de contenu
#     Word étiqueté « ariane:proprietes » ou « ariane:encadre » enveloppe le
#     tableau. Word l'affiche, avec son titre, à qui ouvre le modèle ;
#   - à défaut, reconnus aux jetons qu'ils portent ({{propriétés.…}},
#     {{encadre.…}}), comme avant.
# La commande « Baliser les gabarits » (--baliser-modele) passe un modèle de la
# seconde forme à la première.
GENRES_GABARIT = {
    "proprietes": "Ariane : tableau des propriétés",
    "encadre": "Ariane : encadré",
}


def corps_du_modele(chemin_modele):
    """Le document.xml du modèle et le début de son corps, ou (None, -1)."""
    if not chemin_modele or not os.path.exists(chemin_modele):
        return None, -1
    try:
        with zipfile.ZipFile(chemin_modele) as z:
            doc = z.read("word/document.xml").decode("utf-8")
    except (KeyError, zipfile.BadZipFile):
        return None, -1
    return doc, doc.find("<w:body>")


def tableaux_balises(doc, corps):
    """{ genre : (début, fin) du tableau } des gabarits balisés."""
    out = {}
    for a, b in elements(doc, "w:sdt", corps):
        frag = doc[a:b]
        tete = frag[:frag.find("<w:sdtContent>")] if "<w:sdtContent>" in frag else frag
        m = re.search(r'<w:tag w:val="ariane:(\w+)"\s*/>', tete)
        if not m or m.group(1) not in GENRES_GABARIT or m.group(1) in out:
            continue
        tbls = elements(doc, "w:tbl", a, b)
        if tbls:
            out[m.group(1)] = tbls[0]
    return out


def tableaux_par_jetons(doc, corps):
    """{ genre : (début, fin) du tableau } reconnus aux jetons qu'ils portent."""
    out = {}
    for a, b in elements(doc, "w:tbl", corps):
        cles = cles_du_fragment(doc[a:b])
        if not cles:
            continue
        genre = ("encadre" if any(c.startswith(PREFIXE_ENCADRE) for c in cles)
                 else "proprietes")
        out.setdefault(genre, (a, b))
    return out


def gabarits_du_modele(chemin_modele):
    """Extrait du corps du modèle ses gabarits de tableau : balisés d'abord,
    sinon reconnus à leurs jetons. Chaque gabarit emporte le paragraphe qui
    le suit : sans lui, deux tableaux voisins se colleraient dans Word."""
    vide = {"proprietes": None, "encadre": None}
    doc, corps = corps_du_modele(chemin_modele)
    if doc is None or corps == -1:
        return vide
    gabarits = dict(vide)
    balises = tableaux_balises(doc, corps)
    jetons = tableaux_par_jetons(doc, corps)
    for genre in vide:
        pos = balises.get(genre) or jetons.get(genre)
        if not pos:
            continue
        a, b = pos
        tbl = nettoyer_clone(doc[a:b])
        suivants = elements(doc, "w:p", b)
        para = nettoyer_clone(doc[suivants[0][0]:suivants[0][1]]) if suivants else ""
        gabarits[genre] = {
            "tbl": tbl, "para": para, "balise": genre in balises,
            "numids": sorted(set(re.findall(r'<w:numId w:val="(\d+)"', tbl))),
        }
    return gabarits


def etat_gabarits(chemin_modele):
    """{ genre : 'balise' | 'jetons' | 'absent' }."""
    doc, corps = corps_du_modele(chemin_modele)
    if doc is None or corps == -1:
        return {g: "absent" for g in GENRES_GABARIT}
    balises = tableaux_balises(doc, corps)
    jetons = tableaux_par_jetons(doc, corps)
    return {g: ("balise" if g in balises else "jetons" if g in jetons else "absent")
            for g in GENRES_GABARIT}


def baliser_modele(chemin_modele):
    """Enveloppe d'un contrôle de contenu étiqueté chaque gabarit reconnu à
    ses jetons et pas encore balisé (la copie de sauvegarde est faite par
    Ariane avant l'appel). Rend le nombre de gabarits balisés."""
    doc, corps = corps_du_modele(chemin_modele)
    if doc is None or corps == -1:
        return 0
    balises = tableaux_balises(doc, corps)
    a_faire = sorted(((pos, g) for g, pos in tableaux_par_jetons(doc, corps).items()
                      if g not in balises), reverse=True)
    for (a, b), genre in a_faire:
        ident = random.randint(10 ** 8, 2 ** 31 - 1)
        sdt = ('<w:sdt><w:sdtPr><w:alias w:val="%s"/><w:tag w:val="ariane:%s"/><w:id w:val="%d"/></w:sdtPr>'
               '<w:sdtContent>' % (echapper(GENRES_GABARIT[genre]), genre, ident))
        doc = doc[:a] + sdt + doc[a:b] + "</w:sdtContent></w:sdt>" + doc[b:]
    if a_faire:
        ET.fromstring(doc.encode("utf-8"))  # le XML reste bien formé
        with zipfile.ZipFile(chemin_modele) as z:
            infos = z.infolist()
            pieces = {i.filename: z.read(i.filename) for i in infos}
        pieces["word/document.xml"] = doc.encode("utf-8")
        tmp = chemin_modele + ".tmp"
        with zipfile.ZipFile(tmp, "w") as z:
            for i in infos:
                z.writestr(i, pieces[i.filename], compress_type=i.compress_type)
        os.replace(tmp, chemin_modele)
    return len(a_faire)


# --------------------------------------------------------------------------
# Mises en avant Obsidian
#
# Un encadré « > [!info] » devient, dans le markdown, deux blocs à style Word :
# le titre puis le contenu. Ici, on les retrouve à leurs styles et on les
# enferme dans le gabarit d'encadré du modèle. Le contenu est DÉPLACÉ tel quel
# — listes, tableaux et champs de citation compris — jamais reconstruit.
# --------------------------------------------------------------------------

# Marques posées par le greffon autour d'une mise en avant. On ne se fie pas
# aux styles : pandoc donne aux éléments de liste le style de liste, non celui
# du bloc, et un encadré à puces échapperait à toute détection par le style.
MARQUE_DEBUT = "\u27e6ariane:encadre\u27e7"
MARQUE_FIN = "\u27e6/ariane:encadre\u27e7"


def encadrer_mises_en_avant(doc, gabarit):
    """Remplace chaque bloc borné par les marques par le gabarit d'encadré du
    modèle, titre et contenu déposés dedans. Le contenu est DÉPLACÉ tel quel —
    listes, tableaux et champs de citation compris — jamais reconstruit.
    Sans gabarit, les marques sont simplement effacées."""
    ouverture = re.search(r"<w:body>", doc)
    if not ouverture:
        return doc, 0
    debut = ouverture.end()
    fin = doc.rindex("</w:body>") if "</w:body>" in doc else len(doc)
    paras = elements(doc, "w:p", debut, fin)

    blocs = []
    ouvert = None
    for a, b in paras:
        texte = texte_de(doc[a:b])
        if MARQUE_DEBUT in texte:
            ouvert = (a, b, texte.split(MARQUE_DEBUT, 1)[1].strip())
        elif MARQUE_FIN in texte and ouvert:
            blocs.append((ouvert[0], ouvert[1], a, b, ouvert[2]))
            ouvert = None
    if not blocs:
        return doc, 0

    poses = 0
    for d0, d1, f0, f1, titre in reversed(blocs):
        contenu = doc[d1:f0]
        if not gabarit:
            # Pas de gabarit d'encadré dans le modèle : on retire les marques,
            # en gardant le titre dans son paragraphe — le perdre serait pire
            # que de n'avoir pas d'encadrement.
            entete = remplacer_texte(doc[d0:d1], titre) if titre else ""
            doc = doc[:d0] + entete + contenu + doc[f1:]
            continue
        cadre = gabarit["tbl"]
        if titre:
            cadre, _ = substituer_paragraphes(
                cadre, {PREFIXE_ENCADRE + "titre": titre}, effacer_inconnus=False)
        else:
            cadre = retirer_paragraphe_du_jeton(cadre, PREFIXE_ENCADRE + "titre")
        cadre = remplacer_paragraphe_du_jeton(
            cadre, PREFIXE_ENCADRE + "contenu", contenu)
        doc = doc[:d0] + cadre + gabarit["para"] + doc[f1:]
        poses += 1
    return doc, poses


def paragraphe_du_jeton(xml, cle):
    for a, b in tous_les_elements(xml, "w:p"):
        if cle in cles_du_fragment(xml[a:b]):
            return a, b
    return None


def retirer_paragraphe_du_jeton(xml, cle):
    ou = paragraphe_du_jeton(xml, cle)
    return xml[:ou[0]] + xml[ou[1]:] if ou else xml


def remplacer_paragraphe_du_jeton(xml, cle, fragment):
    ou = paragraphe_du_jeton(xml, cle)
    return xml[:ou[0]] + fragment + xml[ou[1]:] if ou else xml


def inserer_entete_secondaire(doc, gabarit, valeurs, proprietes):
    """Pose le tableau des propriétés en tête du corps, gabarit rempli."""
    if not gabarit:
        return doc, 0, 0
    tbl, rangs, jetons = remplir_gabarit(gabarit["tbl"], valeurs, proprietes)
    ouverture = re.search(r"<w:body>", doc)
    if not ouverture:
        return doc, 0, 0
    i = ouverture.end()
    return doc[:i] + tbl + gabarit["para"] + doc[i:], rangs, jetons


def fusionner_numerotation(pieces, chemin_modele, numids):
    """La numérotation automatique du titre « Propriétés du document » tient à
    un numId du modèle ; pandoc écrit sa propre numbering.xml et le perd. On
    recopie les définitions manquantes, en évitant les identifiants déjà pris."""
    if not numids or not chemin_modele or not os.path.exists(chemin_modele):
        return 0
    if "word/numbering.xml" not in pieces:
        return 0
    try:
        with zipfile.ZipFile(chemin_modele) as z:
            source = z.read("word/numbering.xml").decode("utf-8")
    except (KeyError, zipfile.BadZipFile):
        return 0
    cible = pieces["word/numbering.xml"].decode("utf-8")
    presents = set(re.findall(r'<w:num w:numId="(\d+)"', cible))
    abstraits_pris = set(re.findall(r'<w:abstractNum w:abstractNumId="(\d+)"', cible))
    ajouts_abstraits, ajouts_nums = [], []
    for nid in numids:
        if nid in presents:
            continue
        mn = re.search(r'(?s)<w:num w:numId="%s"[^>]*>.*?</w:num>' % nid, source)
        if not mn:
            continue
        bloc_num = mn.group(0)
        ma = re.search(r'<w:abstractNumId w:val="(\d+)"', bloc_num)
        if not ma:
            continue
        aid = ma.group(1)
        mabs = re.search(
            r'(?s)<w:abstractNum w:abstractNumId="%s"[^>]*>.*?</w:abstractNum>' % aid,
            source)
        if not mabs:
            continue
        bloc_abs = mabs.group(0)
        if aid in abstraits_pris:
            neuf = str(max(int(x) for x in abstraits_pris) + 1)
            bloc_abs = bloc_abs.replace('w:abstractNumId="%s"' % aid,
                                        'w:abstractNumId="%s"' % neuf, 1)
            bloc_num = bloc_num.replace('<w:abstractNumId w:val="%s"/>' % aid,
                                        '<w:abstractNumId w:val="%s"/>' % neuf, 1)
            aid = neuf
        abstraits_pris.add(aid)
        ajouts_abstraits.append(bloc_abs)
        ajouts_nums.append(bloc_num)

    if not ajouts_nums:
        return 0
    # Le schéma veut tous les <w:abstractNum> avant les <w:num>.
    m = re.search(r"<w:num\b", cible)
    if m:
        cible = cible[:m.start()] + "".join(ajouts_abstraits) + cible[m.start():]
    else:
        cible = cible.replace("</w:numbering>",
                              "".join(ajouts_abstraits) + "</w:numbering>", 1)
    cible = cible.replace("</w:numbering>",
                          "".join(ajouts_nums) + "</w:numbering>", 1)
    pieces["word/numbering.xml"] = cible.encode("utf-8")
    return len(ajouts_nums)


# --------------------------------------------------------------------------
# Champs Zotero : entités doublement échappées, et bibliographie
# --------------------------------------------------------------------------

# Le filtre Lua rend les préfixes de citation en HTML (stringify passe par
# pandoc.write(..., 'html')) : « Mercier & Valmont » y devient « Mercier &amp; Valmont »,
# puis « &amp;amp; » une fois le tout échappé pour le XML. Zotero ne décode pas
# ces entités et les affiche telles quelles dans la citation actualisée. On les
# ramène à leur caractère, dans les seules instructions de champ Zotero — les
# balises de mise en forme du préfixe, écrites &lt;i&gt;, ne sont pas touchées.
ENTITES_DOUBLES = (("&amp;amp;", "&amp;"), ("&amp;lt;", "&lt;"),
                   ("&amp;gt;", "&gt;"), ("&amp;quot;", "&quot;"),
                   ("&amp;apos;", "&apos;"), ("&amp;#39;", "&apos;"))


def desechapper_champs_zotero(doc):
    n = [0]

    def sur_instruction(m):
        bloc = m.group(0)
        if "ZOTERO_" not in bloc:
            return bloc
        for double, simple in ENTITES_DOUBLES:
            if double in bloc:
                n[0] += bloc.count(double)
                bloc = bloc.replace(double, simple)
        return bloc

    doc = re.sub(r"(?s)<w:instrText[^>]*>.*?</w:instrText>", sur_instruction, doc)

    # Le texte affiché du champ avant actualisation — « <Do Zotero Refresh: …> »
    # — porte la même double entité. Zotero le remplacera, mais on le lit
    # d'ici là.
    def sur_apercu(m):
        bloc = m.group(0)
        if "Do Zotero Refresh" not in bloc:
            return bloc
        for double, simple in ENTITES_DOUBLES:
            if double in bloc:
                n[0] += bloc.count(double)
                bloc = bloc.replace(double, simple)
        return bloc

    doc = re.sub(r"(?s)<w:t(?:\s[^>]*)?>.*?</w:t>", sur_apercu, doc)
    return doc, n[0]


# Le filtre ne pose le champ de bibliographie que pour l'ODT. Sans lui, Zotero
# actualise les citations mais ne sait pas où écrire la bibliographie, et
# il faudrait l'ajouter à la main dans Word. On l'inscrit à la fin du corps.
def poser_bibliographie(doc, style):
    if "ZOTERO_BIBL" in doc:
        return doc, False
    m = re.search(r"<w:sectPr\b", doc)
    if not m:
        return doc, False
    champ = ('<w:p><w:pPr><w:pStyle w:val="%s"/></w:pPr>'
             '<w:r><w:fldChar w:fldCharType="begin"/></w:r>'
             '<w:r><w:instrText xml:space="preserve"> ADDIN ZOTERO_BIBL '
             '{"uncited":[],"omitted":[],"custom":[]} CSL_BIBLIOGRAPHY '
             '</w:instrText></w:r>'
             '<w:r><w:fldChar w:fldCharType="separate"/></w:r>'
             '<w:r><w:t xml:space="preserve">%s</w:t></w:r>'
             '<w:r><w:fldChar w:fldCharType="end"/></w:r></w:p>'
             % (style, echapper("<Bibliographie : Actualiser dans Zotero>")))
    return doc[:m.start()] + champ + doc[m.start():], True


# --------------------------------------------------------------------------
# Tableaux : filets et styles de cellule
# --------------------------------------------------------------------------

def bordures():
    return "<w:tblBorders>%s</w:tblBorders>" % "".join(
        '<w:%s w:val="single" w:sz="4" w:space="0" w:color="000000"/>' % c
        for c in ("top", "left", "bottom", "right", "insideH", "insideV"))


# Ordre imposé des enfants de <w:tblPr> (CT_TblPr) : <w:tblBorders> vient
# avant ceux-ci. Placées en tête, avant <w:tblStyle>, les bordures rendaient
# le document non conforme (Word le tolère, d'autres logiciels non).
_APRES_BORDURES = ("shd", "tblLayout", "tblCellMar", "tblLook", "tblCaption", "tblDescription")


def poser_bordures(t):
    if "<w:tblPr>" not in t:
        return t.replace("<w:tbl>", "<w:tbl><w:tblPr>" + bordures() + "</w:tblPr>", 1)
    debut = t.index("<w:tblPr>")
    fin = t.index("</w:tblPr>", debut)
    ppr = t[debut:fin]
    m = re.search(r"<w:(?:%s)\b" % "|".join(_APRES_BORDURES), ppr)
    i = debut + (m.start() if m else len(ppr))
    return t[:i] + bordures() + t[i:]


def style_du_modele(table, nom):
    """L'identifiant du style `nom` s'il est dans le modèle, sinon ""."""
    v = str(nom or "").strip().lower()
    return (table.get(v) or table.get(v.replace(" ", "")) or "") if v else ""


# Les tableaux de la note prennent le style de tableau choisi dans les
# réglages (« Tableau académique » : trois filets, centré), s'il est dans le
# modèle : ses bordures et son alignement font foi, et se règlent dans Word.
# Sans lui, la grille du modèle, toutes bordures noires, comme avant.
def habiller_tableaux(doc, style_entete, style_cellule, style_tableau, connus, style_propre=False):
    def sur_table(m):
        t = m.group(0)
        # Pandoc renvoie à un style de tableau « Table » qui n'existe pas dans
        # le modèle : Word l'ignore en silence, mais un style inconnu reste un
        # défaut. On le ramène à la grille du modèle, ou au style choisi.
        def sur_tblstyle(s):
            if style_propre:
                return '<w:tblStyle w:val="%s"/>' % style_tableau
            return ('<w:tblStyle w:val="%s"/>'
                    % (s.group(1) if s.group(1) in connus else style_tableau))

        t = re.sub(r'<w:tblStyle w:val="([^"]+)"\s*/>', sur_tblstyle, t)
        if style_propre:
            if "<w:tblStyle " not in t:
                t = (t.replace("<w:tblPr>", '<w:tblPr><w:tblStyle w:val="%s"/>' % style_tableau, 1)
                     if "<w:tblPr>" in t else
                     t.replace("<w:tbl>", '<w:tbl><w:tblPr><w:tblStyle w:val="%s"/></w:tblPr>' % style_tableau, 1))
        elif "<w:tblBorders>" not in t:
            t = poser_bordures(t)
        rangs = re.findall(r"<w:tr\b.*?</w:tr>", t, re.S)
        for i, rang in enumerate(rangs):
            style = style_entete if i == 0 else style_cellule
            neuf = re.sub(r'<w:pStyle w:val="[^"]*"\s*/>',
                          '<w:pStyle w:val="%s"/>' % style, rang)
            # Un paragraphe sans style n'en reçoit un que s'il n'en avait pas.
            neuf = re.sub(r"<w:p>(?!<w:pPr)",
                          '<w:p><w:pPr><w:pStyle w:val="%s"/></w:pPr>' % style, neuf)
            t = t.replace(rang, neuf, 1)
        return t

    return re.sub(r"<w:tbl>.*?</w:tbl>", sur_table, doc, flags=re.S)


# --------------------------------------------------------------------------

def verifier_xml(pieces, noms):
    """Un XML mal formé ne se voit qu'à l'ouverture dans Word. On le voit ici."""
    for nom in noms:
        if nom in pieces:
            ET.fromstring(pieces[nom])


def verifier(chemin_modele):
    """Mode « --verifier » : dit ce que le modèle porte, et ce qui cloche."""
    constats, anomalies = controler_modele(chemin_modele)
    print("Modèle : %s" % chemin_modele)
    for c in constats:
        print("  · %s" % c)
    if anomalies:
        for a in anomalies:
            print("ATTENTION : %s" % a)
        return 1
    print("  · aucune anomalie")
    return 0


# --------------------------------------------------------------------------
# Fils de commentaires
#
# Pandoc écrit chaque commentaire à part : une réponse n'est pour Word qu'un
# commentaire de plus sur le même passage, et rien n'y dit « résolu ». Word
# tient ces deux renseignements dans commentsExtended.xml, qui désigne chaque
# commentaire par l'identifiant (w14:paraId) de son dernier paragraphe.
# --------------------------------------------------------------------------

NS_W14 = "http://schemas.microsoft.com/office/word/2010/wordml"
NS_W15 = "http://schemas.microsoft.com/office/word/2012/wordml"
NS_MC = "http://schemas.openxmlformats.org/markup-compatibility/2006"
TYPE_CX = "http://schemas.microsoft.com/office/2011/relationships/commentsExtended"
CONTENU_CX = "application/vnd.openxmlformats-officedocument.wordprocessingml.commentsExtended+xml"


def ignorer_espace(racine, prefixe, uri):
    """Déclare l'espace « prefixe » sur la balise racine et le range parmi
    ceux qu'un lecteur ancien peut ignorer."""
    if "xmlns:%s=" % prefixe not in racine:
        racine = racine[:-1] + ' xmlns:%s="%s">' % (prefixe, uri)
    if "xmlns:mc=" not in racine:
        racine = racine[:-1] + ' xmlns:mc="%s">' % NS_MC
    m = re.search(r'mc:Ignorable="([^"]*)"', racine)
    if not m:
        return racine[:-1] + ' mc:Ignorable="%s">' % prefixe
    if prefixe in m.group(1).split():
        return racine
    return racine[:m.start(1)] + m.group(1) + " " + prefixe + racine[m.end(1):]


def enfiler_commentaires(pieces, fils):
    """fils : [{"id": 3, "parent": 2, "fait": false}, …]. Rend le nombre de
    commentaires rattachés à un fil ou marqués résolus."""
    nom = "word/comments.xml"
    if nom not in pieces:
        return 0
    xml = pieces[nom].decode("utf-8")
    par_id = {str(f.get("id")): f for f in fils}
    pris = set(re.findall(r'w14:paraId="([0-9A-Fa-f]{8})"', xml))
    para = {}

    def nouveau():
        while True:
            v = "%08X" % random.randint(1, 0x7FFFFFFF)
            if v not in pris:
                pris.add(v)
                return v

    morceaux, i = [], 0
    for debut, fin in elements(xml, "w:comment"):
        tete = re.match(r"<w:comment\b[^>]*>", xml[debut:fin]).group(0)
        cid = re.search(r'w:id="([^"]*)"', tete)
        ps = [m.start() for m in re.finditer(r"<w:p(?=[\s>/])", xml[debut:fin])]
        if not cid or not ps:
            continue
        p = debut + ps[-1] + len("<w:p")
        existant = re.match(r'[^>]*w14:paraId="([0-9A-Fa-f]{8})"', xml[p:])
        if existant:
            para[cid.group(1)] = existant.group(1)
            continue
        para[cid.group(1)] = nouveau()
        morceaux.append(xml[i:p])
        morceaux.append(' w14:paraId="%s" w14:textId="77777777"' % para[cid.group(1)])
        i = p
    morceaux.append(xml[i:])
    xml = "".join(morceaux)
    racine = re.search(r"<w:comments\b[^>]*>", xml)
    xml = xml[:racine.start()] + ignorer_espace(racine.group(0), "w14", NS_W14) + xml[racine.end():]
    pieces[nom] = xml.encode("utf-8")

    lignes, touches = [], 0
    for cid, pid in para.items():
        f = par_id.get(cid) or {}
        parent = para.get(str(f.get("parent"))) if f.get("parent") is not None else None
        fait = "1" if f.get("fait") else "0"
        if parent or fait == "1":
            touches += 1
        lignes.append('<w15:commentEx w15:paraId="%s"%s w15:done="%s"/>'
                      % (pid, ' w15:paraIdParent="%s"' % parent if parent else "", fait))
    pieces["word/commentsExtended.xml"] = (
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
        '<w15:commentsEx xmlns:w15="%s" xmlns:mc="%s" mc:Ignorable="w15">%s</w15:commentsEx>'
        % (NS_W15, NS_MC, "".join(lignes))).encode("utf-8")

    rels_nom = "word/_rels/document.xml.rels"
    rels = pieces.get(rels_nom, b"").decode("utf-8")
    if rels and TYPE_CX not in rels:
        rid = "rIdArianeCx"
        rels = rels.replace("</Relationships>",
                            '<Relationship Id="%s" Type="%s" Target="commentsExtended.xml"/></Relationships>'
                            % (rid, TYPE_CX))
        pieces[rels_nom] = rels.encode("utf-8")
    types = pieces.get("[Content_Types].xml", b"").decode("utf-8")
    if types and "/word/commentsExtended.xml" not in types:
        types = types.replace("</Types>",
                              '<Override PartName="/word/commentsExtended.xml" ContentType="%s"/></Types>'
                              % CONTENU_CX)
        pieces["[Content_Types].xml"] = types.encode("utf-8")
    return touches


def fils(chemin, ffils):
    """Mode « --fils » : rattache réponses et résolutions des commentaires."""
    donnees = json.load(io.open(ffils, encoding="utf-8"))
    with zipfile.ZipFile(chemin) as z:
        pieces = {n: z.read(n) for n in z.namelist()}
    n = enfiler_commentaires(pieces, donnees)
    verifier_xml(pieces, ["word/comments.xml", "word/commentsExtended.xml",
                          "word/_rels/document.xml.rels", "[Content_Types].xml"])
    with zipfile.ZipFile(chemin, "w", zipfile.ZIP_DEFLATED) as z:
        for nom, contenu in pieces.items():
            z.writestr(nom, contenu)
    print("commentaires en fil ou résolus : %d" % n)
    return 0


def ajouter_styles_au_modele(chemin_modele, fdefs):
    """Écrit dans le modèle les styles de rôle qu'il n'a pas (la copie de
    sauvegarde est faite par Ariane avant l'appel). Imprime leur nombre."""
    defs = json.load(io.open(fdefs, encoding="utf-8"))
    with zipfile.ZipFile(chemin_modele) as z:
        infos = z.infolist()
        pieces = {i.filename: z.read(i.filename) for i in infos}
    n = installer_styles(pieces, noms_du_modele(chemin_modele), defs)
    if n:
        ET.fromstring(pieces["word/styles.xml"])  # le XML reste bien formé
        tmp = chemin_modele + ".tmp"
        with zipfile.ZipFile(tmp, "w") as z:
            for i in infos:
                z.writestr(i, pieces[i.filename], compress_type=i.compress_type)
        os.replace(tmp, chemin_modele)
    print(json.dumps({"ajoutes": n}))
    return 0


def main():
    if len(sys.argv) >= 3 and sys.argv[1] == "--verifier":
        return verifier(sys.argv[2])
    if len(sys.argv) >= 3 and sys.argv[1] == "--gabarits":
        print(json.dumps(etat_gabarits(sys.argv[2])))
        return 0
    if len(sys.argv) >= 3 and sys.argv[1] == "--baliser-modele":
        print(json.dumps({"balises": baliser_modele(sys.argv[2])}))
        return 0
    if len(sys.argv) >= 4 and sys.argv[1] == "--ajouter-styles":
        return ajouter_styles_au_modele(sys.argv[2], sys.argv[3])
    if len(sys.argv) >= 4 and sys.argv[1] == "--fils":
        return fils(sys.argv[2], sys.argv[3])
    if len(sys.argv) < 3:
        print("usage: finition.py document.docx ordres.json", file=sys.stderr)
        print("       finition.py --verifier modele.docx", file=sys.stderr)
        print("       finition.py --fils document.docx fils.json", file=sys.stderr)
        return 2
    chemin, fordres = sys.argv[1], sys.argv[2]
    ordres = json.load(io.open(fordres, encoding="utf-8"))
    modele = ordres.get("modele", "")
    valeurs = {cle_jeton(c): str(v) for c, v in (ordres.get("valeurs") or {}).items()}
    proprietes = [(str(e), str(v)) for e, v in ordres.get("proprietes", [])]
    roles = roles_des_ordres(ordres)
    st_entete = roles.get("enteteTableau", "")
    st_cellule = roles.get("caseTableau", "")

    with zipfile.ZipFile(chemin) as z:
        pieces = {n: z.read(n) for n in z.namelist()}

    if "word/document.xml" not in pieces:
        print("document.xml introuvable", file=sys.stderr)
        return 1

    doc = pieces["word/document.xml"].decode("utf-8")
    rels = pieces.get("word/_rels/document.xml.rels", b"").decode("utf-8")

    zotero_avant = doc.count("ZOTERO_ITEM")

    # Les styles de rôle que le modèle n'a pas, avant de lire la table des
    # styles : le tableau et ses cases les trouvent ainsi.
    installes = installer_styles(pieces, noms_du_modele(modele), ordres.get("definitions") or [])
    table = styles_du_docx(pieces)
    refs_modele, titlepg = section_du_modele(modele)
    doc, resume = rattacher_entetes(doc, rels, refs_modele, titlepg)
    # Figures et tableaux : numérotés par le filtre pandoc/ariane.lua.
    figures = doc.count("SEQ Figure")
    tableaux = doc.count("SEQ Tableau")
    doc, remappes = remapper_styles(doc, table, correspondances_des_roles(roles))
    st_tableau = style_du_modele(table, roles.get("tableau", ""))
    doc = habiller_tableaux(doc,
                            style_du_modele(table, st_entete) or identifiant(table, "Titre de tableau", "Titredetableau"),
                            style_du_modele(table, st_cellule) or identifiant(table, "Champ de tableau", "Champdetableau"),
                            st_tableau or identifiant(table, "Table Grid", "Grilledutableau"),
                            set(table.values()), bool(st_tableau))

    # L'en-tête secondaire vient APRÈS l'habillage des tableaux : il porte ses
    # propres styles, qu'un habillage général écraserait.
    gabarits = gabarits_du_modele(modele)

    # Les mises en avant, enfermées dans le gabarit d'encadré du modèle. Avant
    # l'en-tête secondaire, pour ne pas parcourir celui-ci.
    encadres_vus = MARQUE_DEBUT in doc
    doc, encadres = encadrer_mises_en_avant(doc, gabarits["encadre"])

    gabarit = gabarits["proprietes"]
    # Le modèle décide : une propriété qu'il place déjà par un jeton nommé ne
    # revient pas dans les rangs répétés.
    proprietes = filtrer_proprietes(proprietes, jetons_du_modele(modele, gabarits))
    doc, rangs, jetons_corps = inserer_entete_secondaire(doc, gabarit, valeurs, proprietes)
    numids = sorted({n for g in gabarits.values() if g for n in g["numids"]})
    numeros = fusionner_numerotation(pieces, modele, numids)

    doc, entites = desechapper_champs_zotero(doc)

    biblio = False
    if ordres.get("bibliographie", True):
        doc, biblio = poser_bibliographie(
            doc, identifiant(table, "Références bib", "Rfrencesbib"))

    if doc.count("ZOTERO_ITEM") != zotero_avant:
        print("ANOMALIE : champs Zotero perdus", file=sys.stderr)
        return 1

    pieces["word/document.xml"] = doc.encode("utf-8")

    # Préférences Zotero, sans lesquelles Word refuse d'actualiser.
    data = prefs_du_modele(modele)
    tranches = injecter_prefs_zotero(pieces, session_neuve(data) if data else "")

    # Les en-têtes de Word : mêmes jetons, même moteur. On ne connaît ni leurs
    # étiquettes ni leur disposition, c'est le modèle qui les porte.
    jetons_entetes = 0
    for nom in sorted(n for n in pieces if re.match(r"word/header\d+\.xml$", n)):
        xml = pieces[nom].decode("utf-8")
        if "{{" not in xml:
            continue
        xml, _, n = remplir_gabarit(xml, valeurs, proprietes)
        jetons_entetes += n
        pieces[nom] = xml.encode("utf-8")

    verifier_xml(pieces, [n for n in pieces if n.endswith(".xml")])

    # Garde-fous : le modèle est retouché à la main, et rien ne doit se
    # dérégler en silence.
    alertes = list(controler_modele(modele)[1])
    if JETONS_INCONNUS:
        alertes.append("jetons effacés faute d'être reconnus : %s"
                       % ", ".join("{{%s}}" % c for c in sorted(JETONS_INCONNUS)))
    if "{{" in doc:
        alertes.append("des accolades {{ subsistent dans le document produit")
    if MARQUE_DEBUT in doc or MARQUE_FIN in doc:
        alertes.append("des marques d'encadré subsistent dans le document produit")
    if gabarits["encadre"] is None and encadres_vus:
        alertes.append("le document contient des mises en avant, mais le modèle "
                       "n'a plus de gabarit d'encadré : elles restent en "
                       "paragraphes simples")

    shutil.copyfile(chemin, chemin + ".avant-finition")
    with zipfile.ZipFile(chemin, "w", zipfile.ZIP_DEFLATED) as z:
        for nom, donnees in pieces.items():
            z.writestr(nom, donnees)

    print("section : %s | jetons : %d en-tête(s), %d corps | rangs répétés : %d "
          "| numérotations recopiées : %d | préférences Zotero : %d tranche(s) "
          "| styles remappés : %d | entités redressées : %d | encadrés : %d "
          "| figures : %d | tableaux : %d | styles installés : %d | bibliographie : %s"
          % (", ".join(resume) or "—", jetons_entetes, jetons_corps, rangs,
             numeros, tranches, remappes, entites, encadres, figures, tableaux, installes,
             "posée" if biblio else "—"))
    for a in alertes:
        print("ATTENTION : %s" % a)
    return 0


if __name__ == "__main__":
    sys.exit(main())
