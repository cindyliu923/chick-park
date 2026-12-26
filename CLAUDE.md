# Working on 小雞遊樂園

- **Read `STYLE.md` before changing anything visual**, and check the result against its
  "Details should look real" list. Everything must be finely made the first time, with no
  plain-shape placeholders, and older rough things get brought up to that level when you pass them. The owner cares most about small realistic details:
  things built like the real object, attached and grounded (nothing floating, sinking,
  poking through or wedged together), no sharp points, real worn materials, shops showing
  their goods, and light that comes from a real source. Above all, it has to make sense: ask "is this how it
  really is?" before placing anything (e.g. goldfish scooping is a pool on the ground, not a
  tub on a table).
- Screenshot every visual change by day (`?hour=14`) and night (`?hour=21`) from where a
  player stands and from the side, and look for those problems before calling it done.
- Everything solid must be solid: give every new object a collider so no animal (player, NPC or
  swimmer) can walk or swim through it, including things out over the water (piers, boats, buoys).
- Mind performance with every change, so phones don't overheat: merge what never moves, share
  materials, put detail in textures rather than extra pieces, build far-off places lazily, and
  measure draw calls before and after.
- Security and cost: stay on Cloudflare's free plan; no server game loops; rate-limit and
  cap anything a player can trigger. Never put keys or personal details in the code.
- Reply to the owner in Traditional Chinese.
