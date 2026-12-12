# ASHEN REALM: Echoes of the Forsaken — Agent Instructions

## Project Overview
- **Title:** ASHEN REALM: Echoes of the Forsaken
- **Genre & Visual Style:** 2.5D Dark Fantasy HD-2D Pixel Art Action-RPG
- **Tech Stack:** Phaser 3 (`src/game/`) + React (`src/ui/`) + TypeScript + Vite (`npm run build` runs `tsc --noEmit && vite build`)
- **Structure:**
  - `src/game/scenes/`: `BootScene.ts`, `ClassSelectScene.ts`, `GameScene.ts`
  - `src/game/`: `classes.ts`, `items.ts`, `stats.ts`, `save.ts`, `store.ts`, `events.ts`, `constants.ts`, `types.ts`
  - `src/ui/`: `App.tsx`, `HUD.tsx`, `index.css`, `panels/` (`PanelInventory.tsx`, `PanelCharacter.tsx`, `PanelSkillTree.tsx`, `PanelPause.tsx`)
  - `public/assets/pixel/`: 16-bit/HD-2D pixel art sprites, tiles, icons, and class portraits

## Project Skills (`.agents/skills/`)
Before planning or editing a subsystem, load and follow the matching skill(s) from `.agents/skills/<name>/SKILL.md`:

| Area / Task | Skill(s) to Load |
| :--- | :--- |
| Phaser 3 scenes, textures, camera, tweens, lifecycle | `phaser-core` |
| Movement, wall sliding, hitboxes, projectiles, physics | `phaser-arcade-physics` |
| Combat juice, hitstop, camera shake, VFX, telegraphing | `game-feel` |
| Gothic HUD, menus, inventory, tooltips, skill tree UI | `game-ui-ux` |
| Classes, stats, loot rarities/affixes, XP curve, balancing | `rpg` |
| Dungeon layouts, stage pacing, encounter & portal flow | `level-design` |
| LocalStorage persistence, migrations, save/load, reset | `save-systems` |
| Pixel art / HD-2D sprites, portraits, tiles, Blender 2.5D route | `painted-25d-world`, `create-game-assets` |
| Overall game architecture, gameplay loops, Jesse Schell lenses | `game-development`, `game-design`, `schell-game-design` |
| Phase gating, Data-Driven JSON rules, DEV_LOG.md logging | `ashen-game-architect` |

## Engineering Guardrails
1. **Phaser `update` signature:** Always write `update(_time: number, delta: number)` (never 1-arg `update(dt)` — Phaser passes elapsed `time` as arg 1!). Always clamp frame time: `const sec = Math.min((delta || 16) / 1000, 0.05);`.
2. **Single Source of Truth for Stats:** Always compute player stats via `deriveStats(save)` in `src/game/save.ts` (which uses `save.stats` + equipped items/affixes). Never hardcode level-1 class stats when reading live stats.
3. **Nullish Coalescing for Vitals:** Always use `this.save.health ?? stats.maxHealth` and `this.save.mana ?? stats.maxMana` (never `||`), so `0 HP` is preserved until `playerDeath()` handles respawn.
4. **Clean Scene Lifecycle:** Store and clean up `store.subscribe(...)`, `gameEvents.on(...)`, and keyboard listeners on `this.events.once('shutdown', ...)`. Clear transient entities (`drops`, `projectiles`, `damageNumbers`) when changing zones and reset `isPaused` / velocity flags in `init()`.
5. **Verification:** After any TypeScript or UI edit, run `npm run build` (`tsc --noEmit && vite build`) and confirm zero errors.
6. **DEV_LOG.md Discipline:** Before editing any file, read `DEV_LOG.md` (project root) to review known bugs and prevention rules. After every fix, feature, or bug discovery, append a structured entry to `DEV_LOG.md` (Section 2: Development Changelog) with Date, Phase, Type, Files Changed, Root Cause, Prevention Rule, and Build/Test Status.
7. **Commit & Push Every Change:** Every fix/feature batch must be committed to `main` and pushed to `https://github.com/JackSleep10/GAME-TESTER` (`origin`). Run `npm run build` (and `npm test` when touching `src/game/`) before committing. Do not leave work uncommitted across sessions.
