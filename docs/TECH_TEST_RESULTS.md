# Stage 2 Technical Test: Results

**Status:** Reviewed 2026-12-26. Decisions D-43 to D-48 are in `OPEN_QUESTIONS.md`. Vertical slice implementation is **not** started and waits for your approval (Roadmap Stage 2 gate).
**Branch:** `stage-2-tech-test`, 7 commits on top of the docs commit. Nothing is merged to `main`.
**Date:** 2026-12-26

Labels: **Measured** = run and observed. **Not measured** = still needs your machine or your judgement. **Recommended** = my proposal, not yet decided.

---

## 1. Summary

| Question | Answer |
|---|---|
| Is a physics engine needed? | **No.** The three.js `Octree` + `Capsule` addons handle every collision case in the course. three-mesh-bvh and Rapier were not needed. |
| Does the runtime architecture hold up? | **Yes, with one controller redesign** (§4.1) and one workaround for an Octree bug (§4.2). |
| Does movement *feel* good? | **3/5 on every item** (user, first play): "room for improvement", a solid baseline. Weak points named: character looks stiff, movement feels weightless, camera feels off, world feels empty/flat. A **feel pass** addressed the first three (§4.6). After replaying, the user judged it **"okay for now"**: accepted as the baseline, with further polish to come once real assets exist. |
| Performance on your Mac? | **Holds 60 fps** (user-reported, default settings). p95/worst frame times and the exact Mac model are still to record (§5). |

## 2. What was built

All of it follows architecture §22, so none of it is throwaway.

- **Fixed 60 Hz loop:** accumulator, catch-up limit (≤ 5 steps per frame; the remaining backlog is dropped), render interpolation (`src/engine/loop.ts`).
- **`Game` runtime outside React:**
  - systems lifecycle;
  - a zone `Disposer` per zone;
  - pointer lock → explore/paused mode;
  - pauses when the tab is hidden;
  - React only draws the start/pause overlay, through the custom store (`src/game/runtime.ts`, `src/ui/`).
- **Collision world** over three's Octree, built only from meshes on the collision layer (named `COL_*`) (`src/engine/collision.ts`).
- **Character controller:** walk 1.8 m/s, run 4.4 m/s, moves along its facing with turn slowdown and momentum (feel pass), steps, slopes, ground snap, ledges, ceilings (`src/game/controller.ts`).
- **Player system:**
  - movement relative to the camera;
  - interpolated visuals;
  - visual smoothing of step-ups (`src/game/player.ts`).
- **Spring-arm camera:**
  - mouse look with pitch limits;
  - shoulder offset that pulls in near walls;
  - 5-ray collision (snaps in, eases out);
  - explore/inspect modes on `C`, blending distance, shoulder and FOV (`src/game/camera.ts`).
- **Traveller stand-in (added after review):** the CC0 Quaternius UAL mannequin, 13.7k triangles, 903 kB GLB, blending idle/walk/jog/sprint by speed with clip rates matched to measured stride speeds (`src/game/character.ts`, §4.7). The greybox box mannequin (`src/game/mannequin.ts`) shows until it loads and stays as the fallback.
- **Test course**, built in code (`src/content/testCourse.ts`):
  - stairs with 0.15 / 0.25 / 0.40 m steps;
  - ramps at 20° / 30° / 40°;
  - a 1.5 m ledge;
  - a 0.9 m doorway;
  - a 1 m corridor;
  - a 2.2 m low-ceiling room with furniture;
  - outdoor clutter;
  - uneven terrain;
  - pace pillars every 5 m.
- **Dev tools** (dev builds only, absent from the production bundle):
  - lil-gui panel with every movement and camera value live, render toggles, and teleports to each station;
  - perf overlay as plain DOM (no React renders);
  - backtick toggles both.

**Deviations from the plan:**
- **Course built in code, not exported from Blender.** Blender isn't installed here. Solids still use `COL_*` names, but the Blender → GLB → validation path is **untested**.
- **Character:** started as a greybox mannequin. After your approval it was replaced by a CC0 GLB character (§4.7).

## 3. Automated tests (Measured)

`npm test`: **25/25 pass.**

| Area | Tests |
|---|---|
| Loop (6) | 60 Hz → 1 step; 30 fps → 2 steps; 120 fps interpolation alpha; freeze capped at 5 steps with backlog dropped; time conserved; negative frame time ignored |
| Disposer (4) | reverse order, AbortSignal, shared resources disposed once, track after dispose throws |
| Collision (2) | unmarked meshes ignored; **regression:** surface on the Octree's max bounds is hit |
| Controller (13) | lands and grounds; reaches walk speed and stops; **pivots when reversing (no skating backwards)**; **carries momentum when stopping**; stopped by a wall; **no tunnelling through a 5 cm wall at run speed**; climbs a 0.25 m step; blocked by a 0.45 m step; stands still on 30° (no sliding); climbs 30° but not 45°; stays grounded walking down stairs; drops off a ledge and lands; doesn't pass under a low ceiling edge |

`npm run build` and `tsc` (strict) are clean.

## 4. Findings

### 4.1 Controller redesigned to a "floating capsule" (architecture changed)

The approved design was a capsule push-out plus a step-up retry. In testing it **failed to climb steps reliably**: the retry measured too little progress against the step's vertical face and gave up.

I replaced it with a well-known pattern:
- The capsule starts 0.35 m above the feet, so steps, thresholds and bumps never touch it.
- Downward rays place the feet on the ground.
- Slope limits come from the ground-ray normal.

The result is simpler and passed every test. Architecture §22 / collision row and §6 are updated and marked as revised.

**Trade-off:** obstacles lower than 0.35 m are stepped over and never block. Very low walls must be taller than 0.35 m, or have their own blocker. This is the same limit as any step height.

### 4.2 three.js Octree bug, worked around

The Octree pads its root bounding box only on the min side. Ray queries therefore **miss surfaces that lie exactly on the max bounds**: the highest platform in a level reports no floor. A 5-line subclass pads the max side, and a regression test covers it.

**Watch for:** a three.js upgrade could change this code.

### 4.3 Camera

**Measured:**
- No clipping through walls in the corridor, doorway or low room.
- In the 2.2 m room the camera dropped from 2.43 m to 1.94 m.

**Feel finding:**
- In small interiors the framing is tight: the traveller fills about a third of the screen.
- Interiors are very dark: there is no interior light, only sun and hemisphere.

**Recommended:**
- An automatic "interior" camera profile (shorter arm, lower pivot), triggered by `CAM_` volumes from Blender.
- Lighting interiors as part of art direction.

Neither is built; both await your feel review.

### 4.4 Memory and cleanup (Measured)

Twenty zone reloads in a row:
- **GPU resources stayed flat:** 92 geometries, 3 textures, 3 shader programs.
- **Scene children:** 2 → 2.
- **JS heap** peaked at 159 MB, then fell to 70 MB after garbage collection (it started at about 47 MB). That is consistent with lazy GC rather than a leak, but it is **not proven**. A heap-snapshot comparison is a Stage 3 task.

### 4.5 Catch-up limit works under real stalls (Measured)

In the throttled 1 fps pane, every frame ran the 5-step cap and dropped the rest of the backlog. There was no spiral of death, and the simulation stayed stable.

### 4.6 Feel pass after the first play

Your first play rated everything 3/5. The feel pass addressed three of the four named gaps. All values are live in the dev panel.

| Gap | Change | Checked |
|---|---|---|
| Movement feels weightless | The traveller moves where they face. Speed drops while turning away from the input (`turnSlowdown` 0.85), so reversals become quick pivots. Acceleration 14 → 9, deceleration 18 → 11 (a short carry of momentum), turn rate 12 → 10 | 2 new unit tests |
| Camera feels off | **Running:** FOV +7°, arm +0.6 m. **Under a ceiling:** lower pivot, narrower shoulder, FOV +10°. **Camera pressed close:** traveller fades. **Retuned defaults:** arm 3.8 m, pivot 1.6 m, pitch 12°, sensitivity 0.002, softer follow | Browser: FOV 60 → 67 when running; camera height in the low room 1.5–1.65 m; fade to 15% at 0.6 m |
| Character looks stiff | Leans forward when accelerating (~10°), back when braking, and sideways into turns (~8°). Idle has breathing, head drift and a slight weight shift | Browser: lean values read back |
| World feels empty/flat | **Not addressed.** This is art, lighting and audio, which belong to the vertical slice | |

**Tried and removed: auto-recentring the camera behind the traveller.** Movement is relative to the camera, so holding W already turns the traveller toward where the camera looks. Recentring only engaged on diagonals, where it made the traveller circle.

**Level-design rule (recommended):** in rooms around 4 m across, the traveller still blocks the centre of the view, because no camera arm fits. Interiors meant for exploring should be at least 5–6 m across, or be shaped so the camera can sit in a doorway.

### 4.7 CC0 traveller stand-in (after review, D-48)

- **Downloaded, with your approval:** both free "Standard" zips from Quaternius on itch.io: Universal Base Characters (129 MB) and Universal Animation Library (16 MB). Both are CC0. They were kept in a scratch folder outside the repo.
- **Finding:** the free Base Characters tier only has **Superhero** proportions. The Regular bodies are in the paid Source tier ($19.99). Superhero bodies clash with the ordinary-traveller brief, so they are **not used**.
- **Used instead:** the Animation Library's own neutral **Mannequin**, which already matches its clips. `tools/trim_character.py` (headless Blender 5.3) trims it to the mesh, its 65-bone armature and 5 clips: `Idle_Loop`, `Walk_Loop`, `Jog_Fwd_Loop`, `Sprint_Loop`, `Interact`. Result: 903 kB, 1.77 m tall (the controller is 1.75 m). Credits are in `public/assets/characters/CREDITS.md`.
- **Clip speeds, measured from foot motion:**
  - walk 1.22 m/s (ground-contact speed; the 2×range estimate agrees at 1.20);
  - jog ≈ 3.2 m/s and sprint ≈ 4.05 m/s (2×range estimate; their ground-contact samples were too few).
  - At your walk speed of 1.8 m/s the walk clip plays 1.48× fast. That's slightly hurried, but the feet stay planted. If it looks rushed, try `walkSpeed` 1.4–1.5 in the panel.
- **Verified in the browser:** the GLB loads, faces the correct way (corrected 180°), walks with blended clips, and the camera, fade and lean all work with it.
- **Not yet checked:** foot sliding judged by eye at every speed, and how it looks in motion. That's your replay.

## 5. Performance

| Metric | Value | Notes |
|---|---|---|
| CPU per frame (simulate + render submit) | **2.1–2.7 ms** | Even while running 5 sim steps per frame, so a normal 1-step frame costs less |
| Draw calls | 105–137 | Every greybox box is its own mesh; shadows add a pass |
| Triangles | 3–5k | Trivial |
| Zone build (geometry + Octree) | 84 ms | Measured in the throttled pane |
| Production JS | 811 kB raw / **215 kB gzip** | Most of it is three.js. Over Vite's 500 kB warning, but fine for a game |
| FPS on your Mac | **60 (display cap)**, reported by user | Default settings (pixel ratio 1, shadows on). p95/worst and exact model still to record |

**Recommended:** merge static level meshes per material when loading real levels. That brings draw calls down to tens, which matters for Intel integrated graphics.

## 6. What needs you

Run it:

```bash
npm run dev
```

Open the URL, click to start, and press ` for the panel. Then:

1. **Performance on your Mac.** Walk the whole course with the overlay on and note fps, p95 and worst. Try `maxPixelRatio` 1 vs 0.75, and shadows on vs off. Please also send the Mac model (O-01).
2. **Feel review.** Rate 1–5 and add a sentence of notes for each:
   - walk speed and acceleration;
   - run;
   - turning;
   - stairs (up and down);
   - ramps;
   - doorway and corridor;
   - low room;
   - camera distance and sensitivity;
   - inspect view (`C`);
   - the mannequin's animation blending.

   Tune live in the panel. Values that feel right become the new defaults. Ideally a second person rates it too.
3. **Decisions.**
   - Approve the floating-capsule controller change (§4.1)?
   - Install Blender so Stage 3 can test the real level pipeline? Or stay code-built for now?
   - May I download a CC0 character (e.g. from Quaternius or Kenney) to replace the mannequin? I'll name the file, source and size first.
   - Interior camera profile and draw-call merging (§4.3, §5): build in Stage 3?

## 7. Not tested (explicitly)

- Blender export, `COL_`/`INT_`/… validation and GLB loading.
- Real pointer-lock play by a human: I drove the game with synthetic keys from the console.
- Mouse sensitivity.
- Fall damage, jumping, swimming, interaction, NPCs, facts, saves, audio: out of scope until the vertical slice is approved.
- Safari / Firefox.
