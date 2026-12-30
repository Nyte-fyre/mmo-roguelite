# Pixel Art Spec

Art drops in one file at a time. Any sprite that's missing keeps the current
vector drawing, so the game always works.

## How sprites get into the game
1. Save each PNG in `sprites/` using the exact file name below (no `.png` in the list).
2. Add its name to `sprites/sprites.json`, e.g. `["mage", "ghoul", "icon-nova"]`.
3. Commit and push to `main`. The live site updates in 1–2 minutes.

> Status: `js/sprites.js` (loader + `drawSprite` / `iconHtml`) exists, but the renderer
> doesn't call it yet. Hooking it into `game.js` and the menus is the next coding step.

## Style rules (keep every asset consistent)
- **View:** top-down ¾ view (like classic action RPGs), character facing **right**. The game mirrors for left.
- **Look:** dark fantasy, readable at small sizes, bold 1px dark outline, limited palette (16–24 colours).
- **Player palette:** frost blues and white. **Enemies:** distinct colours so they read at a glance (see below).
- **Background:** fully transparent PNG. No shadows baked in; the game draws its own.
- **Scaling:** generate large if needed, then downscale with **nearest-neighbour** to the exact size. No blur or anti-aliasing.
- **Animation (optional):** a horizontal strip of square frames, same height as one frame
  (e.g. a 4-frame 32×32 walk = a 128×32 PNG). Plays at 8 fps. A single frame is fine to start.

## Assets

### Characters (priority 1)
| File | Size (per frame) | Frames | Description |
|---|---|---|---|
| `mage` | 32×32 | 4 (walk) | Player: young frost mage, pointed blue hat, blue robe, staff with a glowing ice orb |
| `ghoul` | 32×32 | 4 | Hunched green undead, clawed hands. Main colour green |
| `imp` | 24×24 | 4 | Small orange fire imp, horns, wings. Main colour orange |
| `archer` | 32×32 | 2 | Purple-glowing skeleton archer with a bow. Main colour purple |
| `brute` | 48×48 | 4 | Hulking brown ogre-like brute with a club. Main colour brown |
| `boss` | 128×128 | 4 | Cinderheart, the Molten Warden: horned molten-rock demon, cracks of glowing lava, orange and black |
| `pet` | 24×24 | 4 (float) | Water elemental: swirling blue water spirit with glowing eyes |
| `pet-shadow` | 24×24 | 4 | Same pose as `pet`, but dark violet shadow water |

### Projectiles and effects (priority 2)
| File | Size | Description |
|---|---|---|
| `bolt` | 16×16 | Frostbolt: icy blue-white orb with a small trail (pointing right) |
| `dagger` | 16×16 | Thrown frost dagger, pointing right |
| `waterbolt` | 16×16 | Water elemental's bolt, deep blue |
| `ember` | 16×16 | Enemy fireball/arrow, orange |
| `comet` | 32×32 | Falling ice comet, angled down-left |
| `trap` | 32×32 | Frost trap on the floor: rune circle with ice spikes |

### Ability icons (priority 2), 32×32, framed square with a dark-blue background
`icon-nova` (burst of ice), `icon-blizzard` (snow cloud), `icon-comet` (ice comet),
`icon-dash` (wind streak), `icon-vanish` (fading silhouette), `icon-icetomb` (ice block),
`icon-barrier` (frost shield), `icon-frosttrap` (rune trap)

### Mentor portraits (priority 3), 64×64, head-and-shoulders, facing the viewer
| File | Character |
|---|---|
| `portrait-rogue` | Vess, the Quiet Knife: hooded, masked, gold accents |
| `portrait-warlock` | Morrow of the Black Pact: gaunt, violet fel glow, horned cowl |
| `portrait-warrior` | Brannoc Ironvow: grizzled, scarred, red-orange plate armour |
| `portrait-priest` | Sister Aldyth: kind face, white and gold robes, halo glow |
| `portrait-hunter` | Kael Longstride: ranger cloak, green leathers, bow over shoulder |

### Item icons (priority 3), 32×32
`item-weapon` (staff), `item-head` (mage hat), `item-chest` (robe), `item-feet` (boots), `item-trinket` (glowing charm).
Neutral grey/silver: the game tints the frame by rarity.

### Floor tiles (priority 4), 64×64, seamless
`floor-1` (cold blue stone dungeon), `floor-boss` (cracked obsidian with lava seams).

## Handoff prompt for an image-generation session
Paste this into the session that runs the image pipeline:

> Generate pixel-art game sprites for my mobile roguelite. The full spec is in
> `SPRITES.md` in the repo github.com/Nyte-Fyre/mmo-roguelite (branch
> `claude/rotation-sprites`). Start with the priority 1 characters. For each asset:
> transparent background, top-down ¾ view facing right, downscaled with nearest-neighbour
> to the exact size listed, animation frames laid out as a horizontal strip. Save the
> files with the exact names into `sprites/`, add each name to `sprites/sprites.json`,
> and show me the results before committing anything.
