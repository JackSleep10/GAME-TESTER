import { PlayerStats, SaveData, ClassId, Rarity, CoreAttribute } from './types';
import { getClass, CLASSES } from './classes';
import { computeStats, levelFromXp, totalXpToReach } from './stats';
import { ITEM_TEMPLATES, findTemplate, rollAffixes } from './items';

export type { SaveData } from './types';

const SAVE_KEY = 'ashen_realm_save_v1';
const SAVE_BACKUP_KEY = `${SAVE_KEY}.bak`;
const SAVE_VERSION = 1;

export const DEFAULT_SAVE: SaveData = {
  version: SAVE_VERSION,
  classId: null,
  level: 1,
  xp: 0,
  skillPoints: 0,
  statPoints: 0,
  stats: { ...CLASSES.vanguard.stats },
  equipped: { weapon: null, helmet: null, chest: null, gloves: null, boots: null, ring: null, amulet: null },
  inventory: [],
  gold: 100,
  materials: 10,
  healthPotions: 3,
  manaPotions: 3,
  health: 100,
  mana: 50,
  allocatedPassives: [],
  relics: [],
  unlockedAreas: ['bonfire_hub', 'ashen_outskirts'],
  currentArea: 'bonfire_hub',
};

export function newCharacter(classId: ClassId): SaveData {
  const c = getClass(classId);
  const baseStats = { ...c.stats };
  // Class stats already have correct maxHealth/maxMana, computeStats adds attribute bonuses to other stats
  const computed = computeStats(baseStats, {});
  const save: SaveData = {
    ...DEFAULT_SAVE,
    classId,
    level: 1,
    xp: 0,
    skillPoints: 0,
    statPoints: 0,
    stats: baseStats,
    equipped: { weapon: { ...c.startingWeapon, instanceId: 'inst_weapon_start' }, helmet: null, chest: null, gloves: null, boots: null, ring: null, amulet: null },
    inventory: [],
    gold: 100,
    materials: 10,
    healthPotions: 3,
    manaPotions: 3,
    health: computed.maxHealth,
    mana: computed.maxMana,
    allocatedPassives: [],
    relics: [],
    unlockedAreas: ['bonfire_hub', 'ashen_outskirts'],
    currentArea: 'bonfire_hub',
  };
  return save;
}

function applySaveDefaults(data: any): SaveData {
  const d: SaveData = { ...DEFAULT_SAVE, ...data };
  if (d.healthPotions === undefined) d.healthPotions = DEFAULT_SAVE.healthPotions;
  if (d.manaPotions === undefined) d.manaPotions = DEFAULT_SAVE.manaPotions;
  if (d.health === undefined) d.health = DEFAULT_SAVE.health;
  if (d.mana === undefined) d.mana = DEFAULT_SAVE.mana;
  if (typeof d.statPoints !== 'number') d.statPoints = 0;
  if (!d.equipped) d.equipped = { weapon: null, helmet: null, chest: null, gloves: null, boots: null, ring: null, amulet: null };
  if (!d.inventory) d.inventory = [];
  if (!d.allocatedPassives) d.allocatedPassives = [];
  if (!Array.isArray(d.relics)) d.relics = [];
  if (!Array.isArray(d.unlockedAreas)) d.unlockedAreas = ['bonfire_hub', 'ashen_outskirts'];
  if (!d.unlockedAreas.includes('bonfire_hub')) d.unlockedAreas.unshift('bonfire_hub');
  if (!d.unlockedAreas.includes('ashen_outskirts')) d.unlockedAreas.push('ashen_outskirts');
  if (!d.currentArea) d.currentArea = 'bonfire_hub';
  return d;
}

// Read + validate one save slot. Returns null when unreadable, from the future,
// or structurally broken. `version < SAVE_VERSION` would land in the migration
// step below (none needed yet — v1 is the first version).
function readSave(key: string): SaveData | null {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    const data = JSON.parse(raw) as SaveData;
    if (!data || typeof data !== 'object') return null;
    if (typeof data.version !== 'number' || data.version > SAVE_VERSION) return null;
    // safety: ensure class exists
    if (data.classId && !CLASSES[data.classId as ClassId]) data.classId = null;
    return applySaveDefaults(data);
  } catch {
    return null;
  }
}

export function loadSave(): SaveData | null {
  // Primary slot first, then the last-known-good backup.
  return readSave(SAVE_KEY) ?? readSave(SAVE_BACKUP_KEY);
}

export function saveGame(data: SaveData): void {
  try {
    const prev = localStorage.getItem(SAVE_KEY);
    if (prev) localStorage.setItem(SAVE_BACKUP_KEY, prev); // keep last-known-good
    localStorage.setItem(SAVE_KEY, JSON.stringify(data));
  } catch (e) {
    console.warn('Save failed', e);
  }
}

export function resetSave(): void {
  try {
    localStorage.removeItem(SAVE_KEY);
  } catch (e) {
    console.warn('Reset failed', e);
  }
}

export function deriveStats(save: SaveData): PlayerStats {
  const c = save.classId ? getClass(save.classId) : null;
  const base = save.stats ?? (c ? c.stats : CLASSES.vanguard.stats);
  // Calculate item bonuses from equipped items; passives & level-ups live on save.stats
  const bonuses: Record<string, number> = {};
  if (save.equipped) {
    for (const slot of Object.keys(save.equipped)) {
      const item = save.equipped[slot as keyof typeof save.equipped];
      if (!item) continue;
      const affixes = (item as any).affixes ?? [];
      for (const a of affixes) {
        bonuses[a.stat] = (bonuses[a.stat] || 0) + a.value;
      }
      if (item.baseDamage) bonuses['damage'] = (bonuses['damage'] || 0) + item.baseDamage;
      if (item.baseArmor) bonuses['armor'] = (bonuses['armor'] || 0) + item.baseArmor;
    }
  }
  return computeStats(base, bonuses);
}

export function addXp(save: SaveData, amount: number): SaveData {
  if (amount <= 0) return save;
  const next = { ...save, xp: save.xp + amount };
  const newLevel = levelFromXp(next.xp);
  const skillPointsGained = newLevel - next.level;
  next.level = newLevel;
  next.skillPoints += skillPointsGained;
  if (skillPointsGained > 0) {
    // level up stat bonus
    const s = { ...next.stats };
    s.maxHealth += 10 * skillPointsGained;
    s.maxMana += 5 * skillPointsGained;
    s.damage += 2 * skillPointsGained;
    next.stats = s;
    next.statPoints = (next.statPoints || 0) + 2 * skillPointsGained;
    const derived = deriveStats(next);
    next.health = derived.maxHealth;
    next.mana = derived.maxMana;
  }
  return next;
}

export function allocateStatPoint(save: SaveData, stat: CoreAttribute): SaveData {
  if ((save.statPoints || 0) <= 0) return save;
  const s = { ...save.stats, [stat]: (save.stats[stat] || 0) + 1 };
  const next: SaveData = {
    ...save,
    statPoints: save.statPoints - 1,
    stats: s,
  };
  const derived = deriveStats(next);
  next.health = Math.min(derived.maxHealth, next.health);
  next.mana = Math.min(derived.maxMana, next.mana);
  return next;
}

export function spawnLoot(
  enemyLevel: number,
  guaranteedRareOrBetter = false,
): { item?: any; gold: number; materials: number } {
  const roll = Math.random();
  let rarity: Rarity = 'common';
  if (guaranteedRareOrBetter) {
    if (roll < 0.15) rarity = 'legendary';
    else if (roll < 0.45) rarity = 'epic';
    else rarity = 'rare';
  } else {
    if (roll < 0.05) rarity = 'legendary';
    else if (roll < 0.15) rarity = 'epic';
    else if (roll < 0.30) rarity = 'rare';
    else if (roll < 0.55) rarity = 'magic';
  }

  let item: any = undefined;
  if (guaranteedRareOrBetter || rarity !== 'common' || Math.random() < 0.25) {
    const matching = ITEM_TEMPLATES.filter((t) => t.rarity === rarity);
    const pool = matching.length > 0 ? matching : ITEM_TEMPLATES;
    const base = pool[Math.floor(Math.random() * pool.length)];
    const template = findTemplate(base.id) ?? base;
    item = {
      ...template,
      rarity,
      affixes: rollAffixes(template, rarity),
      instanceId: `loot_${Date.now()}_${Math.floor(Math.random() * 10000)}`,
    };
  }
  const gold = Math.floor(5 + enemyLevel * 2 + Math.random() * 10);
  const materials = Math.random() < 0.4 ? 1 : 0;
  return { item, gold, materials };
}
