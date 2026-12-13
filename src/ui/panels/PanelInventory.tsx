import React, { useState, useCallback } from 'react';
import { SaveData, deriveStats, saveGame } from '../../game/save';
import { Store } from '../../game/store';
import { CLASSES } from '../../game/classes';
import { RARITY_COLORS, canEquipItem, getItemRequirements, resolveWeaponType } from '../../game/items';
import type { ClassId, ItemSlot } from '../../game/types';

const getItemIcon = (item: { id?: string; slot: string }): string => {
  const id = item.id || '';
  if (id === 'oak_wand' || id === 'void_staff') return 'icon_wand.png';
  if (id === 'hunter_bow' || id === 'storm_bow') return 'icon_bow.png';
  switch (item.slot) {
    case 'weapon': return 'icon_weapon.png';
    case 'helmet': return 'icon_helmet.png';
    case 'chest': return 'icon_chest.png';
    case 'gloves': return 'icon_gloves.png';
    case 'boots': return 'icon_boots.png';
    case 'ring': return 'icon_ring.png';
    case 'amulet': return 'icon_amulet.png';
    default: return 'icon_weapon.png';
  }
};

export function PanelInventory({
  save,
  store,
  onClose,
}: {
  save: SaveData;
  store: Store<SaveData>;
  onClose: () => void;
}) {
  const [tooltip, setTooltip] = useState<{ item: any; x: number; y: number } | null>(null);
  const [msg, setMsg] = useState('');

  const equipByIndex = useCallback((idx: number) => {
    const item = save.inventory[idx];
    if (!item) return;
    const s = item.slot as ItemSlot;
    const previewSave = { ...save, equipped: { ...save.equipped, [s]: null } };
    const req = canEquipItem(item, deriveStats(previewSave));
    if (!req.ok) {
      setMsg(`Cannot equip ${item.name}: Requires ${req.missing.join(', ')}`);
      return;
    }
    const next = { ...save };
    const equipped = { ...next.equipped };
    const remaining = next.inventory.filter((_it: any, i: number) => i !== idx);
    if (equipped[s]) {
      remaining.push({ ...equipped[s]!, instanceId: equipped[s]!.instanceId, x: 0, y: 0, w: 1, h: 1 });
    }
    equipped[s] = { ...item, instanceId: item.instanceId } as any;
    next.equipped = equipped;
    next.inventory = remaining;
    const afterStats = deriveStats(next);
    let msg = `Equipped ${item.name}`;
    if (s !== 'weapon' && next.equipped.weapon && !canEquipItem(next.equipped.weapon, afterStats).ok) {
      const returnedWeapon = next.equipped.weapon;
      next.inventory = [...next.inventory, { ...returnedWeapon, instanceId: returnedWeapon.instanceId, x: 0, y: 0, w: 1, h: 1 }];
      next.equipped.weapon = null;
      msg += ` & unequipped weapon (stats below requirement)`;
    }
    store.set(next);
    saveGame(next);
    setMsg(msg);
  }, [save, store]);

  const equip = useCallback((slot: string) => {
    const idx = save.inventory.findIndex((it: any) => it.slot === slot);
    if (idx < 0) {
      setMsg('No item of this slot in inventory');
      return;
    }
    equipByIndex(idx);
  }, [save, equipByIndex]);

  const unequip = useCallback((slot: string) => {
    const s = slot as ItemSlot;
    const item = save.equipped[s];
    if (!item) return;
    const next = { ...save };
    const equipped = { ...next.equipped };
    equipped[s] = null;
    next.equipped = equipped;
    next.inventory = [...next.inventory, { ...item, instanceId: item.instanceId, x: 0, y: 0, w: 1, h: 1 }];
    const afterStats = deriveStats(next);
    let msg = `Unequipped ${item.name}`;
    if (s !== 'weapon' && next.equipped.weapon && !canEquipItem(next.equipped.weapon, afterStats).ok) {
      const returnedWeapon = next.equipped.weapon;
      const returnedName = returnedWeapon.name;
      next.inventory = [...next.inventory, { ...returnedWeapon, instanceId: returnedWeapon.instanceId, x: 0, y: 0, w: 1, h: 1 }];
      next.equipped.weapon = null;
      msg = `Unequipped ${item.name} & returned ${returnedName} to bag (stats below requirement)`;
    }
    store.set(next);
    saveGame(next);
    setMsg(msg);
  }, [save, store]);

  const sell = useCallback((item: any) => {
    const next = { ...save };
    next.inventory = next.inventory.filter((it: any) => it.instanceId !== item.instanceId);
    next.gold += Math.max(2, Math.floor((item.baseDamage || item.baseArmor || 2) * 1.5));
    store.set(next);
    saveGame(next);
    setMsg(`Sold ${item.name}`);
  }, [save, store]);

  const equipOrUnequip = useCallback((slot: string) => {
    const s = slot as ItemSlot;
    if (save.equipped[s]) {
      unequip(s);
      return;
    }
    equip(s);
  }, [save, equip, unequip]);

  const clsId = (save.classId as ClassId) || 'vanguard';
  const cls = CLASSES[clsId];
  const stats = deriveStats(save);
  const attrSrc = save.stats ?? cls?.stats;

  const renderPaperDollSlot = (slotKey: ItemSlot, label: string) => {
    const item = save.equipped[slotKey];
    return (
      <div
        key={slotKey}
        className={`equip-slot ${item ? 'filled' : ''}`}
        onClick={() => equipOrUnequip(slotKey)}
        onMouseEnter={(e) => item && setTooltip({ item, x: e.clientX, y: e.clientY })}
        onMouseLeave={() => setTooltip(null)}
        title={item ? 'Click to unequip' : `Click to equip ${label}`}
      >
        <div className="slot-label">{label}</div>
        {item ? (
          <div className="equipped-item" style={{ color: RARITY_COLORS[item.rarity as keyof typeof RARITY_COLORS] }}>
            <img className="pixel-icon" src={`/assets/pixel/${getItemIcon(item)}`} width={26} height={26} alt={item.name} />
            <span>{item.name}</span>
          </div>
        ) : (
          <div className="empty-slot">—</div>
        )}
      </div>
    );
  };

  return (
    <div className="panel">
      <div className="panel-header">
        Character &amp; Inventory
        <button onClick={onClose} className="close">✕</button>
      </div>
      <div className="inv-body">
        <div className="inv-layout">
          {/* Left Column: Paper-Doll Equipment & Core Stats */}
          <div className="inv-doll-col">
            <div className="doll-grid">
              <div className="equip-slot" style={{ cursor: 'default', opacity: 0.45 }}>
                <div className="slot-label">Class</div>
                <div className="empty-slot" style={{ fontStyle: 'normal', color: cls?.color }}>{cls?.name}</div>
              </div>
              {renderPaperDollSlot('helmet', 'Helmet')}
              {renderPaperDollSlot('amulet', 'Amulet')}

              {renderPaperDollSlot('weapon', 'Weapon')}
              <div className="doll-portrait-cell">
                <img
                  src={`/assets/pixel/portrait_${clsId}.png`}
                  onError={(e) => {
                    (e.currentTarget as HTMLImageElement).src = `/assets/pixel/player_${clsId}.png`;
                  }}
                  alt={cls?.name || clsId}
                />
                <div className="doll-class-tag">Lv.{save.level}</div>
              </div>
              {renderPaperDollSlot('chest', 'Chest')}

              {renderPaperDollSlot('gloves', 'Gloves')}
              {renderPaperDollSlot('boots', 'Boots')}
              {renderPaperDollSlot('ring', 'Ring')}
            </div>

            <div className="doll-stats">
              <div className="doll-stat"><span>STR</span><span>{stats.str}</span></div>
              <div className="doll-stat"><span>INT</span><span>{stats.int}</span></div>
              <div className="doll-stat"><span>DEX</span><span>{stats.dex}</span></div>
              <div className="doll-stat"><span>VIT</span><span>{stats.vit}</span></div>
              <div className="doll-stat"><span>ATK</span><span>{stats.damage}</span></div>
              <div className="doll-stat"><span>DEF</span><span>{stats.armor}</span></div>
            </div>
            <div className="equip-notes">Click equipped slot to unequip • Click backpack item to equip</div>
          </div>

          {/* Right Column: Backpack Grid */}
          <div className="inv-bag-col">
            <div className="grid-label">Backpack ({save.inventory.length})</div>
            {save.inventory.length === 0 ? (
              <div className="empty">Your backpack is empty. Defeat monsters to gather gear.</div>
            ) : (
              <div className="inv-bag-grid">
                {save.inventory.map((item: any, idx: number) => {
                  const rColor = RARITY_COLORS[item.rarity as keyof typeof RARITY_COLORS] || '#b0b0b0';
                  const reqCheck = canEquipItem(item, stats);
                  const reqEntries = Object.entries(getItemRequirements(item));
                  return (
                    <div
                      key={item.instanceId}
                      className={`inv-card ${!reqCheck.ok ? 'locked' : ''}`}
                      style={{ borderColor: rColor, color: rColor }}
                      onClick={() => equipByIndex(idx)}
                      onMouseEnter={(e) => setTooltip({ item, x: e.clientX, y: e.clientY })}
                      onMouseLeave={() => setTooltip(null)}
                    >
                      <img className="pixel-icon" src={`/assets/pixel/${getItemIcon(item)}`} width={32} height={32} alt={item.name} />
                      <div className="item-name">{item.name}</div>
                      <div className="item-rarity">{item.rarity}</div>
                      {reqEntries.length > 0 && (
                        <div className="item-reqs">
                          {reqEntries.map(([attr, val]) => (
                            <span key={attr} className={(stats as any)[attr] >= val ? 'req-met' : 'req-unmet'}>
                              {attr.toUpperCase()} {val}
                            </span>
                          ))}
                        </div>
                      )}
                      <button
                        className="btn-sell"
                        onClick={(e) => {
                          e.stopPropagation();
                          sell(item);
                        }}
                      >
                        Sell
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
      <div className="panel-footer">
        <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
          <span className="currency-item">
            <img className="pixel-icon" src="/assets/pixel/icon_gold.png" width={15} height={15} alt="Gold" />
            Gold: {save.gold}
          </span>
          <span className="currency-item">
            <img className="pixel-icon" src="/assets/pixel/icon_mat.png" width={15} height={15} alt="Ash Shards" />
            Ash Shards: {save.materials}
          </span>
        </div>
        {msg && <div className="msg">{msg}</div>}
      </div>
      {tooltip && (
        <div className="tooltip" style={{ left: Math.min(window.innerWidth - 220, tooltip.x + 12), top: Math.min(window.innerHeight - 160, tooltip.y + 12) }}>
          <div style={{ color: RARITY_COLORS[tooltip.item.rarity as keyof typeof RARITY_COLORS], fontWeight: 'bold' }}>{tooltip.item.name}</div>
          <div style={{ textTransform: 'capitalize', opacity: 0.85 }}>{tooltip.item.rarity} {tooltip.item.slot}</div>
          {tooltip.item.slot === 'weapon' && (
            <div>Type: {resolveWeaponType(tooltip.item).charAt(0).toUpperCase() + resolveWeaponType(tooltip.item).slice(1)}</div>
          )}
          {tooltip.item.baseDamage && <div>Damage: +{tooltip.item.baseDamage}</div>}
          {tooltip.item.baseArmor && <div>Armor: +{tooltip.item.baseArmor}</div>}
          {tooltip.item.affixes && tooltip.item.affixes.length > 0 && (
            <>
              <div style={{ marginTop: '4px', color: '#a3b8ff' }}>Affixes:</div>
              {tooltip.item.affixes.map((a: any) => (
                <div key={a.id} style={{ color: '#a3b8ff' }}>+{a.value} {a.stat}</div>
              ))}
            </>
          )}
          {tooltip.item.signature && <div className="sig">Signature: {tooltip.item.signature}</div>}
          {(function() {
            const reqEntries = Object.entries(getItemRequirements(tooltip.item));
            if (reqEntries.length === 0) return null;
            return (
              <div style={{ marginTop: '6px' }}>
                <div style={{ opacity: 0.85 }}>Requires:</div>
                {reqEntries.map(([attr, val]) => (
                  <div key={attr} className={(stats as any)[attr] >= val ? 'req-met' : 'req-unmet'}>
                    {attr.toUpperCase()} {val}
                  </div>
                ))}
              </div>
            );
          })()}
        </div>
      )}
    </div>
  );
}
