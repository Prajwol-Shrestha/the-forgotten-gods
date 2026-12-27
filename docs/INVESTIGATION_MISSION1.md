# Mission 1 investigation graph (greybox) — **[PROPOSAL]**

Source of truth: `src/content/investigation.ts` (this page is a readable snapshot for the paper/greybox playtest, Stage 5 gate). All clue text is placeholder paraphrasing GDD §17.3; conclusions restate GDD §17.2/§17.4. No new canon.

## How it plays

- Inspecting or reading a place records its **clue** (notice at the top of the screen). Raising the lantern (F) close to the worn burial markers records **names** (ending C counts them, 3+ needed) and the *Names in raking light* clue.
- **Evidence board (B):** pick 2–3 found clues → Connect. A miss says "These don't seem connected" and costs nothing; after 3 misses the journal shows hints on its own (or press *Hint* on a question).
- **Journal (J):** the main question, its sub-questions (answered ones show the conclusion), and recorded clues.
- The **door beneath the mound is barred** until *The custodian goes beneath the mound*. Planned second route: the hunter's hidden path (needs trust, Stage 6).

## Conclusions and routes (any one route works)

| Conclusion | Routes | Unlocks |
|---|---|---|
| Someone is missing, and the village does not know it | letter + two cups · letter + portrait · two cups + portrait | journal answer |
| The names were taken from the graves | blank marker + chisel marks · chisel marks + lineage gaps · blank marker + names in raking light | journal answer |
| A funeral procession drowned when the ice broke | broken ice + forgotten home · broken ice + lineage gaps · broken ice + shredded nets + blank marker | journal answer |
| The custodian goes beneath the mound | ritual records + mud robes · mud robes + well channel · ritual records + well channel | **sanctuary door**; 3 sanctuary questions |
| *The custodian is hiding a crime* (plausible but wrong) | chisel marks + ritual records · chisel marks + mud robes | tentative; struck through once either of the next two exists |
| The village gave its memories to the water | journal + sealed records · ritual records + deepest pool · journal + deepest pool | required for endings A–C |
| The forgetting travels through the water | well stillness + sluice · well channel + sluice · well stillness + well channel + deepest pool | ending B |
| The seal holds the rite | sealed records + deepest pool · sealed records + relic | ending A |
| The drowned were never given their rites | journal + blank marker · journal + forgotten home · burial niches + blank marker | ending C (+ 3 names; NPC support comes in Stage 6) |

Optional / supporting clues with no route yet: hunter's traps, older carving (stone circle), six mark-stones (household-marks puzzle, later). Echo and Testimony clues add routes when those systems exist.

## Checked by tests (`src/game/investigation.test.ts`)

Every conclusion has ≥ 2 routes of 2–3 real clues; no clue set reaches two conclusions; every clue has a source; the sanctuary door is reachable from village clues alone by ≥ 2 routes; ending conditions match GDD §17.4.

## Dev shortcuts

Dev panel → Investigation: *find all clues*, *recover all names*, *reset investigation*.
