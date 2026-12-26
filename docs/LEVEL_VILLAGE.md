# Zone A — The village (greybox)

**Status:** **[PROPOSAL]** layout, built as a walkable greybox (Stage 4). The places come from `GAME_DESIGN_DOCUMENT.md` §17.3; *where* they sit is new and open to change. No new canon.
Source: `tools/build_village.py` → `npm run assets`. Dev panel → **Zones / Teleport** to jump around.

## Map (north up, 1 char ≈ 5 m, playable radius 62 m inside forest)

```
                 forest
        .  (MOUND)              ~ ~ ~ ~ ~ ~
     .   ▲  sealed         ~ ~ LAKE (ice) ~ ~
  .   ▲ [door]  burial      ~  hut  ✕broken ~
 .      ▲  ▪▪▪▪▪ ground     ~ hut   hut  ~ ~
.          ▪▪▪▪▪              ~ ~ ~ ~ ~ ~
.            [HALL]▲chimney
.               ╲ channel            [house_a]
◯ stone      [FORGOTTEN] ● well
circle ──path──                 [WIDOW]
.     [house_b]                          [HUNTER]+lean-to
 .            [ELDER'S LONGHOUSE]
  .  ⌂ waystation
   ╱ road (arrival, SW)
```

| Place | Position (x, z) | Notes |
|---|---|---|
| Arrival / waystation | (−36, 36) / (−28, 36) | Road from the SW edge to the well. Mound and lake visible from the road |
| Well + stone channel | (0, 0) | Channel runs toward the mound and ends at a grate before the hall |
| Widow's house | (10, 12) | Enterable, door faces the well |
| The forgotten house | (−13, 8) | Enterable, door faces the well |
| Elder's longhouse | (2, 26) | Enterable, 18 × 8 m |
| Custodian's hall | (−10, −18) | Enterable, chimney (landmark), backs onto the burial ground |
| Burial ground | (−12, −31) | 20 markers in 4 rows; 4 standing stones arc around the mound |
| Burial mound + sanctuary door | (−30, −40); door (−24, −29) | Mound is climbable (~32°). The door leads into the sanctuary (Zone B); not gated yet |
| Lake | centre (42, −42) | Walkable ice, 3 fishing huts, broken-ice site (44, −38) |
| Hunter's lodge | (30, 16) | Exterior + lean-to and woodpile |
| Two more homes | (20, −4), (−22, 24) | Exterior only |
| Stone circle (optional) | (−52, 2) | Western clearing via a forest path from the forgotten house |

## Known greybox limits

- Interiors are unlit (lantern and interior lighting come later in Stage 4).
- Broken-ice site is walkable (the ice collider runs under the dark patch).
- One fixed sun shadow covers the whole zone, so shadows are soft; a following sun comes with the lighting work.
- 20.9k render triangles, 30 draw calls, 557 kB.

## Dev note

The asset live reload stops working after Vite restarts itself because `vite.config.ts` changed. Restart the dev server after editing that file.
