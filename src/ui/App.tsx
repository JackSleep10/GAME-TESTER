import React, { useEffect, useRef, useState, useCallback } from 'react';
import './index.css';
import { bootGame } from '../game/index';
import { Store } from '../game/store';
import { SaveData, loadSave, newCharacter, saveGame, resetSave, deriveStats } from '../game/save';
import { CLASSES } from '../game/classes';
import type { ClassId } from '../game/types';
import { gameEvents, Panel } from '../game/events';
import { computePlayerStats } from '../game/stats';
import { PanelInventory } from './panels/PanelInventory';
import { PanelCharacter } from './panels/PanelCharacter';
import { PanelSkillTree } from './panels/PanelSkillTree';
import { PanelPause } from './panels/PanelPause';
import { PanelWorldModal } from './panels/PanelWorldModal';
import { HUD } from './HUD';

export function App() {
  const gameRef = useRef<Phaser.Game | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  
  // Load existing save on init
  const [initialSave] = useState(() => loadSave());
  const [store] = useState(() => new Store<SaveData>(initialSave || newCharacter('vanguard')));
  const [activePanel, setActivePanel] = useState<number>(Panel.None);
  const [worldModal, setWorldModal] = useState<any>(null);
  const [gameStarted, setGameStarted] = useState(false);
  const [classSelectReady, setClassSelectReady] = useState(false);
  const [hasExistingSave, setHasExistingSave] = useState(!!initialSave?.classId);

  useEffect(() => {
    const handler = (panel: number) => {
      setActivePanel((cur) => {
        if (panel === Panel.Pause && cur !== Panel.None && cur !== Panel.Pause) {
          return Panel.None;
        }
        return cur === panel ? Panel.None : panel;
      });
    };
    gameEvents.on('panel', handler);
    return () => gameEvents.off('panel', handler);
  }, []);

  useEffect(() => {
    gameEvents.on('world-modal', setWorldModal);
    return () => gameEvents.off('world-modal', setWorldModal);
  }, []);

  useEffect(() => {
    gameEvents.emit('panel-state', activePanel !== Panel.None || worldModal !== null);
    if (activePanel === Panel.None && worldModal === null && gameStarted) {
      (document.activeElement as HTMLElement | null)?.blur?.();
      const canvas = containerRef.current?.querySelector('canvas') as HTMLElement | null;
      if (canvas) {
        canvas.setAttribute('tabindex', '0');
        canvas.focus();
      }
    }
  }, [activePanel, worldModal, gameStarted, containerRef]);

  useEffect(() => {
    if (!gameStarted) return;
    const handler = (e: KeyboardEvent) => {
      if (e.repeat) return;
      const target = e.target as HTMLElement | null;
      if (target?.tagName === 'INPUT' || target?.tagName === 'TEXTAREA') return;
      const key = e.key.toLowerCase();
      if (key === 'i') setActivePanel(cur => cur === Panel.Inventory ? Panel.None : Panel.Inventory);
      else if (key === 'c') setActivePanel(cur => cur === Panel.CharacterSheet ? Panel.None : Panel.CharacterSheet);
      else if (key === 't') setActivePanel(cur => cur === Panel.SkillTree ? Panel.None : Panel.SkillTree);
      else if (key === 'p') setActivePanel(cur => cur === Panel.Pause ? Panel.None : Panel.Pause);
      else if (key === 'escape') {
        if (worldModal !== null) setWorldModal(null);
        else if (activePanel !== Panel.None) setActivePanel(Panel.None);
        else setActivePanel(Panel.Pause);
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [gameStarted, activePanel, worldModal]);

  // Called when ClassSelectScene transitions to GameScene (new character or continue)
  const onGameStart = useCallback(() => {
    setGameStarted(true);
    setActivePanel(Panel.None);
  }, []);

  // Reset character - clear save and go back to class select
  const handleResetCharacter = useCallback(() => {
    resetSave();
    store.set(newCharacter('vanguard'));
    setHasExistingSave(false);
    setGameStarted(false);
    setActivePanel(Panel.None);
    if (gameRef.current) {
      gameRef.current.destroy(true);
      gameRef.current = null;
    }
  }, [store]);

  // Continue existing save
  const handleContinueSave = useCallback(() => {
    const save = store.get();
    if (save.classId) {
      // Transition directly to GameScene with existing save
      if (gameRef.current) {
        gameRef.current.scene.stop('ClassSelect');
        gameRef.current.scene.start('Game', { store, save });
        setGameStarted(true);
        setActivePanel(Panel.None);
      }
    }
  }, [store, gameRef]);

  // Save game manually
  const handleSaveGame = useCallback(() => {
    saveGame(store.get());
  }, [store]);

  // Save current progress and return to ClassSelect menu
  const handleReturnToMenu = useCallback(() => {
    const currentSave = store.get();
    if (currentSave.classId) {
      saveGame(currentSave);
      setHasExistingSave(true);
    }
    setActivePanel(Panel.None);
    setGameStarted(false);
    if (gameRef.current) {
      gameRef.current.scene.stop('Game');
      gameRef.current.scene.start('ClassSelect', {
        store,
        onGameStart,
        hasExistingSave: !!currentSave.classId,
        onContinue: handleContinueSave,
      });
    }
  }, [store, onGameStart, handleContinueSave]);

  useEffect(() => {
    if (!containerRef.current || gameRef.current) return;

    const bootData = {
      store,
      onGameStart,
      hasExistingSave,
      onContinue: handleContinueSave,
    } as { store: Store<SaveData>; onGameStart: () => void; hasExistingSave: boolean; onContinue: () => void };

    const game = bootGame(containerRef.current, bootData);
    gameRef.current = game;

    const onClassSelectReady = () => setClassSelectReady(true);
    game.events.on('class-select-ready', onClassSelectReady);

    const sceneStart = game.scene.start.bind(game.scene);
    game.scene.start = ((key: string, data?: any) => {
      if (key === 'Boot') {
        data = bootData;
      } else if (key === 'ClassSelect') {
        data = { store, onGameStart, hasExistingSave, onContinue: handleContinueSave, ...data };
      }
      return sceneStart(key, data);
    }) as any;

    game.scene.start('Boot');

    return () => {
      game.events.off('class-select-ready', onClassSelectReady);
      game.destroy(true);
      gameRef.current = null;
    };
  }, [containerRef, store, onGameStart, hasExistingSave, handleContinueSave]);

  // Re-run game initialization when gameStarted becomes false (after reset)
  useEffect(() => {
    if (!gameStarted && classSelectReady && containerRef.current && !gameRef.current) {
      const bootData = {
        store,
        onGameStart,
        hasExistingSave,
        onContinue: handleContinueSave,
      } as { store: Store<SaveData>; onGameStart: () => void; hasExistingSave: boolean; onContinue: () => void };

      const game = bootGame(containerRef.current, bootData);
      gameRef.current = game;

      const onClassSelectReady = () => setClassSelectReady(true);
      game.events.on('class-select-ready', onClassSelectReady);

      const sceneStart = game.scene.start.bind(game.scene);
      game.scene.start = ((key: string, data?: any) => {
        if (key === 'Boot') {
          data = bootData;
        } else if (key === 'ClassSelect') {
          data = { store, onGameStart, hasExistingSave, onContinue: handleContinueSave };
        }
        return sceneStart(key, data);
      }) as any;

      game.scene.start('Boot');

      return () => {
        game.events.off('class-select-ready', onClassSelectReady);
        game.destroy(true);
        gameRef.current = null;
      };
    }
  }, [gameStarted, classSelectReady, containerRef, store, onGameStart, hasExistingSave, handleContinueSave]);

  const [save, setSave] = useState<SaveData>(() => store.get());
  useEffect(() => store.subscribe(setSave), [store]);
  const stats = deriveStats(save);

  const togglePanel = useCallback((panel: number) => {
    setActivePanel((cur) => (cur === panel ? Panel.None : panel));
  }, []);

  return (
    <div className="app">
      <div className="game-container" ref={containerRef} />
      <div className="overlay">
        {!classSelectReady && (
          <div className="start-screen">
            <h1>ASHEN REALM</h1>
            <p>Echoes of the Forsaken</p>
            <p className="hint">Booting game world…</p>
          </div>
        )}
        {classSelectReady && !gameStarted && null}
        {gameStarted && (
          <>
            <HUD save={save} stats={stats} store={store} togglePanel={togglePanel} activePanel={activePanel} />
            {activePanel === Panel.Inventory && (
              <PanelInventory save={save} store={store} onClose={() => togglePanel(Panel.Inventory)} />
            )}
            {activePanel === Panel.CharacterSheet && (
              <PanelCharacter save={save} stats={stats} store={store} onClose={() => togglePanel(Panel.CharacterSheet)} />
            )}
            {activePanel === Panel.SkillTree && (
              <PanelSkillTree save={save} stats={stats} store={store} onClose={() => togglePanel(Panel.SkillTree)} />
            )}
            {activePanel === Panel.Pause && (
              <PanelPause 
                onResume={() => togglePanel(Panel.Pause)} 
                onReturnToMenu={handleReturnToMenu}
                onReset={handleResetCharacter} 
                onSave={handleSaveGame} 
              />
            )}
            {worldModal && (
              <PanelWorldModal
                modal={worldModal}
                save={save}
                store={store}
                onClose={() => setWorldModal(null)}
                onReturnToMenu={handleReturnToMenu}
              />
            )}
          </>
        )}
      </div>
    </div>
  );
}
