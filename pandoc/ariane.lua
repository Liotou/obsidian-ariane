-- Filtre pandoc d'Ariane : les figures et les tableaux de la note, mis en
-- forme par les styles du modèle Word (réglage « Styles du modèle employés »)
-- et numérotés par de vrais champs Word.
--
--   - une figure (image légendée seule dans son paragraphe) devient deux
--     paragraphes : l'image, au style du rôle « figure », puis sa légende,
--     au style du rôle « legende », qui commence par « Figure N. » ;
--   - un tableau titré (« Table: … », qu'Ariane pose au-dessus de chaque
--     tableau) reçoit son titre au-dessus de lui, au style du rôle
--     « titreTableau », commençant par « Tableau N. ».
--
-- Le numéro est un champ SEQ (« SEQ Figure », « SEQ Tableau ») : Word le met
-- à jour, et la table des illustrations sait relever ces légendes. Une
-- légende réduite à une espace insécable donne le numéro seul, sans point.
-- Le centrage, l'espacement et le maintien avec la suite viennent des
-- styles : la finition fournit une définition à ceux que le modèle n'a pas.
--
-- Réglages reçus en métadonnées (pandoc -M) :
--   ariane-style-figure, ariane-style-legende, ariane-style-titre-tableau,
--   ariane-libelle-figure, ariane-libelle-tableau.

local styles = {
  figure = 'Figure',
  legende = 'Légende de figure',
  titreTableau = 'Légende de tableau',
}
local libelles = { figure = 'Figure', tableau = 'Tableau' }
local compteurs = { figure = 0, tableau = 0 }

local function texte(v)
  if v == nil then return nil end
  local t = pandoc.utils.stringify(v)
  if t == '' then return nil end
  return t
end

function Meta(meta)
  styles.figure = texte(meta['ariane-style-figure']) or styles.figure
  styles.legende = texte(meta['ariane-style-legende']) or styles.legende
  styles.titreTableau = texte(meta['ariane-style-titre-tableau']) or styles.titreTableau
  libelles.figure = texte(meta['ariane-libelle-figure']) or libelles.figure
  libelles.tableau = texte(meta['ariane-libelle-tableau']) or libelles.tableau
end

local function echapper(t)
  return (t:gsub('&', '&amp;'):gsub('<', '&lt;'):gsub('>', '&gt;'))
end

-- « Libellé N. » en tête d'une légende : le libellé, le champ SEQ, le point.
-- Sans légende (vide ou espace insécable), le numéro seul.
local function amorce(libelle, seq, numero, avecPoint)
  return pandoc.RawInline('openxml',
    '<w:r><w:t xml:space="preserve">' .. echapper(libelle) .. ' </w:t></w:r>'
    .. '<w:fldSimple w:instr=" SEQ ' .. seq .. ' \\* ARABIC "><w:r><w:rPr><w:noProof/></w:rPr>'
    .. '<w:t>' .. numero .. '</w:t></w:r></w:fldSimple>'
    .. (avecPoint and '<w:r><w:t xml:space="preserve">. </w:t></w:r>' or ''))
end

local function vide(inlines)
  local t = pandoc.utils.stringify(inlines):gsub('\u{00A0}', ' ')
  return t:match('^%s*$') ~= nil
end

local function paragraphe(style, inlines)
  return pandoc.Div({ pandoc.Para(inlines) }, pandoc.Attr('', {}, { ['custom-style'] = style }))
end

function Figure(f)
  compteurs.figure = compteurs.figure + 1
  local image = pandoc.utils.blocks_to_inlines(f.content)
  local legende = pandoc.utils.blocks_to_inlines(f.caption.long)
  local sans = vide(legende)
  local tete = pandoc.List({ amorce(libelles.figure, 'Figure', compteurs.figure, not sans) })
  if not sans then tete:extend(legende) end
  -- Le bloc garde l'identifiant de la figure : un signet, cible des renvois.
  return pandoc.Div({ paragraphe(styles.figure, image), paragraphe(styles.legende, tete) },
    pandoc.Attr(f.identifier))
end

function Table(t)
  local titre = pandoc.utils.blocks_to_inlines(t.caption.long)
  if #titre == 0 then return nil end
  compteurs.tableau = compteurs.tableau + 1
  local sans = vide(titre)
  local tete = pandoc.List({ amorce(libelles.tableau, 'Tableau', compteurs.tableau, not sans) })
  if not sans then tete:extend(titre) end
  t.caption = pandoc.Caption({})
  return { paragraphe(styles.titreTableau, tete), t }
end

-- Meta d'abord : les réglages, avant les figures et les tableaux.
return { { Meta = Meta }, { Figure = Figure, Table = Table } }
