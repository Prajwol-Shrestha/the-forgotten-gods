/** Credits screen (architecture §17: asset attributions ship with the game). Keep in step with the CREDITS.md files under public/assets. */
export const credits: { section: string; lines: string[] }[] = [
  { section: 'Aethra: The Forgotten Gods', lines: ['Missions 1–2: The Village That Forgot; Kethven, the Kept Name. A non-commercial project.'] },
  {
    section: 'Characters',
    lines: [
      'Bodies made with MPFB 2 (MakeHuman for Blender); MakeHuman base mesh, skins, eyes, eyebrows and hair by the MakeHuman team (CC0 1.0).',
      'Clothing from the MakeHuman community asset packs: MRT, Donitz, Rehman Polanski (CC0 1.0); Mindfront (CC BY 4.0); punkduck (CC BY 4.0 and CC BY 3.0). creativecommons.org/licenses/by/4.0',
      'Animation: "Universal Animation Library" by Quaternius (CC0 1.0), retargeted.',
    ],
  },
  {
    section: 'Textures and lighting',
    lines: [
      'Poly Haven (CC0 1.0): Snow 02, Castle Wall Slates, Roof Slates 02, Brown Leather (Rob Tuytel); Rock Face (Greg Zaal, Dario Barresi); Weathered Planks (Dario Barresi, Dimitrios Savva); Pine Bark (Dimitrios Savva); Fir Tree 01 twigs; Caban and Rough Linen (colormass, Rico Cilliers); Rural Winter Roadside HDRI (Sergej Majboroda).',
    ],
  },
  {
    section: 'Sound',
    lines: [
      'Field recordings from Freesound (CC0 1.0): klangfabrik, DBlover, surrey_film, audible-edge, Franki-01234, Vrymaa, Sclolex, florianreichelt, mshahen, SecureSubset, kyles, amholma, kbnevel, Mafon2, trettfilms, davidbain, Dalesome, qubodup, Breviceps, Monkay, ryancacophony. Villager voices: esperar, lipalearning.',
    ],
  },
  { section: 'Built with', lines: ['three.js, React, Vite, glTF-Transform, meshoptimizer, Blender, MPFB 2.'] },
]
