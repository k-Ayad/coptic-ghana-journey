/**
 * Simplified Oware (spec §7.4) as pure functions: no Angular, no DOM, no timers.
 *
 * Board: 8 pits in sowing order (counter-clockwise).
 *   index 0..3 = the player's row, left → right   (side 0)
 *   index 4..7 = the classmate's row, right → left (side 1)
 * So the classmate's pit 4 sits at the far right and pit 7 at the far left.
 */
export type Side = 0 | 1;

export const PITS = 8;
export const SEEDS_PER_PIT = 3;
export const MAX_MOVES_EACH = 10;
export const END_SEEDS_LEFT = 3;

export interface OwareState {
  pits: number[];
  /** Captured seeds per side. */
  stores: [number, number];
  turn: Side;
  /** Moves played per side. */
  moves: [number, number];
}

export interface MoveResult {
  state: OwareState;
  /** Pits that received a seed, in order (the animation path). */
  path: number[];
  /** Pits whose seeds were captured, in capture order (last pit first). Empty on a grand slam. */
  captured: number[];
  gained: number;
  grandSlam: boolean;
}

export type EndReason = 'no-moves' | 'move-limit' | 'few-seeds';

export const sideOf = (pit: number): Side => (pit < PITS / 2 ? 0 : 1);
export const sidePits = (side: Side): number[] => (side === 0 ? [0, 1, 2, 3] : [4, 5, 6, 7]);

export function newGame(): OwareState {
  return { pits: Array(PITS).fill(SEEDS_PER_PIT), stores: [0, 0], turn: 0, moves: [0, 0] };
}

export const seedsOnBoard = (pits: readonly number[]): number => pits.reduce((a, b) => a + b, 0);

/** Non-empty pits of `side`. */
export function legalMoves(pits: readonly number[], side: Side): number[] {
  return sidePits(side).filter((p) => pits[p] > 0);
}

/** Take all seeds from `from` and drop one in each following pit, skipping `from` on a lap. */
export function sow(pits: readonly number[], from: number): { pits: number[]; last: number; path: number[] } {
  const next = pits.slice();
  let n = next[from];
  next[from] = 0;
  let p = from;
  const path: number[] = [];
  while (n > 0) {
    p = (p + 1) % PITS;
    if (p === from) continue;
    next[p]++;
    path.push(p);
    n--;
  }
  return { pits: next, last: p, path };
}

/**
 * Capture after a sow that ended in `last`. Walks backwards over contiguous
 * opponent pits holding 2 or 3. A grand slam (it would take every opponent
 * seed) is allowed but captures nothing.
 */
export function capture(pits: readonly number[], last: number, mover: Side): { pits: number[]; captured: number[]; gained: number; grandSlam: boolean } {
  const opp: Side = mover === 0 ? 1 : 0;
  const after = pits.slice();
  const captured: number[] = [];
  let gained = 0;
  for (let p = last; sideOf(p) === opp && (after[p] === 2 || after[p] === 3); p = (p + PITS - 1) % PITS) {
    gained += after[p];
    after[p] = 0;
    captured.push(p);
  }
  if (captured.length === 0) return { pits: pits.slice(), captured, gained: 0, grandSlam: false };
  if (sidePits(opp).every((p) => after[p] === 0)) {
    return { pits: pits.slice(), captured: [], gained: 0, grandSlam: true };
  }
  return { pits: after, captured, gained, grandSlam: false };
}

/** Play `pit` for the side to move. Throws on an illegal move. */
export function applyMove(state: OwareState, pit: number): MoveResult {
  const mover = state.turn;
  if (sideOf(pit) !== mover || state.pits[pit] <= 0) throw new Error(`illegal move ${pit} for side ${mover}`);
  const sown = sow(state.pits, pit);
  const cap = capture(sown.pits, sown.last, mover);
  const stores: [number, number] = [state.stores[0], state.stores[1]];
  stores[mover] += cap.gained;
  const moves: [number, number] = [state.moves[0], state.moves[1]];
  moves[mover]++;
  return {
    state: { pits: cap.pits, stores, turn: mover === 0 ? 1 : 0, moves },
    path: sown.path,
    captured: cap.captured,
    gained: cap.gained,
    grandSlam: cap.grandSlam,
  };
}

/** Why the game is over, or null. Checked after every move, for the side now to move. */
export function endReason(state: OwareState): EndReason | null {
  if (legalMoves(state.pits, state.turn).length === 0) return 'no-moves';
  if (state.moves[0] >= MAX_MOVES_EACH && state.moves[1] >= MAX_MOVES_EACH) return 'move-limit';
  if (seedsOnBoard(state.pits) <= END_SEEDS_LEFT) return 'few-seeds';
  return null;
}

/** Final scores: captured seeds plus the seeds left on each side of the board. */
export function finalScores(state: OwareState): [number, number] {
  const out: [number, number] = [state.stores[0], state.stores[1]];
  state.pits.forEach((n, p) => (out[sideOf(p)] += n));
  return out;
}

/** Stars (spec §7.4): win by ≥ 4 → 3, win → 2, draw or loss → 1. */
export function starsFor(you: number, them: number): 1 | 2 | 3 {
  return you - them >= 4 ? 3 : you > them ? 2 : 1;
}

// ---- Classmate AI ("friendly") ---------------------------------------------

export const AI_RANDOM_CHANCE = 0.25;

/** Distinct pits of `side` that some reply by the other side would capture. */
function capturablePits(pits: readonly number[], side: Side): number {
  const other: Side = side === 0 ? 1 : 0;
  const hit = new Set<number>();
  for (const m of legalMoves(pits, other)) {
    const s = sow(pits, m);
    for (const p of capture(s.pits, s.last, other).captured) hit.add(p);
  }
  return hit.size;
}

/**
 * 25%: a random legal move. Otherwise the move with the biggest immediate
 * capture; ties go to the move leaving the fewest of the AI's own pits that
 * the player could capture next; still tied → seeded random pick.
 * `rng` is consumed in a fixed order, so a seed gives a repeatable game.
 */
export function chooseAiMove(state: OwareState, rng: () => number): number {
  const side = state.turn;
  const moves = legalMoves(state.pits, side);
  if (moves.length === 0) throw new Error('no legal move');
  const roll = rng();
  if (roll < AI_RANDOM_CHANCE) return moves[Math.floor(rng() * moves.length)];

  const scored = moves.map((m) => {
    const s = sow(state.pits, m);
    const c = capture(s.pits, s.last, side);
    return { m, gained: c.gained, exposed: capturablePits(c.pits, side) };
  });
  const best = Math.max(...scored.map((s) => s.gained));
  let pool = scored.filter((s) => s.gained === best);
  const fewest = Math.min(...pool.map((s) => s.exposed));
  pool = pool.filter((s) => s.exposed === fewest);
  return pool[Math.floor(rng() * pool.length)].m;
}
