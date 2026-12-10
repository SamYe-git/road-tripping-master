# road-tripping-master

## Libraries

All loaded from a CDN with an exact pinned version; no build step.

- **Leaflet 1.9.4**: the map, pins and route lines.
- **@supabase/supabase-js 2.45.4**: sign-in with an email code, the database, Realtime.
- **Three.js 0.160.0**: the 3D intro drive (little red car, endless road, traffic, cockpit, glovebox map). Loaded only when the intro runs, so the planner never downloads it.
- **Google Fonts**: Bodoni Moda, DM Sans, IBM Plex Mono.

3D models: Kenney Car Kit (CC0), kenney.nl

## User test

Selene tried the live site and found the watercolor map hard to read; she wanted something clearer, like Apple Maps. The map now opens on Stadia's Alidade Smooth tiles (light, with clear town and highway names), and the watercolor look is still there behind a Clean / Watercolor toggle on the map, remembered per browser (commit [312b9fb](https://github.com/SamYe-git/road-tripping-master/commit/312b9fbd47ef7706d57068c30a60cfc81c866101)).

## The required question

> Pick one piece of AI output you did not accept as-is. What did it give you, what did you change, and how did you know it needed changing? Point at the commit.

The AI-written plan for the copilot named the model `google/gemini-2.5-flash`. The code passed `node --check` and a local smoke test, but every copilot message showed "The copilot isn't answering." DevTools showed `/api/copilot` returning 502 in about a second, too fast to be the model thinking. First I ruled out the key: it was a Secret variable in Development, which `vercel dev` can't read, so I re-added it as Config. Still 502. Then temporary server logs printed whether the key was set (true/false and its length, never the value), OpenRouter's HTTP status and its error message: a 404, "google/gemini-2.5-flash is no longer available on OpenRouter". I switched the single `MODEL` constant to the pinned `google/gemini-3.8-flash`, not the moving `~latest` alias (AGENTS.md rule 6), and removed the logs (rule 22). Then "Boston to Nashville, max 8 hours a day" got a reply, and both messages were saved in Supabase (commit [c9ad72e](https://github.com/SamYe-git/road-tripping-master/commit/c9ad72eb491b225f3e2045faf4c94df91b387b67)). Lesson: AI-suggested model names go out of date; check the provider's live model list and read the real error before changing code.
