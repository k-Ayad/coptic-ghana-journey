# Ghana Journey — Coptic Orthodox Church in Ghana

A mobile-first 2D exploration game (Angular 19). Walk a young deacon across a real
map of Ghana and visit the Coptic Orthodox churches. Each church opens a panel with
info, a mini-game and a video (game/video are placeholders for now).

```bash
npm install
npm start          # http://localhost:4200
npm run build
npm run geo        # regenerate the map data (only if you change the projection)
```

## Controls
- **Touch / mouse:** press anywhere on the map and drag (floating joystick).
- **Keyboard:** WASD / arrows to walk · E or Enter to visit · Esc for menu / back.
- 🗺 button: zoom out to all of Ghana. ☰ button: pause menu (return to start, reset).

## Adding the 9 churches
Edit **`src/app/core/data/churches.data.ts`** only. Map markers, progress (x / 9),
proximity detection and the panel all read from that list. Use the real lat/lon
(right-click the church in Google Maps → copy coordinates). Remove `isDemo` when the
content is final. Tabs appear only for content a church has (`game`, `video`).

## Project structure
```
src/app/
  core/
    config/game.config.ts        all tuning numbers (speed, radius, start point, storage)
    data/churches.data.ts        ← the churches
    data/cities.data.ts          reference cities on the map
    geo/ghana-geo.generated.ts   Ghana, Lake Volta, rivers, neighbours (from Natural Earth)
    geo/projection.ts            lat/lon → world px
    geo/walkable.ts              land check (inside Ghana, not in Lake Volta)
    geo/decor.ts                 scenery: palms south → baobabs north (deterministic)
    services/game.service.ts     session state + actions (visit, reset, overview…)
    services/save.service.ts     ONE versioned save in localStorage
    services/input.service.ts    keyboard + joystick → one movement vector
    services/dialog.service.ts   in-game confirm (no window.confirm/alert)
  game/
    world/            SVG map + game loop + camera
    character/        the deacon (SVG, walk cycle, facing)
    church-marker/    church on the map
    joystick/         floating joystick (pointer events)
  ui/                 hud, church-panel, start-menu, pause-menu, confirm-dialog
tools/build-geo.mjs   map data generator
```

## Engine rules (lessons from the first game)
| Old problem | How this project avoids it |
|---|---|
| Joystick hidden on landscape phones (width check) | Touch detected by capability (`pointer: coarse` + last pointer type); joystick works anywhere, any orientation |
| Popup never re-opened at the same place | Proximity recomputed every frame; a Visit button shows/hides, no auto-modal |
| `alert()` / `confirm()` | `DialogService` + custom dialog |
| Timers leaking after leaving a screen | No polling; signals + effects |
| `100vh`, notch, home bar | `100dvh`, `viewport-fit=cover`, `env(safe-area-inset-*)` everywhere |
| Speed tied to frame rate | Delta-time movement and camera smoothing (same on 60/90/120 Hz) |
| CSS transition fighting the camera | Camera is the SVG `viewBox`, eased in code, no CSS transition |
| Change detection every frame | Zoneless Angular; per-frame values written to the DOM; signals only on change |
| Touch events / `touches[0]` | Pointer events + pointer capture on a single `pointerId` |
| Hard-coded ids and totals | Everything derived from `churches.data.ts` / `game.config.ts` |
| 3 separate localStorage keys | One versioned save with `migrate()` |

## Map data
Natural Earth (public domain) via `world-atlas` (1:10m borders) and `sane-topojson`
(1:50m Lake Volta & rivers). Scale: 1500 px per degree (~13.5 px per km).
