# Shimanami Kaidō

**[▶ Play it in your browser](https://shimanami-kaido.pkling.ca/)**

[![Deploy to GitHub Pages](https://github.com/pkling/ShimanamiKaido/actions/workflows/deploy.yml/badge.svg?branch=main)](https://github.com/pkling/ShimanamiKaido/actions/workflows/deploy.yml)

A calm bicycle ride across the Seto Inland Sea, at true scale, in the browser. Seventy-four kilometres from the
Mukaishima ferry pier to Imabari Station, over every bridge between, in either direction.

- **Four bicycles**: cross bike, e-bike, mamachari and kids' mountain bike, each with its own gearing, weight and pace. Change bicycle anywhere along the way.
- **Real geography**: terrain, coastlines, roads, 60,000 building footprints and nine bridges from open map data.
- **Cycle paths and real roads**: about 27 km of cycle path and bridges, and 47 km of island road shared with a little unhurried traffic, as on the real route.
- **Your place is kept** in the browser: one ride for each direction, plus a stamp book of 26 places.
- **English and Japanese**, switched in the menu.
- **Quiet music** in Japanese scales in the menu and on the bicycle screen, composed as it plays. Browsers hold sound back until your first click or tap.
- No timers, scores or ways to fail. Leave it on *Relax* and the bike rides itself while you look around.

## Controls
| | Keyboard | Touch |
|---|---|---|
| Relax (ride by itself) on or off | Space | Relax |
| Pedal, brake | W / S or ↑ / ↓ | Pedal, Brake |
| Steer | A / D or ← / → | drag the lower half |
| Look around | drag | drag the upper half |
| View, bell, photo, map | C, B, P, M | buttons |
| Move along the ride | drag the yellow line on the hill profile, or Tab to it, then ← / → and Enter | drag the yellow line |
| Hide the display, menu (rest, change bicycle, settings) | H, Esc | Menu |

## Run it
```sh
npm ci
npm run dev        # develop
npm run build      # static site in dist/
```

## Tests
| Command | Checks |
|---|---|
| `npm run lint`, `npm run typecheck` | code |
| `npm run test:unit` | physics, overtaking, saves and upgrades from every earlier version, bridge shadows, formatting, quality tiers, both languages, the music's scales and tuning |
| `npm run test:data` | route, bridges against published figures, landmarks, terrain; rides all 74 km with every bike in both directions; every bridge entrance; ships at sea; nothing stands in the path |
| `npm run test:assets` | glTF validity, rigs, riders' reach to pedals and grips, folded stands, triangle budgets, bridge lengths, Japanese glyph coverage |
| `npm run test:budget` | download size of the built site |
| `npm run test:e2e` | the built game in Chromium, served under a sub-path like GitHub Pages: every bike and direction, overtaking, resume, updates from old saves, settings, languages, planner, music, phone layout, 13 views |

Every pull request runs all of it, and so does every deploy. For a branch without a pull request, start the CI workflow by hand. The view tests can only tell that a picture is *broken*; the
pictures are attached to each run (`views-and-report-*`) so that a person can judge how it looks.

## Hosting
The game is a static site on GitHub Pages, at <https://shimanami-kaido.pkling.ca/>. There is no server: everything
is a file in `dist/`, and paths are relative, so the same build works at any address.

Every push to `main`, including a merged pull request, deploys automatically
([`deploy.yml`](.github/workflows/deploy.yml)):

1. **Test**: the full set of checks above ([`ci.yml`](.github/workflows/ci.yml)). If any fails, nothing is deployed.
2. **Package**: the very build that was tested, not a second one.
3. **Deploy** to GitHub Pages, with one retry.
4. **Smoke test**: a browser rides the live site. A failure here marks the run as failed, but the new version stays up.

Pull requests and other branches are tested but not deployed. To deploy again without a new commit, use **Run workflow** on
the [deploy workflow's page](https://github.com/pkling/ShimanamiKaido/actions/workflows/deploy.yml), with `main` selected.

The address is set in two places outside this repository: **Settings → Pages → Custom domain**, and a `CNAME` record from
`shimanami-kaido` to `pkling.github.io` in the DNS of `pkling.ca`. GitHub then redirects the old address,
`https://pkling.github.io/ShimanamiKaido/`. Deploying from a workflow, Pages ignores a `CNAME` file, so there is none.

To host a fork, set **Settings → Pages → Source: GitHub Actions** once. It is then served at
`https://<owner>.github.io/<repository>/`.

## Rebuilding the world and models
The results are committed, so this is only needed when changing them. Do not edit `public/data` or `public/models` by hand.

Python packages: `numpy scipy shapely pyproj rasterio pyarrow networkx pillow fonttools brotli bpy` (Blender as a module).
Set `SHIMANAMI_RAW` to a folder for source downloads.

1. Copernicus GLO-30 tiles N33/N34 E132/E133 from the `copernicus-dem-30m` S3 bucket, saved as `dem_n33w.tif`, `dem_n34w.tif`,
   `dem_n33.tif`, `dem_n34.tif` (`w` = E132), and the ESA WorldCover 2021 v200 tile from `esa-worldcover`, saved as `wc.tif`.
2. `tools/geo/fetch_overture.py <theme> <type> <out.parquet>` for each Overture type used.
3. In `tools/geo`: `route.py`, then `bake_terrain.py`, then `bake_vector.py`. The output is byte-for-byte reproducible.
   `motorways.py` and `lanes.py` can also be run alone: the first replaces only the expressway in `scenery.bin`, the second writes
   `src/core/sealanes.json` from the baked data. Run `lanes.py` after any change to the terrain or the route.
4. `tools/blender/{bridges,bikes,rider,foliage_tex,plants,props,street}.py` write to `build/models`; `npm run models` compresses them.
   `rider.py` needs a checkout of [makehuman](https://github.com/makehumancommunity/makehuman) at `$MAKEHUMAN` and of
   [mpfb2](https://github.com/makehumancommunity/mpfb2) at `$MPFB` (by default side by side in `~/makehumancommunity`), and the bikes
   built first. Then `python tools/blender/rider.py cross ebike mamachari kids cargo +mamachari +cargo` (`+` is the child who rides along); `FAST=1` skips the cloth simulation.
   `tools/geo/underpass.py` (underpasses and bridge joints) has already been applied to `route.bin`: run it only after a fresh `route.py`.
5. `tools/make-fonts.py` after adding Japanese text (a test tells you when a character is missing).

`node tools/shoot.mjs out tatara:s=35900,hour=9.5` takes screenshots from a running `npm run preview`.

## Guidance and decisions
[CLAUDE.md](CLAUDE.md) holds the project's guidance; [docs/DECISIONS.md](docs/DECISIONS.md) records what was decided and why.

## Credits
- Elevation (Copernicus DEM GLO-30, modified): produced using Copernicus WorldDEM-30 © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018 provided under COPERNICUS by the European Union and ESA; all rights reserved. The organisations in charge of the Copernicus programme by law or by delegation do not incur any liability for any use of the Copernicus WorldDEM-30.
- Roads, coast, buildings, places: © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright) via [Overture Maps Foundation](https://overturemaps.org). The baked files in `public/data`, and `src/core/sealanes.json`, are derived from it and available under the same licence, the [ODbL](https://opendatacommons.org/licenses/odbl/1-0/).
- Land cover: © ESA WorldCover project 2021 / Contains modified Copernicus Sentinel data (2021) processed by ESA WorldCover consortium ([CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)), modified.
- Riders' bodies: shaped from the MakeHuman base mesh and targets (CC0).
- Typefaces: Shippori Mincho and Zen Kaku Gothic New (SIL OFL 1.1).
- Code: three.js and the meshoptimizer decoder (MIT).

This is a game, not a navigation aid.

## Licence
The code and models are under the [MIT License](LICENSE). The files in `public/data` and `public/fonts`, and `src/core/sealanes.json`, are not: they keep the terms of
their sources. Those terms, and the full licence texts, are in [`public/THIRD-PARTY-NOTICES.txt`](public/THIRD-PARTY-NOTICES.txt), which is
published with the game and linked from *About the map*.
