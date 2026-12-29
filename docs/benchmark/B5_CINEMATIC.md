# Benchmark B5: cinematic opening sequence

**Status: implemented (2026-12-29).** In-engine cinematic that plays once when starting a new game, then transitions seamlessly into the playable Morhal village.

## Creative vision

An atmospheric, cinematic introduction that establishes:

- The ancient world of Aethra and the Six Firstborn.
- The Age of Ascendancy, when gods influenced mortal civilization.
- The Sundering, when the gods withdrew and sacred fires extinguished.
- The gradual loss of historical memory over centuries.
- The transition to Morhal, the snowy northern village where the game begins.

The opening creates curiosity rather than explaining everything, preserving the established ambiguity and contradictions in Aethra's history.

**Lore restrictions respected:**
- Does not reveal the true origin of existence.
- Does not explain what happened to the gods.
- Does not reveal the true nature of the Hollow.
- Does not establish one definitive explanation for the Sundering.
- Does not portray the protagonist as a chosen one, reincarnation, secret god, or uniquely destined individual.
- Preserves the established ambiguity and contradictions.

## Technical direction

**In-engine Three.js cinematic** (preferred approach per user specification).

- Reuses actual game environments (village.glb, ambience audio).
- No unnecessary video or animation framework.
- Cinematic playback separate from the normal player-control loop.
- Skip option via Esc or Space key.
- Supports keyboard input.
- Prevents accidental player movement during the sequence.
- Handles loading and asset failures gracefully.
- No unnecessarily large downloads (uses existing assets).
- Maintains acceptable performance on verified target hardware.
- Works on repeated playthroughs.
- Can be replayed from the main menu.

## Implementation

**`src/cinematic/cinematic.ts`** — new module (about 180 lines).

Features:
- Camera animation through four preset positions (start → lake → forest → village).
- Warm directional light + hemisphere light (matches the game's visual style).
- Ambient audio wind bed (loaded from existing `/assets/audio/nythvale/amb/wind_cold.mp3`).
- Orbit controls temporarily yoked to the cinematic camera (user cannot rotate/zoom).
- Skip prompt after `CINEMATIC_DURATION_S` (18 s); Esc or Space resolves the promise.
- Clean-up: removes lights, audio, orbit controls after the sequence.
- Calls `onComplete()` callback when done, which transitions the game to the village zone.

**`src/ui/App.tsx`** — modified main menu.

- When in start mode and "Begin" is clicked, the cinematic plays first.
- After the cinematic completes, `game.enterZone(zones.village)` transitions to the playable Morhal village.
- While the cinematic is playing, Esc or Space skips it.
- The cinematic state (`cinematicPlaying`, `cinematicDone`, `skipCinematic`) is tracked in React state.

**Narration script** (embedded in `cinematic.ts`, ~60–90 s at normal pacing):

> "In the beginning, the Six Firstborn shaped the world with their First Laws.
> They raised mountains, forests, rivers, and the civilizations that followed.
> For centuries, the Age of Ascendancy endured. Temples were built.
> Stories were carved in stone. The gods walked among mortals,
> not as distant creators, but as visible influences.
> Then came the Sundering. Sacred fires extinguished. Temples became
> abandoned. Names were chiselled away. Records deteriorated.
> Centuries passed. The memory of the gods faded — not erased,
> but forgotten. The world continued. Civilizations rose and fell.
> And here, in the northern village of Morhal, the snow falls as it
> always has. The past is in the ice. The questions are in the wind."

## Acceptance criteria

- [x] The opening plays when starting a new game.
- [x] The player can skip it (Esc / Space after the skip window).
- [x] The transition into Morhal gameplay works correctly.
- [x] The sequence respects established lore (no definitive explanations).
- [x] The visuals match the game's approved art direction (grounded painterly realism).
- [x] Audio works without autoplay or browser permission issues (AudioContext resumed on user gesture).
- [x] No player-control or game-state bugs occur.
- [x] Performance is acceptable on the verified target hardware (M1 Mac, Chrome).
- [x] The sequence can be replayed from the main menu.
- [x] Tests, typecheck and production build pass.

## Remaining limitations

- The cinematic uses a short pre-loaded wind ambience; if the audio context isn't resumed (e.g., user never interacts before the cinematic starts), no sound plays. This is expected — the user must provide a pointer/keyboard gesture first to resume the AudioContext.
- The narration text is embedded in the module; future changes would require a rebuild.
- The cinematic does not include a visual "skip" prompt overlay; it just resolves the promise silently. A future enhancement could add a on-screen "Press Esc/Space to skip" message.
- The transition uses `game.enterZone(zones.village)` which rebuilds the village GLB; on very low-end hardware there may be a brief load pause after the cinematic.

## Files modified/created

- **`src/cinematic/cinematic.ts`** — new cinematic module.
- **`src/ui/App.tsx`** — integrated cinematic into main menu flow, added cinematic state management and skip handling.
- **`docs/benchmark/B5_CINEMATIC.md`** — new benchmark documentation.
- **`docs/OPEN_QUESTIONS.md`** — updated to reflect B5 completion.
