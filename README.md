# road-tripping-master

## The required question

> Pick one piece of AI output you did not accept as-is. What did it give you, what did you change, and how did you know it needed changing? Point at the commit.

The AI-written plan for the copilot named the model `google/gemini-2.5-flash`. The code passed `node --check` and a local smoke test, but every copilot message showed "The copilot isn't answering." DevTools showed `/api/copilot` returning 502 in about a second, too fast to be the model thinking. First I ruled out the key: it was a Secret variable in Development, which `vercel dev` can't read, so I re-added it as Config. Still 502. Then temporary server logs printed whether the key was set (true/false and its length, never the value), OpenRouter's HTTP status and its error message: a 404, "google/gemini-2.5-flash is no longer available on OpenRouter". I switched the single `MODEL` constant to the pinned `google/gemini-3.8-flash`, not the moving `~latest` alias (AGENTS.md rule 6), and removed the logs (rule 22). Then "Boston to Nashville, max 8 hours a day" got a reply, and both messages were saved in Supabase (commit [c9ad72e](https://github.com/SamYe-git/road-tripping-master/commit/c9ad72eb491b225f3e2045faf4c94df91b387b67)). Lesson: AI-suggested model names go out of date; check the provider's live model list and read the real error before changing code.
