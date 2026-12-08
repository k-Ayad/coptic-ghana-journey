/** Timings and keys for Oware at Break Time (spec §7.4). Rules live in oware.engine.ts. */
export const OWARE_UI = {
  /** One seed moves pit to pit. Instant under reduced motion. */
  stepMs: 160,
  /** Pause after the last seed lands, before captures slide away. */
  captureDelayMs: 280,
  captureSlideMs: 420,
  /** Classmate "thinking" delay. */
  aiThinkMs: 600,
  shakeMs: 380,
  /** End screen: result first, then the classmate's line, then finished. */
  resultMs: 1600,
  lineMs: 2600,
  hapticMs: 12,
  /** Keys 1–4 → your pits, left to right. */
  keys: { '1': 0, '2': 1, '3': 2, '4': 3 } as Record<string, number>,
  classmateLine: 'Ese ne Tekrema: we need each other!',
} as const;
