import Phaser from 'phaser';
import { soundFX } from './audio';
import { CLASSES, SKILLS } from './classes';
import { gameEvents } from './events';
import { resolveWeaponType } from './items';
import { deriveStats, SaveData } from './save';
import { Store } from './store';
import type { ClassId, EquippedItem, SkillId } from './types';

export interface TouchControlCallbacks {
  onAttackTap: () => void;
  onSkill: (slotIndex: 1 | 2) => void;
  onDash: () => void;
  onIgnite: () => void;
  onPotion: (kind: 'health' | 'mana') => void;
  onInteract: () => void;
}

export interface TouchHudSnapshot {
  classId: ClassId;
  weapon: EquippedItem | null | undefined;
  skill1: SkillId;
  skill2: SkillId;
  cooldowns: Record<string, number>;
  dashCooldown: number;
  mana: number;
  manaCostReduction: number;
  healthPotions: number;
  manaPotions: number;
  ashGauge: number;
  ashBurnActive: boolean;
  interactPrompt: string | null;
  isPaused: boolean;
  inGame: boolean;
}

const STORAGE_KEY = 'ashen_touch_controls';

const SKILL_ICONS: Record<SkillId, string> = {
  basic_attack: '⚔️',
  cleave: '🪓',
  shield_bash: '🛡️',
  fireball: '🔥',
  frost_nova: '❄️',
  arcane_bolt: '✨',
  rapid_shot: '🏹',
  evade: '💨',
};

const SKILL_SHORT: Record<SkillId, string> = {
  basic_attack: 'ATK',
  cleave: 'Cleave',
  shield_bash: 'Bash',
  fireball: 'Fireball',
  frost_nova: 'Frost',
  arcane_bolt: 'Bolt',
  rapid_shot: 'Volley',
  evade: 'Evade',
};

function ensureMobileViewportMeta(): void {
  if (typeof document === 'undefined') return;
  let vp = document.querySelector('meta[name="viewport"]');
  if (!vp) {
    vp = document.createElement('meta');
    vp.setAttribute('name', 'viewport');
    document.head.appendChild(vp);
  }
  vp.setAttribute(
    'content',
    'width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no, viewport-fit=cover',
  );
}

function detectDefaultTouchDevice(): boolean {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved === '1') return true;
    if (saved === '0') return false;
  } catch {
    // ignore storage access issues
  }
  if (typeof window === 'undefined') return false;
  const coarse = typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches;
  const touchPoints = typeof navigator !== 'undefined' && navigator.maxTouchPoints > 0;
  return Boolean(coarse || touchPoints || window.innerWidth <= 900);
}

export class TouchControls {
  public moveX = 0;
  public moveY = 0;
  public attackHeld = false;
  public enabled: boolean;
  public lastTouchTime = 0;

  private callbacks: TouchControlCallbacks;
  private rootEl: HTMLDivElement;
  private toggleBtn: HTMLButtonElement;
  private deckWrap: HTMLDivElement;

  private joyZone: HTMLDivElement;
  private joyBase: HTMLDivElement;
  private joyKnob: HTMLDivElement;
  private joyPointerId: number | null = null;
  private joyOriginX = 0;
  private joyOriginY = 0;
  private readonly joyMaxRadius = 48;
  private readonly joyDeadzone = 7;

  private atkBtn: HTMLButtonElement;
  private atkIconEl: HTMLSpanElement;
  private atkLabelEl: HTMLSpanElement;
  private atkCdEl: HTMLSpanElement;
  private atkPointerId: number | null = null;

  private dashBtn: HTMLButtonElement;
  private dashCdEl: HTMLSpanElement;

  private skill1Btn: HTMLButtonElement;
  private skill1IconEl: HTMLSpanElement;
  private skill1LabelEl: HTMLSpanElement;
  private skill1CdEl: HTMLSpanElement;

  private skill2Btn: HTMLButtonElement;
  private skill2IconEl: HTMLSpanElement;
  private skill2LabelEl: HTMLSpanElement;
  private skill2CdEl: HTMLSpanElement;

  private igniteBtn: HTMLButtonElement;
  private igniteSubEl: HTMLSpanElement;

  private hpBtn: HTMLButtonElement;
  private hpCountEl: HTMLSpanElement;

  private mpBtn: HTMLButtonElement;
  private mpCountEl: HTMLSpanElement;

  private interactBtn: HTMLButtonElement;
  private interactLabelEl: HTMLSpanElement;

  private cleanupFns: Array<() => void> = [];
  private isModalPaused = false;
  private isInGame = false;

  constructor(callbacks: TouchControlCallbacks) {
    ensureMobileViewportMeta();
    this.callbacks = callbacks;
    this.enabled = detectDefaultTouchDevice();

    // Remove any stale root from HMR reload
    document.querySelectorAll('.touch-controls-root').forEach((el) => el.remove());

    const host = document.querySelector('.app') || document.body;

    this.rootEl = document.createElement('div');
    this.rootEl.className = 'touch-controls-root hidden';

    // Mode toggle button (accessible on both mobile & desktop for instant testing)
    this.toggleBtn = document.createElement('button');
    this.toggleBtn.type = 'button';
    this.toggleBtn.className = 'touch-mode-toggle';
    this.toggleBtn.title = 'Toggle Mobile Touch Gamepad';
    this.bindTap(this.toggleBtn, () => {
      soundFX.unlock();
      this.setEnabled(!this.enabled, true);
    });
    this.rootEl.appendChild(this.toggleBtn);

    // Main touch deck container
    this.deckWrap = document.createElement('div');
    this.deckWrap.className = 'touch-deck-wrap';
    this.rootEl.appendChild(this.deckWrap);

    // Top mobile quick-menu pills (Inventory / Character / Skill Tree / Pause)
    const quickMenu = document.createElement('div');
    quickMenu.className = 'touch-quick-menu';
    const menuItems: Array<{ icon: string; label: string; key: string }> = [
      { icon: '🎒', label: 'Bag', key: 'i' },
      { icon: '📊', label: 'Hero', key: 'c' },
      { icon: '🌿', label: 'Skills', key: 't' },
      { icon: '⏸', label: 'Menu', key: 'Escape' },
    ];
    for (const item of menuItems) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'touch-quick-btn';
      btn.innerHTML = `<span class="tq-ico">${item.icon}</span><span class="tq-lbl">${item.label}</span>`;
      this.bindTap(btn, () => {
        window.dispatchEvent(new KeyboardEvent('keydown', { key: item.key, bubbles: true }));
      });
      quickMenu.appendChild(btn);
    }
    this.deckWrap.appendChild(quickMenu);

    // Left thumb virtual analog joystick
    this.joyZone = document.createElement('div');
    this.joyZone.className = 'touch-joy-zone';
    this.joyBase = document.createElement('div');
    this.joyBase.className = 'touch-joy-base';
    this.joyBase.innerHTML = `
      <span class="joy-dir joy-n">▲</span>
      <span class="joy-dir joy-s">▼</span>
      <span class="joy-dir joy-w">◄</span>
      <span class="joy-dir joy-e">►</span>
    `;
    this.joyKnob = document.createElement('div');
    this.joyKnob.className = 'touch-joy-knob';
    this.joyBase.appendChild(this.joyKnob);
    this.joyZone.appendChild(this.joyBase);
    this.deckWrap.appendChild(this.joyZone);

    this.setupJoystickEvents();

    // Right thumb ergonomic action cluster
    const rightCluster = document.createElement('div');
    rightCluster.className = 'touch-action-cluster';

    // Context interact floating prompt above cluster
    this.interactBtn = document.createElement('button');
    this.interactBtn.type = 'button';
    this.interactBtn.className = 'touch-interact-btn hidden';
    this.interactLabelEl = document.createElement('span');
    this.interactLabelEl.textContent = 'Interact';
    const interactIcon = document.createElement('span');
    interactIcon.className = 'ti-ico';
    interactIcon.textContent = '✋';
    this.interactBtn.appendChild(interactIcon);
    this.interactBtn.appendChild(this.interactLabelEl);
    this.bindTap(this.interactBtn, () => this.callbacks.onInteract());
    rightCluster.appendChild(this.interactBtn);

    // Utility row: HP Pot, MP Pot, Ash Ignite
    const utilRow = document.createElement('div');
    utilRow.className = 'touch-util-row';

    const hpBuilt = this.createUtilPill('❤️', 'HP', 'touch-pill-hp');
    this.hpBtn = hpBuilt.btn;
    this.hpCountEl = hpBuilt.sub;
    this.bindTap(this.hpBtn, () => this.callbacks.onPotion('health'));

    const mpBuilt = this.createUtilPill('💧', 'MP', 'touch-pill-mp');
    this.mpBtn = mpBuilt.btn;
    this.mpCountEl = mpBuilt.sub;
    this.bindTap(this.mpBtn, () => this.callbacks.onPotion('mana'));

    const ignBuilt = this.createUtilPill('🔥', '0%', 'touch-pill-ignite');
    this.igniteBtn = ignBuilt.btn;
    this.igniteSubEl = ignBuilt.sub;
    this.bindTap(this.igniteBtn, () => this.callbacks.onIgnite());

    utilRow.appendChild(this.hpBtn);
    utilRow.appendChild(this.mpBtn);
    utilRow.appendChild(this.igniteBtn);
    rightCluster.appendChild(utilRow);

    // Arc container for primary Attack + Dash + Skill 1 + Skill 2
    const arcPad = document.createElement('div');
    arcPad.className = 'touch-arc-pad';

    // Dash button (left position in arc)
    const dashBuilt = this.createActionCircle('💨', 'Dash', 'touch-btn-dash');
    this.dashBtn = dashBuilt.btn;
    this.dashCdEl = dashBuilt.cd;
    this.bindTap(this.dashBtn, () => this.callbacks.onDash());

    // Skill 1 button (diagonal upper-left in arc)
    const s1Built = this.createActionCircle('🪓', 'Skill 1', 'touch-btn-skill1');
    this.skill1Btn = s1Built.btn;
    this.skill1IconEl = s1Built.icon;
    this.skill1LabelEl = s1Built.label;
    this.skill1CdEl = s1Built.cd;
    this.bindTap(this.skill1Btn, () => this.callbacks.onSkill(1));

    // Skill 2 button (top-right in arc)
    const s2Built = this.createActionCircle('🛡️', 'Skill 2', 'touch-btn-skill2');
    this.skill2Btn = s2Built.btn;
    this.skill2IconEl = s2Built.icon;
    this.skill2LabelEl = s2Built.label;
    this.skill2CdEl = s2Built.cd;
    this.bindTap(this.skill2Btn, () => this.callbacks.onSkill(2));

    // Primary Hold-to-Attack button (anchor bottom-right)
    const atkBuilt = this.createActionCircle('⚔️', 'ATK', 'touch-btn-attack');
    this.atkBtn = atkBuilt.btn;
    this.atkIconEl = atkBuilt.icon;
    this.atkLabelEl = atkBuilt.label;
    this.atkCdEl = atkBuilt.cd;
    this.setupAttackHoldEvents();

    arcPad.appendChild(this.dashBtn);
    arcPad.appendChild(this.skill1Btn);
    arcPad.appendChild(this.skill2Btn);
    arcPad.appendChild(this.atkBtn);
    rightCluster.appendChild(arcPad);

    this.deckWrap.appendChild(rightCluster);
    host.appendChild(this.rootEl);

    const onBlur = () => this.resetActivePointers();
    window.addEventListener('blur', onBlur);
    this.cleanupFns.push(() => window.removeEventListener('blur', onBlur));

    this.syncVisibility();
  }

  public get isMoving(): boolean {
    return Math.hypot(this.moveX, this.moveY) > 0.01;
  }

  public setEnabled(next: boolean, persist = false): void {
    this.enabled = next;
    if (!next) {
      this.resetActivePointers();
    }
    if (persist) {
      try {
        localStorage.setItem(STORAGE_KEY, next ? '1' : '0');
      } catch {
        // ignore storage errors
      }
    }
    this.syncVisibility();
  }

  public updateHud(snap: TouchHudSnapshot): void {
    let visChanged = false;
    if (snap.inGame !== this.isInGame) {
      this.isInGame = snap.inGame;
      if (!this.isInGame) this.resetActivePointers();
      visChanged = true;
    }
    if (snap.isPaused !== this.isModalPaused) {
      this.isModalPaused = snap.isPaused;
      if (this.isModalPaused) this.resetActivePointers();
      visChanged = true;
    }
    if (visChanged) {
      this.syncVisibility();
    }

    if (!this.isInGame || !this.enabled) return;

    // Update primary weapon icon & label
    const wType = resolveWeaponType(snap.weapon);
    const atkIcon = wType === 'magic' ? '🔮' : wType === 'bow' ? '🏹' : wType === 'unarmed' ? '👊' : '⚔️';
    const atkName = wType === 'magic' ? 'Bolt' : wType === 'bow' ? 'Shot' : wType === 'unarmed' ? 'Fist' : 'Slash';
    if (this.atkIconEl.textContent !== atkIcon) this.atkIconEl.textContent = atkIcon;
    if (this.atkLabelEl.textContent !== atkName) this.atkLabelEl.textContent = atkName;
    this.updateCooldownBadge(this.atkCdEl, this.atkBtn, 0, true);

    // Update Skill 1 & Skill 2
    this.syncSkillButton(
      snap.skill1,
      this.skill1Btn,
      this.skill1IconEl,
      this.skill1LabelEl,
      this.skill1CdEl,
      snap.cooldowns[snap.skill1] ?? 0,
      snap.mana,
      snap.manaCostReduction,
    );
    this.syncSkillButton(
      snap.skill2,
      this.skill2Btn,
      this.skill2IconEl,
      this.skill2LabelEl,
      this.skill2CdEl,
      snap.cooldowns[snap.skill2] ?? 0,
      snap.mana,
      snap.manaCostReduction,
    );

    // Dash cooldown
    this.updateCooldownBadge(this.dashCdEl, this.dashBtn, snap.dashCooldown, true);

    // Potions
    this.hpCountEl.textContent = `x${snap.healthPotions}`;
    this.hpBtn.classList.toggle('depleted', snap.healthPotions <= 0);
    this.mpCountEl.textContent = `x${snap.manaPotions}`;
    this.mpBtn.classList.toggle('depleted', snap.manaPotions <= 0);

    // Ash Ignite state
    const pct = Math.floor(Math.max(0, Math.min(100, snap.ashGauge)));
    this.igniteSubEl.textContent = snap.ashBurnActive ? 'BURN!' : pct >= 100 ? 'READY' : `${pct}%`;
    this.igniteBtn.classList.toggle('ready', !snap.ashBurnActive && pct >= 100);
    this.igniteBtn.classList.toggle('active', snap.ashBurnActive);

    // Context interact button
    if (snap.interactPrompt) {
      const cleanLabel = snap.interactPrompt.replace(/^\[F\]\s*/i, '');
      this.interactLabelEl.textContent = cleanLabel;
      this.interactBtn.classList.remove('hidden');
    } else {
      this.interactBtn.classList.add('hidden');
    }
  }

  public destroy(): void {
    this.resetActivePointers();
    for (const fn of this.cleanupFns) fn();
    this.cleanupFns = [];
    document.body.classList.remove('touch-controls-active');
    this.rootEl.remove();
  }

  private syncSkillButton(
    skillId: SkillId,
    btn: HTMLButtonElement,
    iconEl: HTMLSpanElement,
    labelEl: HTMLSpanElement,
    cdEl: HTMLSpanElement,
    cdRemaining: number,
    currentMana: number,
    manaCostReduction: number,
  ): void {
    const def = SKILLS[skillId];
    const ico = SKILL_ICONS[skillId] || '✨';
    const lbl = SKILL_SHORT[skillId] || skillId;
    if (iconEl.textContent !== ico) iconEl.textContent = ico;
    if (labelEl.textContent !== lbl) labelEl.textContent = lbl;

    const cost = def ? def.manaCost * (1 - manaCostReduction / 100) : 0;
    const enoughMana = currentMana >= cost;
    this.updateCooldownBadge(cdEl, btn, cdRemaining, enoughMana);
  }

  private updateCooldownBadge(
    cdEl: HTMLSpanElement,
    btn: HTMLButtonElement,
    cdRemaining: number,
    enoughResource: boolean,
  ): void {
    if (cdRemaining > 0.05) {
      cdEl.textContent = cdRemaining.toFixed(1);
      cdEl.classList.add('visible');
      btn.classList.add('on-cd');
    } else {
      cdEl.textContent = '';
      cdEl.classList.remove('visible');
      btn.classList.remove('on-cd');
    }
    btn.classList.toggle('no-mana', cdRemaining <= 0.05 && !enoughResource);
  }

  private syncVisibility(): void {
    this.rootEl.classList.toggle('hidden', !this.isInGame);
    this.toggleBtn.textContent = this.enabled ? '📱 Touch: ON' : '📱 Touch';
    this.toggleBtn.classList.toggle('active', this.enabled);
    const showDeck = this.isInGame && this.enabled && !this.isModalPaused;
    this.deckWrap.classList.toggle('hidden', !showDeck);
    document.body.classList.toggle('touch-controls-active', this.isInGame && this.enabled);
  }

  private resetActivePointers(): void {
    this.joyPointerId = null;
    this.moveX = 0;
    this.moveY = 0;
    this.joyKnob.style.transform = 'translate3d(0px, 0px, 0px)';
    this.joyBase.classList.remove('active');
    this.atkPointerId = null;
    this.attackHeld = false;
    this.atkBtn?.classList.remove('pressed');
  }

  private createUtilPill(
    icon: string,
    sub: string,
    extraClass: string,
  ): { btn: HTMLButtonElement; sub: HTMLSpanElement } {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `touch-util-pill ${extraClass}`;
    const icoEl = document.createElement('span');
    icoEl.className = 'tup-ico';
    icoEl.textContent = icon;
    const subEl = document.createElement('span');
    subEl.className = 'tup-sub';
    subEl.textContent = sub;
    btn.appendChild(icoEl);
    btn.appendChild(subEl);
    return { btn, sub: subEl };
  }

  private createActionCircle(
    icon: string,
    label: string,
    extraClass: string,
  ): {
    btn: HTMLButtonElement;
    icon: HTMLSpanElement;
    label: HTMLSpanElement;
    cd: HTMLSpanElement;
  } {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `touch-circle-btn ${extraClass}`;

    const iconEl = document.createElement('span');
    iconEl.className = 'tcb-ico';
    iconEl.textContent = icon;

    const labelEl = document.createElement('span');
    labelEl.className = 'tcb-lbl';
    labelEl.textContent = label;

    const cdEl = document.createElement('span');
    cdEl.className = 'tcb-cd';

    btn.appendChild(iconEl);
    btn.appendChild(labelEl);
    btn.appendChild(cdEl);

    return { btn, icon: iconEl, label: labelEl, cd: cdEl };
  }

  private bindTap(el: HTMLElement, action: () => void): void {
    const onDown = (e: PointerEvent) => {
      e.preventDefault();
      e.stopPropagation();
      soundFX.unlock();
      this.lastTouchTime = performance.now();
      el.classList.add('pressed');
      action();
    };
    const onUp = (e: PointerEvent) => {
      e.stopPropagation();
      el.classList.remove('pressed');
    };
    el.addEventListener('pointerdown', onDown);
    el.addEventListener('pointerup', onUp);
    el.addEventListener('pointercancel', onUp);
    el.addEventListener('pointerleave', onUp);
    this.cleanupFns.push(() => {
      el.removeEventListener('pointerdown', onDown);
      el.removeEventListener('pointerup', onUp);
      el.removeEventListener('pointercancel', onUp);
      el.removeEventListener('pointerleave', onUp);
    });
  }

  private setupJoystickEvents(): void {
    const updateStick = (clientX: number, clientY: number) => {
      const dx = clientX - this.joyOriginX;
      const dy = clientY - this.joyOriginY;
      const dist = Math.hypot(dx, dy);
      const clampedDist = Math.min(dist, this.joyMaxRadius);
      const ux = dist > 0.001 ? dx / dist : 0;
      const uy = dist > 0.001 ? dy / dist : 0;

      const knobX = ux * clampedDist;
      const knobY = uy * clampedDist;
      this.joyKnob.style.transform = `translate3d(${knobX.toFixed(1)}px, ${knobY.toFixed(1)}px, 0px)`;

      if (dist <= this.joyDeadzone) {
        this.moveX = 0;
        this.moveY = 0;
      } else {
        const mag = Math.min(1, (dist - this.joyDeadzone) / (this.joyMaxRadius - this.joyDeadzone));
        this.moveX = ux * mag;
        this.moveY = uy * mag;
      }
    };

    const onDown = (e: PointerEvent) => {
      if (this.joyPointerId !== null) return;
      e.preventDefault();
      e.stopPropagation();
      soundFX.unlock();
      this.lastTouchTime = performance.now();
      this.joyPointerId = e.pointerId;
      try {
        this.joyZone.setPointerCapture(e.pointerId);
      } catch {
        // ignore capture errors on synthetic events
      }
      const rect = this.joyBase.getBoundingClientRect();
      this.joyOriginX = rect.left + rect.width / 2;
      this.joyOriginY = rect.top + rect.height / 2;
      this.joyBase.classList.add('active');
      updateStick(e.clientX, e.clientY);
    };

    const onMove = (e: PointerEvent) => {
      if (e.pointerId !== this.joyPointerId) return;
      e.preventDefault();
      e.stopPropagation();
      this.lastTouchTime = performance.now();
      updateStick(e.clientX, e.clientY);
    };

    const onEnd = (e: PointerEvent) => {
      if (e.pointerId !== this.joyPointerId) return;
      e.stopPropagation();
      this.joyPointerId = null;
      this.moveX = 0;
      this.moveY = 0;
      this.joyKnob.style.transform = 'translate3d(0px, 0px, 0px)';
      this.joyBase.classList.remove('active');
    };

    this.joyZone.addEventListener('pointerdown', onDown);
    this.joyZone.addEventListener('pointermove', onMove);
    this.joyZone.addEventListener('pointerup', onEnd);
    this.joyZone.addEventListener('pointercancel', onEnd);
    this.joyZone.addEventListener('lostpointercapture', onEnd);

    this.cleanupFns.push(() => {
      this.joyZone.removeEventListener('pointerdown', onDown);
      this.joyZone.removeEventListener('pointermove', onMove);
      this.joyZone.removeEventListener('pointerup', onEnd);
      this.joyZone.removeEventListener('pointercancel', onEnd);
      this.joyZone.removeEventListener('lostpointercapture', onEnd);
    });
  }

  private setupAttackHoldEvents(): void {
    const onDown = (e: PointerEvent) => {
      e.preventDefault();
      e.stopPropagation();
      soundFX.unlock();
      this.lastTouchTime = performance.now();
      this.atkPointerId = e.pointerId;
      this.attackHeld = true;
      this.atkBtn.classList.add('pressed');
      try {
        this.atkBtn.setPointerCapture(e.pointerId);
      } catch {
        // ignore capture errors on synthetic events
      }
      this.callbacks.onAttackTap();
    };

    const onEnd = (e: PointerEvent) => {
      if (this.atkPointerId !== null && e.pointerId !== this.atkPointerId) return;
      e.stopPropagation();
      this.atkPointerId = null;
      this.attackHeld = false;
      this.atkBtn.classList.remove('pressed');
    };

    this.atkBtn.addEventListener('pointerdown', onDown);
    this.atkBtn.addEventListener('pointerup', onEnd);
    this.atkBtn.addEventListener('pointercancel', onEnd);
    this.atkBtn.addEventListener('lostpointercapture', onEnd);

    this.cleanupFns.push(() => {
      this.atkBtn.removeEventListener('pointerdown', onDown);
      this.atkBtn.removeEventListener('pointerup', onEnd);
      this.atkBtn.removeEventListener('pointercancel', onEnd);
      this.atkBtn.removeEventListener('lostpointercapture', onEnd);
    });
  }
}

interface GameSceneRuntime extends Phaser.Scene {
  player?: Phaser.GameObjects.Sprite & {
    health?: number;
    mana?: number;
    moveSpeed?: number;
    invuln?: number;
  };
  pointer?: Phaser.Input.Pointer & {
    __touchPatched?: boolean;
    __origRightDown?: () => boolean;
    __origLeftDown?: () => boolean;
  };
  enemies?: Array<{ x: number; y: number; health: number; isBoss?: boolean }>;
  playerDir?: { x: number; y: number };
  dashDir?: { x: number; y: number };
  dashTimer?: number;
  attackCooldown?: number;
  skillCooldowns?: Record<string, number>;
  isPaused?: boolean;
  respawnFreezeTimer?: number;
  playerState?: string;
}

export function installTouchControls(game: Phaser.Game, store: Store<SaveData>): TouchControls {
  let latestSave: SaveData = store.get();
  let liveCooldowns: Record<string, number> = {};
  let liveAshGauge = 0;
  let liveAshBurnActive = false;
  let liveInteractPrompt: string | null = null;
  let modalPaused = false;
  let universalDashCd = 0;
  let lastStickDir = { x: 1, y: 0 };
  let savedMoveSpeed: number | null = null;
  let drivingStickThisStep = false;

  const getActiveGameScene = (): GameSceneRuntime | null => {
    try {
      if (!game.scene.isActive('Game')) return null;
      const sc = game.scene.getScene('Game') as GameSceneRuntime;
      return sc && sc.player ? sc : null;
    } catch {
      return null;
    }
  };

  const canSceneAct = (sc: GameSceneRuntime | null): sc is GameSceneRuntime => {
    if (!sc || !sc.player) return false;
    return !sc.isPaused && (sc.respawnFreezeTimer ?? 0) <= 0 && sc.playerState !== 'dead';
  };

  const aimScenePointer = (sc: GameSceneRuntime, mode: 'combat' | 'dash'): { x: number; y: number } => {
    const p = sc.player!;
    const ptr = sc.pointer;

    if (touch.isMoving) {
      const m = Math.hypot(touch.moveX, touch.moveY) || 1;
      lastStickDir = { x: touch.moveX / m, y: touch.moveY / m };
    } else if (sc.playerDir && (sc.playerDir.x !== 0 || sc.playerDir.y !== 0)) {
      lastStickDir = { x: sc.playerDir.x, y: sc.playerDir.y };
    }

    if (mode === 'dash') {
      if (ptr) {
        ptr.worldX = p.x + lastStickDir.x * 160;
        ptr.worldY = p.y + lastStickDir.y * 160;
      }
      return lastStickDir;
    }

    // Smart auto-target: lock onto nearest living enemy within 440px (slight forward bias)
    let bestEnemy: { x: number; y: number } | null = null;
    let bestScore = Infinity;
    const enemies = sc.enemies || [];
    for (const e of enemies) {
      if (e.health <= 0) continue;
      const dx = e.x - p.x;
      const dy = e.y - p.y;
      const dist = Math.hypot(dx, dy);
      if (dist > 440) continue;
      const dot = dist > 1 ? (dx / dist) * lastStickDir.x + (dy / dist) * lastStickDir.y : 1;
      const score = dist - dot * 45;
      if (score < bestScore) {
        bestScore = score;
        bestEnemy = e;
      }
    }

    if (bestEnemy) {
      if (ptr) {
        ptr.worldX = bestEnemy.x;
        ptr.worldY = bestEnemy.y;
      }
      // Subtle lock-on ring feedback under targeted enemy
      const ring = sc.add
        .circle(bestEnemy.x, bestEnemy.y + 18, 22, 0xffd26a, 0)
        .setStrokeStyle(2, 0xffd26a, 0.72)
        .setBlendMode(Phaser.BlendModes.ADD)
        .setDepth(17);
      sc.tweens.add({
        targets: ring,
        scale: 1.22,
        alpha: 0,
        duration: 180,
        onComplete: () => ring.destroy(),
      });
      const dx = bestEnemy.x - p.x;
      const dy = bestEnemy.y - p.y;
      const l = Math.hypot(dx, dy) || 1;
      return { x: dx / l, y: dy / l };
    }

    if (ptr) {
      ptr.worldX = p.x + lastStickDir.x * 160;
      ptr.worldY = p.y + lastStickDir.y * 160;
    }
    return lastStickDir;
  };

  const touch = new TouchControls({
    onAttackTap: () => {
      const sc = getActiveGameScene();
      if (!canSceneAct(sc)) return;
      aimScenePointer(sc, 'combat');
      gameEvents.emit('cast-skill', 0);
    },
    onSkill: (slotIndex: 1 | 2) => {
      const sc = getActiveGameScene();
      if (!canSceneAct(sc)) return;
      const clsId = (latestSave.classId || 'vanguard') as ClassId;
      const skillId = CLASSES[clsId]?.skills[slotIndex] || 'basic_attack';
      aimScenePointer(sc, skillId === 'evade' ? 'dash' : 'combat');
      gameEvents.emit('cast-skill', slotIndex);
    },
    onDash: () => {
      const sc = getActiveGameScene();
      if (!canSceneAct(sc)) return;
      const clsId = (latestSave.classId || 'vanguard') as ClassId;
      if (clsId === 'ranger') {
        aimScenePointer(sc, 'dash');
        gameEvents.emit('cast-skill', 2);
        return;
      }
      if (universalDashCd > 0) return;
      const dir = aimScenePointer(sc, 'dash');
      universalDashCd = 2.2;
      const p = sc.player!;
      p.invuln = Math.max(p.invuln || 0, 0.45);
      sc.dashDir = { x: dir.x, y: dir.y };
      sc.dashTimer = 0.2;
      soundFX.playEvade();
      const burst = sc.add
        .circle(p.x, p.y, 16, 0x88ccff, 0.48)
        .setDepth(45)
        .setBlendMode(Phaser.BlendModes.ADD);
      sc.tweens.add({
        targets: burst,
        scale: 1.7,
        alpha: 0,
        duration: 200,
        onComplete: () => burst.destroy(),
      });
    },
    onIgnite: () => {
      gameEvents.emit('ignite-ash');
    },
    onPotion: (kind) => {
      gameEvents.emit('use-potion', kind);
    },
    onInteract: () => {
      gameEvents.emit('interact');
    },
  });

  const unsubStore = store.subscribe((s) => {
    latestSave = s;
  });

  const offHudLive = gameEvents.on('hud-live', (payload: {
    cooldowns?: Record<string, number>;
    ashGauge?: number;
    ashBurnActive?: boolean;
    interactPrompt?: string | null;
  }) => {
    if (payload?.cooldowns) liveCooldowns = payload.cooldowns;
    if (typeof payload?.ashGauge === 'number') liveAshGauge = payload.ashGauge;
    if (typeof payload?.ashBurnActive === 'boolean') liveAshBurnActive = payload.ashBurnActive;
    liveInteractPrompt = payload?.interactPrompt ?? null;
  });

  const offPanelState = gameEvents.on('panel-state', (paused: boolean) => {
    modalPaused = Boolean(paused);
  });

  const ensurePointerPatched = (sc: GameSceneRuntime) => {
    const ptr = sc.pointer;
    if (!ptr || ptr.__touchPatched) return;
    ptr.__touchPatched = true;
    ptr.__origRightDown = ptr.rightButtonDown.bind(ptr);
    ptr.__origLeftDown = ptr.leftButtonDown.bind(ptr);
    ptr.rightButtonDown = () => {
      if (drivingStickThisStep) return true;
      return ptr.__origRightDown ? ptr.__origRightDown() : false;
    };
    ptr.leftButtonDown = () => {
      if (touch.enabled && ptr.wasTouch) return false;
      return ptr.__origLeftDown ? ptr.__origLeftDown() : false;
    };
  };

  const onPreStep = (_time: number, delta: number) => {
    const dtSec = Math.min((delta || 16) / 1000, 0.05);
    if (universalDashCd > 0) {
      universalDashCd = Math.max(0, universalDashCd - dtSec);
    }

    const sc = getActiveGameScene();
    const inGame = Boolean(sc);
    drivingStickThisStep = false;
    savedMoveSpeed = null;

    if (sc) {
      ensurePointerPatched(sc);

      // Analog 360-degree joystick locomotion
      if (touch.enabled && touch.isMoving && canSceneAct(sc)) {
        const mag = Math.min(1, Math.hypot(touch.moveX, touch.moveY));
        if (mag > 0.01 && sc.pointer && sc.player) {
          const ux = touch.moveX / mag;
          const uy = touch.moveY / mag;
          lastStickDir = { x: ux, y: uy };
          sc.pointer.worldX = sc.player.x + ux * 140;
          sc.pointer.worldY = sc.player.y + uy * 140;
          savedMoveSpeed = sc.player.moveSpeed ?? 220;
          sc.player.moveSpeed = savedMoveSpeed * (0.38 + 0.62 * mag);
          drivingStickThisStep = true;
        }
      }

      // Hold-to-attack continuous firing with auto-aim
      if (touch.enabled && touch.attackHeld && canSceneAct(sc) && (sc.attackCooldown ?? 0) <= 0) {
        aimScenePointer(sc, 'combat');
        gameEvents.emit('cast-skill', 0);
      }
    }

    const clsId = (latestSave.classId || 'vanguard') as ClassId;
    const cls = CLASSES[clsId] || CLASSES.vanguard;
    const s1 = cls.skills[1] || 'cleave';
    const s2 = cls.skills[2] || 'shield_bash';
    const derived = deriveStats(latestSave);
    const dashCd = clsId === 'ranger' ? (sc?.skillCooldowns?.evade ?? liveCooldowns.evade ?? 0) : universalDashCd;

    touch.updateHud({
      classId: clsId,
      weapon: latestSave.equipped?.weapon,
      skill1: s1,
      skill2: s2,
      cooldowns: sc?.skillCooldowns ?? liveCooldowns,
      dashCooldown: dashCd,
      mana: sc?.player?.mana ?? latestSave.mana ?? derived.maxMana,
      manaCostReduction: derived.manaCostReduction,
      healthPotions: latestSave.healthPotions ?? 0,
      manaPotions: latestSave.manaPotions ?? 0,
      ashGauge: liveAshGauge,
      ashBurnActive: liveAshBurnActive,
      interactPrompt: liveInteractPrompt,
      isPaused: Boolean(sc?.isPaused || modalPaused),
      inGame,
    });
  };

  const onPostStep = () => {
    if (drivingStickThisStep) {
      const sc = getActiveGameScene();
      if (sc?.player && savedMoveSpeed !== null) {
        sc.player.moveSpeed = savedMoveSpeed;
      }
      drivingStickThisStep = false;
      savedMoveSpeed = null;
    }
  };

  game.events.on(Phaser.Core.Events.PRE_STEP, onPreStep);
  game.events.on(Phaser.Core.Events.POST_STEP, onPostStep);

  game.events.once(Phaser.Core.Events.DESTROY, () => {
    game.events.off(Phaser.Core.Events.PRE_STEP, onPreStep);
    game.events.off(Phaser.Core.Events.POST_STEP, onPostStep);
    unsubStore();
    offHudLive();
    offPanelState();
    touch.destroy();
  });

  return touch;
}
