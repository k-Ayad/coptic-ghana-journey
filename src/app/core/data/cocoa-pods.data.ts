/**
 * 12 cocoa pods, one per city (docs/GAME_DESIGN_SPEC.md §9.4). World px, 90–150 px from the city,
 * walkable, ≥ 120 px from every church and the start point.
 * GENERATED once by tools/gen-pods.ts and committed as literals — edit by re-running the script.
 * Pod N reveals "Did you know?" fact N (ghana-facts.data.ts).
 */
export interface CocoaPod {
  id: string;
  city: string;
  x: number;
  y: number;
}

export const COCOA_PODS: readonly CocoaPod[] = [
  { id: 'pod-1', city: 'Accra', x: 5327, y: 8940 },
  { id: 'pod-2', city: 'Tema', x: 5454, y: 9033 },
  { id: 'pod-3', city: 'Kumasi', x: 3117, y: 7555 },
  { id: 'pod-4', city: 'Tamale', x: 4411, y: 3304 },
  { id: 'pod-5', city: 'Sekondi-Takoradi', x: 2989, y: 9949 },
  { id: 'pod-6', city: 'Cape Coast', x: 3793, y: 9735 },
  { id: 'pod-7', city: 'Koforidua', x: 5186, y: 8242 },
  { id: 'pod-8', city: 'Ho', x: 6321, y: 7652 },
  { id: 'pod-9', city: 'Sunyani', x: 2063, y: 6411 },
  { id: 'pod-10', city: 'Techiman', x: 2601, y: 6084 },
  { id: 'pod-11', city: 'Bolgatanga', x: 4407, y: 1314 },
  { id: 'pod-12', city: 'Wa', x: 1759, y: 2283 },
];
