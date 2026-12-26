# Project Analysis — Aethra: The Forgotten Gods

**Status:** Planning phase. No implementation exists.
**Date:** 2026-12-26

## Legend used across all planning documents

| Tag | Meaning |
|---|---|
| **[CANON]** | In the Lore Bible v0.1. |
| **[CONFIRMED] / [APPROVED]** | Stated in the brief, or approved by you in review. Approved *lore* is tracked in `LORE_PROPOSALS.md` and is not yet written into the Lore Bible. |
| **[RECOMMENDED]** | My design or technical proposal. Needs your approval. |
| **[PROPOSAL] / [LORE PROPOSAL]** | New fiction I suggest. **Not canon, not approved.** Tracked in `LORE_PROPOSALS.md`. |
| **[ASSUMPTION]** | Something I assumed to keep planning moving. Please correct if wrong. |
| **[OPEN]** | Unresolved. Listed in `OPEN_QUESTIONS.md`. |

**Note on the first version of the docs:** sections of this file written before the 2026-12-26 review (for example §3) describe proposals that have since been decided. `OPEN_QUESTIONS.md` (decisions log) and `LORE_PROPOSALS.md` are authoritative.

---

## 1. Phase A — Repository inspection

### 1.1 What exists

The project directory `the-forgotten-gods/` was **empty** at the time of inspection:

- No source files.
- No `package.json`, so no dependencies.
- No git repository (`git init` has not been run).
- No assets, configuration, build tooling, or tests.

The only project material is the **Project Brief** and the **Lore Bible v0.1**, both supplied in conversation.

### 1.2 Consequences

| Question from brief | Answer |
|---|---|
| Existing dependencies and architecture | None. |
| What is already implemented | Nothing. |
| Reusable components | None in this repo. Reuse will come from the open-source ecosystem (see `TECH_STACK_EVALUATION.md`). |
| Technical limitations of current code | None — no code. Limitations come only from the browser platform. |
| What should be replaced/redesigned | Nothing to replace. |

This is a **greenfield project**. That is an advantage: no legacy decisions constrain us. It is also a risk: nothing has been proven yet, so the first implementation work must be **spikes** that validate the riskiest assumptions (character controller feel, camera, performance on modest hardware) before content production begins.

### 1.3 Recommended first repository actions (after approval, not now)

1. `git init` and a `.gitignore`. **[CONFIRMED]** Assets are committed straight into the repo (no LFS). Limits to keep in mind: GitHub blocks files over 100 MB and warns over 50 MB, and the repo should stay under a few GB. So commit processed GLB/KTX2 and compressed audio, and keep huge raw sources (multi-GB .blend files, uncompressed WAV masters) out of git.
2. Keep these planning documents in `docs/`.
3. Add a `LICENSES/` or `ASSET_CREDITS.md` ledger from day one (see `ASSET_AND_ART_DIRECTION.md`).

---

## 2. Platform constraints (the real "existing limitations")

Because there is no code, the binding constraints are the browser's:

| Constraint | Impact on design |
|---|---|
| **GPU variety.** Many players use integrated graphics (Intel Iris Xe, AMD APU, Apple M-series base). | Strict draw-call, texture, and shadow budgets. Baked lighting over real-time lights. Quality tiers. |
| **Download size.** Every asset is downloaded on first play. | Compressed geometry (meshopt/Draco) and textures (KTX2/Basis). Zone-based loading. Target initial load < ~40 MB for the vertical slice. |
| **Single main thread** for JS + React + rendering submission. | Keep per-frame work out of React state. Keep collision cheap (low-poly collision meshes). Avoid garbage in the frame loop. |
| **Pointer Lock & audio autoplay policies.** | Game must start from a user gesture ("Click to begin"). Audio context resumes on that gesture. |
| **WebGPU maturity.** Three.js's WebGPU renderer is still settling. | Ship on WebGL2 first; keep the door open for WebGPU later. |
| **Storage.** `localStorage` ≈ 5 MB, synchronous; IndexedDB larger, async. | Save files are small JSON; start with `localStorage`, move to IndexedDB only if needed. |
| **Tab throttling.** Background tabs throttle `requestAnimationFrame`. | Auto-pause on `visibilitychange`; clamp delta time so physics doesn't explode on return. |
| **No install, no native file system.** | Saves live in browser storage; offer export/import of save files as a safety net. |

---

## 3. Analysis of the brief against the lore

The brief and the Lore Bible are well aligned. A few points need decisions or care. Full detail is in `OPEN_QUESTIONS.md`; summary here:

1. **Which region hosts "The Village That Forgot"?** The brief doesn't say. The Lore Bible's **Nythvale** (Elyndra and Nymara influence; burial custodians; "unusual burial events"; abandoned settlements) is an almost perfect match. **[RECOMMENDED]**
2. **"A priest claims everything is normal."** Nythvale's institutions are *burial custodians* and *family elders*, not a priesthood in the Solmerian sense. Recommend the role be a **burial custodian** of Elyndra's rites. Not a conflict, but a wording fix to keep regional identity. **[RECOMMENDED]**
3. **Supernatural abilities vs. "ordinary human" protagonist.** The brief wants "limited Resonance abilities"; the lore prefers an ordinary human and says *not every human can use Resonance* and *the protagonist should not be assumed to use every expression*. This is a **tension, not a contradiction** — it is resolved if abilities come from an external, limited source (e.g., the ancient object that reacts to the protagonist) and only one expression is available. Requires your decision. **[OPEN]**
4. **"Hostile entity" beneath the settlement.** The lore says the Hollow "should not become an ordinary final boss." The slice's combat encounter must be with something *other* than the Hollow (an altered creature, a constructed guardian, or an unclassified thing), with the Hollow present only as unsettling traces. **[RECOMMENDED]**
5. **Explaining the forgetting.** The mission must reach a satisfying local conclusion *without* answering canon-level open questions (what the Hollow is, what the Sundering was). The mission design in `GAME_DESIGN_DOCUMENT.md` gives a local, human cause and leaves the deeper layer ambiguous. **[LORE PROPOSAL]**

---

## 4. Scope reality check

The brief is ambitious: third-person action, investigation, NPC AI, branching narrative, combat, magic, save/load, all in a browser. Each is individually well-understood; together they are a lot for a small team.

The plan therefore:

- Proves **feel** first (movement, camera) — if moving around isn't pleasant, nothing else matters.
- Proves **the investigation loop** second — it's the game's identity and its least "off-the-shelf" system.
- Keeps **combat deliberately minimal** in the slice — 3 actions + stamina, one encounter.
- Builds systems **data-driven from the start** (quests, dialogue, evidence as content files), because content volume, not code, is what will dominate later.
- Postpones anything not needed to prove the slice (gamepad polish, day/night schedules, navmesh, inventory grid, skill trees, WebGPU).

## 5. Team assumptions

- **[CONFIRMED]** Team is two: the user and Claude. No budget.
- **[CONFIRMED]** No 3D artist → free assets (CC0, CC-BY, CC-BY-NC) plus Blender kitbashing.
- **[CONFIRMED]** Never commercial; a hobby project. Non-commercial licenses are allowed, with attribution.
- **[ASSUMPTION]** Desktop browsers (Chrome, Edge, Firefox, Safari 17+) with keyboard + mouse are the primary target.

If any of these are wrong, budgets and the roadmap change. See `OPEN_QUESTIONS.md`.
