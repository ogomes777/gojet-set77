# Primeira corrida — safety-rule artworks (procedural renders)

Six still images, one per JET safety rule, for the "Primeira corrida" chapter gallery.
Art direction: glossy dark-navy lacquer (like the reference bust) with thin-film/iridescent accents,
luminous cyan only where it carries meaning (18+ bevels, 20 km/h display, parking "E"/zone), soft studio
light, soft navy contact shadows and a faint floor reflection baked into the alpha. Transparent
background, made to sit on the light lavender page (`#eeedf3` / `#f5f7fa`).

Provenance: Arte original renderizada proceduralmente neste repositório (three.js + modelo jet-rig.glb do próprio projeto); sem imagens de terceiros.

## Command

```bash
# from the repo root (Playwright Chromium + ffmpeg must be available; nothing is installed)
node scripts/first-ride/rules/render.mjs            # renders all six, writes public/first-ride/rule-0N-*.webp
node scripts/first-ride/rules/render.mjs 3 5        # only some scenes
PREVIEW_DIR=/some/dir node scripts/first-ride/rules/render.mjs   # where QA composites + PNG masters go
DRAFT=1 node scripts/first-ride/rules/render.mjs 4  # quick 800x600 look, writes nothing to public/
# glyph outlines (only if the text/font changes):
python3 scripts/first-ride/rules/glyphs.py > scripts/first-ride/rules/glyphs.json
```

## Files

| File | Role |
| --- | --- |
| `render.mjs` | Node driver: tiny `node:http` static server at the repo root, Playwright Chromium (SwiftShader WebGL), PNG writer, WebP encoding (ffmpeg libwebp, yuva420p, quality stepped down until the budget fits), QA composites. |
| `render.html` + `render.js` | three.js 0.187 page (import map onto `/node_modules/three`). `?scene=1..6` renders one frame (2x supersampled): reflection pass, beauty pass, glow-mask pass, then JS post (downsample, bloom from the mask added as light, edge vignette so nothing touches the frame, explicit premultiplied to straight alpha conversion). `?scene=0` is a kickstand debug view (not shipped). |
| `glyphs.py` / `glyphs.json` | Manrope (variable, instanced at wght 800/600) outlines for "18+", "20", "km/h", "E", flattened, with the font's tiny self-intersection loops removed (they showed as slivers on the bevelled "8"). |

Scooter: `public/product/jet-rig.glb` (meshopt). Its own colours and maps are kept; painted/plastic parts only get a clearcoat.
Kickstand: in this GLB the stand is stored **deployed** (foot at y ≈ 0.01). For parked scenes it stays at 0° and the
scooter is leaned −3.7° onto it automatically (lean is computed from the foot's lowest vertex). For the riding view (rule 03) it is folded with +88° about local Z.

## Outputs (`public/first-ride/`)

| File | Size | Bytes | sha256 | Shows |
| --- | --- | --- | --- | --- |
| `rule-01-age.webp` | 1600×1200 | 93586 | `f81cba75929373672eee509b95a3acd00254d66b26a44506abf2dd804808f351` | "18+" as extruded dark sapphire glass, glossy caps with reflection bands, luminous cyan/ice bevels, floating at a 3/4 angle over a cyan light spill; small faceless lacquer mannequin beside it for scale. |
| `rule-01-age-800.webp` | 800×600 | 37772 | `6c22971f323e009d6e25ba791f95e55e29adf32ff414deae13a37007ed81e921` | same |
| `rule-02-license.webp` | 1600×1200 | 193622 | `c8457ebd9d3254b4e1f1d98f99495a0517d024189355bcff80fa32007ad98b64` | Neutral ID-like dark glass slab (blank photo square, abstract bars, no text/numbers/flags/seals) dissolving from its right edge into ~630 instanced cubes (dark lacquer + glowing cyan) drifting away; voxel-stepped dissolve edge glows. |
| `rule-02-license-800.webp` | 800×600 | 75930 | `6be08a77c8ca760d7e4887a647f6d2c44462bf38810e42bf02da4ba92c61e16d` | same (quality 82) |
| `rule-03-speed.webp` | 1600×1200 | 68248 | `affb0c036c9638f641cced5b1e06655180737bbc7aeb5005807bb2835950a39e` | JET from behind/above the handlebar (rider side, 3/4); dark glass holographic panel projected from the stem reading exactly "20" with "km/h" under it, cyan edge + glow. |
| `rule-03-speed-800.webp` | 800×600 | 27098 | `c4d2b4a0ba357640e48ee749f74427ac263d835d3a526e07bd0a374ff5aa5062` | same |
| `rule-04-rider.webp` | 1600×1200 | 60958 | `162af40e435b08b663741d23e704c6b5613a48dd57558260c4c74df7aa408219` | One faceless adult lacquer mannequin standing upright on the floor beside one JET (kickstand down), hand resting on the near grip; soft shadows + reflection. |
| `rule-04-rider-800.webp` | 800×600 | 25178 | `e30ba805a2f4843dd05329ef11fa0728d45e5244402957cf80251511218525fd` | same |
| `rule-05-alcohol.webp` | 1600×1200 | 86352 | `978254266bcec396e0d63182b93df39f1711885a8634c04e9fe58525f84e38b6` | Plain clear tumbler (lathe, colourless, a little clear water) on a dim cool grey-blue plinth far left; a thin vertical line of cyan light as the separation; the JET on the right, bright and parked on its kickstand. |
| `rule-05-alcohol-800.webp` | 800×600 | 31846 | `661601649e07f2ca89c28599747f6e6308814028745d9f0f4a642f8f5ce77a22` | same |
| `rule-06-parking.webp` | 1600×1200 | 66430 | `daaf37802bed6b1f561e084c461661d622cd5da12188f1815f05173980eb3aa3` | High 3/4 view of a glowing parking rectangle with a painted "E"; JET parked inside, kickstand down and leaning on it; a generic unbranded landscape phone frame in the foreground whose see-through screen shows only viewfinder corner brackets framing the scooter (auto-fitted to its projected bounds). |
| `rule-06-parking-800.webp` | 800×600 | 29050 | `624b0b6baa37134cd6b6d4e7652fd0598deadfffc827dd42d35a1170623be63a` | same |

All WebP files are lossy with alpha (`yuva420p`), quality 86 unless noted (stepped down automatically to fit); budgets: ≤ 220,000 bytes at 1600, ≤ 80,000 bytes at 800.
The only text in the images: "18+", "20", "km/h", "E" (plus the "JET" lettering that is part of the scooter model).
Renders are deterministic (same inputs give byte-identical outputs on the same toolchain).
