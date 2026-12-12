---
name: ashen-game-architect
description: Master architecture, phase roadmap, data-driven JSON rules, and bug-prevention workflow for ASHEN REALM: Echoes of the Forsaken.
---

# ASHEN GAME ARCHITECT Skill

## 5-Phase Development Roadmap

| Phase | Name | Focus | Acceptance Criteria (must finish & verify before advancing) |
|-------|------|-------|-------------------------------------------------------------|
| **Phase 0** | **Foundation & Data Architecture** | Project scaffolding, data-driven JSON files, dataLoader, base classes, BootScene, dev logging | • All JSON data files exist (`classes.json`, `skills.json`, `enemies.json`, `relics.json`)<br>• `dataLoader.ts` loads & validates all JSON at boot<br>• `classes.ts` reads from JSON (no hardcoded stats)<br>• `BootScene.ts` loads assets & transitions to ClassSelectScene<br>• `DEV_LOG.md` created with Bug Prevention Register + Phase 0 entry<br>• `AGENTS.md` updated with `ashen-game-architect` skill + Guardrail #6<br>• `npm run build` passes with zero errors |
| **Phase 1** | **Vertical Slice: Core Combat & Game Feel** | Player movement, basic attack, hitstop, camera shake, one enemy type, one biome tile | • Player moves with wall-slide collision (Phaser Arcade Physics)<br>• Basic attack with hitstop (80–120ms) + camera shake on hit<br>• One enemy (e.g., `hollow_walker`) patrols, chases, damages player<br>• Damage numbers & hit VFX appear<br>• `DEV_LOG.md` appended with Phase 1 changes<br>• `npm run build` passes |
| **Phase 2** | **All 3 Classes, Indie Hook & Relic System** | Warrior / Ranger / Mage classes, Skill Trees, Relic drops & synergies, "Echo Memory" hook | • 3 classes selectable in ClassSelectScene with distinct stats/skills<br>• Skill Tree panel functional (unlock nodes, passives apply via `deriveStats`)<br>• Relic system: drops, inventory, equip, synergies (JSON-driven)<br>• "Echo Memory" mechanic: on death, retain 1 relic + XP bonus for next run<br>• `DEV_LOG.md` appended<br>• `npm run build` passes |
| **Phase 3** | **Dungeon Loop, 4 Biomes & Boss Fight** | Procedural dungeon generation, 4 themed biomes, portal flow, boss arena | • 4 biomes (Ashen Wastes, Weeping Caverns, Blighted Grove, Obsidian Citadel) with unique tiles/enemies<br>• Dungeon generator: rooms + corridors + safe spawn/portal buffer (90px)<br>• Portal flow: clear room → portal spawns → next zone<br>• Boss fight with telegraphing, phases, relic drop<br>• `DEV_LOG.md` appended<br>• `npm run build` passes |
| **Phase 4** | **UI/UX, Visual Polish, Audio & Release** | Gothic HUD, menus, inventory, skill tree, pause, pixel art polish, SFX/music, build | • All UI panels (HUD, Inventory, Character, Skill Tree, Pause) polished & responsive<br>• HD-2D pixel art integrated (parallax, normal maps, lighting)<br>• Audio: combat SFX, ambient, boss music, UI sounds<br>• LocalStorage save/load with migrations (`save-systems`)<br>• `npm run build` passes; production bundle ready |

**Rule:** Finish and verify each Phase's Acceptance Criteria **before advancing** to the next Phase.

---

## Data-Driven Architecture Rule

**Never hardcode** the following in scene scripts or logic files:
- Class base stats (health, mana, damage, speed, etc.)
- Skill multipliers, cooldowns, mana costs, scaling per level
- Enemy stats, scaling formulas, AI parameters, drop tables
- Relic effects, rarities, affix pools, synergy definitions

**Instead:** Define all of the above in `src/data/*.json` files and read them exclusively via `src/game/dataLoader.ts`. The `dataLoader` provides typed accessors (e.g., `getClassData('warrior')`, `getSkillData('whirlwind')`, `getEnemyData('hollow_walker')`, `getRelicData('ashen_heart')`). Scene scripts import from `dataLoader`, not from JSON directly.

---

## Mandatory Change & Bug Logging Rule

**Before editing any file:** Read `DEV_LOG.md` (project root) to review known bugs and prevention rules.

**After every fix, feature addition, or bug discovery:** Append a structured entry to `DEV_LOG.md` under **Section 2: Development Changelog** with:
- **Date** (YYYY-MM-DD)
- **Phase** reference
- **Type**: `Feature` | `Bug Fix` | `Bug Discovery` | `Refactor` | `Architecture`
- **Files Changed**: list of modified files
- **Root Cause** (for bugs): concise explanation of why the bug occurred
- **Prevention Rule**: actionable rule to prevent regression (added to Section 1 if new)
- **Build/Test Status**: `npm run build` result (pass/fail) and any manual test notes

This creates a permanent, searchable institutional memory for the project.