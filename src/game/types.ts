export type ClassId = 'vanguard' | 'arcanist' | 'ranger';

export type Rarity = 'common' | 'magic' | 'rare' | 'epic' | 'legendary';

export type ItemSlot = 'weapon' | 'helmet' | 'chest' | 'gloves' | 'boots' | 'ring' | 'amulet';

export type WeaponType = 'melee' | 'magic' | 'bow';
export type CoreAttribute = 'str' | 'dex' | 'int' | 'vit';

export type StatId =
  | 'str'
  | 'dex'
  | 'int'
  | 'vit'
  | 'maxHealth'
  | 'maxMana'
  | 'damage'
  | 'attackSpeed'
  | 'critChance'
  | 'critMultiplier'
  | 'armor'
  | 'elementalDamage'
  | 'manaCostReduction'
  | 'dodgeChance'
  | 'moveSpeed'
  | 'xpGain'
  | 'goldGain';

export interface PlayerStats {
  str: number;
  dex: number;
  int: number;
  vit: number;
  maxHealth: number;
  maxMana: number;
  damage: number;
  attackSpeed: number;
  critChance: number;
  critMultiplier: number;
  armor: number;
  elementalDamage: number;
  manaCostReduction: number;
  dodgeChance: number;
  moveSpeed: number;
  xpGain: number;
  goldGain: number;
}

export interface CharacterClass {
  id: ClassId;
  name: string;
  description: string;
  color: string;
  stats: PlayerStats;
  skills: SkillId[];
  startingWeapon: ItemDefinition;
}

export type SkillId =
  | 'basic_attack'
  | 'cleave'
  | 'shield_bash'
  | 'fireball'
  | 'frost_nova'
  | 'arcane_bolt'
  | 'rapid_shot'
  | 'evade';

export interface Skill {
  id: SkillId;
  name: string;
  description: string;
  classId: ClassId | null;
  icon: string;
  cooldown: number; // seconds
  manaCost: number;
  levelReq: number;
  type: 'active' | 'passive';
  // effect applied by combat system
  effect: 'none' | 'cleave' | 'shield' | 'fireball' | 'frostnova' | 'multishot' | 'evade';
}

export interface ItemAffix {
  id: string;
  name: string;
  stat: StatId;
  min: number;
  max: number;
  rarity: Rarity[];
  slots: ItemSlot[]; // which slots this affix can roll on
}

export interface ItemDefinition {
  id: string;
  name: string;
  slot: ItemSlot;
  rarity: Rarity;
  baseDamage?: number;
  baseArmor?: number;
  affixes: ItemAffix[];
  // legendaries have unique signature effects
  signature?: string;
  color: string;
  weaponType?: WeaponType;
  requirements?: Partial<Record<CoreAttribute, number>>;
}

export interface EquippedItem extends ItemDefinition {
  instanceId: string;
}

export interface InventoryItem extends ItemDefinition {
  instanceId: string;
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface PassiveNode {
  id: string;
  name: string;
  description: string;
  stat: StatId;
  value: number;
  cost: number; // skill points
  prereqs: string[];
  x: number;
  y: number;
}

export interface SaveData {
  version: number;
  classId: ClassId | null;
  level: number;
  xp: number;
  skillPoints: number;
  statPoints: number;
  stats: PlayerStats;
  equipped: Record<ItemSlot, EquippedItem | null>;
  inventory: InventoryItem[];
  gold: number;
  materials: number;
  healthPotions: number;
  manaPotions: number;
  health: number; // current health
  mana: number;   // current mana
  allocatedPassives: string[];
  relics: string[];
  unlockedAreas: string[];
  currentArea: string;
}

export interface CombatEntity {
  id: string;
  x: number;
  y: number;
  health: number;
  maxHealth: number;
  armor: number;
  damage: number;
  attackSpeed: number;
  critChance: number;
  critMultiplier: number;
  elementalDamage: number;
  moveSpeed: number;
  xpReward: number;
  goldReward: number;
  isEnemy: boolean;
  isBoss: boolean;
  isElite: boolean;
}

export interface DroppedItem {
  instanceId: string;
  item: ItemDefinition;
  x: number;
  y: number;
  pickedUp: boolean;
}

export interface DamageNumber {
  x: number;
  y: number;
  text: string;
  color: string;
  life: number;
}
