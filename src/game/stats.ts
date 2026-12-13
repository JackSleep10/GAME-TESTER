import { PlayerStats, StatId } from './types';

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
  const effectiveCore: PlayerStats = {
    ...base,
    str: base.str + (bonuses.str || 0),
    dex: base.dex + (bonuses.dex || 0),
    int: base.int + (bonuses.int || 0),
    vit: base.vit + (bonuses.vit || 0),
  };
  const attr = attributeBonuses(effectiveCore);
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


