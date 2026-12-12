import { ClassId, PlayerStats, CharacterClass, SkillId, Skill, ItemDefinition } from './types';
import { GAME_DATA } from './dataLoader';

export const CLASSES: Record<ClassId, CharacterClass> = GAME_DATA.classes;

export const SKILLS: Record<SkillId, Skill & {
  damageMultiplier?: number;
  hitboxRadius?: number;
  range?: number;
}> = GAME_DATA.skills;

export function getSkill(id: SkillId): Skill {
  return SKILLS[id];
}

export function getClass(id: ClassId): CharacterClass {
  return CLASSES[id];
}