/**
 * Lat/lon → world pixels. Simple equirectangular projection centred on
 * Ghana's mid-latitude: accurate enough for a country this size, and cheap.
 *
 * Keep these constants in sync with tools/build-geo.mjs.
 */
export const LON_MIN = -3.75;
export const LAT_MAX = 11.65;
/** World pixels per degree of latitude. */
export const PX_PER_DEGREE = 1500;
const COS_MID_LAT = Math.cos((8 * Math.PI) / 180);

export interface LatLon {
  lat: number;
  lon: number;
}

export interface Point {
  x: number;
  y: number;
}

export function project({ lat, lon }: LatLon): Point {
  return {
    x: (lon - LON_MIN) * PX_PER_DEGREE * COS_MID_LAT,
    y: (LAT_MAX - lat) * PX_PER_DEGREE,
  };
}

/** Roughly 111 km per degree → world px per km. */
export const PX_PER_KM = PX_PER_DEGREE / 111;
