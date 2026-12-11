# Road Tripping Master

Road Tripping Master turns a road trip into a day-by-day plan with real drive times: you describe the trip to an AI copilot or build it stop by stop, the friends in the car edit the same plan from their own phones, and on the road it shows what's left of today.

**Live:** https://road-tripping-master.vercel.app

## Who it's for

Me, Sam Ye, and the friends I road-trip with for example James Shen and Selene Zhou. They had several road trip with me in the past few years. Our past experience is that, We need to plan a multi-day drive together, with days that fit how long we want to drive each day, and to change the plan on the road.

## How to use it

1. Open the live link. You land beside a road: a red van parked by a billboard with the sign-in form (on a phone, a drawn version). **Skip intro** at the top right, or Esc, goes straight to the planner.
2. **Sign up** with your email and a password, then type the 6-digit code from the email. Next time, **Log in**; if you forget the password, **Forgot password?** sends a code. After signing in, the van pulls out: drive it with the arrow keys and press **Start planning**.
3. On **My trips**, open **New trip**, or type where you want to go and press **Ask the copilot**.
4. To plan by hand, type a **Start** and a **Destination** (pick from the suggestions), set **Leave** and press **Plan trip**. Each day card shows its drive time, miles and arrival times, and turns red when a day is over your daily limit.
5. Add stops with **Search any place** on the map, by clicking the map, or with **+** between two stops (**Search a place** or **Find along the road**: gas, food, coffee, hotels and more). Drag a stop to move it, and make it a **Stay** to end the day there. Click the trip name to change its name, leave time, daily driving limit and drivers.
6. Or open **Copilot ✦** and ask, for example, "Austin to Boston, max 8 hours a day". Its plan shows as a draft (dashed on the map): **Adopt** it or **Discard** it.
7. **Invite** a friend by email: they sign up with that address and the trip appears in their My trips. Changes show up live for both of you, with the newest one ("Alex added Nashville · 2 min ago") at the top of the day list. In the same panel, **Share view link** gives a read-only link anyone can open.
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

Run on the live link (https://road-tripping-master.vercel.app) in a private window on a laptop, after the last code change (9b226e7). Results dated per row.

| # | Test (what I did) | What I should see | Result | Date |
|---|---|---|---|---|
| 1 | Open the site | Red van parked on the left, billboard with Email, Password, Log in, Sign up on the right | Pass | 2026-12-10 |
| 2 | Click the middle of Skip intro | Goes straight to the planner | Pass (fixed in cf1ff85: the billboard covered the button) | 2026-12-10 |
| 3 | Log in with a wrong password | "Wrong email or password." | Pass | 2026-12-10 |
| 4 | Forgot password?, type the emailed code, set a new password | Email has a 6-digit code (not a link); signed in after | Pass (first run failed: the Supabase Reset Password email template sent a link, which signed in without setting a password; fixed by changing the template to `{{ .Token }}` in Supabase settings, no code change) | 2026-12-10 |
| 5 | Reload signed in; click the glovebox icon; open a trip link | "Signed in as …" with Drive; intro replays; no landing on a trip link | Pass | 2026-12-10 |
| 6 | Drive with the arrow keys, press Start planning | The van drives; camera into the cockpit, glovebox opens, then My trips | Pass | 2026-12-10 |
| 7 | Signed out: plan a trip, press Save | Sign in page with "Sign in to save this trip." | Not yet run | |
| 8 | Search "Franklin Barbecue", pick it | Listed with "Austin, TX"; new stop, pin and drive times | Pass | 2026-12-10 |
| 9 | Search "zzqxv" | "No places found for 'zzqxv'. Try a city or address." and nothing added | Pass | 2026-12-10 |
<!-- More rows (10, 11, …) go here, above the line below. -->

Not built (on the PRD Later list): Driving log, driver rotation, reached stops on Today (PRD Checks 13–15).

## User test

Selene tried the live site and found the watercolor map hard to read; she wanted something clearer, like Apple Maps. The map now opens on Stadia's Alidade Smooth tiles (light, with clear town and highway names), and the watercolor look is still there behind a Clean / Watercolor toggle on the map, remembered per browser (commit [312b9fb](https://github.com/SamYe-git/road-tripping-master/commit/312b9fbd47ef7706d57068c30a60cfc81c866101)).

## The required question

> Pick one piece of AI output you did not accept as-is. What did it give you, what did you change, and how did you know it needed changing? Point at the commit.

The AI-written plan for the copilot named the model `google/gemini-2.5-flash`. The code passed `node --check` and a local smoke test, but every copilot message showed "The copilot isn't answering." DevTools showed `/api/copilot` returning 502 in about a second, too fast to be the model thinking. First I ruled out the key: it was a Secret variable in Development, which `vercel dev` can't read, so I re-added it as Config. Still 502. Then temporary server logs printed whether the key was set (true/false and its length, never the value), OpenRouter's HTTP status and its error message: a 404, "google/gemini-2.5-flash is no longer available on OpenRouter". I switched the single `MODEL` constant to the pinned `google/gemini-3.8-flash`, not the moving `~latest` alias (AGENTS.md rule 6), and removed the logs (rule 22). Then "Boston to Nashville, max 8 hours a day" got a reply, and both messages were saved in Supabase (commit [c9ad72e](https://github.com/SamYe-git/road-tripping-master/commit/c9ad72eb491b225f3e2045faf4c94df91b387b67)). Lesson: AI-suggested model names go out of date; check the provider's live model list and read the real error before changing code.
