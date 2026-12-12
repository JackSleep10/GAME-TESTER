import React, { useState, useEffect } from 'react';
import { SaveData, saveGame } from '../../game/save';
import { Store } from '../../game/store';
import { CLASSES } from '../../game/classes';
import type { ClassId, PlayerStats } from '../../game/types';

const formatStatName = (stat: keyof PlayerStats): string => {
  const names: Record<string, string> = {
    maxHealth: 'Max HP',
    maxMana: 'Max MP',
    damage: 'Damage',
    attackSpeed: 'Attack Speed',
    critChance: 'Crit Chance',
    critMultiplier: 'Crit Multiplier',
    armor: 'Armor',
    elementalDamage: 'Elemental Dmg',
    manaCostReduction: 'Mana Cost Red.',
    dodgeChance: 'Dodge Chance',
    moveSpeed: 'Move Speed',
    xpGain: 'XP Gain',
    goldGain: 'Gold Gain',
    str: 'Strength',
    dex: 'Dexterity',
    int: 'Intelligence',
    vit: 'Vitality',
  };
  return names[stat] || stat;
};

interface PassiveDef {
  id: string;
  name: string;
  stat: keyof PlayerStats;
  value: number;
  cost: number;
  prereqs: string[];
  icon: string;
}

const PASSIVES_BY_CLASS: Record<ClassId, PassiveDef[]> = {
  vanguard: [
    { id: 'vg_hardy', name: 'Hardy', stat: 'maxHealth', value: 25, cost: 1, prereqs: [], icon: 'icon_hp_pot.png' },
    { id: 'vg_armor', name: 'Plate Training', stat: 'armor', value: 4, cost: 1, prereqs: ['vg_hardy'], icon: 'icon_chest.png' },
    { id: 'vg_str', name: 'Might', stat: 'damage', value: 5, cost: 1, prereqs: ['vg_armor'], icon: 'skill_cleave.png' },
    { id: 'vg_shield', name: 'Bulwark', stat: 'armor', value: 6, cost: 2, prereqs: ['vg_str'], icon: 'skill_shield.png' },
  ],
  arcanist: [
    { id: 'ae_int', name: 'Study', stat: 'elementalDamage', value: 5, cost: 1, prereqs: [], icon: 'icon_wand.png' },
    { id: 'ae_mana', name: 'Deep Mana', stat: 'maxMana', value: 30, cost: 1, prereqs: ['ae_int'], icon: 'icon_mp_pot.png' },
    { id: 'ae_cheap', name: 'Efficiency', stat: 'manaCostReduction', value: 15, cost: 1, prereqs: ['ae_mana'], icon: 'skill_frost.png' },
    { id: 'ae_burst', name: 'Arcane Burst', stat: 'damage', value: 8, cost: 2, prereqs: ['ae_cheap'], icon: 'skill_fireball.png' },
  ],
  ranger: [
    { id: 'rg_dex', name: 'Keen Eye', stat: 'critChance', value: 4, cost: 1, prereqs: [], icon: 'icon_bow.png' },
    { id: 'rg_move', name: 'Lightfoot', stat: 'moveSpeed', value: 20, cost: 1, prereqs: ['rg_dex'], icon: 'icon_boots.png' },
    { id: 'rg_dodge', name: 'Nimble', stat: 'dodgeChance', value: 5, cost: 1, prereqs: ['rg_move'], icon: 'skill_evade.png' },
    { id: 'rg_crit', name: 'Deadly Strike', stat: 'critMultiplier', value: 30, cost: 2, prereqs: ['rg_dodge'], icon: 'skill_rapid.png' },
  ],
};

export function PanelSkillTree({
  save,
  stats: _stats,
  store,
  onClose,
}: {
  save: SaveData;
  stats: any;
  store: Store<SaveData>;
  onClose: () => void;
}) {
  const clsId = (save.classId as ClassId) || 'vanguard';
  const cls = CLASSES[clsId];
  const nodes = PASSIVES_BY_CLASS[clsId] || PASSIVES_BY_CLASS.vanguard;
  const allocated = new Set(save.allocatedPassives);
  const [selectedId, setSelectedId] = useState<string>(() => nodes[0]?.id || '');

  useEffect(() => {
    if (!nodes.some((n) => n.id === selectedId)) {
      setSelectedId(nodes[0]?.id || '');
    }
  }, [clsId, nodes, selectedId]);

  const allocate = (id: string) => {
    if (allocated.has(id)) return;
    const node = nodes.find((n) => n.id === id);
    if (!node) return;
    if (save.skillPoints < node.cost) return;
    if (node.prereqs.some((p) => !allocated.has(p))) return;
    const next = { ...save };
    next.skillPoints -= node.cost;
    next.allocatedPassives = [...next.allocatedPassives, id];
    const st = { ...next.stats };
    st[node.stat] = (st[node.stat] || 0) + node.value;
    next.stats = st;
    if (node.stat === 'maxHealth') {
      next.health = (next.health ?? next.stats.maxHealth) + node.value;
    } else if (node.stat === 'maxMana') {
      next.mana = (next.mana ?? next.stats.maxMana) + node.value;
    }
    store.set(next);
    saveGame(next);
  };

  const selectedNode = nodes.find((n) => n.id === selectedId) || nodes[0];
  const isSelectedAllocated = selectedNode ? allocated.has(selectedNode.id) : false;
  const isSelectedPrereqMet = selectedNode ? selectedNode.prereqs.every((p) => allocated.has(p)) : false;
  const isSelectedReady = !!selectedNode && !isSelectedAllocated && isSelectedPrereqMet && save.skillPoints >= selectedNode.cost;

  const statusText = isSelectedAllocated
    ? 'ALLOCATED'
    : !isSelectedPrereqMet
      ? 'LOCKED (Requires previous node)'
      : save.skillPoints < (selectedNode?.cost || 1)
        ? `NEED ${selectedNode?.cost} SP`
        : 'READY TO UPGRADE';

  return (
    <div className="panel">
      <div className="panel-header">
        Passive Skill Tree
        <button onClick={onClose} className="close">✕</button>
      </div>
      <div className="tree-body">
        <div className="tree-info">
          <div>Class Path: <b style={{ color: cls?.color }}>{cls?.name}</b></div>
          <div>Available Skill Points: <b style={{ color: '#ffd26a' }}>{save.skillPoints} SP</b></div>
        </div>

        <div className="skill-track-wrap">
          <div className="skill-track">
            {nodes.map((n, idx) => {
              const isOwned = allocated.has(n.id);
              const prereqOk = n.prereqs.every((p) => allocated.has(p));
              const isReady = !isOwned && prereqOk && save.skillPoints >= n.cost;
              const isLocked = !isOwned && !prereqOk;
              const isSelected = selectedNode?.id === n.id;

              return (
                <React.Fragment key={n.id}>
                  {idx > 0 && <div className={`skill-connector ${prereqOk ? 'lit' : ''}`} />}
                  <button
                    type="button"
                    className={`skill-node-btn ${isOwned ? 'allocated' : ''} ${isReady ? 'ready' : ''} ${isLocked ? 'locked' : ''} ${isSelected ? 'selected' : ''}`}
                    onClick={() => {
                      if (isSelected && isReady) {
                        allocate(n.id);
                      } else {
                        setSelectedId(n.id);
                      }
                    }}
                    title={n.prereqs.length ? `Requires previous skill` : 'Root passive'}
                  >
                    <div className="skill-circle">
                      <img className="pixel-icon" src={`/assets/pixel/${n.icon}`} width={26} height={26} alt={n.name} />
                    </div>
                    <div className="skill-node-name">{n.name}</div>
                    <div className="skill-node-stat">+{n.value} {formatStatName(n.stat)}</div>
                    <div className="skill-node-stat" style={{ color: isOwned ? '#7fd98f' : '#c36aff' }}>
                      {isOwned ? 'Owned' : `Cost: ${n.cost} SP`}
                    </div>
                  </button>
                </React.Fragment>
              );
            })}
          </div>
        </div>

        {selectedNode && (
          <div className="skill-upgrade-bar">
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              <img className="pixel-icon" src={`/assets/pixel/${selectedNode.icon}`} width={32} height={32} alt={selectedNode.name} />
              <div className="upgrade-meta">
                <div className="upgrade-title">{selectedNode.name} — +{selectedNode.value} {formatStatName(selectedNode.stat)}</div>
                <div className="upgrade-sub">Cost: {selectedNode.cost} Skill Point(s) • {statusText}</div>
              </div>
            </div>
            <button
              type="button"
              className="btn-upgrade"
              disabled={!isSelectedReady}
              onClick={() => allocate(selectedNode.id)}
            >
              {isSelectedAllocated ? 'ALLOCATED' : isSelectedPrereqMet ? 'UPGRADE' : 'LOCKED'}
            </button>
          </div>
        )}
      </div>
      <div className="panel-footer">
        <div>Click a node to inspect • Click UPGRADE (or click a ready selected node) to unlock</div>
      </div>
    </div>
  );
}
