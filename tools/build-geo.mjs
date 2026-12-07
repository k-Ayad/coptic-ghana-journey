/**
 * Generates src/app/core/geo/ghana-geo.generated.ts from Natural Earth data
 * (world-atlas 1:10m countries + sane-topojson 1:50m lakes/rivers).
 *
 * Run:  npm run geo
 *
 * The projection constants here MUST match src/app/core/geo/projection.ts.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { feature, mesh } from 'topojson-client';

const require = createRequire(import.meta.url);
const countriesTopo = JSON.parse(readFileSync(require.resolve('world-atlas/countries-10m.json'), 'utf8'));
const africaTopo = JSON.parse(
  readFileSync(require.resolve('sane-topojson/dist/africa_50m.json'), 'utf8')
);

// ---- Projection (keep in sync with projection.ts) -------------------------
const LON_MIN = -3.75;
const LON_MAX = 1.65;
const LAT_MIN = 4.25;
const LAT_MAX = 11.65;
const K = 1500; // world px per degree of latitude
const COS = Math.cos((8 * Math.PI) / 180); // Ghana's mid-latitude

const px = (lon) => +(((lon - LON_MIN) * K * COS).toFixed(1));
const py = (lat) => +(((LAT_MAX - lat) * K).toFixed(1));
const WIDTH = px(LON_MAX);
const HEIGHT = py(LAT_MIN);

// ---- Helpers ---------------------------------------------------------------
const polygonsOf = (geom) =>
  geom.type === 'Polygon' ? [geom.coordinates] : geom.type === 'MultiPolygon' ? geom.coordinates : [];

const ringToPath = (ring) =>
  'M' + ring.map(([lon, lat]) => `${px(lon)} ${py(lat)}`).join('L') + 'Z';

const geomToPath = (geom) => polygonsOf(geom).flatMap((poly) => poly.map(ringToPath)).join('');

/** Sutherland–Hodgman clip of a lon/lat ring to the (padded) world rectangle. */
const PAD = 0.4;
const CLIP = [LON_MIN - PAD, LAT_MIN - PAD, LON_MAX + PAD, LAT_MAX + PAD];
const clipRing = (ring) => {
  const edges = [
    (p) => p[0] >= CLIP[0], (p) => p[0] <= CLIP[2], (p) => p[1] >= CLIP[1], (p) => p[1] <= CLIP[3],
  ];
  const cut = [
    (a, b) => lerpAt(a, b, 0, CLIP[0]), (a, b) => lerpAt(a, b, 0, CLIP[2]),
    (a, b) => lerpAt(a, b, 1, CLIP[1]), (a, b) => lerpAt(a, b, 1, CLIP[3]),
  ];
  let out = ring;
  for (let e = 0; e < 4 && out.length; e++) {
    const inp = out; out = [];
    for (let i = 0; i < inp.length; i++) {
      const cur = inp[i], prev = inp[(i + inp.length - 1) % inp.length];
      const cin = edges[e](cur), pin = edges[e](prev);
      if (cin) { if (!pin) out.push(cut[e](prev, cur)); out.push(cur); }
      else if (pin) out.push(cut[e](prev, cur));
    }
  }
  return out;
};
function lerpAt(a, b, axis, v) {
  const t = (v - a[axis]) / (b[axis] - a[axis]);
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
}
const clippedPath = (geom) =>
  polygonsOf(geom).flatMap((poly) => poly.map(clipRing).filter((r) => r.length > 2).map(ringToPath)).join('');

const lineToPath = (line) => 'M' + line.map(([lon, lat]) => `${px(lon)} ${py(lat)}`).join('L');

/** Flat [x0,y0,x1,y1,...] rings for fast point-in-polygon at runtime. */
const geomToRings = (geom) =>
  polygonsOf(geom).flatMap((poly) => poly.map((ring) => ring.flatMap(([lon, lat]) => [px(lon), py(lat)])));

const bboxOf = (geom) => {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  JSON.stringify(geom.coordinates).replace(/\[(-?[\d.e-]+),(-?[\d.e-]+)\]/g, (_, x, y) => {
    x0 = Math.min(x0, +x); x1 = Math.max(x1, +x); y0 = Math.min(y0, +y); y1 = Math.max(y1, +y);
  });
  return [x0, y0, x1, y1];
};
const intersectsWorld = ([x0, y0, x1, y1]) =>
  x1 > LON_MIN - 1 && x0 < LON_MAX + 1 && y1 > LAT_MIN - 1 && y0 < LAT_MAX + 1;

// ---- Countries -------------------------------------------------------------
const countries = feature(countriesTopo, countriesTopo.objects.countries).features;
const ghana = countries.find((f) => f.properties.name === 'Ghana');
const NEIGHBOUR_NAMES = ["Côte d'Ivoire", 'Burkina Faso', 'Togo', 'Benin', 'Mali', 'Niger'];
const neighbours = countries
  .filter((f) => NEIGHBOUR_NAMES.includes(f.properties.name))
  .map((f) => ({ name: f.properties.name, d: clippedPath(f.geometry) }))
  .filter((n) => n.d.length > 0);

// Land borders only (arcs Ghana shares with a neighbour) — the coast is not a border.
const ghanaGeom = countriesTopo.objects.countries.geometries.find((g) => g.properties.name === 'Ghana');
const landBorder = mesh(countriesTopo, countriesTopo.objects.countries, (a, b) => a !== b && (a === ghanaGeom || b === ghanaGeom));
const landBorderPath = landBorder.coordinates.map(lineToPath).join('');

// ---- Lakes & rivers (1:50m) -----------------------------------------------
const lakes = feature(africaTopo, africaTopo.objects.lakes).features.filter(
  (f) => f.geometry && intersectsWorld(bboxOf(f.geometry))
);
const lakeVolta = lakes.find((f) => {
  const [x0, y0, x1, y1] = bboxOf(f.geometry);
  return x0 > -2 && x1 < 0.5 && y0 > 6 && y1 < 9.5;
});
if (!lakeVolta) throw new Error('Lake Volta not found');

const rivers = feature(africaTopo, africaTopo.objects.rivers)
  .features.filter((f) => f.geometry?.type === 'LineString' && intersectsWorld(bboxOf(f.geometry)))
  .map((f) => lineToPath(f.geometry.coordinates));

// ---- Emit ------------------------------------------------------------------
const out = `/* AUTO-GENERATED by tools/build-geo.mjs — do not edit by hand.
 * Source: Natural Earth (public domain) via world-atlas & sane-topojson.
 */
export const WORLD_WIDTH = ${WIDTH};
export const WORLD_HEIGHT = ${HEIGHT};

export const GHANA_PATH = ${JSON.stringify(geomToPath(ghana.geometry))};
export const GHANA_RINGS: number[][] = ${JSON.stringify(geomToRings(ghana.geometry))};

export const GHANA_LAND_BORDER_PATH = ${JSON.stringify(landBorderPath)};

export const LAKE_VOLTA_PATH = ${JSON.stringify(geomToPath(lakeVolta.geometry))};
export const LAKE_VOLTA_RINGS: number[][] = ${JSON.stringify(geomToRings(lakeVolta.geometry))};

export const RIVER_PATHS: string[] = ${JSON.stringify(rivers)};

export const NEIGHBOURS: { name: string; d: string }[] = ${JSON.stringify(neighbours)};
`;

writeFileSync(new URL('../src/app/core/geo/ghana-geo.generated.ts', import.meta.url), out);
console.log(
  `World ${WIDTH}x${HEIGHT}, Ghana rings ${geomToRings(ghana.geometry).length}, ` +
    `neighbours ${neighbours.length}, rivers ${rivers.length}, ${(out.length / 1024).toFixed(0)} KB`
);
