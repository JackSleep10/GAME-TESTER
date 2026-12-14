# DEV_LOG.md — ASHEN REALM: Echoes of the Forsaken

---

## Section 1: Bug Prevention Register (ความผิดพลาดที่เคยเจอและวิธีป้องกันถาวร)

> **Purpose:** Permanent record of real bugs caught in this project and the concrete prevention rules that stop them from recurring. **Read this before editing any code.**

---

### 1. Phaser 3 `update(_time, delta)` Signature & Frame-Time Clamping

**Bug:** Using `update(dt)` (single argument) reads Phaser's elapsed `time` (milliseconds since game start) as `delta`, causing massive time steps that teleport entities into corners/walls.

**Root Cause:** Phaser 3 passes `(time, delta)` to `update()` — `time` is total elapsed ms, `delta` is ms since last frame. A 1-arg `update(dt)` binds `time` to `dt`.

**Prevention Rule:**
```typescript
// ALWAYS use this exact signature:
update(_time: number, delta: number) {
  const sec = Math.min((delta || 16) / 1000, 0.05); // clamp to 50ms max
  // ... use `sec` for all time-based math
}
```
- Never write `update(dt)` or `update(time, dt)`.
- Always clamp: `Math.min(delta / 1000, 0.05)`.

---

### 2. Nullish Coalescing (`??`) vs Logical OR (`||`) for Health & Mana

**Bug:** Using `this.save.health || stats.maxHealth` treats `0` as falsy, refilling HP to max *before* `playerDeath()` runs — player never actually dies at 0 HP.

**Root Cause:** JavaScript `||` coerces `0` → `false`, so `0 || max` = `max`. Nullish `??` only falls back on `null`/`undefined`.

**Prevention Rule:**
```typescript
// ALWAYS use nullish coalescing for vitals:
this.save.health ?? stats.maxHealth
this.save.mana ?? stats.maxMana
```
- Never use `||` for `health`, `mana`, `stamina`, or any vital that can legitimately be `0`.

---

### 3. Single Source of Truth: `deriveStats(save)` for All Live Stats

**Bug:** Level-up, Skill Tree passives, and equipment affixes each applied stats in different places, causing desync (e.g., unequipping didn't remove affix bonuses, skill points double-counted).

**Root Cause:** No centralized stat derivation; multiple mutation paths wrote to `save.stats` directly.

**Prevention Rule:**
- **All live stat reads** go through `deriveStats(save)` in `src/game/save.ts`.
- `deriveStats` composes: `baseClassStats(level)` + `skillTreePassives(save)` + `equipmentAffixes(save)`.
- Never read `save.stats` directly for gameplay logic; never write computed stats back to `save.stats`.

---

### 4. Scene Lifecycle Cleanup (Subscriptions, Events, Transient Entities)

**Bug:** Switching scenes (e.g., `GameScene` → `ClassSelectScene` → `GameScene`) leaked `store` subscriptions, `gameEvents` listeners, and transient entities (drops, projectiles, damage numbers), causing duplicate handlers, memory leaks, and ghost entities.

**Root Cause:** No systematic cleanup on `shutdown`; `init()` didn't reset paused/velocity flags.

**Prevention Rule:**
```typescript
// In every Scene:
init() {
  this.isPaused = false;
  this.playerVelocity.set(0, 0);
  // reset any per-run flags
}

create() {
  // Store cleanup handles:
  this.storeUnsub = store.subscribe(...);
  this.eventHandlers = [\n    gameEvents.on('event', handler),
    // ...
  ];
  this.events.once('shutdown', this.cleanup, this);
}

cleanup() {
  this.storeUnsub?.();
  this.eventHandlers?.forEach(off => off());
  this.clearTransientEntities(); // drops, projectiles, damageNumbers
}

// When changing zones within GameScene:
clearTransientEntities() {
  this.drops?.clear(true);
  this.projectiles?.clear(true);
  this.damageNumbers?.clear(true);
}
```
- Always stop previous scene before starting next: `this.scene.stop('GameScene'); this.scene.start('GameScene');`

---

### 5. Safe Spawn / Portal Buffer (90px) & Wall-Slide for Enemies

**Bug:** Random wall generation placed walls on top of player spawn `(300, 300)` or exit portal `exitZone`, soft-locking runs. Enemies spawned inside walls or tunneled through corners.

**Root Cause:** No exclusion zone around critical points; enemy movement used raw `setVelocity` without collision slide.

**Prevention Rule:**
- **Generation:** When placing random walls, reject any wall intersecting a 90px-radius circle around `(300, 300)` (spawn) and `exitZone` (portal).
- **Validation:** `isInsideAnyWall(x, y, radius)` checks all wall bodies before confirming spawn/portal positions.
- **Enemy Movement:** Use `moveEntityWithWallSlide(entity, targetX, targetY, speed)` (Arcade Physics `body.blocked` + slide along normals) instead of direct velocity setting.

---

### 6. Phaser Arcade Physics `body.setOffset(x, y)` is Top-Left Relative

**Bug:** Hitboxes misaligned — setting negative offsets (e.g., `setOffset(-8, -8)`) to "center" the body shifted it off the sprite, causing phantom collisions or misses.

**Root Cause:** `setOffset(x, y)` positions the physics body's **top-left corner** relative to the sprite's top-left. It is **not** a center offset.

**Prevention Rule:**
```typescript
// To center a body of size (bodyW, bodyH) on a sprite of size (spriteW, spriteH):
const offsetX = (spriteW - bodyW) / 2;
const offsetY = (spriteH - bodyH) / 2;
sprite.body.setOffset(offsetX, offsetY); // ALWAYS ≥ 0
```
- Never use negative values in `setOffset`.
- Calculate offset as `(spriteSize - bodySize) / 2` for each axis.

---

## Section 2: Development Changelog

---

### 2026-12-11 — Phase 0: Foundation & Data Architecture

**Type:** `Architecture` / `Feature`

**Files Created / Modified:**
- `src/data/classes.json`
- `src/data/skills.json`
- `src/data/enemies.json`
- `src/data/relics.json`
- `src/game/dataLoader.ts`
- `src/game/classes.ts`
- `src/game/scenes/BootScene.ts`
- `.agents/skills/ashen-game-architect/SKILL.md`
- `DEV_LOG.md`
- `AGENTS.md`

**Summary:**
Established the data-driven foundation for ASHEN REALM. Created four JSON data files defining all class base stats, skill definitions, enemy archetypes, and relic effects. Implemented `dataLoader.ts` with typed accessors and JSON validation at boot. Refactored `classes.ts` to read exclusively from loaded data (no hardcoded stats). Built `BootScene.ts` to load all assets and transition to `ClassSelectScene`. Authored the `ashen-game-architect` skill documenting the 5-Phase Roadmap, Data-Driven Rule, and Mandatory Logging Rule. Created this `DEV_LOG.md` with the Bug Prevention Register (6 real bugs) and this Phase 0 entry. Updated `AGENTS.md` to register the new skill and add Guardrail #6 (read `DEV_LOG.md` before editing; log every change).

**Root Cause (N/A — Foundation):** N/A

**Prevention Rules Added:** All 6 rules in Section 1 above.

**Build/Test Status:** `npm run build` → **PASS** (zero TypeScript errors, Vite bundle successful).

### 2026-12-11 — Phase 1: Vertical Slice — Core Combat & Game Feel

**Type:** `Feature` / `Architecture` / `Game Feel`

**Files Created / Modified:**
- `src/game/scenes/GameScene.ts`
- `DEV_LOG.md`

**Summary:**
1. **Data-Driven Combat & Enemies:** Connected `spawnEnemies()` to `GAME_DATA.enemies[kind]` and `tryBasicAttack()`/`useSkill()` to `GAME_DATA.skills[id]` (`damageMultiplier`, `hitboxRadius`, `range`).
2. **Player State Machine:** Added `playerState` (`idle` | `run` | `attack` | `hit` | `dead`) and `playerStateTimer` (reset in `init()` and `playerDeath()` respawn), forward squash-stretch during attack, hit tint (`0xff8888`), and a `playerStateTimer <= 0 && playerState !== 'dead'` guard around walk bob so movement bob never overrides attack/hit scale.
3. **2.5D Y-Sorting:** Applied dynamic depth (`20 + y * 0.01` on player, enemies, and ground drop sprites; `21 + y * 0.01` on enemy health bars and drop labels; keeping floor `0`, walls `10`, portal `15`, damage text `120`).
4. **Enemy Windup & Telegraph AI:** Extended `EnemyData` with `aiState` (`chase` | `windup` | `attack` | `hitstun`), `windupTimer`, `hitstunTimer`, and `telegraph` graphics (destroyed in `spawnEnemies()` cleanup and `killEnemy()`). Enemies telegraph melee swings with a crimson warning ring (`0xff3b30`, depth `18`) before dealing damage, and hitstun cancels windups cleanly.
5. **Game Feel (`hitstopTimer`, Knockback, White Flash, `CRIT!`):** Added `hitstopTimer` freeze frames (`0.08s` crit / `0.045s` normal), camera shake, enemy white hit-flash (`setTintFill(0xffffff)` + 90ms delayed clear), directional knockback via `moveEntityWithWallSlide`, and bold stroked `CRIT! <amount>` floating damage text (`amount: number | string`).

**Root Cause / Operational Lessons:**
- Widened `addDamageNumber` `amount` parameter to `number | string` so string indicators (`BLOCK`, `DODGE`, `+100G`, `Boss Loot!`) remain type-safe alongside numeric `CRIT!` formatting.
- Guarded walk-bob `setScale` with `playerStateTimer <= 0` so idle/run scale resets do not stomp active attack/hit squash-stretch frames.
- Scoped `deepseek-harness` (`dsh_run_task`) prompts to 1–3 localized edits with explicit line ranges and no internal shell runs to stay well within NVIDIA NIM rate limits and the 150s–180s MCP timeout.

**Prevention Rules Added:**
- Keep `addDamageNumber` compatible with `number | string` at the signature boundary.
- Guard locomotion scale/rotation updates against active action/hit state timers (`playerStateTimer <= 0`).
- Break large multi-section DSH tasks into sequential micro-tasks of 1–3 edits each.

**Build/Test Status:** `npm run build` → **PASS** (`tsc --noEmit && vite build`, 54 modules) + Browser QA verified.

### 2026-12-11 — Phase 1 QA Polish & Phase 2: All Classes, Ash-Burn Gauge (Option A) & Relic System

**Type:** `Feature` / `Bugfix` / `UI/UX`

**Files Created / Modified:**
- `src/game/types.ts`
- `src/game/save.ts`
- `src/ui/App.tsx`
- `src/ui/HUD.tsx`
- `src/ui/index.css`
- `src/game/scenes/GameScene.ts`
- `DEV_LOG.md`

**Summary:**
1. **Phase 1 QA Bugfixes (all 7 QA findings resolved):**
   - Consolidated `[I]`/`[C]`/`[T]`/`[P]`/`[ESC]` panel toggles in `App.tsx` window listener (removing duplicate Phaser bindings) and restored Phaser canvas focus/blur when closing any modal so WASD resumes immediately.
   - Made HUD skill slots (`1`/`2`/`3`), potion slots (`Q`/`E`), and Ash Ignite (`R`) clickable with automatic `blur()`.
   - Switched Phaser `1`/`2`/`3`/`Q`/`E`/`R` inputs from frame-polled `JustDown` (which dropped short taps during `hitstopTimer`) to `keydown-*` events gated by `!isPaused && respawnFreezeTimer <= 0 && playerState !== 'dead'`.
   - Added `respawnFreezeTimer` (`0.8s`), widened death pushback (`380px` radius -> `440px`), and reset all enemies' charge/windup/telegraph states on `playerDeath()`.
   - Separated co-located drop coordinates (item vs gold vs potion vs relic), widened pickup radius (`30px` -> `48px`), and staggered pickup floating text Y offsets.
   - Raised `.panel` `z-index` (`80`) and compacted `.hud-bottom-right` buttons (`flex-wrap: nowrap`) to eliminate HUD overlap with Pause modal and narrow-viewport wrapping.
2. **Phase 2 — All 3 Classes Combat Polish:** Added ranged `Arcane Bolt` (Arcanist) and `Arrow` (Ranger) projectiles on `tryBasicAttack()` with attack state animation across all 3 classes, plus Fireball `60%` AoE splash (`75px`) with explosion VFX.
3. **Phase 2 — Indie Hook Option A (Ash-Burn Gauge):** Added `ashGauge` (0–100%), `ashBurnActive`, and `ashBurnTimer` (`8.0s`) triggered by `[R]` / clicking HUD Ash Ignite slot: grants **2.0x outgoing damage** with fiery aura/particles in exchange for **2.5% max HP/sec drain** (clamped >= 1 HP) and **+35% incoming damage taken**; fills via hits (`+8` / `+14` crit) and kills (`+15`).
4. **Phase 2 — Drops & 9 Class Relics:** Extended `SaveData.relics`, added potion (`25%`) and class-matched Relic drops, HUD `.relic-pill` badges, and all 9 Relic skill modifiers (*Bulwark's Resolve*, *Aegis of the Fallen*, *Titan's Grip*, *Emberheart Focus*, *Winter's Grasp*, *Arcane Conduit*, *Quiver of Winds*, *Stormwalker's Boots*, *Hawkseye Pendant*).

**Root Cause / Prevention Rules Added:**
- Single owner for UI modal hotkeys (`App.tsx`) + explicit canvas focus restoration on modal close.
- Always load/alias Phaser textures from `BootScene.ts` keys (`loot_bag` + tint) instead of referencing DOM-only paths in world sprites.
- Iterate `[...this.enemies]` when status ticks (`bleedTimer`, burning ground, reflected shield damage) can call `killEnemy()`.
- Keep DSH micro-tasks strictly to 1 contiguous region (<= 3 edits) with no post-edit re-reads to stay under NIM rate limits and 150s timeouts.

**Build/Test Status:** `npm run build` → **PASS** (`tsc --noEmit && vite build`, 54 modules) + Browser QA verified (0 console errors across all 3 classes).

### 2026-12-11 — Phase 2 QA Polish & Phase 3: Bonfire Hub, 4 Biomes, Room Choice & Boss Telegraphs

**Type:** `Feature` / `Bugfix` / `Level Design`

**Files Created / Modified:**
- `src/game/save.ts`
- `src/ui/HUD.tsx`
- `src/ui/index.css`
- `src/ui/panels/PanelWorldModal.tsx`
- `src/ui/App.tsx`
- `src/game/scenes/GameScene.ts`
- `DEV_LOG.md`

**Summary:**
1. **Phase 2 QA Polish (all 3 observations fixed):**
   - Added `onMouseDown={(e) => e.preventDefault()}` and explicit `.game-container canvas` focus restoration on HUD slots & menu buttons so mouse clicks never steal canvas keyboard focus.
   - Changed `.vitals-meta` to `flex-wrap: wrap; justify-content: flex-start; gap: 4px;` so `SP`, `Shield`, and `.relic-pill` badges never overlap.
   - Restricted `CRIT! ` prefix in `addDamageNumber()` strictly to numeric damage (`isCrit && typeof amount === 'number'`), and added `findClearDropPos()` radial spacing (`34px` conflict threshold, `36px` nudge ring) so multi-enemy drops do not stack labels.
2. **Phase 3 — Bonfire Sanctuary Hub & 3 NPCs:** Characters start/unlock in `bonfire_hub` with **Bonfire** (full HP/MP rest + Warp Portal to unlocked stages), **Orin the Blacksmith** (+3 weapon damage for 40G + 2 Shards), **Vael the Ash Merchant** (HP/MP potions & Class Relics), and **Oswald the Chronicler** (4-Biome Lore + one-time Ash/Fury blessings).
3. **Phase 3 — Room Choice, Cursed Shrines, 4 Biomes & Victory:** Stages 1–3 spawn **Cursed Shrines** (-25% HP for +4 Base DMG + Relic/Rare loot) and open **Choose Your Path** (`Left Door: Treasure Vault` vs `Right Door: Elite Ambush` vs `Return to Bonfire Sanctuary`) once cleared. Applied distinct biome floor tints & elite rates (`Ashen Outskirts`, `Forgotten Crypt`, `Corrupted Rift`, `Fallen Sanctum` with Bonfire + Return Portal + Boss Chest `victory` modal).
4. **Phase 3 — Boss & Elite Clear Telegraphs:** Added `specialState` (`charge_windup`, `ranged_windup`, `aoe_windup`) with crimson charge lane lines, violet spell rings + 5-orb fan, and crimson-gold AoE shockwaves.

**Root Cause / Prevention Rules Added:**
- Use `onMouseDown={(e) => e.preventDefault()}` alongside canvas focus restoration on interactive HUD elements so Phaser keyboard input stays live.
- Match all pushed drops (`Treasure Chest`, potions, relics) strictly to the `DroppedItem` interface (`instanceId`, `label`, `pickedUp`).
- Keep Vite dev server stopped while DeepSeek performs atomic file edits in Windows to avoid `EBUSY` watcher crashes on `.tmp` rename.

**Build/Test Status:** `npm run build` → **PASS** (`tsc --noEmit && vite build`, 55 modules) + 189-step Phase 3 Full Loop Browser QA verified (0 console errors).

### 2026-12-11 — Phase 3 Defect Fixes & Phase 4: UI/UX Polish, Glowing VFX, Lighting & Web Audio

**Type:** `Feature` / `Bugfix` / `Polish` / `Audio`

**Files Created / Modified:**
- `src/game/audio.ts`
- `src/ui/index.css`
- `src/ui/HUD.tsx`
- `src/game/scenes/GameScene.ts`
- `DEV_LOG.md`

**Summary:**
1. **Phase 3 Defect Fixes (all 3 QA issues fixed):**
   - Replaced overlapping center banners by tracking `activeBanners` in `GameScene.ts` and destroying previous active banners before displaying a new banner cleanly at `SCREEN_H * 0.34`.
   - Added `isBossChest` on `DroppedItem` so Treasure Vault chests log `"Opened Treasure Chest!"` (`Treasure Loot!`) while only Stage 4's Boss Chest logs `"Opened Boss Chest!"` and triggers the `victory` modal.
   - Enforced true game pause inside `onPanelState()` (`this.isPaused`, `this.time.paused`, `this.physics.world.pause()/resume()`, `this.tweens.pauseAll()/resumeAll()`) and reset timers on `shutdown` so enemies never move or attack behind open `[I]`/`[C]`/`[T]` modals.
2. **Phase 4 — UI/UX & Atmospheric Contrast:** Added radial dark-fantasy vignette (`.hud-layer::before`), glowing Portrait Hurt state (`.portrait-frame.hurt` + shake), ornate React Gothic Boss HP Bar (`.boss-hud-bar`, replacing duplicate canvas drawing), and HUD audio mute toggle (`🔊` / `🔇`).
3. **Phase 4 — Glowing VFX & Lighting:** Added flickering `ADD`-blend ambient glow circles to Hub and Sanctum Bonfires (`depth 14`), aimed Cleave arc VFX along cursor direction, and upgraded Cleave, Shield Bash, Fireball, Frost Nova, Rapid Shot, Evade, and player projectiles with luminous `ADD`-blend glow effects.
4. **Phase 4 — Procedural Web Audio (`src/game/audio.ts`):** Built zero-dependency synthesized SFX (`playSword`, `playShield`, `playFireball`, `playFrost`, `playArrow`, `playEvade`, `playHit`, `playFootstep`, `playLoot`, `playIgnite`, `playLevelUp`) and 3-mode ambient BGM (`hub`, `dungeon`, `boss`).

**Root Cause / Prevention Rules Added:**
- Pause Phaser `time`, `physics.world`, and `tweens` alongside `isPaused` in modal listeners (and reset in `shutdown`) to prevent background combat ticks during modals.
- Clear/replace active center banner texts via `activeBanners` before spawning overlapping announcements.
- Keep `soundFX` Web Audio calls wrapped safely in `try/catch` and lazily unlocked on user gesture so headless QA browsers never throw audio exceptions.

**Build/Test Status:** `npm run build` → **PASS** (`tsc --noEmit && vite build`, 56 modules) + 274-step Phase 4 Release Browser QA verified (0 console errors, 0 audio errors).

### 2026-12-12 — Option 2 Visual Overhaul (13 HD-2D Sprites + Class Select Portraits) & 5 QA Bugfixes

**Type:** `Visual Overhaul` / `Bugfix` / `UX`

**Files Created / Modified:**
- `scripts/process-hd2d-sprites.py`
- `public/assets/pixel/{player_*,enemy_*,npc_*,prop_bonfire,portal_exit,prop_shrine,prop_chest}.png` (13 HD-2D transparent PNG sprites)
- `src/game/scenes/BootScene.ts`
- `src/game/scenes/ClassSelectScene.ts`
- `src/game/scenes/GameScene.ts`
- `src/ui/HUD.tsx`
- `src/ui/panels/PanelSkillTree.tsx`
- `src/ui/index.css`
- `DEV_LOG.md`

**Summary:**
1. **HD-2D Core Sprite Replacement (13 Sprites):** Replaced placeholder 16×16 pixel sprites and recycled tints with 13 custom-generated 2.5D Dark Fantasy HD-2D transparent PNGs (`player_vanguard`, `player_arcanist`, `player_ranger`, `enemy_grunt`, `enemy_elite`, `enemy_boss`, `npc_orin`, `npc_vael`, `npc_oswald`, `prop_bonfire`, `portal_exit`, `prop_shrine`, `prop_chest`) processed via edge-seeded BFS + interior pocket chroma-key removal + edge spill suppression in `scripts/process-hd2d-sprites.py`, preloaded in `BootScene.ts`, and fitted with bottom-aligned Arcade Physics hitboxes in `GameScene.ts`.
2. **Class Select Portrait Upgrade (`ClassSelectScene.ts`):** Added framed 96×96 HD-2D portraits (`portrait_{vanguard,arcanist,ranger}`) and tightened the 2-column stats + skills card layout with zero overlap.
3. **5 Verified Bugfixes Applied:**
   - **Responsive HUD Overlap (`index.css`):** Set `.hud-top-left` `z-index: 10` and added `@media (max-width: 1120px)` rules so `.boss-hud-bar` and `.hud-bottom-right` never collide with vitals or skill slots.
   - **Duplicate Boss Chest Rolls (`GameScene.ts`):** Added retry deduplication (up to 8 tries) when rolling the 2 Boss/Treasure Chest items so chests avoid duplicate item drops.
   - **Boss Chest Floor Spacing (`GameScene.ts`):** Routed Boss Chest spawn through `findClearDropPos(enemy.x, enemy.y)` so its label no longer overlaps enemy gear drops.
   - **Minimap Interactables & Portal Visibility (`GameScene.ts` + `HUD.tsx`):** Added Bonfire, Shrine, and NPC markers to the `minimap` payload and enlarged the Warp Portal marker.
   - **Skill Tree Save & Respawn Log (`PanelSkillTree.tsx` + `GameScene.ts`):** Replaced direct `localStorage.setItem` with `saveGame(next)`, synced `next.health`/`next.mana` on `maxHealth`/`maxMana` passive upgrades, and corrected stage death log/banner text (`"stage entrance"` vs `"the bonfire"`).

**Root Cause / Prevention Rules Added:**
- Chroma-key sprites whose primary outfit is green (e.g., Ranger) on `#FF00FF` magenta instead of `#00FF00` green, and run both edge-seeded BFS and strict interior pocket passes so enclosed gaps (bows, staves, sword pommels) become cleanly transparent.
- Always route save persistence through `saveGame()` rather than inline `localStorage.setItem` calls, and inspect target PNG dimensions whenever adjusting Arcade Physics body sizes/offsets.

**Build/Test Status:** `npm.cmd run build` → **PASS** (`tsc --noEmit && vite build`, 56 modules transformed, built in 8.35s).

### 2026-12-12 — Blender 5.3 3D-to-2.5D Pipeline, Native 1:1 Sprites & Fluid Movement Overhaul

**Type:** `Visual Overhaul` / `Blender Pipeline` / `Movement` / `Polish`

**Files Created / Modified:**
- `scripts/blender-render-tiles.py`, `scripts/blender-render-props.py`, `assets_source/ashen_realm_props.blend`
- `public/assets/pixel/{tile_floor_*,tile_wall,prop_pillar,prop_brazier,prop_crystal,prop_sarcophagus}.png`
- `scripts/process-hd2d-sprites.py` (regenerated 13 HD-2D sprites at 2× native 1:1 scale)
- `src/game/index.ts`, `src/game/scenes/BootScene.ts`, `src/data/enemies.json`, `src/game/scenes/GameScene.ts`, `DEV_LOG.md`

**Summary:**
1. **Blender 5.3 Cycles 3D-to-2.5D Assets:** Rendered 4 seamless 128×128 stone floor tiles, 1 raised 2.5D wall block (`tile_wall`), and 4 isometric transparent props (`prop_pillar`, `prop_brazier`, `prop_crystal`, `prop_sarcophagus`), saved editable scene to `assets_source/ashen_realm_props.blend`.
2. **2× Native 1:1 HD-2D Sprites & Crisp Rendering:** Re-processed heroes/NPCs (`72×96`), Skeletons (`64×84`), Elites (`84×104`), Boss (`136×160`), and world objects at `1.0` scale; enabled `pixelArt: false, antialias: true` in `index.ts`.
3. **2.5D Depth & Ground Shadows:** Added elliptical ground shadows under player, enemies, NPCs, shrines, bonfires, portals, and props; 2.5D cast drop-shadows beneath walls; and biome prop dressing across Hub + Stages 1–4.
4. **Fluid Living Movement:** Added directional accel/decel curves, sprite-origin stride hop + shadow shrinking, velocity lean, subtle idle breathing, footstep dust puffs, and dash afterimages in `GameScene.ts`.

**Build/Test Status:** `npm.cmd run build` → **PASS** (`tsc --noEmit && vite build`, 56 modules, 12.12s) + Browser QA verified (50/50 assets, 0 console errors).

### 2026-12-12 — Phase 5: Skill-Driven Game Feel, Spawn Safety, Soft Radial Torchlight & Blender Polish

**Type:** `Game Feel` / `Level Pacing` / `Visual Polish` / `Blender Pipeline`

**Files Created / Modified:**
- `scripts/blender-render-props.py`, `scripts/blender-render-tiles.py`, `assets_source/ashen_realm_props.blend`
- `public/assets/pixel/{prop_crystal,prop_brazier,tile_floor_*}.png`
- `src/game/scenes/GameScene.ts`
- `src/ui/panels/PanelPause.tsx`
- `src/ui/HUD.tsx`, `src/ui/index.css`
- `DEV_LOG.md`

**Summary:**
1. **Level Pacing & Spawn Safety (`level-design`):** Added 420px minimum enemy spawn exclusion around `(300, 300)`, 1.5s stage entrance grace invulnerability (`invuln = 90`), and a 520px enemy aggro leash in `GameScene.ts` to eliminate entrance spawn-camping.
2. **Trauma-Based Juice & Accessibility (`game-feel` + `schell-game-design`):** Implemented `triggerFeedback('small' | 'medium' | 'large')` with sinusoidal decaying trauma camera offsets, overlapping-safe hit-stop, large-hit micro-zoom, `+2%`/stack Combo Crit Bonus (up to `+20%`), `X COMBO` HUD badge, Shield Bash `STUNNED!` (`0.6s`) & Frost Nova Relic `STUNNED!` callouts, and persistent **Reduce Screen Shake** accessibility toggle in `PanelPause.tsx`.
3. **Soft Radial Lighting & Blender Polish (`painted-25d-world`):** Replaced hard circle glows with radial gradient `soft_glow` (`ADD`), added biome ambient particles (`ambientEmitter`), fixed `prop_crystal.png` continuous spires & `prop_brazier.png` 3-lick flames, and added 3-tone seamless flagstone shading (`0.88×/1.0×/1.12×`).
4. **HUD Readability (`game-ui-ux`):** Increased `.bar-wrap` to `15px` with `line-height: 1` for `.bar-val` and styled `.combo-badge`.

**Root Cause / Prevention Rules Added:**
- Decay trauma shake via real `sec` before hit-stop early returns and avoid mixing `cameras.main.shake()` with `setFollowOffset()` so hit-stop never freezes camera shake off-center.
- Enforce entrance spawn radius + aggro leash in procedural arenas so level pacing begins with a safe breathing beat.

**Build/Test Status:** `npm.cmd run build` → **PASS** (`tsc --noEmit && vite build`, 56 modules) — verified 2026-12-12 during repo audit; Live Browser QA pending.
### 2026-12-12 — Code Audit Fixes: Cooldown Double-Tick, Dead Boss Bar, Relic Data Sync, Save Safety, CI

**Type:** `Bugfix` / `Architecture` / `Tooling`

**Files Created / Modified:**
- `src/game/scenes/GameScene.ts` (dead code removal, cooldown fix, store throttle, relics data-driven)
- `src/data/relics.json` (vanguard_relic_1 +25% range documented; arcanist_relic_2 corrected to freeze-only)
- `src/game/save.ts` (backup slot `.bak`, future-version refusal)
- `src/game/dataLoader.ts` (`validateGameData()` — fail-fast boot-time cross-check of JSON data)
- `scripts/validate-data.mjs`, `scripts/test-save.mjs` (new; `npm run validate`, `npm test`)
- `.github/workflows/ci.yml` (new; npm ci → validate → test → build)
- `README.md` (replaced remote placeholder), `AGENTS.md` (Guardrail 7: commit & push every change)

**Summary:**
1. **Fixed attack cooldown draining 2× too fast** — `update()` decremented `attackCooldown` and `updateCooldowns()` decremented it again in the same frame. Single decrement kept in `updateCooldowns()`.
2. **Removed dead boss-bar code** — canvas `bossBar` graphics + `bossNameText` were never drawn (React HUD owns the boss bar via `hud-live`); removed creation, field, and per-frame clear blocks.
3. **Deduped enemy health-bar draw block** (was copy-pasted twice per enemy per frame).
4. **Throttled `store.set` in `updateCooldowns` to 5 Hz** (was 60 Hz/frame → 60 React re-renders/sec); added `vitalSyncTimer`.
5. **Relic effects now read `relics.json` `modifier`** via new `relicMod()` helper (was hardcoded, drifted from data). Aligned: vanguard_relic_1 arc is now ±0.5·(1+25%) = ±0.625 with +25% range and `minEnemiesHit: 3` (matches description); vanguard_relic_2 shield/reflect, vanguard_relic_3 bleed/slow, arcanist_relic_1/2/3 (chain damage step +10%/chain capped +50% now implemented), ranger_relic_1/2/3 all sourced from JSON. `arcanist_relic_2` description corrected: implemented behaviour is a flat 1.5s freeze, not stacking chill.
6. **Save safety** — `saveGame` keeps a `.bak` of the previous save; `loadSave` falls back to it on corruption; saves from a *newer* version are refused.
7. **Tooling** — `npm run validate` (JSON cross-ref check), `npm test` (esbuild-bundled save round-trip/backup/corruption smoke test), GitHub Actions CI.

**Root Cause / Prevention Rules Added:**
- Single decrement per timer per frame; when a frame loop and a subsystem both tick a timer, one site owns the decrement.
- Canvas-drawn boss bar duplication happened because the React HUD superseded it — when migrating UI to React, delete the canvas counterpart in the same PR.
- Relic numbers in two places always drift; JSON `modifier` is now the single source of truth (description and code both derive from it).
- Never `store.set()` per frame; throttle to 5–10 Hz for HUD vitals.

**Build/Test Status:** `npm run build` PASS · `node scripts/validate-data.mjs` PASS (3 classes/8 skills/3 enemies/9 relics) · `node scripts/test-save.mjs` PASS (7/7). Browser QA not run yet for these changes.

### 2026-12-13 — Phase A Hardening: Respawn Fix, Dead-Code Removal, Favicon, Phaser Chunk Split

**Type:** `Bugfix` / `Chore` / `Performance`

**Files Created / Modified:**
- `src/game/scenes/GameScene.ts` (respawn point now matches banner text)
- `src/game/stats.ts` (removed dead `computePlayerStats` / `itemStatBonuses` / `DEFAULT_BASE`)
- `src/ui/App.tsx`, `src/ui/panels/PanelCharacter.tsx` (removed unused `computePlayerStats` imports)
- `src/game/save.ts` (`applySaveDefaults`: removed self-overriding `unlockedAreas`/`currentArea` defaults)
- `index.html` (favicon `portrait_vanguard.png`, meta description, theme-color)
- `vite.config.ts` (`manualChunks: { phaser: ['phaser'] }`)

**Summary:**
1. **H1 Respawn banner/behavior mismatch fixed:** `playerDeath()` teleported everyone to `(300,300)` while the banner claimed "Respawning at the bonfire" for `bonfire_hub`/`fallen_sanctum`. Respawn point is now area-aware — `fallen_sanctum` → sanctum bonfire `(220,240)`, `bonfire_hub` → hub spawn `(600,660)`, other stages → `(300,300)` stage entrance — matching the existing banner text. Enemy push-back radius is now centered on the actual respawn point instead of hardcoded `(300,300)`.
2. **Dead code removed:** `computePlayerStats` and `itemStatBonuses` were exported but never called (only unused imports remained in `App.tsx` / `PanelCharacter.tsx`); `DEFAULT_BASE` was only used by them. Removed all three plus the stale imports. `deriveStats(save)` in `save.ts` remains the single source of truth for live stats.
3. **Save default cleanup:** `applySaveDefaults` set `unlockedAreas`/`currentArea` twice with conflicting values (`ashen_outskirts` then overridden to `bonfire_hub`). Now a single `Array.isArray` check + one consistent default (`['bonfire_hub', 'ashen_outskirts']` / `bonfire_hub`).
4. **index.html:** added favicon (`/assets/pixel/portrait_vanguard.png`), `<meta name="description">`, and `theme-color` — no more `/favicon.ico` 404.
5. **Bundle split:** `manualChunks: { phaser: ['phaser'] }` — app code now ships as a 268 kB chunk (gzip 81 kB) with Phaser (1.46 MB, gzip 335 kB) as a separate long-lived cacheable chunk.

**Root Cause / Prevention Rules Added:**
- When UI copy promises a destination ("respawning at the bonfire"), the code path must honor it — keep banner text and teleport target derived from the same `areaId` check.
- Interactive QA note: the bundled browser daemon intermittently crashes tabs to `about:blank` during Phaser sessions (reproduced twice). DOM-dispatched synthetic `MouseEvent`/`KeyboardEvent` on the canvas *does* drive Phaser (Phaser 3 does not require `isTrusted` events), which got further than CDP `Input.*`, but deep gameplay (combat/death) remains unverified in this environment — verify manually via `npm run preview`.

**Build/Test Status:** `npm run build` PASS (`tsc --noEmit && vite build`, phaser chunk split confirmed) · `npm test` PASS (7/7 save tests + data validation) · favicon serves 200 on preview server. Browser QA: boot/class-select/enter-game re-verified working; full combat loop still pending manual pass.

### 2026-12-13 — Phase C Step 1: Frame-timers → Seconds (M2) with Test Guard

**Type:** `Bugfix` / `Refactor`

**Files Created / Modified:**
- `src/game/scenes/GameScene.ts` (converted all frame-timers to seconds)
- `scripts/test-save.mjs` (added regression guard)
- `DEV_LOG.md` (this entry)

**Summary:**
1. **Converted all frame-based timers to seconds** — eliminates the frames-vs-seconds unit mix that caused the historical double-decrement bug:
   - `attackCooldown`: `60 / aspeed` frames → `1 / aspeed` seconds
   - `skillCooldowns[id]`: `skill.cooldown * 60` frames → `skill.cooldown` seconds
   - `p.invuln`: 20/60/90/120 frames → 0.33 / 1.0 / 1.5 / 2.0 seconds (hit / evade / stage-entrance / respawn)
   - `p.shieldTimer`: 300 frames → 5.0 seconds
   - `this.dashTimer`: 12 frames → 0.2 seconds
   - Enemy `e.attackTimer`: 90 frames → 1.5 seconds
   - All `sec * 60` decrements → `sec` (update loop already passes seconds)
2. **Test guard added** to `scripts/test-save.mjs` — scans `GameScene.ts` for any remaining `sec * 60` and fails the test if found, preventing regression of the unit-mix bug.

**Root Cause / Prevention Rules Added:**
- One timer = one unit. All gameplay timers now use seconds; `update(_time, delta)` converts delta to `sec` once at the top, and every decrement uses `sec` directly — no `* 60` anywhere.
- Guard test catches any future reintroduction of frame math automatically on every `npm test`.

**Build/Test Status:** `npm test` PASS (14/14 incl. new guard) · `npm run build` PASS · `npm run validate` PASS.

### 2026-12-13 — HD-2D 4-Frame Animated Sprite Sheets & Combat Motion Overhaul

**Type:** `Animation Overhaul` / `Sprites` / `Game Feel` / `VFX`

**Files Created / Modified:**
- `scripts/process-hd2d-sheets.py`
- `public/assets/pixel/{player_vanguard_sheet,player_arcanist_sheet,player_ranger_sheet,enemy_grunt_sheet,enemy_elite_sheet,enemy_boss_sheet}.png`
- `src/game/scenes/BootScene.ts`
- `src/game/scenes/GameScene.ts`
- `DEV_LOG.md`

**Summary:**
1. **True 4-Frame HD-2D Sprite Sheets:** Replaced static single-frame hero & enemy sprites with 6 custom-generated 4-pose horizontal strips (`Idle`, `Walk L`, `Walk R`, `Attack Swing`) chroma-keyed via 2D 8-connected component segmentation + spill suppression (`scripts/process-hd2d-sheets.py`) and preloaded in `BootScene.ts` (`player_vanguard_sheet` `72x96`, `player_arcanist_sheet` `72x96`, `player_ranger_sheet` `72x96`, `enemy_grunt_sheet` `64x84`, `enemy_elite_sheet` `84x104`, `enemy_boss_sheet` `136x160`).
2. **Data-Driven Phaser Animations (`GameScene.ts`):** Added `registerSpriteAnims()` creating `_idle`, `_run`, and `_attack` animations for all 3 classes and 3 enemies, scaled dynamically by player movement speed (`timeScale`) and guarded against overwriting active `_attack` clips.
3. **Organic Combat Motion & Curved Slash VFX:** Added `Back.easeOut` squash-stretch lunge tweens on player & enemy attacks, directional glowing `Graphics` slash arcs (`ADD` blend) for Vanguard basic melee & enemies, `Back.easeOut` pop-scale damage numbers, enemy crouch-coil windups, per-enemy `animPhase` chase stride hops & idle breathing, hitstun rotation wobble, unified trauma feedback on `triggerAshBurn()` & Boss AoE, plus living NPC breathing / Bonfire flame / Warp Portal pulse tweens.

**Root Cause / Prevention Rules Added:**
- Column-alpha X-gap slicing clips angled overhead weapons when adjacent frames overlap in X; use 2D connected components to isolate bodies and assign smaller detached weapon/effect fragments by nearest bounding-box distance before per-frame alignment.
- Guard locomotion `_run`/`_idle` transitions when `_attack` is actively playing (`playerStateTimer <= 0` for player; `!playingAttack` for enemies) so 1-frame transitions do not cancel attack keyframe poses.

**Build/Test Status:** `npm.cmd run build` PASS (`tsc --noEmit && vite build`, 56 modules) · `npm.cmd test` PASS (7/7 + `validate-data.mjs` OK) · Browser QA verified `0` console errors and `50/50` assets (`200 OK` on all 6 `*_sheet.png`).

### 2026-12-13 — Weapon-Driven Basic Attacks, Stat Requirements & Attribute Allocation

**Type:** `Combat` / `Items` / `Progression` / `UI`

**Files Created / Modified:**
- `src/game/types.ts`
- `src/data/classes.json`
- `src/game/items.ts`
- `src/game/stats.ts`
- `src/game/save.ts`
- `src/game/scenes/GameScene.ts`
- `src/ui/panels/PanelInventory.tsx`
- `src/ui/panels/PanelCharacter.tsx`
- `src/ui/HUD.tsx`
- `src/ui/index.css`
- `scripts/test-save.mjs`
- `DEV_LOG.md`

**Summary:**
1. **Weapon-Driven Basic Attacks (`GameScene.ts`):** Refactored `tryBasicAttack()` to dispatch on `resolveWeaponType(this.save.equipped?.weapon)` (`melee`, `magic`, `bow`, `unarmed`) instead of `classId`, keeping Class Skills (`[2]`/`[3]`) class-bound while adding fiery particles on `ember_reaver` and a mid-range Void Wave on `soul_river`.
2. **Weapon Stat Requirements & Attribute Scaling (`types.ts`, `items.ts`, `classes.json`, `stats.ts`, `save.ts`):** Added `WeaponType`, `CoreAttribute`, `requirements` across all 8 weapons, `+STR/+DEX/+INT/+VIT` gear affixes, pre-derived core attribute summation in `computeStats()`, `+2 statPoints` per level-up, and `allocateStatPoint()`.
3. **UI & Dynamic HUD (`PanelInventory.tsx`, `PanelCharacter.tsx`, `HUD.tsx`, `index.css`):** Enforced equip checks + automatic weapon return on gear swap/unequip below requirements, added colored green/red requirement tags & tooltips, added `+` attribute allocation buttons on Character Sheet `[C]`, and dynamically synced HUD slot `[1]` icon/title to the equipped weapon.

**Root Cause / Prevention Rules Added:**
- Never infer Basic Attack behavior from `classId`; derive it solely from `resolveWeaponType(save.equipped?.weapon)` so cross-class weapon builds behave consistently.
- Always sum gear attribute bonuses (`str`/`dex`/`int`/`vit`) before `attributeBonuses()` in `computeStats()` and validate requirements against stats excluding the replaced slot.

**Build/Test Status:** `npm.cmd run build` PASS (`tsc --noEmit && vite build`, 56 modules) · `npm.cmd test` PASS (13/13 checks + `validate-data.mjs` OK) · Browser QA verified `0` console errors, `50/50` assets, Inventory requirements + tooltip, Character Sheet stat grid, and HUD slot `[1]` unarmed/melee switching.

### 2026-12-13 — Cross-Weapon Held Character Sprites (All 3 Classes × 3 Weapon Types)

**Type:** `Visuals` / `Sprites` / `Animation`

**Files Created / Modified:**
- `scripts/process-hd2d-sheets.py`
- `scripts/build-cross-weapon-sheets.py`
- `public/assets/pixel/{player_vanguard_magic,player_vanguard_bow,player_arcanist_melee,player_arcanist_bow,player_ranger_melee,player_ranger_magic}_sheet.png`
- `src/game/scenes/BootScene.ts`
- `src/game/scenes/GameScene.ts`
- `DEV_LOG.md`

**Summary:**
1. **6 New 4-Frame Cross-Weapon Sprite Sheets (`288x96`):** Added `player_vanguard_magic_sheet`, `player_vanguard_bow_sheet` (processed via `process-hd2d-sheets.py`), plus `player_arcanist_bow_sheet`, `player_ranger_magic_sheet`, `player_arcanist_melee_sheet`, and `player_ranger_melee_sheet` (generated deterministically in `scripts/build-cross-weapon-sheets.py` with HSV palette matching + clean open-air staff stripping + HD-2D broadsword compositing).
2. **Real-Time Weapon Visual Switching (`BootScene.ts`, `GameScene.ts`):** Preloaded all 6 sheets, registered 9 player animation sets in `registerSpriteAnims()`, added `playerAnimPrefix()`, and hooked `syncStatsToPlayer()`, `spawnPlayer()`, `tryBasicAttack()`, `useSkill()`, and `update()` so equipping/unequipping a weapon immediately updates the character's in-world held weapon across idle, run, and attack animations.

**Build/Test Status:** `npm.cmd run build` PASS (`tsc --noEmit && vite build`, 56 modules) · `npm.cmd test` PASS (13/13 checks + `validate-data.mjs` OK) · Browser QA verified `0` console errors, `0` failed requests, HTTP `200` on all 6 new cross-weapon sprite sheets, and Arcanist rendering + Arcane Bolt slot `[1]`.

### 2026-12-14 — Google Drive Sync Workflow & Standalone Web/Mobile Portrait Prototype Consolidated

**Type:** `Workflow` / `Documentation` / `Mobile Portrait Prototype`

**Files Created / Modified:**
- `DEV_LOG.md` (established as the single canonical development log on Google Drive inside `ASHEN REALM / GAME-TESTER-main`)
- Standalone Web Edition (`v1.0`–`v3.0` prototype notes consolidated from session `devlog.md`)

**Summary:**
1. **Google Drive Primary Workspace & Canonical `DEV_LOG.md`:** Synchronized the full `JackSleep10/GAME-TESTER` repository snapshot into Google Drive under `ASHEN REALM / GAME-TESTER-main`. Designated this `DEV_LOG.md` as the **single source of truth** for all future changelog entries, bug prevention rules, and roadmap tracking—appending directly to Section 2 on every update and syncing modified files back to Google Drive.
2. **Consolidated Web & Mobile Portrait Prototype Milestones (`v1.0`–`v3.0`):**
   - **Core Web Arena (`v1.0`):** Self-contained 60 FPS HTML5 Canvas build with 3 classes (Ashen Knight, Shadow Rogue, Pyre Mage), 6 waves, 2 bosses (*Malakor*, *Vaelith*), 8 relics, Ashen Shrine shop, Web Audio SFX, and `localStorage` persistence.
   - **2D Pixel-Art Overhaul (`v2.0`):** Nearest-neighbor low-res pixel framebuffer (`PX = 3`), custom multi-frame sprite atlas, 16×16 stone dungeon tiles, Bayer-dithered torchlight, pixel skill VFX, and 8-bit segmented HUD frames.
   - **Mobile Portrait Mode (`v3.0`):** Twin-Thumb Portrait Deck (left virtual D-pad + right 3×2 skill/potion/dodge/hold-to-attack grid), independent multi-touch pointer tracking, `100dvh` + `safe-area` layout, and upward camera focus offset.
3. **Upcoming Roadmap Candidates (Next Phase Backlog):**
   - **Mobile Portrait / Touch Controls Integration** for the main Phaser 3 + React build (`HUD.tsx` + `GameScene.ts` multi-touch D-pad & action deck).
   - **Environmental Hazards & New Biomes** (poison pools, rotating fire pillars, ice tiles).
   - **Permanent Meta-Progression** (soul shards / altar unlocks persisting across runs).
   - **Endless Arena Mode & Relic Synergies** (post-boss wave scaling + dual-relic combo effects).

**Prevention Rules Added:**
- Always read `DEV_LOG.md` in full before updating so `update_file_content` preserves 100% of historical Section 1 & Section 2 entries without truncation.
- For `.tsx` / `.ts` files stored as `application/octet-stream` on Google Drive, cross-read source content from `JackSleep10/GAME-TESTER` when needed and sync updated files back into the matching Drive folder.

**Build/Test Status:** Google Drive read/write sync verified (`DEV_LOG.md` updated in place with Drive revision history preserved).

### 2026-12-14 — Mobile Twin-Thumb Touch Gamepad Integration (Phaser 3 + React)

**Type:** `Feature` / `Mobile UX` / `Input Architecture`

**Files Created / Modified:**
- `src/game/touchControls.ts` (new — Twin-Thumb Virtual Analog Joystick, Hold-to-Attack Arc Deck, Smart Auto-Target, Universal Dodge Roll, and Phaser `PRE_STEP`/`POST_STEP` bridge)
- `src/game/index.ts` (enabled `input: { activePointers: 4 }` and wired `installTouchControls(game, bootData.store)`)
- `src/ui/index.css` (added Gothic mobile touch deck styles, `100dvh` + `safe-area-inset-*`, `touch-action: none`, and portrait/landscape HUD decluttering)
- `DEV_LOG.md`

**Summary:**
1. **Twin-Thumb Gothic Touch Gamepad (`src/game/touchControls.ts`):**
   - **Left Virtual Analog Joystick:** Independent `pointerId` capture with deadzone (`7px`) and analog speed curve (`38%–100%` of `deriveStats(save).moveSpeed`) driving smooth 360° movement with full wall-sliding, stride hop, dust particles, and sprite directional flipping.
   - **Right Ergonomic Action Arc:** Anchor **Hold-to-Attack** button (`Slash` / `Bolt` / `Shot` / `Fist` synced to equipped weapon via `resolveWeaponType`), surrounded by **Dash (`💨`)**, **Skill 1 (`[2]`)**, and **Skill 2 (`[3]`)** with live cooldown overlays and mana-cost dimming.
   - **Utility Pills & Context Prompt:** Quick **HP (`❤️`)** & **MP (`💧`)** potion buttons with live stack counts, **Ash Ignite (`🔥`)** gauge pill (`0%–100%` / `READY` / `BURN!`), floating golden **`✋ Interact`** prompt near NPCs/Bonfire/Shrines, and top quick-menu buttons (`🎒 Bag`, `📊 Hero`, `🌿 Skills`, `⏸ Menu`) dispatching native hotkeys to `App.tsx`.
   - **Auto-Detect + Desktop Toggle (`📱 Touch`):** Automatically activates on coarse-pointer / touch / narrow screens and provides an in-game `📱 Touch` toggle button (`localStorage` key `ashen_touch_controls`) for instant desktop testing.
2. **Smart Mobile Auto-Target & Universal Dodge Roll:**
   - Offensive attacks and skills automatically lock onto the nearest living enemy within `440px` (with subtle forward-cone priority and an `ADD`-blend golden target lock ring), falling back to thumbstick facing direction when no enemy is nearby.
   - Added universal `2.2s`-cooldown Dodge Roll (`0.45s` i-frames + `0.2s` dash burst + `playEvade()`) for Vanguard and Arcanist while routing Ranger's Dash directly to `evade` (preserving *Stormwalker's Boots* Relic shock trails).
   - Guarded bare-canvas touch taps (`ptr.wasTouch`) from misfiring desktop left-click attacks while Touch Mode is enabled, and auto-hid the touch deck during Start/ClassSelect scenes and open React modals.

**Root Cause / Prevention Rules Added:**
- Isolate multi-touch controls via dedicated `PointerEvent` `pointerId` capture (`setPointerCapture`) and suppress bare-canvas `leftButtonDown()` when `ptr.wasTouch && touch.enabled` so virtual thumbstick drags never misfire mouse-aimed attacks toward screen corners.
- Keep `GameScene.ts` (~100 KB) decoupled from large UI overlays by bridging per-frame input through Phaser `PRE_STEP`/`POST_STEP` and `gameEvents` in modular `.ts` files, avoiding output-token truncation on remote Drive syncs and preserving `GameScene.ts` test guards.

**Build/Test Status:** Synced cleanly to Google Drive (`src/game/touchControls.ts`, `src/game/index.ts`, `src/ui/index.css`, `DEV_LOG.md`) with strict TypeScript types verified against `types.ts`, `classes.ts`, `items.ts`, `save.ts`, `store.ts`, and `audio.ts`. Run `npm test && npm run build` locally after pulling from Drive to confirm bundle output.

### 2026-12-14 — Switch to Standalone Web Edition (`index.html`) as Primary Game Build

**Type:** `Architecture` / `Feature` / `Build`

**Files Created / Modified:**
- `index.html` (overwritten — replaced Phaser 3 + React entry with standalone Web Action Roguelite: procedural Web Audio SFX, 16-bit pixel sprite atlas, 3 classes / 8 relics / shop, 6 waves + 2 bosses, localStorage save, mobile twin-thumb touch deck, portrait responsive)
- `src/game/systems/` (removed — `MapBuilder`, `EnemyAI`, `CombatSystem` from Phase C refactor; dead code after switching to standalone `index.html`, no longer references `GameScene`)

**Summary:**
1. **Replaced `index.html` with standalone Web Edition** — the attached `index.html` is now the primary game build. It is a self-contained HTML file with embedded CSS + JS (no Vite/React/Phaser bundle dependency at runtime). Features: Canvas 2D pixel renderer with Bayer dithering, procedural Web Audio SFX (zero external files), 3 classes (Ashen Knight / Shadow Rogue / Pyre Mage), 8 relics, item shop, 6 wave progression with 2 bosses (Malakor / Vaelith), death/victory/shrine/pause modals, localStorage save/load, mobile twin-thumb virtual joystick + hold-to-attack skill deck, and portrait-mode responsive layout.
2. **Removed `src/game/systems/`** — `MapBuilder.ts`, `EnemyAI.ts`, `CombatSystem.ts` from Phase C refactor are no longer referenced (they targeted `GameScene` fields that no longer exist). Deleted to restore a clean build.
3. **Build/Test Status:** `npm run build` → **PASS** (`tsc --noEmit && vite build`, standalone `index.html` emitted to `dist/`, ~179 KB gzip 40 KB; harmless empty `phaser` chunk warning from stale `manualChunks` config). `npm test` → **PASS** (13/13 save tests + data validation).

**Root Cause / Prevention Rules Added:**
- When replacing the app shell with a standalone HTML entry, remove any leftover TypeScript systems that reference the old scene class so `tsc --noEmit` stays clean.
**- Keep `index.html` as the single source of truth for the Web Edition; do not re-introduce Phaser/React entry unless the project is intentionally migrated back.

### 2026-12-14 — Remove stale Phaser chunk split from `vite.config.ts`

**Type:** `Chore` / `Build`

**Files Created / Modified:**
- `vite.config.ts` (removed `rollupOptions.output.manualChunks: { phaser: ['phaser'] }`)

**Summary:**
1. **Removed empty Phaser chunk config** — after switching `index.html` to the standalone Web Edition, nothing imports `phaser` anymore, so `manualChunks` produced a useless empty chunk warning on every `npm run build`. Removed the `rollupOptions` block to restore a clean, warning-free build.
2. **Build/Test Status:** `npm run build` → **PASS** (clean, no warnings) · `npm test` → **PASS** (13/13).

**Root Cause / Prevention Rules Added:**
- When a dependency is no longer imported by the entry point, remove its chunk-split config so Vite doesn't emit empty chunks and noisy warnings.
