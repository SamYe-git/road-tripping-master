# AGENTS.md

Rules for any agent working on Road Tripping Master.

## Before you change anything

1. Read `PRD.md` and `DESIGN.md` first. Build only what they describe, in the **Build order** at the end of `PRD.md`. Anything under **Later** or **Out of scope** is off limits unless I ask.
2. Work on one build step (or a smaller piece of it) at a time. Before writing code, tell me in a few lines what you will change and which files. After it, tell me exactly how to test it (Live Server or `vercel dev`, what to click, what I should see), then stop and wait for me.
3. If `PRD.md` or `DESIGN.md` doesn't answer a question, or two parts disagree, stop and ask. Don't guess, and don't add features or "nice to haves" I didn't ask for.
4. Commit only when I say so, one step per commit, with a message that says what changed and why.

## Stack

5. Plain HTML, CSS and JavaScript with ES modules (`<script type="module">`). No framework, no npm build step, no bundler, no TypeScript.
6. Allowed libraries, loaded from a CDN with an **exact pinned version** (never `@latest`):
   - Leaflet (map)
   - `@supabase/supabase-js` v2 (ESM build)
   - Google Fonts: Bodoni Moda, DM Sans, IBM Plex Mono (as in `DESIGN.md`)
   - Three.js `0.160.0` from jsdelivr (`three@0.160.0/build/three.module.js`, `examples/jsm/utils/BufferGeometryUtils.js` and `examples/jsm/loaders/GLTFLoader.js`, mapped as `three` and `three/addons/` by the import map in `index.html`), for the 3D intro only, loaded with `import()` when the intro runs, never by the planner
   Nothing else without asking me.
7. Serverless functions live in `/api` on Vercel (Node, plain `fetch`, no packages): `api/copilot.js`, `api/places.js` and `api/geocode.js`.
8. The MP3 code (`js/app.js`, first commit) is the starting point. Reuse its OSRM, Photon, Overpass, arrival-time and Google Maps logic by moving it into modules; don't rewrite what already works. `js/cab.js` (pixel cab) is removed when the new intro is built.

## Files

```
index.html            one page; screens switch by hash route
css/tokens.css        only the :root tokens from DESIGN.md
css/app.css           all other styles, using only those tokens
css/account.css       Sign in page, the sign-in form, account menu, avatars, My trips cards, states in place of a trip
css/intro.css         the intro's overlay, buttons, hint bar, landing billboard and drawn version
css/today.css         the Today page and the Today link (a floating button on phones)
js/main.js            start-up, hash router (#/signin, #/trips, #/plan, #/plan/:id, #/trip/:id/today, #/share/:shareId; later #/trip/:id/log); the landing on the home address
js/hashroute.js       pure parsing of the address (no DOM): the trip id in #/plan/:id, the view link's id in #/share/:shareId
js/supabase.js        the one Supabase client, auth helpers (logIn, signUp, confirmSignUp, sendReset, setPassword, sendInvite, signOut, onAuthChange, currentUser)
js/email.js           pure email cleanup (no DOM): full-width characters, spaces and invisible characters out, lower case
js/data.js            all reads/writes of trips, stops, members, invites, drive_log, activity; reading old localStorage trips once to move them
js/save.js            saves each Plan edit right away through data.js, per stop, in order; "Your change didn't save. Retry"
js/live.js            Realtime for the open trip: other members' changes to stops, trips and activity reload it; "Offline, reconnecting…"
js/activity.js        the activity line under the trip title ("Alex added Nashville · 2 min ago") and See all (the last 20)
js/authform.js        the sign-in form, used on the billboard and the Sign in page: Log in, Sign up, Forgot password?, six code boxes, new password, Signed in as … / Drive
js/signin.js          Sign in page (the form in a card) and the top bar's Sign in / avatar menu
js/trips.js           My trips page: + New trip card, a card per trip from Supabase, Move trips from this browser
js/route.js           OSRM
js/search.js          Photon (search + reverse)
js/along.js           Find along the road (calls /api/places)
js/plan.js            pure logic: day grouping, arrival times, limits, warnings (no DOM)
js/days.js            day cards (badge, hours bar, warnings), time fields, drag to reorder
js/planner.js         the trip in memory, routing it, stop rows and legs, times, best-gap add, row selection
js/settings.js        Trip settings panel (name, start, daily limit, drivers)
js/addstop.js         the add-stop card in a leg's gap: Search a place / Find along the road
js/map.js             Leaflet map, pins, route lines
js/mapstyle.js        the map's tile styles (Clean by default, Watercolor optional, OSM fallback) and their toggle
js/minimap.js         the small static map on each My trips card (saved stops and straight lines, no OSRM)
js/mapsearch.js       the map's floating Search any place box
js/copilot.js         drawer UI: chat, input, Draft block, draft bar, Adopt / Discard, Regenerate
js/ask.js             the call to /api/copilot with the access token; saves a new trip first
js/draft.js           pure logic for copilot drafts: reply → places, which days changed (no DOM, no fetch)
js/draftview.js       builds a draft (place search, OSRM, days) and its read-only day cards
js/today.js           Today page: which day it is, days to go / summary, time left today, Next stop + Navigate, the rest of today
js/geo.js             the location for Today: watchPosition while the page is open and visible, memory only (rule 15)
js/log.js             Driving log page (Later: not built yet)
js/invite.js          the members' avatars in the top bar and the Invite modal (invite by email, member list, Cancel invite)
js/share.js           Share view link in the Invite panel: View link on, Copy, New link
js/view.js            the shared view (#/share/:shareId): the trip read only, signed in or not
js/intro/intro.js     intro flow: the landing, Skip / Esc, focus, choosing 3D or drawn, sign-in → pull out → drive, closing into the app
js/intro/billboard.js the HTML billboard over the landing: holds the sign-in form, slides away after sign-in
js/intro/sim.js       pure logic for the intro (no DOM, no Three.js): seeded random, road generator, chunk recycling, the parking spot and the pull-out path, the car's speed and steering per frame, chase-camera follow and the side-to-chase swing, the fly path into the cockpit, oncoming traffic
js/intro/textures.js  canvas-painted textures of the world (asphalt, grass, pines, sky, mountains, wood, signs, billboard)
js/intro/world.js     road chunks, landscape, scenery, the parking lot, billboard, sky, lights
js/intro/car.js       my car: the Kenney van (assets/van.glb) painted red, body on springs, wheels that spin and steer
js/intro/cockpit.js   the vintage inside of the car: seats, door panels, dashboard and gauges, wheel, mirror, glovebox
js/intro/models.js    loads the Kenney traffic models lazily, after the car is on screen, and clones them
js/intro/traffic.js   oncoming cars, parked police car / tractor, roadwork cones and boxes
js/intro/mapfold.js   the paper road atlas and its unfolding
js/intro/drive.js     renderer, input, parked side view → pull out → chase camera, the loop, Start → cockpit → glovebox → map sequence, dispose
js/intro/drawn.js     the drawn (SVG) side view of the landing
js/ui.js              small shared UI helpers (toasts, modals, state boxes)
api/copilot.js        model call
api/places.js         Geoapify Places proxy
api/geocode.js        Geoapify geocoding proxy: Photon's fallback for search and reverse lookup
supabase/schema.sql   every table, RLS policy, trigger and function, in one file I can run in the SQL editor
assets/               Kenney Car Kit (CC0): .glb models, Textures/colormap.png, kenney-car-kit-license.txt (suv-side.png from DESIGN.md: not added yet)
tests/                node tests for the pure logic (plan.test.js, draft.test.js, intro.test.js, hashroute.test.js, email.test.js)
vercel.json           maxDuration 60 s for api/copilot.js
```

Keep files under about 400 lines; split by feature if one grows past that.

## Styles

9. Use only the tokens in `css/tokens.css` (copied from `DESIGN.md`). No other colors, fonts, sizes, radii or shadows. If one is missing, stop and ask me.
10. Mobile first. Check every change at 375px, 768px and 1440px wide. No horizontal scroll at 375px. Tap targets at least 44px on phones.
11. Respect `prefers-reduced-motion`: no 3D intro (the drawn version instead), no animated transitions.

## Data and security

12. **Never put a secret in the repo or in front-end code.** The OpenRouter key, the Geoapify key and any Supabase service-role key exist only in Vercel environment variables and are read only inside `/api`. The Gmail SMTP app password exists only in the Supabase dashboard (Authentication → SMTP). The Supabase URL and anon key are public and may be in `js/supabase.js`.
13. Every table has Row Level Security on, with policies exactly as in `PRD.md` → Data. Write all schema changes into `supabase/schema.sql` (I run it myself). Never turn RLS off to make something work; if a query fails because of RLS, tell me which policy is missing.
14. `api/copilot.js` must check the caller's Supabase access token and that the caller is a member of the trip before doing anything. Inviting is done in the page: insert the `invites` row (RLS allows it only for members), then ask Supabase Auth to email that address (its sign-in-code email, whose template is the invite text: sign up with this email); `accept_invites()` adds the person at sign-in. Sign-in is email and password through Supabase Auth; sign up and password reset are confirmed with Supabase's emailed 6-digit codes. No email is sent from our own code.
15. Data sources, and only these:
    - OSRM `router.project-osrm.org` (coordinates longitude first; check `code === "Ok"`)
    - Photon `photon.komoot.io` (place search and reverse lookup). Every request has a 6 s time limit; after a timeout or error, Photon is skipped for 5 minutes (in memory only).
    - Geoapify Geocoding (autocomplete and reverse), only from `api/geocode.js` (key in Vercel only), as Photon's fallback when Photon fails or times out.
    - Geoapify Places, only from `api/places.js` (key in Vercel only), for Find along the road. Not Overpass: its public servers are overloaded.
    - Map tiles as in `DESIGN.md`, with their attribution
    - OpenRouter, only from `api/copilot.js`
    - Supabase (database, Realtime, and Auth emails: sign-up and password-reset codes and invites, sent through Gmail SMTP set up in the Supabase dashboard)
    - Browser Geolocation. The live location is used only for:
      - (a) **Use my location** on the Plan page: one reading when I click it, rounded to 4 decimals and sent only to reverse lookup: Photon `/reverse`, or `api/geocode.js` (Geoapify reverse) when Photon fails.
      - (b) The Today page's time left: the current coordinates, rounded to 4 decimals, are sent only to OSRM as the route's first point, at most once every 2 minutes and only when I've moved more than 0.5 mi since the last call.
      - (c) `drive_log`: saved only at a Swap driver or Park.

      It is never stored anywhere else; never sent to Supabase (except `drive_log`), OpenRouter, Geoapify (except Use my location's reverse lookup through `api/geocode.js`) or any other service; and never shared with other members.
16. **Drive times never come from the model.** The copilot returns place names; the code finds them with place search (Photon, or its Geoapify fallback) and times every leg with OSRM.

## Code rules

17. Every `fetch` call itself sits inside its own `try/catch` in the function that calls it (a try in the caller is not enough) and checks `response.ok`. Every state in `PRD.md` → States shows on the page itself. Never `alert()`, `confirm()` or `prompt()`.
18. Text from users, the model or any API goes on the page with `textContent` (or `createElement`), never `innerHTML`.
19. Validate input before any request, as listed under Invalid input in `PRD.md`.
20. `api/copilot.js`: send my instructions, the trip and the last 10 messages; ask for the JSON shape in `PRD.md`; parse it and check its shape; retry once on failure; return a clear error otherwise. Set the output token limit high enough for reasoning (at least 4000).
21. Pure logic (`js/plan.js`, `js/draft.js`, `js/intro/sim.js`) has no DOM and no fetch, so it can be tested by itself.
22. No dead code, no commented-out code, no `console.log` left behind.
25. Anything positioned on top of the page (absolute or fixed, with a z-index) must not cover a button: after placing it, check with document.elementFromPoint at the centre of each nearby button that the button is what gets the click.

## After each step

23. Tell me: what changed (files), how to test it (steps + what I should see), and anything I need to do outside the code (Supabase SQL or dashboard settings such as SMTP, Vercel env vars, Stadia settings).
24. If you tried something that didn't work and changed approach, say so in one line, so I can write about it in the README.
