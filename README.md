# Aethra: The Forgotten Gods

A single-player 3D narrative mystery that runs in the browser. A traveller arrives in Morhal, a winter village by a frozen lake, where the villagers have forgotten someone. Gather clues, question the villagers, use the Echo, and decide what the dead are owed.

**Status:** greybox vertical slice. Art, sound and writing are placeholders.

## Play locally

```bash
npm install
npm run dev
```

Open http://localhost:5173. Controls are shown on screen (keyboard + mouse, or a gamepad).

## Build and deploy

```bash
SITE_URL=https://your-domain.example npm run build
```

Upload `dist/`. `SITE_URL` makes link previews (Open Graph / Twitter cards) use absolute URLs; Vercel, Netlify and Cloudflare Pages addresses are detected automatically.

## Tech

three.js (world), React (UI only), Vite, TypeScript, Vitest; levels built in Blender with scripts in `tools/`. Design docs are in `docs/`.

## Credits

Third-party assets are CC0; see `public/assets/**/CREDITS.md` and the in-game credits.
