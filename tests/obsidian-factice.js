// Charge main.js hors d'Obsidian, pour éprouver les méthodes statiques.
// Le greffon demande le module « obsidian » à son chargement : on intercepte
// cette demande et on rend un objet dont chaque propriété est une classe vide.
// Cela suffit aux « extends » et aux quelques constantes lues au chargement.
const Module = require('module');

const classes = {};
const factice = new Proxy({}, {
  get(_, nom) {
    // Un test peut se faire passer pour un autre système (global.__arianePlateforme).
    if (nom === 'Platform') return global.__arianePlateforme || { isMacOS: true, isDesktopApp: true };
    // Un test peut répondre aux requêtes HTTP (global.__arianeRequete).
    if (nom === 'requestUrl' && global.__arianeRequete) return global.__arianeRequete;
    if (nom === 'setIcon') return () => {};
    if (nom === 'setTooltip') return () => {};
    if (nom === 'normalizePath') return (p) => p;
    // Le catalogue d'icônes : quelques entrées, dont un doublon une fois le
    // préfixe retiré, et un désordre volontaire.
    if (nom === 'getIconIds') return () => ['lucide-users', 'lucide-book-open', 'book-open', 'lucide-table'];
    if (!classes[nom]) classes[nom] = class { constructor() {} };
    return classes[nom];
  },
});

const charger = Module._load;
Module._load = function (demande) {
  return demande === 'obsidian' ? factice : charger.apply(this, arguments);
};

module.exports = require('../main.js');
