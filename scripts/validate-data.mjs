// Dependency-free cross-check of src/data/*.json. Run: node scripts/validate-data.mjs
// Exits 1 and prints every problem found when the data is inconsistent.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const readJson = (p) => JSON.parse(readFileSync(join(root, 'src/data', p), 'utf8'));

const classes = readJson('classes.json');
const skills = readJson('skills.json');
const enemies = readJson('enemies.json');
const relics = readJson('relics.json');

const problems = [];

for (const [classId, cls] of Object.entries(classes)) {
  if (!cls?.stats) problems.push(`class ${classId}: missing stats`);
  for (const f of ['maxHealth', 'maxMana', 'damage', 'attackSpeed', 'critChance', 'armor']) {
    if (typeof cls?.stats?.[f] !== 'number') problems.push(`class ${classId}: stats.${f} must be a number`);
  }
  if (!Array.isArray(cls.skills) || cls.skills.length === 0) {
    problems.push(`class ${classId}: skills must be a non-empty array`);
  } else {
    for (const s of cls.skills) if (!skills[s]) problems.push(`class ${classId}: unknown skill "${s}"`);
  }
  if (!cls?.startingWeapon?.id) problems.push(`class ${classId}: missing startingWeapon`);
}

for (const [skillId, skill] of Object.entries(skills)) {
  if (skill.classId && !classes[skill.classId]) problems.push(`skill ${skillId}: unknown classId "${skill.classId}"`);
  for (const f of ['cooldown', 'manaCost']) {
    if (typeof skill[f] !== 'number' || skill[f] < 0) problems.push(`skill ${skillId}: ${f} must be a non-negative number`);
  }
  if (!skill.name || !skill.icon) problems.push(`skill ${skillId}: missing name/icon`);
}

for (const [enemyId, e] of Object.entries(enemies)) {
  if (e.id !== enemyId) problems.push(`enemy ${enemyId}: id field mismatch ("${e.id}")`);
  for (const f of ['name', 'spriteKey', 'baseHealth', 'baseDamage', 'attackDamageBase', 'moveSpeed', 'attackRange', 'xpReward', 'goldReward']) {
    if (e[f] === undefined) problems.push(`enemy ${enemyId}: missing "${f}"`);
  }
}

const seenRelics = new Set();
for (const r of relics) {
  if (!r?.id) { problems.push('relic without id'); continue; }
  if (seenRelics.has(r.id)) problems.push(`duplicate relic id "${r.id}"`);
  seenRelics.add(r.id);
  if (!classes[r.classId]) problems.push(`relic ${r.id}: unknown classId "${r.classId}"`);
  if (!skills[r.affectedSkill]) problems.push(`relic ${r.id}: unknown affectedSkill "${r.affectedSkill}"`);
  if (!r.modifier || typeof r.modifier !== 'object') problems.push(`relic ${r.id}: missing modifier object`);
}

if (problems.length) {
  console.error('✗ Data validation failed:\n - ' + problems.join('\n - '));
  process.exit(1);
}
console.log(`✓ Data validation OK — ${Object.keys(classes).length} classes, ${Object.keys(skills).length} skills, ${Object.keys(enemies).length} enemies, ${relics.length} relics`);
