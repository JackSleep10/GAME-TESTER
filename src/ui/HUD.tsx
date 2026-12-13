import React, { useEffect, useRef, useState } from 'react';
import { SaveData } from '../game/save';
import { Store } from '../game/store';
import { CLASSES, SKILLS } from '../game/classes';
import { gameEvents } from '../game/events';
import { totalXpToReach } from '../game/stats';
import { GAME_DATA } from '../game/dataLoader';
import { soundFX } from '../game/audio';
import { resolveWeaponType } from '../game/items';
import type { ClassId, SkillId } from '../game/types';

const AREA_META: Record<string, { stage: number; name: string }> = {
  ashen_outskirts: { stage: 1, name: 'Ashen Outskirts' },
  forgotten_crypt: { stage: 2, name: 'Forgotten Crypt' },
  corrupted_rift: { stage: 3, name: 'Corrupted Rift' },
  fallen_sanctum: { stage: 4, name: 'Fallen Sanctum' },
  bonfire_hub: { stage: 0, name: 'Bonfire Sanctuary' },
};

const skillIconMap: Record<SkillId, string> = {
  basic_attack: 'skill_basic.png',
  cleave: 'skill_cleave.png',
  shield_bash: 'skill_shield.png',
  fireball: 'skill_fireball.png',
  frost_nova: 'skill_frost.png',
  arcane_bolt: 'skill_basic.png',
  rapid_shot: 'skill_rapid.png',
  evade: 'skill_evade.png',
};

const getSkillIcon = (skillId: SkillId): string => skillIconMap[skillId] || 'skill_basic.png';

interface MinimapData {
  areaId: string;
  player: { x: number; y: number; dirX: number; dirY: number };
  walls: { x: number; y: number; w: number; h: number }[];
  enemies: { x: number; y: number; isBoss: boolean; isElite: boolean }[];
  exitZone: { x: number; y: number; w: number; h: number } | null;
  interactables?: { x: number; y: number; kind: string }[];
}

interface LogEntry {
  id: number;
  text: string;
  type: 'loot' | 'combat' | 'system';
}

export function HUD({
  save,
  stats,
  store: _store,
  togglePanel,
  activePanel,
}: {
  save: SaveData;
  stats: any;
  store: Store<SaveData>;
  togglePanel: (p: number) => void;
  activePanel: number;
}) {
  const minimapRef = useRef<HTMLCanvasElement | null>(null);
  const [cooldowns, setCooldowns] = useState<Record<string, number>>({});
  const [shieldActive, setShieldActive] = useState(false);
  const [enemyCount, setEnemyCount] = useState(0);
  const [interactPrompt, setInteractPrompt] = useState<string | null>(null);
  const [ashGauge, setAshGauge] = useState(0);
  const [ashBurnActive, setAshBurnActive] = useState(false);
  const [ashBurnTimer, setAshBurnTimer] = useState(0);
  const [boss, setBoss] = useState<{ name: string; hp: number; maxHp: number } | null>(null);
  const [playerHurt, setPlayerHurt] = useState(false);
  const [muted, setMuted] = useState(() => soundFX.isMuted());
  const [combo, setCombo] = useState(0);

  const clsId = (save.classId as ClassId) || 'vanguard';
  const areaMeta = AREA_META[save.currentArea] || { stage: 1, name: save.currentArea };
  const focusCanvas = () => { (document.querySelector('.game-container canvas') as HTMLElement | null)?.focus(); };
  const [logs, setLogs] = useState<LogEntry[]>(() => [
    { id: 1, text: `Entered ${areaMeta.name}`, type: 'system' },
  ]);

  useEffect(() => {
    const offMinimap = gameEvents.on('minimap', (data: MinimapData) => {
      const canvas = minimapRef.current;
      if (!canvas || !data) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const size = canvas.width;
      const scale = size / 2400;

      ctx.clearRect(0, 0, size, size);
      ctx.fillStyle = '#141019';
      ctx.fillRect(0, 0, size, size);

      // Faint grid
      ctx.strokeStyle = 'rgba(255,255,255,0.04)';
      ctx.lineWidth = 1;
      for (let g = 34; g < size; g += 34) {
        ctx.beginPath();
        ctx.moveTo(g, 0);
        ctx.lineTo(g, size);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(0, g);
        ctx.lineTo(size, g);
        ctx.stroke();
      }

      // Walls
      ctx.fillStyle = '#4e454e';
      for (const w of data.walls) {
        ctx.fillRect(w.x * scale, w.y * scale, Math.max(1, w.w * scale), Math.max(1, w.h * scale));
      }

      // Exit portal
      if (data.exitZone) {
        const ex = (data.exitZone.x + data.exitZone.w / 2) * scale;
        const ey = (data.exitZone.y + data.exitZone.h / 2) * scale;
        ctx.fillStyle = '#d97aff';
        ctx.beginPath();
        ctx.arc(ex, ey, 5.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#ffd019';
        ctx.lineWidth = 2;
        ctx.stroke();
      }

      // Interactables
      for (const it of data.interactables || []) {
        const ix = it.x * scale;
        const iy = it.y * scale;
        ctx.beginPath();
        if (it.kind === 'bonfire') {
          ctx.fillStyle = '#ff7b1a';
          ctx.arc(ix, iy, 4, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = '#ffd26a';
          ctx.lineWidth = 1.5;
          ctx.stroke();
        } else if (it.kind === 'shrine') {
          ctx.fillStyle = '#ff3b6b';
          ctx.arc(ix, iy, 3.8, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 1;
          ctx.stroke();
        } else {
          ctx.fillStyle = '#6ae3ff';
          ctx.arc(ix, iy, 3, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Enemies
      for (const e of data.enemies) {
        ctx.fillStyle = e.isBoss ? '#ff2e4c' : e.isElite ? '#ffd700' : '#e84848';
        ctx.beginPath();
        ctx.arc(e.x * scale, e.y * scale, e.isBoss ? 4.5 : e.isElite ? 3 : 2.2, 0, Math.PI * 2);
        ctx.fill();
        if (e.isBoss) {
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 1;
          ctx.stroke();
        }
      }

      // Player dot + direction
      const px = data.player.x * scale;
      const py = data.player.y * scale;
      ctx.strokeStyle = '#7fd98f';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.lineTo(px + data.player.dirX * 7, py + data.player.dirY * 7);
      ctx.stroke();

      ctx.fillStyle = '#7fd98f';
      ctx.beginPath();
      ctx.arc(px, py, 3.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1;
      ctx.stroke();
    });

    const offLive = gameEvents.on(
      'hud-live',
      (data: { cooldowns: Record<string, number>; shieldActive: boolean; enemyCount: number; ashGauge?: number; ashBurnActive?: boolean; ashBurnTimer?: number; interactPrompt?: string | null; boss?: { name: string; hp: number; maxHp: number } | null; playerHurt?: boolean; combo?: number }) => {
        if (!data) return;
        setCooldowns(data.cooldowns || {});
        setShieldActive(!!data.shieldActive);
        setEnemyCount(data.enemyCount ?? 0);
        setAshGauge(data.ashGauge ?? 0);
        setAshBurnActive(!!data.ashBurnActive);
        setAshBurnTimer(data.ashBurnTimer ?? 0);
        setInteractPrompt(data.interactPrompt ?? null);
        setBoss(data.boss ?? null);
        setPlayerHurt(!!data.playerHurt);
        setCombo(data.combo ?? 0);
      },
    );

    const offLog = gameEvents.on(
      'combat-log',
      (entry: { text: string; type: 'loot' | 'combat' | 'system' }) => {
        if (!entry?.text) return;
        setLogs((prev) => {
          if (prev[prev.length - 1]?.text === entry.text) return prev;
          const next = [...prev, { id: Date.now() + Math.random(), text: entry.text, type: entry.type || 'system' }];
          return next.slice(-5);
        });
      },
    );

    return () => {
      offMinimap();
      offLive();
      offLog();
    };
  }, []);

  const currentHealth = save.health ?? stats.maxHealth;
  const currentMana = save.mana ?? stats.maxMana;
  const hpPct = Math.max(0, Math.min(100, (currentHealth / Math.max(1, stats.maxHealth)) * 100));
  const mpPct = Math.max(0, Math.min(100, (currentMana / Math.max(1, stats.maxMana)) * 100));
  const curLvlXp = totalXpToReach(save.level);
  const nextLvlXp = totalXpToReach(save.level + 1);
  const xpPct = Math.max(0, Math.min(100, ((save.xp - curLvlXp) / Math.max(1, nextLvlXp - curLvlXp)) * 100));
  const lowHp = currentHealth / Math.max(1, stats.maxHealth) < 0.35;

  const classSkills = CLASSES[clsId]?.skills || [];
  const activeSkills = classSkills.slice(0, 3);

  return (
    <div className="hud-layer">
      {boss && (
        <div className="boss-hud-bar">
          <div className="boss-hud-name">{boss.name}</div>
          <div className="boss-hud-track">
            <div className="boss-hud-fill" style={{ width: `${Math.max(0, Math.min(100, (boss.hp / Math.max(1, boss.maxHp)) * 100))}%` }} />
            <div className="boss-hud-val">{boss.hp} / {boss.maxHp}</div>
          </div>
        </div>
      )}
      {combo >= 2 && <div className="combo-badge">{combo} COMBO</div>}
      {/* Top-Left Portrait & Vitals */}
      <div className="hud-top-left">
        <div className="portrait-wrap">
          <div className={`portrait-frame ${lowHp ? 'danger' : ''} ${playerHurt ? 'hurt' : ''}`}>
            <img
              className="portrait-img"
              src={`/assets/pixel/portrait_${clsId}.png`}
              onError={(e) => {
                (e.currentTarget as HTMLImageElement).src = `/assets/pixel/player_${clsId}.png`;
              }}
              alt={CLASSES[clsId]?.name || clsId}
            />
          </div>
          <div className="level-badge">LV. {save.level}</div>
        </div>
        <div className="vitals-col">
          <div className="statbar">
            <div className="bar-label">HP</div>
            <div className="bar-wrap">
              <div className="bar-fill hp" style={{ width: `${hpPct}%` }} />
              <div className="bar-val">{Math.ceil(currentHealth)} / {stats.maxHealth}</div>
            </div>
          </div>
          <div className="statbar">
            <div className="bar-label">MP</div>
            <div className="bar-wrap">
              <div className="bar-fill mp" style={{ width: `${mpPct}%` }} />
              <div className="bar-val">{Math.ceil(currentMana)} / {stats.maxMana}</div>
            </div>
          </div>
          <div className="statbar">
            <div className="bar-label">XP</div>
            <div className="bar-wrap">
              <div className="bar-fill xp" style={{ width: `${xpPct}%` }} />
              <div className="bar-val">{Math.floor(xpPct)}%</div>
            </div>
          </div>
          <div className="statbar">
            <div className="bar-label">ASH</div>
            <div className="bar-wrap">
              <div className="bar-fill ash" style={{ width: `${Math.max(0, Math.min(100, ashGauge))}%` }} />
              <div className="bar-val">{ashBurnActive ? `IGNITE ${ashBurnTimer.toFixed(1)}s` : `${Math.floor(ashGauge)}%`}</div>
            </div>
          </div>
          <div className="vitals-meta">
            <span className="sp-pill">SP: {save.skillPoints}</span>
            {shieldActive && (
              <span className="buff-pill">
                <img className="pixel-icon" src="/assets/pixel/skill_shield.png" width={12} height={12} alt="Shield" />
                Shield
              </span>
            )}
            {(save.relics || []).map((rid) => {
              const relic = GAME_DATA.relics.find((r) => r.id === rid);
              if (!relic) return null;
              return (
                <span key={relic.id} className="relic-pill" title={relic.description}>
                  ✦ {relic.name}
                </span>
              );
            })}
          </div>
        </div>
      </div>

      {/* Top-Right Circular Minimap & Stage Objective */}
      <div className="hud-top-right">
        <div className="minimap-ring">
          <canvas ref={minimapRef} className="minimap-canvas" width={136} height={136} />
        </div>
        <div className="stage-box">
          {save.currentArea === 'bonfire_hub' ? (
            <>
              <div className="stage-title">SANCTUARY: Bonfire Hub</div>
              <div className="stage-obj">• Rest / Upgrade / Shop with NPCs</div>
              <div className="stage-obj">• Enter Warp Portal to begin</div>
            </>
          ) : (
            <>
              <div className="stage-title">STAGE {areaMeta.stage}: {areaMeta.name}</div>
              <div className="stage-obj">• Defeat enemies ({enemyCount} left)</div>
              <div className="stage-obj">• Enter the Warp Portal</div>
            </>
          )}
        </div>
      </div>

      {/* Bottom-Left Combat & Loot Log */}
      <div className="hud-bottom-left">
        <div className="log-title">Combat &amp; Loot Log</div>
        <div className="log-list">
          {logs.map((l) => (
            <div key={l.id} className={`log-entry ${l.type}`}>
              {l.text}
            </div>
          ))}
        </div>
      </div>

      {/* Bottom-Center Ornate Action Bar */}
      <div className="hud-bottom-center">
        {interactPrompt && (
          <button
            type="button"
            className="interact-prompt"
            onMouseDown={(e) => e.preventDefault()}
            onClick={(e) => {
              e.currentTarget.blur();
              gameEvents.emit('interact');
              focusCanvas();
            }}
          >
            {interactPrompt}
          </button>
        )}
        <div className="currency-strip">
          <span className="currency-item">
            <img className="pixel-icon" src="/assets/pixel/icon_gold.png" width={15} height={15} alt="Gold" />
            {save.gold}
          </span>
          <span className="currency-item">
            <img className="pixel-icon" src="/assets/pixel/icon_mat.png" width={15} height={15} alt="Ash Shards" />
            {save.materials}
          </span>
        </div>
        <div className="action-dock">
          {activeSkills.map((skillId, idx) => {
            const cdFrames = cooldowns[skillId] || 0;
            const cdSec = Math.ceil(cdFrames / 60);
            let iconFile = getSkillIcon(skillId as SkillId);
            let skillLabel = SKILLS[skillId as SkillId]?.name || skillId;
            if (skillId === 'basic_attack') {
              const weapon = save.equipped?.weapon;
              const wType = resolveWeaponType(weapon);
              if (wType === 'magic') {
                iconFile = 'icon_wand.png';
                skillLabel = weapon?.id === 'void_staff' ? 'Void Bolt' : 'Arcane Bolt';
              } else if (wType === 'bow') {
                iconFile = 'icon_bow.png';
                skillLabel = weapon?.id === 'storm_bow' ? 'Storm Arrow' : 'Bow Shot';
              } else if (wType === 'unarmed') {
                iconFile = 'icon_gloves.png';
                skillLabel = 'Unarmed Strike';
              } else {
                iconFile = 'skill_basic.png';
                skillLabel = weapon?.id === 'ember_reaver' ? 'Ember Slash' : weapon?.id === 'soul_river' ? 'Void Wave Slash' : 'Melee Slash';
              }
            }
            return (
              <div
                key={skillId}
                className="slot"
                title={skillLabel}
                onMouseDown={(e) => e.preventDefault()}
                onClick={(e) => { e.currentTarget.blur(); gameEvents.emit('cast-skill', idx); focusCanvas(); }}
              >
                <img
                  className="pixel-icon"
                  src={`/assets/pixel/${iconFile}`}
                  width={28}
                  height={28}
                  alt={skillLabel}
                />
                <span className="slot-key">{idx + 1}</span>
                {cdFrames > 0 && <div className="slot-cd">{cdSec}s</div>}
              </div>
            );
          })}
          <div className="dock-divider" />
          <div
            className="slot potion"
            title="Health Potion (Q)"
            onMouseDown={(e) => e.preventDefault()}
            onClick={(e) => { e.currentTarget.blur(); gameEvents.emit('use-potion', 'health'); focusCanvas(); }}
          >
            <img className="pixel-icon" src="/assets/pixel/icon_hp_pot.png" width={26} height={26} alt="HP Potion" />
            <span className="slot-key">Q</span>
            <span className="slot-count">x{save.healthPotions}</span>
          </div>
          <div
            className="slot potion"
            title="Mana Potion (E)"
            onMouseDown={(e) => e.preventDefault()}
            onClick={(e) => { e.currentTarget.blur(); gameEvents.emit('use-potion', 'mana'); focusCanvas(); }}
          >
            <img className="pixel-icon" src="/assets/pixel/icon_mp_pot.png" width={26} height={26} alt="MP Potion" />
            <span className="slot-key">E</span>
            <span className="slot-count">x{save.manaPotions}</span>
          </div>
          <div
            className={`slot ignite ${ashBurnActive ? 'active' : ashGauge >= 100 ? 'ready' : ''}`}
            title="Ash-Burn Ignite (R): 2x Skill/Attack Damage for 8s (drains HP, +35% damage taken)"
            onMouseDown={(e) => e.preventDefault()}
            onClick={(e) => { e.currentTarget.blur(); gameEvents.emit('ignite-ash'); focusCanvas(); }}
          >
            <img className="pixel-icon" src="/assets/pixel/skill_fireball.png" width={26} height={26} alt="Ash Ignite" />
            <span className="slot-key">R</span>
            <span className="slot-count">{ashBurnActive ? `${ashBurnTimer.toFixed(1)}s` : `${Math.floor(ashGauge)}%`}</span>
          </div>
        </div>
      </div>

      {/* Bottom-Right Menu Buttons */}
      <div className="hud-bottom-right">
        <button
          type="button"
          title={muted ? 'Unmute Audio' : 'Mute Audio'}
          onMouseDown={(e) => e.preventDefault()}
          onClick={(e) => {
            e.currentTarget.blur();
            const next = !muted;
            soundFX.setMuted(next);
            setMuted(next);
            focusCanvas();
          }}
          className="hud-menu-btn"
        >
          {muted ? '🔇' : '🔊'}
        </button>
        <button
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => togglePanel(1)}
          className={`hud-menu-btn ${activePanel === 1 ? 'active' : ''}`}
        >
          <kbd>[I]</kbd>Inventory
        </button>
        <button
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => togglePanel(2)}
          className={`hud-menu-btn ${activePanel === 2 ? 'active' : ''}`}
        >
          <kbd>[C]</kbd>Character
        </button>
        <button
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => togglePanel(3)}
          className={`hud-menu-btn ${activePanel === 3 ? 'active' : ''}`}
        >
          <kbd>[T]</kbd>Skills
        </button>
        <button
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => togglePanel(4)}
          className={`hud-menu-btn ${activePanel === 4 ? 'active' : ''}`}
        >
          <kbd>[ESC]</kbd>Menu
        </button>
      </div>
    </div>
  );
}
