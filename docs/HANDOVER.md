# Coptic Ghana Journey: handover

Everything a new session needs to understand and edit the game. Written after Phase 7 (commit `d0c834a`, "Progression rewards and world features"). The working tree was clean at that point.

## 1. What it is

A browser game, mobile-first, that works in portrait and landscape. A young deacon walks a stylised map of Ghana, visits nine Coptic churches, and plays one mini-game at each. Each church awards a stamp (1–3 stars). Stamps unlock milestones. Milestones unlock map features. The ninth stamp unlocks the ending.

- Stack: **Angular 19.2**, standalone components, OnPush, **zoneless**, signals. No UI library and no test framework.
- Fonts: Nunito Variable (body) and Cinzel (display), both from fontsource.
- Deploy: `.github/workflows/deploy.yml` builds on every push to `main` and publishes to GitHub Pages.
- **The design spec is NOT in the repo.** Code comments cite `docs/GAME_DESIGN_SPEC.md §x.y`, but the file only existed as an attachment from the product owner. If a section number matters, ask for the spec again. There is no CLAUDE.md. The product owner asked for one line, "Design source of truth: docs/GAME_DESIGN_SPEC.md", to be added under "## Architecture" in CLAUDE.md **after they approve**. That approval is still pending.

## 2. Commands

```
npm start                      # ng serve
npm run build                  # production build
npx ng build --configuration development --output-path dist/dev   # dev build: exposes ng.getComponent + window.__ghana
npm run geo                    # regenerate src/app/core/geo/ghana-geo.generated.ts from sane-topojson (tools/build-geo.mjs)
npm run check:save | check:churches | check:oware | check:engines | check:world   # pure-function checks
```

The `check:*` scripts run through `tools/run-ts.mjs`, which bundles a TS file with esbuild and runs it in Node. Add a check by appending to the relevant `tools/*-checks.ts`. Each ends with "all passed" or exits 1.

Bundle budget (production): initial about 344 kB raw / 86 kB transfer (the video feature added about 4.4 kB raw; the viewer and the lite embed are lazy chunks of about 7 kB and 3.5 kB). Each mini-game is a lazy chunk and must stay ≤ 60 kB raw (currently 16–45 kB).

## 3. Folder map (`src/app`)

```
core/
  config/game.config.ts      ALL gameplay numbers (walk speed, radii, travel timings, companion, pods…)
  data/                      churches, cities, city-facts, ghana-facts, milestones, cocoa-pods (generated)
  geo/                       projection, walkable (point-in-polygon), church-anchor, spiral, pick, decor, ghana-geo.generated
  models/                    church.model (types), save.model (pure save logic), church-progress
  services/                  game, save, audio, input, dialog
game/
  world/                     the map + render loop (WorldComponent), trail.ts (companion buffer)
  joystick/                  floating joystick + tap detection (tap.ts)
  character/                 the deacon (SVG)
  companion/                 the Sunday-school child (SVG)
  church-marker/             church art, gold ring, clinic/school badges
minigames/
  host/                      MinigameHostComponent: top bar, timer, pause, intro, stamp
  shared/                    game-loop.ts, canvas-fit.ts, haptics.ts
  minigame-registry.ts       id → lazy import
  minigame.types.ts          MiniGame contract
  <nine game folders>
ui/
  video (youtube-lite, video-viewer), hud, start-menu, pause-menu, arrival-card, church-panel, passport (+stamp-detail),
  stamp-screen, stamp-art, milestone-modal, legend, fact-card, travel-scene, confirm-dialog, shared (sheet-focus directive)
app.component.ts             root: world + HUD/menu + every overlay (several are @defer-red)
_theme.scss                  design tokens + mixins (sheet, primary-btn, secondary-btn, tap, hud-pill)
tools/                       build-geo.mjs, gen-pods.ts, run-ts.mjs, *-checks.ts
docs/                        CONTENT-TODO.md (unconfirmed facts), HANDOVER.md
```

## 4. Core model

### Churches (`core/data/churches.data.ts`, type in `church.model.ts`)

Nine entries, `order` 1–9. A church's `id` is stable because saves store it.

| # | id | Game |
|---|---|---|
| 1 | st-mark-achimota | echo-the-choir |
| 2 | st-george-hobor-asalaja | workshop-hero |
| 3 | st-peter-kasoa | fishers-of-men |
| 4 | st-philopater-dansoman | oware |
| 5 | st-moses-battor | across-the-volta |
| 6 | st-paul-monastery-tema | ravens-bread |
| 7 | st-mathew-tema | matthews-table |
| 8 | st-mary-abeka | raise-the-hospital |
| 9 | st-antony | antonys-basket |

Each church has these fields. `services` drives the clinic and school badges and the Passport "Discovered" counters.

- Position: `position` (lat/lon), `positionConfirmed`, and an optional `mapNudge`.
- Text: `arrivalLine`, `about`, `saintLesson`, `ghanaLink`.
- Content: `word`, `adinkra`, `stamp`.
- Game: `game`.
- Optional: `photo`, `video` (see "Church videos" below).

**Rule:** a church's world point is `churchAnchor(church)` and nothing else. Never call `project(church.position)` directly, because the nudge is applied only in `church-anchor.ts`. `mapNudge` exists only to separate the two Tema churches. To change the real location, edit `position`.

All nine churches are `isDemo: true` and many facts are marked ★ or `confirm: true`. `docs/CONTENT-TODO.md` lists every unconfirmed item. Word audio (`public/audio/words/{id}.mp3`), Adinkra art and photos do not exist yet. When a file is added, set `audio` / `art` / `photo` on the church. The UI renders those only when set.

### Map geometry (`core/geo`)

- `projection.ts`: equirectangular projection at 1500 world px per degree of latitude. `PX_PER_KM = 1500/111`. Keep it in sync with `tools/build-geo.mjs`.
- `ghana-geo.generated.ts`: do not hand-edit. It holds the Ghana outline, Lake Volta, rivers and neighbours as SVG paths plus point rings.
- `walkable.ts`: `isWalkable(x, y)` is true on land and false in the lake. `spiral.ts` has `findWalkable` (10 px rings up to 200 px). `pick.ts` does tap-to-place hit-testing in screen px. `decor.ts` generates deterministic scenery.

### Save (`core/models/save.model.ts`, `core/services/save.service.ts`)

- localStorage key `coptic-ghana-journey`, **version 2**. `migrate()` accepts v1 and fixes bad fields. Unknown or newer versions give a fresh save. It never throws.
- Fields:
  - `player` (position), `visited`, `stamps{churchId → {firstAt, bestStars, plays}}`, `wordsHeard`, `cocoa`.
  - `milestonesSeen`, `arrivalSeen`, `destination`, `playerName`, `endingSeen`, `settings.sound`.
- Derived: `stampCount`, `totalStars`, `discovered`, `unlockedMilestones`.
- `reset()` clears everything except settings.
- Position writes are throttled (`positionSaveInterval`) and flushed on hide and unload.
- **If you change the save shape, bump the version and add a migration case, then add checks to `tools/save-checks.ts`.**

### Milestones (`core/data/milestones.data.ts`)

Unlock by stamp count. `GameService.rewards()` is the set of unlocked reward kinds. Everything that is gated reads it.

| Stamps | Milestone | Reward kind | Implemented as |
|---|---|---|---|
| 1 | Existence | modalOnly | modal |
| 2 | Coptic Church | mapLegend | HUD legend button (under 360 px it lives in the pause menu) |
| 3 | Building Reputation | clinicBadges | red badge on churches with `clinic` |
| 5 | Growing Church | schoolBadges | blue badge on churches with `school` |
| 6 | Exploration | fastTravel | Passport "Travel here" |
| 8 | Team Building | companion | follower child |
| 9 | Empowered Church | ending | **not built yet (Phase 8)** |

`GameService.presentMilestones()` queues each unseen unlocked milestone's modal in order, and `milestonesSeen` records it. It is called after the stamp screen closes.

## 5. Services

- **GameService** (`core/services/game.service.ts`) holds session state and actions. It is the single place that knows what is open.
  - All overlays are signals: `arrivalChurchId`, `openChurchId`, `passportOpen`, `passportDetailId`, `gamesSheetChurchId`, `legendOpen`, `factCardId`, `milestoneQueue`, `videoChurchId`, `pauseOpen`, `overview`, `overviewPopover`, `travel`, `endingActive`.
  - The `layers` computed lists them topmost-first. It drives Esc/Back (`closeTopmost`) and browser-history entries (one `pushState` per layer, one `popstate` handler).
  - `movementLocked` = not playing, or any layer open, or travelling.
  - **To add an overlay:** add a LayerId, push it in `layers`, handle it in `closeTopmost`, and reset it in `closeAll`.
  - Arrival queue: an effect auto-opens the arrival card the first time you enter a church's radius, but only when nothing else is open.
  - Destination is cleared on arrival.
  - Fast travel: `fastTravel(id)` → `completeTravelMove()` (teleport to anchor + (0, 80), or the nearest walkable) → `endTravel()`.
  - Pods: `collectPod(pod)` saves the pod and shows the toast. The toast may carry a `factId`, and tapping it opens the fact card.
  - `companionVisible` is true when the companion milestone is unlocked, we are on the map, and no game, ending or travel is active.
  - Dev helper: in `isDevMode()` only, `window.__ghana = { giveStamps(n), teleport(x, y), game }`. `giveStamps` sets exactly the first n churches as stamped, marks them visited and arrival-seen, then shows the milestone modals. It is absent from production builds.
- **SaveService**: see above. `debugSetStamps` is dev-helper support only.
- **AudioService**:
  - One lazy `AudioContext`, created and resumed on the first user gesture. It suspends when the page is hidden and respects `settings.sound`. Every call is a silent no-op if blocked.
  - Voices are synthesised: `play('cymbals' | 'triangle' | 'drum' | 'buzz' | 'thud' | 'chime', semitones)`, plus `blip`, `woodblock(atMs, accent)`, `engineHum(seconds)`, `playWord`, `playFile`.
  - `clockReading()` returns `{ms, audio}`. It uses `AudioContext.currentTime` when the context is running, otherwise `performance.now()`.
  - Convention: the completion chime is `play('chime', 12)` in every game.
- **InputService**: merges WASD/arrows and the joystick into one vector that the render loop pulls each frame. It emits `interact` (E/Enter) and `back` (Esc). It ignores keys typed into inputs and decides `isTouch` by capability.
- **DialogService**: a promise-based confirm dialog used for reset.

## 6. The map (`game/world`)

`WorldComponent` is an SVG whose **viewBox is the camera**. Rules that matter for performance and correctness:

- **Zoneless:** `requestAnimationFrame` never triggers change detection. Per-frame values (player transform, viewBox, guide arrow, companion, pod pop) are written straight to the DOM. **Signals are written only on discrete events.** Never write a signal per frame.
- **Constant screen size:**
  - The loop sets CSS variables on the SVG: `--ms` (marker/pod/badge/companion scale, `screenSize/zoom`) and `--ls` (text labels).
  - Anything that must keep its on-screen size sits inside a `<g class="scaled">` (`transform: scale(var(--ms))`) or `label-scaled`.
- **`.is-far`:** the class is set on the SVG when zoomed far out (overview). CSS hides decor, minor cities, pods, badges and the meridian label there.
- **Movement:** `walkSpeed` 450 px/s, delta-time based. Slides along the shore if blocked.
- **Camera:** eased follow, zoom eased in log space. `teleportTick` snaps it. The overview frames the whole country, or the player plus the destination.
- **Guide arrow:** an HTML element placed each frame inside `guide-area`.
- **Tap detection:** the joystick only engages after 10 px of movement. A press under 220 ms that moves less than 10 px emits `tapped`, and the world hit-tests it with `pickPlace`. Cities and the Lake Volta label point are tappable within 28 screen px. In overview the joystick is disabled, so the SVG `click` does the same hit-test. A tap must never start walking (`game/joystick/tap.ts`).
- **Pods:** `COCOA_PODS` is 12 literal positions. They were generated once by `tools/gen-pods.ts`, and re-running it rewrites `core/data/cocoa-pods.data.ts`. Pod N reveals fact N in `ghana-facts.data.ts`. Pickup happens in `checkPods()` only while walking, within `podPickupRadius` (28 px).
- **Companion:** `Trail` keeps a ring buffer, one sample per 40 ms. The companion draws at the sample from 600 ms ago plus a fixed offset (−26, +5), so it stands beside you when idle. It copies the walking and facing classes. The buffer is refilled on teleport and whenever the companion becomes visible.
- **Prime meridian:** a dashed line at lon 0, clipped to Ghana, with a screen-size label near Tema.

### HUD and overlays

- **HUD** (`ui/hud`): progress card, then buttons (map, passport, legend, menu), toast, and the bottom Visit button. The Visit button opens the arrival card. The HUD never blocks map dragging because only its controls take pointer events.
- **Arrival card → church panel → host.** The arrival card auto-opens once per church and the Visit button reopens it. "Meet the church" opens the panel (About / Mini-game / Video tabs). "Play" opens the mini-game host.
- **Passport** (`ui/passport`) has 4 tabs: Stamps, Journey, Discovered, Words. The stamp detail sheet has Play again, Show on map and Travel here. It is a deferred chunk.
- **Legend, fact card and travel scene** are deferred components that load when their signal turns true. The travel scene runs the 1.6 s timeline with timers: fade in 300 ms, drive 900 ms, teleport, fade out 400 ms. Under reduced motion it is a fade only.
- All sheets use `SheetFocusDirective` for focus handling. Sheet z-indexes: arrival 20, passport 30, stamp detail 35, fact card 36, host 40, milestone 45, **video viewer 48**, confirm 50, travel 60.

### Church videos (YouTube Shorts)

Five churches have a video (Mark, George, Moses, Mathew, Mary). The other four show "Coming soon" in the Video tab and have no video buttons anywhere.

**Adding a video is one data entry** in `core/data/churches.data.ts`:

```ts
video: { youtubeId: 'a_7FGl3c8uI', title: 'St. Mark Church in Ghana', durationSec: 53 },
```

`durationSec` is optional: without it the duration pill and the "· m:ss" are hidden. The id must match `/^[A-Za-z0-9_-]{11}$/`; `npm run check:churches` fails otherwise, and at runtime an invalid id makes the church behave as if it had no video (a console warning in dev only). Always read a video through `videoOf()` / `game.videoFor(church)` (`core/models/church-video.ts`), never `church.video` directly.

How it works:
- Entry points: Church panel → Video tab (`app-youtube-lite`), Arrival card ("Watch the video · m:ss") and Passport stamp detail ("Watch video"). All call `game.openVideo(churchId)`. Nothing autoplays and nothing from YouTube loads until the player taps (the thumbnail `i.ytimg.com/vi/{id}/hqdefault.jpg` is loaded only when the Video tab is shown).
- `app-video-viewer` is a `@defer`red overlay at z-index 48, layer `video` (topmost under `dialog` in `GameService.layers`): Esc, browser/Android Back and a backdrop tap all close it, and the map stays movement-locked.
- The iframe is built in the DOM by one helper (`mountFrame`) from the validated id: `https://www.youtube-nocookie.com/embed/{id}?autoplay=1&playsinline=1&rel=0`, with `referrerpolicy="strict-origin-when-cross-origin"` (without a referrer YouTube refuses the embed). It is NOT bound with `[src]` on purpose: injecting `DomSanitizer` pulled about 7 kB into the main bundle. The iframe exists only while the viewer is open, so closing stops playback.
- Fallback ("The video can't load here." with Open in YouTube and Retry) appears when `navigator.onLine` is false, on the `offline` event while loading, or if `load` has not fired after 10 s.
- Audio: opening calls `AudioService.suspendForVideo()`, which sets a hold that the visibility handler and `unlock()` respect. Sound resumes **only** from the viewer's close path (`resumeAfterVideo()`, and only if sound is on). Window `blur` (focus moving into the iframe) only clears `InputService` and never touches audio or closes the viewer.
- Expected iframe behaviour, not bugs: once focus is inside the YouTube iframe, Esc does not reach the page (use the Close button, backdrop or Back). Focus is on Close when the viewer opens, so Esc works until the player taps the video. YouTube's own fullscreen button works through `allowfullscreen`.

**YouTube settings that must stay on** (YouTube Studio):
- Visibility: **Unlisted or Public**. Not Private: private videos cannot be embedded.
- "Allow embedding" is ON (video → Details → Show more → License).
- Shorts that use some licensed music can be blocked from playing on other sites. If a video shows "Video unavailable" in the game, change its audio or re-upload it, then update `youtubeId`.

## 7. Mini-games

### Contract (`minigame.types.ts`)

A game is a standalone component with `paused = input<boolean>()`, `church = input<Church>()` and `finished = output<MiniGameResult>()`. It emits `finished` once with `{completed, stars 1|2|3, score, durationMs, detail?}`. It never touches SaveService, GameService or routing.

The **host** (`minigames/host`) owns:

- the top bar (pause 44×44 at 12,12 and a 64×36 timer pill);
- the intro and "how to play" sheet;
- the pause and leave-confirm sheet and the Sound toggle;
- awarding the stamp and the stamp screen ("See the ending" appears there).

It also registers Esc/Back through `game.registerHostBack`.

### Adding or changing a game

1. Create `minigames/<id>/` with `<id>.component.*`, `<id>.config.ts` (all numbers) and, if there is logic, `<id>.engine.ts` (pure functions).
2. Implement the contract and register the lazy import in `minigame-registry.ts`.
3. Add pure checks to `tools/engine-checks.ts` (or a new file).
4. Use `GameLoop` (pause-aware ticks) and `CanvasFit` (DPR ≤ 2) from `shared/`. Honour `prefers-reduced-motion`.
5. Keep the chunk ≤ 60 kB. Avoid `NgTemplateOutlet` and `DecimalPipe` in lazy components, because they grow shared chunks.

### The nine games

Logical play areas are 360×640 (portrait) and 640×360 (landscape), CSS-scaled. The stage gets class `.l` in short landscape.

| Game | Church | Core mechanic | Stars |
|---|---|---|---|
| Echo the Choir | 1 | Sequence-repeat on 3 pads over 5 rounds. Optional `audio/choir/st-mark.mp3` plays after round 5. | see `echo.config.ts` |
| Workshop Hero | 2 | Trade-skills game (sewing, carpentry, computers, first aid) | see `workshop-hero` component |
| Fishers of Men | 3 | Boat/net game | see `fishers.config.ts` |
| Oware | 4 | Mancala vs AI (`oware.engine.ts`, `check:oware`) | result-based, see `oware.config.ts` |
| Across the Volta | 5 | Canoe crossing (`volta.engine.ts`) | see `volta.config.ts` |
| Raven's Bread | 6 | Bread game with an assist (`ravens.engine.ts`) | see `ravens.config.ts` |
| Matthew's Table | 7 | Coin/table game with a locked coin (`matthew.engine.ts`) | see `matthew.config.ts` |
| Raise the Hospital | 8 | See below | perfect count and misses |
| Antony's Basket | 9 | See below | hits |

Exact numbers live in each `*.config.ts`. The mechanics column for games 1–7 is only a one-line summary. Read each game's config and engine first, then the spec if you can get it.

**Raise the Hospital** (`hospital.config.ts`, `hospital.engine.ts`):
- 8 floors. A block swings and you tap to drop.
- `resolveDrop`: offset ≤ 6 px is **perfect** (snaps and regrows 8 px up to the start width). Overlap ≥ 24 px is **overlap** (trims, and the overhang falls). Overlap < 24 px is a **miss** and the same floor is retried at the same width.
- Swing period starts at 2.4 s and shortens 0.15 s per floor, with a floor of 1.4 s.
- After 3 misses on one floor, **assist** turns on: the swing is 40% slower and a guide line appears. It clears on landing.
- The camera holds the tower top at 55% of the screen height.
- The end card shows `church.photo` or a drawn placeholder ("Photo coming soon"), and a Continue button that is enabled after 600 ms.
- Stars (`starsFor`): 3★ needs at least 5 perfect drops and no misses. 2★ needs at least 2 perfect drops (so 5+ perfect with a miss is 2★). Otherwise 1★.

**Antony's Basket** (`basket.config.ts`, `basket.engine.ts`):
- A rhythm game of 32 beats over 4 rows at 84/92/100/108 BPM.
- `BeatClock` reads `AudioContext.currentTime` while the context is running, otherwise `performance.now()`. It is continuous across source switches and frozen on pause.
- Judgement: ±90 ms is Perfect, ±160 ms is Good. Taps beyond ±160 ms of the next beat are ignored.
- **Auto-offset** is calculated after the first 4 hits (`calibHits`) and applied for the rest. `rhythmOffsetMs` in `game.config.ts` is a hidden global offset.
- Woodblock clicks are scheduled 80–100 ms ahead on the audio timeline.
- Gifts drop into the basket in the finale. Stars: 0.9 / 0.7 hit ratio.

### Shared conventions across games (do not break)

- Same top bar and HUD chips (`@mixin hud-pill`: 28 px high, 13px/800). Touch targets are at least 44 px.
- CSS `font:` shorthand must never end in `inherit`. That is invalid and silently falls back to monospace 13px.
- Completion chime is `chime 12`. A bad action is `buzz` plus `vibrateError`.
- Pause must freeze the game loop, timers and audio scheduling.
- Keyboard play should work (Space/Enter or arrows, depending on the game), and reduced motion must still be playable.

## 8. Design tokens (`src/_theme.scss`)

Maroon `#6b1d2a`, gold `#c9a227` (borders and decor only, never text on ivory), ivory `#fbf6ea`, sand `#efe6d2`, ink `#2a1f17`, Ghana stripe gradient, three shadows, and `$font-display` (Cinzel). Mixins: `tap`, `sheet`, `primary-btn`, `secondary-btn`, `hud-pill`. Use these instead of new hard-coded values.

## 9. Testing: what exists and how it was done

- **In the repo:** the five `check:*` scripts. They cover the save model, the church data, the Oware engine, the game engines (Volta, Raven, Matthew, Hospital, Antony, A/H/R/M/V groups) and the world helpers (tap rule, pods, picking, spiral, trail).
- **Browser tests were not committed.** They used headless Chrome driven over CDP from throw-away scripts. Key facts if you recreate them:
  - Build with `--configuration development`. The `ng` global then lets a test call `ng.getComponent(el)` and read private fields, plus the `__ghana` helper.
  - Wait about 2.5 s after starting the journey, because the camera is still easing from the menu zoom.
  - A touch "tap" must complete in under 220 ms. CDP round-trips can push it past that, so use few steps.
  - Under zoneless, attribute reflection is async. Wait a frame before reading classes.
  - Tapping coins during a 240 ms glide after `setOrder` in Matthew's Table misses. Sleep 450 ms.
  - Dispatch synthetic key events on `document.body`, not `window`, because `InputService` reads `e.target.closest`.
- **Never verified:** real device touch, real audio output and latency (Antony's calibration), haptics, and a real photo asset.
- Known outdated check: the old Echo test expecting exactly one new JS chunk fails because games now share a small chunk. It is not a functional bug.

## 10. Status and what is left

Done: Phases 1–7. That is the map, arrival and church panels, the Passport, all nine games, the milestone modals, the legend, badges, city/lake taps, the meridian, cocoa pods, fast travel and the companion.

Left:
- **Phase 8, ending and certificate (§8.4).** "Nine lamps" triggers from the stamp screen's "See the ending" and from Passport → Journey → "Watch the ending again" once `endingSeen`. It needs a player-name field (`playerName`, ≤ 24 characters, `cleanName`) and a certificate. Hooks already present: `game.endingActive` (hides the companion), `save.setEndingSeen()` and `endingSeen`. `endingActive` is currently never set.
- **Phase 9, QA and polish.** Real-device pass, audio/haptics, and performance on a mid-range Android. Also the optional "mark milestones seen silently after a migration or reset" rule, which is not implemented because nothing in the current flow needs it.
- **Content:** confirm everything in `docs/CONTENT-TODO.md`, then drop `isDemo`. Add word audio, Adinkra art and photos under `public/`.

## 11. Known deviations from the spec (all deliberate, all small)

- Antony: taps beyond ±160 ms of a beat are ignored instead of counted as misses. There is a 2 s lead plus a 2-click count-in. Landscape basket diameter is 260.
- Hospital: the Continue button on the end card is required. The first swinging floor starts at the 2.4 s period.
- Companion: the fixed beside-offset described in §6.
- Pod toast "N/12" counts pods collected, while the fact follows the pod's own number.
- Tro-tro slogan is painted on the side of the bus, not the back.
- Lake Volta tap area is the 28 px around the label point.

## 12. Pitfalls checklist

1. No per-frame signal writes. Write to the DOM directly in the loop.
2. Use `churchAnchor`, never `project(church.position)`.
3. Bump the save version when the shape changes.
4. Keep gameplay numbers in `*.config.ts` or `game.config.ts`.
5. New overlays must join `GameService.layers`, `closeTopmost` and `closeAll`.
6. Keep markers, pods and badges inside `.scaled`, and hide map extras under `.is-far`.
7. Lazy-load big UI with `@defer`. Check `ng build` output sizes after changes.
8. Do not publish dev-only helpers: gate them with `isDevMode()`.
9. Do not inject `DomSanitizer` into eagerly loaded code: it grows the main bundle by about 7 kB.
10. Commits are made by the user. If asked to commit, end the message with "Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>".
