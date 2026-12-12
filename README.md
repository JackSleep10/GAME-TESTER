# ASHEN REALM — Echoes of the Forsaken

2.5D dark-fantasy HD-2D action-RPG. Phaser 3 + React + TypeScript + Vite.

Survive four hostile biomes, manage build-defining relics and an Ash-Burn
risk/reward gauge, and push from the Bonfire Sanctuary to the Fallen Sanctum.

## Quick start

```bash
npm ci
npm run dev       # dev server on http://localhost:5173
```

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Vite dev server |
| `npm run build` | `tsc --noEmit && vite build` → `dist/` |
| `npm run validate` | Cross-check `src/data/*.json` (classes/skills/enemies/relics) |
| `npm test` | Save-system round-trip smoke test + data validation |

## Layout

- `src/game/scenes/` — Phaser scenes (`BootScene`, `ClassSelectScene`, `GameScene`)
- `src/game/` — engine-agnostic logic: `save.ts` (persistence), `stats.ts`, `items.ts`, `dataLoader.ts` (typed JSON + validation)
- `src/ui/` — React HUD + panels (inventory, character, skill tree, pause)
- `src/data/*.json` — data-driven content: classes, skills, enemies, relics
- `public/assets/pixel/` — HD-2D sprites/tiles/icons
- `scripts/` — asset pipelines (Blender/Python), `validate-data.mjs`, `test-save.mjs`
- `.agents/skills/` — project-specific agent skills; `AGENTS.md` — agent instructions
- `DEV_LOG.md` — mandatory change log (read before editing; log every change)

## Conventions

- Stats flow through `deriveStats(save)` in `src/game/save.ts` — never hardcode.
- Vitals use `??` (nullish), never `||`.
- `update(_time, delta)` with clamped frame time; Phaser scenes clean up on `shutdown`.
- Log every change in `DEV_LOG.md` and commit + push after each work session.

See `AGENTS.md` for the full guardrail list and `DEV_LOG.md` for history.
