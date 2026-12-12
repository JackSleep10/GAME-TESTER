import Phaser from 'phaser';
import { BootScene } from '../game/scenes/BootScene';
import { ClassSelectScene } from '../game/scenes/ClassSelectScene';
import { GameScene } from '../game/scenes/GameScene';
import { Store } from '../game/store';
import { SaveData } from '../game/save';

export interface GameBootData {
  store: Store<SaveData>;
  onGameStart: () => void;
}

export function bootGame(container: HTMLElement, bootData: GameBootData) {
  return new Phaser.Game({
    type: Phaser.AUTO,
    parent: container,
    width: 1280,
    height: 720,
    backgroundColor: '#1a141c',
    pixelArt: false,
    antialias: true,
    roundPixels: true,
    scale: {
      mode: Phaser.Scale.FIT,
      autoCenter: Phaser.Scale.CENTER_BOTH,
    },
    scene: [BootScene, ClassSelectScene, GameScene],
    physics: {
      default: 'arcade',
      arcade: { gravity: { x: 0, y: 0 }, debug: false },
    },
  });
}
