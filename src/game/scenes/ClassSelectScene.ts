import Phaser from 'phaser';
import { CLASSES } from '../classes';
import type { ClassId } from '../types';
import { Store } from '../store';
import { SaveData, newCharacter, saveGame } from '../save';
import { COLORS } from '../constants';

export class ClassSelectScene extends Phaser.Scene {
  private store!: Store<SaveData>;
  private onGameStart!: () => void;
  private hasExistingSave!: boolean;
  private onContinue!: () => void;

  constructor() {
    super('ClassSelect');
  }

  init(data: { store: Store<SaveData>; onGameStart: () => void; hasExistingSave: boolean; onContinue: () => void }) {
    this.store = data.store;
    this.onGameStart = data.onGameStart;
    this.hasExistingSave = data.hasExistingSave;
    this.onContinue = data.onContinue;
  }

  create() {
    const { width, height } = this.scale;
    this.cameras.main.setBackgroundColor(COLORS.bg);

    // Emit event to hide the React overlay
    this.game.events.emit('class-select-ready');

    this.add.text(width / 2, 58, 'ASHEN REALM', {
      fontSize: '56px',
      fontFamily: 'serif',
      color: '#e8a33d',
    }).setOrigin(0.5);

    this.add.text(width / 2, 108, 'Echoes of the Forsaken', {
      fontSize: '24px',
      color: '#9a8a92',
    }).setOrigin(0.5);

    this.add.text(width / 2, 148, 'Choose your class', {
      fontSize: '20px',
      color: '#e8e2e6',
    }).setOrigin(0.5);

    // Show Continue button if there's an existing save
    if (this.hasExistingSave) {
      const continueBtnX = width / 2;
      const continueBtnY = 196;
      const continueBtnW = 240;
      const continueBtnH = 44;

      const continueBtn = this.add
        .graphics()
        .fillStyle(0x141016, 1)
        .lineStyle(3, 0x7fd98f, 1)
        .fillRoundedRect(continueBtnX - continueBtnW / 2, continueBtnY - continueBtnH / 2, continueBtnW, continueBtnH, 10)
        .strokeRoundedRect(continueBtnX - continueBtnW / 2, continueBtnY - continueBtnH / 2, continueBtnW, continueBtnH, 10)
        .setInteractive(
          new Phaser.Geom.Rectangle(continueBtnX - continueBtnW / 2, continueBtnY - continueBtnH / 2, continueBtnW, continueBtnH),
          Phaser.Geom.Rectangle.Contains
        )
        .on('pointerover', () => {
          continueBtn.clear();
          continueBtn.fillStyle(0x1e181e, 1)
            .lineStyle(3, 0x7fd98f, 1)
            .fillRoundedRect(continueBtnX - continueBtnW / 2, continueBtnY - continueBtnH / 2, continueBtnW, continueBtnH, 10)
            .strokeRoundedRect(continueBtnX - continueBtnW / 2, continueBtnY - continueBtnH / 2, continueBtnW, continueBtnH, 10);
          document.body.style.cursor = 'pointer';
        })
        .on('pointerout', () => {
          continueBtn.clear();
          continueBtn.fillStyle(0x141016, 1)
            .lineStyle(3, 0x7fd98f, 1)
            .fillRoundedRect(continueBtnX - continueBtnW / 2, continueBtnY - continueBtnH / 2, continueBtnW, continueBtnH, 10)
            .strokeRoundedRect(continueBtnX - continueBtnW / 2, continueBtnY - continueBtnH / 2, continueBtnW, continueBtnH, 10);
          document.body.style.cursor = 'default';
        });

      this.add.text(continueBtnX, continueBtnY, 'Continue Game', { fontSize: '20px', color: '#7fd98f', fontFamily: 'serif' }).setOrigin(0.5);

      continueBtn.on('pointerdown', () => {
        this.onContinue();
      });
    }

    const classes: ClassId[] = ['vanguard', 'arcanist', 'ranger'];
    const cardW = 300;
    const cardH = 420;
    const gap = 40;
    const totalW = classes.length * cardW + (classes.length - 1) * gap;
    const startX = (width - totalW) / 2 + cardW / 2;

    // Position cards lower to avoid overlapping with title / Continue button
    const cardTopY = 244 + cardH / 2;

    classes.forEach((cid, i) => {
      const cls = CLASSES[cid];
      const x = startX + i * (cardW + gap);
      const y = cardTopY;

      const card = this.add
        .graphics()
        .fillStyle(COLORS.panel, 1)
        .lineStyle(3, COLORS.accent, 1)
        .fillRoundedRect(x - cardW / 2, y - cardH / 2, cardW, cardH, 12)
        .strokeRoundedRect(x - cardW / 2, y - cardH / 2, cardW, cardH, 12);

      // Colored top bar
      this.add.graphics().fillStyle(Phaser.Display.Color.HexStringToColor(cls.color).color, 1).fillRect(x - cardW / 2 + 4, y - cardH / 2 + 4, cardW - 8, 8);

      // 1. Class name
      this.add.text(x, y - cardH / 2 + 28, cls.name, {
        fontSize: '26px',
        fontFamily: 'serif',
        color: '#e8e2e6',
      }).setOrigin(0.5);

      // 2. Framed HD-2D portrait
      const portraitCenterY = y - cardH / 2 + 102;
      const portraitX = x;
      // Dark backdrop with rounded corners (6px radius)
      this.add.graphics()
        .fillStyle(0x110d14, 1)
        .lineStyle(2, Phaser.Display.Color.HexStringToColor(cls.color).color, 1)
        .fillRoundedRect(portraitX - 51, portraitCenterY - 51, 102, 102, 6)
        .strokeRoundedRect(portraitX - 51, portraitCenterY - 51, 102, 102, 6);
      // Portrait image
      this.add.image(portraitX, portraitCenterY, `portrait_${cid}`).setDisplaySize(96, 96);

      // 3. Description text
      this.add.text(x, y - cardH / 2 + 174, cls.description, {
        fontSize: '13px',
        color: '#9a8a92',
        align: 'center',
        wordWrap: { width: cardW - 36 },
      }).setOrigin(0.5);

      // 4. Stats in two columns
      const statsY = y - cardH / 2 + 216;
      const leftX = x - cardW / 2 + 26;
      const rightX = x + 14;
      const rowSpacing = 20;

      // Left column: STR, DEX, INT
      this.add.text(leftX, statsY, `STR ${cls.stats.str}`, { fontSize: '13px', color: '#e8e2e6' });
      this.add.text(leftX, statsY + rowSpacing, `DEX ${cls.stats.dex}`, { fontSize: '13px', color: '#e8e2e6' });
      this.add.text(leftX, statsY + rowSpacing * 2, `INT ${cls.stats.int}`, { fontSize: '13px', color: '#e8e2e6' });

      // Right column: VIT, HP, DMG
      this.add.text(rightX, statsY, `VIT ${cls.stats.vit}`, { fontSize: '13px', color: '#e8e2e6' });
      this.add.text(rightX, statsY + rowSpacing, `HP ${cls.stats.maxHealth}`, { fontSize: '13px', color: '#e8e2e6' });
      this.add.text(rightX, statsY + rowSpacing * 2, `DMG ${cls.stats.damage}`, { fontSize: '13px', color: '#e8e2e6' });

      // 5. Skills
      this.add.text(x - cardW / 2 + 26, y - cardH / 2 + 286, 'Skills:', { fontSize: '13px', color: '#b0b0b0' });
      cls.skills.forEach((sid, k) => {
        this.add.text(x - cardW / 2 + 34, y - cardH / 2 + 306 + k * 17, `• ${sid}`, {
          fontSize: '13px',
          color: '#9a8a92',
        });
      });

      // 6. Select button
      const btnX = x - 80;
      const btnY = y + cardH / 2 - 48;
      const btnW = 160;
      const btnH = 38;

      const btn = this.add
        .graphics()
        .fillStyle(0x141016, 1)
        .lineStyle(2, Phaser.Display.Color.HexStringToColor(cls.color).color, 1)
        .fillRoundedRect(btnX, btnY, btnW, btnH, 8)
        .strokeRoundedRect(btnX, btnY, btnW, btnH, 8)
        .setInteractive(
          new Phaser.Geom.Rectangle(btnX, btnY, btnW, btnH),
          Phaser.Geom.Rectangle.Contains
        )
        .on('pointerover', () => {
          btn.clear();
          btn.fillStyle(0x1e181e, 1)
            .lineStyle(2, Phaser.Display.Color.HexStringToColor(cls.color).color, 1)
            .fillRoundedRect(btnX, btnY, btnW, btnH, 8)
            .strokeRoundedRect(btnX, btnY, btnW, btnH, 8);
          document.body.style.cursor = 'pointer';
        })
        .on('pointerout', () => {
          btn.clear();
          btn.fillStyle(0x141016, 1)
            .lineStyle(2, Phaser.Display.Color.HexStringToColor(cls.color).color, 1)
            .fillRoundedRect(btnX, btnY, btnW, btnH, 8)
            .strokeRoundedRect(btnX, btnY, btnW, btnH, 8);
          document.body.style.cursor = 'default';
        });

      this.add.text(x, btnY + btnH / 2, 'Select', { fontSize: '16px', color: '#e8e2e6' }).setOrigin(0.5);

      btn.on('pointerdown', () => {
        const save = newCharacter(cid);
        this.store.set(save);
        saveGame(save);
        // Transition to GameScene
        this.scene.start('Game', { store: this.store, save });
        // Notify React that game has started
        this.onGameStart();
      });
    });

    // Move hint text cleanly inside bottom of 720px canvas below cards
    this.add.text(width / 2, 694, 'Click a class to begin', { fontSize: '16px', color: '#9a8a92' }).setOrigin(0.5);
  }
}
