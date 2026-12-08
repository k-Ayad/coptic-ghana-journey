import { LatLon } from '../geo/projection';

/**
 * Every gameplay number lives here — no magic numbers in components.
 */
export const GAME_CONFIG = {
  /** Walking speed in world px per second (1500 px = 1° ≈ 111 km). */
  walkSpeed: 450,
  /** How close (world px) the player must be to a church to visit it. */
  visitRadius: 60,

  /** Camera: screen px per world px while walking. */
  walkZoom: 1,
  /** Camera follow smoothing (higher = snappier). Frame-rate independent. */
  cameraStiffness: 9,

  /** Max frame delta (s) — prevents big jumps after a tab switch. */
  maxFrameDelta: 1 / 20,
  /** Save the player's position at most this often while walking (ms). */
  positionSaveInterval: 1500,

  /** Joystick radius (CSS px) and dead zone (0–1). */
  joystickRadius: 56,
  joystickDeadZone: 0.12,

  /** Where a new journey starts. */
  start: {
    label: 'Kotoka International Airport',
    position: { lat: 5.6052, lon: -0.1668 } satisfies LatLon,
  },

  /** Overview framed on player + destination: world px of space around the two. */
  overviewFocusPadding: 260,

  /** Cocoa pods hidden around the map (spec §9.4). */
  cocoaPodCount: 12,

  /** Hidden global rhythm offset (ms, added to every beat time). Antony's Basket (spec §7.9). */
  rhythmOffsetMs: 0,

  storage: {
    key: 'coptic-ghana-journey',
    version: 2,
  },
} as const;
