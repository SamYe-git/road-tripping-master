# PRD: Road Tripping Master

## Goal

A road trip planner I keep using after this class. I describe a trip in plain words and an AI copilot turns it into a day-by-day plan with real drive times. Everyone on the trip can edit the same plan from their own phone or laptop, and on the road the app shows what's left of today, who's driving, and lets us add a stop in a few taps.

Built from my Mini Project 3 (`SamYe-git/road-trip-planner`, copied in the first commit). Deployed on Vercel. Final demo Thu 12/03 or Tue 12/08, graded 12/11.

## Audience and key actions

- **Who:** me and the friends I road trip with (first real trip: Texas → Boston).
- **Plan ahead (laptop):** type "Leave Austin Friday 8am, end in Boston, max 8 hours a day, want BBQ and one national park", get a plan of days and overnight towns, adjust it, invite friends.
- **On the road (phone, usually the passenger):** open the app, see where we sleep tonight and how far it is, add a gas or food stop along the road, record a driver swap.

## What changed since PROPOSAL.md

| PROPOSAL | Now | Why |
|---|---|---|
| Driver rotation: the app assigns a driver to each leg, nobody over a max stint | **Driving log:** the app only records who drove when; anyone can swap anytime | On a real trip we swap whenever someone is tired. A schedule would never be followed. |
| Share link: read-only page for a friend | **Two kinds of sharing:** friends invited by email can edit everything; a separate view-only link for anyone else | The people in the car all need to change the plan, not just look at it. |
| One copilot box that makes a plan | **Private copilot chat per person**, with drafts you adopt; also works mid-trip on the remaining days | Planning is a conversation, and plans change on the road. Each person's chat stays private; only the adopted plan is shared. |
| (not in proposal) | **Today page** on the phone, using the phone's location | The app is used in two moments: before the trip and during it. |
| (not in proposal) | **3D intro drive** (first visit): I drive a little red car on an endless random road, then press **Start planning**: the camera flies into the cockpit, the glovebox opens and a paper map unfolds into the app. Built with Three.js; replaces MP3's pixel cab and the planned AI video | A video can only be watched; a short drive I control in 3D is more memorable. My car, the road and the scenery are built in code; only the small traffic models are downloaded. |
| First-person 3D drive from the driver's seat (earlier plan for the intro) | **Chase camera behind the car; Start flies the camera into the cockpit** | First-person driving was hard to read on a laptop; a chase camera like most driving games shows the car and the road, and Start flies the camera into the cockpit. |
| 3D intro on the first visit only, starting on the road (earlier plan) | **Landing page on every visit to the home address:** my car parked in a lot beside the road, seen from the side, and a billboard with the sign-in form; after signing in the car pulls out onto the road and the chase camera takes over | My design sketch: the first thing people see is the car and a roadside billboard to sign in on, like other websites' sign-in page but in the road-trip world. |
| Sign in with an emailed 6-digit code every time (earlier plan) | **Email and password**, with **Sign up** and **Forgot password?**; sign up and password reset are confirmed with an emailed 6-digit code | Most websites sign in with a password, and waiting for an email on every sign-in is slow. A code (not a link) still proves the email, without a link that opens in another browser on a phone. |
| My car built in code from boxes (earlier plan) | **My car is the Kenney Car Kit van, painted red** | The van looks like the car in my sketch and is more detailed than a box car; its body is repainted from the kit's blue to the app's red. |
| Find along the road with Overpass (as in MP3) | **Find along the road with Geoapify Places**, through `api/places.js` | The public Overpass servers refused, timed out or returned 504 on route searches, so it never showed results. |
| Place search only with Photon | **Photon with a 6 s time limit, then Geoapify geocoding** through `api/geocode.js` | Photon sometimes hangs: requests stayed pending, so search and the map's click popover froze. |
| Invite emails from `api/invite.js` through Resend | **Supabase Auth emails through Gmail SMTP:** an invite is a row in `invites` plus a Supabase Auth email that tells the person to sign up with that address; `accept_invites()` adds them at sign-in | Resend needs a verified custom domain, which I don't have. Gmail SMTP needs no domain. |
| (not in proposal) | **Drag to reorder with pointer events**, not HTML5 drag-and-drop | HTML5 drag-and-drop doesn't work with touch, and stops must be movable on a phone. |
| Watercolor map tiles | **Clean (Stadia Alidade Smooth) by default, watercolor optional** (a Clean / Watercolor toggle on the map) | User test: Selene found the watercolor map too vague. |
| (not in proposal) | **Route colored by day by cutting OSRM's one route shape at each stop** | Asking OSRM for every turn (`steps=true`) to get per-leg shapes makes a much larger response; the overview shape already passes through every stop. |
| Weather at arrival (PROPOSAL draft) | **Dropped** before the proposal was submitted (2026-11-22) | Cut on 11/22 (2e1f6f4) to keep five features; PROPOSAL.md's In use state and test still mention the forecast by mistake. The In use state and its test in PRD States/Checks replace them. |
| Today page, all of Feature 6 (PRD) | **First part built** (2026-12-10): the Today page with which day it is, "days to go" before and a summary after the trip, my location while the page is visible, time left today, the Next stop with Navigate, and the rest of today's stops. Reached stops, the full bottom bar, swipe to remove, the location dot on a map and opening on Today on phones moved to **Later** | Not built by the 12/11 submission; planned next. |
| Driving log, Feature 7 (PRD) | **Moved to Later** (2026-12-10), with Driving now / Swap driver on Today and the copilot's on-the-road mode | Not built by the 12/11 submission; planned next. |
| Live updates: another member's change shows right away (Step 7B) | **Known issue, moved to Later** (2026-12-11): on the live site the second window shows the change only after a reload | Found in testing 12/11; likely the Realtime channel subscribes before it has the signed-in token, so RLS filters the events. Fix next: `supabase.realtime.setAuth` before subscribing. |

## Course requirements (checklist)

- [x] AI feature: a model with my own instructions, called from my own Vercel function; the key only in Vercel settings.
- [x] Supabase with Row Level Security on every table.
- [x] Deployed URL on Vercel, linked in the repo's About.
- [x] README with `## Tests` and `## User test`, plus the required question.
- [x] oim3690 repo README links to this project.
- [x] PROPOSAL, then PRD, DESIGN, AGENTS committed before feature code.

## Pages

1. **Landing and intro drive** (every visit to the home address): my little red car parked beside the road, seen from the side, and a billboard with the sign-in form. After signing in the car pulls out onto the road, I drive it from behind, and **Start planning** flies into the cockpit, where the glovebox opens a paper map that leads into the app. A drawn still version on phones, with reduced motion or without WebGL.
2. **Sign in** (the same form as the billboard, on its own page: from the top bar's Sign in and from "Sign in to save this trip").
3. **My trips**: list of trips I'm a member of, and New trip.
4. **Plan** (desktop first, also works on phone): day cards, map, copilot drawer.
5. **Today** (phone first): what's left of today.
6. **Driving log** (Later).
7. **Shared view** (view-only link, no sign-in).

On a phone, a trip opens on **Today** when the trip is in progress, otherwise on **Plan**. (Later)

## Features

### 1. Landing and intro drive (3D)

- **When:** on every visit that opens the home address (no `#`, `#/`, `#/plan` or `#/trips`), signed in or not. A link to a trip, Today, the Driving log, Sign in or a shared view (`#/share/…`) opens that page directly, without the landing. The glovebox icon in the top bar replays it. **Skip intro** (top right, always visible) or Esc goes straight to the app, signed in or not (signed out: the Plan page, as today).
- **The landing (parked):**
  - A side view, from the edge of a small parking lot beside the road: my car parked in the lot, parallel to the road, on the left of the screen with its nose pointing right; the road runs across the picture just behind it, with the meadow, pines and mountains beyond. The scene is still except for the sky and now and then a passing car on the road.
  - On the right of the screen, a **billboard** standing by the road (a panel on two posts), with the logo and the sign-in form on its panel. It is real HTML on top of the 3D view, so typing, password managers and screen readers work normally.
  - **Signed out**, the billboard shows: **Email**, **Password**, **Log in** (primary), **Sign up**, and a **Forgot password?** link (see Accounts for each flow).
  - **Signed in**, it shows "Signed in as sam@…", a **Drive** button (primary) and "Not you? **Sign out**".
  - No hint bar, odometer or Start planning yet; the keys and dragging don't move anything.
- **Pulling out (after Log in, a confirmed Sign up or reset, or Drive):** the billboard slides off to the right; my car drives forward out of its space and curves smoothly onto the right-hand lane of the road (about 3 s, easing in and out, wheels turning and spinning with it), while the camera swings at the same time from the side view to the chase view behind the car. When the car is straight in its lane, the hint bar, odometer (from 0) and **Start planning** appear and the keys, touch buttons and dragging start to work.
- **My car:** the van from Kenney's Car Kit (CC0, `assets/van.glb`), about 4.4 m long, chunky and low-poly like a toy, with its blue body repainted red (the kit's other colors stay: dark trim, light windows, lights). The wheels spin with the speed; the front pair turns when I steer. The body leans and bounces on its springs; a soft shadow under it. No brand, no logo. It loads before the landing shows ("Starting the engine…"); if it can't load, the drawn version shows.
- **The drive (no score, no crashes, no fail state):**
  - A chase camera behind and above the car, like most driving games: it follows smoothly, looks a little ahead of the car and leans a little into turns. Dragging on the scene (mouse or one finger) swings the camera around the car, all the way round and up or down within limits; about 2 s after I let go it eases back behind the car. Start planning swings it back first.
  - ↑ or W speeds up (to cruising speed), ↓ or S brakes and then backs up slowly, ←/→ or A/D steer. With nothing pressed the car rolls to a stop. On a touch screen: on-screen ◀ ▶, gas and brake buttons.
  - The car tilts a little in turns and bounces a little over the road; more on the gravel shoulder and the grass, where it also slows down. It stays within the road and its sides.
  - Hint bar: "↑ / W gas · ↓ / S brake · ← → or A / D steer · Start planning when you're ready".
  - The road is generated as I drive: random gentle-to-medium curves, hills and dips, and the occasional long straight, with smooth joins. It's different every visit. Beside it, also random: meadow, pine forest, a lake, fences, a lone farmhouse, a gas station, mile markers, and green road signs with real US towns ("Moab 42").
  - The road feels alive: now and then an oncoming car passes in the other lane (sedan, SUV, truck, delivery van, taxi; Kenney's Car Kit models; at most 8 at once, no collisions: one in my lane moves aside), a police car or a tractor stands parked on the shoulder, and cones and boxes mark a roadwork spot on the shoulder.
  - The odometer (a small readout, top left) counts the real miles I drive this visit. A billboard reading **Road Tripping Master** comes up after about 0.3 mi, then every few miles: that's the logo moment.
- **Start planning → cockpit → glovebox → app:** a big **Start planning** button at the bottom center, always visible (Enter does the same). Then:
  - the car eases to a stop;
  - the camera flies into the car over about 1.5 s, on a smooth path from behind, through the rear window, to the driver's eye; the outside of the car disappears as the camera passes inside;
  - the inside, built in code, has a vintage feel like a classic 60s or 70s car: red leather door panels and seats, a cream painted dashboard with round gauges (chrome rims, needles), a thin black steering wheel with chrome spokes, a rear-view mirror, and the road and scenery through the windshield. No logos;
  - the glovebox on the passenger side opens, a folded paper road map slides out, rises toward me and unfolds panel by panel; the view moves into the map until it fills the screen, then fades into the app: **My trips** when signed in, otherwise the **Plan** page.
- **Drawn version:** when WebGL isn't available, Three.js fails to load, `prefers-reduced-motion` is on, or the screen is ≤ 640px wide, a still drawn side view: the little red car parked on the left by the road, and the billboard with the same sign-in form (or Signed in as … / Drive) on the right; on a narrow phone the billboard comes under the car and the view scrolls. After signing in (or Drive) the billboard shows a big **Start planning** button that fades into the app. Never a blank page: if anything goes wrong, the intro closes and the app shows.
- **Keyboard and screen readers:** the billboard form is a normal HTML form (Enter submits it; it starts with focus in Email, or on Drive when signed in); the drive works with the keyboard; Start planning and Skip intro are HTML buttons (the touch buttons too); focus stays in the intro while it's open and returns to the app after; the scene has a text description.
- **Built in code, plus small models:** Three.js (pinned, loaded only when the intro runs, so the planner never waits for it). The cockpit, the road, land and scenery are built in code, with textures painted on a canvas. My van and the traffic, parked cars and roadwork are Kenney's Car Kit (CC0) models from `assets/`: my van loads first; the others load after it's on screen, only the ones used, and are reused; the drive never waits for them.

### 2. Accounts and My trips

- **Email and password** (Supabase Auth), on the landing billboard and on the Sign in page. Every email below is a Supabase Auth email sent through Gmail SMTP (set up in the Supabase dashboard) and carries a **6-digit code**, never a link (a link may open in another browser on a phone). TODO: test on my phone.
  - **Log in:** email and password. Wrong ones: "Wrong email or password." An account whose email isn't confirmed yet gets a new code and the code step below.
  - **Sign up:** email and a password (at least 8 characters). Supabase emails a code; the form shows "We sent a code to sam@…", six code boxes and **Verify**, with **Send a new code** after 30 s. The right code signs me in.
  - **Email already has an account** (someone invited before signing up, or an account made with the old sign-in codes): Sign up instead emails a password-reset code and says "This email already has an account. We emailed you a code to set a password. Know your password? Log in." Then the reset step below.
  - **Forgot password?:** email → a code → six code boxes and **New password** (at least 8 characters) → **Set password**, which signs me in.
  - After any sign-in, `accept_invites()` adds me to the trips I was invited to.
  - **Sign out** in the account menu (and on the billboard when signed in).
- My trips: one card per trip (name, dates, start → end, members' initials, "in progress" tag), newest first. **New trip** asks for a name or goes straight to the copilot.
- **Delete a trip:** a **×** at the bottom right of each card opens a confirm box: "Delete this trip?", the trip's name, "This deletes its stops, driving log and chats. This can't be undone.", and when others are on it, "Alex and 1 other will lose it too." **Cancel** or **Delete trip**. Deleting removes it for every member (any member may delete, as in the `trips` policy), with its stops, members, invites, log, activity and chats; the card goes and a toast says "Deleted {name}.".
- Signed out: the Plan page works for a trip in memory, but Save says "Sign in to save this trip". After signing in, that trip is saved to my account.

### 3. Plan page

Layout (desktop): top bar, day cards on the left, map in the center, copilot drawer on the right (closed by default).

- **Top bar:** small logo + glovebox icon, trip name (click to rename), members' initials, **Invite** (its panel also holds **Share view link**), **Driving log**, **Today**.
- **Trip settings** (in a small panel from the trip name): start date and time, daily driving limit (1 to 14 h, default 8), drivers' names.
- **Day cards** (kept from MP3's stop/leg logic, now grouped by day):
  - A day ends at a **Stay** stop (overnight). The Stay's **Leave on** starts the next day. Other stops (gas, food, sights), labeled **Stop**, have a time here.
  - Each day: date, "{from} → {overnight town}", a bar of hours driven vs the daily limit (red over the limit: "9 h 40 m, over your 8 h limit"), its stops with per-leg drive time and miles from OSRM, and arrival times.
  - Drag a stop to reorder it (within or across days). × removes it.
  - Each leg keeps MP3's **+** (add a stop in this gap) and its Google Maps link.
  - **Warnings** on the day they belong to, visible to every member: over the daily limit; arriving after 10 PM; a place the copilot named that couldn't be found. Each has **Ask copilot to fix**, which opens my copilot drawer with that request filled in.
- **Map** (Leaflet):
  - Route line colored by day, numbered stop pins, a bed icon on overnight stops.
  - A floating **Search any place** box (Photon, with the Geoapify fallback below): addresses, restaurants, parks, trailheads, not just towns. Suggestions after 3 letters, about 300 ms after typing stops, up to 5, each with name and "city, state". Picking one adds it as a stop in the best gap of the route (the one that adds the least drive time), as a Stop.
  - Click the map to add a stop there, named by reverse lookup (Photon, or the fallback).
  - **Use my location**: takes one reading of the browser's location when I click it and sends it, rounded to 4 decimals, only to reverse lookup: Photon `/reverse`, or Geoapify reverse through `api/geocode.js` when Photon fails. The place returned becomes the trip's start, with the coordinates found for that place (not the device's), its name (street address first) and its label. The device's coordinates are then discarded.
  - Search ranking never uses the device's location. Results are ranked near the other picked stop (Start or Destination), or the middle of the leg in the add-stop card; with no stop picked yet, they aren't ranked by place.
- **Find along the road** (MP3's feature, now with more categories): Gas, Food, Coffee, Hotel, Sights, Camping, Grocery. Points every ~5 miles along the road (first 150 miles), a 4 km circle around each, up to 15 results spread evenly along the road. Places come from Geoapify through `api/places.js`. (MP3 used Overpass, whose public servers are overloaded.)
- **Activity line:** the newest change by anyone, e.g. "Alex added Buc-ee's · 2 min ago". Click for the last 20 changes.
- **Live updates:** changes from other members appear without reloading.

### 4. Copilot (the AI feature)

- A drawer from the right, opened by the **Copilot** button. **Private**: my chat with it for this trip is saved, and only I can read it.
- **Plan mode:** the first request builds the whole trip. Follow-ups change it: "night 2 somewhere with BBQ", "add a day at the Smokies", "make it 4 days".
- **On the road** (Later): it does not get my live location. It gets the trip's progress from the plan: the last reached stop (with its `reached_at`), the current leg and the next stop, plus the remaining plan, and only changes what's ahead: "we're 2 hours behind, where do we sleep tonight?", "somewhere to eat in the next hour?".
- **Drafts:** every change it proposes is a draft. The map shows the draft route dashed, the day list shows the draft's days (read only) with the changed days highlighted, and its "what changed" list shows on top. The last day's overnight is the destination, so a follow-up that drops days ends the trip earlier. **Adopt** writes it to the shared trip; **Discard** drops it. If someone else changed the trip after the draft was made, Adopt says "Alex changed the trip since this draft. Make a new one?" with **Regenerate**.
- **The model never decides drive times.** It returns place names; my code finds each place with Photon and computes every leg with OSRM. Days over the limit are shown in red, not hidden.
- Only helps with road trips. Anything else: "I can only help plan this road trip."
- Called through my Vercel function `api/copilot.js`. The function adds my instructions, the trip, and the last 10 messages, and asks for JSON:

```json
{
  "reply": "One or two sentences to show in the chat.",
  "changes": ["Night 2 moved from Little Rock to Memphis for BBQ"],
  "start": null,
  "days": [
    { "day": 1, "overnight": "Little Rock, AR", "stops": ["Buc-ee's, Texarkana, TX"], "reason": "About 8 hours, last big city before the Ozarks." }
  ]
}
```

  `days` is `null` when the answer doesn't change the plan (a question, or a refusal). `start` is "City, ST" only when the trip has no start yet or the request moves it; otherwise `null`. The function checks the JSON parses and has this shape; if not, it retries once (only if the request still has time). Max output 4000 tokens with reasoning capped at 2000, so the JSON always fits (a long request once spent 3,836 of 4,000 tokens on reasoning). One model call may take 50 s; the function has 60 s (`vercel.json`).

### 5. Collaboration

- **Invite** (editors): type an email. The app adds a row to `invites` and asks Supabase Auth to email that address (Supabase's sign-in-code email, whose template says "You're invited to a road trip. Open Road Tripping Master and **Sign up** with this email."; a Supabase Auth email through Gmail SMTP; no email code of my own and no `api/invite.js`). That email makes an account without a password, so their Sign up goes through "Email already has an account" and sets a password with a code. When that person signs in with that email, `accept_invites()` adds them to the trip, so it is in their My trips. Every editor can change everything, including inviting others. Members list shows invited-but-not-joined emails with **Cancel invite**.
- **Share view link** (viewers): turn on to get a link with a random id. Anyone with it sees the plan and map, read-only, without signing in. Turning it off makes the link show "This trip isn't shared." **New link** replaces the id.
- Editing a different stop at the same time as someone else never loses either change (one row per stop).

### 6. Today page (phone first)

First part built; reached stops, the bottom bar, swipe to remove and Driving now are under Later.

- Asks for the phone's location when opened and when the app comes back to the front. My live location is used only for: time left today, where my current coordinates, rounded to 4 decimals, are sent only to OSRM as the route's first point, at most once every 2 minutes and only when I've moved more than 0.5 mi since the last call; the spot saved in `drive_log` at a driver swap or Park (see Driving log), so the log can name the place and measure miles; and **Use my location** on the Plan page (one reading, sent only to reverse lookup: Photon `/reverse`, or `api/geocode.js` when Photon fails). It is never stored anywhere else; never sent to Supabase (except `drive_log`), OpenRouter, Geoapify (except that reverse lookup) or any other service; and never shared with other members.
- From top to bottom:
  1. Tonight's stop in big type, then "3 h 20 m · 210 mi left today", and a progress bar for the day.
  2. **Next stop** card: name, distance and time left, expected arrival, and **Navigate** (opens Google Maps directions to it).
  3. **Driving now:** "Alex · 1 h 40 m", with **Swap driver**.
  4. The rest of today's stops (swipe left to remove).
  5. Fixed bottom bar: **+ Add stop** (search, or Find along the road on the remaining route), **Copilot**, **Map** (full screen).
- A stop is marked reached when I'm within 1 km of it (or with **Mark reached**). Times left are recalculated from my location with OSRM.
- Before the trip starts: "3 days to go" and Day 1's overview. After the last day: a trip summary (days, miles, hours per driver).
- Location refused: the page still works, without "left today" and auto-reached; a note says "Turn on location to see what's left of today."

### 7. Driving log (Later)

- **Swap driver** (Today page): pick a name from the trip's drivers. Saves the time and my location.
- **Park** ends the current drive (at a stop for the night or a long break), so the night isn't counted as driving.
- The Driving log page: a list of entries by day ("10:05 AM · Alex took over · near Texarkana, TX"), and totals per driver per day and for the trip: hours, and miles (OSRM between consecutive swap points).
- Any member can edit or delete a wrong entry.
- The app never assigns or suggests a driver.

## Data

### External services

| Service | Used for | Key? |
|---|---|---|
| OSRM `router.project-osrm.org` | Leg drive times, distances, route shapes; Today's time left, with my current coordinates (rounded to 4 decimals) as the route's first point, at most once every 2 minutes and only when I've moved more than 0.5 mi | No |
| Photon `photon.komoot.io` | Search any place, reverse lookup. Each request has a 6 s time limit; after a timeout or error, Photon is skipped for 5 minutes (in memory only) | No |
| Geoapify Geocoding | Photon's fallback when it fails or times out: autocomplete (`GET /api/geocode?q=…&lat=…&lon=…`) and reverse lookup (`GET /api/geocode?lat=…&lon=…`, plus `&by=address` for Use my location's street-first name), only from `api/geocode.js` | Key in Vercel only (same `GEOAPIFY_KEY`) |
| Geoapify Places | Find along the road, only from `api/places.js` | Key in Vercel only |
| Leaflet (pinned version) + map tiles | Map. Stadia Maps tiles (domain-authorized, no key in code): Alidade Smooth by default, Stamen Watercolor with a labels layer as an option; OpenStreetMap tiles as the fallback | Domain registered with Stadia |
| OpenRouter | Copilot model `google/gemini-3.8-flash` (pinned; `google/gemini-2.5-flash` is no longer served), only from `api/copilot.js` | Key in Vercel only |
| Supabase | Auth (email and password; codes to confirm sign up, reset a password and invite), database, Realtime. Auth emails go out through Gmail SMTP, set in the Supabase dashboard | Public anon key in the page; the Gmail app password only in the Supabase dashboard, never in the repo |
| Browser Geolocation | Only: **Use my location** on the Plan page (one reading, sent only to reverse lookup: Photon `/reverse`, or `api/geocode.js` when Photon fails); Today's time left (sent only to OSRM, as above); `drive_log` at a driver swap or Park. Never stored anywhere else, never sent to Supabase (except `drive_log`), OpenRouter, Geoapify (except that reverse lookup) or any other service, never shared with other members | Permission |

### Supabase tables (all with RLS)

| Table | Columns | Who can read / write |
|---|---|---|
| `trips` | `id`, `name`, `start_at`, `daily_limit_min`, `drivers` (text[]), `share_id`, `is_shared`, `version`, `created_by`, `updated_at` | Members read, update and delete. Any signed-in user can create one (and becomes its first member). Deleting a trip deletes its stops, members, invites, log, activity and chats. |
| `trip_members` | `trip_id`, `user_id`, `email`, `joined_at` | Members read the trip's members. Rows are created by the create-trip and accept-invites functions. A member can delete only their own row (leave the trip). |
| `invites` | `trip_id`, `email`, `invited_by`, `created_at` | Members read, create and delete invites of their trips. |
| `stops` | `id`, `trip_id`, `position` (number, for ordering without renumbering), `name`, `label` ("city, ST"), `lat`, `lon`, `type` (`stay` / `quick`), `minutes`, `leave_at`, `reached_at`, `updated_by`, `updated_at` | Members read and write. |
| `drive_log` | `id`, `trip_id`, `driver` (name or null for Park), `at`, `lat`, `lon`, `created_by` | Members read and write. |
| `activity` | `id`, `trip_id`, `user_id`, `text`, `at` | Members read and add. |
| `copilot_messages` | `id`, `trip_id`, `user_id`, `role`, `content` (JSON), `at` | Only the user who wrote them: read, add, and delete (clear my chat). |

- `trips.version` goes up on any change to the trip or its stops (a trigger), so a copilot draft knows if the trip changed since it was made.
- Database functions (security definer): `accept_invites()` turns invites for my email into memberships at sign-in; `get_shared_trip(share_id)` returns the trip and stops for the view link only when `is_shared` is true. Nothing else is readable without signing in.
- Realtime subscriptions on `stops`, `trips`, `drive_log`, `activity` for the open trip.

### Content I still need

| Item | Status |
|---|---|
| OpenRouter model and my own key with a credit limit | Model: `google/gemini-3.8-flash`. Key in Vercel (Development). TODO: Production key, credit limit |
| Stadia Maps account, domain registered | TODO |
| Test trip: Austin, TX → Boston, MA | Have |
| Supabase Auth: Email provider with password and **Confirm email** on; the **Confirm signup** and **Reset password** templates send `{{ .Token }}` (the 6-digit code), not a link; the **Magic link** template is the invite text, and the **Confirm signup** text also says "Invited to a trip? Sign up on Road Tripping Master with this email." (Supabase sends that one when the invited address has no account yet) | TODO (dashboard) |

## States

| State | What it looks like |
|---|---|
| **Empty** (no trips) | My trips: "No trips yet. Tell the copilot where you want to go." with the Ask box. |
| **Empty** (new trip) | Plan page: empty map of the US, day list says "Ask the copilot, or search a place to start." Copilot drawer closed; the **Copilot ✦** button opens it (the Ask box on My trips opens it with the request). |
| **Loading** | Copilot: "Planning…", Send disabled, a typing line in the chat. Routes: day cards show a loading line, map keeps the last route. Search: "Searching…" in the list. |
| **Ideal** | Day cards with hours bars under the limit, map with the colored route, no warnings. |
| **Over the limit / late arrival** | That day's bar is red with the warning text and **Ask copilot to fix**. Still shown, never hidden. |
| **Invalid input** (nothing is sent) | Empty copilot message: "Type what you want the copilot to do." Over 400 characters: "Keep it under 400 characters." Daily limit outside 1 to 14 h, or no driver names when swapping (Later): refused with a message by the field. Invite to an address that isn't an email: "That doesn't look like an email." Search under 3 letters: no request. Sign in: an address that isn't an email: "That doesn't look like an email."; empty password: "Type your password."; a new password under 8 characters: "Use at least 8 characters."; a code that isn't 6 digits: Verify stays disabled. |
| **Error: sign in** | On the form, by the button: "Wrong email or password."; "That code didn't work. Check it or send a new one."; "Too many tries. Wait a minute and try again."; "Can't reach the sign-in service. Check your connection." The form keeps what I typed. |
| **No results** | Search: "No places found for '…'. Try a city or address." Find along the road: "No {category} near the road." (on a road longer than 150 miles: "No {category} near the road in the first 150 miles.") Copilot place not found: that stop is flagged "Couldn't find '…'. Pick it on the map or search." |
| **Error: copilot** | "The copilot isn't answering. You can still plan by hand." Bad JSON twice: "The copilot didn't understand. Try rewording." The plan is unchanged. |
| **Error: route / search / places** | "Couldn't get drive times. Check your connection." with **Retry**. Search: "Search isn't working right now. Try again." (only when Photon and the fallback both fail; never left pending) The rest of the page still works. |
| **Error: delete trip** | In the confirm box: "Couldn't delete the trip. Check your connection, then try again." The trip stays. |
| **Error: save / live updates** | "Your change didn't save. Retry" on the change; a small "Offline, reconnecting…" tag while Realtime is down. |
| **Draft conflict** | "Alex changed the trip since this draft. Make a new one?" with **Regenerate**. |
| **Signed out** | Can plan in memory; Save shows "Sign in to save this trip"; My trips, Invite and Share are hidden. |
| **Shared view** | Read-only plan and map, no edit buttons. Unshared or unknown link: "This trip isn't shared." |
| **Not a member** | Opening a trip URL I'm not a member of: "You don't have access to this trip. Ask a member to invite you." |
| **Location off** | Today page works without "left today"; note "Turn on location to see what's left of today." Use my location: "Location is off for this site. Type a place instead." (or "Couldn't find your location. Type a place instead." when it times out, "Couldn't find a place where you are. Type a place instead." when reverse lookup returns nothing). |
| **Reduced motion** | The landing and intro show the drawn still version; no animated transitions. |

## Checks

1. Open the site on a laptop (private window): the red car parked by the road, seen from the side, on the left; the billboard with Email, Password, Log in, Sign up on the right. Sign up with a new email: the code arrives; type it: the billboard slides away, the car pulls out onto the road and the camera swings behind it; then drive with the arrow keys past oncoming cars and the Road Tripping Master billboard; press Start planning: the camera flies into the cockpit, the glovebox opens, the map unfolds into My trips: "No trips yet." Reload: the landing again, now with "Signed in as …" and Drive. Open a trip's link: no landing. Click the glovebox icon: it plays again. At 375px wide or with reduced motion: the drawn version with the same form.
2. Sign out, then Log in with a wrong password: "Wrong email or password." Forgot password?: the code arrives; set a new one: signed in.
3. Ask the copilot "Austin to Boston, max 8 hours a day". See a draft with 3 or 4 days, each under 8 h by OSRM, dashed on the map. Adopt: the day cards and map update.
4. Ask "make night 2 a BBQ town": only night 2 changes, and the change list says so.
5. Set the limit to 3 h and ask "Austin to Boston in 2 days": red days with warnings, not a plan that pretends to fit.
6. Ask "What's the capital of France?": "I can only help plan this road trip." and no draft.
7. Block the copilot request in DevTools and send: the copilot error, and I can still add a stop by search.
8. Search "Franklin Barbecue": it appears with "Austin, TX"; pick it: a new pin and stop, drive times updated. Search "zzqxv": the no-results message.
9. Invite a second email. It receives the email. In a private window, Sign up with that email: "This email already has an account…"; set a password with the code: the trip is in My trips. Both windows open: add a stop in one, it appears in the other with the activity line.
10. Both windows: open the copilot in one, make a draft; change a stop in the other; Adopt in the first: the conflict message.
11. Turn on the view link, open it signed out: read-only plan. Turn it off and reload: "This trip isn't shared."
12. Signed in as a third account, open the trip's URL: "You don't have access to this trip." In the Supabase SQL editor, as that user, selecting from `stops` returns no rows of that trip.
13. On a phone (or DevTools sensors set to a point on the route): Today shows tonight's stop, time left and the next stop. Move the location to within 1 km of the next stop: it's marked reached. (Later)
14. Swap driver to Alex, wait, Park: the Driving log shows Alex's hours and miles for today. (Later)
15. Copilot on the road: with a stop mid-route marked reached, ask "we're 2 hours behind, where do we sleep tonight?": only the remaining days change. (Later)

## Out of scope

- Turn-by-turn navigation (Google Maps does it).
- Sharing my location with other members.
- Offline use.
- Assigning or suggesting drivers.
- Seeing other members' copilot chats.

## Later

- Gas: MPG and tank size, when to fill up, cost split per person.
- Weather at arrival for each overnight town.
- Roles (viewer-only members, owner who can remove people).
- Photos or notes per stop, a trip journal after the trip.
- Copilot searches real places by category (e.g. BBQ near night 2) through api/places.js and picks 3 with reasons.
- Today: reached stops (within 1 km, or **Mark reached**), seen live by other members. Not built by the 12/11 submission; planned next.
- Today: the full bottom bar (**+ Add stop**, **Copilot**, **Map**). Not built by the 12/11 submission; planned next.
- Today: swipe left to remove a stop. Not built by the 12/11 submission; planned next.
- Today: my location as a dot on a full-screen map. Not built by the 12/11 submission; planned next.
- Today: a trip opening on Today on phones while it is in progress. Not built by the 12/11 submission; planned next.
- Driving log (Feature 7): Driving now, Swap driver, Park, and the log page with totals per driver. Not built by the 12/11 submission; planned next.
- Copilot on the road (trip progress from reached stops, Check 15). Not built by the 12/11 submission; planned next.
- Live updates without a reload: on the live site the second window only shows another member's change after a reload (found in testing 12/11). Likely cause: the Realtime channel subscribes before it has the signed-in token, so RLS filters the events. Fix next: call supabase.realtime.setAuth with the session token before subscribing.
- iPad: Google autofill doesn't fill the sign-in email (user test, Selene).
- Intro animation felt like a bit much in the user test: consider a shorter or calmer version (Selene).

## Build order

Each step is its own set of commits, tested before the next.

1. Copy MP3 code, one labeled commit.
2. Vercel project + new look shell (fonts, colors, layout) with the MP3 planner inside it.
3. Leaflet map + Search any place + click to add.
4. Day grouping, daily limit, warnings.
5. Supabase: auth, tables, RLS, My trips, saving stops.
6. Copilot: `api/copilot.js`, drawer, drafts, Adopt.
7. Collaboration: invites + email, Realtime, activity, view link. ✓ Built
8. Today page + location. ✓ Built (first part)
9. Driving log. (Later)
10. Intro: 3D drive with Three.js (low-poly car in a chase view, endless road, traffic, Start into the cockpit, glovebox map), drawn fallback.
11. Landing: parked car and sign-in billboard, email and password (sign up and reset by code), pulling out into the drive, drawn side view.
12. Tests, user test, README.
