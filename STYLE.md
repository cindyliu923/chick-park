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

## Details should look real

The owner's main wish: *details that look like the real thing*, in a soft painted style.
Before calling something done, check it against this list.

- **Finely made, never a placeholder.** Nothing ships as a plain box, ball or cylinder standing
  in for the real thing. A vending machine has its glass front with rows of drinks, buttons, a
  coin slot and a pick-up flap; a climbing wall has lumpy resin holds with bolts, seams and a
  padded lip; a tree trunk flares into roots, has ridged bark and splits into limbs; a pool is
  sunk into the floor with tiled walls, coping, a gutter and ladders. When adding something,
  build it to that level the first time; when passing something old that is still rough, bring it
  up too.
- **Built like the real object.** A stall has posts, a counter, a cloth roof that sags a
  little, a valance, bulbs and lanterns. A shophouse has a solid ground floor, a parapet,
  drainpipes, an air-con box with a fan grille, shutters. Copy how the real one is put together.
- **Everything is attached and grounded.** Nothing floats or sinks: signs hang from posts or
  brackets, wires run from pole to pole and sag, lamps stand on a foot, buildings meet the
  ground (no thin walls with nothing behind them), horses and props stay above the floor,
  poles stop at the roof instead of poking through it.
- **Things don't collide.** Leave clear space between landmarks (the torii and the carousel),
  don't wedge benches against railings, keep paths free.
- **No needle-sharp points.** Use `softCone` (`src/client/soft.ts`) for roofs, spires, caps
  and parasols. Real things are worn and rounded.
- **Real materials, worn a little.** Wood grain, brick, plaster with stains, gravel, moss
  between stones, plastic stools, metal pipes. Use the painted textures; avoid pure flat colour.
- **Believable scale and proportion.** Doors fit a chick, counters reach chest height, stools
  sit low, lanterns are hand-sized.
- **Shops show what they sell.** A counter carries the real goods and the gear to make them:
  the night-market fryer, charcoal grill, skewer block, cotton-candy bowl, griddle and tea urns;
  cups, a tip jar and flowers on a kiosk. Reuse the item models from `items.ts`.
- **It has to make sense.** Ask "is this how it really is?" before placing anything. Goldfish
  scooping is a shallow pool on the ground with scoops and bowls on its rim, not a tub on a
  table; food stalls keep their gear behind the counter; a bench faces the path, not a railing;
  a lantern hangs from something; a sign faces the people reading it; a door leads somewhere.
- **Small lived-in touches.** A vase of flowers on a café table, a rolled towel on a spa mat,
  a blanket in a nest, stepping stones and mossy rocks by a path.
- **Light that makes sense.** Light comes from somewhere: a lantern, a window, a bulb. At night
  those warm up, and big ones leave a pool of light on the ground.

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

Also check:
- **Rough parts.** Does anything still look like a plain shape standing in for the real thing?
- **Flicker.** Two flat faces in the same place fight and flicker. The game settles these when it
  starts (`zfight.ts`). With `localStorage chick.debug` on, run `__chick.flicker()` in the console
  to list any that are left. Build so they don't happen: put a decal a few millimetres off its
  surface, and don't make a frame flush with the board it holds.
- **Room for a chick.** Chicks are about 1 m round. Leave that room where one stands, sits or
  climbs, so it doesn't sink into a wall or a seat.
- **Solid things are solid.** Walls, counters, instruments, stairs' sides and decks have
  colliders. `__chick.walk(x0, z0, x1, z1)` tells you whether you can walk from one point to
  another.
- **The camera makes sense.** On any action (climbing, sliding, sitting, leaving a building), the
  view should be from where a person would watch, not behind a wall.
