import classesJson from '../data/classes.json';
import skillsJson from '../data/skills.json';
import enemiesJson from '../data/enemies.json';
import relicsJson from '../data/relics.json';
import type { CharacterClass, ClassId, Skill, SkillId, ItemDefinition } from './types';

type SkillsJson = Record<SkillId, Skill & {
  damageMultiplier?: number;
  hitboxRadius?: number;
  range?: number;
}>;

type EnemiesJson = Record<string, {
  id: string;
  name: string;
  spriteKey: string;
  scale: number;
  baseHealth: number;
  healthPerLevel: number;
  baseDamage: number;
  damagePerLevel: number;
  attackDamageBase: number;
  attackDamagePerLevel: number;
  armor: number;
  moveSpeed: number;
  attackRange: number;
  xpReward: number;
  goldReward: number;
  patterns: string[];
}>;

type RelicsJson = Array<{
  id: string;
  name: string;
  classId: ClassId;
  rarity: string;
  description: string;
  affectedSkill: SkillId;
  modifier: Record<string, unknown>;
}>;

export const GAME_DATA = {
  classes: classesJson as Record<ClassId, CharacterClass>,
  skills: skillsJson as SkillsJson,
  enemies: enemiesJson as EnemiesJson,
  relics: relicsJson as RelicsJson,
};

const REQUIRED_ENEMY_FIELDS = [
  'id', 'name', 'spriteKey', 'baseHealth', 'baseDamage', 'attackDamageBase',
  'moveSpeed', 'attackRange', 'xpReward', 'goldReward',
] as const;
const REQUIRED_STAT_FIELDS = [
  'maxHealth', 'maxMana', 'damage', 'attackSpeed', 'critChance', 'armor',
] as const;

// Fail fast at boot when data files drift out of sync — a silent bad JSON cast
// otherwise only surfaces as a runtime crash deep inside a scene.
export function validateGameData(): string[] {
  const problems: string[] = [];

  for (const [classId, cls] of Object.entries(GAME_DATA.classes)) {
    if (!cls?.stats) problems.push(`class ${classId}: missing stats`);
    else for (const f of REQUIRED_STAT_FIELDS) {
      if (typeof (cls.stats as unknown as Record<string, unknown>)[f] !== 'number') {
        problems.push(`class ${classId}: stats.${f} must be a number`);
      }
    }
    if (!Array.isArray(cls.skills) || cls.skills.length === 0) {
      problems.push(`class ${classId}: skills must be a non-empty array`);
    } else {
      for (const s of cls.skills) {
        if (!GAME_DATA.skills[s as SkillId]) problems.push(`class ${classId}: unknown skill "${s}"`);
      }
    }
  }

  for (const [skillId, skill] of Object.entries(GAME_DATA.skills)) {
    if (skill.classId && !GAME_DATA.classes[skill.classId as ClassId]) {
      problems.push(`skill ${skillId}: unknown classId "${skill.classId}"`);
    }
    for (const f of ['cooldown', 'manaCost'] as const) {
      if (typeof skill[f] !== 'number' || skill[f] < 0) {
        problems.push(`skill ${skillId}: ${f} must be a non-negative number`);
      }
    }
  }

  for (const [enemyId, e] of Object.entries(GAME_DATA.enemies)) {
    if (e.id !== enemyId) problems.push(`enemy ${enemyId}: id field mismatch ("${e.id}")`);
    for (const f of REQUIRED_ENEMY_FIELDS) {
      if (!(f in e)) problems.push(`enemy ${enemyId}: missing "${f}"`);
    }
  }

  const relicIds = new Set<string>();
  for (const r of GAME_DATA.relics) {
    if (!r?.id) { problems.push('relic without id'); continue; }
    if (relicIds.has(r.id)) problems.push(`duplicate relic id "${r.id}"`);
    relicIds.add(r.id);
    if (!GAME_DATA.classes[r.classId]) problems.push(`relic ${r.id}: unknown classId "${r.classId}"`);
    if (!GAME_DATA.skills[r.affectedSkill]) problems.push(`relic ${r.id}: unknown affectedSkill "${r.affectedSkill}"`);
  }

  return problems;
}

const dataProblems = validateGameData();
if (dataProblems.length > 0) {
  throw new Error(`[ASHEN DATA] Invalid game data:\n - ${dataProblems.join('\n - ')}`);
}

export function logLoadedGameData(): void {
  const classIds = Object.keys(GAME_DATA.classes) as ClassId[];
  const skillIds = Object.keys(GAME_DATA.skills) as SkillId[];
  const enemyIds = Object.keys(GAME_DATA.enemies);
  const relicIds = GAME_DATA.relics.map(r => r.id);

  console.log('[ASHEN DATA] Game data loaded:');
  console.log(`  Classes (${classIds.length}): ${classIds.join(', ')}`);
  console.log(`  Skills (${skillIds.length}): ${skillIds.join(', ')}`);
  console.log(`  Enemies (${enemyIds.length}): ${enemyIds.join(', ')}`);
  console.log(`  Relics (${relicIds.length}): ${relicIds.join(', ')}`);
}