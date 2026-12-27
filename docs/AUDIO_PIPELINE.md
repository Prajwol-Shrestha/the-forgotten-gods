# Aethra: audio pipeline and Morhal sound design (D-56)

**Status:** v1 built for Morhal (village + sanctuary). All audio is sourced recordings; the procedural placeholder synth is removed.

## 1. Recommended architecture

```
                 ┌ ambience bus ┐  streamed beds (2 crossfading <audio> per layer) + spatial loops (PannerNode)
Sources ─────────┤ sfx bus      ├─► master ─► muffle low-pass (Echo strain) ─► speakers
                 └ music bus    ┘  streamed cues with rests between plays
```

| Need | How |
|---|---|
| Ambient layers | Each ambience (`wind`, `lake`, `interior`, `cave`, …) is a list of looping layers with their own levels (`AMBIENCE_LAYERS`). Changing ambience crossfades (2.5 s); faded-out streams are released. |
| Looping without gaps | Beds stream through two `<audio>` elements that overlap 2 s at the wrap, so MP3 encoder padding never causes a click. The build step also bakes a crossfaded seam into each file. |
| Memory | Long beds and music are **streamed** (a 75 s stereo bed is about 1 MB on disk and about 0 MB decoded). Only short sounds are decoded (about 6 MB total). |
| Spatial audio, distance attenuation | `AudioEngine.emitter()`: decoded loop → `PannerNode` (equal-power, inverse distance, ref 1.5 m, max 22 m). The listener follows the camera every frame. Hearths are placed in every interior today. |
| Zone transitions | The zone change plays a door sound. Ambience crossfades as the player crosses ambience triggers or interior volumes. Emitters stop on `exitZone` (zone cleanup, D-35). |
| Mixing, volume controls | Master/ambience/effects/music buses, user sliders in Settings (music slider added), dev panel sliders. |
| Surface footsteps | `collision.surfaceAt()` → `FOOTSTEP_SOUND[surface]`: 6–8 real steps per surface sliced from walking takes. Cloth rustle every other step when running. |
| Avoiding repetition | `ShuffleBag`: every variant once per round, never the same twice in a row, plus ±5–8 % pitch and ±10 % gain jitter. Music cues rest 40–140 s between plays. |
| Autoplay restrictions | The `AudioContext` is created on the first `pointerdown`/`keydown`. Zones entered before that get their emitters on the first frame after audio starts. |
| Cleanup | Streams disconnect their nodes and drop `src`. One-shots disconnect on `ended`. Emitters are stopped by the zone. `emitterCount` is exposed for leak checks. |

### Playback library: native Web Audio (no dependency)

| Option | Verdict |
|---|---|
| **Web Audio API (chosen)** | Everything above in about 400 lines. Panner, buses and streaming are built in. |
| three.js `Audio`/`PositionalAudio` | Thin wrappers over the same nodes. They tie the listener to an `Object3D` and decode whole files, so streaming beds would need workarounds. No gain. |
| Howler.js (about 36 kB) | Good for sprites and old-browser fallbacks we don't need. Its spatial support is the same PannerNode. Not justified (D-54 rule: no dependency without a concrete benefit). |

## 2. Sources researched

| Source | Licence model | Use |
|---|---|---|
| **Freesound** | Per file: CC0, CC-BY, CC-BY-NC (NC is incompatible), Sampling+ (avoid) | **Used, CC0 only.** The search is filtered to CC0, and the licence link is re-checked on each sound page at download (`publicdomain/zero`). Files are Freesound's high-quality previews (128 kbps MP3); the originals need a logged-in download (see §6). |
| **OpenGameArt** | Per entry, often multi-licensed | **Used, CC0 entries only.** The licence is read from the page's "License(s)" field. |
| Sonniss GDC bundles | Royalty-free in games, **no redistribution of the raw files** | Not used yet: a browser game exposes files to players. The licence permits shipping inside a game, but files fetched as plain URLs are close to redistribution. Needs your call before use (§6). |
| Pixabay audio | Pixabay Content License: use in games OK, no standalone redistribution, some items have Content ID | Not used: same exposure concern, plus a captcha-gated download. |
| Kenney audio packs | CC0 | Fine licence; the download needs a scripted page. Candidate for UI sounds later. |
| Rejected | *Echoes of the Past* (OGA, CC0) is built from a commercial sample pack (*Distorted Reality*), so redistribution of those samples is unclear. Not used. |

## 3. Licence and redistribution check (shipped assets)

Every shipped file is CC0 1.0: public domain, commercial redistribution allowed, no attribution required (we credit anyway). The full per-file ledger is **`public/assets/audio/CREDITS.md`**: asset name, source URL, creator, licence, attribution, redistribution and local filename. `tools/audio/process.py` generates it and refuses to write a non-CC0 entry. A unit test fails if any manifest file is missing or uncredited.

**Policy:** free-to-download ≠ free-to-redistribute. Allowed: CC0, CC-BY (with credits), or a licence that explicitly allows distribution inside a web game. Never NC, ND, Sampling+, "personal use", or unclear provenance.

## 4. Organisation and naming

```
public/assets/audio/
  <region>/            nythvale/, later verdant_reach/, ashen_peaks/, thalassar/, solmere/
  shared/              region-neutral: footsteps, foley, combat, UI, Echo
    amb/    ambience beds (stereo, looped)        e.g. nythvale/amb/wind_cold.mp3
    emit/   spatial loops (mono)                  shared/emit/fire_hearth.mp3
    foot/   footsteps, `<surface>_NN.mp3`         shared/foot/snow_03.mp3
    sfx/    foley, combat, Echo                   shared/sfx/door_01.mp3
    ui/     interface and discovery               shared/ui/page.mp3
    music/  cues                                  nythvale/music/explore.mp3
  CREDITS.md
```
- Lowercase snake_case.
- Variants are `_01`, `_02`, … and picked by the shuffle bag.
- Targets:
  - beds −24 to −32 LUFS
  - spatial loops −20 LUFS
  - one-shots peak −3 dBFS
  - music −23 LUFS
- Encoding:
  - MP3 44.1 kHz (universal browser support)
  - beds stereo 112 kbps
  - one-shots mono 96 kbps
  - spatial loops mono 80 kbps
  - music 128 kbps
- Code references sounds only through `src/content/audio.ts`.

**Pipeline:** download → `tools/audio/process.py <downloads> <out>`. The recipe table declares trim, loop, slice count and loudness per file. The script outputs to `public/assets/audio` and writes CREDITS.md.

## 5. Morhal implementation (built)

| Layer | Sound (source) | Where |
|---|---|---|
| Village bed | Cold winter wind + wind in trees + distant crows | `wind` ambience, all outdoor village |
| Lake shore | Howling winter storm + lake ice fractures | `lake` ambience trigger |
| Interiors | Wind against the walls (through a window gap) + **spatial hearth fire** | interior volumes |
| Sanctuary | Cave drips | `cave` ambience |
| Footsteps | Snow (hard crunchy snow), wood (hollow boards), stone (rock/concrete), ice | by collision surface |
| Foley | Cloth rustle when moving, doors on zone change, page turns on journal/board | |
| Combat | Stick swing (light), whoosh (heavy), wooden thud (hit), ice creak (dweller telegraph) | combat.ts |
| Echo, discovery | Singing bowl when an echo tableau appears; bell hit when a clue is found | |
| Music | *Long Winter* (exploration, rests between plays), *Dark Ambient Drone* (tension: echo or danger), *Cold Silence* (sanctuary) | `musicFor()` |

Snowstorm ambience exists (`wind_storm`) and is used at the lake. A weather system that drives it in the village is future work.

## 6. Open items (for you, none blocking)

1. **Higher-quality originals.** Freesound previews are 128 kbps. A free Freesound account allows downloading the original WAVs (same CC0 licence), which would raise quality further. I can't create accounts on your behalf; if you download the originals into a folder, `process.py` re-encodes them unchanged.
2. **Sonniss / Pixabay:** use them only if you accept the "inside the game is not redistribution" reading of their licences. Until then, CC0 only.
3. **Music:** three CC0 cues are a placeholder-quality score. A commissioned 4–6 cue score is still the recommendation (art direction §3.2).
