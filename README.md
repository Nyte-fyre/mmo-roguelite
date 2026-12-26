# Untitled Roguelite

A mobile-first roguelite: a frost mage fights through 8 rooms and a boss, learning
borrowed skills from mentors of other classes along the way. Permanent gear and a
talent tree carry over between runs.

## Play
Open the GitHub Pages link on your phone, then **Share → Add to Home Screen**
(Safari on iPhone) or **⋮ → Add to Home screen / Install app** (Chrome on Android).
It launches full-screen and works offline.

## Controls
- **Move:** drag anywhere on the screen (floating joystick)
- **Auto-attack:** automatic, faster while standing still
- **Dash:** big button (invulnerable mid-dash)
- **Abilities:** tap to auto-cast; hold & drag aimed spells to place them

Desktop: WASD, Space to dash, 1/2/3 for abilities.

## Tech
Plain HTML/CSS/JS (ES modules + canvas), no build step. `sw.js` is a network-first
service worker, so updates show up on the next launch with a connection.
Bump `CACHE` in `sw.js` on each release.

| File | What it does |
|---|---|
| `js/game.js` | Simulation and rendering: player, enemies, boss, abilities |
| `js/data.js` | Abilities, mentors/teachings, fusions, talents, items |
| `js/mentors.js` | Mentor selection and teaching offers |
| `js/save.js` | Save data (localStorage), XP, talents, gear stats |
| `js/main.js` | Game loop, touch input, HUD, menus |
