# DESIGN: Road Tripping Master

Covers everything in `PRD.md`. Values here are the only ones the code may use: if something is missing, ask before inventing it.

## Direction

**A painted road-trip film, with a paper road atlas you work on.**

- The landing is a small 3D scene (Three.js): a little red toy-like car parked by a two-lane highway through a wide mountain meadow, seen from the side, with a roadside billboard to sign in on; warm late-morning light. After sign-in the car pulls out and I drive it from behind; Start planning flies into its vintage cockpit. The cockpit and land are built in code; my car (the kit's van, painted red) and the passing traffic come from Kenney's Car Kit.
- The title type comes from film title cards: big high-contrast serif italic words placed around the frame (reference: the "Boys To Trip Wyoming" reel). That serif is used only for big moments: the logo, page titles, tonight's town on the Today page.
- The app itself is a clean, calm tool: white surfaces on a light grey list, near-black text, hairline borders, near-black buttons and one mint accent for selected states (palette "white-mint-tiles" from the taste skill, for software). Red stays only for the logo's "Road", the car and the intro's world. It should feel like a well-made map and notebook, not a sketch.
- The intro's car, cockpit, road, land and sky are colored only from the tokens below, so the drive and the app feel like one world.
- MP3's pixel cab, pencil lines and hand-drawn rivers are removed.
- One light theme only. No dark mode.

## Tokens

### Color

| Token | Value | Used for |
|---|---|---|
| `--paper` | `#ffffff` | Page background |
| `--paper-raised` | `#ffffff` | Cards, drawer, top bar, inputs |
| `--paper-sunk` | `#f3f3f3` | Day list background, empty areas, disabled fields |
| `--ink` | `#232323` | Body text, icons, input border on focus |
| `--ink-soft` | `#686868` | Secondary text, labels, hints (5:1 on `--paper-sunk`) |
| `--line` | `#e0e0e0` | Dividers, card borders |
| `--line-strong` | `#c2c2c2` | Input, chip and secondary-button borders |
| `--action` | `#232323` | Primary buttons, pressed toggles, the selected row's bar, tabs, switches, today's progress, the focus outline |
| `--action-hover` | `#3d3d3d` | Primary button hover |
| `--action-ink` | `#ffffff` | Text on `--action` |
| `--accent` | `#a1ffcb` | Pressed chips (Stay / Quick stop, categories), the In progress pill |
| `--accent-ink` | `#232323` | Text on `--accent` |
| `--suv-red` | `#c23a22` | The logo's "Road", the billboard's top band, the car and the intro's world |
| `--suv-red-dark` | `#9c2c18` | The intro's world (leather, farmhouse) |
| `--sky` | `#8fc3df` | Info highlights, the copilot's draft route |
| `--meadow` | `#a9b84f` | Success (reached, saved), hours bar under the limit |
| `--pine` | `#3d5136` | The intro's world (pines, road signs) |
| `--asphalt` | `#4a4744` | Leg connectors |
| `--snow` | `#ffffff` | Text on day colors and on photos |
| `--warn` | `#b2441c` | Over the limit, late arrival, errors (4.7:1 on `--warn-bg`) |
| `--warn-bg` | `#fbe9df` | Background of warnings and error messages |
| `--focus` | `#d49b1a` | The intro's world (center dashes, wood, sun) and the focus outline on the dark 3D scene |
| `--scrim` | `rgba(35,35,35,.35)` | Backdrop behind modals |

**Day colors** (route line and day badge, in order, repeating after 7): `#c23a22`, `#2f6f9f`, `#8a650b`, `#3f7d4e`, `#a62f7f`, `#b4531c`, `#227979`. Each takes white text at 4.5:1 or more (day badges, avatars); Day 5 is rose, not violet. Day 3 (gold) and Day 6 (orange) are darker than MP3's so they stay visible on the light Clean tiles, the warm watercolor tiles and as a pin border on `--snow`; `--focus` keeps the bright gold. On the map each day's line sits on a dark casing (see Map).

### Type

Loaded from Google Fonts (pinned families, `display=swap`).

| Token | Value | Used for |
|---|---|---|
| `--font-title` | `"Bodoni Moda", "Didot", Georgia, serif` (italic, weights 400 and 700) | Logo, page titles, tonight's town on Today, the trip name on Shared view |
| `--font-ui` | `"Geist", "Segoe UI", system-ui, sans-serif` (400, 500, 700) | Everything else; headings and buttons 500 |
| `--font-data` | `"Geist Mono", ui-monospace, Menlo, monospace` (400, 500, 700) | Times, miles, hours, day badges. Always `font-variant-numeric: tabular-nums` |

| Size token | Value |
|---|---|
| `--t-hero` | `clamp(56px, 10vw, 140px)` (logo on the intro) |
| `--t-title` | `clamp(32px, 5vw, 56px)` |
| `--t-h2` | `22px` |
| `--t-body` | `16px` (never below 16px in inputs, so iOS doesn't zoom) |
| `--t-small` | `14px` |
| `--t-label` | `13px`, sentence case, `--font-ui` 500, `--ink-soft` (no tracked capitals) |
| `--tracking-tight` | `-0.01em` (trip name, day titles) |

### Space, shape, depth, motion

| Token | Value |
|---|---|
| `--space` | `8px` (use multiples: 4, 8, 12, 16, 24, 32, 48) |
| `--radius` | `12px` cards and drawer; `--radius-sm` `8px` inputs and every button (floating ones too); `999px` chips, pills and avatars |
| `--pill-h` | `36px` (height of chips and pills: Stay / Stop, categories, "45 min") |
| `--pill-h-phone` | `44px` (the same pills on phones, ≤640px, for the tap target) |
| `--shadow-1` | `0 1px 2px rgba(35,35,35,.05)` (cards, which also get a `1px --line` border) |
| `--shadow-2` | `0 8px 24px rgba(36,34,31,.16)` (drawer, floating search, popovers) |
| `--shadow-pin` | `0 0 0 2px rgba(35,35,35,.55), 0 2px 6px rgba(35,35,35,.35)` (map pins: a dark ring outside the border, then a soft drop) |
| `--lift` | `-2px` (a trip card on hover) |
| `--press` | `1px` (buttons and chips move down while pressed) |
| `--ease` | `cubic-bezier(.2,.7,.2,1)` |
| `--fast` | `150ms` (hover, press) |
| `--slow` | `320ms` (drawer, page changes) |
| `--topbar-h` | `56px` |
| `--daylist-w` | `380px` |
| `--drawer-w` | `400px` |

Focus everywhere: `3px solid var(--action)`, offset `2px` (on the dark 3D scene: `--focus`). With `prefers-reduced-motion: reduce`, all transitions are instant and the intro shows its drawn still version.

## Layout

### Breakpoints

- **Wide** (≥ 1100px): top bar; day list left (`--daylist-w`); map fills the rest; copilot drawer overlays the map from the right.
- **Medium** (641 to 1099px): same, day list `320px`, drawer covers the map.
- **Phone** (≤ 640px): one column. Plan page shows the day list; floating buttons (`--radius-sm`, `--shadow-2`) at the bottom: **Today** (left, on a saved trip), **Map** (center; the map full screen) and **Copilot ✦** (right). (Later: Today as the default page during a trip, and a fixed bottom bar, 64px + safe area.)

### Plan page (wide)

```
┌───────────────────────────────────────────────────────────────────────────┐
│ [logo][glovebox]   Texas → Boston ✎        (S)(A)(+)  Invite  Today  My trips (S)│  top bar
├───────────────┬───────────────────────────────────────────────────────────┤
│ activity line │   [ Search any place…                         ]           │
│ Fri Dec 18    │                                                           │
│ DAY 1  ●      │                                                           │
│ Austin → Little│                 map                                       │
│ Rock          │                                                           │
│ ███████░ 7h40 │                                                           │
│  stops…       │                                                           │
│ DAY 2 …       │                                     [ Copilot ✦ ]         │
│               │                                                           │
└───────────────┴───────────────────────────────────────────────────────────┘
```

## Components

**Top bar.** `--paper-raised`, `--topbar-h`, bottom border `1px --line`. Left: the logo in small (`--font-title` italic 22px, "Road" in `--suv-red`, "Tripping Master" in `--ink`), then the glovebox icon button (replays the intro; hidden on phones ≤ 640px, where the top bar has no room and only the drawn intro exists). Center-left: trip name in `--font-ui` 18px 500 with a pencil icon; clicking it opens the Trip settings panel (name, start, daily limit, drivers). Right: member avatars (28px circles, initials in `--font-ui` 12px 500 on the member's day color, overlapping by 8px, max 4 then "+2"), then text buttons: **Invite** and **Today** on a saved trip (on phones Today is a floating button at the bottom left), **My trips** (hidden on phones), and the account avatar or **Sign in**. (Later: **Log** for the Driving log.)

**Buttons.**
- Primary: `--action` fill, `--action-ink` text, `--font-ui` 15px 500, padding `10px 16px`, `--radius-sm`. Hover `--action-hover`. Pressed: moves down `--press`. Disabled: 40% opacity, `cursor: not-allowed`.
- Secondary: `--paper-raised`, `1px --line-strong` border, `--ink` text. Hover background `--paper-sunk`, border `--ink-soft`.
- Text button: no border, `--ink`, underline on hover.
- Icon buttons: 40px square (44px on phone), centered 20px icon.
- Icons: simple 1.75px-stroke line icons, drawn as inline SVG (no icon font).

**Inputs.** `--paper-raised`, `1px --line-strong` border, `--radius-sm`, 44px tall, `--t-body`. Label above in `--t-label`. Focus: border `--ink` plus the focus outline. Invalid: border `--warn`, message below in `--warn` 14px. Date and time fields are styled the same (no raw browser look: custom calendar icon, same font).

**Trip form.** Start, Destination and Leave are inputs as above.
- **Use my location:** an icon button inside the right edge of the Start input: a crosshair line icon (20px, 1.75px stroke, `--ink-soft`, hover `--ink`) with a 44px tap target; the input gets enough right padding that text never runs under it. `aria-label` and tooltip "Use my location". While the location is being read, the button is disabled and the icon spins (it stays still with `prefers-reduced-motion`). Errors show under the input like an invalid input's message (`--warn`, 14px). Same on phone and desktop. It replaces the underlined "Use my location" text link.

**Day card.** On the `--paper-sunk` list, cards are `--paper-raised`, `1px --line` border, `--radius`, `--shadow-1`, padding 16px, 12px apart.
- Header row: day badge (pill in the day's color, "Day 2" in `--font-data` 13px 500 white), the date in `--ink-soft` 14px.
- Title: "Little Rock → Memphis" in `--font-ui` 18px 500.
- **Hours bar:** 8px tall, `--radius` 999px, track `--paper-sunk`, fill `--meadow`; a tick at the daily limit. Over the limit the fill turns `--warn` and runs past the tick, and the label reads "9 h 40 m · over your 8 h limit" in `--warn`. Under: "7 h 40 m of 8 h" in `--font-data` 13px.
- **Stop rows:** a 24px numbered circle (day color outline, number in `--font-data`), the name, "city, ST" in `--ink-soft`, arrival time right-aligned in `--font-data`. Stay stops show a bed icon instead of the number. Stops (not Stays) show their time here as a small pill ("45 min"). A stop's leave time ("Leave 7:00 PM") sits under its name.
- **Leg connector** between rows: a 2px dashed `--asphalt` vertical line with "1 h 25 m · 68 mi" in `--font-data` 13px `--ink-soft`, a round **+** button (24px, `--line` border; hover `--focus`), and a small Maps link icon.
- **Warning** inside the card: `--warn-bg`, left border 3px `--warn`, text 14px, and an **Ask copilot to fix** text button.
- Drag to reorder: a grip icon appears on row hover; the dragged row lifts with `--shadow-2`, the gap opens with `--slow`.
- **Changed by the copilot's draft:** the card gets a 2px `--sky` outline and a small "Draft" pill.

**Activity line.** At the top of the day list, under the trip title (a saved trip, signed in): the writer's avatar + "Alex added Buc-ee's · 2 min ago" in 14px `--ink-soft` ("You …" for my own), and a **See all** text button that opens a small modal with the last 20 lines and **Close**. A new line slides in from below (`--slow`; none with reduced motion).

**Map.**
- Tiles: **Clean** by default: Stadia Alidade Smooth (`alidade_smooth`, retina tiles), a light map with its own town, highway and water labels. **Watercolor** is optional: Stamen Watercolor (Stadia Maps) with a light labels layer on top. Fallback if Stadia fails: OpenStreetMap standard tiles. Attribution shown as the tile providers require (Clean: Stadia Maps, OpenMapTiles, OpenStreetMap; Watercolor adds Stamen Design). The shared view always uses Clean.
- **Map style toggle:** a pill in the map's top-right corner, under the search box: **Clean** | **Watercolor**, `--paper-raised` with `--shadow-2`; the picked one is `--action-ink` on `--action`. Buttons `--pill-h` tall (`--pill-h-phone` on phones), `--font-ui` 14px 500. The choice is kept in this browser (localStorage). Hidden on the shared view.
- Calmer tiles: Watercolor's base layer (and the OSM fallback) is drawn at `opacity: .8` with `filter: saturate(.75)`, on its own pane only. The labels layer, route and pins are not toned down, so they sit above a quieter map. Clean is drawn at full strength, since its labels are in the base tiles.
- Route: each day a 6px line in its day color on an 11px casing in `--ink` at 70% opacity (a dark edge of 2.5px on each side), so it reads on light and warm tiles alike. All casings are drawn first, then all day lines. The selected day stays full color; other days are not dimmed. Copilot draft: 4px dashed `--sky` line, current route dimmed to 40%.
- Pins: all pins sit in a 44px tap target and use `--shadow-pin`.
  - Stops: 34px circle, `--snow` fill, 3px border in the day color, the stop's number (as in the day list) in `--font-data` 14px 700 `--ink`.
  - Stays (overnight): 38px circle filled with the day color, bed icon in `--snow`, so overnights stand out.
  - Start and destination: 34px circle filled with `--ink`, no day-color border: "A" (`--font-data` 14px 700 `--snow`) for the start, a flag icon in `--snow` for the destination, so both ends of the trip are obvious. Only the pins change: the day list keeps its numbers, and the other pins keep theirs (2, 3 …), so a pin and its row always match.
  - Selected: scales to 1.15 and adds `--shadow-2` after `--shadow-pin`. Keyboard focus: the 3px `--focus` outline, 2px outside the pin.
- Pin labels: at zoom 7 and closer, each Stay shows its town (the city from "city, ST", or its name if it has none) in a small permanent label to the right of the pin: `--font-ui` 12px 500 `--ink`, `--paper-raised` background, `--radius-sm`, `--shadow-1`, padding 2px 8px. Below zoom 7 the labels are hidden. Other stops (and the start and destination) show their name in the same style only on hover or keyboard focus (Leaflet tooltip).
- On Today, my location is a 14px `--sky` dot with a soft pulse (no pulse with reduced motion). (Later)
- Optional, not built: the SUV side picture (`assets/suv-side.png`, 48px wide; not in `assets/` yet) on Today's full-screen map.
- **Search box:** floating at the top center of the map, 480px wide (full width minus 16px on phone), `--paper-raised`, `--shadow-2`, `--radius` 12px, 48px tall, search icon left. Suggestions drop below in the same card style: name in 15px 500, "Austin, TX" under it in 13px `--ink-soft`, hover `--paper-sunk`, up to 5.
- Click-to-add: a small popover at the click point with the place name and **Add stop**.

**Copilot drawer.** Opens from the **Copilot ✦** floating button (bottom right of the map, primary style). The drawer slides in from the right over the map (`--drawer-w`, full height under the top bar, `--paper-raised`, `--shadow-2`, `--slow`).
- Header: "Copilot" in `--font-title` italic 26px, a "Private to you" lock note in `--t-label`, close ×.
- Messages: mine right-aligned on `--paper-sunk`; the copilot's left-aligned on `--paper-raised` with a thin `--line` border. 15px text, `--radius` 12px, max 85% width.
- **Draft block** inside the copilot's message: "What changed" list, then **Adopt** (primary) and **Discard** (secondary). While a draft is open, a slim bar is pinned at the bottom of the day list too: "Copilot draft · 2 days changed · Adopt / Discard".
- Input: textarea (grows to 4 lines), Send button. Count "120 / 400" appears past 300 characters. While waiting: Send disabled, a three-dot typing line.
- On a phone the drawer is a full-screen sheet from the bottom.

**Modals and popovers** (Invite with Share view link, Trip settings): `--paper-raised`, `--radius` 12px, `--shadow-2`, max 440px wide, 24px padding, title in `--font-ui` 20px 500. Backdrop `--scrim`. Esc closes; focus is trapped inside and returns to the button that opened it.
- Invite: email input + **Send invite**; below, the member list (avatar, email, "Joined" or "Invited · Cancel").
- Share view link: a section at the bottom of the Invite modal: a toggle "View link on", the link in a read-only field with **Copy**, **New link**.

**Messages and states.**
- Inline errors and empty states use `--font-ui` 15px; an empty state is a short line in `--ink-soft`, with one action where it applies (no illustration).
- Errors: `--warn-bg` box, `--warn` left border, the message, and **Retry** when it applies.
- Toasts (saved, invite sent, link copied): bottom center, `--ink` background, `--snow` text, 14px, 3 s, never for errors that need an action.
- Loading: skeleton bars in `--paper-sunk` with a slow shimmer (off with reduced motion), never a full-page spinner.
- "Offline, reconnecting…": small pill in the top bar (on phones it hangs just under the bar, at the right), `--warn-bg`, `--t-label` 500.

### Today page (phone)

From top to bottom, 16px side padding, max 560px wide. A "← Plan" text link and the trip's name in `--ink-soft` 14px sit above it.
1. `--t-label` "TONIGHT" then the town in `--font-title` italic `--t-title`, `--ink`; "Day 2 of 4 · Little Rock → Memphis" in `--font-data` 16px. Under it "3 h 20 m · 210 mi left today" in `--font-data` 16px (without location: the day's planned drive, "6 h 36 m · 423 mi today"), and the day's progress bar (the hours bar, fill `--suv-red`, my position as a small car line icon in a 28px `--paper-raised` circle with a `--suv-red` ring).
2. Location off: a `--warn-bg` note with a `--warn` left border, "Turn on location to see what's left of today."
3. **Next stop** card (`--shadow-1`): "NEXT STOP" in `--t-label`, name 20px 500, "city, ST", "45 min · 38 mi · arrive 2:15 PM" in `--font-data`, full-width primary **Navigate** button. (Later: **Mark reached**, and a `--meadow` check on reached stops.)
4. Rest of today: the read-only stop rows of the day list (number or bed icon, name, "city, ST", arrival) in one `--paper-raised` card. (Later: swipe left reveals a red **Remove**.)
5. (Later) **Driving now** card: avatar, "Alex · 1 h 40 m", **Swap driver**, **Park**; and the bottom bar: **+ Add stop**, **Copilot**, **Map**, 64px plus safe area.

Before the trip: "3 DAYS TO GO" in `--t-label`, Day 1's route in `--font-title`, then "Day 1 · Fri, Dec 18 · leave 8:00 AM", its drive and miles, and its stops. After the trip: "TRIP SUMMARY", the trip name in `--font-title`, and three cards (Days, Distance, Driving) in `--font-data` 22px. (Later: hours per driver.)

### Driving log page (Later)

A list grouped by day: day header (`DAY 2 · Sat Dec 19` in `--t-label`), then rows "10:05 AM · Alex took over · near Texarkana, TX" with an edit (pencil) button. Under each day, per-driver totals as small horizontal bars in each driver's color with "4 h 30 m · 268 mi". Trip totals on top.

### Shared view

Same Plan layout without edit controls, the copilot or the top-bar buttons. The trip name large in `--font-title` italic, "Shared trip · view only" under it in `--t-label`.

### Sign in and My trips

- Sign in page: a centered `--paper-raised` card (`--shadow-2`, max 440px) on the page background, with the same form as the billboard (below, Landing billboard), without the posts.
- My trips: page title "My trips" in `--font-title` italic; cards in a grid (min 280px): a small static map of the route (Leaflet in non-interactive mode, or the route drawn as an SVG line), trip name, dates, "Austin → Boston · 4 days", avatars, an **In progress** pill in `--suv-red`. First card is **+ New trip** (dashed `--line` border). Each trip card has a **×** at the bottom right (44px round, `close` icon 18px in `--ink-soft`; hover `--warn` on `--warn-bg`), on the avatars' row. It opens a modal like Trip settings: title "Delete this trip?", the trip name in 600, the text, then **Cancel** (secondary) and **Delete trip** (danger: `--snow` on `--warn`, hover `--warn` mixed 20% toward `--ink`), right-aligned; focus starts on Cancel.

## Intro

A landing with my car parked by the road in a side view and the sign-in billboard, then a 3D drive in a chase view, then **Start planning** flies into the cockpit, and the glovebox map leads into the app (`PRD.md` → Intro). Three.js `0.160.0` from jsdelivr, loaded with `import()` only when the intro runs. My car is the Kit's van (`assets/van.glb`) with its body strip of the colormap repainted red; the cockpit is built from simple shapes in code; road, land, sky and scenery textures are painted on a canvas (`CanvasTexture`, sRGB, max anisotropy) with a fixed-seed random generator, so they look the same every visit; the road itself uses a new seed every visit. My van, the traffic, parked cars and roadwork are Kenney's Car Kit (CC0) models from `assets/`, loaded with Three.js's `GLTFLoader`.

### Scene colors

Tokens only for everything built in code, read from `css/tokens.css` at run time. Shades are mixes of two tokens (for example `--meadow` toward `--pine` for darker grass); lighting and fog do the rest. The Kenney models keep the colors of their shared texture (`assets/Textures/colormap.png`), except my van's body.

| Thing | Tokens |
|---|---|
| Asphalt, grain | `--asphalt`, mixed toward `--ink` / `--line` |
| Center dashes | `--focus` (worn: lower opacity in spots) |
| Edge lines | `--snow` |
| Gravel shoulders | `--line` mixed with `--asphalt` |
| Meadow grass | `--meadow`, mixed toward `--pine` |
| Pines (needles, bark) | `--pine`; bark `--asphalt` mixed with `--suv-red-dark` |
| Sky | `--sky` at the top to `--sky` mixed with `--paper` at the horizon; clouds `--snow` |
| Fog | the horizon color |
| Mountains (3 layers) | `--pine` mixed toward the horizon color, more for farther layers; snow caps `--snow` |
| Lake | `--sky` mixed with `--pine` |
| Fence posts, wood | `--asphalt` mixed with `--focus` |
| Farmhouse | walls `--suv-red-dark`, trim `--paper`, roof `--asphalt` |
| Gas station | `--paper`, `--suv-red` stripe, `--asphalt` |
| Road signs, mile markers | `--pine` with `--snow` text, `--font-ui` 600 (markers `--font-data`) |
| Parking lot | asphalt `--asphalt` mixed toward `--line`, space lines `--snow`, curb `--line` |
| Billboard | `--paper-raised`, "Road" in `--suv-red`, "Tripping Master" in `--ink`, `--font-title` italic 700 (painted after `document.fonts.ready`) |
| My car (the van) | its own copy of the colormap with the blue body strip (x 448–511, y 128–255 of 512) repainted from `--suv-red-dark` (the strip's darkest pixels) to `--suv-red` (its lightest); everything else as in the kit |
| Shadows under the cars | a soft oval of `--ink` |
| Cockpit | seats and door panels `--suv-red-dark` (leather) with `--suv-red` piping; dashboard `--paper` (cream paint), its top `--suv-red-dark`; gauges `--paper-raised` faces, `--ink` ticks, `--suv-red` needles, chrome rims and spokes `--line` (metallic); steering wheel `--ink`; mirror `--ink` with a horizon-colored glass; glovebox `--paper` lid, `--ink` inside |
| Map | `--paper-raised` paper, `--line` grid, `--sky` water, `--meadow` parks, `--asphalt` roads, `--suv-red` route |
| Light | Hemisphere `--sky` / `--meadow`; sun `--snow` mixed with `--focus`; inside the cockpit a soft warm light (`--paper`) |

### Camera

- **Landing (parked):** to the right side of the car, about 10.7 m from it at about 2.5 m height, looking straight across it toward the road and moved forward, so the car's centre sits 40% of the way from the screen's middle to its left edge with its nose pointing right and the billboard's place on the right shows road and meadow. 40° vertical field of view (wider on narrow windows, as below). Still; dragging does nothing yet.
- **Pulling out (about 3 s):** the camera eases from the side view to the chase position behind the car while the car drives out of the lot; both use the same smooth ease-in-out, so they arrive together.
- **Driving:** behind and above the car (about 7 m back, 2.6 m up), looking at a point a little ahead of it. It follows with a smooth lag (position and direction eased toward their targets every frame) and leans a little into turns (a slight roll toward the inside). 60° vertical field of view; narrower windows widen it (up to 80°) so the road ahead stays in sight.
- **Into the cockpit (1.5 s):** a smooth curve from the chase position, down to just behind the car, through the rear window, to the driver's eye. The outside of the car is hidden once the camera is inside; the cockpit is shown from then on. Field of view eases to 70°.
- ACES filmic tone mapping, sRGB output. Pixel ratio at most 1.75, lowered when frames get slow; the loop pauses when the tab is hidden.

### Traffic models

- **Used:** oncoming: sedan, SUV, truck, delivery, taxi; parked on the shoulder: police, tractor; roadwork: cone, box. No karts, race cars or debris.
- **Loading:** after my car is on screen; the drive never waits for them; until they arrive the road is simply quiet.
- **Reuse:** one loaded copy per model, shown as clones (shared geometry and one shared material). At most 8 oncoming cars at once, recycled when they're behind me, like the road chunks.

### Landing billboard

- **Place:** the right side of the screen, vertically centered on the horizon, 360px wide (on windows narrower than 900px: 320px); two posts under it, 16px wide, `--asphalt` mixed with `--focus` (the fence wood), reaching to the bottom of the screen.
- **Panel:** `--paper-raised`, `--radius`, `--shadow-2`, a 6px `--suv-red` band along the top edge, padding `calc(var(--space) * 3)`.
- **Inside, top to bottom:** the logo in `--font-title` italic 700 32px ("Road" in `--suv-red`, "Tripping Master" in `--ink`); labels **Email** and **Password** in `--t-label` `--ink-soft`; inputs as in the app (44px tall); **Log in** a full-width primary button; **Sign up** a full-width secondary button; **Forgot password?** a text link in `--t-small`. Errors in `--warn` `--t-small` under the button they belong to.
- **Code step:** "We sent a code to sam@…" in `--t-small`, six code boxes (as on the old Sign in page), **Verify** (primary), **Send a new code** (text link, after a 30 s countdown), **Back** (text link). The reset step adds **New password** and the button reads **Set password**.
- **Signed in:** "Signed in as" in `--t-label`, the email in `--font-ui` 500, **Drive** (primary, full width), "Not you? **Sign out**" in `--t-small`.
- **Leaving:** slides right off the screen, 400 ms `--ease` (instant with reduced motion).

### Layout (on top of the 3D view)

- **Skip intro**: secondary-style button, top right, always visible: `--ink` on `--paper-raised`, `1px --line-strong`, `--radius-sm`, `--shadow-2`.
- **Top left**: the odometer, "0012.3 MI", `--font-data` 500 `--t-small`, `--ink` on a `--paper-raised` panel, `--radius-sm`, `--shadow-2`.
- **Bottom center**: **Start planning**, a big primary button (56px tall, `--t-h2` text, `--shadow-2`), always visible once the car is on the road.
- **Bottom left**: the hint, `--ink` text 14px `--font-ui` on a `--paper-raised` panel, `--radius-sm`, `--shadow-2`: "↑ / W gas · ↓ / S brake · ← → or A / D steer · Start planning when you're ready". On narrow windows it wraps above the Start button.
- The odometer, hint and Start planning fade in (`--slow`) when the car is straight in its lane; the touch buttons appear then too.
- **Touch screens only** (any coarse pointer): ◀ ▶ at the bottom left, brake and gas at the bottom right, 56px square, `--paper-raised` with `--ink` icons, `--radius`; pressed: `--suv-red` with `--snow`. The hint is hidden there.
- While Three.js loads: `--ink` background with "Starting the engine…" in `--t-label` `--snow`.

### Motion

0. Landing: the car stands parked, wheels straight; only the clouds and passing cars move. After sign-in: the billboard slides away (400 ms), then the car drives forward out of its space and curves onto the right-hand lane (about 3 s, ease in and out; it speeds up to a slow cruise, the front wheels turn into the curve and straighten), while the camera swings behind it.
1. The car rests on the road; it tilts a little toward the outside of a turn and bounces a little with the speed (more on gravel and grass).
2. Keys: ↑/W gas, ↓/S brake then reverse, ←/→ or A/D steer; Enter starts; Esc skips. Wheels spin with the speed; the front pair turns with the steering. Dragging the scene orbits the camera around the car (cursor `grab`, `grabbing` while dragging); 2 s after release it eases back behind the car.
3. Start planning: the car eases to a stop (up to 1.5 s), the camera flies into the cockpit (1.5 s), the glovebox lid swings open (500 ms), the folded map slides out and rises to the camera (600 ms), unfolds panel by panel (900 ms), the camera moves into it until it fills the screen (600 ms), then the 3D view fades into the app (400 ms).
4. After the intro the renderer, geometries, textures and models are disposed.

### Drawn version

For phones (≤ 640px), reduced motion, no WebGL, or when Three.js fails (test switch: `?nowebgl`). An inline SVG side view in the same token colors: sky, mountains, meadow, the road across the picture, a parking lot in front of it, and my little red car parked in it, seen from the side with its nose pointing right (red body, white cabin, dark windows, round black wheels). On the right, the same HTML billboard as the 3D landing. On windows ≤ 640px the drawing fills the top of the screen and the billboard comes under it, full width minus `calc(var(--space) * 2)` each side, and the intro scrolls. After signing in (or Drive) the billboard holds the big primary **Start planning** button (56px tall, `--t-h2` text, `--shadow-2`); it fades into the app (400 ms; instant with reduced motion). Skip intro and Esc work the same.
