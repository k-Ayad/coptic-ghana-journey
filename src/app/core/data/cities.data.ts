import { LatLon } from '../geo/projection';

/** Reference cities shown on the map (regional capitals and major towns). */
export interface City {
  name: string;
  position: LatLon;
  capital?: boolean;
}

export const CITIES: City[] = [
  { name: 'Accra', position: { lat: 5.6037, lon: -0.187 }, capital: true },
  { name: 'Tema', position: { lat: 5.6698, lon: -0.0166 } },
  { name: 'Kumasi', position: { lat: 6.6885, lon: -1.6244 } },
  { name: 'Tamale', position: { lat: 9.4008, lon: -0.8393 } },
  { name: 'Sekondi-Takoradi', position: { lat: 4.934, lon: -1.7137 } },
  { name: 'Cape Coast', position: { lat: 5.1053, lon: -1.2466 } },
  { name: 'Koforidua', position: { lat: 6.0941, lon: -0.2591 } },
  { name: 'Ho', position: { lat: 6.6008, lon: 0.4713 } },
  { name: 'Sunyani', position: { lat: 7.3349, lon: -2.3123 } },
  { name: 'Techiman', position: { lat: 7.5909, lon: -1.9344 } },
  { name: 'Bolgatanga', position: { lat: 10.7856, lon: -0.8514 } },
  { name: 'Wa', position: { lat: 10.0601, lon: -2.5099 } },
];
