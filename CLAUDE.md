# Shimanami Kaido: project guidance

Read this first. It holds the owner's guidance (binding) and points to the decision log.
**When a decision is made or guidance is given, add it to `docs/DECISIONS.md` in the same change.**

## Owner's guidance
- A visually stunning, AAA-quality game built with **three.js** and **Blender**.
- A **calm simulation** of riding the Shimanami Kaido. No fail states, timers or pressure.
- **Both directions** of the trail.
- Vehicle choice: **cross bike, e-bike, mamachari, kids' mountain bike**, and a hidden **cargo bike** (shown while Shift is held on the bicycle screen).
- **Pick up where you left off** next time, using browser-side storage. One *continue* option only. Saves are versioned and must survive every update.
- **One menu**, for opening the game and for a rest along the way; the bicycle can be changed there **mid-ride**.
- **One bicycle screen**, for a new ride and mid-ride alike, always showing the bicycle **riding along the shore**.
- In relax mode the rider **goes round slower riders on the right**, never through them.
- Top priorities: **geographical accuracy** and **visual quality**, e.g. the stunning views from the bridges.
- **Riders should look real**, as in a big-budget game: smooth, slightly loose clothes, and stands folded while riding. The mamachari has a child seat; the kids' bike and its rider's outfit are pink.
- **Who rides**: cross and cargo bike, a muscular white man with short dark blonde hair and blue eyes; e-bike and mamachari, an Asian man with short black hair and dark eyes; kids' bike, a girl with
  shoulder-length blonde hair and blue eyes, who also rides along in the mamachari's seat and, facing forward, in the cargo bike's box. **Everyone wears a helmet.**
- **No makers' names** in the game, the code or the docs.
- **Relaxing, Japanese-inspired ambient music** on the title and bicycle screens as well.
- The whole game in **English and Japanese**, switched on the title screen. Add both whenever text is added (`src/core/i18n.ts`).
- Where the real route is an ordinary road, it **looks like one and carries light traffic**, always at ease with the rider. **Junctions** with other roads look right.
- The ride planner must make the **direction of travel** obvious. Nothing may block the cycle path; motion is smooth, with no pop-in near the rider.
- Hosted on **GitHub Pages** at **shimanami-kaido.pkling.ca** (static files only; relative paths, so that it also works under a sub-path).
- **Comprehensive testing for each PR and build**, as fast as it can be without losing coverage.
- Keep this guidance and the decisions made along the way in Markdown in the repo.

## Working rules
- The repo is public: no personal details of the owner or family in code, docs or commits.
- Never hand-edit `public/data/*` or `public/models/*`; change `tools/geo` or `tools/blender` and re-bake.
- Geographic claims need a source (map data or a published figure). Say so where something is a guess.
- Do not weaken or skip a test to get a build green.
