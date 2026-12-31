# Decision log

Newest at the bottom of each section. Status is *accepted* unless noted.

## Geography
- **G1. Real data, baked offline.** Terrain: Copernicus GLO-30. Land cover: ESA WorldCover 2021. Coastline, roads,
  buildings, bridges, piers: Overture Maps (OSM-derived). `tools/geo` turns these into compact binaries in `public/data`,
  so the game needs no tile server and works offline on GitHub Pages.
- **G2. True 1:1 scale.** Local transverse Mercator centred on 34.23 N 133.10 E, in metres. Game axes: x = east, y = up, z = south.
- **G3. The route is traced, not drawn.** Dijkstra over real road centrelines, preferring the signed 自転車道, between
  published waypoints (Mukaishima pier to Imabari Station, 74 km as traced). The ferry from Onomichi is scenery, not ridden.
- **G4. Bridge frames come from the map.** Axis from the OSM carriageways, tower stations from OSM supports where mapped,
  spans from published figures. Deck elevations between anchorages are *estimates* from published navigation clearances.
- **G5. Ground = surface model minus canopy.** GLO-30 includes trees and roofs; a tree-cover-weighted 7.5 m is removed.
- **G6. Citrus groves are partly inferred.** OSM maps few; low, gentle slopes near villages on the islands are assigned groves.
- **G7. Bridge look is from published dimensions and general knowledge**, as Wikimedia refused automated photo reference requests.
- **G8. Corners are ridden, not cut.** The traced line is followed by a bicycle model with a 5.5 m minimum turning radius,
  which stays 0.15 m from the mapped centreline on average. Out-and-back spurs to waypoints are folded away; an earlier
  bake turned the rider around on the spot at seven of them. Global smoothing was rejected: it shortened the route.
- **G9. Building looks are imagined.** Footprints and positions are real; height is mapped only for some, and facades are types.
- **G10. Nothing stands in the cycle path.** Bridge columns, piers and approach decks are kept clear of it, using the route itself
  as the constraint, and where the path really passes beneath a deck it is lowered to fit. A test walks all 74 km looking for obstacles.
  The exact column positions near the approaches are *guesses*: the map does not record them all.
- **G11. The expressway is solved as one network.** Its pieces share end points and are pinned to the bridge decks, so it arrives level with every bridge; solved one by one, some missed by up to 30 m.
  Slopes stay below 7 % (6 % is the aim; the limit is ours, not a published figure). Hillsides are cut back to it, and tunnel mouths have portals.
- **G12. The expressway always goes over the cycle path.** The map tags nearly every crossing as a bridge and shows none with the path on top, so 5.2 m is kept there. Where the two run side by side, the
  carriageway moves over to leave 7.4 m between centres. Both figures are ours.
- **G13. Every bridge entrance is tested, both ends and both directions** (owner's report: roads that dropped or came out of nowhere at Kurushima and Tatara).
- **G14. Ships keep to lanes computed over mapped water.** `tools/geo/lanes.py` finds them between waypoints. Which channels they use is a guess at the main fairways, not a chart. Shipyards stand on flat shore near yards
  named in Overture places; their cranes and hulls are generic.
- **G15. Buildings give way to the road.** Mapped outlines are simplified to rectangles and a few reached over it. Those are moved back, and made smaller only if that is not enough (`src/core/plots.ts`).
- **G16. Buildings on a slope stand on a footing** (owner's report: partly floating buildings; four in ten near the ride had a corner in the air). A concrete base reaches below the lowest corner, as retaining walls do there. The floor is
  raised by at most 2.4 m to keep the uphill side from being buried by more than about a metre. Temples, castles, the pagoda and the station have one too. How each plot is really levelled is not mapped: the footings are a guess.
- **G17. A road beside the cycle path is moved over until both fit** (owner's report: odd road geometry on Ōmishima). The map puts their centres about 4.5 m apart; at the widths we draw they overlapped for some 3 km. They now keep
  a 0.5 m verge. Widths and verge are ours, not mapped. Roads that cross the path run on beneath it instead of stopping short, and short pieces between junctions are kept (`tools/geo/roads.py`, which can renew the road layer alone).
- **G18. Side roads within about 30 m of the route have a level bed** (owner's report: the road was smushed into the hillside). They used to lie on the slope and lean with it. Heights are eased along each road; one right beside the cycle path
  shares its level, and at a junction the wider road sets it. How the real slopes are cut is a guess.
- **G19. A viaduct goes on until it is clear of what it crosses** (`long_spans` in `tools/geo/underpass.py`). South of Ōmishima Bridge's approach its embankment lay across the main road. Roads run on beneath viaducts, and columns slide clear of them.

## Rendering
- **R1. three.js WebGLRenderer, WebGL 2.** Widest reach for a static site; no WebGPU-only features.
- **R2. The sky is computed.** Scattering tables for the real sun path at 34 N in early April (cherry blossom); clouds are
  raymarched a slice per frame into a dome map; the same sky lights the haze, the sea and the scene.
- **R3. The sea mirrors the real islands** by marching the height map. Clouds reflect through a calmer normal than the sun
  glints do, because sharp reflections through choppy water turned to white speckle.
- **R4. Four quality tiers plus dynamic resolution.** The first guess comes from the graphics card name; the player can override it.
- **R5. Trees: mesh, light mesh, then Blender-baked impostors.** Placement follows land cover, and is the same for everyone.
- **R6. Grass grows in, it does not appear.** Tiles are built ahead of the rider, a little each frame, and blades rise from the ground
  with distance. Frame times are smoothed before they drive the ride, which removed most of the visible jerk.
- **R7. The rider has a shadow map of their own.** The sun's map spans up to 180 m: its pixels are wider than a tyre, and its bias moved
  shadows some 20 cm, so bikes seemed to hover. The rider's holds only the bike and rider, at 2.5 mm a pixel, and its edge softens with
  distance as the sun's disc makes it. A soft patch under each wheel does the same job in dull light. Riders you meet have the patch and the coarse shadow.
- **R8. The great bridges have a second, far shadow map** (owner's report: columns under Innoshima Bridge popped in one at a time). It was their shade that changed at the edge of the near map. The far one reaches 420 m, holds
  the bridges alone and is redrawn only every 60 m or when the sun moves.
- **R9. Large walls are dressed in the shader:** boards, corrugated sheet, tiles, stains and high windows, so that no wall is bare and nothing is downloaded for it.
- **R10. Road strips shorten in bends,** down to a third of a metre, so that lines stay round.
- **R11. A ground tile stays as long as anything beneath it is drawn** (owner's report: flashes of colour every few seconds). Tiles not drawn for 900 frames were thrown away, their finer tiles' parents among them; then
  a coarse tile covered the road for a frame or two until they were rebuilt. A test rides for a minute and allows no step back.
- **R12. Trees blend from one model to the next, and none is ever left out for want of room** (owner's report: trees that changed or moved after they were drawn). Both models are drawn over a stretch of the ride and share the
  pixels between them, shadows too. Distant trees used to overflow their list (122 000 for 79 000 places on High), and which ones were missing changed at every refill. Lists now hold the thickest wood possible, and beyond 60 % of the reach the woods
  thin out by each tree's own size. Ultra draws up to about twice as many distant trees as before. The light bamboo has its stalks where the full one has them.
- **R13. The rider's eye goes round the neck** as they look about (owner's report: a view into the hollow shirt). Turning the view alone left the eye above the open collar. A test looks in every direction on every bike and
  allows no cloth seen from within.
- **R14. The path changes width smoothly,** over 48 m where it joins or leaves a shared road. It used to change in steps, which put kinks in the blue line.
- **R15. A shared road looks like a road** (owner's report: it looked like the cycle path throughout). It was drawn 6 m wide with blue borders, which read as a wide path. It is now 7 m: two 2.75 m lanes and 0.75 m either side, figures from Japan's
  Road Structure Ordinance for minor two-lane roads; the real width at each place is not in the map data. It has edge lines, a concrete gutter, wheel wear, and the blue line in the margin, where Hiroshima Prefecture paints it. The cycle path stays 3 m.
- **R16. Junctions are drawn as junctions** (owner's report: they looked off). Gutter, edge line and blue line used to run straight across every side road. `src/core/junctions.ts` finds the openings from the mapped roads; there the edge stops, the blue
  line is broken, corners are rounded and larger side roads get a stop line. Where side roads meet each other, lines and verges stop too. No guard rail or pole stands in an opening. Radii and stop lines are ours, not mapped.

## Assets
- **A1. Every model is generated by Blender scripts** in `tools/blender`, so it can be reviewed, rebuilt and changed in a PR.
- **A2. meshopt compression**, about 14.7 to 3.5 MB. Bikes and riders keep float positions so that their pivots stay exact.
- **A3. The optimiser must keep unused attributes** (`keepAttributes`): leaves get their texture at runtime, and pruning
  their coordinates made every nearby tree bare.
- **A4. Fonts are subset** to the characters used. A test fails when new Japanese text needs a glyph.
- **A5. Riders are built from the MakeHuman base mesh (CC0).** Only its data is used, none of its AGPL code. Owner's guidance: riders should
  look like those in a big-budget game, not like crash-test dummies. Each body is posed on its own bicycle, dressed with a cloth
  simulation in that pose, and given a painted face. At runtime the legs follow the pedals, and the chest, head and hair move a little.
- **A6. A mamachari carries a child seat** (owner's guidance), along with a big front basket, step-through frame, dress guard, ring lock and double stand.
- **A7. The kids' bike and its rider's outfit are pink** (owner's guidance, given twice: the bike too, not only the clothes): frame, flag, helmet, shirt, shorts and rucksack.
- **A8. Heading and bold faces carry fewer characters than the regular one.** Long texts are only ever set in regular. That is how two
  languages fit in the same font budget; `tools/font-text.mjs` says which text is which, for both the subsetter and the test.
- **A9. Tyres end where the road begins.** A bike's `R` is its rolling radius: axle height and the outside of the tyre. Tyres used to reach
  10 to 19 mm further and looked flat. Road bumps move the rider, not the wheels, and side roads dip under the cycle path. Tests check it.
- **A10. Files from `public/` are requested by content hash** (`?v=`). Pages lets browsers reuse files for ten minutes, and after an update
  one showed the new pink rider on the old orange bike.
- **A11. The game is under the MIT License; map data and fonts are not** (owner's choice). `public/data` stays under its sources' terms (ODbL,
  Copernicus, CC BY 4.0) and the typefaces under the OFL. `public/THIRD-PARTY-NOTICES.txt` carries every licence text and ships with the site,
  because the build strips the libraries' own notices. A test compares it with the installed packages, so an upgrade can't leave it stale.
  The Copernicus sentences are quoted word for word from the licence that comes with the elevation tiles; don't reword them.
- **A12. Street furniture comes from Blender** (`tools/blender/street.py`): rails, guard rails, drinks machines, benches, signs, mirrors, lanterns, racks, cats, birds, columns, portals. Machines and temples face the road;
  a bench with the sea behind it faces the sea. Where each stands is invented, and tests keep them off every road. The models' share of the size budget went from 4200 to
  4500 kB for them; the limit for the whole site stayed at 12 000 kB.
- **A13. Clothes are smooth and a little loose** (owner's guidance). The cloth simulation's creases are ironed out, and the crumpled texture is gone; only a fine weave is left.
- **A14. Stands are folded while riding** (owner's guidance). A test measures every bike.
- **A15. Whatever is derived from the map keeps the map's terms, wherever it is stored.** The ships' lanes and yards (`src/core/sealanes.json`) are built into the script, not kept in
  `public/data`, so the notices, the README and the file itself name them. A test fails if the game imports a library that the notices don't carry.
- **A16. Three people share the bicycles** (owner's guidance on who rides what, see CLAUDE.md). `tools/blender/rider.py` describes each once and fits them to every bicycle they use; each face is painted once
  (`face_blond`, `face_dark`, `face_girl`). Everybody wears a helmet, and a test checks it. The sunglasses and spectacles went, because they hid the eyes. The earlier riders, among them the grandfather and the mother, are gone.
- **A17. A child rides along on the mamachari and the cargo bike** (owner's guidance): a model of her own, `passenger_*`, sitting on fit points baked into the bicycle. She holds on, breathes, rocks with the road and looks about. The mamachari's
  seat grew a fifth wider for her. She keeps her pink clothes; the harness replaces the rucksack.
- **A18. The cargo bike is the long Dutch kind with a foam box in front** (`tools/blender/cargo.py`), without any maker's name or lettering (owner's guidance). Wheels of 26 and 20 inches and a weight of about 51 kg are published for bicycles of this
  kind; wheelbase, box, tube runs, power and drag are *estimates*. Its front wheel turns on its own axis (`fork`), apart from the bars.
- **A19. The models' share of the size budget went from 4500 to 5600 kB** for the fifth bicycle, its rider and the two passengers. The limit for the whole site stayed at 12 000 kB. About 780 kB of it is fetched only by those who find the cargo bike.
- **A20. Nothing worn or grown passes through anything else** (owner's report: the child's hair came through the back of the mamachari's seat). She sat 6 cm deep in the backrest; the seat is now deeper and stands further back, clear of the
  rider's heels, and `seated()` in `rider.py` fits her clothes, hair and harness to its surface. Long hair is cut, lock by lock, where it would meet cloth or bag with the head turned either way, and its tips drag behind the head (`DRAG`, the same number in
  `rider.py` and `src/render/rider.ts`). It still reaches the shoulders, so at the far end of a turn a few tips may graze the cloth by millimetres. Hair ends above the collar and starts under the helmet's rim, socks end inside the shoe, hands rest on the
  shorts, and the inside of a loose sleeve is drawn. `tests/assets/rider.test.ts` measures it on moving riders.

## Gameplay
- **P1. Relax mode is the default.** The bike holds an easy pace; pedalling and steering are optional.
- **P2. Help, never punishment.** Nobody stalls uphill, runs away downhill or leaves the path.
- **P3. The e-bike follows Japan's assist rule**: 2:1 up to 10 km/h, fading to nothing at 24 km/h.
- **P4. True scale, optional pace.** The full ride takes hours. A pace setting (1x, 2x, 4x) and free choice of starting
  point stand in for shortening the map.
- **P5. The clock runs faster than life** (6x) so that a sitting sees the light change. It can be made to stand still.
- **P6. Saves live in `localStorage`**, versioned, validated on load, one ride per direction. If storage is blocked the game
  still runs and says that the place can't be saved.
- **P7. The title and bicycle screens have music** (owner's guidance: ambient, Japanese-inspired, very relaxing). A koto, a shakuhachi and
  soft held fifths at fifty beats a minute, in the yō scale and now and then the in scale, over waves, birds and a wind bell. It is
  composed and synthesised as it plays, like all the other sound, so there is nothing to download or license.
- **P8. Music waits for the first touch**, because browsers do not allow sound before one. The title says *Play music* until then.
- **P9. English and Japanese throughout** (owner's guidance), switched on the title screen or in the settings. A first visit follows the
  browser's language. All words live in `src/core/i18n.ts`, where a missing translation does not compile. The Japanese was written
  without a native speaker's review. Landmark notes in Japanese live there too; the English ones come with the map data.
- **P10. The planner shows which way you ride** (owner's guidance): named start and finish, arrows moving along the ride, a marker pointing
  the right way, and the direction in words. The part of the route you skip is greyed.
  The arrows must drift towards the finish as well as point at it, in both directions; a unit test checks this.
- **P11. The yellow line on the hill profile can be dragged** to go forward or back along the ride (owner's request). Dragging only previews the
  place; the rider moves on letting go, behind the loading screen, so no scenery pops in. Only the line itself is a handle, so a stray tap on the
  hills never moves anyone; Esc calls a drag off. Skipped distance is not counted as ridden, skipped places are not stamped and the clock
  does not jump. The line stops 60 m short of the finish, so arriving is always ridden. The arrival text claims every bridge only if
  about the whole distance was ridden.
- **P12. Relax mode overtakes on the right** (owner's guidance: never ride through others). Japan rides on the left. The rider pulls out, passes with at least 0.8 m, drifts back, and waits behind if somebody is coming.
  The other riders follow the same rules (`src/core/traffic.ts`).
- **P12a. Passing is brief** (owner's guidance: pop over to pass and right back, don't linger in the oncoming lane). The rider pulls out about 2 s before drawing level, pedals a little harder, and is steered
  all the way back once 0.4 m clear. At normal pace that is 3 to 6 s on the right per rider. The unit tests now run the game's own relax-mode step (`relax`), so they measure what the player sees.
- **P13. One way to continue** (owner's guidance: two buttons were awkward). The title offers the latest ride. The ride kept for the other direction is a starting point in the planner.
- **P14. Saves survive updates** (owner's guidance). A save carries a version and the length of the route. Upgrades run one version at a time; the save as it was before is kept under `save.backup`; renamed
  places keep their stamps; a place on the route is scaled if the route's length changes. To change the format: raise `SAVE_VERSION`, add a step to `UPGRADES` and a fixture to `tests/fixtures/saves`.
- **P15. A ride is only saved from the ride** (riding, resting behind the menu, taking a photo, arrived). The view of Tatara Bridge (16:54) and the shore (9:12) have a light of their own; it used to be saved as the ride's
  time of day when the tab was closed there. Leaving a ride saves it once, on the way out, and nothing on those screens touches it afterwards. An hour already overwritten in an old save can't be recovered.
- **P16. The bicycle on show rides along the shore** (owner's report: the wheels turned while it stood still). It starts on Ōmishima and rides as relax mode does, so wheels, pedals and road agree, and it keeps going when
  another bicycle is chosen. Beside railings the camera swings in behind it and stays on the path, so that no rail comes between. Nothing of this ride is saved or stamped.
- **P17. The cargo bike is hidden** (owner's guidance). Holding either Shift key on the bicycle screen adds it to the choices; it stays there once chosen, and a saved ride on it continues like any other. It is loaded only when revealed or needed,
  other riders never use it, and neither the README nor the page's description mentions it. Without a keyboard there is no way to reveal it.

- **P18. The title and the pause screen are one menu** (owner's guidance: the distinction was confusing). It opens with the game and with Esc or *Menu* on the way, always the same, and lies over the ride where it stands. The view of Tatara Bridge
  is its background only when there is no ride to go on with. Its music plays on the way too, and the sea and clouds keep moving while the rider rests. *Save and finish for today* went: the place is always saved, so the tab can simply be closed.
- **P19. The bicycle can be changed along the way** (owner's guidance). *Ride on* continues the same ride, with its distance, time and weather; another bicycle sets off from rest. *Back* leaves everything as it was.
- **P20. There is one bicycle screen, and it always shows the bicycle riding along the shore** (owner's guidance: two ways to it were awkward, and the riding view of P16 is the nice one). The menu has one entry, *Change bike or new ride*. Along the way
  the screen offers both *Ride on* and *New ride*; without a ride to go on with, *Plan the ride*. Showing the bicycles at rest where the ride stood, as P19 first did, was dropped. The price is a short loading screen on the way to the shore and
  back. *Back* from the planner keeps the bicycle chosen, and loads nothing.
- **P21. Light traffic on the shared roads** (owner's guidance). Cars drive on the 45 km or so mapped as ordinary road, never on cycle paths or the short links between them. About one a minute from behind and one every 40 s from ahead, fewer at night;
  how busy it is, and speeds of 34 to 41 km/h, are guesses for a quiet island road. Drivers keep left, wait behind a cyclist until the other side is clear, then pass with 1.2 m to spare, and stop for anyone in their way. They join and
  leave by the mapped side roads, well away from the rider. Nothing happens if the player rides at one: it stops, and the bicycle goes no further. Relax mode never overtakes a car.
- **P22. The planner's map shows which parts are shared** with cars and which are cycle path or bridge.

## Testing and hosting
- **T1. Tests run on every PR** (see T8), and again before each deploy. Pages gets the exact files that were tested.
- **T2. The browser tests use a sub-path server** that returns 404 for anything else, as Pages would.
- **T3. View tests check for broken pictures, not beautiful ones.** Pixel comparisons were rejected as brittle across
  graphics drivers. Screenshots are attached to each run for people to look at.
- **T4. Published figures are the oracle** for bridge spans, tower heights and opening years; map coordinates are checked
  with a projection written separately from the bake.
- **T5. Not covered automatically**: real graphics cards, Safari and Firefox, and frame rate on phones. CI renders in software.
- **T6. The Pages package has its own job and a name per attempt, and the deploy retries once.** The first deploy failed because
  GitHub's file listing lagged behind the upload, and re-running it failed because two packages then shared a name.
- **T7. Browser tests of behaviour draw one frame in eight,** at a third of the size. The ride still runs every frame. View tests settle without drawing and then draw whole frames at full scale.
- **T8. Checks run once per change.** A pull request used to run everything twice, for the push and for the pull request. Branches without one are tested on demand (**Run workflow**). The deploy still tests `main` in full.
- **T9. The game lives at shimanami-kaido.pkling.ca** (owner's guidance), still on GitHub Pages. The domain is a Pages setting plus a DNS record; no `CNAME` file, which Pages ignores when a workflow deploys. The browser tests keep
  their sub-path server (T2): what works there also works at the root of a domain, and forks still need it. Browsers keep saves per address, so rides saved at the old address do not
  carry over. The owner accepted that for this one move; saves still survive every update (P14).
- **T10. The test of the rider's view (R13) runs at fixed moments.** Riders start at a random point of their breathing, so about one run in twenty met a rare pose, and one stopped a deploy. What it had seen was not a hollow but the inside of
  the child's loose cuff, a few millimetres of it from over a metre away. The child's sleeves, and thin edges closed within 1 cm (the lip of the helmet), are now allowed; the rider's own clothes are held to the same rule as before.
