const ERROR_GAP_MS = 1000;
let lastError = -Infinity;

/** navigator.vibrate guard: unsupported or blocked is silently ignored. */
export function vibrate(ms: number): void {
  try {
    navigator.vibrate?.(ms);
  } catch {
    /* unsupported */
  }
}

/** Error buzz: never more than once per second. Returns true if it fired. */
export function vibrateError(ms = 20, now = performance.now()): boolean {
  if (now - lastError < ERROR_GAP_MS) return false;
  lastError = now;
  vibrate(ms);
  return true;
}
