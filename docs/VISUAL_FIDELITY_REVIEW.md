# Visual Fidelity Review and Proposal

**Status: direction APPROVED 2026-12-27 (D-54).** Benchmark approved in four gated stages (§9). No full environment rebuild until the benchmark is reviewed.

Written 2026-12-27 against branch `stage-6-8` (three r188, WebGLRenderer).

---

## 0. Summary

- **Why the scene looks basic.** Mostly the assets (about 70%): stacked-cone trees, boxes with cylinders for logs, one tiled snow texture, a mannequin. The rest is rendering setup (about 30%): no image-based lighting, no anti-aliasing, a flat sky, linear fog, ACES tone mapping and no grading. Fixing the rendering alone would make the current boxes look like well-lit boxes. Fixing the assets alone would leave them looking flat and jagged. Both are needed, and assets are the larger job.
- **What is reachable in a browser.** A grounded, art-directed dark-fantasy look at village scale, comparable in *quality of light, material and composition* to the references, not in raw detail. Hellblade II depends on Unreal 5's Lumen/Nanite and film-grade scans; that is out of reach, and I won't promise it. Witcher 3 and Kingdom Come-style *believability* (proportions, construction, weathering, warm/cold light) is reachable in a small space.
- **Recommended direction: "grounded painterly realism".** Realistic proportions, PBR materials and construction detail. Art-directed light, fog and grading. Characters semi-realistic but restrained (hoods, cloth, distance) to avoid an uncanny look.
- **Before building the world:** a one-house benchmark scene (§8) to prove the look on your actual Mac.
- **Biggest constraint:** asset authoring. I can script a lot in Blender: logs, beams, shingles, rocks, terrain, branch-card trees, layout and baking. I cannot hand-sculpt hero characters or paint bespoke textures. §9 lists where human hands, or a carefully chosen free or paid asset, are needed.

### 0.1 Phase 0 decision register (2026-12-27)

| # | Question | Decision |
|---|---|---|
| P0-1 | Visual direction | **Approved: grounded painterly realism.** Believable, art-directed dark fantasy; not photorealism, not AAA reproduction. References guide believability only. |
| P0-2 | Renderer | **Keep three.js WebGLRenderer.** Priorities: HDRI lighting, tone mapping + grading, AA, sky dome + height fog, warm interior vs cold exterior, baked lighting, compressed textures. |
| P0-3 | New rendering dependencies | **None without a demonstrated concrete benefit.** |
| P0-4 | AO library (N8AO) | **No for now.** Evaluate built-in `GTAOPass` / `SSAOPass` first; reconsider only if the benchmark shows a meaningful gain at acceptable cost. |
| P0-5 | Benchmark | **Approved in four gated stages (§9).** Visual result + performance report after each; next stage only after review. Not an unconditional 6–9 week commitment. |
| P0-6 | Repeatability | The benchmark must prove a **pipeline**, not a showpiece: the village must be buildable at the same standard and budget with the same tools. |
| P0-7 | Hardware and tiers | **Provisional** until your exact Mac model and GPU are verified (O-01). No final Low/Medium/High budgets before that. |
| P0-8 | Environment rebuild | **Not authorised** until the benchmark results are reviewed. |
| P0-9 | Megascans / Mixamo | Avoid (licence risk for browser-delivered files), as recommended. |

---

## 1. Current visual weaknesses

These were measured in the dev build (village, 1024×768, DPR 1): **65–91 draw calls, 180–190k triangles.** That is well under the Medium budgets (≤ 150 calls, ≤ 500k triangles), so there is headroom to spend.

### 1.1 Caused by placeholder assets

| Area | What's wrong | Weight |
|---|---|---|
| **Trees** | Every pine is the same 4–5 stacked cones, faceted and flat-shaded. No branches, no needle cards, no silhouette variety, no wind. They read as toys at any distance. | **Very high** |
| **Buildings** | Boxes with cylinder "logs" stuck on the outside. No beams, rafters, purlins, ridge, eaves overhang, carved gables, door frames, windows, shutters, steps or chimney detail. Roofs are flat slabs with a white slab on top. Proportions are generic, not Nythvale's steep timber halls. | **Very high** |
| **Terrain and snow** | One tiled texture (Poly Haven Snow 02 has dark twig marks that repeat visibly). No drifts against walls, no trodden paths, no slope or rock blending, no transition to dirt or ice. The road is floating textured slabs. | High |
| **Vegetation and props** | No grass, dead stalks, shrubs, fences, woodpiles, tools or clutter. Empty surfaces everywhere (art rule 3 is unmet). | High |
| **Character** | Quaternius mannequin: no clothing, hair or face. The staff floats behind the back. Fine for testing, not for presentation. | High |
| **Materials** | Greybox materials tinted by name with triplanar 1k textures. No trim sheets, no edge wear, no moss or snow masks, no per-object variation. Every log shares one tint. | Medium |

### 1.2 Caused by rendering configuration

| Area | Current setting | Effect |
|---|---|---|
| **Ambient light** | `HemisphereLight` (sky/ground colour) | Flat, plasticky shading. No reflections, no directional sky fill. PBR materials can't look right without an environment map. |
| **Anti-aliasing** | `antialias: false`, no post AA | Jagged edges on every log, roof and branch. Very visible at DPR 1. |
| **Sky** | Solid colour background | No gradient, sun glow or clouds. It's the largest area on screen and the cheapest thing to fix. |
| **Fog** | Linear `Fog`, same colour as background | No aerial perspective, no height fog in hollows, no depth layering. |
| **Tone mapping and grading** | ACES Filmic, no LUT | ACES shifts hues and desaturates highlights. With no grade, there's no colour script (art rule 2 is unmet). |
| **Ambient occlusion** | Baked only in a lightmap test (widow's house); nothing elsewhere | Objects float. No contact darkening where walls meet snow. |
| **Warm/cold contrast** | Interiors lit by the same hemisphere | No hearth glow, emissive windows or lantern spill against cold dusk. This is one of the cheapest wins for mood. |
| **Shadows** | One 2048² PCF-soft map following the player (≈ 2.9 cm/texel) | Already decent. Not the problem. |
| **Post-processing** | None | No bloom on fire, vignette, grain or grade. |
| **Resolution** | DPR capped at 1 | Correct for performance on integrated GPUs, but it makes AA essential. |

### 1.3 What more shaders would *not* fix

AO, bloom and grading on stacked-cone trees give lit stacked-cone trees. The trees, houses and character have to be replaced. Rendering work comes first only because it's cheap, it's needed anyway, and it shows how much of the gap is lighting.

---

## 2. The new visual target and the trade-off with the approved direction

**Approved today (2026-12-26):** "stylised realism, painted low-poly". Clean readable forms, moderate polygon counts, atmosphere from light, fog and palette.

**Proposed:** "grounded painterly realism":

| | Current (stylised) | Proposed (grounded painterly realism) |
|---|---|---|
| Geometry | Simplified forms, bevels | Real construction: individual logs with notched corners, beams, rafters, shingles, stone courses. Believable proportions. |
| Materials | Simple PBR or hand-painted, strong colour | Photographic PBR (Poly Haven / ambientCG CC0), trim sheets, weathering masks (moss, snow, wet, edge wear). Retinted to the palette. |
| Light | Baked bounce + fog layers | Same, plus image-based lighting, a cinematic grade, and warm interior light against cold exterior. |
| Characters | Stylised | Semi-realistic body and clothing, restrained faces (hoods, beards, distance). |
| Look | Readable, timeless | Closer to the references; mood carried by light. |

**Costs of switching:**
1. **Asset effort roughly 2–3× per object.** Realism exposes errors that stylisation forgives (wrong scale, missing joints, repeating textures).
2. **Fewer free assets.** Most free packs are stylised (Quaternius, Kenney). Realistic CC0 trees and buildings are rare (§4), so we build more ourselves.
3. **Heavier GPU and memory load.** More texture sets, alpha-tested foliage, post-processing. The Low tier (Intel integrated graphics) gets noticeably plainer (§6).
4. **Uncanny-valley risk** with realistic faces and animation. Hence the restrained character approach.
5. **Consistency is harder.** Mixing scanned materials from different sources needs a strict palette and grade.

**What carries over:** every art rule from §1.1 still applies: light does the heavy lifting, one colour script per zone, detail at eye level, strong silhouettes, a single kit family, and AI images for reference only.

---

## 3. Recommended rendering techniques

Everything below exists in three.js core or `three/addons`. **Only one optional new dependency is suggested (N8AO), and only if the built-in AO is too slow.** I recommend **staying on WebGLRenderer.** WebGPURenderer is viable, but reports show it can be slower on many-mesh scenes, our custom triplanar GLSL would need a TSL rewrite, and nothing below requires WebGPU.

Cost is GPU time per frame at about 1440×900 on Medium hardware (Iris Xe / M1 class). These are **estimates to verify** on the benchmark scene, not measurements.

| # | Technique | Visual benefit | Cost | Complexity | Tier |
|---|---|---|---|---|---|
| R1 | **Image-based lighting**: snowy-overcast HDRI from Poly Haven (CC0) through `PMREMGenerator` as `scene.environment` | **Very high.** PBR reads correctly, sky-coloured fill, subtle reflections on ice and wet wood. Replaces the flat hemisphere. | ≈ 0 per frame (one-time prefilter); about 6 MB of texture memory | Low | All |
| R2 | **AgX tone mapping + colour-grading LUT** (`LUTPass` / `LUT3dlLoader`), one LUT per zone and time of day | **High.** Cohesive colour script, no ACES hue shift, a controllable "cold blue snow / amber hearth" split. | ≈ 0.2 ms | Low (LUTs authored in Blender or any grading tool) | All |
| R3 | **Anti-aliasing**: SMAA (`SMAAPass`) on Low/Medium; MSAA 4× render target on High | **High.** Removes jagged logs and branch edges. | SMAA ≈ 0.5–1 ms; MSAA more on integrated GPUs | Low | All |
| R4 | **Sky**: gradient dome with sun glow and slow cloud layer (one shader), or a blurred HDRI background | **High.** Biggest screen area. Fog colour matches the horizon. | ≈ 0.1 ms | Low | All |
| R5 | **Height fog + aerial perspective**: patch three's fog shader chunk (exponential distance × height falloff, colour toward the sun direction) | **High.** Depth layering, mist in the lake basin and hollows, distant trees fade blue. | ≈ 0.1 ms (per-pixel maths in existing shaders) | Low–medium | All |
| R6 | **Fog and light-shaft cards**: textured soft planes (camera-facing, depth-faded) in doorways, the forest and sanctuary shafts | Medium–high. Volumetric feel without raymarching. | Overdraw-bound; ≈ 0.3 ms if kept to a dozen | Low | Medium+ |
| R7 | **Baked lighting** (existing Blender pipeline): lightmaps + AO for static buildings, rocks, terrain | **Very high.** Contact shadows, bounce light, warm interiors. No per-frame cost. | 0 ms; about 1–4 MB per lightmap (KTX2) | Medium (UV2, bake time) | All |
| R8 | **Screen-space AO** for dynamic contact: `GTAOPass` (built in), half resolution | Medium on top of baked AO: characters and props ground better. | ≈ 1.5–3 ms on integrated graphics; more at full resolution | Low | **High only** (Medium if it fits) |
| R8b | *Alternative:* **N8AO** (MIT, half-res mode) if GTAO is too slow or noisy | Same | Reported 2–4× faster in half-res mode | Low (one dependency) | High |
| R9 | **Warm interior lights**: one shadowless point light per hearth with flicker, emissive windows, light baked into the interior lightmap | **Very high for mood.** The warm/cold contrast the brief asks for. | ≈ 0.2 ms per small light (forward); keep ≤ 3 visible | Low | All (Low: baked + emissive only) |
| R10 | **Subtle bloom** (`UnrealBloomPass` at half res, high threshold) for fire, lanterns, Echo | Medium. Light reads as glowing. | ≈ 0.8–1.5 ms | Low | Medium+ |
| R11 | **Vignette + film grain + mild chromatic softness** in the final pass | Low–medium. Cinematic framing. | ≈ 0.1 ms | Low | All (grain toggle in accessibility) |
| R12 | **Shadows**: keep the one follow-shadow; 1024² Low/Med, 2048² High; contact-hardening off | Already fine | 1–3 ms (redraws casters) | — | Medium+ (Low: blob shadows) |
| R13 | **Cascaded shadows** (`CSM`, 2 cascades) for long shadows across the village | Medium: distant buildings and trees cast shadows too | +1–2 ms; a reported r186 metalness bug to check | Medium | **High only, later** |
| R14 | **KTX2 textures** (Basis: UASTC for normals, ETC1S for colour/roughness) via glTF-Transform | No visual change; **4–6× less GPU memory**, enabling 2k hero textures | Decode at load (worker) | Low–medium (pipeline step) | All |
| R15 | **Instancing + LOD + impostors** for trees and rocks (`InstancedMesh`, 3 LODs, far billboard) | Enables real forest density | Saves draw calls | Medium | All (density per tier) |
| R16 | **Wind sway** in the foliage vertex shader | Medium: the forest feels alive | ≈ 0 | Low | All |
| R17 | **Adaptive render scale**: lower internal resolution when frame time exceeds target, raise when there's headroom | Stable frame pacing | Saves time | Low–medium | All |

**Rejected or deferred:**

- Ray-marched volumetric fog (official example is WebGPU-only; expensive; cards give 80% of it).
- Screen-space reflections (little snow-scene benefit; the ice gets env-map reflections instead).
- Depth of field during gameplay (dialogue camera only, maybe later).
- Motion blur.
- Real-time global illumination.
- A WebGPU migration.

**Frame budget, Medium (16.6 ms at 60 fps):** scene ≈ 7–9 ms, shadows ≈ 2 ms, post-processing (AgX/LUT + SMAA + bloom + vignette) ≈ 2–2.5 ms, JS ≈ 4 ms. GTAO doesn't fit Medium unless the benchmark shows otherwise.

---

## 4. Recommended asset sources (licences checked 2026-12-27)

Preference order: **CC0 > permissive with simple attribution > anything else.** A browser game ships its GLB and texture files to every player, and they can be extracted. Licences that forbid redistributing raw files are therefore a real risk for us, not a technicality.

| Need | Source | Licence | Quality / fit | Verdict |
|---|---|---|---|---|
| PBR textures (wood, bark, stone, snow, plaster, roofing) | **Poly Haven** (in use: 6 sets) | CC0 | Excellent scans, consistent capture | **Primary** |
| PBR textures (more snow, ice, moss, dirt variants) | **ambientCG** | CC0 | Very good; wider snow/ice range (Snow 007–010, Ice 001–004) | **Primary** |
| HDRI skies (overcast winter, dusk) | **Poly Haven HDRIs** | CC0 | Excellent | **Primary** (R1) |
| Scanned rocks, logs, stumps | **Poly Haven models** | CC0 | Good, limited range | Use where they fit; check each |
| Buildings | No suitable CC0 realistic medieval timber hall found (free CGTrader/Sketchfab listings use custom "royalty free" or CC-BY terms, often not game-ready) | — | — | **Build in Blender** (scripted kit: logs, beams, shingles, stone courses, carved gable trims) |
| Conifer trees | No realistic CC0 conifer pack found. Quaternius trees are CC0 but stylised. | — | — | **Build in Blender**: scripted trunks/branches + needle-card textures from CC0 photos. Option: Blender's Sapling Tree Gen extension. |
| Megascans / Megaplants (Fab) | Fab Standard License; free library since 2026-11 | Commercial use in projects allowed; **no redistribution of assets on their own**. One source flags an older addendum limiting some free Megascans to evaluation. | Top quality | **Risky for a browser game** (extractable files) and inconsistent with "never commercial" simplicity. Only after reading the EULA on each listing; I recommend avoiding it. |
| Character base mesh | **MPFB2 (MakeHuman for Blender)** | Plugin GPL; **assets and output CC0** | Realistic-proportioned base, clothes, hair, rig | **Primary** for the traveller and villagers. Needs custom clothing and materials. |
| Animations | **Quaternius Universal Animation Library** (in use) | CC0 | Good locomotion; generic | **Primary.** Retarget to the MPFB2 skeleton. |
| Animations | **Mixamo** (Adobe) | Free for games; **forbids redistributing raw character/animation files**. Official terms page is hard to verify. | Large library | **Avoid**, or only after a written answer from Adobe: shipped GLBs in a browser may count as redistribution. |
| Grass, shrubs, dead stalks | Build from CC0 photo atlases (Poly Haven / ambientCG) as alpha cards | CC0 | Good with care | Build |
| Sound | Procedural (current policy) | — | — | Unchanged |

Attribution is tracked per folder in `CREDITS.md` files and on the credits screen, as now.

---

## 5. Estimated performance costs and quality tiers

The reference hardware is **still unconfirmed (O-01)**. These tiers extend `PERFORMANCE_STRATEGY.md`; I'm not assuming your Mac's GPU.

| Setting | **Low** (Intel UHD/Iris Plus) | **Medium** (Iris Xe, M1/M2 base) | **High** (M-series Pro/Max, discrete) |
|---|---|---|---|
| Target | 30 fps, ~1280×800 internal | 60 fps, ~1440×900 | 60 fps, native-ish (render scale up to 1.5) |
| Adaptive render scale | 0.7–1.0 | 0.8–1.0 | 0.9–1.5 |
| Lighting | Baked + IBL, no real-time shadows (blob decals) | Baked + IBL + 1024² follow shadow | Baked + IBL + 2048² (CSM later) |
| AO | Baked only | Baked only | Baked + GTAO half-res |
| AA | SMAA | SMAA | MSAA 4× or SMAA |
| Post | AgX + LUT + vignette | + bloom (half-res) | + bloom, grain, fog cards |
| Fog | Height fog | Height fog + cards | Height fog + more cards |
| Trees | Hero LOD within 15 m, impostors beyond 40 m, 50% density | 25 m / 60 m, 75% | 40 m / 90 m, 100% |
| Grass and clutter | Paths and walls only | Short range | Longer range |
| Textures (KTX2) | 1k | 1k (2k hero) | 2k |
| GPU texture memory | ≤ 120 MB | ≤ 200 MB | ≤ 350 MB |
| Draw calls (village) | ≤ 120 | ≤ 150 | ≤ 250 |
| Triangles visible | ≤ 300k | ≤ 600k | ≤ 1.2M |

First run picks a tier with a short benchmark. The player can always override it. Adaptive scaling handles thermal throttling during long sessions.

---

## 6. Development complexity

Rough single-developer estimates (me scripting and integrating, you reviewing and doing any hand art):

| Work | Complexity | Estimate | Who |
|---|---|---|---|
| Rendering foundation (R1–R5, R9, R11, R17, tier switch, perf overlay) | Low–medium | 3–5 days | Me |
| Height fog + fog cards + bloom + grain | Low | 2–3 days | Me |
| KTX2 pipeline + LOD/instancing tooling | Medium | 3–4 days | Me |
| Terrain material (slope/paint blend snow, rock, dirt, ice; drifts; trodden paths) | Medium | 4–6 days | Me |
| Timber-hall kit (procedural in Blender: notched logs, beams, rafters, shingles, stone footing, door, window, gable carving trims) | Medium–high | 1.5–2.5 weeks for the benchmark house | Me (carvings may need hand modelling or a CC0 trim texture) |
| Pine generator (trunk, branches, needle cards, 3 LODs + impostor, wind) | High | 1.5–2 weeks for 4–5 convincing variants | Me; quality depends on the needle-card texture |
| Rocks and props (scanned CC0 where possible, scripted otherwise) | Medium | 3–5 days | Me |
| Traveller (MPFB2 base, clothing, cloak, hair, retargeted UAL animations) | High | 2–3 weeks to a semi-realistic standard | **Mixed.** I can assemble and rig; clothing quality really needs hand modelling or sculpting. |
| Benchmark review, tuning, hardware test | — | 2–4 days | You + me |

**Benchmark total: roughly 6–9 weeks of focused work.** The rendering foundation alone (week 1) gives a visible jump, even on the current greybox.

---

## 7. Recommended visual direction

**Adopt "grounded painterly realism" with a gate:** approve the direction *provisionally*, build the benchmark scene, judge it on the reference Mac, then commit (or fall back to the stylised direction with the improved lighting, which carries over either way).

Key principles:
1. **Light first.** IBL + baked bounce + warm/cold contrast + height fog + grade. Every zone gets a colour script (village dusk: desaturated blue-grey snow, deep green-black pines, amber windows; sanctuary: cold teal pool light).
2. **Construction you can believe.** Logs notch at corners, roofs have rafters and overhangs, stones sit under timber, snow lies where wind leaves it.
3. **Material variation over texture resolution.** Weathering masks, per-instance tint, moss and snow by slope. 1k textures used well beat 4k used flatly.
4. **Silhouettes.** Ragged pines in 5 variants, steep Nythvale roofs, carved gable ends, standing stones.
5. **Restrained humans.** Hoods, scarves, cloaks and distance. Realistic proportions, no close-up facial drama.
6. **Composition.** Framed views: the village from the road, the hall door with hearth light, the lake at dusk. The camera and fog are art tools.
7. **Borrow qualities, never copy.** Nothing from the reference games' assets, layouts or recognisable designs.

---

## 8. Benchmark scene specification: "Morhal art test"

A separate dev zone (`art_test`), not part of the game, reachable from the dev menu.

**Area:** about 40 × 40 m on a gentle slope, ringed by forest and fog so no edge shows.

| Element | Spec | Budget |
|---|---|---|
| **Hero timber hall** | Nythvale longhouse, about 8 × 12 m. Stone footing (two courses, mortar), notched logs, corner crossings, steep shingled roof with rafter ends and eaves overhang, carved gable boards, door with frame and iron fittings, one shuttered window, chimney smoke card, snow on the roof and drifted against the windward wall, icicles. Door open: hearth glow inside (a partial interior: hearth, bench, hanging pot). | ≤ 40k tris; 1 trim sheet (2k) + 3 tileables (1k); lightmap 1k |
| **Snowy ground** | Slope-blended snow/rock/dirt, drifts, a trodden path to the door, footprints decal trail, a frozen puddle | Terrain ≤ 20k tris; 4 material layers |
| **Pine trees** | 5 distinct variants (young, mature, tall broken-top, dead silver snag, snow-laden), 12–20 instances, wind sway | Hero LOD ≤ 12k tris each; needle atlas 2k |
| **Rocks and props** | 4 rock variants (snow-capped), woodpile under the eave, a sledge, a fence run, a drying rack with furs, a water bucket with an ice skin | ≤ 40k tris total |
| **Storytelling details** (placeholder, labelled) | Two cups on the bench by the door; a child's carved figure on the step; a household mark painted over on the door post; a second line of footprints that stops mid-path; a fresh grave marker with no name | Small props |
| **Light** | Low dusk sun (cold, long shadows), overcast HDRI, amber hearth spill through the door and window, a lantern on a post | 1 sun + ≤ 2 point lights |
| **Player character** | Traveller in a cloak and hood with a staff, for scale (MPFB2-based draft; the mannequin as a stand-in until ready) | ≤ 25k tris; 1–2 materials |
| **Camera** | 3 saved review shots (approach from the path, door close-up with hearth, wide over the roof to the forest) + free roam | — |

**Pass criteria (judged by you on the reference Mac):**
1. Side by side with the reference qualities (believable construction, material response, warm/cold light, depth): "this is the direction".
2. Medium tier holds 60 fps (or Low holds 30 fps) over a 20-minute session; draw calls ≤ 80; GPU texture memory ≤ 120 MB.
3. Nothing reads as a generic asset pack; palette coherent under the grade.

**If it fails:** keep R1–R5 and R7–R11 (they help any style), return to stylised geometry per §1.1, and reuse the tooling.

---

## 9. Practical implementation roadmap (approved as gated stages)

Each stage ends with **screenshots (before/after at the same saved camera shots), a performance report** (frame cost, draw calls, triangles, GPU texture memory, measured on your Mac), and a **repeatability check**. The next stage starts only after your review.

| Stage | Content | Repeatability evidence (what proves it scales to the village) | Exit |
|---|---|---|---|
| **B1. Lighting baseline** ✅ approved 2026-12-27 (`benchmark/B1_RESULTS.md`); B3 smooth-shading standard landed early (`benchmark/B3_PROGRESS.md`) | HDRI environment lighting, AgX tone mapping, data-driven colour grade (LUT generated from per-zone grade settings), SMAA, gradient sky dome, height fog, pooled warm interior lights against the cold exterior. **Applied to the existing village**, so the lighting share of the gap is visible. | Everything is per-zone data in `zones.ts` (sky, fog, grade, HDRI); no per-object tweaks; the sanctuary uses the same pipeline with its own settings. Cost measured on the whole village, not a cropped view. | Your review of screenshots + numbers |
| **B2. One longhouse** | Procedural timber-hall kit in Blender (notched logs, beams, rafters, shingles, stone footing, door, window, gable trims), trim sheet + tileables, lightmap bake, **KTX2 texture pipeline**. | The house is **generated from parameters** (size, roof pitch, door side, wear). Proof: the same kit produces 3 different houses with no hand edits; triangles, materials and texture memory per house reported, then projected to 10 houses. | Review |
| **B3. Snow, trees, rocks, props** | Terrain blend material (snow/rock/dirt/ice, drifts, trodden paths), pine generator (5 variants, LODs, impostors, wind), rocks, props, storytelling details; instancing. | Placement is **rule- and data-driven** (scatter rules, prop lists), with per-tier density. Cost reported for a full-village-density forest ring, not just the benchmark plot. | Review |
| **B4. Traveller + evaluation** | MPFB2-based traveller with clothing, retargeted animations; built-in AO options evaluated (P0-4); complete scene judged at the saved shots and in free play; 20-minute session on your Mac. | Projection of the whole village built this way against the (provisional) budget; list of what needs hand work. | **Go / no-go** for the environment rebuild |

**Risks:**
- Tree quality depends on a good needle-card texture. I'll test it early in B3.
- Character clothing may need hand work outside what I can script.
- An Intel-class Low tier, if your Mac turns out to be one, will look much plainer.

---

## Sources

- three.js docs: [GTAOPass](https://threejs.org/docs/pages/GTAOPass.html), [SSAOPass](https://threejs.org/docs/pages/SSAOPass.html), [CSM](https://threejs.org/docs/pages/CSM.html), [SunLightShadow](https://threejs.org/docs/pages/SunLightShadow.html), [WebGPURenderer manual](https://threejs.org/manual/en/webgpurenderer), [WebGPU volume lighting example](https://threejs.org/examples/webgpu_volume_lighting)
- [N8AO (GitHub)](https://github.com/N8python/n8ao); [HBAO vs N8AO thread](https://discourse.threejs.org/t/new-ambient-occlusion-example-hbao-vs-n8ao/58847)
- [CSM + metalness issue in r186 (forum)](https://discourse.threejs.org/t/csm-makes-any-gltf-assets-with-metalness-black/94231.md)
- [Choosing texture formats for WebGL and WebGPU (Don McCurdy)](https://www.donmccurdy.com/2024/02/11/web-texture-formats/); [Khronos KTX 2.0 press release](https://www.khronos.org/news/press/khronos-ktx-2-0-textures-enable-compact-visually-rich-gltf-3d-assets)
- [AgX tone mapping discussion](https://discourse.threejs.org/t/is-agx-tonemapping-implemented-correctly/60609); [Tone mapping overview](https://discourse.threejs.org/t/tone-mapping-overview/75204)
- [High-performance ground fog (forum)](https://discourse.threejs.org/t/high-performance-ground-fog-for-games-three-js/88522)
- [WebGPU migration guide 2026 (Utsubo)](https://www.utsubo.com/blog/webgpu-threejs-migration-guide)
- [Megascans free again (Evermotion)](https://evermotion.org/articles/show/13351/quixel-megascans-is-free-again-and-this-time-it-s-permanent); [Megascans licence and AI terms (3dxdev)](https://3dxdev.com/assets/quixel-megascans-free-fab/)
- [Mixamo FAQ: licensing (Adobe community)](https://community.adobe.com/t5/mixamo-discussions/mixamo-faq-licensing-royalties-ownership-eula-and-tos/td-p/13234775)
- [MPFB2 (GitHub)](https://github.com/makehumancommunity/mpfb2); [MakeHuman licence](https://static.makehumancommunity.org/about/license.html); [CG Channel on MPFB 2](https://www.cgchannel.com/2025/03/check-out-open-source-blender-character-generation-plugin-mpfb-2)
- [ambientCG snow textures (CC0, Commons mirror)](https://download.osmand.net/wiki/File:Snow010A_PREVIEW.jpg)
- [Quaternius Stylized Nature MegaKit (CC0)](https://quaternius.itch.io/stylized-nature-megakit); [Quaternius Textured LowPoly Trees (CC0)](https://quaternius.itch.io/textured-lowpoly-trees)
