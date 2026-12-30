# Mission 2 design: "The Kept Name"

**Status:** working design for Mission 2 (built directly after this note is committed; owner review requested).
Setting: Nythvale, winter, on the north road out of Morhal. Same region, same systems, same look pipeline.
Everything marked **[PROPOSAL]** adds to the Lore Bible; it does not contradict it.

## Premise

**[PROPOSAL]** Kethven is a stone-cutters' hamlet on the north road, built around an old way-shrine to
Elyndra and the bridge where the road crosses Keth's stream. Its custom is the **road-stone**: when someone
dies, their name is cut once into a standing stone at the shrine, carried there, spoken aloud and "let go" —
the stone holds the name so the living can mourn and go on. Three weeks ago the carter — the innkeeper's
husband — took a sledge-load of cut grave-stones onto the north road before a storm and never came back; the
gate warden returned alone. Since then the old **carver** has cut the carter's name into every stone in the
hamlet (the bridge, lintels, the shrine, a great "account stone") and chiselled it off the carter's
road-stone. He will not finish the single name, so Kethven has held no funeral: in his grief he believes a
finished road-stone gives the dead away, and he means to keep the whole account. The innkeeper sets his place
each night; the warden will not say what happened on the bridge; the shrine-keeper's four turning stones are
out of order, so the rite cannot be worked. The traveller finds out what happened, why the name is kept, and
how the hamlet lets its dead go — then chooses what to do with the name.

No new gods or major canon. Memory, grief, Elyndra's burial rites and the "do not keep the whole of it"
warning stay in the background; the Hollow and the lake are not explained or used. Characters remain roles
only (no personal names).

## Place

**[PROPOSAL] Kethven** (from the proposed Nythvale roots *keth* "carved stone, marker" + *ven* "kept,
remembered"; the root system in `LORE_PROPOSALS.md` §8 is itself unapproved). A snowbound hamlet of **7
buildings** on the north road, a few minutes' walk from Morhal's road exit and back:

- **Wayhouse** (enterable, innkeeper): table, kept place, ledger.
- **Carver's lodge** (enterable, carver): marker bench, order ledger, the "account stone".
- **Gatehouse** (enterable, warden): gate log, desk.
- **Shrine-keeper's cottage** (enterable; the shrine-keeper is at the shrine): the liturgy leaf.
- **Barn/stable, two cottages** (exterior).
- **Way-shrine** (Yard): inscription slab, four turning stones, row of road-stones (one blank/shaved), `INT` anchors.
- **Keth's stream and old bridge** (north edge): name-cut parapet, broken parapet, the sledge wreck in the ice, Echo site.
- Forest ring, boundary and the road south; `TRIG` back to Morhal's `default` spawn.

Zone: `tools/build_kethven.py`, longhouse kit + Nythvale materials/terrain/forest; `zones.ts` entry
`region: 'nythvale'` with Morhal's `look` copied and tuned slightly (same dusk, colder fog).

## Cast (roles only; no names)

| Role id | Where | Role in the story |
|---|---|---|
| `innkeeper` | Wayhouse | The carter's wife; keeps his place and lamp; must hear the truth to grieve. |
| `carver` | Carver's lodge | The old stone-cutter; keeps the name in every stone; won't give it to the road. |
| `warden` | Gatehouse | Returned alone from the bridge; hides the truth out of guilt and at the carver's urging. |
| `shrine_keeper` | Way-shrine | Tends the road-stones and the rite; wants Kethven allowed to mourn. |

New NPCs: `npc_innkeeper.glb`, `npc_carver.glb`, `npc_warden.glb`, `npc_shrine_keeper.glb` from
`tools/build_characters.py` (MPFB2 + vendored CC0/CC BY MakeHuman assets already credited), under 20k
tris and 1.5 MB each; voices reuse existing CC0 Freesound hum/grunt clips via `voice.<id>` (no new audio).

## Investigation

- **16 clues:** 10 interactables (`shrine_inscription`, `road_stone`, `bridge_name`, `sledge_wreck`,
  `inn_table`, `unfinished_marker`, `carver_ledger`, `account_stone`, `gate_log`, `rite_leaf`), 5 dialogue
  clues (`innkeeper_waits`, `warden_account`, `warden_confession`, `carver_keeps`, `shrine_custom`), and
  1 Echo (`echo_bridge`, optional alternative route; Echo is granted on arrival if not already).
- **7 conclusions, each ≥2 routes:** `carter_missing`, `carter_dead`, `warden_left_him` (tentative,
  overturned by `warden_truth`), `warden_truth`, `carver_keeping`, `roadstone_rite`, `name_unfinished`.
  Six journal questions, gated by arrival and earlier conclusions as in Mission 1.
- **One puzzle:** the shrine's **four turning stones** (`rite_stones`): set them to the road-stone rite —
  **Cut → Carry → Name → Let go** (`shrine_inscription` has the first and last words; `rite_leaf` and
  `shrine_custom` give the full order). Solving sets `m2.puzzle_rite` and is required for `release`.
- **Clue writing:** in the Mission 1 style; no personal names; the truth about the bridge is human
  (the carter shoved the warden clear as the parapet gave way), and what a "kept name" does is left
  half-physical, half-grief, like the Hollow traces.

### Endings (2–4; actions in the world, not final dialogue choices)

| Ending | Requirements | Action |
|---|---|---|
| **Release** (`release`) | `m2.puzzle_rite`, conclusions `carter_dead` + `roadstone_rite`, and the support of the shrine-keeper **or** the carver | Finish the carter's road-stone at the way-shrine: "Complete the name on the road-stone". The hamlet holds the funeral and lets him go. |
| **Keep** (`keep`) | conclusions `carver_keeping` + `name_unfinished`, and the carver has admitted why he keeps it | Finish the last panel of the account stone in the carver's lodge. The name is held whole and safe; the living never get to set it down. |
| **Cut** (`erase`) | conclusions `carver_keeping` + `carter_dead` | Cut the name out of the bridge stones and the account stone. The keeping stops; the carter risks being forgotten. |

A new fact `m2.ending` (options `'' | release | keep | erase`) carries Mission 2's ending so **Mission 1's
`ending` is untouched**; no schema bump is needed (new facts default cleanly, save fixtures still load).

## Carry-over from Mission 1 (`facts.ending`)

- **Opening:** first arrival in Kethven shows a short notice that varies with Mission 1's ending
  (`break` / `contain` / `funeral` / `leave`): Morhal's opened doors, its sealed calm, its newly named
  stones, or the snow filling the tracks behind you.
- **Epilogue:** `epilogue2` adds a closing line on Morhal's state to every Mission 2 ending, and its
  NPC paragraphs vary with `m2.told.innkeeper`, support, trust and the clues found.
- **Travel handoff:** at the road exit in Morhal (`roadExit`), while `ending === ''` the old "leave"
  confirmation still triggers. Once Mission 1 has any ending, the road no longer offers "leave": it takes
  the traveller to Kethven (`m2.arrived`). Mission 1's four endings and epilogues are unchanged otherwise.

## Questions for the owner (defaults chosen; built without waiting)

| # | Question | Default chosen |
|---|---|---|
| Q1 | Approve the place name **Kethven** and the **road-stone** custom (plus the carver's "account stone") as Mission 2 lore proposals? | Use them as **[PROPOSAL]** until approved; no names for people. |
| Q2 | Is a **7-building** Kethven with 4 enterable buildings the right size for Mission 2? | Yes (same budget envelope as Morhal). |
| Q3 | Should the Mission 2 endings mirror Mission 1's three choices (release / keep / cut-stones), or be more distinct? | Release / Keep / Cut, as above. |
| Q4 | Should Mission 1's ending appear in Kethven's opening, epilogue, or both? | Both (notice + epilogue line). |
| Q5 | Reusing existing CC0 villager voice clips for the four new roles, or sourcing four new voices? | Reuse existing clips (no new downloads); revisit in an audio pass. |
| Q6 | Raise the global asset-size guard from 40 MB to fit the new zone and four characters (~+7–8 MB), zones still ≤8 MB / 300k tris and characters ≤1.5 MB / 20k tris? | Raise the total guard only; per-asset caps unchanged. |
| Q7 | May Kethven be revisited after its ending, like Morhal? | Yes; the road back to Morhal stays open, as does the road to Kethven once Mission 1 is ended. |
