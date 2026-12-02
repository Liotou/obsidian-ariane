// Ce que l'annuaire d'Obsidian exige : tout dans main.js, le manifeste, et la
// reprise des installations d'avant l'identifiant « ariane ».
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const Ariane = require('./obsidian-factice.js');
const { FICHIERS_JOINTS } = Ariane._test;
const RACINE = path.join(__dirname, '..');

test('fichiers joints : identiques à pandoc/, mcp/ et competence/, posés dans le dossier du greffon', async () => {
  const { fragment } = await import('../scripts/joindre.mjs');
  assert.equal(fs.readFileSync(path.join(RACINE, 'src/07a-fichiers-joints.js'), 'utf8'), fragment());
  for (const [rel, t] of Object.entries(FICHIERS_JOINTS)) assert.equal(t, fs.readFileSync(path.join(RACINE, rel), 'utf8'), rel);
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'ariane-joints-'));
  try {
    const g = Object.create(Ariane.prototype);
    g.manifest = { dir: 'plugins/ariane' };
    g.app = { vault: { adapter: { getFullPath: (p) => path.join(d, p) } } };
    const lua = g.cheminScriptPandoc('ariane.lua');
    assert.equal(fs.readFileSync(lua, 'utf8'), FICHIERS_JOINTS['pandoc/ariane.lua']);
    assert.ok(fs.existsSync(path.join(d, 'plugins/ariane/pandoc/zotero/lunajson/decoder.lua')));
    assert.equal(fs.existsSync(path.join(d, 'plugins/ariane/mcp')), false, 'seulement ce qui sert');
    fs.writeFileSync(lua, 'ancienne version');
    g.cheminScriptPandoc('ariane.lua');
    assert.equal(fs.readFileSync(lua, 'utf8'), FICHIERS_JOINTS['pandoc/ariane.lua'], 'une autre version est remplacée');
  } finally { fs.rmSync(d, { recursive: true, force: true }); }
});

test('manifeste : les règles de l’annuaire', () => {
  const m = JSON.parse(fs.readFileSync(path.join(RACINE, 'manifest.json'), 'utf8'));
  assert.match(m.id, /^[a-z-]+$/);
  assert.ok(!/obsidian|plugin$/.test(m.id) && !/obsidian|plugin/i.test(m.name + m.description));
  assert.ok(m.description.length <= 250 && m.description.endsWith('.'));
  assert.match(m.version, /^\d+\.\d+\.\d+$/);
  assert.equal(JSON.parse(fs.readFileSync(path.join(RACINE, 'versions.json'), 'utf8'))[m.version] !== undefined, true);
});

function ancienne(o) {
  const de = '.obsidian/plugins/obsidian-ariane', vers = '.obsidian/plugins/ariane';
  const f = new Map([[de + '/data.json', '{"dossierAnnotations":"Mes notes"}'], [de + '/main.js', 'vieux'], [de + '/cache-embeddings.json', 'c'],
    [de + '/assistant-apple-1', 'bin'], [vers + '/main.js', 'neuf'], [vers + '/manifest.json', '{}']]);
  const coupes = [], touches = { 'obsidian-ariane:atomise': ['k'], 'autre:x': ['y'] };
  const g = Object.create(Ariane.prototype);
  g.manifest = { id: 'ariane', dir: vers };
  g.app = { vault: { configDir: '.obsidian', adapter: { exists: async (p) => f.has(p), read: async (p) => f.get(p),
      list: async (p) => ({ files: [...f.keys()].filter((x) => x.startsWith(p + '/')), folders: [] }),
      copy: async (a, b) => { if (o && o.panne) throw new Error('disque'); f.set(b, f.get(a)); } } },
    plugins: { enabledPlugins: new Set(['obsidian-ariane']), disablePluginAndSave: async (id) => { coupes.push(id); } },
    hotkeyManager: { customKeys: touches, setHotkeys(id, t) { touches[id] = t; }, save: async () => {} } };
  g.saveData = async (d) => { f.set(vers + '/data.json', JSON.stringify(d)); };
  g.loadData = async () => (f.has(vers + '/data.json') ? JSON.parse(f.get(vers + '/data.json')) : null);
  return { g, f, coupes, touches, de, vers };
}

test('reprise de l’ancien identifiant : ancien greffon coupé, réglages, données et raccourcis copiés, ancien dossier intact', async () => {
  const { g, f, coupes, touches, de, vers } = ancienne();
  const avant = [...f].filter(([k]) => k.startsWith(de));
  const charge = await g.reprendreAncienDossier();
  assert.equal(charge.dossierAnnotations, 'Mes notes');
  assert.deepEqual(coupes, ['obsidian-ariane']);
  assert.equal(f.get(vers + '/data.json'), '{"dossierAnnotations":"Mes notes"}');
  assert.equal(f.get(vers + '/cache-embeddings.json'), 'c');
  assert.equal(f.get(vers + '/main.js'), 'neuf', 'le nouveau code n’est pas écrasé');
  assert.equal(f.has(vers + '/assistant-apple-1'), false);
  assert.deepEqual(touches['ariane:atomise'], ['k']);
  assert.deepEqual([...f].filter(([k]) => k.startsWith(de)), avant);
});

test('reprise interrompue : pas de réglages vides, et la suivante recommence', async () => {
  const { g, f, vers } = ancienne({ panne: true });
  await assert.rejects(g.loadSettings(), /disque/);
  assert.equal(f.has(vers + '/data.json'), false);
  const sans = ancienne();
  sans.f.delete(sans.de + '/data.json');
  assert.equal(await sans.g.reprendreAncienDossier(), null, 'rien à reprendre');
});
