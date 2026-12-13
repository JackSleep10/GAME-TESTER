import Phaser from 'phaser';
import { CLASSES, SKILLS } from '../classes';
import { Store } from '../store';
import { SaveData, addXp, spawnLoot, saveGame, deriveStats } from '../save';
import { gameEvents, Panel } from '../events';
import { COLORS, SCREEN_W, SCREEN_H, TILE } from '../constants';
import { GAME_DATA } from '../dataLoader';
import type { ClassId, CharacterClass, ItemSlot, SkillId } from '../types';
import { soundFX } from '../audio';
import { resolveWeaponType } from '../items';

const PLAYER_SPEED = 220;
const ATTACK_RANGE = 70;
const ATTACK_WIDTH = 60;

const num = (v: unknown, fallback: number): number =>
  typeof v === 'number' && Number.isFinite(v) ? v : fallback;

export type AreaId = 'bonfire_hub' | 'ashen_outskirts' | 'forgotten_crypt' | 'corrupted_rift' | 'fallen_sanctum';

interface AreaDef {
  id: AreaId;
  name: string;
  enemyLevel: number;
  boss?: boolean;
  color: number;
}

const AREAS: Record<AreaId, AreaDef> = {
  bonfire_hub: { id: 'bonfire_hub', name: 'Bonfire Sanctuary', enemyLevel: 0, color: 0x3b2c22 },
  ashen_outskirts: { id: 'ashen_outskirts', name: 'Ashen Outskirts', enemyLevel: 1, color: 0x3d3a33 },
  forgotten_crypt: { id: 'forgotten_crypt', name: 'Forgotten Crypt', enemyLevel: 3, color: 0x2b2a35 },
  corrupted_rift: { id: 'corrupted_rift', name: 'Corrupted Rift', enemyLevel: 5, color: 0x3a2b3d },
  fallen_sanctum: { id: 'fallen_sanctum', name: 'Fallen Sanctum', enemyLevel: 8, boss: true, color: 0x4a2b2b },
};

interface EnemyData {
  id: string;
  kind: 'grunt' | 'elite' | 'boss';
  x: number;
  y: number;
  level: number;
  maxHealth: number;
  health: number;
  damage: number;
  armor: number;
  moveSpeed: number;
  baseMoveSpeed: number;
  attackRange: number;
  attackDamage: number;
  attackTimer: number;
  xpReward: number;
  goldReward: number;
  isBoss: boolean;
  isElite: boolean;
  sprite: Phaser.GameObjects.Sprite;
  shadow?: Phaser.GameObjects.Ellipse;
  healthBar: Phaser.GameObjects.Graphics;
  lastAttackDir: { x: number; y: number };
  attackPattern: 'melee' | 'ranged' | 'charge' | 'aoe';
  chargeTarget: { x: number; y: number } | null;
  chargeTimer: number;
  aoeTimer: number;
  aiState: 'chase' | 'windup' | 'attack' | 'hitstun';
  windupTimer: number;
  hitstunTimer: number;
  telegraph: Phaser.GameObjects.Graphics;
  bleedStacks: number;
  bleedTimer: number;
  slowTimer: number;
  shockTimer: number;
  specialState: 'none' | 'charge_windup' | 'ranged_windup' | 'aoe_windup';
  specialTimer: number;
  specialCooldown: number;
  specialTarget?: { x: number; y: number };
  animPhase?: number;
}

interface Projectile {
  id: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  speed: number;
  damage: number;
  range: number;
  traveled: number;
  owner: 'player' | 'enemy';
  kind?: 'fireball' | 'bolt' | 'arrow' | 'enemy';
  sprite: Phaser.GameObjects.GameObject;
  piercedIds?: string[];
}

interface DroppedItem {
  instanceId: string;
  kind: 'item' | 'gold' | 'chest' | 'potion_hp' | 'potion_mp' | 'relic';
  isBossChest?: boolean;
  item?: any;
  gold?: number;
  relicId?: string;
  relicName?: string;
  relicDesc?: string;
  x: number;
  y: number;
  sprite: Phaser.GameObjects.GameObject;
  label: Phaser.GameObjects.Text;
  pickedUp: boolean;
}

export class GameScene extends Phaser.Scene {
  private store!: Store<SaveData>;
  private save!: SaveData;
  private areaId: AreaId = 'ashen_outskirts';

  private cursors!: Phaser.Types.Input.Keyboard.CursorKeys;
  private keyW!: Phaser.Input.Keyboard.Key;
  private keyA!: Phaser.Input.Keyboard.Key;
  private keyS!: Phaser.Input.Keyboard.Key;
  private keyD!: Phaser.Input.Keyboard.Key;
  private keyP!: Phaser.Input.Keyboard.Key;
  private keyI!: Phaser.Input.Keyboard.Key;
  private keyC!: Phaser.Input.Keyboard.Key;
  private keyT!: Phaser.Input.Keyboard.Key;
  private key1!: Phaser.Input.Keyboard.Key;
  private key2!: Phaser.Input.Keyboard.Key;
  private key3!: Phaser.Input.Keyboard.Key;
  private keyQ!: Phaser.Input.Keyboard.Key;
  private keyE!: Phaser.Input.Keyboard.Key;
  private keyEsc!: Phaser.Input.Keyboard.Key;
  private pointer!: Phaser.Input.Pointer;

  private player!: Phaser.GameObjects.Sprite;
  private playerDir = { x: 1, y: 0 };
  private playerVx = 0;
  private playerVy = 0;
  private attackCooldown = 0;
  private skillCooldowns: Record<string, number> = {
    basic_attack: 0, cleave: 0, shield_bash: 0, fireball: 0,
    frost_nova: 0, arcane_bolt: 0, rapid_shot: 0, evade: 0,
  };
  private dashTimer = 0;
  private dashDir = { x: 0, y: 0 };

  private playerState: 'idle' | 'run' | 'attack' | 'hit' | 'dead' = 'idle';
  private playerStateTimer = 0;
  private hitstopTimer = 0;

  private ashGauge = 0;
  private ashBurnActive = false;
  private ashBurnTimer = 0;
  private tempArmorBonus = 0;
  private tempArmorTimer = 0;

  private enemies: EnemyData[] = [];
  private projectiles: Projectile[] = [];
  private damageNumbers: { x: number; y: number; text: string; color: number; life: number; sprite: Phaser.GameObjects.Text }[] = [];
  private drops: DroppedItem[] = [];
  private burnZones: { x: number; y: number; timer: number; tickTimer: number; damage: number; circle: Phaser.GameObjects.Arc }[] = [];
  private activeBanners: Phaser.GameObjects.Text[] = [];
  private particles: Phaser.GameObjects.Particles.ParticleEmitter | null = null;
  private footstepTimer = 0;
  private playerShadow: Phaser.GameObjects.Ellipse | null = null;
  private stridePhase = 0;
  private afterimageTimer = 0;
  private trauma = 0;
  private traumaTime = 0;
  private reduceShake = false;
  private comboCount = 0;
  private comboTimer = 0;
  private ambientEmitter: Phaser.GameObjects.Particles.ParticleEmitter | null = null;

  private interactables: { id: string; kind: 'bonfire' | 'npc_blacksmith' | 'npc_merchant' | 'npc_chronicler' | 'shrine'; x: number; y: number; label: string; used?: boolean; sprite: Phaser.GameObjects.GameObject; text: Phaser.GameObjects.Text }[] = [];
  private roomModifier: 'normal' | 'treasure' | 'elite' = 'normal';
  private exitCooldown = 0;

  private mapGraphics: Phaser.GameObjects.Graphics | null = null;
  private mapSprites: Phaser.GameObjects.GameObject[] = [];
  private walls: { x: number; y: number; w: number; h: number }[] = [];
  private exitZone: { x: number; y: number; w: number; h: number; to: AreaId } | null = null;

  private shakeTime = 0;
  private respawnFreezeTimer = 0;
  private isPaused = false;
  private hudSyncTimer = 0;
  private vitalSyncTimer = 0;

  constructor() {
    super('Game');
  }

  init(data: { store: Store<SaveData>; save: SaveData }) {
    this.store = data.store;
    this.save = data.save;
    this.areaId = (this.save.currentArea as AreaId) || 'bonfire_hub';
    this.isPaused = false;
    this.playerVx = 0;
    this.playerVy = 0;
    this.dashTimer = 0;
    this.hudSyncTimer = 0;
    this.vitalSyncTimer = 0;
    this.footstepTimer = 0;
    this.playerShadow = null;
    this.stridePhase = 0;
    this.afterimageTimer = 0;
    this.trauma = 0;
    this.traumaTime = 0;
    this.comboCount = 0;
    this.comboTimer = 0;
    this.ambientEmitter = null;
    this.playerState = 'idle';
    this.playerStateTimer = 0;
    this.hitstopTimer = 0;
    this.respawnFreezeTimer = 0;
    this.ashGauge = 0;
    this.ashBurnActive = false;
    this.ashBurnTimer = 0;
    this.tempArmorBonus = 0;
    this.tempArmorTimer = 0;
    this.burnZones = [];
    this.interactables = [];
    this.activeBanners = [];
    this.roomModifier = 'normal';
    this.exitCooldown = 0;
  }

  create() {
    this.cameras.main.setBackgroundColor(COLORS.bg);
    this.cameras.main.setBounds(0, 0, 2400, 2400);
    this.physics.world.setBounds(0, 0, 2400, 2400);

    this.pointer = this.input.activePointer;
    this.input.mouse?.disableContextMenu();

    const kb = this.input.keyboard!;
    this.cursors = kb.createCursorKeys();
    this.keyW = kb.addKey(Phaser.Input.Keyboard.KeyCodes.W);
    this.keyA = kb.addKey(Phaser.Input.Keyboard.KeyCodes.A);
    this.keyS = kb.addKey(Phaser.Input.Keyboard.KeyCodes.S);
    this.keyD = kb.addKey(Phaser.Input.Keyboard.KeyCodes.D);
    this.keyP = kb.addKey(Phaser.Input.Keyboard.KeyCodes.P);
    this.keyI = kb.addKey(Phaser.Input.Keyboard.KeyCodes.I);
    this.keyC = kb.addKey(Phaser.Input.Keyboard.KeyCodes.C);
    this.keyT = kb.addKey(Phaser.Input.Keyboard.KeyCodes.T);
    this.key1 = kb.addKey(Phaser.Input.Keyboard.KeyCodes.ONE);
    this.key2 = kb.addKey(Phaser.Input.Keyboard.KeyCodes.TWO);
    this.key3 = kb.addKey(Phaser.Input.Keyboard.KeyCodes.THREE);
    this.keyQ = kb.addKey(Phaser.Input.Keyboard.KeyCodes.Q);
    this.keyE = kb.addKey(Phaser.Input.Keyboard.KeyCodes.E);
    this.keyEsc = kb.addKey(Phaser.Input.Keyboard.KeyCodes.ESC);

    this.makeParticleTexture();
    this.particles = this.add.particles(0, 0, 'particle', {
      speed: { min: 20, max: 60 },
      scale: { start: 0.4, end: 0 },
      lifespan: 300,
      blendMode: 'ADDITIVE',
      emitting: false,
    });

    this.reduceShake = (() => { try { return localStorage.getItem('ashen_reduce_shake') === '1'; } catch { return false; } })();

    this.registerSpriteAnims();
    this.buildMap();
    this.spawnPlayer();
    this.spawnEnemies();

    const unsubStore = this.store.subscribe((s) => {
      this.save = s;
      this.syncStatsToPlayer();
    });

    const canAct = () => !this.isPaused && this.respawnFreezeTimer <= 0 && this.playerState !== 'dead';
    kb.on('keydown-ONE', () => { if (canAct()) this.tryBasicAttack(); });
    kb.on('keydown-TWO', () => { if (canAct()) this.useSkill(this.classSkill(1)); });
    kb.on('keydown-THREE', () => { if (canAct()) this.useSkill(this.classSkill(2)); });
    kb.on('keydown-Q', () => { if (canAct()) this.usePotion('health'); });
    kb.on('keydown-E', () => { if (canAct()) this.usePotion('mana'); });
    kb.on('keydown-R', () => { if (canAct()) this.triggerAshBurn(); });
    kb.on('keydown-F', () => { if (canAct()) this.tryInteract(); });

    const onCastSkill = (idx: number) => {
      if (!canAct()) return;
      if (idx === 0) this.tryBasicAttack();
      else this.useSkill(this.classSkill(idx));
    };
    const onUsePotion = (type: 'health' | 'mana') => {
      if (canAct()) this.usePotion(type);
    };
    const onIgniteAsh = () => { if (canAct()) this.triggerAshBurn(); };
    const onInteract = () => { if (canAct()) this.tryInteract(); };
    const onTravelArea = (payload: { areaId: AreaId; modifier?: 'normal' | 'treasure' | 'elite' }) => {
      if (payload?.areaId) this.travelToArea(payload.areaId, payload.modifier || 'normal');
    };
    const onShrineAccept = (shrineId: string) => this.acceptShrine(shrineId);
    gameEvents.on('cast-skill', onCastSkill);
    gameEvents.on('use-potion', onUsePotion);
    gameEvents.on('ignite-ash', onIgniteAsh);
    gameEvents.on('interact', onInteract);
    gameEvents.on('travel-area', onTravelArea);
    gameEvents.on('shrine-accept', onShrineAccept);

    const onAccess = (p: { reduceShake?: boolean }) => { if (typeof p?.reduceShake === 'boolean') this.reduceShake = p.reduceShake; };
    gameEvents.on('accessibility-change', onAccess);

    const onPanelState = (paused: boolean) => {
      this.isPaused = paused;
      this.time.paused = paused;
      if (paused) {
        this.physics.world.pause();
        this.tweens.pauseAll();
      } else {
        this.physics.world.resume();
        this.tweens.resumeAll();
      }
    };
    gameEvents.on('panel-state', onPanelState);
    this.events.once('shutdown', () => {
      this.isPaused = false;
      this.time.paused = false;
      soundFX.stopBgm();
      this.ambientEmitter?.destroy();
      this.ambientEmitter = null;
      gameEvents.off('panel-state', onPanelState);
      gameEvents.off('cast-skill', onCastSkill);
      gameEvents.off('use-potion', onUsePotion);
      gameEvents.off('ignite-ash', onIgniteAsh);
      gameEvents.off('interact', onInteract);
      gameEvents.off('travel-area', onTravelArea);
      gameEvents.off('shrine-accept', onShrineAccept);
      gameEvents.off('accessibility-change', onAccess);
      unsubStore();
    });

    const syncBgm = () => soundFX.startBgm(this.areaId === 'bonfire_hub' ? 'hub' : this.areaId === 'fallen_sanctum' ? 'boss' : 'dungeon');
    this.input.keyboard!.once('keydown', () => { soundFX.unlock(); syncBgm(); });
    this.input.once('pointerdown', () => { soundFX.unlock(); syncBgm(); });

    this.syncStatsToPlayer();
    this.emitHudState();
    gameEvents.emit('combat-log', { text: `Entered ${AREAS[this.areaId].name}`, type: 'system' });
  }

  private emitHudState() {
    const p = this.player as any;
    if (!p) return;
    gameEvents.emit('minimap', {
      areaId: this.areaId,
      player: { x: p.x, y: p.y, dirX: this.playerDir.x, dirY: this.playerDir.y },
      walls: this.walls,
      enemies: this.enemies.map((e) => ({ x: e.x, y: e.y, isBoss: e.isBoss, isElite: e.isElite })),
      exitZone: this.exitZone,
      interactables: this.interactables.filter((it) => !it.used).map((it) => ({ x: it.x, y: it.y, kind: it.kind })),
    });
    const near = this.interactables.find(
      (it) => !it.used && Math.hypot(it.x - p.x, it.y - p.y) < 85
    );
    const activeBoss = this.enemies.find((e) => e.isBoss && e.health > 0);
    gameEvents.emit('hud-live', {
      cooldowns: { ...this.skillCooldowns },
      shieldActive: (p.shieldTimer || 0) > 0,
      enemyCount: this.enemies.length,
      ashGauge: this.ashGauge,
      ashBurnActive: this.ashBurnActive,
      ashBurnTimer: this.ashBurnTimer,
      playerHurt: this.playerState === 'hit',
      boss: activeBoss ? { name: 'The Hollow Guardian', hp: Math.max(0, Math.ceil(activeBoss.health)), maxHp: activeBoss.maxHealth } : null,
      interactPrompt: near ? `[F] ${near.label}` : null,
      combo: this.comboCount,
    });
  }

  private triggerAshBurn() {
    if (this.isPaused || this.respawnFreezeTimer > 0 || this.ashBurnActive || this.ashGauge < 100) return;
    this.ashBurnActive = true;
    this.ashBurnTimer = 8.0;
    this.addDamageNumber((this.player as any).x, (this.player as any).y - 45, 'ASH IGNITE! 2x DMG', 0xff6b2b, true);
    gameEvents.emit('combat-log', { text: 'ASH IGNITE! 2x DMG for 8s (HP drains, +35% dmg taken)', type: 'combat' });
    this.triggerFeedback('large', (this.player as any).x, (this.player as any).y);
    soundFX.playIgnite();
    this.emitHudState();
  }

  private makeParticleTexture() {
    if (!this.textures.exists('particle')) {
      const g = this.make.graphics({ x: 0, y: 0 });
      g.fillStyle(0xffffff, 1);
      g.fillCircle(4, 4, 4);
      g.generateTexture('particle', 8, 8);
    }
    if (!this.textures.exists('soft_glow')) {
      const tex = this.textures.createCanvas('soft_glow', 192, 192);
      if (tex) {
        const ctx = tex.getContext();
        const grad = ctx.createRadialGradient(96, 96, 4, 96, 96, 96);
        grad.addColorStop(0, 'rgba(255, 255, 255, 0.92)');
        grad.addColorStop(0.35, 'rgba(255, 255, 255, 0.36)');
        grad.addColorStop(0.75, 'rgba(255, 255, 255, 0.08)');
        grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, 192, 192);
        tex.refresh();
      }
    }
  }

  private registerSpriteAnims() {
    const keys = [
      'player_vanguard', 'player_vanguard_magic', 'player_vanguard_bow',
      'player_arcanist', 'player_arcanist_melee', 'player_arcanist_bow',
      'player_ranger', 'player_ranger_melee', 'player_ranger_magic',
      'enemy_grunt', 'enemy_elite', 'enemy_boss',
    ];
    for (const key of keys) {
      const sheet = `${key}_sheet`;
      if (!this.anims.exists(`${key}_idle`)) {
        this.anims.create({
          key: `${key}_idle`,
          frames: this.anims.generateFrameNumbers(sheet, { frames: [0] }),
          frameRate: 2,
          repeat: -1,
        });
      }
      if (!this.anims.exists(`${key}_run`)) {
        this.anims.create({
          key: `${key}_run`,
          frames: this.anims.generateFrameNumbers(sheet, { frames: [1, 0, 2, 0] }),
          frameRate: key === 'enemy_boss' ? 7 : key === 'enemy_elite' ? 8 : 9,
          repeat: -1,
        });
      }
      if (!this.anims.exists(`${key}_attack`)) {
        this.anims.create({
          key: `${key}_attack`,
          frames: this.anims.generateFrameNumbers(sheet, { frames: [3, 0] }),
          frameRate: 12,
          repeat: 0,
        });
      }
    }
  }

  private buildMap() {
    // Destroy previous map sprites
    this.mapSprites.forEach(s => s.destroy());
    this.mapSprites = [];

    // Destroy previous interactables
    this.interactables.forEach(it => { it.sprite.destroy(); it.text.destroy(); });
    this.interactables = [];

    if (this.mapGraphics) this.mapGraphics.destroy();
    this.mapGraphics = this.add.graphics();

    const area = AREAS[this.areaId];

    // Floor texture based on area
    const floorKey = this.areaId === 'bonfire_hub' ? 'tile_floor_ashen' :
                     this.areaId === 'ashen_outskirts' ? 'tile_floor_ashen' :
                     this.areaId === 'forgotten_crypt' ? 'tile_floor_crypt' :
                     this.areaId === 'corrupted_rift' ? 'tile_floor_rift' :
                     'tile_floor_sanctum';

    // Biome floor tint
    const floorTint = this.areaId === 'bonfire_hub' ? 0xe5cfa8 :
                      this.areaId === 'ashen_outskirts' ? 0xd8cbb8 :
                      this.areaId === 'forgotten_crypt' ? 0x9db4d8 :
                      this.areaId === 'corrupted_rift' ? 0xc99eff :
                      0xd89090;

    const floorSprite = this.add.tileSprite(1200, 1200, 2400, 2400, floorKey).setDepth(0).setTint(floorTint);
    this.mapSprites.push(floorSprite);

    this.walls = [];
    const margin = 60;
    this.addWall(0, 0, 2400, margin);
    this.addWall(0, 2400 - margin, 2400, margin);
    this.addWall(0, 0, margin, 2400);
    this.addWall(2400 - margin, 0, margin, 2400);

    // Local helper for interactables
    const addInteractable = (
      id: string,
      kind: 'bonfire' | 'npc_blacksmith' | 'npc_merchant' | 'npc_chronicler' | 'shrine',
      ix: number,
      iy: number,
      label: string,
      textureKey: string,
      tint: number,
      scale: number,
    ) => {
      // Ground shadow under the sprite
      const sh = this.add.ellipse(ix, iy + 36, 46, 16, 0x000000, 0.42).setDepth(5);
      this.mapSprites.push(sh);
      const sp = this.add.sprite(ix, iy, textureKey).setScale(scale).setDepth(20 + iy * 0.01);
      if (tint !== 0xffffff) sp.setTint(tint);
      if (kind.startsWith('npc_')) {
        this.tweens.add({ targets: sp, scaleY: 1.035, scaleX: 0.98, yoyo: true, repeat: -1, duration: 1300 + (ix % 3) * 180, ease: 'Sine.easeInOut' });
      }
      const txt = this.add.text(ix, iy - 46, label, { fontSize: '12px', color: '#ffd26a', stroke: '#000000', strokeThickness: 3 }).setOrigin(0.5).setDepth(21 + iy * 0.01);
      this.interactables.push({ id, kind, x: ix, y: iy, label, used: false, sprite: sp, text: txt });
      if (kind === 'bonfire') {
        const glow = this.add.image(ix, iy - 6, 'soft_glow').setTint(0xff7b1a).setScale(1.35).setAlpha(0.45).setBlendMode(Phaser.BlendModes.ADD).setDepth(14);
        this.tweens.add({ targets: glow, alpha: 0.62, scale: 1.48, yoyo: true, repeat: -1, duration: 900 });
        this.tweens.add({ targets: sp, scaleY: 1.045, scaleX: 0.97, yoyo: true, repeat: -1, duration: 520, ease: 'Sine.easeInOut' });
        this.mapSprites.push(glow);
      }
    };

    if (this.areaId === 'bonfire_hub') {
      // Hub: no random obstacles, exit to ashen_outskirts
      this.exitZone = { x: 530, y: 690, w: 140, h: 140, to: 'ashen_outskirts' };

      addInteractable('hub_bonfire', 'bonfire', 600, 600, 'Bonfire', 'prop_bonfire', 0xffffff, 1.0);
      addInteractable('npc_orin', 'npc_blacksmith', 460, 520, 'Orin (Blacksmith)', 'npc_orin', 0xffffff, 1.0);
      addInteractable('npc_vael', 'npc_merchant', 740, 520, 'Vael (Merchant)', 'npc_vael', 0xffffff, 1.0);
      addInteractable('npc_oswald', 'npc_chronicler', 600, 420, 'Oswald (Chronicler)', 'npc_oswald', 0xffffff, 1.0);
    } else {
      // Stages 1-4: random obstacles + exit portal
      this.exitZone = this.areaId === 'fallen_sanctum'
        ? { x: 150, y: 360, w: 120, h: 120, to: 'bonfire_hub' }
        : { x: 2200, y: 2200, w: 140, h: 140, to: this.nextArea() };

      const safePad = 90;
      const rng = this.areaSeed();
      for (let i = 0; i < 14; i++) {
        const x = margin + rng() * (2400 - margin * 2);
        const y = margin + rng() * (2400 - margin * 2);
        const w = 60 + rng() * 100;
        const h = 60 + rng() * 100;
        const overlapsSpawn =
          x + w > 300 - safePad && x < 300 + safePad &&
          y + h > 300 - safePad && y < 300 + safePad;
        const overlapsExit =
          x + w > this.exitZone.x - safePad && x < this.exitZone.x + this.exitZone.w + safePad &&
          y + h > this.exitZone.y - safePad && y < this.exitZone.y + this.exitZone.h + safePad;
        if (!overlapsSpawn && !overlapsExit) {
          this.addWall(x, y, w, h);
        }
      }

      if (this.areaId === 'fallen_sanctum') {
        addInteractable('sanctum_bonfire', 'bonfire', 220, 240, 'Bonfire', 'prop_bonfire', 0xffffff, 1.0);
      } else {
        // Stages 1-3: place a shrine in a clear spot
        let sx = 900;
        let sy = 900;
        for (let a = 0; a < 15 && this.isInsideAnyWall(sx, sy, 28); a++) {
          sx += 60;
        }
        addInteractable('shrine_' + this.areaId, 'shrine', sx, sy, 'Cursed Shrine', 'prop_shrine', 0xffffff, 1.0);
      }
    }

    const portalSprite = this.add.sprite(this.exitZone.x + this.exitZone.w / 2, this.exitZone.y + this.exitZone.h / 2, 'portal_exit').setScale(1.0).setDepth(15);
    this.mapSprites.push(portalSprite);
    this.tweens.add({ targets: portalSprite, scale: 1.04, yoyo: true, repeat: -1, duration: 1100, ease: 'Sine.easeInOut' });

    // Ground shadow under portal
    const portalShadow = this.add.ellipse(this.exitZone.x + this.exitZone.w / 2, this.exitZone.y + this.exitZone.h / 2 + 54, 92, 22, 0x000000, 0.45).setDepth(5);
    this.mapSprites.push(portalShadow);

    // Subtle violet radial glow behind the portal
    const portalGlow = this.add.image(this.exitZone.x + this.exitZone.w / 2, this.exitZone.y + this.exitZone.h / 2, 'soft_glow')
      .setTint(0x9d4edd).setScale(1.15).setAlpha(0.36).setBlendMode(Phaser.BlendModes.ADD).setDepth(14);
    this.mapSprites.push(portalGlow);

    // Blender biome props helper
    const addProp = (key: string, px: number, py: number, shadowW = 54, glowColor?: number) => {
      // Shadow
      this.mapSprites.push(this.add.ellipse(px, py + 26, shadowW, 16, 0x000000, 0.44).setDepth(5));
      // Sprite
      this.mapSprites.push(this.add.sprite(px, py, key).setDepth(20 + py * 0.01));
      // Optional flickering glow
      if (glowColor !== undefined) {
        const glow = this.add.image(px, py - 8, 'soft_glow').setTint(glowColor).setScale(1.25).setAlpha(0.42).setBlendMode(Phaser.BlendModes.ADD).setDepth(14);
        this.tweens.add({ targets: glow, alpha: 0.58, scale: 1.38, yoyo: true, repeat: -1, duration: 950 });
        this.mapSprites.push(glow);
      }
    };

    if (this.areaId === 'bonfire_hub') {
      // Hub: 4 braziers with fire glow, 4 pillars
      addProp('prop_brazier', 410, 420, 54, 0xff7b1a);
      addProp('prop_brazier', 790, 420, 54, 0xff7b1a);
      addProp('prop_brazier', 410, 740, 54, 0xff7b1a);
      addProp('prop_brazier', 790, 740, 54, 0xff7b1a);
      addProp('prop_pillar', 320, 360, 52);
      addProp('prop_pillar', 880, 360, 52);
      addProp('prop_pillar', 320, 790, 52);
      addProp('prop_pillar', 880, 790, 52);
    } else {
      // Stages 1-4: scatter biome props with seeded RNG
      const prng = this.areaSeed();
      const avoidSpawn = (x: number, y: number) => x >= 190 && x <= 410 && y >= 190 && y <= 410; // (300,300) radius 110
      const avoidExit = (x: number, y: number) => {
        const ez = this.exitZone;
        if (!ez) return false;
        const ex = ez.x + ez.w / 2;
        const ey = ez.y + ez.h / 2;
        return Math.hypot(x - ex, y - ey) < 120;
      };
      const isWall = (x: number, y: number) => this.isInsideAnyWall(x, y, 44);

      const biomes: Record<AreaId, { keys: string[]; glows: (number | undefined)[] }> = {
        ashen_outskirts: { keys: ['prop_pillar', 'prop_brazier', 'prop_sarcophagus'], glows: [undefined, 0xff7b1a, undefined] },
        forgotten_crypt: { keys: ['prop_sarcophagus', 'prop_pillar', 'prop_brazier'], glows: [undefined, undefined, 0xff7b1a] },
        corrupted_rift: { keys: ['prop_crystal', 'prop_pillar'], glows: [0x9d4edd, undefined] },
        fallen_sanctum: { keys: ['prop_pillar', 'prop_brazier', 'prop_crystal'], glows: [undefined, 0xff7b1a, 0x9d4edd] },
        bonfire_hub: { keys: [], glows: [] },
      };

      const biome = biomes[this.areaId];
      let placed = 0;
      for (let i = 0; i < 14 && placed < 14; i++) {
        const px = 140 + prng() * (2260 - 140);
        const py = 140 + prng() * (2260 - 140);
        if (avoidSpawn(px, py) || avoidExit(px, py) || isWall(px, py)) continue;
        const idx = placed % biome.keys.length;
        addProp(biome.keys[idx], px, py, biome.keys[idx] === 'prop_pillar' ? 52 : 54, biome.glows[idx]);
        placed++;
      }
    }

    // Ambient biome-tinted particle emitter
    if (this.ambientEmitter) {
      this.ambientEmitter.destroy();
      this.ambientEmitter = null;
    }
    const ambientTint =
      this.areaId === 'bonfire_hub' || this.areaId === 'fallen_sanctum' ? 0xff9b3d :
      this.areaId === 'corrupted_rift' ? 0xb967ff : 0xc4b9c9;
    const isHub = this.areaId === 'bonfire_hub';
    this.ambientEmitter = this.add.particles(0, 0, 'particle', {
      x: isHub ? { min: 240, max: 960 } : { min: 80, max: 2320 },
      y: isHub ? { min: 260, max: 880 } : { min: 80, max: 2320 },
      frequency: 110,
      quantity: isHub ? 1 : 2,
      lifespan: 3600,
      speedY: { min: -20, max: -6 },
      speedX: { min: -8, max: 8 },
      scale: { start: 0.4, end: 0 },
      alpha: { start: 0.45, end: 0 },
      tint: ambientTint,
      blendMode: 'ADD',
    }).setDepth(48);
  }

  private areaSeed() {
    let seed = this.areaId === 'ashen_outskirts' ? 12345 : this.areaId === 'forgotten_crypt' ? 991 : this.areaId === 'corrupted_rift' ? 777 : 555;
    return () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };
  }

  private addWall(x: number, y: number, w: number, h: number) {
    this.walls.push({ x, y, w, h });
    const wallSprite = this.add.tileSprite(x + w / 2, y + h / 2, w, h, 'tile_wall').setDepth(10);
    this.mapSprites.push(wallSprite);
    // Soft 2.5D cast drop-shadow beneath/right of the wall
    this.mapSprites.push(this.add.rectangle(x + w / 2 + 8, y + h / 2 + 12, w, h, 0x050308, 0.42).setDepth(4));
  }

  private isInsideAnyWall(x: number, y: number, r: number): boolean {
    for (const w of this.walls) {
      if (x + r > w.x && x - r < w.x + w.w && y + r > w.y && y - r < w.y + w.h) {
        return true;
      }
    }
    return false;
  }

  private moveEntityWithWallSlide(
    pos: { x: number; y: number },
    stepX: number,
    stepY: number,
    r: number,
  ): { hitX: boolean; hitY: boolean } {
    let hitX = false;
    let hitY = false;
    const prevX = pos.x;
    pos.x += stepX;
    for (const w of this.walls) {
      if (pos.x + r > w.x && pos.x - r < w.x + w.w && pos.y + r > w.y && pos.y - r < w.y + w.h) {
        if (prevX + r <= w.x) pos.x = w.x - r;
        else if (prevX - r >= w.x + w.w) pos.x = w.x + w.w + r;
        else pos.x = prevX;
        hitX = true;
      }
    }

    const prevY = pos.y;
    pos.y += stepY;
    for (const w of this.walls) {
      if (pos.x + r > w.x && pos.x - r < w.x + w.w && pos.y + r > w.y && pos.y - r < w.y + w.h) {
        if (prevY + r <= w.y) pos.y = w.y - r;
        else if (prevY - r >= w.y + w.h) pos.y = w.y + w.h + r;
        else pos.y = prevY;
        hitY = true;
      }
    }

    pos.x = Phaser.Math.Clamp(pos.x, 60 + r, 2400 - 60 - r);
    pos.y = Phaser.Math.Clamp(pos.y, 60 + r, 2400 - 60 - r);
    return { hitX, hitY };
  }

  private nextArea(): AreaId {
    const order: AreaId[] = ['ashen_outskirts', 'forgotten_crypt', 'corrupted_rift', 'fallen_sanctum'];
    const idx = order.indexOf(this.areaId);
    return order[Math.min(order.length - 1, idx + 1)];
  }

  private cls(): CharacterClass {
    return this.save.classId ? CLASSES[this.save.classId as ClassId] : CLASSES.vanguard;
  }

  private pStats() {
    return deriveStats(this.save);
  }

  private playerAnimPrefix(): string {
    const cls = this.save.classId || 'vanguard';
    const wType = resolveWeaponType(this.save.equipped?.weapon);
    if (cls === 'vanguard') {
      if (wType === 'magic') return 'player_vanguard_magic';
      if (wType === 'bow') return 'player_vanguard_bow';
      return 'player_vanguard';
    }
    if (cls === 'arcanist') {
      if (wType === 'melee') return 'player_arcanist_melee';
      if (wType === 'bow') return 'player_arcanist_bow';
      return 'player_arcanist';
    }
    if (wType === 'melee') return 'player_ranger_melee';
    if (wType === 'magic') return 'player_ranger_magic';
    return 'player_ranger';
  }

  private syncStatsToPlayer() {
    const stats = this.pStats();
    const p = this.player as any;
    if (!p) return;
    p.stats = stats;
    p.maxHealth = stats.maxHealth;
    p.maxMana = stats.maxMana;
    // Use save values for current health/mana, but clamp to new max
    p.health = Math.min(this.save.health ?? stats.maxHealth, stats.maxHealth);
    p.mana = Math.min(this.save.mana ?? stats.maxMana, stats.maxMana);
    p.moveSpeed = stats.moveSpeed;
    p.damage = stats.damage;
    p.armor = stats.armor;
    p.critChance = stats.critChance;
    p.critMultiplier = stats.critMultiplier;
    p.elementalDamage = stats.elementalDamage;
    p.dodgeChance = stats.dodgeChance;
    p.manaCostReduction = stats.manaCostReduction;
    p.attackSpeed = stats.attackSpeed;
    p.classId = this.save.classId;
    p.invuln = p.invuln || 0;
    p.shieldTimer = p.shieldTimer || 0;
    p.shieldAmount = p.shieldAmount || 0;
    // Sync back to save
    this.save.health = p.health;
    this.save.mana = p.mana;

    const prefix = this.playerAnimPrefix();
    const sheetKey = `${prefix}_sheet`;
    if (this.player?.active && this.player.texture?.key !== sheetKey && this.textures.exists(sheetKey)) {
      this.player.setTexture(sheetKey, 0);
      this.player.play(`${prefix}_idle`, true);
    }
  }

  private spawnPlayer() {
    const stats = this.pStats();
    const c = this.cls();

    if (this.player) {
      this.player.destroy();
    }
    if (this.playerShadow) {
      this.playerShadow.destroy();
    }

    const sx = this.areaId === 'bonfire_hub' ? 600 : 300;
    const sy = this.areaId === 'bonfire_hub' ? 660 : 300;
    const prefix = this.playerAnimPrefix();
    this.player = this.add.sprite(sx, sy, `${prefix}_sheet`).setOrigin(0.5).setScale(1.0).setDepth(20 + sy * 0.01);
    this.player.play(`${prefix}_idle`);

    this.physics.add.existing(this.player);
    (this.player.body as Phaser.Physics.Arcade.Body).setCollideWorldBounds(true);
    (this.player.body as Phaser.Physics.Arcade.Body).setBounce(0.1);
    (this.player.body as Phaser.Physics.Arcade.Body).setSize(32, 24).setOffset(20, 68);

    this.playerShadow = this.add.ellipse(sx, sy + 42, 42, 14, 0x000000, 0.45).setDepth(5);

    (this.player as any).health = this.save.health ?? stats.maxHealth;
    (this.player as any).maxHealth = stats.maxHealth;
    (this.player as any).mana = this.save.mana ?? stats.maxMana;
    (this.player as any).maxMana = stats.maxMana;
    (this.player as any).stats = stats;
    (this.player as any).moveSpeed = stats.moveSpeed;
    (this.player as any).damage = stats.damage;
    (this.player as any).armor = stats.armor;
    (this.player as any).critChance = stats.critChance;
    (this.player as any).critMultiplier = stats.critMultiplier;
    (this.player as any).elementalDamage = stats.elementalDamage;
    (this.player as any).dodgeChance = stats.dodgeChance;
    (this.player as any).manaCostReduction = stats.manaCostReduction;
    (this.player as any).attackSpeed = stats.attackSpeed;
    (this.player as any).classId = this.save.classId;
    (this.player as any).invuln = this.areaId === 'bonfire_hub' ? 0 : 1.5;
    (this.player as any).shieldTimer = 0;
    (this.player as any).shieldAmount = 0;

    this.cameras.main.startFollow(this.player, true, 0.12, 0.12);
    this.cameras.main.setLerp(0.12, 0.12);
  }

  private tryInteract() {
    const p = this.player as any;
    if (!p || this.isPaused || this.respawnFreezeTimer > 0) return;
    let near: (typeof this.interactables)[0] | null = null;
    let best = 85;
    for (const it of this.interactables) {
      if (it.used) continue;
      const d = Math.hypot(it.x - p.x, it.y - p.y);
      if (d < best) { best = d; near = it; }
    }
    if (near) {
      gameEvents.emit('world-modal', { kind: near.kind, shrineId: near.id });
    }
  }

  private acceptShrine(shrineId: string) {
    const shrine = this.interactables.find((it) => it.id === shrineId);
    if (!shrine || shrine.used) return;
    shrine.used = true;
    (shrine.sprite as Phaser.GameObjects.Sprite).setAlpha(0.35);
    shrine.text.setText('Shrine Cleansed').setColor('#888888');
    const p = this.player as any;
    p.health = Math.max(1, Math.floor(p.health * 0.75));
    const nextStats = { ...this.save.stats, damage: this.save.stats.damage + 4 };
    const unowned = GAME_DATA.relics.filter((r) => r.classId === this.save.classId && !this.hasRelic(r.id));
    if (unowned.length > 0) {
      const relic = unowned[Math.floor(Math.random() * unowned.length)];
      this.save = { ...this.save, health: p.health, stats: nextStats, relics: [...(this.save.relics || []), relic.id] };
      this.showBanner('CURSED SHRINE', `+4 DMG & ${relic.name}`, '#e5c6ff');
      gameEvents.emit('combat-log', { text: `Cursed Shrine: +4 Base DMG & Relic ${relic.name}`, type: 'loot' });
    } else {
      const bonus = spawnLoot(this.save.level + 2, true);
      const invItem = bonus.item ? [{ ...bonus.item, x: 0, y: 0, w: 1, h: 1 }] : [];
      this.save = { ...this.save, health: p.health, stats: nextStats, inventory: [...this.save.inventory, ...invItem] };
      this.showBanner('CURSED SHRINE', bonus.item ? `+4 DMG & ${bonus.item.name}` : '+4 Base DMG', '#ff6b6b');
      gameEvents.emit('combat-log', { text: `Cursed Shrine: +4 Base DMG${bonus.item ? ` & ${bonus.item.name}` : ''}`, type: 'loot' });
    }
    this.store.set(this.save);
    saveGame(this.save);
    this.syncStatsToPlayer();
  }

  private travelToArea(areaId: AreaId, modifier: 'normal' | 'treasure' | 'elite' = 'normal') {
    this.areaId = areaId;
    this.roomModifier = modifier;
    this.exitCooldown = 1.5;
    const unlocked = this.save.unlockedAreas.includes(areaId) ? this.save.unlockedAreas : [...this.save.unlockedAreas, areaId];
    this.save = { ...this.save, currentArea: areaId, unlockedAreas: unlocked };
    this.store.set(this.save);
    saveGame(this.save);
    this.clearTransientEntities();
    this.buildMap();
    this.spawnPlayer();
    this.spawnEnemies();
    this.emitHudState();
    soundFX.startBgm(areaId === 'bonfire_hub' ? 'hub' : areaId === 'fallen_sanctum' ? 'boss' : 'dungeon');
    gameEvents.emit('combat-log', {
      text: `Entered ${AREAS[areaId].name}${modifier !== 'normal' ? ` (${modifier})` : ''}`,
      type: 'system',
    });
  }

  private spawnEnemies() {
    this.enemies.forEach((e) => {
      e.sprite.destroy();
      e.healthBar.destroy();
      e.telegraph.destroy();
      if (e.shadow) e.shadow.destroy();
    });
    this.enemies = [];
    if (this.areaId === 'bonfire_hub') return;

    if (this.roomModifier === 'treasure') {
      const chestSprite = this.add.sprite(500, 500, 'prop_chest').setScale(1.0).setDepth(15);
      const chestText = this.add.text(500, 470, 'Treasure Chest', { fontSize: '10px', color: '#ffd700', fontFamily: 'Georgia, serif' }).setOrigin(0.5).setDepth(16);
      this.drops.push({ instanceId: `treasure_${Date.now()}`, kind: 'chest', x: 500, y: 500, sprite: chestSprite as any, label: chestText, pickedUp: false, isBossChest: false });
    }

    const area = AREAS[this.areaId];
    const baseCount = 6 + Math.floor(this.save.level / 2);
    const count = this.areaId === 'fallen_sanctum' ? 1 : this.roomModifier === 'elite' ? baseCount + 2 : baseCount;
    const rng = this.areaSeed();
    const bossSpawned = this.areaId === 'fallen_sanctum';
    const eliteRate = this.areaId === 'corrupted_rift' ? 0.5 : this.areaId === 'forgotten_crypt' ? 0.35 : 0.25;

    for (let i = 0; i < count; i++) {
      const isBoss = bossSpawned && i === 0;
      const isElite = !isBoss && ((this.roomModifier === 'elite' && i < 2) || rng() < eliteRate);
      const kind: 'grunt' | 'elite' | 'boss' = isBoss ? 'boss' : isElite ? 'elite' : 'grunt';
      const ed = GAME_DATA.enemies[kind];
      const er = isBoss ? 20 : 14;
      let x = isBoss ? 1200 : 400 + rng() * 1600;
      let y = isBoss ? 1200 : 400 + rng() * 1600;
      for (
        let attempt = 0;
        attempt < 25 && (this.isInsideAnyWall(x, y, er) || (!isBoss && Math.hypot(x - 300, y - 300) < 420));
        attempt++
      ) {
        x = isBoss ? 1200 : 400 + rng() * 1600;
        y = isBoss ? 1200 : 400 + rng() * 1600;
      }
      const level = isBoss ? area.enemyLevel + 4 : isElite ? area.enemyLevel + 2 : area.enemyLevel;

      const maxHealth = ed.baseHealth + level * ed.healthPerLevel;
      const damage = ed.baseDamage + level * ed.damagePerLevel;
      const moveSpeed = ed.moveSpeed;
      const attackRange = ed.attackRange;
      const attackDamage = ed.attackDamageBase + level * ed.attackDamagePerLevel;
      const xpReward = ed.xpReward;
      const goldReward = ed.goldReward;
      const armor = ed.armor;

      const sprite = this.add.sprite(x, y, ed.spriteKey + '_sheet').setScale(ed.scale).setDepth(20 + y * 0.01);
      this.physics.add.existing(sprite);
      (sprite.body as Phaser.Physics.Arcade.Body).setCollideWorldBounds(true);
      (sprite.body as Phaser.Physics.Arcade.Body).setBounce(0.4);
      const bodyW = isBoss ? 68 : isElite ? 42 : 32;
      const bodyH = isBoss ? 44 : 28;
      (sprite.body as Phaser.Physics.Arcade.Body).setSize(bodyW, bodyH).setOffset((sprite.width - bodyW) / 2, sprite.height - bodyH - 6);
      sprite.play(ed.spriteKey + '_idle');

      const hpBar = this.add.graphics();
      hpBar.setDepth(21 + y * 0.01);

      const shadow = this.add.ellipse(x, y + sprite.height * 0.42, isBoss ? 86 : isElite ? 54 : 40, isBoss ? 24 : 14, 0x000000, 0.46).setDepth(5);

      const telegraph = this.add.graphics().setDepth(18);

      const patterns: ('melee' | 'ranged' | 'charge' | 'aoe')[] = ['melee', 'ranged', 'charge', 'aoe'];
      const attackPattern = isBoss ? patterns[Math.floor(rng() * 4)] : 'melee';

      this.enemies.push({
        id: `enemy_${Date.now()}_${i}`,
        kind,
        x, y, level, maxHealth, health: maxHealth,
        damage, armor,
        moveSpeed, baseMoveSpeed: moveSpeed, attackRange, attackDamage, attackTimer: 0,
        xpReward, goldReward, isBoss, isElite, sprite, healthBar: hpBar,
        shadow,
        lastAttackDir: { x: 1, y: 0 },
        attackPattern,
        chargeTarget: null, chargeTimer: 0, aoeTimer: 0,
        aiState: 'chase', windupTimer: 0, hitstunTimer: 0, telegraph,
        bleedStacks: 0, bleedTimer: 0, slowTimer: 0, shockTimer: 0,
        specialState: 'none', specialTimer: 0, specialCooldown: 2.5,
        animPhase: rng() * Math.PI * 2,
      });
    }

    this.enemies.forEach((e) => {
      this.physics.add.collider(e.sprite, this.player);
    });
  }

  private getEnemyAt(x: number, y: number, range: number): EnemyData | null {
    let best: EnemyData | null = null;
    let bestD = range * range;
    for (const e of this.enemies) {
      const dx = e.x - x; const dy = e.y - y;
      const d = dx * dx + dy * dy;
      if (d < bestD) { bestD = d; best = e; }
    }
    return best;
  }

  private triggerFeedback(tier: 'small' | 'medium' | 'large', x: number, y: number) {
    const traumaAdd = tier === 'large' ? 0.60 : tier === 'medium' ? 0.26 : 0.08;
    this.trauma = Math.min(1, this.trauma + traumaAdd);
    if (this.hitstopTimer <= 0) {
      if (tier === 'large') this.hitstopTimer = 0.085;
      else if (tier === 'medium') this.hitstopTimer = 0.045;
    }
    const pCount = tier === 'large' ? 16 : tier === 'medium' ? 8 : 3;
    this.particles?.emitParticleAt(x, y, pCount);
    if (tier === 'large' && !this.reduceShake) {
      this.cameras.main.zoomTo(1.035, 55, 'Sine.easeOut', true, (_c, progress) => {
        if (progress === 1) this.cameras.main.zoomTo(1.0, 130, 'Sine.easeOut');
      });
    }
  }

  private dealDamage(target: 'player' | EnemyData, amount: number, source: 'player' | 'enemy', crit = false) {
    if (target === 'player') {
      const p = this.player as any;
      if (p.invuln > 0) return;
      let dmg = amount - (p.armor + this.tempArmorBonus) * 0.5;
      if (this.ashBurnActive) dmg *= 1.35;
      dmg = Math.max(1, dmg);
      if (Math.random() * 100 < p.dodgeChance) {
        this.addDamageNumber(p.x, p.y - 30, 'DODGE', COLORS.muted);
        return;
      }
      if (p.shieldTimer > 0 && p.shieldAmount > 0) {
        const absorb = Math.min(p.shieldAmount, dmg);
        p.shieldAmount -= absorb;
        if (absorb > 0 && this.hasRelic('vanguard_relic_2')) {
          const attacker = this.getEnemyAt(p.x, p.y, 160);
          if (attacker) {
            const reflectPct = num(this.relicMod('vanguard_relic_2')?.reflectPercent, 30) / 100;
            const ref = Math.max(1, Math.round(absorb * reflectPct));
            attacker.health -= ref;
            this.addDamageNumber(attacker.x, attacker.y - 25, ref, 0xe8a33d);
            if (attacker.health <= 0) this.killEnemy(attacker);
          }
        }
        dmg -= absorb;
        if (dmg <= 0) {
          this.addDamageNumber(p.x, p.y - 30, 'BLOCK', 0x7fd98f);
          return;
        }
      }
      p.health -= dmg;
      this.save.health = Math.max(0, p.health);
      this.store.set(this.save);
      p.invuln = 0.33;
      this.addDamageNumber(p.x, p.y - 30, Math.ceil(dmg), 0xff6b6b);
      this.triggerFeedback('medium', p.x, p.y);
      this.shakeTime = 0.3;
      this.playerState = 'hit';
      this.playerStateTimer = 0.16;
      this.player.setTint(0xff8888);
      soundFX.playHit(false);
      this.emitHudState();
      if (p.health <= 0) this.playerDeath();
    } else {
      let dmg = amount - target.armor * 0.4;
      if (target.shockTimer > 0) dmg *= 1 + num(this.relicMod('ranger_relic_2')?.shockDamageIncrease, 15) / 100;
      if (source === 'player' && this.ashBurnActive) dmg *= 2.0;
      dmg = Math.max(1, dmg);
      target.health -= dmg;
      if (source === 'player') {
        this.comboCount += 1;
        this.comboTimer = 3.2;
        soundFX.playHit(crit);
        if (!this.ashBurnActive) this.ashGauge = Math.min(100, this.ashGauge + (crit ? 14 : 8));
        this.triggerFeedback(crit ? 'large' : 'medium', target.x, target.y);
        target.hitstunTimer = target.isBoss ? 0.06 : target.isElite ? 0.12 : 0.2;
        target.aiState = 'hitstun';
        target.telegraph.clear();
        target.sprite.setTintFill(0xffffff);
        this.time.delayedCall(90, () => { if (target.sprite.active) target.sprite.clearTint(); });
        const kbDist = target.isBoss ? 3 : target.isElite ? 7 : 14;
        const dx = target.x - this.player.x;
        const dy = target.y - this.player.y;
        const l = Math.hypot(dx, dy) || 1;
        const kx = (dx / l) * kbDist;
        const ky = (dy / l) * kbDist;
        this.moveEntityWithWallSlide(target, kx, ky, target.isBoss ? 20 : 14);
        target.sprite.setPosition(target.x, target.y);
        target.shadow?.setPosition(target.x, target.y + target.sprite.height * 0.42);
      }
      if (this.particles) {
        this.particles.emitParticleAt(target.x, target.y, 5);
      }
      this.addDamageNumber(target.x, target.y - 25, Math.ceil(dmg), crit ? 0xffd700 : 0xe8e2e6, crit);
      if (target.health <= 0) this.killEnemy(target);
    }
  }

  private addDamageNumber(x: number, y: number, amount: number | string, color: number, isCrit = false) {
    const jx = x + (Math.random() - 0.5) * 20;
    const hex = '#' + (color >>> 0).toString(16).padStart(6, '0');
    const label = isCrit && typeof amount === 'number' ? `CRIT! ${amount}` : String(amount);
    const sprite = this.add.text(jx, y, label, {
      fontSize: isCrit ? '20px' : '15px',
      fontFamily: 'serif',
      fontStyle: isCrit ? 'bold' : 'normal',
      color: hex,
      stroke: '#000000',
      strokeThickness: 3,
    }).setOrigin(0.5).setDepth(120).setScale(isCrit ? 1.45 : 1.25);
    this.tweens.add({ targets: sprite, scale: 1, duration: 140, ease: 'Back.easeOut' });
    this.damageNumbers.push({ x: jx, y, text: label, color, life: 1, sprite });
  }

  private updateDamageNumbers(sec: number) {
    for (let i = this.damageNumbers.length - 1; i >= 0; i--) {
      const dn = this.damageNumbers[i];
      dn.y -= 38 * sec;
      dn.life -= sec * 1.35;
      dn.sprite.setPosition(dn.x, dn.y).setAlpha(Math.max(0, dn.life));
      if (dn.life <= 0) {
        dn.sprite.destroy();
        this.damageNumbers.splice(i, 1);
      }
    }
  }

  private showBanner(title: string, subtitle: string, color: string) {
    this.activeBanners.forEach((b) => {
      if (b.active) b.destroy();
    });
    this.activeBanners = [];

    const titleText = this.add
      .text(SCREEN_W / 2, SCREEN_H * 0.34, title, {
        fontSize: '48px',
        color,
        fontFamily: 'serif',
        stroke: '#000000',
        strokeThickness: 4,
      })
      .setOrigin(0.5)
      .setScrollFactor(0)
      .setDepth(200);
    const subText = this.add
      .text(SCREEN_W / 2, SCREEN_H * 0.34 + 38, subtitle, {
        fontSize: '20px',
        color: '#e8e2e6',
        stroke: '#000000',
        strokeThickness: 4,
      })
      .setOrigin(0.5)
      .setScrollFactor(0)
      .setDepth(200);

    this.activeBanners.push(titleText, subText);

    this.tweens.add({
      targets: [titleText, subText],
      alpha: 0,
      delay: 1500,
      duration: 600,
      onComplete: () => {
        this.activeBanners = this.activeBanners.filter((b) => {
          if (b === titleText || b === subText) {
            if (b.active) b.destroy();
            return false;
          }
          return true;
        });
      },
    });
  }

  private clearTransientEntities() {
    for (const d of this.drops) {
      d.sprite.destroy();
      d.label.destroy();
    }
    this.drops = [];
    for (const pr of this.projectiles) {
      pr.sprite.destroy();
    }
    this.projectiles = [];
    for (const bz of this.burnZones) bz.circle.destroy();
    this.burnZones = [];
    this.projectiles = [];
    for (const dn of this.damageNumbers) {
      dn.sprite.destroy();
    }
    this.damageNumbers = [];
  }

  private killEnemy(enemy: EnemyData) {
    this.triggerFeedback('large', enemy.x, enemy.y);
    if (!this.ashBurnActive) this.ashGauge = Math.min(100, this.ashGauge + 15);
    const prevLevel = this.save.level;
    this.save = addXp(this.save, enemy.xpReward);
    this.save.gold += enemy.goldReward;
    this.save.materials += Math.floor(Math.random() * 2);
    this.store.set(this.save);
    saveGame(this.save);

    if (this.save.level > prevLevel) {
      soundFX.playLevelUp();
      const gained = this.save.level - prevLevel;
      this.showBanner('LEVEL UP!', `Level ${this.save.level} (+${gained} Skill Point)`, '#ffd700');
      gameEvents.emit('combat-log', { text: `Reached Level ${this.save.level}!`, type: 'system' });
    }

    const loot = spawnLoot(enemy.level);
    if (loot.item) {
      this.spawnDrop(enemy.x - 16, enemy.y - 6, loot.item);
    }
    if (loot.gold > 0) {
      const { x: gx, y: gy } = this.findClearDropPos(enemy.x + 28, enemy.y + 12);
      const g = this.add.sprite(gx, gy, 'loot_bag').setScale(1.1).setDepth(20 + gy * 0.01).setTint(0xffd700);
      this.physics.add.existing(g);
      (g.body as Phaser.Physics.Arcade.Body).setImmovable(true);
      const label = this.add.text(gx, gy - 20, `${loot.gold}G`, { fontSize: '14px', color: '#ffd700' }).setOrigin(0.5).setDepth(21 + gy * 0.01);
      this.drops.push({
        instanceId: `gold_${Date.now()}_${Math.random()}`,
        kind: 'gold',
        gold: loot.gold,
        x: gx,
        y: gy,
        sprite: g as any,
        label,
        pickedUp: false,
      });
    }
    if (loot.materials > 0) {
      this.save.materials += loot.materials;
      this.store.set(this.save);
    }

    enemy.sprite.destroy();
    if (enemy.shadow) enemy.shadow.destroy();
    enemy.healthBar.destroy();
    enemy.telegraph.destroy();
    this.enemies = this.enemies.filter((e) => e !== enemy);

    if (Math.random() < 0.25) {
      const isHp = Math.random() < 0.65;
      const { x: px, y: py } = this.findClearDropPos(enemy.x - 24, enemy.y + 18);
      const ps = this.add.sprite(px, py, 'loot_bag').setScale(1.0).setDepth(isHp ? 20 + py * 0.01 : 21 + py * 0.01).setTint(isHp ? 0xe63946 : 0x4da3ff);
      const pl = this.add.text(px, py - 22, isHp ? 'HP Pot' : 'MP Pot', { fontSize: '13px', color: isHp ? '#ff6b6b' : '#6bb3ff' }).setOrigin(0.5).setDepth(isHp ? 21 + py * 0.01 : 22 + py * 0.01);
      this.drops.push({
        instanceId: `potion_${isHp ? 'hp' : 'mp'}_${Date.now()}_${Math.random()}`,
        kind: isHp ? 'potion_hp' : 'potion_mp',
        x: px,
        y: py,
        sprite: ps as any,
        label: pl,
        pickedUp: false,
      });
    }

    const classRelics = GAME_DATA.relics.filter((r) => r.classId === this.save.classId && !this.hasRelic(r.id));
    if (
      classRelics.length > 0 &&
      (enemy.isBoss || enemy.isElite || ((this.save.relics?.length || 0) < 2 && Math.random() < 0.45) || Math.random() < 0.15)
    ) {
      const relic = classRelics[Math.floor(Math.random() * classRelics.length)];
      const { x: rx, y: ry } = this.findClearDropPos(enemy.x, enemy.y - 24);
      const rs = this.add.sprite(rx, ry, 'loot_bag').setScale(1.2).setDepth(20 + ry * 0.01).setTint(0xc36aff);
      const rl = this.add.text(rx, ry - 22, `[Relic] ${relic.name}`, { fontSize: '13px', color: '#e5c6ff' }).setOrigin(0.5).setDepth(21 + ry * 0.01);
      this.drops.push({
        instanceId: `relic_${relic.id}_${Date.now()}`,
        kind: 'relic',
        relicId: relic.id,
        relicName: relic.name,
        relicDesc: relic.description,
        x: rx,
        y: ry,
        sprite: rs as any,
        label: rl,
        pickedUp: false,
      });
    }

    if (enemy.isBoss) {
      this.showBanner('BOSS DEFEATED', 'A chest appears', '#ffd700');
      gameEvents.emit('combat-log', { text: 'Defeated The Hollow Guardian!', type: 'combat' });
      const { x: cx, y: cy } = this.findClearDropPos(enemy.x, enemy.y);
      const chest = this.add.sprite(cx, cy, 'prop_chest').setScale(1.15).setDepth(20 + cy * 0.01);
      const label = this.add.text(cx, cy - 34, 'Boss Chest', { fontSize: '14px', color: '#ffd700' }).setOrigin(0.5).setDepth(21 + cy * 0.01);
      this.drops.push({
        instanceId: `chest_${Date.now()}`,
        kind: 'chest',
        x: cx,
        y: cy,
        sprite: chest as any,
        label,
        pickedUp: false,
        isBossChest: true,
      });
    }
  }

  private findClearDropPos(x: number, y: number): { x: number; y: number } {
    let cx = Phaser.Math.Clamp(x, 80, 2320);
    let cy = Phaser.Math.Clamp(y, 80, 2320);
    const hasConflict = (tx: number, ty: number) =>
      this.drops.some((d) => !d.pickedUp && Math.hypot(d.x - tx, d.y - ty) < 34);
    if (!hasConflict(cx, cy)) return { x: cx, y: cy };
    for (let i = 0; i < 8; i++) {
      const ang = (Math.PI * 2 * i) / 8;
      const nx = Phaser.Math.Clamp(x + Math.cos(ang) * 36, 80, 2320);
      const ny = Phaser.Math.Clamp(y + Math.sin(ang) * 36, 80, 2320);
      if (!hasConflict(nx, ny)) return { x: nx, y: ny };
    }
    return { x: cx, y: cy };
  }

  private spawnDrop(x: number, y: number, item: any) {
    const { x: dx, y: dy } = this.findClearDropPos(x, y);
    const rarityColor = (() => {
      switch (item.rarity) {
        case 'common': return 0xb0b0b0;
        case 'magic': return 0xa3b8ff;
        case 'rare': return 0xffd700;
        case 'epic': return 0xd47d2a;
        case 'legendary': return 0xc36aff;
        default: return 0xb0b0b0;
      }
    })();
    const hex = '#' + (rarityColor >>> 0).toString(16).padStart(6, '0');
    const sprite = this.add.sprite(dx, dy, 'loot_bag').setScale(1.1).setDepth(20 + dy * 0.01).setTint(rarityColor);
    const label = this.add.text(dx, dy - 22, item.name, { fontSize: '13px', color: hex }).setOrigin(0.5).setDepth(21 + dy * 0.01);
    this.drops.push({
      instanceId: item.instanceId,
      kind: 'item',
      item,
      x: dx,
      y: dy,
      sprite: sprite as any,
      label,
      pickedUp: false,
    });
  }

  private playerDeath() {
    this.playerState = 'dead';
    const p = this.player as any;
    const stats = this.pStats();
    p.health = stats.maxHealth;
    p.mana = stats.maxMana;
    this.save.health = p.health;
    this.save.mana = p.mana;
    this.store.set(this.save);
    p.invuln = 2.0;
    this.playerVx = 0;
    this.playerVy = 0;
    this.dashTimer = 0;
    this.respawnFreezeTimer = 0.8;
    // Respawn at the spot the player expects: the bonfire in hub/sanctum, stage entrance elsewhere
    const respawnPoint = this.areaId === 'fallen_sanctum' ? { x: 220, y: 240 }
      : this.areaId === 'bonfire_hub' ? { x: 600, y: 660 }
      : { x: 300, y: 300 };
    p.x = respawnPoint.x;
    p.y = respawnPoint.y;
    this.player.setPosition(respawnPoint.x, respawnPoint.y);

    // Push enemies away from the respawn point to prevent spawn-camping
    const spawnX = respawnPoint.x;
    const spawnY = respawnPoint.y;
    const pushRadius = 380;
    const pushDistance = 440;
    for (const e of this.enemies) {
      let dx = e.x - spawnX;
      let dy = e.y - spawnY;
      const dist = Math.hypot(dx, dy);
      if (dist < pushRadius) {
        if (dx === 0 && dy === 0) {
          dx = 1;
          dy = 0;
        } else {
          dx /= dist;
          dy /= dist;
        }
        e.x = Phaser.Math.Clamp(spawnX + dx * pushDistance, 80, 2320);
        e.y = Phaser.Math.Clamp(spawnY + dy * pushDistance, 80, 2320);
        (e.sprite as any).setPosition(e.x, e.y);
      }
      e.chargeTarget = null;
      e.aiState = 'chase';
      e.windupTimer = 0;
      e.specialState = 'none';
      e.specialTimer = 0;
      e.hitstunTimer = 0;
      e.telegraph.clear();
      e.sprite.clearTint();
    }

    const respawnLoc = this.areaId === 'bonfire_hub' || this.areaId === 'fallen_sanctum' ? 'the bonfire' : 'stage entrance';
    this.showBanner('YOU FELL', `Respawning at ${respawnLoc}...`, '#ff6b6b');
    gameEvents.emit('combat-log', { text: `You fell — respawning at ${respawnLoc}`, type: 'combat' });
    this.cameras.main.shake(400, 0.02);

    this.playerState = 'idle';
    this.playerStateTimer = 0;
    this.ashGauge = 0;
    this.comboCount = 0;
    this.comboTimer = 0;
    this.trauma = 0;
    this.cameras.main.setFollowOffset(0, 0);
    this.ashBurnActive = false;
    this.ashBurnTimer = 0;
    this.tempArmorBonus = 0;
    this.tempArmorTimer = 0;
    this.player.clearTint().setScale(1.0).setOrigin(0.5, 0.5).setRotation(0);
  }

  private usePotion(type: 'health' | 'mana') {
    const p = this.player as any;
    const stats = this.pStats();
    if (type === 'health') {
      if (this.save.healthPotions <= 0 || p.health >= stats.maxHealth) return;
      this.save.healthPotions -= 1;
      p.health = Math.min(stats.maxHealth, p.health + 60);
      this.save.health = p.health;
      this.store.set(this.save);
      this.addDamageNumber(p.x, p.y - 30, '+60 HP', 0xff6b6b);
      if (this.particles) this.particles.emitParticleAt(p.x, p.y, 10);
    } else {
      if (this.save.manaPotions <= 0 || p.mana >= stats.maxMana) return;
      this.save.manaPotions -= 1;
      p.mana = Math.min(stats.maxMana, p.mana + 40);
      this.save.mana = p.mana;
      this.store.set(this.save);
      this.addDamageNumber(p.x, p.y - 30, '+40 MP', 0x7aa3e8);
      if (this.particles) this.particles.emitParticleAt(p.x, p.y, 10);
    }
  }

  private tryBasicAttack() {
    const p = this.player as any;
    if (this.attackCooldown > 0) return;
    const aspeed = p.attackSpeed || 1.0;
    this.attackCooldown = 1 / aspeed;
    const mx = this.pointer.worldX; const my = this.pointer.worldY;
    const dx = mx - p.x; const dy = my - p.y;
    const len = Math.hypot(dx, dy) || 1;
    const ux = dx / len; const uy = dy / len;
    this.playerDir = { x: ux, y: uy };

    // Player state machine: attack sprite animation + eased squash-stretch
    this.playerState = 'attack';
    this.playerStateTimer = 0.24;
    this.player.play(`${this.playerAnimPrefix()}_attack`, true);
    this.tweens.killTweensOf(this.player);
    this.player.setScale(1.16, 0.88);
    this.tweens.add({ targets: this.player, scaleX: 1.0, scaleY: 1.0, duration: 200, ease: 'Back.easeOut' });

    // Weapon-driven basic attack
    const weapon = this.save.equipped?.weapon;
    const wType = resolveWeaponType(weapon);
    const stats = this.pStats();

    if (wType === 'magic') {
      const boltColor = weapon?.id === 'void_staff' ? 0xa78bfa : 0x7aa3e8;
      this.spawnProjectile(p.x, p.y, ux, uy, 520, p.damage * 1.0 + stats.elementalDamage * 0.5, 420, 'player', boltColor, 'bolt');
      soundFX.playFireball();
      return;
    }

    if (wType === 'bow') {
      const arrowColor = weapon?.id === 'storm_bow' ? 0x70f8ff : 0xa3d977;
      this.spawnProjectile(p.x, p.y, ux, uy, 580, p.damage * 1.0, 460, 'player', arrowColor, 'arrow');
      // Ranger Relic 3: chance to fire a second homing arrow at lowest-HP enemy within 320px
      const r3 = this.relicMod('ranger_relic_3');
      if (r3 && Math.random() < num(r3.procChance, 20) / 100) {
        let target = null;
        let lowestHP = Infinity;
        for (const e of this.enemies) {
          if (e.health > 0) {
            const dist = Math.hypot(e.x - p.x, e.y - p.y);
            if (dist <= 320 && e.health < lowestHP) {
              lowestHP = e.health;
              target = e;
            }
          }
        }
        if (target) {
          const hdx = target.x - p.x;
          const hdy = target.y - p.y;
          const hlen = Math.hypot(hdx, hdy) || 1;
          this.spawnProjectile(p.x, p.y, hdx / hlen, hdy / hlen, 580, p.damage * num(r3.homingDamageMultiplier, 0.7), 460, 'player', 0xffe066, 'arrow');
        }
      }
      soundFX.playArrow();
      return;
    }

    const skillData = GAME_DATA.skills.basic_attack;
    const hitboxRadius = skillData?.hitboxRadius ?? 26;
    const range = skillData?.range ?? 70;
    const damageMult = skillData?.damageMultiplier ?? 1.0;

    if (wType === 'unarmed') {
      const punch = this.add.circle(p.x + ux * 24, p.y + uy * 24, 14, 0xd8dce8, 0.55)
        .setDepth(45).setBlendMode(Phaser.BlendModes.ADD);
      this.tweens.add({ targets: punch, scale: 1.4, alpha: 0, duration: 140, onComplete: () => punch.destroy() });
      soundFX.playHit();
      const effRange = range * 0.65;
      const hit = this.getEnemyAt(p.x + ux * (effRange * 0.6), p.y + uy * (effRange * 0.6), hitboxRadius * 0.8 + 8);
      if (hit) {
        const crit = Math.random() * 100 < p.critChance + Math.min(20, this.comboCount * 2);
        const dmg = (crit ? p.damage * (p.critMultiplier / 100) : p.damage) * damageMult * 0.55;
        this.dealDamage(hit, dmg, 'player', crit);
      }
      return;
    }

    // Melee weapons (iron_cleaver, ashen_blade, ember_reaver, soul_river)
    const isEmber = weapon?.id === 'ember_reaver';
    const isSoul = weapon?.id === 'soul_river';
    const outerColor = isEmber ? 0xff4d00 : isSoul ? 0x9d4edd : 0xffb703;
    const innerColor = isEmber ? 0xffd166 : isSoul ? 0xe0aaff : 0xfff3b0;

    const aimAng = Math.atan2(uy, ux);
    const slashR = Math.max(36, range * 0.72);
    const slash = this.add.graphics().setDepth(45).setBlendMode(Phaser.BlendModes.ADD);
    slash.lineStyle(12, outerColor, isEmber || isSoul ? 0.45 : 0.35);
    slash.beginPath();
    slash.arc(p.x, p.y, slashR, aimAng - 0.85, aimAng + 0.85, false);
    slash.strokePath();
    slash.lineStyle(5, innerColor, 0.95);
    slash.beginPath();
    slash.arc(p.x, p.y, slashR + 2, aimAng - 0.75, aimAng + 0.75, false);
    slash.strokePath();
    soundFX.playSword();
    this.tweens.add({ targets: slash, alpha: 0, duration: 200, ease: 'Cubic.easeOut', onComplete: () => slash.destroy() });

    if (isEmber && this.particles) {
      this.particles.emitParticleAt(p.x + ux * 36, p.y + uy * 36, 6);
    }
    if (isSoul) {
      this.spawnProjectile(p.x, p.y, ux, uy, 480, p.damage * 0.75 + stats.elementalDamage * 0.4, 240, 'player', 0xc36aff, 'bolt');
    }

    const hit = this.getEnemyAt(p.x + ux * (range * 0.6), p.y + uy * (range * 0.6), hitboxRadius + 10);
    if (hit) {
      const crit = Math.random() * 100 < p.critChance + Math.min(20, this.comboCount * 2);
      const dmg = crit ? p.damage * (p.critMultiplier / 100) * damageMult : p.damage * damageMult;
      this.dealDamage(hit, dmg, 'player', crit);
      // Vanguard Relic 3: stacking bleed on melee hit
      const v3 = this.relicMod('vanguard_relic_3');
      if (hit.health > 0 && v3) {
        const maxStacks = num(v3.maxStacks, 3);
        hit.bleedStacks = Math.min(maxStacks, (hit.bleedStacks ?? 0) + 1);
        hit.bleedTimer = 4.0;
        if (hit.bleedStacks >= maxStacks) {
          hit.slowTimer = num(v3.slowDuration, 2.0);
          hit.moveSpeed = Math.max(30, (hit.baseMoveSpeed ?? hit.moveSpeed) * (1 - num(v3.slowPercent, 40) / 100));
        }
      }
    }
  }

  private useSkill(id: SkillId) {
    const skillData = GAME_DATA.skills[id];
    const skill = (SKILLS as any)[id];
    const cd = this.skillCooldowns[id];
    if (cd > 0) return;
    const p = this.player as any;
    const stats = this.pStats();
    const cost = skill.manaCost * (1 - stats.manaCostReduction / 100);
    if (p.mana < cost) return;
    this.skillCooldowns[id] = skill.cooldown;
    p.mana -= cost;

    // Trigger player attack sprite animation + eased squash-stretch
    this.playerState = 'attack';
    this.playerStateTimer = 0.24;
    this.player.play(`${this.playerAnimPrefix()}_attack`, true);
    this.tweens.killTweensOf(this.player);
    this.player.setScale(1.16, 0.88);
    this.tweens.add({ targets: this.player, scaleX: 1.0, scaleY: 1.0, duration: 200, ease: 'Back.easeOut' });

    const mx = this.pointer.worldX; const my = this.pointer.worldY;
    const dx = mx - p.x; const dy = my - p.y;
    const len = Math.hypot(dx, dy) || 1;
    const ux = dx / len; const uy = dy / len;

    const damageMult = skillData?.damageMultiplier ?? 1.0;
    const hitboxRadius = skillData?.hitboxRadius ?? 40;
    const range = skillData?.range ?? 70;

    if (id === 'cleave') {
      soundFX.playSword();
      const hitSet = new Set<string>();
      const v1 = this.relicMod('vanguard_relic_1');
      const halfArc = v1 ? 0.5 * (1 + num(v1.arcBonusPercent, 25) / 100) : 0.5;
      const minA = -halfArc;
      const maxA = halfArc;
      const effRange = v1 ? range * (1 + num(v1.rangeBonusPercent, 25) / 100) : range;
      for (let a = minA; a <= maxA + 0.001; a += 0.25) {
        const rx = ux * Math.cos(a) - uy * Math.sin(a);
        const ry = ux * Math.sin(a) + uy * Math.cos(a);
        const hit = this.getEnemyAt(p.x + rx * effRange, p.y + ry * effRange, hitboxRadius);
        if (hit && !hitSet.has(hit.id)) {
          hitSet.add(hit.id);
          const crit = Math.random() * 100 < p.critChance + Math.min(20, this.comboCount * 2);
          this.dealDamage(hit, p.damage * damageMult * (crit ? p.critMultiplier / 100 : 1), 'player', crit);
        }
      }
      const aimAng = Math.atan2(uy, ux);
      const arc = this.add.graphics().fillStyle(0xffb703, 0.7).beginPath();
      arc.moveTo(p.x, p.y);
      arc.arc(p.x, p.y, effRange, aimAng + minA, aimAng + maxA);
      arc.closePath();
      arc.fillPath();
      arc.setBlendMode(Phaser.BlendModes.ADD).setDepth(44);
      this.tweens.add({ targets: arc, alpha: 0, duration: 200, onComplete: () => arc.destroy() });
      const flash = this.add.circle(p.x, p.y, effRange + 8, 0xffb703, 0).setStrokeStyle(3, 0xffb703, 0.6).setBlendMode(Phaser.BlendModes.ADD).setDepth(43);
      this.tweens.add({ targets: flash, scale: 1.12, alpha: 0, duration: 180, onComplete: () => flash.destroy() });
      if (v1 && hitSet.size >= num(v1.minEnemiesHit, 3)) {
        this.tempArmorBonus = num(v1.armorOnMultiHit, 10);
        this.tempArmorTimer = num(v1.buffDuration, 3);
        this.addDamageNumber(p.x, p.y - 42, `+${this.tempArmorBonus} ARMOR`, 0xe8a33d);
      }
    } else if (id === 'shield_bash') {
      soundFX.playShield();
      const hit = this.getEnemyAt(p.x + ux * range, p.y + uy * range, hitboxRadius);
      if (hit) {
        const crit = Math.random() * 100 < p.critChance + Math.min(20, this.comboCount * 2);
        this.dealDamage(hit, p.damage * damageMult * (crit ? p.critMultiplier / 100 : 1), 'player', crit);
        if (hit.health > 0) {
          hit.hitstunTimer = Math.max(hit.hitstunTimer, 0.6);
          hit.aiState = 'hitstun';
          hit.telegraph.clear();
          this.addDamageNumber(hit.x, hit.y - 44, 'STUNNED!', 0xffd166);
        }
      }
      p.shieldTimer = 5.0;
      p.shieldAmount = 40 + stats.maxHealth * 0.15;
      const v2a = this.relicMod('vanguard_relic_2');
      if (v2a) p.shieldAmount *= num(v2a.shieldMultiplier, 1.5);
      this.addDamageNumber(p.x, p.y, 'SHIELD', 0x7fd98f);
      const sh = this.add.circle(p.x + ux * 20, p.y + uy * 20, 42, 0x7fd98f, 0.4).setBlendMode(Phaser.BlendModes.ADD).setDepth(45);
      this.tweens.add({ targets: sh, scale: 1.5, alpha: 0, duration: 220, onComplete: () => sh.destroy() });
    } else if (id === 'fireball') {
      soundFX.playFireball();
      this.spawnProjectile(p.x, p.y, ux, uy, 420, p.damage * damageMult + stats.elementalDamage, range, 'player', 0xe86a6a, 'fireball');
    } else if (id === 'frost_nova') {
      soundFX.playFrost();
      for (const e of this.enemies) {
        const d = Math.hypot(e.x - p.x, e.y - p.y);
        if (d < range) {
          const origSpeed = e.moveSpeed;
          e.moveSpeed = Math.max(40, origSpeed * 0.5);
          this.time.delayedCall(2500, () => {
            if (e.health > 0) e.moveSpeed = origSpeed;
          });
          this.tweens.add({ targets: e.sprite, scaleX: 1.12, scaleY: 1.12, yoyo: true, duration: 300 });
          this.dealDamage(e, p.damage * damageMult + stats.elementalDamage, 'player');
          const a2 = this.relicMod('arcanist_relic_2');
          if (a2) {
            e.hitstunTimer = Math.max(e.hitstunTimer, num(a2.freezeDuration, 1.5));
            e.aiState = 'hitstun';
            e.telegraph.clear();
            e.sprite.setTint(0x66ccff);
            this.addDamageNumber(e.x, e.y - 44, 'STUNNED!', 0x9bf6ff);
          }
        }
      }
      const nova = this.add.circle(p.x, p.y, range, 0x70d6ff, 0.38).setDepth(41).setBlendMode(Phaser.BlendModes.ADD);
      this.tweens.add({ targets: nova, radius: 0, alpha: 0, duration: 400, onComplete: () => nova.destroy() });
      const frostRing = this.add.circle(p.x, p.y, range, 0x9bf6ff, 0).setStrokeStyle(3, 0x9bf6ff, 0.85).setBlendMode(Phaser.BlendModes.ADD).setDepth(41);
      this.tweens.add({ targets: frostRing, scale: 1.15, alpha: 0, duration: 360, onComplete: () => frostRing.destroy() });
    } else if (id === 'rapid_shot') {
      soundFX.playArrow();
      const r1 = this.relicMod('ranger_relic_1');
      const arrowCount = 4 + num(r1?.extraProjectiles, 0);
      const mid = (arrowCount - 1) / 2;
      const step = r1 ? 0.22 : 0.25;
      for (let i = 0; i < arrowCount; i++) {
        const spread = (i - mid) * step;
        const rx = ux * Math.cos(spread) - uy * Math.sin(spread);
        const ry = ux * Math.sin(spread) + uy * Math.cos(spread);
        this.spawnProjectile(p.x, p.y, rx, ry, 500, p.damage * damageMult, range, 'player', 0xd9ff70, 'arrow');
      }
    } else if (id === 'evade') {
      soundFX.playEvade();
      p.invuln = 1.0;
      this.dashDir = { x: ux, y: uy };
      this.dashTimer = 0.2;
      const trail = this.add.circle(p.x, p.y, 14, 0x66e0ff).setDepth(45).setAlpha(0.6).setBlendMode(Phaser.BlendModes.ADD);
      this.tweens.add({ targets: trail, alpha: 0, scale: 0, duration: 200, onComplete: () => trail.destroy() });
      const r2 = this.relicMod('ranger_relic_2');
      if (r2) {
        for (const e of [...this.enemies]) {
          if (e.health > 0 && Math.hypot(e.x - p.x, e.y - p.y) < 95) {
            this.dealDamage(e, p.damage * num(r2.trailDamageMultiplier, 0.8), 'player');
            if (e.health > 0) e.shockTimer = num(r2.shockDuration, 3.0);
          }
        }
        const zap = this.add.circle(p.x, p.y, 95, 0x66e0ff).setDepth(42).setAlpha(0.3);
        this.tweens.add({ targets: zap, alpha: 0, scale: 0.4, duration: 250, onComplete: () => zap.destroy() });
      }
    } else if (id === 'arcane_bolt') {
      soundFX.playFireball();
      this.spawnProjectile(p.x, p.y, ux, uy, 560, p.damage * damageMult + stats.elementalDamage, range, 'player', 0x7aa3e8, 'bolt');
    }
  }

  private spawnProjectile(x: number, y: number, ux: number, uy: number, speed: number, damage: number, range: number, owner: 'player' | 'enemy', color: number, kind?: 'fireball' | 'bolt' | 'arrow' | 'enemy') {
    const circle = this.add.circle(x, y, kind === 'fireball' ? 8 : 6, color).setDepth(44);
    if (owner === 'player') circle.setBlendMode(Phaser.BlendModes.ADD);
    this.physics.add.existing(circle);
    (circle.body as Phaser.Physics.Arcade.Body).setVelocity(ux * speed, uy * speed);
    (circle.body as Phaser.Physics.Arcade.Body).setCollideWorldBounds(true);
    this.projectiles.push({
      id: `proj_${Date.now()}_${Math.random()}`,
      x, y, vx: ux * speed, vy: uy * speed, speed, damage, range, traveled: 0, owner, sprite: circle as any, kind,
    });
  }

  private updateCooldowns(sec: number) {
    // All timers below are in seconds (dt already in seconds from update loop)
    if (this.attackCooldown > 0) this.attackCooldown -= sec;
    for (const k of Object.keys(this.skillCooldowns)) {
      this.skillCooldowns[k] = Math.max(0, this.skillCooldowns[k] - sec);
    }
    const p = this.player as any;
    if (p.invuln > 0) p.invuln -= sec;
    if (p.shieldTimer > 0) {
      p.shieldTimer -= sec;
      if (p.shieldTimer <= 0) {
        p.shieldTimer = 0;
        p.shieldAmount = 0;
      }
    }
    if (this.tempArmorTimer > 0) {
      this.tempArmorTimer -= sec;
      if (this.tempArmorTimer <= 0) {
        this.tempArmorTimer = 0;
        this.tempArmorBonus = 0;
      }
    }
    if (this.shakeTime > 0) this.shakeTime = Math.max(0, this.shakeTime - sec);
    const stats = this.pStats();
    p.mana = Math.min(stats.maxMana, p.mana + 6 * sec);
    p.health = Math.min(stats.maxHealth, p.health + 1.5 * sec);
    this.save.health = p.health;
    this.save.mana = p.mana;
    // Throttle store notifications to ~5 Hz — HUD doesn't need 60 Hz vitals.
    this.vitalSyncTimer += sec;
    if (this.vitalSyncTimer >= 0.2) {
      this.vitalSyncTimer = 0;
      this.store.set(this.save);
    }
  }

  private updateEnemyAI(sec: number) {
    const p = this.player as any;
    const stats = this.pStats();
    for (const e of [...this.enemies]) {
      const dx = p.x - e.x; const dy = p.y - e.y;
      const dist = Math.hypot(dx, dy);
      const ux = dx / dist || 0; const uy = dy / dist || 0;
      e.lastAttackDir = { x: ux, y: uy };

      const spriteKey = GAME_DATA.enemies[e.kind].spriteKey;
      const baseScale = GAME_DATA.enemies[e.kind].scale;

      // Always update dynamic depth
      e.sprite.setDepth(20 + e.y * 0.01);
      e.shadow?.setPosition(e.x, e.y + e.sprite.height * 0.42);

      // Tick cooldown
      if (e.attackTimer > 0) e.attackTimer -= sec;

      if (e.bleedTimer > 0 && e.bleedStacks > 0) {
        e.bleedTimer -= sec;
        e.health -= num(this.relicMod('vanguard_relic_3')?.bleedDamagePerSec, 5) * e.bleedStacks * sec;
        if (e.bleedTimer <= 0) e.bleedStacks = 0;
        if (e.health <= 0) {
          this.killEnemy(e);
          continue;
        }
      }
      if (e.slowTimer > 0) {
        e.slowTimer -= sec;
        if (e.slowTimer <= 0) {
          e.slowTimer = 0;
          e.moveSpeed = e.baseMoveSpeed;
        }
      }
      if (e.shockTimer > 0) {
        e.shockTimer = Math.max(0, e.shockTimer - sec);
      }
      if (e.specialCooldown > 0) e.specialCooldown -= sec;

      if (e.hitstunTimer > 0 && !(e.isBoss && e.specialState !== 'none')) {
        // hitstun branch
        e.hitstunTimer -= sec;
        e.aiState = 'hitstun';
        e.telegraph.clear();
        if (!e.isBoss) { e.specialState = 'none'; e.specialTimer = 0; }
        e.sprite.play(`${spriteKey}_idle`, true);
        e.sprite.rotation = Math.sin(e.hitstunTimer * 40) * 0.12;
        if (e.hitstunTimer <= 0) {
          e.aiState = 'chase';
          e.sprite.clearTint();
          e.sprite.rotation = 0;
          e.sprite.setOrigin(0.5, 0.5);
          e.sprite.setScale(baseScale);
        }
      } else if (e.specialState !== 'none') {
        // special telegraph / execution branch
        e.specialTimer -= sec;
        e.telegraph.clear();
        // Windup: crouch coil + idle anim
        e.sprite.play(`${spriteKey}_idle`, true);
        e.sprite.setScale(baseScale * 0.92, baseScale * 1.08);

        if (e.specialState === 'charge_windup') {
          e.telegraph.lineStyle(6, 0xff6b2b, 0.75);
          const tx = e.specialTarget?.x ?? p.x;
          const ty = e.specialTarget?.y ?? p.y;
          e.telegraph.beginPath();
          e.telegraph.moveTo(e.x, e.y);
          e.telegraph.lineTo(tx, ty);
          e.telegraph.strokePath();
          if (e.specialTimer <= 0) {
            e.telegraph.clear();
            e.sprite.clearTint();
            e.sprite.play(`${spriteKey}_attack`, true);
            e.sprite.setScale(baseScale);
            e.chargeTarget = e.specialTarget || { x: p.x, y: p.y };
            e.moveSpeed = 320;
            e.specialState = 'none';
            e.specialCooldown = 3.5;
          }
        } else if (e.specialState === 'ranged_windup') {
          e.telegraph.lineStyle(3, 0xc36aff, 0.85);
          e.telegraph.strokeCircle(e.x, e.y, 44);
          if (e.specialTimer <= 0) {
            e.telegraph.clear();
            e.sprite.clearTint();
            e.sprite.play(`${spriteKey}_attack`, true);
            e.sprite.setScale(baseScale);
            for (let i = 0; i < 5; i++) {
              const spread = (i - 2) * 0.25;
              const baseAngle = Math.atan2(p.y - e.y, p.x - e.x) + spread;
              this.spawnProjectile(e.x, e.y, Math.cos(baseAngle), Math.sin(baseAngle), 280, e.attackDamage * 0.9, 460, 'enemy', 0xc36aff, 'enemy');
            }
            e.specialState = 'none';
            e.specialCooldown = 3.5;
          }
        } else if (e.specialState === 'aoe_windup') {
          e.telegraph.fillStyle(0xff3b30, 0.22);
          e.telegraph.fillCircle(e.x, e.y, 140);
          e.telegraph.lineStyle(3, 0xffd700, 0.85);
          e.telegraph.strokeCircle(e.x, e.y, 140);
          if (e.specialTimer <= 0) {
            e.telegraph.clear();
            e.sprite.clearTint();
            e.sprite.play(`${spriteKey}_attack`, true);
            this.triggerFeedback('large', e.x, e.y);
            const d = Math.hypot(p.x - e.x, p.y - e.y);
            if (d < 140) this.dealDamage('player', e.attackDamage * 1.5, 'enemy');
            const boom = this.add.circle(e.x, e.y, 140, 0xff3b30).setDepth(42).setAlpha(0.35);
            this.tweens.add({ targets: boom, radius: 0, alpha: 0, duration: 250, onComplete: () => boom.destroy() });
            // Lunge tween
            this.tweens.killTweensOf(e.sprite);
            e.sprite.setScale(baseScale * 1.18, baseScale * 0.88);
            this.tweens.add({ targets: e.sprite, scaleX: baseScale, scaleY: baseScale, duration: 220, ease: 'Back.easeOut' });
            e.specialState = 'none';
            e.specialCooldown = 4.0;
          }
        }
      } else if (e.aiState === 'windup') {
        // windup branch
        e.windupTimer -= sec;
        e.telegraph.clear();
        e.telegraph.fillStyle(0xff3b30, 0.25);
        e.telegraph.lineStyle(2, 0xff3b30, 0.75);
        e.telegraph.fillCircle(e.x, e.y, e.attackRange + 14);
        e.telegraph.strokeCircle(e.x, e.y, e.attackRange + 14);
        // Windup: crouch coil + idle anim
        e.sprite.play(`${spriteKey}_idle`, true);
        e.sprite.setScale(baseScale * 0.92, baseScale * 1.08);
        if (e.windupTimer <= 0) {
          e.telegraph.clear();
          e.sprite.clearTint();
          e.sprite.play(`${spriteKey}_attack`, true);
          this.tweens.killTweensOf(e.sprite);
          e.sprite.setScale(baseScale * 1.18, baseScale * 0.88);
          this.tweens.add({ targets: e.sprite, scaleX: baseScale, scaleY: baseScale, duration: 200, ease: 'Back.easeOut' });
          // Directional crimson slash arc
          const eAng = Math.atan2(uy, ux);
          const eSlashR = Math.max(28, e.attackRange * 0.75);
          const eslash = this.add.graphics().setDepth(44).setBlendMode(Phaser.BlendModes.ADD);
          eslash.lineStyle(8, 0xff3b30, 0.75);
          eslash.beginPath();
          eslash.arc(e.x, e.y, eSlashR, eAng - 0.75, eAng + 0.75, false);
          eslash.strokePath();
          this.tweens.add({ targets: eslash, alpha: 0, duration: 180, onComplete: () => eslash.destroy() });
          if (dist < e.attackRange + 28) {
            this.dealDamage('player', e.attackDamage, 'enemy');
            const flash = this.add.circle(p.x, p.y, 16, 0xff0000).setDepth(42).setAlpha(0.4);
            this.tweens.add({ targets: flash, alpha: 0, scale: 0, duration: 200, onComplete: () => flash.destroy() });
          }
          e.attackTimer = 1.5;
          e.aiState = 'chase';
        }
      } else {
        // chase branch
        const er = e.isBoss ? 20 : 14;
        const aggro = e.isBoss || e.health < e.maxHealth || !!e.chargeTarget || dist < 520;
        let moved = false;
        if (aggro) {
          if (e.chargeTarget) {
            const tx = e.chargeTarget.x; const ty = e.chargeTarget.y;
            const cdx = tx - e.x; const cdy = ty - e.y;
            const cdist = Math.hypot(cdx, cdy);
            if (cdist > 10) {
              const cu = cdx / cdist; const cuy = cdy / cdist;
              this.moveEntityWithWallSlide(e, cu * e.moveSpeed * sec, cuy * e.moveSpeed * sec, er);
              (e.sprite as Phaser.GameObjects.Sprite).setPosition(e.x, e.y).setFlipX(cu < 0);
              moved = true;
            } else {
              e.chargeTarget = null;
              e.moveSpeed = e.baseMoveSpeed;
              e.chargeTimer = 0;
            }
          } else if (dist > e.attackRange + 10) {
            this.moveEntityWithWallSlide(e, ux * e.moveSpeed * sec, uy * e.moveSpeed * sec, er);
            (e.sprite as Phaser.GameObjects.Sprite).setPosition(e.x, e.y).setFlipX(ux < 0);
            moved = true;
          }

          // Trigger specials when ready
          if (!e.chargeTarget && e.specialCooldown <= 0 && dist < 420) {
            if (e.isBoss) {
              if (dist < 240 && Math.random() < 0.35) {
                e.specialState = 'aoe_windup'; e.specialTimer = 0.85; e.sprite.setTint(0xffd700);
              } else if (Math.random() < 0.55) {
                e.specialState = 'charge_windup'; e.specialTimer = 0.65; e.specialTarget = { x: p.x, y: p.y }; e.sprite.setTint(0xff6b2b);
              } else {
                e.specialState = 'ranged_windup'; e.specialTimer = 0.5; e.sprite.setTint(0xc36aff);
              }
            } else if (e.isElite && dist > 110 && dist < 340) {
              e.specialState = 'charge_windup'; e.specialTimer = 0.55; e.specialTarget = { x: p.x, y: p.y }; e.sprite.setTint(0xff6b2b);
            }
          }

          // Trigger windup when in range and attack timer ready
          if (dist < e.attackRange + 8 && e.attackTimer <= 0 && e.specialState === 'none') {
            e.aiState = 'windup';
            e.windupTimer = e.isBoss ? 0.5 : e.isElite ? 0.42 : 0.36;
            e.sprite.setTint(0xffaa77);
          }
        }
        // Drive locomotion/idle animations without cutting off an active _attack
        const playingAttack = e.sprite.anims?.isPlaying && e.sprite.anims?.currentAnim?.key === `${spriteKey}_attack`;
        if (moved && !playingAttack) {
          e.sprite.play(`${spriteKey}_run`, true);
          e.animPhase = (e.animPhase ?? 0) + sec * (e.moveSpeed / 16);
          const lift = Math.abs(Math.sin(e.animPhase));
          e.sprite.setOrigin(0.5, 0.5 + lift * 0.07);
          e.shadow?.setScale(1 - lift * 0.14, 1 - lift * 0.1);
          e.sprite.setScale(baseScale);
        } else if (!moved && !playingAttack) {
          e.sprite.play(`${spriteKey}_idle`, true);
          e.sprite.setOrigin(0.5, 0.5);
          e.shadow?.setScale(1, 1);
          e.animPhase = (e.animPhase ?? 0) + sec * 3.2;
          const eb = Math.sin(e.animPhase);
          e.sprite.setScale(baseScale * (1 - eb * 0.015), baseScale * (1 + eb * 0.025));
        }
      }

      // healthBar rendering
      e.healthBar.clear();
      e.healthBar.lineStyle(2, 0x000000, 1);
      e.healthBar.fillStyle(0x000000, 0.7);
      e.healthBar.fillRect(e.x - 22, e.y - 24, 44, 5);
      e.healthBar.fillStyle(0xff0000, 1);
      e.healthBar.fillRect(e.x - 22, e.y - 24, 44 * (e.health / e.maxHealth), 5);
      e.healthBar.setDepth(21 + e.y * 0.01);
    }
  }

  private updateProjectiles(sec: number) {
    const p = this.player as any;
    const stats = this.pStats();
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const pr = this.projectiles[i];
      pr.x += pr.vx * sec;
      pr.y += pr.vy * sec;
      pr.traveled += pr.speed * sec;
      (pr.sprite as any).setPosition(pr.x, pr.y);

      let hit = false;
      if (pr.owner === 'player') {
        const target =
          this.enemies.find(
            (e) =>
              e.health > 0 &&
              !(pr.piercedIds || []).includes(e.id) &&
              Math.hypot(e.x - pr.x, e.y - pr.y) < 18,
          ) || null;
        if (target) {
          const crit = Math.random() * 100 < p.critChance;
          this.dealDamage(target, pr.damage * (crit ? p.critMultiplier / 100 : 1), 'player', crit);
          hit = true;
          if (crit && this.hasSignature('ashen_fang')) {
            for (const dir of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
              this.spawnProjectile(pr.x, pr.y, dir[0], dir[1], 300, p.damage * 0.8, 200, 'player', 0xe86a6a);
            }
          }
          // Fireball: Arcanist Relic 1 - burning ground zone
          if (pr.kind === 'fireball') {
            const a1 = this.relicMod('arcanist_relic_1');
            if (a1) {
              const zoneCircle = this.add.circle(pr.x, pr.y, 70, 0xff5500).setDepth(19).setAlpha(0.22);
              this.burnZones.push({ x: pr.x, y: pr.y, timer: num(a1.groundDuration, 4), tickTimer: 0.5, damage: pr.damage * num(a1.damagePercentPerSec, 40) / 100, circle: zoneCircle });
            }
            const splashDamage = pr.damage * 0.6;
            for (const e of this.enemies) {
              if (e !== target && e.health > 0) {
                const d = Math.hypot(e.x - pr.x, e.y - pr.y);
                if (d < 75) {
                  this.dealDamage(e, splashDamage, 'player');
                }
              }
            }
            const boom = this.add.circle(pr.x, pr.y, 75, 0xff6b2b).setDepth(42).setAlpha(0.35);
            this.tweens.add({ targets: boom, radius: 0, alpha: 0, duration: 250, onComplete: () => boom.destroy() });
          }
          // Bolt: Arcanist Relic 3 - chain to nearby enemies; each chain raises chained damage
          const a3 = this.relicMod('arcanist_relic_3');
          if (pr.kind === 'bolt' && a3) {
            const chainMult = num(a3.chainDamageMultiplier, 0.6);
            const chainStep = num(a3.damageBonusPerChain, 10) / 100;
            const chainCap = num(a3.maxDamageBonus, 50) / 100;
            const maxChains = num(a3.chainCount, 2);
            let chained = 0;
            for (const ch of this.enemies) {
              if (chained >= maxChains) break;
              if (ch !== target && ch.health > 0) {
                const d = Math.hypot(ch.x - target.x, ch.y - target.y);
                if (d < 140) {
                  const chainBonus = Math.min(chainCap, chained * chainStep);
                  this.dealDamage(ch, pr.damage * chainMult * (1 + chainBonus), 'player');
                  const line = this.add.line(0, 0, target.x, target.y, ch.x, ch.y, 0x7aa3e8).setOrigin(0, 0).setDepth(45);
                  this.tweens.add({ targets: line, alpha: 0, duration: 150, onComplete: () => line.destroy() });
                  chained++;
                }
              }
            }
          }
          // Arrow: Ranger Relic 1 - chance to pierce
          const r1p = this.relicMod('ranger_relic_1');
          if (pr.kind === 'arrow' && r1p && Math.random() < num(r1p.pierceChance, 15) / 100) {
            pr.piercedIds = pr.piercedIds || [];
            pr.piercedIds.push(target.id);
            hit = false;
          }
        }
      } else {
        const d = Math.hypot(pr.x - p.x, pr.y - p.y);
        if (d < 20) {
          this.dealDamage('player', pr.damage, 'enemy');
          hit = true;
        }
      }

      if (hit || pr.traveled >= pr.range) {
        pr.sprite.destroy();
        this.projectiles.splice(i, 1);
      }
    }
  }

  private hasSignature(id: string): boolean {
    const equipped = this.save.equipped;
    for (const slot of Object.keys(equipped)) {
      const item = equipped[slot as ItemSlot];
      if (item && item.signature === id) return true;
    }
    return false;
  }

  private hasRelic(id: string): boolean {
    return (this.save.relics || []).includes(id);
  }

  // Single source of truth for relic numbers: relics.json `modifier`.
  // Returns undefined when the relic isn't owned; values are untyped JSON,
  // so callers coerce with `num()`.
  private relicMod(id: string): Record<string, number> | undefined {
    if (!this.hasRelic(id)) return undefined;
    const def = GAME_DATA.relics.find((r) => r.id === id);
    return (def?.modifier ?? {}) as Record<string, number>;
  }

  private updateDrops(sec: number) {
    const p = this.player as any;
    for (const d of this.drops) {
      if (d.pickedUp) continue;
      const dist = Math.hypot(d.x - p.x, d.y - p.y);
      if (dist < 48) {
        soundFX.playLoot();
        d.pickedUp = true;
        d.sprite.destroy();
        d.label.destroy();
        if (d.kind === 'item' && d.item) {
          this.save = {
            ...this.save,
            inventory: [...this.save.inventory, { ...d.item, x: 0, y: 0, w: 1, h: 1 }],
          };
          this.store.set(this.save);
          saveGame(this.save);
          this.addDamageNumber(p.x, p.y - 36, `+${d.item.name}`, 0xa3b8ff);
          gameEvents.emit('combat-log', { text: `Picked up ${d.item.name}`, type: 'loot' });
        } else if (d.kind === 'gold' && d.gold) {
          this.save = { ...this.save, gold: this.save.gold + d.gold };
          this.store.set(this.save);
          saveGame(this.save);
          this.addDamageNumber(p.x, p.y - 56, `+${d.gold}G`, 0xffd700);
          gameEvents.emit('combat-log', { text: `Received ${d.gold} Gold`, type: 'loot' });
        } else if (d.kind === 'chest') {
          const loot1 = spawnLoot(this.save.level + 2, true);
          let loot2 = spawnLoot(this.save.level + 2, true);
          for (let tries = 0; tries < 8 && loot1.item && loot2.item && loot2.item.name === loot1.item.name; tries++) {
            loot2 = spawnLoot(this.save.level + 2, true);
          }
          const newItems = [loot1.item, loot2.item]
            .filter(Boolean)
            .map((it: any) => ({ ...it, x: 0, y: 0, w: 1, h: 1 }));
          const chestGold = d.isBossChest ? 150 : 80;
          this.save = {
            ...this.save,
            inventory: [...this.save.inventory, ...newItems],
            gold: this.save.gold + chestGold,
          };
          this.store.set(this.save);
          saveGame(this.save);
          if (d.isBossChest) {
            this.addDamageNumber(p.x, p.y - 36, 'Boss Loot!', 0xffd700);
            gameEvents.emit('combat-log', { text: 'Opened Boss Chest!', type: 'loot' });
            gameEvents.emit('world-modal', { kind: 'victory', items: newItems, gold: chestGold });
          } else {
            this.addDamageNumber(p.x, p.y - 36, 'Treasure Loot!', 0xffd700);
            gameEvents.emit('combat-log', { text: 'Opened Treasure Chest!', type: 'loot' });
          }
        } else if (d.kind === 'potion_hp') {
          this.save = { ...this.save, healthPotions: this.save.healthPotions + 1 };
          this.store.set(this.save);
          saveGame(this.save);
          this.addDamageNumber(p.x, p.y - 72, '+1 HP Pot', 0xe63946);
          gameEvents.emit('combat-log', { text: 'Picked up Health Potion', type: 'loot' });
        } else if (d.kind === 'potion_mp') {
          this.save = { ...this.save, manaPotions: this.save.manaPotions + 1 };
          this.store.set(this.save);
          saveGame(this.save);
          this.addDamageNumber(p.x, p.y - 72, '+1 MP Pot', 0x4da3ff);
          gameEvents.emit('combat-log', { text: 'Picked up Mana Potion', type: 'loot' });
        } else if (d.kind === 'relic') {
          if (d.relicId && !this.hasRelic(d.relicId)) {
            this.save = { ...this.save, relics: [...(this.save.relics || []), d.relicId] };
            this.store.set(this.save);
            saveGame(this.save);
            this.addDamageNumber(p.x, p.y - 72, d.relicName || 'Relic!', 0xe5c6ff, true);
            this.showBanner('RELIC ACQUIRED', d.relicName || '', '#e5c6ff');
            gameEvents.emit('combat-log', { text: `Relic: ${d.relicName} — ${d.relicDesc}`, type: 'loot' });
          }
        }
        gameEvents.emit('item-pickup', d.instanceId);
      } else {
        (d.sprite as any).setPosition(d.x, d.y);
        d.label.setPosition(d.x, d.y - 22 - Math.sin(this.time.now / 200) * 4);
      }
    }
    this.drops = this.drops.filter((d) => !d.pickedUp);
  }

  private checkExit() {
    const p = this.player as any;
    if (!this.exitZone || this.exitCooldown > 0) return;
    const d = Math.hypot(p.x - (this.exitZone.x + this.exitZone.w / 2), p.y - (this.exitZone.y + this.exitZone.h / 2));
    if (d < 65) {
      this.exitCooldown = 2.0;
      if (this.areaId === 'bonfire_hub') {
        gameEvents.emit('world-modal', { kind: 'bonfire' });
      } else if (this.areaId === 'fallen_sanctum') {
        this.travelToArea('bonfire_hub', 'normal');
      } else {
        if (this.enemies.length > 0) {
          this.addDamageNumber(p.x, p.y - 40, 'Clear enemies first!', 0xffd26a);
        } else {
          gameEvents.emit('world-modal', { kind: 'room_choice', nextArea: this.exitZone.to });
        }
      }
    }
  }

  update(_time: number, delta: number) {
    if (this.isPaused) {
      this.playerVx = 0;
      this.playerVy = 0;
      return;
    }
    const sec = Math.min((delta || 16) / 1000, 0.05);
    if (this.trauma > 0) {
      this.trauma = Math.max(0, this.trauma - 1.8 * sec);
      this.traumaTime += sec * 32;
      const strength = this.reduceShake ? 0.15 : 1.0;
      const sh = this.trauma * this.trauma * strength;
      if (this.trauma <= 0) {
        this.cameras.main.setFollowOffset(0, 0);
      } else {
        this.cameras.main.setFollowOffset(
          Math.sin(this.traumaTime * 1.7) * 11 * sh,
          Math.sin(this.traumaTime * 2.3) * 8 * sh,
        );
      }
    }
    if (this.hitstopTimer > 0) {
      this.hitstopTimer -= sec;
      return;
    }
    if (this.respawnFreezeTimer > 0) {
      this.respawnFreezeTimer -= sec;
      return;
    }
    if (this.comboTimer > 0) {
      this.comboTimer -= sec;
      if (this.comboTimer <= 0) {
        this.comboTimer = 0;
        this.comboCount = 0;
      }
    }
    if (this.exitCooldown > 0) this.exitCooldown -= sec;
    const p = this.player as any;

    let vx = 0;
    let vy = 0;
    if (this.keyW.isDown || this.cursors.up.isDown) vy -= 1;
    if (this.keyS.isDown || this.cursors.down.isDown) vy += 1;
    if (this.keyA.isDown || this.cursors.left.isDown) vx -= 1;
    if (this.keyD.isDown || this.cursors.right.isDown) vx += 1;

    let len = Math.hypot(vx, vy);
    if (len > 0) {
      vx /= len;
      vy /= len;
    } else if (this.pointer.rightButtonDown()) {
      const dx = this.pointer.worldX - p.x;
      const dy = this.pointer.worldY - p.y;
      const dist = Math.hypot(dx, dy);
      if (dist > 8) {
        vx = dx / dist;
        vy = dy / dist;
        len = 1;
      }
    }

    if (this.dashTimer > 0) {
      vx = this.dashDir.x;
      vy = this.dashDir.y;
      this.dashTimer -= sec;
      if (this.dashTimer <= 0) this.dashTimer = 0;
      const dashSpeed = 420;
      this.playerVx = vx * dashSpeed;
      this.playerVy = vy * dashSpeed;
      this.afterimageTimer -= sec;
      if (this.afterimageTimer <= 0) {
        this.afterimageTimer = 0.045;
        const ghost = this.add.sprite(p.x, p.y, this.player.texture.key)
          .setOrigin(0.5, this.player.originY)
          .setFlipX(this.player.flipX)
          .setScale(1.0)
          .setTint(0x88ccff)
          .setAlpha(0.45)
          .setDepth(19);
        this.tweens.add({ targets: ghost, alpha: 0, duration: 180, onComplete: () => ghost.destroy() });
      }
    } else {
      const moveSpeed = p.moveSpeed || PLAYER_SPEED;
      const targetVx = vx * moveSpeed;
      const targetVy = vy * moveSpeed;
      const accel = len > 0 ? 1 - Math.exp(-15 * sec) : 1 - Math.exp(-10 * sec);
      this.playerVx += (targetVx - this.playerVx) * accel;
      this.playerVy += (targetVy - this.playerVy) * accel;
      if (Math.abs(this.playerVx) < 0.5 && targetVx === 0) this.playerVx = 0;
      if (Math.abs(this.playerVy) < 0.5 && targetVy === 0) this.playerVy = 0;
    }

    // Per-axis AABB wall sliding
    const { hitX, hitY } = this.moveEntityWithWallSlide(
      p,
      this.playerVx * sec,
      this.playerVy * sec,
      14,
    );
    if (hitX) this.playerVx = 0;
    if (hitY) this.playerVy = 0;
    this.player.setPosition(p.x, p.y);
    this.playerShadow?.setPosition(p.x, p.y + 42);

    if (len > 0) {
      this.playerDir = { x: vx, y: vy };
    } else {
      const mx = this.pointer.worldX;
      const my = this.pointer.worldY;
      const dx = mx - p.x;
      const dy = my - p.y;
      const l = Math.hypot(dx, dy) || 1;
      this.playerDir = { x: dx / l, y: dy / l };
    }

    this.player.setFlipX(this.playerDir.x < 0);

    if (this.playerStateTimer > 0) {
      this.playerStateTimer -= sec;
      if (this.playerStateTimer <= 0) {
        if (this.ashBurnActive) this.player.setTint(0xff8844);
        else this.player.clearTint();
        this.player.setScale(1.0, 1.0);
      }
    }

    const movingSpeed = Math.hypot(this.playerVx, this.playerVy);
    if (this.playerStateTimer <= 0 && this.playerState !== 'dead') {
      if (movingSpeed > 15) {
        this.player.play(`${this.playerAnimPrefix()}_run`, true);
        this.player.anims.timeScale = Phaser.Math.Clamp(movingSpeed / 200, 0.75, 1.4);
        this.stridePhase += sec * (movingSpeed / 22);
        const lift = Math.abs(Math.sin(this.stridePhase));
        this.player.setOrigin(0.5, 0.5 + lift * 0.085);
        this.playerShadow?.setScale(1 - lift * 0.16, 1 - lift * 0.12);
        const targetRot = Phaser.Math.Clamp(this.playerVx * 0.00038, -0.09, 0.09);
        this.player.rotation += (targetRot - this.player.rotation) * (1 - Math.exp(-12 * sec));
        this.player.setScale(1.0 + Math.cos(this.stridePhase * 2) * 0.03, 1.0 - Math.cos(this.stridePhase * 2) * 0.04);
        this.footstepTimer -= sec;
        if (this.footstepTimer <= 0) {
          this.footstepTimer = 0.28;
          soundFX.playFootstep();
          const dust = this.add.circle(p.x + (Math.random() - 0.5) * 10, p.y + 40, 4, 0xc9bda8, 0.38).setDepth(6);
          this.tweens.add({
            targets: dust,
            x: dust.x - (this.playerVx / Math.max(1, movingSpeed)) * 12,
            y: dust.y - (this.playerVy / Math.max(1, movingSpeed)) * 8 - 4,
            alpha: 0,
            scale: 1.6,
            duration: 260,
            onComplete: () => dust.destroy(),
          });
        }
        this.playerState = 'run';
      } else {
        this.player.play(`${this.playerAnimPrefix()}_idle`, true);
        this.player.anims.timeScale = 1;
        this.player.rotation += (0 - this.player.rotation) * (1 - Math.exp(-14 * sec));
        this.player.setOrigin(0.5, this.player.originY + (0.5 - this.player.originY) * (1 - Math.exp(-14 * sec)));
        this.playerShadow?.setScale(1, 1);
        const breath = Math.sin((_time || 0) * 0.0035);
        this.player.setScale(1.0 - breath * 0.015, 1.0 + breath * 0.025);
        this.playerState = 'idle';
      }
    }

    this.player.setDepth(20 + this.player.y * 0.01);

    if (this.pointer.leftButtonDown() && this.attackCooldown <= 0) {
      this.tryBasicAttack();
    }
    this.updateCooldowns(sec);

    if (this.ashBurnActive) {
      this.ashBurnTimer -= sec;
      this.ashGauge = Math.max(0, (this.ashBurnTimer / 8.0) * 100);
      const pStatsCur = this.pStats();
      p.health = Math.max(1, p.health - pStatsCur.maxHealth * 0.025 * sec);
      this.save.health = p.health;
      this.store.set(this.save);
      if (this.particles && Math.random() < 0.35) this.particles.emitParticleAt(p.x, p.y, 1);
      if (this.ashBurnTimer <= 0) {
        this.ashBurnActive = false;
        this.ashBurnTimer = 0;
        this.ashGauge = 0;
        if (this.playerStateTimer <= 0) this.player.clearTint();
      }
    }

    this.updateDamageNumbers(sec);
    this.updateEnemyAI(sec);
    this.updateProjectiles(sec);
    for (let i = this.burnZones.length - 1; i >= 0; i--) {
      const z = this.burnZones[i];
      z.timer -= sec;
      z.tickTimer -= sec;
      if (z.tickTimer <= 0) {
        z.tickTimer = 0.5;
        for (const e of [...this.enemies]) {
          if (e.health > 0 && Math.hypot(e.x - z.x, e.y - z.y) < 70) {
            this.dealDamage(e, z.damage * 0.5, 'player');
          }
        }
      }
      if (z.timer <= 0) {
        z.circle.destroy();
        this.burnZones.splice(i, 1);
      }
    }
    this.updateDrops(sec);
    this.checkExit();

    this.hudSyncTimer += sec;
    if (this.hudSyncTimer >= 0.12) {
      this.hudSyncTimer = 0;
      this.emitHudState();
    }
  }

  private classSkill(idx: number): SkillId {
    const c = this.cls();
    return c.skills[idx] || c.skills[0] || 'basic_attack';
  }
}
