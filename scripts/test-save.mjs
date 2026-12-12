// Save-system round-trip smoke test. Bundles src/game/save.ts with esbuild
// and exercises it against an in-memory localStorage mock.
// Run: node scripts/test-save.mjs
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { buildSync } from 'esbuild';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const tmp = mkdtempSync(join(tmpdir(), 'ashen-save-test-'));
const out = join(tmp, 'save.bundle.cjs');

buildSync({
  entryPoints: [join(root, 'src/game/save.ts')],
  bundle: true,
  format: 'cjs',
  platform: 'node',
  logLevel: 'error',
  outfile: out,
});

// In-memory localStorage mock (installed before require).
const store = new Map();
globalThis.localStorage = {
  getItem: (k) => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => void store.set(k, String(v)),
  removeItem: (k) => void store.delete(k),
  clear: () => store.clear(),
};

const { newCharacter, saveGame, loadSave, resetSave, addXp } = await import(pathToFileURL(out).href);

let failures = 0;
const check = (name, cond) => {
  console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}`);
  if (!cond) failures++;
};

// 1) Fresh save → load round-trips
resetSave();
const c = newCharacter('ranger');
saveGame(c);
const loaded = loadSave();
check('round-trip preserves classId', loaded?.classId === 'ranger');
check('round-trip preserves level', loaded?.level === 1);
check('round-trip preserves starting weapon', loaded?.equipped?.weapon?.baseDamage != null || !!loaded?.equipped?.weapon);

// 2) Second save keeps a .bak of the previous state
const goldBefore = loaded.gold;
saveGame({ ...loaded, gold: goldBefore + 500 });
check('backup created on overwrite', store.has('ashen_realm_save_v1.bak'));

// 3) Corrupted main save falls back to backup
store.set('ashen_realm_save_v1', '{not json!!!');
const recovered = loadSave();
check('corrupt main falls back to backup', recovered?.gold === goldBefore);

// 4) Save from the future (and no backup) is refused
store.clear();
store.set('ashen_realm_save_v1', JSON.stringify({ ...c, version: 999 }));
check('future version refused', loadSave() === null);

// 5) addXp grants skill points on level-up
const rich = addXp({ ...c, xp: 0 }, 100000);
check('addXp levels up and grants SP', rich.level > 1 && rich.skillPoints > 0);

rmSync(tmp, { recursive: true, force: true });
if (failures) {
  console.error(`\n${failures} test(s) failed`);
  process.exit(1);
}
console.log('\nAll save-system smoke tests passed.');
