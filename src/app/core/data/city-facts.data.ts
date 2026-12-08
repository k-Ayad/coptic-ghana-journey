import { GHANA_FACTS } from './ghana-facts.data';

/** What a tap on a city or the lake shows (docs/GAME_DESIGN_SPEC.md §9.3). Keyed by name. */
export interface PlaceInfo {
  name: string;
  region: string;
  fact?: string;
  /** ★ unconfirmed — listed in docs/CONTENT-TODO.md. */
  confirm?: boolean;
}

const factNote = (id: string): string => GHANA_FACTS.find((f) => f.id === id)?.note ?? '';

export const CITY_FACTS: readonly PlaceInfo[] = [
  { name: 'Accra', region: 'Greater Accra', fact: 'The capital of Ghana.' },
  { name: 'Tema', region: 'Greater Accra', fact: 'A port city. The prime meridian (0° longitude) runs right through it.' },
  { name: 'Kumasi', region: 'Ashanti', fact: factNote('kumasi'), confirm: true }, // ★ (§4.1 #10)
  { name: 'Tamale', region: 'Northern', fact: 'The biggest city in the north.', confirm: true }, // ★
  { name: 'Sekondi-Takoradi', region: 'Western' },
  { name: 'Cape Coast', region: 'Central', fact: 'A historic coastal town with a famous castle.', confirm: true }, // ★
  { name: 'Koforidua', region: 'Eastern' },
  { name: 'Ho', region: 'Volta' },
  { name: 'Sunyani', region: 'Bono' },
  { name: 'Techiman', region: 'Bono East' },
  { name: 'Bolgatanga', region: 'Upper East' },
  { name: 'Wa', region: 'Upper West' },
  { name: 'Lake Volta', region: 'Volta and others', fact: factNote('lake-volta') },
];
