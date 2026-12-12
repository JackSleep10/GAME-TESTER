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
  enemies: enemiesJson,
  relics: relicsJson,
};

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