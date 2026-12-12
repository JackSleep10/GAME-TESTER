import React, { useState, useEffect } from 'react';
import { gameEvents } from '../../game/events';

export function PanelPause({
  onResume,
  onReturnToMenu,
  onReset,
  onSave,
}: {
  onResume: () => void;
  onReturnToMenu: () => void;
  onReset: () => void;
  onSave: () => void;
}) {
  const [saveMessage, setSaveMessage] = useState<string | null>(null);
  const [reduceShake, setReduceShake] = useState<boolean>(() => {
    try { return localStorage.getItem('ashen_reduce_shake') === '1'; } catch { return false; }
  });

  const toggleReduceShake = () => {
    const next = !reduceShake;
    setReduceShake(next);
    try { localStorage.setItem('ashen_reduce_shake', next ? '1' : '0'); } catch {}
    gameEvents.emit('accessibility-change', { reduceShake: next });
  };

  useEffect(() => {
    if (saveMessage) {
      const timer = setTimeout(() => setSaveMessage(null), 2000);
      return () => clearTimeout(timer);
    }
  }, [saveMessage]);

  const handleSave = () => {
    onSave();
    setSaveMessage('Game saved!');
  };

  return (
    <div className="panel panel-center">
      <div className="panel-header">Game Paused <button onClick={onResume} className="close">✕</button></div>
      <div className="pause-body">
        <button className="btn" onClick={onResume}>Resume</button>
        <button className="btn" onClick={handleSave}>Save Now</button>
        <button className="btn" onClick={toggleReduceShake}>Reduce Screen Shake: {reduceShake ? 'ON' : 'OFF'}</button>
        <button className="btn" onClick={onReturnToMenu}>Return to Menu</button>
        <button className="btn" onClick={onReset}>Reset Character</button>
        {saveMessage && <div className="msg">{saveMessage}</div>}
      </div>
      <div className="panel-footer">Progress saves automatically. You can also use LocalStorage manually.</div>
    </div>
  );
}
