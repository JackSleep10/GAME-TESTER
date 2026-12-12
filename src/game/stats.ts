import { PlayerStats, StatId, CharacterClass } from './types';
import { getClass } from './classes';

const STAT_ORDER: StatId[] = [
  'str', 'dex', 'int', 'vit', 'maxHealth', 'maxMana', 'damage', 'attackSpeed',
  'critChance', 'critMultiplier', 'armor', 'elementalDamage', 'manaCostReduction',
  'dodgeChance', 'moveSpeed', 'xpGain', 'goldGain',
];

// Derived attribute bonuses from core attributes
// Note: maxHealth and maxMana are NOT derived here - classes define their final values explicitly
// Only damage, critChance, armor, elementalDamage are derived from attributes
function attributeBonuses(stats: PlayerStats): Partial<Record<StatId, number>> {
  return {
    damage: Math.floor((stats.str + stats.dex) / 2),
    critChance: stats.dex * 0.5,
    armor: stats.vit * 0.5,
    elementalDamage: stats.int,
  };
}

export function computeStats(base: PlayerStats, bonuses: Record<string, number> = {}): PlayerStats {
  const attr = attributeBonuses(base);
  const out: PlayerStats = { ...base };
  for (const s of STAT_ORDER) {
    let val = base[s]; // Start with base value
    // Add attribute bonus if defined for this stat
    if (attr[s] !== undefined) val += attr[s];
    // Add item/passive bonuses
    if (bonuses[s] !== undefined) val += bonuses[s];
    out[s] = val;
  }
  // Clamp derived stats
  out.maxHealth = Math.max(1, Math.floor(out.maxHealth));
  out.maxMana = Math.max(1, Math.floor(out.maxMana));
  out.damage = Math.max(1, Math.floor(out.damage));
  out.attackSpeed = Math.max(0.2, parseFloat(out.attackSpeed.toFixed(2)));
  out.critChance = Math.max(0, parseFloat(out.critChance.toFixed(2)));
  out.armor = Math.max(0, parseFloat(out.armor.toFixed(2)));
  out.moveSpeed = Math.max(80, Math.floor(out.moveSpeed));
  return out;
}

export function itemStatBonuses(item: Record<string, number> | undefined): Record<string, number> {
  if (!item) return {};
  const b: Record<string, number> = {};
  // sum affix values
  const affixes: { stat: string; value: number }[] = (item as any).affixes ?? [];
  for (const a of affixes) {
    b[a.stat] = (b[a.stat] || 0) + a.value;
  }
  if (item.baseDamage) b['damage'] = (b['damage'] || 0) + item.baseDamage;
  if (item.baseArmor) b['armor'] = (b['armor'] || 0) + item.baseArmor;
  return b;
}

export function computePlayerStats(
  charClass: CharacterClass | null,
  equipped: Record<string, any> | undefined,
  customBaseStats?: PlayerStats,
): PlayerStats {
  const base = customBaseStats ?? (charClass ? charClass.stats : DEFAULT_BASE);
  let bonuses: Record<string, number> = {};
  if (equipped) {
    for (const slot of Object.keys(equipped)) {
      const item = equipped[slot];
      if (!item) continue;
      const b = itemStatBonuses(item);
      for (const k of Object.keys(b)) bonuses[k] = (bonuses[k] || 0) + b[k];
    }
  }
  return computeStats(base, bonuses);
}

// XP curve: reasonable exponential
export function xpForLevel(level: number): number {
  // XP needed to go from level-1 to level
  if (level <= 1) return 0;
  return Math.floor(100 * Math.pow(1.55, level - 2));
}

export function totalXpToReach(level: number): number {
  let sum = 0;
  for (let l = 2; l <= level; l++) sum += xpForLevel(l);
  return sum;
}

export function levelFromXp(xp: number): number {
  let level = 1;
  while (totalXpToReach(level + 1) <= xp) level += 1;
  return level;
}

const DEFAULT_BASE: PlayerStats = {
  str: 10, dex: 10, int: 10, vit: 10,
  maxHealth: 100, maxMana: 50, damage: 8, attackSpeed: 1.0,
  critChance: 5, critMultiplier: 150, armor: 2, elementalDamage: 0,
  manaCostReduction: 0, dodgeChance: 0, moveSpeed: 220, xpGain: 0, goldGain: 0,
};
