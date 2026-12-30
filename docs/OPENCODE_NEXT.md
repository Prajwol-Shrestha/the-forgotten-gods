# OpenCode prompt: Mission 2 (paste everything below the line)

Written for a text-only model (DeepSeek) in OpenCode. It can't look at screenshots, so the prompt
leans on tests, numeric checks and the owner's own playtest for anything visual.

---

You are continuing **Aethra: The Forgotten Gods**, a browser 3D narrative and exploration game.
Repo: this folder, branch `main`. Mission 1 (the village of Morhal) is finished and playable end to end.
Your job: build **Mission 2**, the next stretch of Act I, **in the same region (Nythvale, winter)**.
That means a second settlement, reached by leaving Morhal on the road.

## 1. Read before writing any code (in this order)
1. `docs/HANDOFF.md`: stack, commands, the owner's hard rules, current state. Every rule there binds you.
2. `docs/WALKTHROUGH.md`: how Mission 1 plays. Mission 2 must feel like the same game.
3. `docs/GAME_DESIGN_DOCUMENT.md`, `docs/INVESTIGATION_MISSION1.md`, `docs/LEVEL_VILLAGE.md`: how a mission is structured (clues, board conclusions, endings).
4. `docs/LORE_PROPOSALS.md`, then `docs/OPEN_QUESTIONS.md`: canon, and the decisions already made (D-xx) or still open (O-xx).
5. The content files Mission 1 is built from: `src/content/{zones,interactables,dialogue,investigation,endings,resonance,audio,facts}.ts`, plus their tests.
6. How a zone is built: `tools/build_village.py`, `tools/longhouse.py`, `tools/assets.mjs`, `src/game/zoneLoader.ts`.

Don't skim. Trace how one Mission 1 clue goes from `interactables.ts` to the journal and the board before you add one.

## 2. Step 0: a design note, then keep going
Write `docs/MISSION2_DESIGN.md` (at most 2 pages), commit it, then go straight on to building it. Don't wait for an answer;
where you need the owner, pick the option closest to Mission 1 and list it under open questions:
- **Premise:** one paragraph. Stay inside the Lore Bible: forgotten gods, memory, rites. Invent no new gods or major canon.
  Mark anything new as a **proposal**.
- **Place:** a settlement of about 6–8 buildings, linked to Morhal by the road.
- **Cast:** 3–4 villagers with roles only (Mission 1 used roles like "the custodian", not names).
- **Investigation:** 12–16 clues, 5–7 board conclusions, one puzzle, and 2–4 endings.
- **Carry-over:** how Mission 1's ending (`facts.ending`) changes Mission 2's opening or epilogue.
- **Questions for the owner:** each one with the default you chose.

## 3. Build order (one focused commit per step)
1. **Zone:** write `tools/build_<settlement>.py` modelled on `build_village.py`. Reuse the longhouse kit and the
   Nythvale materials. Export it, run `npm run assets`, and add the zone to `zones.ts` with `region: 'nythvale'`
   and a `look` copied from Morhal's, then tuned.
   - Keep the stated triangle budgets. `src/content/levels.test.ts` and `assets.test.ts` must pass.
2. **Travel:** taking the road out of Morhal currently triggers the "leave" ending (`roadExit` in `endings.ts`,
   `PuzzleSystem.update`).
   - Change only the *leave* ending: once Mission 1 has any ending, the road takes you to the new zone.
   - Don't break Mission 1's four endings or saves. `saveCompat.test.ts` must pass, so add a save migration if facts change.
3. **Content:** add the new interactables, dialogue, clues, conclusions and endings in the same data shapes Mission 1 uses.
   - Give every new fact a type in `facts.ts`.
   - Write tests like `dialogue.test.ts` / `investigation.test.ts`, proving every clue is reachable and every ending's requirement can be met.
4. **Villagers:** add specs to `tools/build_characters.py` (MPFB2 + vendored MakeHuman assets; see HANDOFF for setup), then build `npc_<id>.glb`.
   - Use only the CC0 / CC BY assets already vendored under `asset-src/characters/makehuman/`, or new ones whose licence is checked per asset.
   - Record each in `public/assets/characters/CREDITS.md`.
   - Budget: under 20k triangles and 1.5 MB per character.
   - Voices: add `voice.<id>` entries using the existing clips, or new CC0 Freesound clips through `tools/audio/process.py`. Credit them in `public/assets/audio/CREDITS.md`.
5. **Skip key:** K currently opens "Finish Morhal" (`PuzzleSystem`, `src/ui/Puzzle.tsx`). Make it finish whichever mission you're in.
6. **Docs:** extend `docs/WALKTHROUGH.md` with Mission 2. Add a D-xx entry to `docs/OPEN_QUESTIONS.md`, and update the state section of `docs/HANDOFF.md`.

## 4. After every step
- Run `npm test`, `npm run typecheck` and `npm run build`. All must pass before you commit.
- Commit with a conventional message (`feat(mission2): ...`). **Never push, merge or force-push.** The owner pushes, and Vercel deploys from `main`.
- **Leave these files alone:** `pnpm-lock.yaml`, `docs/BLOOD_*`. The project uses **npm**: don't run pnpm or yarn, and don't delete `node_modules` or `package-lock.json`.

## 5. Never
- Generate or synthesise audio, or ship AI images.
- Use NC/ND or unclear-licence assets.
- Rewrite working Mission 1 systems "to clean up".
- Pick the traveller's face or name (O-04/D-05 stay open).
- Create accounts.
- Claim something works without a test or a check that shows it.

You can't see the screen, so for anything visual say exactly what the owner should look at in the running game (`npm run dev`).

## 6. Your final report
Write it in plain English and keep it short:
- What you built, commit by commit.
- What was verified, and how.
- What was not verified.
- The owner's open questions.
