# Game Systems Design

Each system: **what it does · why we need it · options · pros/cons · recommendation · complexity · dependencies.**
Complexity scale: **S** (days) · **M** (1–2 weeks) · **L** (several weeks) · **XL** (month+), for one developer with assistance — relative, not a schedule.

---

## 1. Rendering

- **What:** draws zones, characters, effects.
- **Why:** everything visible.
- **Options:** plain three.js + React UI · React Three Fiber · Babylon.js · WebGPU-first.
- **Recommendation (v0.2):** plain three.js (WebGL2) for the world, React for UI; baked lightmaps, one dynamic shadow light, quality tiers. (See `TECH_STACK_EVALUATION.md` §2.)
- **Complexity:** M. **Depends on:** asset pipeline.

## 2. Character movement

- **What:** walk/run/turn/dodge with grounding, slopes, steps.
- **Why:** the player touches this every second; feel is make-or-break.
- **Options (v0.2):** own capsule controller on three.js Octree · on three-mesh-bvh · Rapier's character controller.
- **Recommendation:** own controller (step-up, slope limit, ground snap) over the Octree; spike decides (`TECH_STACK_EVALUATION.md` §3).
- **Tuning knobs (exposed in dev panel):** walk speed, run speed, acceleration, deceleration, turn rate, dodge distance/duration/i-frame window, gravity, step height, slope limit, coyote time.
- **Complexity:** M. **Depends on:** physics, input, animation.

## 3. Camera

- **What:** third-person spring arm with collision and modes.
- **Recommendation:** custom; shape-cast collision; mode blending; pointer lock.
- **Design details:** pitch −35°…+60°; right-shoulder offset (swap shoulder key optional); auto-recenter behind player after idle (toggle); dialogue framing uses per-NPC camera anchors; inspect mode isolates the object against a darkened background.
- **Complexity:** M. **Depends on:** physics queries, input.

## 4. Physics

- **What:** collision, triggers, queries.
- **Recommendation (v0.2):** **no physics engine**. Nothing is simulated, so collision and queries suffice. Low-poly `COL_*` collision meshes from Blender → three.js Octree (three-mesh-bvh fallback); trigger boxes `TRIG_*`; arc tests for strikes. Rapier only if a spike shows it's needed.
- **Collision groups:** world, player, npc, enemy, sensor-interact, sensor-trigger, hitbox, hurtbox, camera-blocker.
- **Complexity:** M. **Depends on:** asset pipeline conventions.

## 5. Animation

- **What:** skeletal clips, blending, one-shots.
- **Recommendation:** AnimationMixer + per-actor FSM; shared humanoid skeleton; in-place clips.
- **Minimum clip set (player):** idle, walk, run, dodge, light ×2 (combo), heavy, hit, death, interact-low, interact-high, inspect-hold, Echo-focus.
- **NPC set:** idle variants, walk, talk gestures ×3, sit, work loop, grief/react.
- **Enemy set:** idle, move, telegraph, attack, hit, stagger, death.
- **Complexity:** M. **Depends on:** asset sourcing.

## 6. Interaction

- **What:** selects the best interactable and executes its action.
- **Why:** primary verb of an investigation game.
- **Options:** raycast-from-camera (look-at targeting) · proximity + facing scoring · hybrid.
- **Recommendation:** **hybrid** — candidates by proximity sensor, scored by angle to camera forward and distance, line-of-sight check. Avoids "pixel hunting" while still letting the player choose among close objects.
- **Kinds:** `inspect`, `read`, `talk`, `use`, `pickup`, `resonance`.
- **Lantern (exploration tool):** raising the lantern (F) moves a small spotlight close to the surface the player faces. Surfaces tagged `raking-light` reveal hidden detail (a normal map, or a second texture layer faded in by the light's angle). It is non-magical, cheap, and fits an ordinary traveller.
- **Exploration-first rule:** interaction density matters more than world size. Target about one meaningful interactable per 5–8 m of walkable path in the village, and each interior has 4–8.
- **Rule:** every interaction that grants evidence must show *what* was learned in one short line.
- **Complexity:** S–M. **Depends on:** physics, facts, UI.

## 7. Investigation

### 7.1 Evidence

| Type | Source | Example |
|---|---|---|
| Object | Inspect/pickup | Unclaimed boots by the door |
| Document | Read | Ledger listing a burial with the name scraped out |
| Testimony | Dialogue | "My husband? I've never married." |
| Observation | Noticing a detail during inspect | Fresh chisel marks on a grave |
| Echo | Resonance | Vision of a funeral procession on the ice |

Evidence has **tags** (person, place, event) used for the board and for dialogue presentation.

### 7.2 Deductions (evidence board)

- Player selects 2–3 cards → "Connect."
- **Valid combination** → conclusion card, sets a fact, may update quest, may unlock dialogue options.
- **Invalid** → "These don't seem connected" (no penalty).
- **Plausible-but-wrong** (rare, authored) → a *tentative* conclusion that later evidence can overturn. Teaches that history is unreliable — on-theme with the lore.
- **Hint ladder** (accessibility): after N failed attempts or on request, the journal question rephrases to point at the missing category ("Perhaps the ledger would say who was buried there").

### 7.3 Contradictions

- Testimonies are tracked as statements. Presenting contradicting evidence in dialogue: correct → NPC reaction (admits, breaks down, gets angry), new branch, trust change; incorrect → mild response, small trust cost only if accusatory.
- Distinguish **lie** (NPC knows) from **forgotten** (NPC honestly doesn't know). Presenting evidence to a *forgetting* NPC yields confusion and distress, not confession — which is itself evidence.

### 7.4 Why this isn't "click objects, get exposition"

- Evidence alone gives fragments; only **combinations** give meaning.
- **Conclusions gate progress**, so the player must actually reason.
- **Multiple routes** to the same conclusion reward different play styles.
- Some evidence is **ambiguous** and supports competing interpretations; the decision at the end uses which conclusions the player reached.

- **Complexity:** L (design + UI heavy). **Depends on:** facts, interaction, dialogue, UI.

## 8. Quests

- **What:** tracks questions/objectives derived from facts.
- **Options:** data-defined stages over facts · XState statecharts · scripted code.
- **Recommendation:** data-defined stages; evaluated on `fact:changed`. XState only if a quest becomes genuinely state-machine-heavy.
- **Journal presentation:** each quest = a question with sub-questions; resolved sub-questions show the conclusion that resolved them.
- **Complexity:** M. **Depends on:** facts.

## 9. NPCs

- **What:** characters who exist, move, react, talk.
- **Options:** FSM · behaviour trees · utility AI · scheduled simulation.
- **Recommendation:** FSM + fact-driven behaviour rules ("when quest phase X, be at the mounds grieving"). Waypoint movement. Look-at head tracking. Trust facts.
- **Slice NPCs:** burial custodian (**[APPROVED]**, compassionate, not a villain), widow, child, elder, hunter. That is 5; no trader. Names wait for the naming system (`LORE_PROPOSALS.md` §8).
- **Share or withhold:** each "tell" action sets facts such as `shared.<clue>.<npc>`. NPC behaviour rules and ending epilogues read them.
- **Complexity:** M. **Depends on:** dialogue, facts, animation.

## 10. Dialogue

- **What:** branching, stateful conversation with evidence presentation.
- **Recommendation (v0.2):** typed TypeScript conversation data using the shared condition system; clue-presentation choice type; separate bark table. Ink deferred (`TECH_STACK_EVALUATION.md` §5).
- **Writing rules:** ≤ 2 lines per beat; never more than 4 choices; every choice either reveals information, changes a fact, or exits.
- **Complexity:** M. **Depends on:** facts, UI, camera.

## 11. Combat

- **What:** short, readable fights.
- **Options:** full soulslike (lock-on, poise, block, parry) · lightweight action · turn/abstracted.
- **Recommendation:** lightweight action, scoped to: light attack (2-hit combo), heavy attack, dodge with i-frames, stamina, telegraphs, hit-stop. **Postpone:** block/parry, lock-on (soft target assist instead), multiple weapons, status effects.
- **Approved scope (2026-12-26):** walking staff; light, heavy, dodge and stamina; one encounter; **Story mode lets the player avoid or skip combat**.
- **Encounter design:** one small arena in the lower chamber with 2–3 large lake-dwellers. It can be avoided by moving slowly and using lantern light. The traveller is not a warrior: animations are defensive and practical.
- **Difficulty:** Story / Normal / Hard via damage multipliers and telegraph length.
- **Complexity:** L. **Depends on:** animation, physics, enemy AI, audio feedback.

## 12. Enemy AI

- **Recommendation:** FSM: Idle → Alert → Approach → Circle → Telegraph → Attack → Recover; token system so only one enemy attacks at a time (fairness). Direct steering + obstacle raycasts in small arenas.
- **Slice enemy [APPROVED]:** pale lake-dwellers changed by the rite (`L-40`). Explicitly **not** the Hollow (`L-31`).
- **Origin [APPROVED]:** separate from the drowned; altered by the lake or the sanctuary's Resonance; exact origin uncertain (`L-41`).
- **Behaviour (proposal, `L-41a`–`L-43`):** they are drawn to **sound and strong emotion**. Their perception is hearing-based: running, combat and raised voices attract them, while walking slowly does not. Lantern light repels the small ones. Small ones are skittish and only the large ones attack. This supports **avoidance** as a real option.
- **Perception model:** a hearing radius scaled by player speed and action. No vision cones are needed (they are eyeless), which is simpler than typical stealth AI.
- **Complexity:** M.

## 13. Resonance

- **What:** limited supernatural abilities with costs.
- **Approved direction (2026-12-26):** one effect, **Echo**, granted by the **relic**. The game never establishes that the traveller has natural Resonance ability (`L-50`–`L-53`). See GDD §16.
- **Mechanics:**
  - Hold Q (~1 s) at an authored **Echo site** → a **frozen tableau** of translucent figures appears, with a few seconds of distorted sound. The player walks among the figures and inspects them. It shows **a fragment, never a full replay**.
  - Each site gives 1–2 clues: partial, subjective, sometimes contradicting another site (`L-54`, proposal).
  - Using Echo away from a site gives a faint directional pull toward the nearest one. This is an exploration aid and still costs strain.
  - **Strain** rises 25–40 per use and decays slowly out of combat. Thresholds:
    - 50: vignette, colour drain, muffled sound.
    - 75: brief vertigo, whispers, journal text shimmering for a few seconds, NPC names flickering in the UI.
    - 100: the traveller stumbles to their knees and Echo locks until strain drops below 50.
  - Every effect is **temporary and cosmetic** and fully reverses.
- **Hard guardrail** **[APPROVED]**: strain never deletes, hides or alters journal entries or evidence permanently, never blocks progress, and never soft-locks the game. Implementation: effects are **render-only** (shader and UI overlay). The facts and evidence stores are never touched by strain.
- **Accessibility:** distortion intensity slider.
- **Tableau production:** reuse NPC base meshes in fixed poses with a translucent material. No animation authoring needed.
- **Complexity:** M (plus VFX art). **Depends on:** facts, interaction, post-effects, audio.

## 14. Puzzles

- **What:** environmental problems solved through observation and deduction.
- **Principle:** puzzles should **use investigation results**, not be disconnected logic minigames.
- **Puzzle 1, the household marks:** the sanctuary's inner door has six rotating stones that must show the **household marks** of the drowned families, **in the procession's order**. Marks are found by exploring doorframes, graves and the forgotten house. The order comes from the Echo at the shore. A wrong setting resets with a sound cue and no penalty.
  - Marks are deliberately kept separate from **names**. The door never needs names, so the names stay an exploration goal that scales ending C. That way a player is never stuck at the door for lack of names.
- **Puzzle 2, the sluice:** gates and channels between lake and pools. Setting the gates in the right sequence lowers a pool to reveal the lower chamber. It is spatial, and teaches how the water connects. The same mechanism carries out ending B.
- **Puzzle 3, raking-light names:** a small, repeated puzzle. The lantern held at a low angle reveals erased names on grave markers. Some markers need the right angle or a cleared surface (snow brushed off). Names feed ending C.
- **Complexity:** M per puzzle.

## 14b. Endings

- **What:** decides which ending actions are available and carries them out in the world.
- **Approved rule:** endings depend on discoveries and are done through world actions, never a final dialogue pick (GDD §17.4).
- **Implementation:** each ending is a data definition. It has `requires` (a condition over conclusion facts), an `action` (an interactable in the world that only becomes usable when `requires` is met: seal stone, sluice sequence, burial-ground rite), and `modifiers` (facts that select epilogue variants). The village's post-ending state is a set of facts that zone content reads (lit windows, carved names, closed gates).
- **Testing:** a facts-level automated test plays each ending path with no rendering.
- **Complexity:** M. **Depends on:** facts, interaction, quests, NPC behaviour rules.

## 15. Save system

- See `TECHNICAL_ARCHITECTURE.md` §16. Autosave + 3 slots; versioned; export/import.
- **Complexity:** S–M. **Depends on:** facts discipline.

## 16. Settings & accessibility

- Settings store separate from saves. Controls, audio buses, display/quality, accessibility (see GDD §21).
- **Complexity:** M (UI). Build alongside UI, not at the end.

## 17. Audio system

- Buses: master/music/ambience/sfx/ui/voice. Ducking in dialogue. Ambience zones via trigger volumes with crossfade. Music state driven by session/combat facts.
- **Complexity:** S–M.

## 18. Asset pipeline

- See `ASSET_AND_ART_DIRECTION.md`. **Complexity:** M (process), ongoing.

## 19. Performance

- See `PERFORMANCE_STRATEGY.md`. **Complexity:** ongoing; budget enforcement from day one.

---

## Cross-system dependency graph

```
input ─┐
physics ┼─▶ player controller ─▶ camera
anim ───┘          │
                   ▼
            interaction ──▶ investigation ──▶ quests
                   │              │              │
                   ▼              ▼              ▼
                dialogue ◀──── facts store ────▶ save/load
                   │              ▲
                   ▼              │
                  NPCs ───────────┘
combat ◀── anim, physics, enemy AI
resonance ◀── interaction, facts, VFX
```

The **facts store** is the hub. Build it early, test it well.
