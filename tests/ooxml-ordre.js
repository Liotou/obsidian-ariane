// Contrôle de conformité d'un document.xml de Word : l'ordre des enfants de
// <w:pPr> (CT_PPrBase) et de <w:tblPr> (CT_TblPr), que la norme impose.
// Word tolère un ordre faux ; d'autres logiciels refusent le fichier. Deux
// défauts de cette sorte sont sortis de la finition la même semaine
// (2026-11-27 et 28) : ce contrôle les aurait arrêtés.

const ORDRE_PPR = ['pStyle', 'keepNext', 'keepLines', 'pageBreakBefore', 'framePr', 'widowControl', 'numPr',
  'suppressLineNumbers', 'pBdr', 'shd', 'tabs', 'suppressAutoHyphens', 'kinsoku', 'wordWrap', 'overflowPunct',
  'topLinePunct', 'autoSpaceDE', 'autoSpaceDN', 'bidi', 'adjustRightInd', 'snapToGrid', 'spacing', 'ind',
  'contextualSpacing', 'mirrorIndents', 'suppressOverlap', 'jc', 'textDirection', 'textAlignment',
  'textboxTightWrap', 'outlineLvl', 'divId', 'cnfStyle', 'rPr', 'sectPr', 'pPrChange'];

const ORDRE_TBLPR = ['tblStyle', 'tblpPr', 'tblOverlap', 'bidiVisual', 'tblStyleRowBandSize', 'tblStyleColBandSize',
  'tblW', 'jc', 'tblCellSpacing', 'tblInd', 'tblBorders', 'shd', 'tblLayout', 'tblCellMar', 'tblLook',
  'tblCaption', 'tblDescription', 'tblPrChange'];

// Les enfants directs d'un élément, dans l'ordre : ses balises de premier
// niveau, les descendants sautés.
function enfants(xml) {
  const out = [];
  let profondeur = 0;
  const re = /<(\/?)w:([A-Za-z]+)\b[^>]*?(\/?)>/g;
  let m;
  while ((m = re.exec(xml))) {
    const fermante = m[1] === '/', auto = m[3] === '/';
    if (fermante) { profondeur -= 1; continue; }
    if (profondeur === 0) out.push(m[2]);
    if (!auto) profondeur += 1;
  }
  return out;
}

// Les fautes d'ordre du document : [{ element, enfants }].
function fautesOrdre(document) {
  const fautes = [];
  const verifier = (balise, ordre) => {
    const re = new RegExp('<w:' + balise + '>([\\s\\S]*?)</w:' + balise + '>', 'g');
    let m;
    while ((m = re.exec(document))) {
      const e = enfants(m[1]);
      const rangs = e.map((x) => ordre.indexOf(x));
      for (let i = 1; i < rangs.length; i++) {
        if (rangs[i] >= 0 && rangs[i - 1] >= 0 && rangs[i] < rangs[i - 1]) {
          fautes.push({ element: balise, enfants: e.join(' ') });
          break;
        }
      }
    }
  };
  verifier('pPr', ORDRE_PPR);
  verifier('tblPr', ORDRE_TBLPR);
  return fautes;
}

module.exports = { fautesOrdre, enfants };
