import { ItemDefinition, ItemAffix, Rarity, ItemSlot, StatId, WeaponType, CoreAttribute, PlayerStats } from './types';

// ---------- Affix pool ----------
export const AFFIXES: ItemAffix[] = [
  // Weapon damage affixes
  { id: 'aff_dmg_minor', name: 'of Might', stat: 'damage', min: 3, max: 6, rarity: ['magic', 'rare', 'epic', 'legendary'], slots: ['weapon'] },
  { id: 'aff_dmg_major', name: 'of Power', stat: 'damage', min: 8, max: 14, rarity: ['rare', 'epic', 'legendary'], slots: ['weapon'] },
  { id: 'aff_crit_minor', name: 'of Precision', stat: 'critChance', min: 3, max: 6, rarity: ['magic', 'rare', 'epic', 'legendary'], slots: ['weapon', 'ring', 'amulet'] },
  { id: 'aff_speed_minor', name: 'of Swiftness', stat: 'attackSpeed', min: 0.1, max: 0.2, rarity: ['magic', 'rare', 'epic', 'legendary'], slots: ['weapon', 'gloves'] },

  // Armor / defense affixes
  { id: 'aff_armor_minor', name: 'of Guarding', stat: 'armor', min: 3, max: 6, rarity: ['magic', 'rare', 'epic', 'legendary'], slots: ['helmet', 'chest', 'gloves', 'boots'] },
  { id: 'aff_armor_major', name: 'of Bulwark', stat: 'armor', min: 8, max: 14, rarity: ['rare', 'epic', 'legendary'], slots: ['chest'] },
  { id: 'aff_hp_minor', name: 'of Vitality', stat: 'maxHealth', min: 15, max: 30, rarity: ['magic', 'rare', 'epic', 'legendary'], slots: ['chest', 'amulet', 'ring'] },
  { id: 'aff_dodge_minor', name: 'of Evasion', stat: 'dodgeChance', min: 3, max: 6, rarity: ['rare', 'epic', 'legendary'], slots: ['boots', 'gloves'] },

  // Mana / elemental affixes
  { id: 'aff_mana_minor', name: 'of Insight', stat: 'maxMana', min: 12, max: 24, rarity: ['magic', 'rare', 'epic', 'legendary'], slots: ['amulet', 'ring', 'chest'] },
  { id: 'aff_mana_cost_minor', name: 'of Efficiency', stat: 'manaCostReduction', min: 10, max: 20, rarity: ['rare', 'epic', 'legendary'], slots: ['amulet', 'ring'] },
  { id: 'aff_elem_minor', name: 'of the Storm', stat: 'elementalDamage', min: 4, max: 8, rarity: ['magic', 'rare', 'epic', 'legendary'], slots: ['weapon', 'amulet', 'ring'] },

  // Core attributes (enable cross-class weapon builds)
  { id: 'aff_str_minor', name: 'of the Titan', stat: 'str', min: 2, max: 4, rarity: ['magic', 'rare', 'epic', 'legendary'], slots: ['helmet', 'chest', 'gloves', 'boots', 'ring', 'amulet'] },
  { id: 'aff_dex_minor', name: 'of the Lynx', stat: 'dex', min: 2, max: 4, rarity: ['magic', 'rare', 'epic', 'legendary'], slots: ['helmet', 'chest', 'gloves', 'boots', 'ring', 'amulet'] },
  { id: 'aff_int_minor', name: 'of the Sage', stat: 'int', min: 2, max: 4, rarity: ['magic', 'rare', 'epic', 'legendary'], slots: ['helmet', 'chest', 'gloves', 'boots', 'ring', 'amulet'] },
  { id: 'aff_vit_minor', name: 'of the Oak', stat: 'vit', min: 2, max: 4, rarity: ['magic', 'rare', 'epic', 'legendary'], slots: ['helmet', 'chest', 'gloves', 'boots', 'ring', 'amulet'] },

  // Utility
  { id: 'aff_move_minor', name: 'of Speed', stat: 'moveSpeed', min: 15, max: 30, rarity: ['rare', 'epic', 'legendary'], slots: ['boots'] },
  { id: 'aff_gold_minor', name: 'of Prosperity', stat: 'goldGain', min: 10, max: 20, rarity: ['magic', 'rare', 'epic', 'legendary'], slots: ['amulet', 'ring'] },
  { id: 'aff_xp_minor', name: 'of Learning', stat: 'xpGain', min: 10, max: 20, rarity: ['rare', 'epic', 'legendary'], slots: ['helmet', 'amulet'] },
];

// ---------- Base item templates (20+) ----------
export const ITEM_TEMPLATES: ItemDefinition[] = [
  // Weapons
  {
    id: 'iron_cleaver', name: 'Iron Cleaver', slot: 'weapon', rarity: 'common', baseDamage: 6, affixes: [], color: '#8a8a8a', weaponType: 'melee', requirements: { str: 14 },
  },
  {
    id: 'oak_wand', name: 'Oak Wand', slot: 'weapon', rarity: 'common', baseDamage: 4, affixes: [], color: '#a67c52', weaponType: 'magic', requirements: { int: 14 },
  },
  {
    id: 'hunter_bow', name: 'Hunter Bow', slot: 'weapon', rarity: 'common', baseDamage: 5, affixes: [], color: '#5d4037', weaponType: 'bow', requirements: { dex: 14 },
  },
  {
    id: 'ashen_blade', name: 'Ashen Blade', slot: 'weapon', rarity: 'magic', baseDamage: 10, affixes: [], color: '#b8b8b8', weaponType: 'melee', requirements: { str: 16 },
  },
  {
    id: 'void_staff', name: 'Void Staff', slot: 'weapon', rarity: 'rare', baseDamage: 14, affixes: [], color: '#7aa3e8', weaponType: 'magic', requirements: { int: 18 },
  },
  {
    id: 'storm_bow', name: 'Storm Bow', slot: 'weapon', rarity: 'rare', baseDamage: 13, affixes: [], color: '#a3d977', weaponType: 'bow', requirements: { dex: 18 },
  },
  {
    id: 'ember_reaver', name: 'Ember Reaver', slot: 'weapon', rarity: 'epic', baseDamage: 22, affixes: [], color: '#d47d2a', weaponType: 'melee', requirements: { str: 20 },
  },
  {
    id: 'soul_river', name: 'Soul River', slot: 'weapon', rarity: 'legendary', baseDamage: 35, affixes: [], color: '#c36aff', signature: 'voidheart', weaponType: 'melee', requirements: { str: 22, int: 14 },
  },

  // Helmets
  {
    id: 'leather_cap', name: 'Leather Cap', slot: 'helmet', rarity: 'common', baseArmor: 2, affixes: [], color: '#5d4037',
  },
  {
    id: 'iron_helm', name: 'Iron Helm', slot: 'helmet', rarity: 'common', baseArmor: 4, affixes: [], color: '#8a8a8a',
  },
  {
    id: 'arcane_circlet', name: 'Arcane Circlet', slot: 'helmet', rarity: 'rare', baseArmor: 6, affixes: [], color: '#7aa3e8',
  },

  // Chest
  {
    id: 'tunic', name: "Scavenger's Tunic", slot: 'chest', rarity: 'common', baseArmor: 3, affixes: [], color: '#5d4037',
  },
  {
    id: 'chain_mail', name: 'Chain Mail', slot: 'chest', rarity: 'common', baseArmor: 6, affixes: [], color: '#8a8a8a',
  },
  {
    id: 'plated_vest', name: 'Plated Vest', slot: 'chest', rarity: 'rare', baseArmor: 12, affixes: [], color: '#b8b8b8',
  },
  {
    id: 'dragonscale_mail', name: 'Dragonscale Mail', slot: 'chest', rarity: 'epic', baseArmor: 20, affixes: [], color: '#d47d2a',
  },

  // Gloves
  {
    id: 'cloth_gloves', name: 'Cloth Gloves', slot: 'gloves', rarity: 'common', baseArmor: 1, affixes: [], color: '#a67c52',
  },
  {
    id: 'leather_gloves', name: 'Leather Gloves', slot: 'gloves', rarity: 'common', baseArmor: 3, affixes: [], color: '#5d4037',
  },

  // Boots
  {
    id: 'ragged_boots', name: 'Ragged Boots', slot: 'boots', rarity: 'common', baseArmor: 1, affixes: [], color: '#5d4037',
  },
  {
    id: 'traveler_boots', name: "Traveler's Boots", slot: 'boots', rarity: 'common', baseArmor: 3, affixes: [], color: '#8a8a8a',
  },
  {
    id: 'stormstep_boots', name: 'Stormstep Boots', slot: 'boots', rarity: 'legendary', baseArmor: 6, affixes: [], color: '#c36aff', signature: 'stormstep',
  },

  // Rings
  {
    id: 'iron_ring', name: 'Iron Ring', slot: 'ring', rarity: 'common', baseArmor: 0, affixes: [], color: '#8a8a8a',
  },
  {
    id: 'voidheart_ring', name: 'Voidheart Ring', slot: 'ring', rarity: 'legendary', baseArmor: 2, affixes: [], color: '#c36aff', signature: 'voidheart',
  },

  // Amulets
  {
    id: 'bone_amulet', name: 'Bone Amulet', slot: 'amulet', rarity: 'common', baseArmor: 0, affixes: [], color: '#b8b8b8',
  },
  {
    id: 'warden_amulet', name: "Warden's Oath", slot: 'amulet', rarity: 'legendary', baseArmor: 3, affixes: [], color: '#c36aff', signature: 'wardens_oath',
  },
];

export function findTemplate(id: string): ItemDefinition | undefined {
  return ITEM_TEMPLATES.find((t) => t.id === id);
}

export function rollAffixes(template: ItemDefinition, rarity: Rarity): ItemAffix[] {
  const eligible = AFFIXES.filter(
    (a) => a.slots.includes(template.slot) && a.rarity.includes(rarity),
  );
  if (eligible.length === 0) return [];
  const count = rarity === 'common' ? 0 : rarity === 'magic' ? 1 : rarity === 'rare' ? 2 : rarity === 'epic' ? 3 : 4;
  const shuffled = [...eligible].sort(() => Math.random() - 0.5);
  return shuffled.slice(0, count).map((a) => ({
    ...a,
    value: Math.floor(Math.random() * (a.max - a.min + 1)) + a.min,
  }));
}

export const RARITY_COLORS: Record<Rarity, string> = {
  common: '#b0b0b0',
  magic: '#a3b8ff',
  rare: '#ffd700',
  epic: '#d47d2a',
  legendary: '#c36aff',
};

export function rarityRoll(): Rarity {
  const r = Math.random();
  if (r < 0.60) return 'common';
  if (r < 0.85) return 'magic';
  if (r < 0.95) return 'rare';
  if (r < 0.99) return 'epic';
  return 'legendary';
}

export function resolveWeaponType(item: ItemDefinition | null | undefined): WeaponType | 'unarmed' {
  if (!item || item.slot !== 'weapon') return 'unarmed';
  return item.weaponType ?? findTemplate(item.id)?.weaponType ?? 'melee';
}

export function getItemRequirements(item: ItemDefinition | null | undefined): Partial<Record<CoreAttribute, number>> {
  if (!item) return {};
  return item.requirements ?? findTemplate(item.id)?.requirements ?? {};
}

export function canEquipItem(item: ItemDefinition, stats: PlayerStats): { ok: boolean; missing: string[] } {
  const reqs = getItemRequirements(item);
  const missing: string[] = [];
  for (const [attr, req] of Object.entries(reqs) as [CoreAttribute, number][]) {
    if (typeof req === 'number' && (stats[attr] ?? 0) < req) {
      missing.push(`${attr.toUpperCase()} ${req} (have ${Math.floor(stats[attr] ?? 0)})`);
    }
  }
  return { ok: missing.length === 0, missing };
}
