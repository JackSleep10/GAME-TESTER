import React, { useState, useEffect } from 'react';
import { deriveStats, saveGame, SaveData } from '../../game/save';
import { Store } from '../../game/store';
import { GAME_DATA } from '../../game/dataLoader';
import { gameEvents } from '../../game/events';

type ModalKind =
  | 'bonfire'
  | 'npc_blacksmith'
  | 'npc_merchant'
  | 'npc_chronicler'
  | 'room_choice'
  | 'shrine'
  | 'victory';

interface ModalData {
  kind: ModalKind;
  nextArea?: string;
  shrineId?: string;
  items?: Array<{ name: string }>;
  gold?: number;
}

interface PanelWorldModalProps {
  modal: ModalData;
  save: SaveData;
  store: Store<SaveData>;
  onClose: () => void;
  onReturnToMenu: () => void;
}

const STAGES = [
  { id: 'ashen_outskirts', label: 'Stage 1: Ashen Outskirts' },
  { id: 'forgotten_crypt', label: 'Stage 2: Forgotten Crypt' },
  { id: 'corrupted_rift', label: 'Stage 3: Corrupted Rift' },
  { id: 'fallen_sanctum', label: 'Stage 4: Fallen Sanctum' },
] as const;

const LORE_ENTRIES = [
  {
    title: 'Ashen Outskirts',
    text: 'Once a thriving borderland, the Outskirts now choke on gray ash. The first seal weakened here, letting the corruption seep into the soil. Wander the charred ruins, but beware — the ash hides more than footprints.',
  },
  {
    title: 'Forgotten Crypt',
    text: 'Beneath the Outskirts lies a necropolis forgotten by time. The second seal fractured here, waking the interred. Their grudges coalesce into a miasma that erodes the living. Light is scarce; hope, scarcer.',
  },
  {
    title: 'Corrupted Rift',
    text: 'A tear in reality where the third seal shattered. Raw Void bleeds through, warping flora and fauna into abominations. The air hums with unstable magic. Only the desperate or the mad venture this deep.',
  },
  {
    title: 'Fallen Sanctum',
    text: 'The final seal — the Heart of Ash. Here the Forsaken King awaits, his crown fused to the world\'s wound. To reach him is to accept the burden of all four seals. The Sanctum does not forgive hesitation.',
  },
] as const;

export function PanelWorldModal({
  modal,
  save,
  store,
  onClose,
  onReturnToMenu,
}: PanelWorldModalProps) {
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [loreTab, setLoreTab] = useState(0);
  const [blessed, setBlessed] = useState(false);

  useEffect(() => {
    if (statusMsg) {
      const timer = setTimeout(() => setStatusMsg(null), 2500);
      return () => clearTimeout(timer);
    }
  }, [statusMsg]);

  const emitLog = (message: string) => {
    gameEvents.emit('combat-log', { text: message, type: 'system' });
  };

  const handleSaveAndNotify = (newSave: SaveData, message: string) => {
    store.set(newSave);
    saveGame(newSave);
    emitLog(message);
    setStatusMsg(message);
  };

  // ---- BONFIRE ----
  if (modal.kind === 'bonfire') {
    const stats = deriveStats(save);
    const handleRest = () => {
      const next = {
        ...save,
        health: stats.maxHealth,
        mana: stats.maxMana,
      };
      handleSaveAndNotify(next, 'Rested at the Bonfire. Health and Mana restored.');
    };

    const handleWarp = (stageId: string) => {
      onClose();
      gameEvents.emit('travel-area', { areaId: stageId, modifier: 'normal' });
    };

    return (
      <div className="panel panel-center">
        <div className="panel-header">
          Bonfire Sanctuary <button onClick={onClose} className="close" onMouseDown={(e) => e.preventDefault()}>✕</button>
        </div>
        <div className="pause-body">
          <div className="msg">HP: {Math.ceil(save.health)} / {stats.maxHealth}  |  MP: {Math.ceil(save.mana)} / {stats.maxMana}</div>
          <button className="btn" onClick={handleRest} onMouseDown={(e) => e.preventDefault()}>
            Rest at Bonfire
          </button>
          <hr style={{ margin: '12px 0', borderColor: '#333' }} />
          <div className="msg" style={{ fontWeight: 600, marginBottom: '8px' }}>Warp Portal</div>
          <div className="choice-grid">
            {STAGES.map((s) => {
              const unlocked = save.unlockedAreas.includes(s.id);
              return (
                <button
                  key={s.id}
                  className="choice-card"
                  onClick={() => handleWarp(s.id)}
                  disabled={!unlocked}
                  onMouseDown={(e) => e.preventDefault()}
                  style={{ opacity: unlocked ? 1 : 0.5, cursor: unlocked ? 'pointer' : 'not-allowed' }}
                >
                  <div>{s.label}</div>
                  <div style={{ fontSize: '11px', color: unlocked ? '#8f8' : '#f88' }}>
                    {unlocked ? 'Unlocked' : 'Locked'}
                  </div>
                </button>
              );
            })}
          </div>
          {statusMsg && <div className="msg">{statusMsg}</div>}
          <button className="btn" onClick={onClose} onMouseDown={(e) => e.preventDefault()}>
            Close
          </button>
        </div>
      </div>
    );
  }

  // ---- NPC BLACKSMITH ----
  if (modal.kind === 'npc_blacksmith') {
    const weapon = save.equipped.weapon;
    const canForge = !!weapon && save.gold >= 40 && save.materials >= 2;

    const handleForge = () => {
      if (!weapon || !canForge) return;
      const nextSave = { ...save };
      nextSave.gold -= 40;
      nextSave.materials -= 2;
      nextSave.equipped = {
        ...nextSave.equipped,
        weapon: {
          ...weapon,
          baseDamage: (weapon.baseDamage || 0) + 3,
        },
      };
      handleSaveAndNotify(nextSave, `Forged ${weapon.name}! Base Damage +3.`);
    };

    return (
      <div className="panel panel-center">
        <div className="panel-header">
          Orin the Blacksmith <button onClick={onClose} className="close" onMouseDown={(e) => e.preventDefault()}>✕</button>
        </div>
        <div className="pause-body">
          <div className="msg">
            Equipped: {weapon?.name ?? 'None'} {weapon ? `(Base DMG: ${weapon.baseDamage})` : ''}
          </div>
          <button
            className="btn"
            onClick={handleForge}
            disabled={!canForge}
            onMouseDown={(e) => e.preventDefault()}
            style={{ opacity: canForge ? 1 : 0.5 }}
          >
            Forge Weapon (+3 Base DMG) — 40 Gold, 2 Ash Shards
          </button>
          <div style={{ fontSize: '11px', color: '#aaa', marginTop: '8px' }}>
            Gold: {save.gold}  |  Ash Shards: {save.materials}
          </div>
          {statusMsg && <div className="msg">{statusMsg}</div>}
          <button className="btn" onClick={onClose} onMouseDown={(e) => e.preventDefault()}>
            Leave
          </button>
        </div>
      </div>
    );
  }

  // ---- NPC MERCHANT ----
  if (modal.kind === 'npc_merchant') {
    const canBuyHp = save.gold >= 30;
    const canBuyMp = save.gold >= 30;
    const unownedRelics = GAME_DATA.relics.filter(
      (r) => r.classId === save.classId && !(save.relics || []).includes(r.id)
    );
    const canBuyRelic = unownedRelics.length > 0 && save.gold >= 120 && save.materials >= 3;

    const handleBuyHp = () => {
      if (!canBuyHp) return;
      const next = { ...save, gold: save.gold - 30, healthPotions: save.healthPotions + 1 };
      handleSaveAndNotify(next, 'Purchased Health Potion.');
    };

    const handleBuyMp = () => {
      if (!canBuyMp) return;
      const next = { ...save, gold: save.gold - 30, manaPotions: save.manaPotions + 1 };
      handleSaveAndNotify(next, 'Purchased Mana Potion.');
    };

    const handleBuyRelic = () => {
      if (!canBuyRelic || unownedRelics.length === 0) return;
      const relic = unownedRelics[Math.floor(Math.random() * unownedRelics.length)];
      const next = {
        ...save,
        gold: save.gold - 120,
        materials: save.materials - 3,
        relics: [...(save.relics || []), relic.id],
      };
      handleSaveAndNotify(next, `Acquired Class Relic: ${relic.name}!`);
    };

    return (
      <div className="panel panel-center">
        <div className="panel-header">
          Vael the Ash Merchant <button onClick={onClose} className="close" onMouseDown={(e) => e.preventDefault()}>✕</button>
        </div>
        <div className="pause-body">
          <div className="msg">Gold: {save.gold}  |  Ash Shards: {save.materials}</div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            <button
              className="btn"
              onClick={handleBuyHp}
              disabled={!canBuyHp}
              onMouseDown={(e) => e.preventDefault()}
              style={{ opacity: canBuyHp ? 1 : 0.5 }}
            >
              Buy Health Potion (30G)
            </button>
            <button
              className="btn"
              onClick={handleBuyMp}
              disabled={!canBuyMp}
              onMouseDown={(e) => e.preventDefault()}
              style={{ opacity: canBuyMp ? 1 : 0.5 }}
            >
              Buy Mana Potion (30G)
            </button>
            <hr style={{ margin: '12px 0', borderColor: '#333' }} />
            <button
              className="btn"
              onClick={handleBuyRelic}
              disabled={!canBuyRelic}
              onMouseDown={(e) => e.preventDefault()}
              style={{ opacity: canBuyRelic ? 1 : 0.5 }}
            >
              Buy Class Relic (120G + 3 Ash Shards) — {unownedRelics.length} available
            </button>
            {unownedRelics.length === 0 && (
              <div className="msg" style={{ color: '#888' }}>All class relics owned.</div>
            )}
          </div>
          {statusMsg && <div className="msg">{statusMsg}</div>}
          <button className="btn" onClick={onClose} onMouseDown={(e) => e.preventDefault()}>
            Leave
          </button>
        </div>
      </div>
    );
  }

  // ---- NPC CHRONICLER ----
  if (modal.kind === 'npc_chronicler') {

    const handleBlessingHp = () => {
      if (blessed) return;
      const next = {
        ...save,
        stats: { ...save.stats, maxHealth: save.stats.maxHealth + 20 },
        health: save.health + 20,
      };
      setBlessed(true);
      handleSaveAndNotify(next, 'Blessing of Ash received. Max HP +20.');
    };

    const handleBlessingDmg = () => {
      if (blessed) return;
      const next = {
        ...save,
        stats: { ...save.stats, damage: save.stats.damage + 4 },
      };
      setBlessed(true);
      handleSaveAndNotify(next, 'Blessing of Fury received. Base DMG +4.');
    };

    return (
      <div className="panel panel-center">
        <div className="panel-header">
          Oswald the Chronicler <button onClick={onClose} className="close" onMouseDown={(e) => e.preventDefault()}>✕</button>
        </div>
        <div className="pause-body">
          <div className="choice-grid" style={{ marginBottom: '12px' }}>
            {LORE_ENTRIES.map((entry, i) => (
              <button
                key={entry.title}
                className="choice-card"
                onClick={() => setLoreTab(i)}
                onMouseDown={(e) => e.preventDefault()}
                style={{
                  background: loreTab === i ? '#2a2a3a' : '#1a1a2a',
                  borderColor: loreTab === i ? '#666' : '#333',
                }}
              >
                {entry.title}
              </button>
            ))}
          </div>
          <div className="msg" style={{ minHeight: '80px', textAlign: 'left', fontSize: '13px', lineHeight: 1.5 }}>
            <strong>{LORE_ENTRIES[loreTab].title}</strong><br />
            {LORE_ENTRIES[loreTab].text}
          </div>
          <hr style={{ margin: '12px 0', borderColor: '#333' }} />
          <div className="msg" style={{ fontWeight: 600 }}>Blessings (Once per visit)</div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            <button
              className="btn"
              onClick={handleBlessingHp}
              disabled={blessed}
              onMouseDown={(e) => e.preventDefault()}
              style={{ opacity: blessed ? 0.5 : 1 }}
            >
              Blessing of Ash (+20 Max HP)
            </button>
            <button
              className="btn"
              onClick={handleBlessingDmg}
              disabled={blessed}
              onMouseDown={(e) => e.preventDefault()}
              style={{ opacity: blessed ? 0.5 : 1 }}
            >
              Blessing of Fury (+4 Base DMG)
            </button>
            {blessed && <div className="msg" style={{ color: '#8f8' }}>You have received a blessing.</div>}
          </div>
          {statusMsg && <div className="msg">{statusMsg}</div>}
          <button className="btn" onClick={onClose} onMouseDown={(e) => e.preventDefault()}>
            Leave
          </button>
        </div>
      </div>
    );
  }

  // ---- ROOM CHOICE ----
  if (modal.kind === 'room_choice') {
    const nextArea = modal.nextArea || 'ashen_outskirts';

    return (
      <div className="panel panel-center">
        <div className="panel-header">
          Choose Your Path <button onClick={onClose} className="close" onMouseDown={(e) => e.preventDefault()}>✕</button>
        </div>
        <div className="pause-body">
          <div className="msg" style={{ fontWeight: 600, marginBottom: '12px' }}>Two doors stand before you. Choose wisely.</div>
          <div className="choice-grid">
            <button
              className="choice-card"
              onClick={() => {
                onClose();
                gameEvents.emit('travel-area', { areaId: nextArea, modifier: 'treasure' });
              }}
              onMouseDown={(e) => e.preventDefault()}
            >
              <div style={{ fontSize: '16px', fontWeight: 700 }}>🗝️ Left Door</div>
              <div>Treasure Vault</div>
              <div style={{ fontSize: '11px', color: '#8f8', marginTop: '4px' }}>Rich rewards await</div>
            </button>
            <button
              className="choice-card"
              onClick={() => {
                onClose();
                gameEvents.emit('travel-area', { areaId: nextArea, modifier: 'elite' });
              }}
              onMouseDown={(e) => e.preventDefault()}
            >
              <div style={{ fontSize: '16px', fontWeight: 700 }}>⚔️ Right Door</div>
              <div>Elite Ambush</div>
              <div style={{ fontSize: '11px', color: '#f88', marginTop: '4px' }}>Dangerous foes, greater XP</div>
            </button>
          </div>
          <hr style={{ margin: '16px 0', borderColor: '#333' }} />
          <button
            className="btn"
            onClick={() => {
              onClose();
              gameEvents.emit('travel-area', { areaId: 'bonfire_hub', modifier: 'normal' });
            }}
            onMouseDown={(e) => e.preventDefault()}>
            Return to Bonfire Sanctuary
          </button>
        </div>
      </div>
    );
  }

  // ---- SHRINE ----
  if (modal.kind === 'shrine') {
    return (
      <div className="panel panel-center">
        <div className="panel-header">
          Cursed Shrine <button onClick={onClose} className="close" onMouseDown={(e) => e.preventDefault()}>✕</button>
        </div>
        <div className="pause-body">
          <div className="msg" style={{ textAlign: 'left', lineHeight: 1.6, color: '#f88' }}>
            <strong>Warning:</strong> This shrine demands a sacrifice.<br />
            Offer <strong>25% of your current HP</strong> to receive:<br />
            • <strong>+4 Base Damage</strong> (permanent)<br />
            • A <strong>Relic</strong> or <strong>Rare loot</strong>
          </div>
          <div style={{ display: 'flex', gap: '12px', marginTop: '16px' }}>
            <button
              className="btn"
              style={{ flex: 1, background: '#4a1a1a', borderColor: '#884444' }}
              onClick={() => {
                onClose();
                gameEvents.emit('shrine-accept', modal.shrineId);
              }}
              onMouseDown={(e) => e.preventDefault()}
            >
              Accept Curse
            </button>
            <button
              className="btn"
              onClick={onClose}
              onMouseDown={(e) => e.preventDefault()}
            >
              Walk Away
            </button>
          </div>
        </div>
      </div>
    );
  }

  // ---- VICTORY ----
  if (modal.kind === 'victory') {
    const items = modal.items || [];
    const gold = modal.gold ?? 150;

    return (
      <div className="panel panel-center">
        <div className="panel-header">
          The Hollow Guardian Vanquished! <button onClick={onClose} className="close" onMouseDown={(e) => e.preventDefault()}>✕</button>
        </div>
        <div className="pause-body">
          <div className="msg" style={{ fontSize: '18px', fontWeight: 700, color: '#8f8', marginBottom: '12px' }}>
            VICTORY!
          </div>
          <div className="msg" style={{ marginBottom: '16px' }}>
            The Hollow Guardian falls. The path forward clears.
          </div>
          <div className="msg" style={{ fontWeight: 600, marginBottom: '8px' }}>Boss Chest Rewards:</div>
          <ul style={{ textAlign: 'left', marginBottom: '16px', paddingLeft: '20px' }}>
            {items.map((item, i) => (
              <li key={i} style={{ marginBottom: '4px' }}>{item.name}</li>
            ))}
            <li style={{ marginBottom: '4px', color: '#ffd700' }}>+{gold} Gold</li>
          </ul>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            <button
              className="btn"
              onClick={() => {
                onClose();
                gameEvents.emit('travel-area', { areaId: 'bonfire_hub', modifier: 'normal' });
              }}
              onMouseDown={(e) => e.preventDefault()}
            >
              Return to Bonfire Sanctuary
            </button>
            <button
              className="btn"
              onClick={() => {
                onClose();
                onReturnToMenu();
              }}
              onMouseDown={(e) => e.preventDefault()}
            >
              Return to Main Menu
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Fallback (should never reach here with strict typing)
  return (
    <div className="panel panel-center">
      <div className="panel-header">
        Unknown <button onClick={onClose} className="close" onMouseDown={(e) => e.preventDefault()}>✕</button>
      </div>
      <div className="pause-body">
        <div className="msg">Unknown modal kind.</div>
        <button className="btn" onClick={onClose} onMouseDown={(e) => e.preventDefault()}>
          Close
        </button>
      </div>
    </div>
  );
}