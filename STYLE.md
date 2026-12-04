# 小雞遊樂園 畫風指南

The look we're going for is a cosy, hand-painted toy town: warm and soft by day, lantern-lit
by night. It was worked out from concept paintings of the castle plaza, night market, stage,
old street, beach, carousel and shrine. When changing or adding anything, follow this.

## Principles

1. **Painted surfaces, not flat colours.** Every large surface (ground, walls, roofs, floors)
   carries a painted texture from `public/scenery/` (see the list below), tinted with
   the object's colour. Flat `toon()` colour is for small parts only (trim, signs, props).
2. **Soft, natural shapes.** Avoid stacks of plain boxes and balls. Round edges, add
   lips, rims, plinths, caps, bevels, bends. Foliage is leaf cards (see `trees.ts`), never
   spheres. Small plants are the painted cards in `plants.ts`.
3. **Thin outlines only.** `outline(m, 1.02–1.06)` on medium/large props. None on foliage,
   water, ground, or anything huge (they turn into dark bands).
4. **Details that tell a story.** Drainpipes, AC units, railings, stepping stones, curbs,
   stools, signs on posts, bulbs on strings, a few flowers at the base of things.
5. **Warm light at night.** Anything with a lamp, window or bulb gets a material that warms
   up with `sky.night` (see `lampGlass`, `lampPool`, `stageBulbs`, `carouselBulbs`,
   `phoneGlass`, `winM`, `lanternMats`) and, sparingly, a point in `glowPoints`. Big lamps get
   a soft pool of light on the ground (`lampPool`).
6. **Cheap enough for a phone.** Repeated things are `InstancedMesh`. Painted textures are
   512 px WebP (or smaller). No new draw call per tree, flower, stool or bulb.

## Palette

| Use | Colours |
|---|---|
| Lawn | painted grass, tinted `#c4d9a6` |
| Paths | painted sandy path; plazas painted cobble |
| Wood | `#a8784a` / `#8a5f3c` (dark), `#c08d58` (light) |
| Stone | painted stone tinted `#e8e4dc`–`#f4efe6` |
| Iron | `#4a3a3a`–`#5a4540` |
| Gold trim | `#e2b23c` |
| Accent reds | `#e8473f`, `#c8302c`, `#b8322b` |
| Pastels | `#ff8fb1`, `#7ec8ff`, `#ffd447`, `#5bd18b`, `#c9a7ff` |

## Painted textures in `public/scenery/`

Made with FLUX.2 [klein] 4B (Apache-2.0) on Cloudflare Workers AI, made seamless where
they tile, saved as WebP:

- ground: `ground-grass`, `ground-cobble`, `ground-path`, `ground-sand`, `tex-gravel`, `tex-asphalt`, `tex-sidewalk`
- building: `tex-plaster`, `tex-brick`, `tex-stone`, `tex-roof` (red shingles), `tex-tile` (slate barrel tiles), `tex-shutter`, `tex-wood`
- decoration: `tex-frieze` (pink & gold carousel frieze)
- cut-outs: `leaves` (2x2 leaf-cluster atlas), `plants` (3x2 grass and flower atlas), far islands, boats, whale, clouds

To paint a new one: ask for "seamless tileable texture, seen straight from above / flat front
view, stylized painterly cozy game texture, soft lighting", or for cut-outs "sprite sheet …
plain flat solid magenta #FF00FF background", then key out the background.

## Checking

Screenshot every change by day (`?hour=14`) and by night (`?hour=21`) from where a player
would stand, and from the side, before calling it done. Look for floating parts, things
sinking into the ground, poles through roofs, and props wedged against each other.
