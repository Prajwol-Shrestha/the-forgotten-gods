# B5: Opening cinematic

`src/cinematic/cinematic.ts` (`playIntro`), started from the menu's Begin on a new game (`App.tsx`).

- **What it is:** one 26 s camera flight over Morhal on a centripetal Catmull-Rom path: the frozen
  lake, the shore, the square with the burial mound beyond, then down the road onto the traveller,
  where it cuts to the play camera.
- **How it renders:** through the game's own loop and post pipeline (AgX, grade LUT, fog, sky,
  ambience bed), by temporarily replacing the camera rig's `render`. No extra lights, no extra
  audio, no OrbitControls (the first OpenCode version had all three and bypassed tone mapping).
- **Text:** four lines (`INTRO_LINES`), fading in at 1.5 / 7.5 / 13.5 / 19 s. Canon-safe: only what
  a traveller arriving would know (the waystation letter, GDD §17.3); nothing about the gods, the
  Hollow or the Sundering; the traveller is ordinary (D-05).
- **Control:** the Begin click takes pointer lock, the traveller is frozen during the flight;
  Space, Enter, Esc or a click skips. Leaving play (Esc → pause) also ends it. Loading a save
  skips it.
- **Cost:** none beyond normal play (same scene, same passes).
