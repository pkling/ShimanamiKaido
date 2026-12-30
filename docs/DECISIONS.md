# Decision log

Newest at the bottom of each section. Status is *accepted* unless noted.

## Geography
- **G1. Real data, baked offline.** Terrain: Copernicus GLO-30. Land cover: ESA WorldCover 2021. Coastline, roads,
  buildings, bridges, piers: Overture Maps (OSM-derived). `tools/geo` turns these into compact binaries in `public/data`,
  so the game needs no tile server and works offline on GitHub Pages.
- **G2. True 1:1 scale.** Local transverse Mercator centred on 34.23 N 133.10 E, in metres. Game axes: x = east, y = up, z = south.
- **G3. The route is traced, not drawn.** Dijkstra over real road centrelines, preferring the signed 自転車道, between
  published waypoints (Mukaishima pier to Imabari Station, about 72 km). The ferry from Onomichi is scenery, not ridden.
- **G4. Bridge frames come from the map.** Axis from the OSM carriageways, tower stations from OSM supports where mapped,
  spans from published figures. Deck elevations between anchorages are *estimates* from published navigation clearances.
- **G5. Ground = surface model minus canopy.** GLO-30 includes trees and roofs; a tree-cover-weighted 7.5 m is removed.
- **G6. Citrus groves are partly inferred.** OSM maps few; low, gentle slopes near villages on the islands are assigned groves.
- **G7. Bridge look is from published dimensions and general knowledge**, as Wikimedia refused automated photo reference requests.
