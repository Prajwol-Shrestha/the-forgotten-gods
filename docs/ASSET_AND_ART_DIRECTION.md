# Asset & Art Direction

**Status:** Recommendations. **No asset has been acquired.** License details below must be **re-verified at acquisition time** — terms change, and this document is not legal advice.

> **[CONFIRMED 2026-12-26] Non-commercial hobby project, no budget.** That changes the rules below:
> - **CC-BY-NC is allowed.** Attribution is still mandatory.
> - **CC-BY-SA is allowed**, but derivatives of SA assets must stay under the same license. Note it in the ledger.
> - Mixamo is fine.
> - Paid stores, commissions and the "commercial OK" column no longer apply. The license ledger is still kept, for attribution and for "web distribution OK".
> - Hero assets are made in Blender or kitbashed from free sources, not commissioned.

---

## 1. Art direction **[RECOMMENDED]**

### 1.1 Style: "stylised realism, painted low-poly"

> **Superseded 2026-12-27 by D-54: "grounded painterly realism"** (see `VISUAL_FIDELITY_REVIEW.md`). The rules below still apply (light first, one palette per zone, eye-level detail, silhouettes, one kit family, AI images for reference only); the stylised geometry and its rationale do not.

Not photorealism, not toy-like low-poly. Think: clean, readable forms; moderate polygon counts; hand-painted or simple PBR textures with strong colour design; atmosphere from **lighting, fog, and palette** rather than texture detail.

**Why:**
- **Performance:** stylised assets look good at lower poly counts and texture sizes — exactly what integrated GPUs need.
- **Asset availability:** most high-quality free/affordable asset packs (CC0 and commercial) are stylised.
- **Consistency:** stylisation hides kitbash seams between sources better than realism.
- **Longevity:** stylised games age better.

The Lore Bible warns against everything being "dark, grey, or lifeless" (§15). The palette must include warmth and beauty.

**[APPROVED 2026-12-26]**, on condition that the result is **atmospheric and coherent, not generic low-poly**. Rules to get there:
1. **Light does the heavy lifting.** Baked bounce light and AO, a warm/cool contrast (hearth vs. snow and dusk), volumetric-looking fog layers (cheap height fog, light shafts as textured cards).
2. **A deliberate palette.** One colour script per zone and time of day, enforced with a colour-grading LUT. Kit colours are retinted to match; nothing keeps its pack-default colours.
3. **Hand-placed detail at eye level.** Clutter, wear, snow drifts against walls, icicles, footprints, ropes, carvings. Low-poly forms are fine; empty surfaces are not.
4. **Silhouettes with character.** Steep Nythvale roofs, carved gable ends, standing stones. Spend the polygons where the outline reads.
5. **One kit family.** Mixing packs only where they can be unified by the same textures and palette.
6. **Bevels and soft normals.** Avoid the faceted "default low-poly" look on hero assets.
7. **Early art test:** before full production, take one building plus one patch of burial ground to final quality and judge it on the reference machine (model pending confirmation).
8. **AI images [APPROVED policy]:** allowed for concept exploration and mood references only. Never used as shipped assets.

### 1.2 Nythvale (slice region) visual identity

Per Lore Bible §7.4 and §15:
- **Architecture:** timber halls on stone foundations, steep roofs, carved gable ends, burial mounds, carved standing stones, underground burial chambers.
- **Palette:** cold blues/whites of snow and lake ice; warm amber of hearths and lanterns; dark pine greens; **silver and deep blue** for Nymara-associated elements; **black, silver, faded violet** for Elyndra-associated elements (pale flowers, raven motifs).
- **Light:** low winter sun, long shadows, early dusk; interiors lit by fire; the sanctuary lit by cold reflected light from pools.
- **Contrast:** the village is lived-in and warm; wrongness is *specific* (a blank grave, a painted-over face), not a grimy filter.

### 1.2a The other regions: distinct, not reskinned winter (D-55)

Morhal's winter is only the opening setting. Each region gets its own architecture kit, materials, vegetation, wildlife, weather, lighting look and soundscape; nothing below is reused wholesale from Nythvale:

| Region | Environment | Architecture | Light / weather | Soundscape |
|---|---|---|---|---|
| **Nythvale** | Snowy northern forests, frozen lakes, burial settlements | Timber halls, log houses, stone footings, mounds | Low winter sun, cold blue, amber interiors, snow | Wind, pines, ice, hearths |
| **Verdant Reach** | Dense forests, ancient ruins, green wilderness | Overgrown ruins, wood-and-wattle | Dappled green canopy light, mist, rain | Birds, insects, leaves, streams |
| **Ashen Peaks** | Mountains, rocky terrain, mines | Fortified stone cities, mine works | Hard thin-air light, high wind, ash/dust | Wind on rock, echoes, forges, picks |
| **Thalassar** | Coast, harbours, sea cliffs | Maritime cities, piers, warehouses | Bright salt haze, storms | Surf, gulls, rigging, bells |
| **Solmere** | River valleys | Sandstone, monumental temples | Warm high sun, heat haze, golden dusk | River, reeds, wind in stone courts |

The descriptions above come from the established region list. Specific colour, weather and sound choices beyond them are **[PROPOSAL]** until each region's art test. The travel order and region-to-act mapping stay open (campaign structure).

**What the benchmark standardises (all regions):**
- PBR material rules and texel density
- the modular building-kit method
- terrain and vegetation pipeline
- LOD and draw-call budgets
- the lighting pipeline (HDRI + sun + sky + height fog + grade LUT as per-zone data)
- audio loudness and naming

**What it does not standardise:** palettes, HDRIs, grade, materials, plants, buildings, weather, sound sources.

### 1.3 Visual language for gameplay

- **Interactables:** subtle rim highlight only within range; never glowing sparkles everywhere.
- **Echo (Tidal Resonance):** translucent silver-blue figures, water-ripple distortion, faint reverse-time particle drift.
- **Enemy telegraphs:** consistent cue — posture + sound + brief pale glow.
- **Hollow traces (optional lore):** wrongness in geometry and text — inscriptions that trail off, architecture that doesn't line up. No monster imagery.

### 1.4 Originality

**[CONFIRMED]** Aethra must be original. Real-world cultures inform *structure* (clan assemblies, mound burials, carved stones), but symbols, scripts, and deities are invented. No copying of real runic alphabets verbatim for in-world scripts — design an original script (could be simple glyph set).

---

## 2. Asset needs for the slice

| Category | Quantity (approx.) | Notes |
|---|---|---|
| Player character | 1 | Rigged to shared humanoid skeleton |
| NPCs | 4–5 | Variants of 1–2 base meshes with different heads/clothes/colours |
| Enemy | 1 type | Non-humanoid or distorted humanoid; own rig or shared |
| Animations | ~40–60 clips | Shared across humanoids |
| Buildings | 6–8 | Modular kit (walls, roofs, doors, beams) |
| Props | ~60–100 unique | Furniture, graves, portraits, cups, boots, ledgers, tools, lanterns |
| Vegetation | ~10 types | Pines, shrubs, grass cards, dead plants |
| Terrain | 1 | Heightmap/mesh with splat textures |
| Sanctuary kit | ~20 pieces | Stone walls, pillars, arches, pools, stairs |
| Weapon | 1 | |
| Relic | 1 | Hero prop |
| Textures | Trim sheets + tileables | Wood, stone, snow, ice, cloth |
| VFX | ~6 | Echo, telegraph, hit, Strain distortion, dust, water |
| SFX | ~80–120 | Footsteps per surface, doors, ambience, creatures, UI |
| Music | 4–6 cues | Exploration, unease, sanctuary, combat, revelation, ending |
| UI art | Icons, parchment panels, evidence card frame, fonts | |

---

## 3. Sourcing options compared

| Source type | Cost | Legal clarity | Style consistency | Effort | Best for |
|---|---|---|---|---|---|
| **CC0 (public domain)** | Free | Excellent (no attribution required; credit anyway) | Varies by pack | Low–medium | Props, textures, HDRIs, prototype characters, many SFX |
| **CC-BY** | Free | Good — **attribution mandatory**, track carefully | Varies | Low | SFX, music, some models |
| **CC-BY-SA / CC-NC / GPL** | Free | **Risky for commercial games** (share-alike / non-commercial clauses) | — | — | **Avoid** unless purely internal |
| **Royalty-free purchased packs** | $–$$ | Depends on EULA; **check web-distribution clauses** | Good within a pack | Low | Characters, environment kits |
| **Commissioned custom** | $$–$$$ | Excellent if contract assigns rights | Perfect | High lead time | Hero assets: protagonist, relic, key NPCs, music |
| **In-house (Blender)** | Time | Excellent | Perfect | High | Kitbashing, sanctuary hero pieces, glue work |
| **AI-generated** | Low | **Unsettled** — copyright and training-data questions; some platforms/stores have disclosure rules | Variable | Medium (cleanup) | Concept exploration only, if at all — **needs your policy decision** |

### 3.1 Recommended sources (verify licenses at acquisition)

| Source | What | License (as understood; verify) |
|---|---|---|
| **Quaternius** | Stylised characters, Universal Animation Library (UAL 1 & 2: 250+ animations), environment packs | CC0 |
| **Kenney** | Props, modular kits, characters, UI, SFX | CC0 |
| **Poly Haven** | PBR textures, HDRIs, some models | CC0 |
| **ambientCG** | PBR textures | CC0 |
| **Mixamo (Adobe)** | Auto-rigging, large animation library | Free, Adobe terms permit embedding in commercial projects (no standalone redistribution of the animation data). **Verify current FAQ**; note that web builds make GLB files downloadable — confirm this counts as "embedded" |
| **Rokoko free animations** | Mocap clips | Commercial use allowed (verify) |
| **Freesound** | SFX | **Per-file**: CC0, CC-BY, or CC-BY-NC — **filter to CC0/CC-BY only**, record each |
| **Sonniss GDC bundles** | Large pro SFX library | Royalty-free, commercial use (verify per year's license) |
| **OpenGameArt** | Mixed | Per-asset license — filter carefully |
| **Paid stores (e.g., Synty, Fab/Unreal Marketplace, Unity Asset Store, itch.io packs)** | Characters/environment kits | **Each EULA differs.** Several restrict use to specific engines or forbid making raw assets accessible. **Browser games expose asset files to the user** — confirm the EULA permits web distribution before buying |

### 3.2 Practical strategy

1. **Prototype/greybox:** primitives + Kenney/Quaternius CC0.
2. **Slice art:** one consistent stylised kit family (e.g., Quaternius/Kenney + Poly Haven textures) unified via **shared materials, palette LUT, and lighting**. Characters from a CC0 base, customised in Blender. Animations from Quaternius UAL (CC0) and/or Mixamo, retargeted to one skeleton.
3. **Hero assets** (protagonist, relic, custodian, sanctuary centrepiece, main music theme): commission or create in-house once the art direction is approved — these define the game's identity.
4. **Audio:** Sonniss + CC0 Freesound for SFX; music commissioned (a composer for 4–6 short cues is affordable and hugely impactful) or carefully licensed.

---

## 4. License ledger (process — mandatory from the first asset)

Maintain `ASSET_CREDITS.md` (or a CSV) with **one row per asset**:

| Field | Example |
|---|---|
| Asset | `pine_tree_02.glb` |
| Source URL | link to the exact page |
| Author | name/handle |
| License | CC0 / CC-BY 4.0 / EULA name + version |
| License URL / copy | link + archived PDF/screenshot in `asset-src/licenses/` |
| Date acquired | 2027-01-10 |
| Attribution required | yes/no + exact text |
| Modified | yes/no |
| Commercial OK | yes/no |
| Web distribution OK | yes/no |

Rules:
- **No asset enters `public/` without a ledger row.**
- CC-BY credits shown in an in-game **Credits** screen.
- Avoid NC (non-commercial) and SA (share-alike) assets entirely unless the game will be non-commercial forever.
- Re-check licenses before any commercial release.

---

## 5. Technical asset specifications (budgets)

| Asset | Triangles | Textures | Notes |
|---|---|---|---|
| Player | ≤ 15k | 1× 1024² (2048² on high) atlas | ≤ 60 bones |
| NPC | ≤ 10k | 1× 1024² atlas, shared where possible | Shared skeleton |
| Enemy | ≤ 8k | 1× 1024² | |
| Building | ≤ 5k each (modular) | Trim sheets, shared | Lightmapped (UV2) |
| Small prop | ≤ 1k | Shared atlas | Instanced if repeated |
| Hero prop (relic, portrait) | ≤ 5k | 1024² | Inspectable — close-up quality |
| Tree | ≤ 3k LOD0, ≤ 500 LOD1, impostor/billboard LOD2 | Shared atlas | Instanced |
| Whole zone on screen | ≤ 300–500k visible | — | See performance doc |

- **Format:** GLB; meshopt compression; textures KTX2 (ETC1S for colour/most maps, UASTC for normals where quality matters).
- **Units:** metres, Y-up on export, consistent scale (character ≈ 1.75 m).
- **Naming:** `zone_category_name_variant` (e.g., `village_prop_cup_01`); collider proxies `COL_box_*`, `COL_hull_*`; interactable anchors `INT_<id>`; NPC camera anchors `CAM_<npcId>`.
- **Materials:** standard PBR (`MeshStandardMaterial`) only, unless a custom shader is justified. Minimise unique materials per zone (target ≤ 30).

---

## 6. UI art direction

- Parchment/vellum and carved-wood frames, silver inlay accents.
- Fonts: an open-licensed serif for headings (e.g., from Google Fonts with OFL license) and a highly legible sans for body; dyslexia-friendly option (OpenDyslexic, OFL).
- Evidence cards: thumbnail render of the object + title + type icon.
- Icons: simple glyphs that work in monochrome (accessibility).

## 7. Audio direction

- **Ambience-first.** Silence and space are part of the mood.
- **Music:** sparse, modal, acoustic instruments plausible for a northern frontier culture (strings, low winds, frame drum, voice without words) — but avoid direct pastiche of real cultural music.
- **Echo sound:** reversed, underwater-filtered textures.
- **Telegraph sound:** consistent, learnable.
- Formats: ~~Ogg Opus + AAC/M4A fallback~~ MP3 (universal; D-56); ambience loops streamed, SFX decoded into buffers.
- **Sourcing (D-56):** recorded, licence-checked audio only (CC0 today); no synthesised placeholders shipped. Ledger: `public/assets/audio/CREDITS.md`. Pipeline: `docs/AUDIO_PIPELINE.md`.
