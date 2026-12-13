import React from 'react';
import { SaveData, allocateStatPoint, saveGame } from '../../game/save';
import { Store } from '../../game/store';
import { CLASSES } from '../../game/classes';
import { RARITY_COLORS } from '../../game/items';
import type { ClassId, CoreAttribute } from '../../game/types';

export function PanelCharacter({
  save,
  stats,
  store,
  onClose,
}: {
  save: SaveData;
  stats: any;
  store: Store<SaveData>;
  onClose: () => void;
}) {
  const cls = save.classId ? CLASSES[save.classId as ClassId] : null;
  const s = stats;
  const attrSrc = save.stats ?? cls?.stats;
  const allocPoints = save.statPoints ?? 0;

  const handleAllocate = (stat: CoreAttribute) => {
    const next = allocateStatPoint(save, stat);
    store.set(next);
    saveGame(next);
  };

  return (
    <div className="panel">
      <div className="panel-header">Character Sheet <button onClick={onClose} className="close">✕</button></div>
      <div className="char-body">
        <div className="char-class">
          <div className="class-name" style={{ color: cls ? cls.color : '#999' }}>
            {cls ? cls.name : 'None'}
          </div>
          <div className="class-desc">{cls ? cls.description : ''}</div>
          <div className="stat-alloc-grid">
            {(['str', 'dex', 'int', 'vit'] as CoreAttribute[]).map((k) => {
              const base = attrSrc?.[k] ?? 0;
              const total = s[k] ?? 0;
              const bonus = total - base;
              return (
                <div key={k} className="stat-alloc-row">
                  <div className="stat-alloc-label">{k.toUpperCase()}</div>
                  <div className="stat-alloc-value">
                    {total}
                    {bonus > 0 && <span className="stat-bonus">(+{bonus})</span>}
                  </div>
                  {allocPoints > 0 && (
                    <button
                      type="button"
                      className="btn-stat-plus"
                      onClick={() => handleAllocate(k)}
                    >
                      +
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </div>
        <div className="stats-list">
          <div className="stat-row"><span>Max HP</span><span>{s.maxHealth}</span></div>
          <div className="stat-row"><span>Max MP</span><span>{s.maxMana}</span></div>
          <div className="stat-row"><span>Damage</span><span>{s.damage}</span></div>
          <div className="stat-row"><span>Attack Speed</span><span>{s.attackSpeed}</span></div>
          <div className="stat-row"><span>Crit Chance</span><span>{s.critChance}%</span></div>
          <div className="stat-row"><span>Crit Multiplier</span><span>{s.critMultiplier}%</span></div>
          <div className="stat-row"><span>Armor</span><span>{s.armor}</span></div>
          <div className="stat-row"><span>Elemental Dmg</span><span>{s.elementalDamage}</span></div>
          <div className="stat-row"><span>Mana Cost Reduction</span><span>{s.manaCostReduction}%</span></div>
          <div className="stat-row"><span>Dodge Chance</span><span>{s.dodgeChance}%</span></div>
          <div className="stat-row"><span>Move Speed</span><span>{s.moveSpeed}</span></div>
          <div className="stat-row"><span>XP Gain</span><span>{s.xpGain}%</span></div>
          <div className="stat-row"><span>Gold Gain</span><span>{s.goldGain}%</span></div>
        </div>
      </div>
      <div className="panel-footer">
        Level {save.level} &nbsp;•&nbsp; XP {save.xp} &nbsp;•&nbsp; Skill Points {save.skillPoints} &nbsp;•&nbsp; Stat Points: {allocPoints}
      </div>
    </div>
  );
}
