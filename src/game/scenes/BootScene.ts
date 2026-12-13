import Phaser from 'phaser';
import { Store } from '../store';
import { SaveData } from '../types';
import { COLORS } from '../constants';
import { logLoadedGameData } from '../dataLoader';

export class BootScene extends Phaser.Scene {
  private store!: Store<SaveData>;
  private onGameStart!: () => void;

  init(data: { store: Store<SaveData>; onGameStart: () => void }) {
    this.store = data.store;
    this.onGameStart = data.onGameStart;
  }

  constructor() {
    super('Boot');
  }
  preload() {
    // Players
    this.load.image('player_vanguard', '/assets/pixel/player_vanguard.png');
    this.load.image('player_arcanist', '/assets/pixel/player_arcanist.png');
    this.load.image('player_ranger', '/assets/pixel/player_ranger.png');
    // Portraits
    this.load.image('portrait_vanguard', '/assets/pixel/portrait_vanguard.png');
    this.load.image('portrait_arcanist', '/assets/pixel/portrait_arcanist.png');
    this.load.image('portrait_ranger', '/assets/pixel/portrait_ranger.png');
    // Enemies
    this.load.image('enemy_grunt', '/assets/pixel/enemy_grunt.png');
    this.load.image('enemy_elite', '/assets/pixel/enemy_elite.png');
    this.load.image('enemy_boss', '/assets/pixel/enemy_boss.png');
    // NPCs
    this.load.image('npc_orin', '/assets/pixel/npc_orin.png');
    this.load.image('npc_vael', '/assets/pixel/npc_vael.png');
    this.load.image('npc_oswald', '/assets/pixel/npc_oswald.png');
    // Map & props
    this.load.image('tile_floor_ashen', '/assets/pixel/tile_floor_ashen.png');
    this.load.image('tile_floor_crypt', '/assets/pixel/tile_floor_crypt.png');
    this.load.image('tile_floor_rift', '/assets/pixel/tile_floor_rift.png');
    this.load.image('tile_floor_sanctum', '/assets/pixel/tile_floor_sanctum.png');
    this.load.image('tile_wall', '/assets/pixel/tile_wall.png');
    this.load.image('portal_exit', '/assets/pixel/portal_exit.png');
    this.load.image('loot_bag', '/assets/pixel/loot_bag.png');
    // Props
    this.load.image('prop_bonfire', '/assets/pixel/prop_bonfire.png');
    this.load.image('prop_shrine', '/assets/pixel/prop_shrine.png');
    this.load.image('prop_chest', '/assets/pixel/prop_chest.png');
    this.load.image('prop_pillar', '/assets/pixel/prop_pillar.png');
    this.load.image('prop_brazier', '/assets/pixel/prop_brazier.png');
    this.load.image('prop_crystal', '/assets/pixel/prop_crystal.png');
    this.load.image('prop_sarcophagus', '/assets/pixel/prop_sarcophagus.png');
    // Animated sprite sheets
    this.load.spritesheet('player_vanguard_sheet', '/assets/pixel/player_vanguard_sheet.png', { frameWidth: 72, frameHeight: 96 });
    this.load.spritesheet('player_arcanist_sheet', '/assets/pixel/player_arcanist_sheet.png', { frameWidth: 72, frameHeight: 96 });
    this.load.spritesheet('player_ranger_sheet', '/assets/pixel/player_ranger_sheet.png', { frameWidth: 72, frameHeight: 96 });
    this.load.spritesheet('player_vanguard_magic_sheet', '/assets/pixel/player_vanguard_magic_sheet.png', { frameWidth: 72, frameHeight: 96 });
    this.load.spritesheet('player_vanguard_bow_sheet', '/assets/pixel/player_vanguard_bow_sheet.png', { frameWidth: 72, frameHeight: 96 });
    this.load.spritesheet('player_arcanist_melee_sheet', '/assets/pixel/player_arcanist_melee_sheet.png', { frameWidth: 72, frameHeight: 96 });
    this.load.spritesheet('player_arcanist_bow_sheet', '/assets/pixel/player_arcanist_bow_sheet.png', { frameWidth: 72, frameHeight: 96 });
    this.load.spritesheet('player_ranger_melee_sheet', '/assets/pixel/player_ranger_melee_sheet.png', { frameWidth: 72, frameHeight: 96 });
    this.load.spritesheet('player_ranger_magic_sheet', '/assets/pixel/player_ranger_magic_sheet.png', { frameWidth: 72, frameHeight: 96 });
    this.load.spritesheet('enemy_grunt_sheet', '/assets/pixel/enemy_grunt_sheet.png', { frameWidth: 64, frameHeight: 84 });
    this.load.spritesheet('enemy_elite_sheet', '/assets/pixel/enemy_elite_sheet.png', { frameWidth: 84, frameHeight: 104 });
    this.load.spritesheet('enemy_boss_sheet', '/assets/pixel/enemy_boss_sheet.png', { frameWidth: 136, frameHeight: 160 });
  }
  create() {
    logLoadedGameData();
    this.scene.start('ClassSelect', { store: this.store, onGameStart: this.onGameStart });
  }
}