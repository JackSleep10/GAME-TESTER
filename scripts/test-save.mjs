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
const outItems = join(tmp, 'items.bundle.cjs');
const outStats = join(tmp, 'stats.bundle.cjs');

buildSync({
  entryPoints: [join(root, 'src/game/save.ts')],
  bundle: true,
  format: 'cjs',
  platform: 'node',
  logLevel: 'error',
  outfile: out,
});

buildSync({
  entryPoints: [join(root, 'src/game/items.ts')],
  bundle: true,
  format: 'cjs',
  platform: 'node',
  logLevel: 'error',
  outfile: outItems,
});

buildSync({
  entryPoints: [join(root, 'src/game/stats.ts')],
  bundle: true,
  format: 'cjs',
  platform: 'node',
  logLevel: 'error',
  outfile: outStats,
});

// In-memory localStorage mock (installed before require).
const store = new Map();
globalThis.localStorage = {
  getItem: (k) => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => void store.set(k, String(v)),
  removeItem: (k) => void store.delete(k),
  clear: () => store.clear(),
};

const { newCharacter, saveGame, loadSave, resetSave, addXp, allocateStatPoint, deriveStats } = await import(pathToFileURL(out).href);
const { findTemplate, canEquipItem, resolveWeaponType } = await import(pathToFileURL(outItems).href);
const { computeStats } = await import(pathToFileURL(outStats).href);

let failures = 0;
const check = (name, cond) => {
  console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}`);
  if (!cond) failures++;
};

// Guard: no frame-based timer math (sec * 60) should remain in GameScene.ts.
// All timers must use seconds to prevent double-decrement / unit-mix bugs.
import { readFileSync } from 'node:fs';
const gameSceneSrc = readFileSync(join(root, 'src/game/scenes/GameScene.ts'), 'utf8');
const frameTimerViolations = gameSceneSrc.match(/sec \* 60/g) ?? [];
check('no frame-timer math (sec * 60) in GameScene.ts', frameTimerViolations.length === 0);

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

// 6) addXp grants statPoints (+2/level) and allocateStatPoint works
const van = newCharacter('vanguard');
const leveled = addXp({ ...van, xp: 0 }, 200);
check('addXp grants statPoints (+2 per level)', leveled.level > 1 && leveled.statPoints === (leveled.level - 1) * 2);
const alloc = allocateStatPoint(leveled, 'int');
check('allocateStatPoint increments int and decrements statPoints', alloc.stats.int === van.stats.int + 1 && alloc.statPoints === leveled.statPoints - 1);

// 7) canEquipItem enforces weapon stat requirements
const oakWand = findTemplate('oak_wand');
const hunterBow = findTemplate('hunter_bow');
const lv1Stats = deriveStats(van);
check('Lv.1 Vanguard blocked from oak_wand (INT 10 < 14)', canEquipItem(oakWand, lv1Stats).ok === false);
let intVan = { ...van, statPoints: 4 };
for (let i = 0; i < 4; i++) intVan = allocateStatPoint(intVan, 'int');
check('Vanguard can equip oak_wand after +4 INT', canEquipItem(oakWand, deriveStats(intVan)).ok === true);

// 8) resolveWeaponType resolves melee, magic, bow, and unarmed
check('resolveWeaponType resolves all types',
  resolveWeaponType(findTemplate('iron_cleaver')) === 'melee' &&
  resolveWeaponType(oakWand) === 'magic' &&
  resolveWeaponType(hunterBow) === 'bow' &&
  resolveWeaponType(null) === 'unarmed'
);

// 9) computeStats applies gear +INT before attributeBonuses (elementalDamage)
const boosted = computeStats(van.stats, { int: 3 });
check('computeStats includes +INT bonus in int and elementalDamage', boosted.int === van.stats.int + 3 && boosted.elementalDamage === van.stats.int + 3);

rmSync(tmp, { recursive: true, force: true });
if (failures) {
  console.error(`\n${failures} test(s) failed`);
  process.exit(1);
}
console.log('\nAll save-system smoke tests passed.');
