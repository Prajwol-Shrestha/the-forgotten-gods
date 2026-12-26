# Zone B — The sanctuary (greybox)

**Status:** **[PROPOSAL]** sizes and placement, built as a walkable greybox (Stage 4). The room sequence is from `VERTICAL_SLICE_PLAN.md` §2.1; no new canon.
Source: `tools/build_sanctuary.py` → `npm run assets`. Enter through the door at the foot of the burial mound (village spawn `sanctuary_door`), or dev panel → **Zones**.

## Route (north and down; 1 char ≈ 4 m)

```
                 [ DEEPEST POOL ]  y −5.5   pool rim, ending actions later
                        |
                 [ LOWER CHAMBER ] y −5.5   4 pillars: fight or sneak
                        |
                     ramp ↓ 3 m (14°)
                        |
                  [marks door]     y −2.5   six mark stones (puzzle later; open now)
                        |
 [ SLUICE CHAMBER ]–[ NICHES ]     y −2.5   record niches; sluice: channel + 3 gates
                        |
                     stairs ↓ 2.5 m
                        |
                 [ UPPER HALL ]    y 0      relic on a plinth, 4 biers
                        |
                     entry  ← door from the village (TRIG_exit behind you)
```

| Room | Size (m) | Floor y | Spawn |
|---|---|---|---|
| Entry passage | 3 × 12 | 0 | `default` |
| Upper burial hall | 14 × 12, 5 high | 0 | `hall` |
| Record niches | 10 × 10 | −2.5 | `niches` |
| Sluice chamber (side branch) | 14 × 12 | −2.5 | `sluice` |
| Lower chamber | 16 × 16, 6 high | −5.5 | `lower` |
| Deepest pool | 14 × 16, 7 high | −5.5 | `pool` |

## Doors between zones

- `TRIG_` boxes with `zone` and `spawn` custom properties are doors. Walking in loads the target zone and places you at that spawn. Facts carry over.
- A door only fires after you have stood outside every trigger, so arriving next to one can't bounce you back.
- CI checks that every door's target zone exists and has the named spawn.

## Known greybox limits

- Lit by ambient light only (no sun indoors); the lantern comes later in Stage 4.
- Puzzles (sluice, marks door), the relic's reaction, the enemy and the pool's ending actions are not built; their rooms are placeholders.
- Sanctuary access is not gated yet; it should open on the conclusion "the custodian goes beneath the mound" or the hunter's hidden path (Stage 5).
- 1.7k render triangles, 73 kB.
