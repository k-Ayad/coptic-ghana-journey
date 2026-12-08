/** Every number and item for Workshop Hero (spec §7.2) lives here. */
export interface Icon {
  /** SVG path data on a 24 × 24 grid, drawn as strokes. */
  d: string[];
  rotate?: number;
}

export interface Workshop {
  id: 'sewing' | 'carpentry' | 'computers' | 'first-aid';
  name: string;
  /** Door and shelf-slot key hints, in the 2 × 2 grid reading order. */
  keys: [string, string];
  icon: Icon;
  finished: { name: string; icon: Icon };
}

export interface Tool {
  id: string;
  name: string;
  shop: number;
  icon: Icon;
}

export const WORKSHOPS: Workshop[] = [
  { id: 'sewing', name: 'Sewing', keys: ['1', 'q'], icon: { d: ['M4 20 20 4', 'M17.5 3l3.5 3.5', 'M4 20c-2-1-2.5-4 .5-4.5s2.5 3 4.5 2'] },
    finished: { name: 'Shirt', icon: { d: ['M8 3 2 6l2.5 4L8 9v12h8V9l3.5 1L22 6l-6-3c-.6 1.6-2.2 2.5-4 2.5S8.6 4.6 8 3z'] } } },
  { id: 'carpentry', name: 'Carpentry', keys: ['2', 'w'], icon: { d: ['M4 4h11v6H4z', 'M9.5 10v11', 'M15 6h4'] },
    finished: { name: 'Chair', icon: { d: ['M7 3h10v8H7z', 'M5 11h14v3H5z', 'M7 14v7', 'M17 14v7'] } } },
  { id: 'computers', name: 'Computers', keys: ['3', 'a'], icon: { d: ['M5 5h14v10H5z', 'M2 19h20'] },
    finished: { name: 'Certificate', icon: { d: ['M4 4h16v12H4z', 'M8 8h8', 'M8 11.5h5', 'M15 16l-1 5 2-1.2 2 1.2-1-5'] } } },
  { id: 'first-aid', name: 'First aid', keys: ['4', 's'], icon: { d: ['M9 3h6v6h6v6h-6v6H9v-6H3V9h6z'] },
    finished: { name: 'First-aid kit', icon: { d: ['M3 8h18v12H3z', 'M9 8V5h6v3', 'M12 11v6', 'M9 14h6'] } } },
];

export const TOOLS: Tool[] = [
  { id: 'needle', name: 'Needle & thread', shop: 0, icon: { d: ['M4 20 20 4', 'M17.5 3l3.5 3.5', 'M4 20c-2-1-2.5-4 .5-4.5s2.5 3 4.5 2'] } },
  { id: 'tape', name: 'Tape measure', shop: 0, icon: { d: ['M12 4a8 8 0 100 16 8 8 0 000-16z', 'M12 9a3 3 0 100 6 3 3 0 000-6z', 'M20 14h3v3h-5'] } },
  { id: 'fabric', name: 'Fabric roll', shop: 0, icon: { d: ['M6 7h13v10H6z', 'M6 7c-2.5 0-2.5 10 0 10', 'M6 7c2.5 0 2.5 10 0 10'] } },
  { id: 'buttons', name: 'Buttons', shop: 0, icon: { d: ['M12 5a7 7 0 100 14 7 7 0 000-14z', 'M10 10h.01M14 10h.01M10 14h.01M14 14h.01'] } },
  { id: 'saw', name: 'Saw', shop: 1, icon: { d: ['M3 6h13l5 4v6H3z', 'M7 16v-2.5M11 16v-2.5M15 16v-2.5', 'M17 10h.01'] } },
  { id: 'hammer', name: 'Hammer', shop: 1, icon: { d: ['M4 4h11v6H4z', 'M9.5 10v11', 'M15 6h4'] } },
  { id: 'plank', name: 'Plank', shop: 1, icon: { d: ['M3 8h18v8H3z', 'M6 12h5M13 11h5'] } },
  { id: 'ruler', name: 'Ruler', shop: 1, icon: { d: ['M4 17 17 4l3 3L7 20z', 'M8 13l2 2M11 10l2 2M14 7l2 2'] } },
  { id: 'mouse', name: 'Mouse', shop: 2, icon: { d: ['M12 3c-3.5 0-6 2.5-6 6v6c0 3.5 2.5 6 6 6s6-2.5 6-6V9c0-3.5-2.5-6-6-6z', 'M12 3v7', 'M6 10h12'] } },
  { id: 'keyboard', name: 'Keyboard', shop: 2, icon: { d: ['M2 7h20v10H2z', 'M6 10.5h.01M10 10.5h.01M14 10.5h.01M18 10.5h.01', 'M7 14h10'] } },
  { id: 'laptop', name: 'Laptop', shop: 2, icon: { d: ['M5 5h14v10H5z', 'M2 19h20'] } },
  { id: 'usb', name: 'USB stick', shop: 2, icon: { d: ['M3 10h5v4H3z', 'M8 8h12v8H8z', 'M12 12h4'] } },
  { id: 'bandage', name: 'Bandage', shop: 3, icon: { d: ['M2 9h20v6H2z', 'M9 9v6', 'M15 9v6'] } },
  { id: 'thermometer', name: 'Thermometer', shop: 3, icon: { d: ['M10 4a2 2 0 014 0v10a4 4 0 11-4 0z', 'M12 8v8'] } },
  { id: 'plaster', name: 'Plaster', shop: 3, icon: { rotate: -45, d: ['M3 9h18v6H3z', 'M9 9v6', 'M15 9v6'] } },
  { id: 'stethoscope', name: 'Stethoscope', shop: 3, icon: { d: ['M6 3v6a4 4 0 008 0V3', 'M10 13v2a4 4 0 008 0v-1', 'M18 12a2 2 0 100 4 2 2 0 000-4z'] } },
];

export const HERO = {
  slideMs: 500,
  fastSlideMs: 300,
  /** Streak at which the bench speeds up (visual only). */
  fastStreak: 5,
  flyMs: 380,
  shakeMs: 420,
  badgeMs: 800,
  /** Finished-shelf scene before `finished` fires. */
  shelfMs: 2400,
  /** Assist: after this long a wrong-door tap shows the right door. */
  assistAfterMs: 60_000,
  assistHintMs: 1000,
  /** Stars: ≤ 1 mistake → 3, ≤ 4 → 2, else 1. */
  threeStarMaxMistakes: 1,
  twoStarMaxMistakes: 4,
  scorePerItem: 50,
  scorePerMistake: 20,
  hapticMs: 12,
  /** Door keys: 1-4 or Q / W / A / S, door index in reading order. */
  keys: { '1': 0, '2': 1, '3': 2, '4': 3, q: 0, w: 1, a: 2, s: 3 } as Record<string, number>,
} as const;
