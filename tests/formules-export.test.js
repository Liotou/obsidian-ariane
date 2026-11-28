// Export Word : les formules (« $$ … $$ », « $…$ ») traversent la
// préparation intactes. Un bloc « $$ » sur plusieurs lignes n'est plus coupé
// en paragraphes, et ni les espaces insécables ni les liens n'y touchent.
const test = require('node:test');
const assert = require('node:assert');
const Ariane = require('./obsidian-factice.js');
const { abriterFormules, rendreFormules, preparerMarkdownExport } = Ariane._test;

test('formules : un bloc « $$ » sur plusieurs lignes reste une formule', () => {
  const note = 'Le risque se définit ainsi :\n$$\nR=f(incertitude (E);indésirabilité (E))\n$$\nSuite du texte.\n';
  const md = preparerMarkdownExport(note, () => null, { insecables: true });
  assert.equal(md, 'Le risque se définit ainsi :\n\n$$R=f(incertitude (E);indésirabilité (E))$$\n\nSuite du texte.');
});

test('formules : en ligne intactes ; prix, code et dollars échappés laissés', () => {
  const md = preparerMarkdownExport('Avec $x : y$ et $[[a|b]]$, 5 $ de prix ; `$a$` et \\$z$.', () => null, { insecables: true });
  assert.ok(md.includes('$x : y$'), md);
  assert.ok(md.includes('$[[a|b]]$'), md);
  assert.ok(md.includes('5 $ de prix ;'), md);
  assert.ok(md.includes('`$a$`'), md);
  assert.ok(md.includes('\\$z$'), md);
});

test('formules : dans un encadré, sans ligne vide, aller-retour exact', () => {
  const a = abriterFormules('> [!note]\n> $$\n> a = b\n>\n> c\n> $$\n');
  assert.deepEqual(a.formules, ['$$a = b\nc$$']);
  assert.equal(a.texte, '> [!note]\n> ZFAFORMULE0Z\n');
  assert.equal(rendreFormules(a.texte, a.formules), '> [!note]\n> $$a = b\nc$$\n');
  // Rien à abriter : le texte tel quel.
  assert.deepEqual(abriterFormules('Sans formule, 10 $.'), { texte: 'Sans formule, 10 $.', formules: [] });
});
