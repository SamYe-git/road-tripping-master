# Road Tripping Master

Road Tripping Master turns a road trip into a day-by-day plan with real drive times: you describe the trip to an AI copilot or build it stop by stop, the friends in the car edit the same plan from their own phones, and on the road it shows what's left of today.

**Live:** https://road-tripping-master.vercel.app

## Who it's for

Me, Sam Ye, and the friends I road-trip with, for example James Shen and Selene Zhou. We've taken several road trips together over the past few years, and we need to plan a multi-day drive together, with days that fit how long we want to drive each day, and to change the plan on the road.

## How to use it

1. Open the live link. You land beside a road: a red van parked by a billboard with the sign-in form (on a phone, a drawn version). **Skip intro** at the top right, or Esc, goes straight to the planner.
2. **Sign up** with your email and a password, then type the 6-digit code from the email. Next time, **Log in**; if you forget the password, **Forgot password?** sends a code. After signing in, the van pulls out: drive it with the arrow keys and press **Start planning**.
3. On **My trips**, open **New trip**, or type where you want to go and press **Ask the copilot**.
4. To plan by hand, type a **Start** and a **Destination** (pick from the suggestions), set **Leave** and press **Plan trip**. Each day card shows its drive time, miles and arrival times, and turns red when a day is over your daily limit.
5. Add stops with **Search any place** on the map, by clicking the map, or with **+** between two stops (**Search a place** or **Find along the road**: gas, food, coffee, hotels and more). Drag a stop to move it, and make it a **Stay** to end the day there. Click the trip name to change its name, leave time, daily driving limit and drivers.
6. Or open **Copilot ✦** and ask, for example, "Austin to Boston, max 8 hours a day". Its plan shows as a draft (dashed on the map): **Adopt** it or **Discard** it.
7. **Invite** a friend by email: they sign up with that address and the trip appears in their My trips. Changes appear for the other person when they reload the page (live updates without a reload are on the Later list), with the newest one ("Alex added Nashville · 2 min ago") at the top of the day list. In the same panel, **Share view link** gives a read-only link anyone can open.
8. On the road, open **Today**: before the trip it counts the days to go; during it, it shows tonight's stop, what's left of today (when you allow location) and the next stop with **Navigate** to Google Maps.

## What I learned

- Free public servers can fail under load: Overpass refused or timed out on route searches, so Find along the road moved to Geoapify Places behind my own `api/places.js` ([0413452](https://github.com/SamYe-git/road-tripping-master/commit/04134529ff13e293fb4edbcc8fae943d374d5db8)).
- A request with no time limit can freeze a page: Photon sometimes hung, so every search now gives up after 6 s and falls back to Geoapify ([3733e16](https://github.com/SamYe-git/road-tripping-master/commit/3733e163a152ea9f65b682057c8fbe2f97442856)).
- HTML5 drag-and-drop doesn't work with touch, so moving stops on a phone needed pointer events ([f04134c](https://github.com/SamYe-git/road-tripping-master/commit/f04134c2bb598f5e35ccdc2280b013b45902bb1e)).
- A service can need something I don't have: Resend needed a verified custom domain, so invites and sign-in codes became Supabase Auth emails sent through Gmail SMTP ([eaefdb0](https://github.com/SamYe-git/road-tripping-master/commit/eaefdb022b5561af2aff4cc27e0bf5620759f82d)).
- Input that looks right can still fail a check: autofill and CJK keyboards can put a full-width ＠ or invisible characters into an email field, so the form now cleans the address before checking it ([b434520](https://github.com/SamYe-git/road-tripping-master/commit/b434520ee6ca818f9fb2a39833ad66c154e916dd)).

## Libraries

All loaded from a CDN with an exact pinned version; no build step.

- **Leaflet 1.9.4**: the map, pins and route lines.
- **@supabase/supabase-js 2.45.4**: sign-in with email and password (sign-up and password reset confirmed by an emailed 6-digit code), the database, Realtime.
- **Three.js 0.160.0**: the 3D intro drive (little red car, endless road, traffic, cockpit, glovebox map). Loaded only when the intro runs, so the planner never downloads it.
- **Google Fonts**: Bodoni Moda, DM Sans, IBM Plex Mono.

3D models: Kenney Car Kit (CC0), kenney.nl

## Tests

Run on the live link (https://road-tripping-master.vercel.app) after the last code change (9b226e7); no code changed during testing. Tests 1–6, 8, 9 and 29–31, 33–35 were run by me. Tests 7, 10–28 and 32 were run by Claude (my AI assistant) in a browser on the live link, with me watching the results. Where a row says "simulated by script", the failure was made by a small script in the page (making that request fail, or firing the browser's offline / location-denied events) instead of the DevTools menu. Results dated per row.

These are the Checks in PRD.md, which replaced the States table in PROPOSAL.md (see PRD 'What changed'). PROPOSAL tests for features that were changed or dropped (the forecast, driver rotation) were not run; their replacements are tests 13–15 and 23–26.

| # | Test (what I did) | What I should see | Result | Date |
|---|---|---|---|---|
| 1 | Open the site | Red van parked on the left, billboard with Email, Password, Log in, Sign up on the right | Pass | 2026-12-10 |
| 2 | Click the middle of Skip intro | Goes straight to the planner | Pass (fixed in cf1ff85: the billboard covered the button) | 2026-12-10 |
| 3 | Log in with a wrong password | "Wrong email or password." | Pass | 2026-12-10 |
| 4 | Forgot password?, type the emailed code, set a new password | Email has a 6-digit code (not a link); signed in after | Pass (first run failed: the Supabase Reset Password email template sent a link, which signed in without setting a password; fixed by changing the template to `{{ .Token }}` in Supabase settings, no code change) | 2026-12-10 |
| 5 | Reload signed in; click the glovebox icon; open a trip link | "Signed in as …" with Drive; intro replays; no landing on a trip link | Pass | 2026-12-10 |
| 6 | Drive with the arrow keys, press Start planning | The van drives; camera into the cockpit, glovebox opens, then My trips | Pass | 2026-12-10 |
| 7 | Signed out: plan a trip, press Save | Sign in page with "Sign in to save this trip." | Partial: goes to the Sign in page and My trips is hidden, but the "Sign in to save this trip." line does not show. Known issue, left as is | 2026-12-11 |
| 8 | Search "Franklin Barbecue", pick it | Listed with "Austin, TX"; new stop, pin and drive times | Pass | 2026-12-10 |
| 9 | Search "zzqxv" | "No places found for 'zzqxv'. Try a city or address." and nothing added | Pass | 2026-12-10 |
| 10 | Plan Austin → Boston, click the map near Tennessee, Add stop | Place name pops up; new numbered stop; times update | Pass: "Donaldson, KY" added as Stop 2; total 1955 → 1996 mi; "Added Donaldson between Austin and Boston." | 2026-12-11 |
| 11 | Make Photon fail, search; then make /api/geocode fail too | Still results (Geoapify backup); then "Search isn't working right now. Try again." | Pass (simulated by script): "Nashville" still found; "Memphis" then showed the error; Plan trip still worked | 2026-12-11 |
| 12 | Make OSRM fail, press Plan trip | "Couldn't get drive times. Check your connection." with Retry | Pass (simulated by script) | 2026-12-11 |
| 13 | Copilot: "Austin to Boston, max 8 hours a day" | 3–4 day draft, each day under 8 h; dashed line; Adopt updates days and map | Partial: 4-day draft, dashed line, Adopt worked; but OSRM times for Days 1, 3, 4 were 11 h 25 m, 10 h 9 m, 8 h 14 m while the copilot said "well within". The app marked those days red with "Ask copilot to fix", so the mistake is visible | 2026-12-11 |
| 14 | Then: "make night 2 a BBQ town" | Only night 2 changes; "What changed" says so | Pass: night 2 Knoxville → Nashville, other days kept (Nashville geocoded as "Centennial Park") | 2026-12-11 |
| 15 | Daily limit 3 h, "Austin to Boston in 2 days" | Red days "… over your 3 h limit" with Ask copilot to fix | Pass: 18 h 26 m and 17 h 52 m days, both red | 2026-12-11 |
| 16 | "What's the capital of France?" | "I can only help plan this road trip.", no draft | Pass | 2026-12-11 |
| 17 | "Explain every possible route in detail" | Chat scrolls in the drawer, page not stretched | Pass: page size unchanged; the reply was short, so long-reply scrolling was not really tested | 2026-12-11 |
| 18 | Send empty; paste over 400 characters | "Type what you want the copilot to do."; "Keep it under 400 characters."; no /api/copilot request | Pass: 429 characters showed "429 / 400" | 2026-12-11 |
| 19 | Daily limit 0, then 15 | "Pick a limit from 1 to 14 hours." | Pass, not saved | 2026-12-11 |
| 20 | Send a copilot message | Send turns "Planning…" and is disabled | Pass (normal network, not Slow 4G) | 2026-12-11 |
| 21 | Make /api/copilot fail, send | "The copilot isn't answering. You can still plan by hand."; search still adds stops | Pass (simulated by script): added Whitt's Barbecue by search after | 2026-12-11 |
| 22 | Turn on View link, open it signed out; turn it off, reload | "Shared trip · view only", no edit controls; then "This trip isn't shared." | Pass | 2026-12-11 |
| 23 | Leave in 3 days, open Today | "3 days to go", Day 1 route, date, leave time, drive, stops | Pass: "Day 1 · Mon, Dec 14 · leave 9:00 AM", 11 h 25 m · 652 mi | 2026-12-11 |
| 24 | Leave today, location on the route, open Today | "Tonight" + town, "… left today", bar, Next stop with arrive time, Navigate | Pass (location simulated by script): "Tonight Memphis", "7 h 28 m · 428 mi left today", Next stop Buc-ee's "arrive 11:02 AM", Navigate opens Google Maps | 2026-12-11 |
| 25 | Location denied, open Today | "Turn on location to see what's left of today."; plan and stops still show | Pass (simulated by script) | 2026-12-11 |
| 26 | Leave two weeks ago, open Today | "Trip summary" with days, distance, driving | Pass: 4 days, 1980 mi, 37 h 7 m | 2026-12-11 |
| 27 | Go offline on a saved trip, then online | "Offline, reconnecting…" shows, then goes away | Pass (simulated by script with the browser's offline/online events, not a real network cut) | 2026-12-11 |
| 28 | 375 px wide | Drawn still landing; no sideways scroll on Plan; Today button bottom left | Pass | 2026-12-11 |
| 29 | Sign up with a new email | "No trips yet. Tell the copilot where you want to go." with Ask box, no trip cards | Pass | 2026-12-11 |
| 30 | Invite a second email, sign up with it | Invite email arrives; after sign-up the trip is in My trips | Pass | 2026-12-11 |
| 31 | Two windows on one trip, add a stop in A | Shows in B within about a second, activity line "… added …" | Fail: B showed it only after a reload. Known issue, moved to the PRD Later list (68b9cad) | 2026-12-11 |
| 32 | Draft in A, change a stop in B, Adopt in A | "… changed the trip since this draft. Make a new one?" with Regenerate | Pass: "You changed the trip since this draft. Make a new one?"; draft not adopted (two tabs, same account) | 2026-12-11 |
| 33 | Third account opens the trip URL | "You don't have access to this trip. Ask a member to invite you." | Pass | 2026-12-11 |
| 34 | RLS: query stops in Supabase as the third account | 0 rows for this trip | Pass: 0 rows | 2026-12-11 |
| 35 | Real phone: landing, Skip intro, plan a trip, map | Readable map and day cards, no sideways scroll | Pass | 2026-12-11 |

Known issues (left for later): test 7 (missing "Sign in to save this trip." line), test 13 (the copilot can misjudge day lengths; the app flags them red), test 31 (live updates need a reload; on the PRD Later list).

Not built (on the PRD Later list): Driving log, driver rotation, reached stops on Today (PRD Checks 13–15).

## User test

- **Who:** Selene Zhou, one of the friends I road-trip with (named in Who it's for). She used the live link on her iPad while I watched without helping.
- **What she tried:** the landing and intro animation, signing in on the billboard, and planning a trip on the map. Overall it went well.
- **Where she got stuck:**
  - Signing in: on her iPad, Google autofill couldn't fill in her email address, so she had to type it herself.
  - The map: she found the watercolor map too vague and didn't like it.
  - She also felt the intro animation is a bit too much. Otherwise she thought it was good.
- **What I changed:** the map now opens on Stadia's Alidade Smooth tiles (light, with clear town and highway names); the watercolor look is still there behind a Clean / Watercolor toggle, remembered per browser. Commit [312b9fb](https://github.com/SamYe-git/road-tripping-master/commit/312b9fbd47ef7706d57068c30a60cfc81c866101).
- **Not changed yet (on the PRD Later list):** email autofill on iPad, and a shorter or calmer intro.

## The required question

> Pick one piece of AI output you did not accept as-is. What did it give you, what did you change, and how did you know it needed changing? Point at the commit.

The AI-written plan for the copilot named the model `google/gemini-2.5-flash`. The code passed `node --check` and a local smoke test, but every copilot message showed "The copilot isn't answering." DevTools showed `/api/copilot` returning 502 in about a second, too fast to be the model thinking. First I ruled out the key: it was a Secret variable in Development, which `vercel dev` can't read, so I re-added it as Config. Still 502. Then temporary server logs printed whether the key was set (true/false and its length, never the value), OpenRouter's HTTP status and its error message: a 404, "google/gemini-2.5-flash is no longer available on OpenRouter". I switched the single `MODEL` constant to the pinned `google/gemini-3.8-flash`, not the moving `~latest` alias (AGENTS.md rule 6), and removed the logs (rule 22). Then "Boston to Nashville, max 8 hours a day" got a reply, and both messages were saved in Supabase (commit [c9ad72e](https://github.com/SamYe-git/road-tripping-master/commit/c9ad72eb491b225f3e2045faf4c94df91b387b67)). Lesson: AI-suggested model names go out of date; check the provider's live model list and read the real error before changing code.
