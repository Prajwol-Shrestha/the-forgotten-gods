# Stage 3 — Foundation results

**Status:** Complete, awaiting review · 2026-12-26 · branch `stage-3-foundation`
Scope per roadmap Stage 3 and D-47; authorised by D-49.

## Gate

| Gate item | Result | Evidence |
|---|---|---|
| Greybox zone round-trips ×5, no leaks | **Pass** | Dev panel → Session → *leak check ×5*: geometries 10→10, textures 4→4, shader programs 5→5, scene children 2→2, event handlers 0→0, cache refs 1→1. Old zone roots reclaimed by GC: 3/5 to 5/5 (best effort; the browser picks when to collect) |
| Save fixtures pass | **Pass** | `save.test.ts` (10 tests: v1 fixture, legacy rename, damaged, newer, too-old, invalid position, backup fallback). In-game: save → change → load restores fact and position exactly (263-byte save) |
| Validator reports a deliberately broken GLB correctly | **Pass** | `levels.test.ts` checks all 8 expected issues in `broken_zone.glb` (built in Blender). In-game, broken hooks are disabled and marked red |

`npm test`: **54/54**. `tsc` clean. `npm run build` OK; no dev code in the bundle.

## What was built

| Area | Notes |
|---|---|
| Facts, conditions, event bus | Typed registry; `Session` owns them in the running game |
| Saves | Versioned envelope, checksum, migrations/renames, validation, backup slot. Loading reuses the zone-transition path; position falls back to spawn without ground underneath |
| Zone manager | Refcounted `AssetCache`; async `enterZone` with loading screen, superseded loads dropped, error screen with *Try again* |
| Level binding | Blender GLB → collision (COL_), spawns (SPAWN_), camera volumes (CAM_), broken-hook markers. Validator shared by runtime and tests |
| Draw calls | Static meshes merged per material: **105–137 → 20** on the test course |
| CAM_ volumes | Designer volumes (`profile` = interior / exterior) override the automatic ceiling probe |
| Input | Rebindable action map, layout-independent; saved separately from game saves. (No settings screen yet; vertical-slice UI) |
| Asset pipeline v1 | `npm run assets`: Blender → `asset-src/exports/` → glTF-Transform → `public/assets/`. Character meshopt 882 → 402 kB; zone dedup 193 → 134 kB |
| Budgets | `assets.test.ts` prints a report and fails over budget (zone 8 MB / 150k tris; character 1.5 MB / 20k tris; total 40 MB) |
| CI | `.github/workflows/ci.yml`: typecheck, tests, build. **Inactive: the repo has no remote** |
| Dev workflow | UI HMR (Vite); full reload resumes facts/zone/position/camera; GLB change reloads the zone in place, keeping position and facts; lil-gui tuning |

## Deferred, with reason

- **KTX2 textures:** no asset has textures yet. Add to `tools/assets.mjs` when real art arrives.
- **Content-module HMR (dialogue/clues):** no content modules exist yet besides facts and zones; a full reload with resume covers them. Add with the first dialogue content.
- **Settings screen for rebinding:** UI belongs to the vertical slice.

## Measurements to note

- JS bundle **252 kB gzipped** (was 215): meshopt decoder and the session/save code. Still small; split three.js into its own chunk if it matters.
- Frame times on your Mac are still yours to measure (Stage 2 §6). The browser pane here throttles hidden pages.

## Needs you

1. Play the test course and check nothing regressed. Try the dev panel's **Session** folder (save, load, leak check).
2. O-01 (Mac model) is still open; budgets assume Intel integrated graphics.
3. Review and decide: merge `stage-3-foundation` (and `stage-2-tech-test`) into `main`, and start the vertical slice.
