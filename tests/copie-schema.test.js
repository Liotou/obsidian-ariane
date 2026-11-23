// Copie d'un schéma draw.io en image : le geste « Copy diagram as image » du
// greffon draw.io passe par Ariane (rendu d'Obsidian, mode clair, fond
// blanc), et chaque image est contrôlée avant d'aller au presse-papiers.
const test = require('node:test');
const assert = require('node:assert');
const zlib = require('zlib');
const Module = require('module');
const Ariane = require('./obsidian-factice.js');

// Un PNG RVB (type 2) ou RVBA (type 6), 8 bits, sans filtre, d'après une
// fonction pixel(x, y) → [r, v, b(, a)].
function png(l, h, pixel, alpha) {
  const canaux = alpha ? 4 : 3;
  const brut = Buffer.alloc((l * canaux + 1) * h);
  for (let y = 0; y < h; y++) {
    brut[y * (l * canaux + 1)] = 0;
    for (let x = 0; x < l; x++) {
      const p = pixel(x, y);
      for (let c = 0; c < canaux; c++) brut[y * (l * canaux + 1) + 1 + x * canaux + c] = c < 3 ? p[c] : (p[3] == null ? 255 : p[3]);
    }
  }
  const morceau = (type, donnees) => {
    const t = Buffer.alloc(8); t.writeUInt32BE(donnees.length, 0); t.write(type, 4, 'ascii');
    return Buffer.concat([t, donnees, Buffer.alloc(4)]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(l, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = alpha ? 6 : 2;
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    morceau('IHDR', ihdr), morceau('IDAT', zlib.deflateSync(brut)), morceau('IEND', Buffer.alloc(0))]);
}

test('copie de schéma : taille du SVG, mode clair forcé, page à l’échelle', () => {
  assert.deepEqual(Ariane.tailleSvg('<svg xmlns="x" width="395px" height="302px" viewBox="0 0 395 302">'), { w: 395, h: 302 });
  assert.equal(Ariane.tailleSvg('<svg viewBox="0 0 1 1">'), null);
  const clair = Ariane.svgEnClair('<svg width="10px" height="10px" style="color-scheme: light dark;"><style>@media (prefers-color-scheme: dark) { a { fill: #000 } }</style></svg>');
  assert.match(clair, /color-scheme: light;/);
  assert.doesNotMatch(clair, /light dark/);
  assert.doesNotMatch(clair, /prefers-color-scheme: dark/);
  assert.match(clair, /^<svg[^>]*><style>:root, \* \{ color-scheme: light !important; \}<\/style>/);
  const page = Ariane.pageImageSchema('schema.svg', { w: 395, h: 302 }, 4, 4);
  assert.match(page, /left: 16px; top: 16px; width: 1580px; height: 1208px;/);
  assert.match(page, /background: #ffffff/);
});

test('copie de schéma : contrôle de l’image (taille, fond blanc opaque, mode clair)', () => {
  const taille = { w: 10, h: 5 };
  // Le schéma (un trait noir au milieu) dans sa marge blanche, à l'échelle 2 : 28 × 18.
  const bon = png(28, 18, (x, y) => (y === 9 && x > 6 && x < 20 ? [0, 0, 0] : [255, 255, 255]));
  const c = Ariane.controleImageSchema(bon, taille, 2, 2);
  assert.equal(c.ok, true, c.raison);
  assert.deepEqual([c.largeur, c.hauteur], [28, 18]);
  // Taille fausse.
  assert.match(Ariane.controleImageSchema(png(80, 18, () => [255, 255, 255]), taille, 2, 2).raison, /^taille 80 × 18, attendue 28 × 18$/);
  // Fond transparent.
  assert.equal(Ariane.controleImageSchema(png(28, 18, () => [255, 255, 255, 0], true), taille, 2, 2).raison, 'fond transparent');
  // Bord qui n'est pas blanc.
  assert.equal(Ariane.controleImageSchema(png(28, 18, (x) => (x === 0 ? [0, 0, 0] : [255, 255, 255])), taille, 2, 2).raison, 'fond qui n’est pas blanc');
  // Rendu sombre : la marge blanche, mais un intérieur noir.
  const sombre = png(28, 18, (x, y) => (x > 1 && x < 26 && y > 1 && y < 16 ? [18, 18, 18] : [255, 255, 255]));
  assert.equal(Ariane.controleImageSchema(sombre, taille, 2, 2).raison, 'rendu sombre');
  assert.equal(Ariane.controleImageSchema(Buffer.from('rien'), taille, 2, 2).raison, 'image illisible');
});

test('copie de schéma : le geste du greffon draw.io passe par Ariane, et lui est rendu', async () => {
  const charger = Module._load;
  const copies = [];
  Module._load = function (demande) {
    if (demande === 'electron') {
      return { clipboard: { writeImage: (im) => copies.push(im) },
        nativeImage: { createFromBuffer: (b, o) => ({ octets: b.length, o }) } };
    }
    return charger.apply(this, arguments);
  };
  try {
    class Utils { copySvgAsPng() { return 'origine'; } }
    const utils = new Utils();
    const dw = { settings: { scaleCopyDiagramAsImage: '2' }, initter: { utils } };
    const g = Object.create(Ariane.prototype);
    const ecoutes = [];
    const rendus = [];
    g.app = {
      plugins: { plugins: { drawio: dw } },
      workspace: { onLayoutReady: (f) => f(), on: (n, f) => ({ n, f }) },
      vault: { read: async () => '<svg width="20px" height="10px"></svg>' },
    };
    g.registerEvent = (e) => ecoutes.push(e);
    g.register = (f) => rendus.push(f);
    // Le rendu d'Obsidian, remplacé ici par une image juste à l'échelle 2.
    g.rendreImageSchema = async (texte, echelle, marge) => {
      assert.deepEqual([echelle, marge], [2, Ariane.MARGE_IMAGE_SCHEMA]);
      return png((20 + 2 * marge) * echelle, (10 + 2 * marge) * echelle, () => [255, 255, 255]);
    };
    g.installerCopieDrawio();
    assert.ok(Utils.prototype.copySvgAsPng.__ariane, 'méthode remplacée');
    // Un second passage (avant un menu) ne la remplace pas deux fois.
    ecoutes[0].f(null, { path: 'Graphiques/FS001 - X.drawio.svg' });
    assert.equal((g._copieDrawioRendue || []).length, 1);
    const fait = await utils.copySvgAsPng({ path: 'Graphiques/FS001 - X.drawio.svg' });
    assert.equal(fait, true);
    assert.equal(copies.length, 1);
    assert.deepEqual(copies[0].o, { scaleFactor: 2 }, 'collé à la taille du schéma');
    // Un fichier qui n'est pas un schéma draw.io : rien.
    assert.equal(await utils.copySvgAsPng({ path: 'image.svg' }), false);
    // Coupé dans l'onglet Greffons liés : le greffon retrouve sa méthode ;
    // remis, Ariane la reprend.
    g.settings = { drawioCopieAriane: false };
    g.appliquerCopieDrawio();
    assert.equal(utils.copySvgAsPng(), 'origine');
    g.settings = { drawioCopieAriane: true };
    g.appliquerCopieDrawio();
    assert.ok(Utils.prototype.copySvgAsPng.__ariane);
    // À la fermeture d'Ariane, le greffon retrouve sa méthode.
    for (const r of rendus) r();
    assert.equal(utils.copySvgAsPng(), 'origine');
  } finally {
    Module._load = charger;
  }
});
