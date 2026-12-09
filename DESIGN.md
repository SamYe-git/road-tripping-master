# DESIGN: Road Tripping Master

Covers everything in `PRD.md`. Values here are the only ones the code may use: if something is missing, ask before inventing it.

## Direction

**A painted road-trip film, with a paper road atlas you work on.**

- The intro and the cockpit are AI-rendered stills and clips in a soft, painterly 3D look: a wide mountain meadow, a two-lane highway, a red boxy 1980s SUV, warm late-morning light.
- The title type comes from film title cards: big high-contrast serif italic words placed around the frame (reference: the "Boys To Trip Wyoming" reel). That serif is used only for big moments: the logo, page titles, tonight's town on the Today page.
- The app itself is a clean, calm tool laid on warm paper: cream surfaces, graphite text, real shadows, one red for actions. It should feel like a well-made map and notebook, not a sketch.
- Colors are taken from the intro video, so the film and the app feel like one world.
- MP3's pixel cab, pencil lines and hand-drawn rivers are removed.
- One light theme only (paper world, like MP3). No dark mode.

## Tokens

### Color

| Token | Value | Used for |
|---|---|---|
| `--paper` | `#f6f1e6` | Page background |
| `--paper-raised` | `#fffdf7` | Cards, drawer, top bar, inputs |
| `--paper-sunk` | `#ece5d6` | Day list background, empty areas, disabled fields |
| `--ink` | `#24221f` | Body text, icons, input border on focus |
| `--ink-soft` | `#6b665d` | Secondary text, labels, hints |
| `--line` | `#d9d1c0` | Dividers, card borders, input borders |
| `--suv-red` | `#c23a22` | Primary buttons, the selected item, the logo accent, today's progress |
| `--suv-red-dark` | `#9c2c18` | Primary button hover/pressed |
| `--sky` | `#8fc3df` | Info highlights, the copilot's draft route |
| `--meadow` | `#a9b84f` | Success (reached, saved), hours bar under the limit |
| `--pine` | `#3d5136` | Secondary buttons' text |
| `--asphalt` | `#4a4744` | Leg connectors |
| `--snow` | `#ffffff` | Text on red and on photos |
| `--warn` | `#c8572a` | Over the limit, late arrival, errors |
| `--warn-bg` | `#fbe9df` | Background of warnings and error messages |
| `--focus` | `#d49b1a` | Focus outline (the gold from MP3) |
| `--scrim` | `rgba(36,34,31,.35)` | Backdrop behind modals |

**Day colors** (route line and day badge, in order, repeating after 7): `#c23a22`, `#2f6f9f`, `#a87a0e`, `#3f7d4e`, `#7a4fa0`, `#b4531c`, `#2b8a8a`. Day 3 (gold) and Day 6 (orange) are darker than MP3's so they stay visible on the warm watercolor tiles and as a pin border on `--snow`; `--focus` keeps the bright gold. On the map each day's line sits on a dark casing (see Map).

### Type

Loaded from Google Fonts (pinned families, `display=swap`).

| Token | Value | Used for |
|---|---|---|
| `--font-title` | `"Bodoni Moda", "Didot", Georgia, serif` (italic, weights 400 and 700) | Logo, page titles, tonight's town on Today, the trip name on Shared view |
| `--font-ui` | `"DM Sans", "Avenir Next", "Segoe UI", system-ui, sans-serif` | Everything else |
| `--font-data` | `"IBM Plex Mono", ui-monospace, Menlo, monospace` | Times, miles, hours, small uppercase labels. Always `font-variant-numeric: tabular-nums` |

| Size token | Value |
|---|---|
| `--t-hero` | `clamp(56px, 10vw, 140px)` (logo on the intro) |
| `--t-title` | `clamp(32px, 5vw, 56px)` |
| `--t-h2` | `22px` |
| `--t-body` | `16px` (never below 16px in inputs, so iOS doesn't zoom) |
| `--t-small` | `14px` |
| `--t-label` | `12px`, uppercase, letter-spacing `.12em`, `--font-data` |

### Space, shape, depth, motion

| Token | Value |
|---|---|
| `--space` | `8px` (use multiples: 4, 8, 12, 16, 24, 32, 48) |
| `--radius` | `10px` cards and drawer; `8px` inputs and buttons; `999px` pills and avatars |
| `--pill-h` | `36px` (height of chips and pills: Stay / Stop, categories, "45 min") |
| `--pill-h-phone` | `44px` (the same pills on phones, ≤640px, for the tap target) |
| `--shadow-1` | `0 1px 2px rgba(36,34,31,.08), 0 2px 6px rgba(36,34,31,.06)` (cards) |
| `--shadow-2` | `0 8px 24px rgba(36,34,31,.16)` (drawer, floating search, popovers) |
| `--shadow-pin` | `0 0 0 2px rgba(36,34,31,.55), 0 2px 6px rgba(36,34,31,.35)` (map pins: a dark ring outside the border, then a soft drop) |
| `--ease` | `cubic-bezier(.2,.7,.2,1)` |
| `--fast` | `150ms` (hover, press) |
| `--slow` | `320ms` (drawer, page changes) |
| `--topbar-h` | `56px` |
| `--daylist-w` | `380px` |
| `--drawer-w` | `400px` |

Focus everywhere: `3px solid var(--focus)`, offset `2px`. With `prefers-reduced-motion: reduce`, all transitions are instant and no video plays.

## Layout

### Breakpoints

- **Wide** (≥ 1100px): top bar; day list left (`--daylist-w`); map fills the rest; copilot drawer overlays the map from the right.
- **Medium** (641 to 1099px): same, day list `320px`, drawer covers the map.
- **Phone** (≤ 640px): one column. Plan page shows the day list; the map is full screen from the bottom bar. Today is the default page during a trip. Bottom bar fixed (64px + safe area).

### Plan page (wide)

```
┌───────────────────────────────────────────────────────────────────────────┐
│ [logo][glovebox]   Texas → Boston ✎        (S)(A)(+)  Invite  Share  Log  Today │  top bar
├───────────────┬───────────────────────────────────────────────────────────┤
│ Fri Dec 18    │   [ Search any place…                         ]           │
│ DAY 1  ●      │                                                           │
│ Austin → Little│                 map                                       │
│ Rock          │                                                           │
│ ███████░ 7h40 │                                                           │
│  stops…       │                                                           │
│ DAY 2 …       │                                     [ Copilot ✦ ]         │
│               │                                                           │
│ activity line │                                                           │
└───────────────┴───────────────────────────────────────────────────────────┘
```

## Components

**Top bar.** `--paper-raised`, `--topbar-h`, bottom border `1px --line`. Left: the logo in small (`--font-title` italic 22px, "Road" in `--suv-red`, "Tripping Master" in `--ink`), then the glovebox icon button (replays the intro). Center-left: trip name in `--font-ui` 18px 600, click to edit inline. Right: member avatars (28px circles, initials in `--font-ui` 12px 600 on the member's day color, overlapping by 8px, max 4 then "+2"), then text buttons.

**Buttons.**
- Primary: `--suv-red` fill, `--snow` text, `--font-ui` 15px 600, padding `10px 16px`, `--radius` 8px. Hover `--suv-red-dark`. Disabled: 40% opacity, `cursor: not-allowed`.
- Secondary: `--paper-raised`, `1px --line` border, `--pine` text. Hover background `--paper-sunk`.
- Text button: no border, `--ink`, underline on hover.
- Icon buttons: 40px square (44px on phone), centered 20px icon.
- Icons: simple 1.75px-stroke line icons, drawn as inline SVG (no icon font).

**Inputs.** `--paper-raised`, `1px --line` border, `--radius` 8px, 44px tall, `--t-body`. Label above in `--t-label`. Focus: border `--ink` plus the focus outline. Invalid: border `--warn`, message below in `--warn` 14px. Date and time fields are styled the same (no raw browser look: custom calendar icon, same font).

**Trip form.** Start, Destination and Leave are inputs as above.
- **Use my location:** an icon button inside the right edge of the Start input: a crosshair line icon (20px, 1.75px stroke, `--ink-soft`, hover `--ink`) with a 44px tap target; the input gets enough right padding that text never runs under it. `aria-label` and tooltip "Use my location". While the location is being read, the button is disabled and the icon spins (it stays still with `prefers-reduced-motion`). Errors show under the input like an invalid input's message (`--warn`, 14px). Same on phone and desktop. It replaces the underlined "Use my location" text link.

**Day card.** On the `--paper-sunk` list, cards are `--paper-raised`, `--radius`, `--shadow-1`, padding 16px, 12px apart.
- Header row: day badge (pill in the day's color, `DAY 2` in `--t-label` white), the date in `--ink-soft` 14px.
- Title: "Little Rock → Memphis" in `--font-ui` 18px 600.
- **Hours bar:** 8px tall, `--radius` 999px, track `--paper-sunk`, fill `--meadow`; a tick at the daily limit. Over the limit the fill turns `--warn` and runs past the tick, and the label reads "9 h 40 m · over your 8 h limit" in `--warn`. Under: "7 h 40 m of 8 h" in `--font-data` 13px.
- **Stop rows:** a 24px numbered circle (day color outline, number in `--font-data`), the name, "city, ST" in `--ink-soft`, arrival time right-aligned in `--font-data`. Stay stops show a bed icon instead of the number. Stops (not Stays) show their time here as a small pill ("45 min"). A stop's leave time ("Leave 7:00 PM") sits under its name.
- **Leg connector** between rows: a 2px dashed `--asphalt` vertical line with "1 h 25 m · 68 mi" in `--font-data` 13px `--ink-soft`, a round **+** button (24px, `--line` border; hover `--focus`), and a small Maps link icon.
- **Warning** inside the card: `--warn-bg`, left border 3px `--warn`, text 14px, and an **Ask copilot to fix** text button.
- Drag to reorder: a grip icon appears on row hover; the dragged row lifts with `--shadow-2`, the gap opens with `--slow`.
- **Changed by the copilot's draft:** the card gets a 2px `--sky` outline and a small "Draft" pill.

**Activity line.** At the bottom of the day list: avatar + "Alex added Buc-ee's · 2 min ago" in 14px `--ink-soft`. A new event slides in from below (`--slow`).

**Map.**
- Tiles: Stamen Watercolor (Stadia Maps) with a light labels layer on top. Fallback if Stadia fails: OpenStreetMap standard tiles. Attribution shown as the tile providers require.
- Calmer tiles: the base tile layer (watercolor, or the OSM fallback) is drawn at `opacity: .8` with `filter: saturate(.75)`, on its own pane only. The labels layer, route and pins are not toned down, so they sit above a quieter map.
- Route: each day a 6px line in its day color on an 11px casing in `--ink` at 70% opacity (a dark edge of 2.5px on each side), so it reads on light and warm tiles alike. All casings are drawn first, then all day lines. The selected day stays full color; other days are not dimmed. Copilot draft: 4px dashed `--sky` line, current route dimmed to 40%.
- Pins: all pins sit in a 44px tap target and use `--shadow-pin`.
  - Stops: 34px circle, `--snow` fill, 3px border in the day color, the stop's number (as in the day list) in `--font-data` 14px 700 `--ink`.
  - Stays (overnight): 38px circle filled with the day color, bed icon in `--snow`, so overnights stand out.
  - Start and destination: 34px circle filled with `--ink`, no day-color border: "A" (`--font-data` 14px 700 `--snow`) for the start, a flag icon in `--snow` for the destination, so both ends of the trip are obvious. Only the pins change: the day list keeps its numbers, and the other pins keep theirs (2, 3 …), so a pin and its row always match.
  - Selected: scales to 1.15 and adds `--shadow-2` after `--shadow-pin`. Keyboard focus: the 3px `--focus` outline, 2px outside the pin.
- Pin labels: at zoom 7 and closer, each Stay shows its town (the city from "city, ST", or its name if it has none) in a small permanent label to the right of the pin: `--font-ui` 12px 600 `--ink`, `--paper-raised` background, `--radius-sm`, `--shadow-1`, padding 2px 8px. Below zoom 7 the labels are hidden. Other stops (and the start and destination) show their name in the same style only on hover or keyboard focus (Leaflet tooltip).
- On Today, my location is a 14px `--sky` dot with a soft pulse (no pulse with reduced motion).
- Optional: the SUV side picture (`assets/suv-side.png`, 48px wide) marks the current day's position on Today's full-screen map.
- **Search box:** floating at the top center of the map, 480px wide (full width minus 16px on phone), `--paper-raised`, `--shadow-2`, `--radius` 10px, 48px tall, search icon left. Suggestions drop below in the same card style: name in 15px 600, "Austin, TX" under it in 13px `--ink-soft`, hover `--paper-sunk`, up to 5.
- Click-to-add: a small popover at the click point with the place name and **Add stop**.

**Copilot drawer.** Opens from the **Copilot ✦** floating button (bottom right of the map, primary style, pill). The drawer slides in from the right over the map (`--drawer-w`, full height under the top bar, `--paper-raised`, `--shadow-2`, `--slow`).
- Header: "Copilot" in `--font-title` italic 26px, a "Private to you" lock note in `--t-label`, close ×.
- Messages: mine right-aligned on `--paper-sunk`; the copilot's left-aligned on `--paper-raised` with a thin `--line` border. 15px text, `--radius` 10px, max 85% width.
- **Draft block** inside the copilot's message: "What changed" list, then **Adopt** (primary) and **Discard** (secondary). While a draft is open, a slim bar is pinned at the bottom of the day list too: "Copilot draft · 2 days changed · Adopt / Discard".
- Input: textarea (grows to 4 lines), Send button. Count "120 / 400" appears past 300 characters. While waiting: Send disabled, a three-dot typing line.
- On a phone the drawer is a full-screen sheet from the bottom.

**Modals and popovers** (Invite, Share, Trip settings): `--paper-raised`, `--radius` 10px, `--shadow-2`, max 440px wide, 24px padding, title in `--font-ui` 20px 600. Backdrop `--scrim`. Esc closes; focus is trapped inside and returns to the button that opened it.
- Invite: email input + **Send invite**; below, the member list (avatar, email, "Joined" or "Invited · Cancel").
- Share: a toggle "View link on", the link in a read-only field with **Copy**, **New link**.

**Messages and states.**
- Inline errors and empty states use `--font-ui` 15px; empty states get a small line illustration and one action button.
- Errors: `--warn-bg` box, `--warn` left border, the message, and **Retry** when it applies.
- Toasts (saved, invite sent, link copied): bottom center, `--ink` background, `--snow` text, 14px, 3 s, never for errors that need an action.
- Loading: skeleton bars in `--paper-sunk` with a slow shimmer (off with reduced motion), never a full-page spinner.
- "Offline, reconnecting…": small pill in the top bar, `--warn-bg`.

### Today page (phone)

From top to bottom, 16px side padding:
1. `--t-label` "TONIGHT" then the town in `--font-title` italic `--t-title`, `--ink`. Under it "3 h 20 m · 210 mi left today" in `--font-data` 16px, and the day's progress bar (same as the hours bar, fill `--suv-red`, my position as a small SUV icon on the bar).
2. **Next stop** card (`--shadow-1`): name 20px 600, "45 min · 38 mi · arrive 2:15 PM" in `--font-data`, full-width primary **Navigate** button. Reached stops show a `--meadow` check.
3. **Driving now** card: avatar, "Alex · 1 h 40 m" (the minutes tick), **Swap driver** secondary button, **Park** text button. Swap opens a bottom sheet with one big button per driver.
4. Rest of today: simple rows (number, name, arrival). Swipe left reveals a red **Remove**.
5. Bottom bar: three equal buttons with icon and label: **+ Add stop**, **Copilot**, **Map**. 64px tall plus safe area, `--paper-raised`, top border `--line`. Every tap target at least 44px.

Before the trip: "3 DAYS TO GO" in `--t-label`, Day 1's route in `--font-title`. After the trip: summary cards (days, miles, hours per driver).

### Driving log page

A list grouped by day: day header (`DAY 2 · Sat Dec 19` in `--t-label`), then rows "10:05 AM · Alex took over · near Texarkana, TX" with an edit (pencil) button. Under each day, per-driver totals as small horizontal bars in each driver's color with "4 h 30 m · 268 mi". Trip totals on top.

### Shared view

Same Plan layout without edit controls, the copilot or the top-bar buttons. The trip name large in `--font-title` italic, "Shared trip · view only" under it in `--t-label`.

### Sign in and My trips

- Sign in: centered card on the cockpit picture (blurred, darkened 40%), logo on top, email field, **Send code**, then six code boxes.
- My trips: page title "My trips" in `--font-title` italic; cards in a grid (min 280px): a small static map of the route (Leaflet in non-interactive mode, or the route drawn as an SVG line), trip name, dates, "Austin → Boston · 4 days", avatars, an **In progress** pill in `--suv-red`. First card is **+ New trip** (dashed `--line` border).

## Intro

Assets in `assets/`: `intro.mp4` and `intro.webm` (≤ 3 MB, 1280×720, muted), `intro-poster.jpg` (last frame), `cockpit.jpg`, `glovebox.mp4`/`.webm`, `suv-side.png` (transparent).

1. Full-screen black, then the video fades in (300 ms), `object-fit: cover`.
2. The SUV drives past. After it leaves the frame (time set from the final clip, about 5 s), the words appear one by one:
   - **Road**: top left, `--font-title` italic 700, `--t-hero`, `--ink`, slides up 24px and fades in over 600 ms.
   - **Tripping**: right side, same style, 400 ms later.
   - **Master**: under Tripping, 300 ms later.
   - A thin `--snow` text shadow (`0 1px 12px rgba(255,255,255,.5)`) keeps the words readable on the sky.
3. Hold 1.2 s, then "Click anywhere to start" fades in at the bottom in `--t-label` `--snow`.
4. Click: cross-fade (600 ms) to `cockpit.jpg`. The glovebox area glows (a soft `--focus` radial light, pulsing slowly) and its label "Open the glovebox" appears on hover or focus. It's a real button with that `aria-label`.
5. Click the glovebox: `glovebox.mp4` plays (map unfolds), then the app fades in (400 ms).
6. "Skip intro" text button, top right, always visible. Esc also skips.
7. Seen once: a flag in `localStorage`; signed-in returning users skip it entirely.
8. Phones and reduced motion: no intro. Reduced motion on desktop: the poster with the logo already shown, then the cockpit with a still glovebox.
