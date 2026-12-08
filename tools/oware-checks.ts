// Hand-written Oware cases for the pure engine (spec §7.4). Run: npm run check:oware
import {
  OwareState, applyMove, chooseAiMove, endReason, finalScores, legalMoves, newGame, seedsOnBoard, sow, starsFor,
} from '../src/app/minigames/oware/oware.engine';
import { mulberry32 } from '../src/app/minigames/shared/rng';

let failed = 0;
const eq = (name: string, actual: unknown, expected: unknown) => {
  const ok = JSON.stringify(actual) === JSON.stringify(expected);
  if (!ok) failed++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok ? '' : `\n  got      ${JSON.stringify(actual)}\n  expected ${JSON.stringify(expected)}`}`);
};
const st = (pits: number[], turn: 0 | 1 = 0, moves: [number, number] = [0, 0], stores: [number, number] = [0, 0]): OwareState =>
  ({ pits, stores, turn, moves });
const play = (s: OwareState, pit: number) => {
  const r = applyMove(s, pit);
  return { pits: r.state.pits, captured: r.captured, gained: r.gained, grandSlam: r.grandSlam, stores: r.state.stores, turn: r.state.turn };
};

// 1. Plain sow ends on the mover's own side: no capture.
eq('1 plain sow, last seed on own side', play(newGame(), 0),
  { pits: [0, 4, 4, 4, 3, 3, 3, 3], captured: [], gained: 0, grandSlam: false, stores: [0, 0], turn: 1 });

// 2. Lap-skip: 9 seeds from pit 2 never drop in pit 2; last lands on pit 4 (now 3) and is captured.
eq('2a lap skips the origin pit (sow only)', sow([1, 1, 9, 0, 1, 0, 0, 0], 2),
  { pits: [2, 2, 0, 2, 3, 1, 1, 1], last: 4, path: [3, 4, 5, 6, 7, 0, 1, 3, 4] });
eq('2b lap-skip then capture of 3', play(st([1, 1, 9, 0, 1, 0, 0, 0]), 2),
  { pits: [2, 2, 0, 2, 0, 1, 1, 1], captured: [4], gained: 3, grandSlam: false, stores: [3, 0], turn: 1 });

// 3. Multi-pit backwards capture: 6 (3), 5 (2), 4 (2) = 7; stops at own pit 3.
eq('3 backwards capture of three pits', play(st([0, 0, 0, 3, 1, 1, 2, 5]), 3),
  { pits: [0, 0, 0, 0, 0, 0, 0, 5], captured: [6, 5, 4], gained: 7, grandSlam: false, stores: [7, 0], turn: 1 });

// 4. Backwards capture stops at the first pit that does not hold 2 or 3 (pit 4 has 1).
eq('4 backwards capture stops at a non-qualifying pit', play(st([0, 0, 0, 3, 0, 1, 2, 5]), 3),
  { pits: [0, 0, 0, 0, 1, 0, 0, 5], captured: [6, 5], gained: 5, grandSlam: false, stores: [5, 0], turn: 1 });

// 5. Grand slam: would take every opponent seed, so it is allowed but captures nothing.
eq('5 grand slam captures nothing', play(st([0, 0, 0, 3, 1, 1, 2, 0]), 3),
  { pits: [0, 0, 0, 0, 2, 2, 3, 0], captured: [], gained: 0, grandSlam: true, stores: [0, 0], turn: 1 });

// 6. Landing on an opponent pit that ends with 4 does not capture.
eq('6 opponent pit with 4 is not captured', play(st([0, 0, 0, 1, 3, 0, 0, 1]), 3),
  { pits: [0, 0, 0, 0, 4, 0, 0, 1], captured: [], gained: 0, grandSlam: false, stores: [0, 0], turn: 1 });

// 7. The classmate (side 1) captures backwards over pits 3, 2, 1 and stops at 0 (1 seed).
eq('7a classmate backwards capture', play(st([0, 1, 2, 1, 0, 0, 0, 4], 1), 7),
  { pits: [1, 0, 0, 0, 0, 0, 0, 0], captured: [3, 2, 1], gained: 7, grandSlam: false, stores: [0, 7], turn: 0 });
// ...and a capture that ends at pit 0 must not run on into its own pit 7 (wrap-around).
eq('7b classmate capture at pit 0 stops at the board wrap', play(st([1, 0, 0, 1, 0, 0, 0, 1], 1), 7),
  { pits: [0, 0, 0, 1, 0, 0, 0, 0], captured: [0], gained: 2, grandSlam: false, stores: [0, 2], turn: 0 });

// 8. Illegal moves throw; legal moves are the non-empty own pits.
let threw = 0;
for (const [s, p] of [[newGame(), 4], [st([0, 3, 3, 3, 3, 3, 3, 3]), 0]] as [OwareState, number][]) {
  try { applyMove(s, p); } catch { threw++; }
}
eq('8a empty pit and opponent pit are illegal', threw, 2);
eq('8b legal moves skip empty pits', legalMoves([0, 2, 0, 1, 5, 0, 0, 0], 0), [1, 3]);

// 9. End checks.
eq('9a no legal move for the side to move', endReason(st([2, 1, 0, 0, 0, 0, 0, 0], 1)), 'no-moves');
eq('9b ten moves each', endReason(st([3, 3, 3, 3, 3, 3, 3, 3], 0, [10, 10])), 'move-limit');
eq('9c nine and ten moves: keep playing', endReason(st([3, 3, 3, 3, 3, 3, 3, 3], 0, [10, 9])), null);
eq('9d three seeds left', endReason(st([1, 0, 0, 1, 0, 1, 0, 0], 0)), 'few-seeds');
eq('9e four seeds left: keep playing', endReason(st([1, 0, 0, 1, 0, 1, 1, 0], 0)), null);
eq('9f leftover seeds go to the side they sit on', finalScores(st([2, 0, 0, 1, 0, 3, 0, 0], 0, [0, 0], [5, 4])), [8, 7]);
eq('9g stars: win by 4, win by 1, draw, loss', [starsFor(14, 10), starsFor(13, 10), starsFor(12, 12), starsFor(9, 15)], [3, 2, 1, 1]);

// 10. AI choices (rng forced so the 25% random branch is controlled).
const fixed = (...v: number[]) => { let i = 0; return () => v[Math.min(i++, v.length - 1)]; };
eq('10a AI takes the biggest capture (pit 7 captures 4)', chooseAiMove(st([1, 1, 0, 1, 1, 0, 0, 2], 1), fixed(0.9, 0)), 7);
eq('10b AI random branch: roll < 0.25 takes a random legal move', chooseAiMove(st([1, 1, 0, 1, 1, 0, 0, 2], 1), fixed(0.1, 0)), 4);
eq('10c AI tie: no captures, leaves fewest capturable pits', chooseAiMove(st([0, 0, 0, 1, 1, 0, 0, 2], 1), fixed(0.9, 0)), 4);

// 11. Property: 200 seeded AI-vs-AI games conserve 24 seeds, finish within 20 moves, and replay identically.
let conserved = true, longest = 0, same = true;
const run = (seed: number) => {
  const rng = mulberry32(seed);
  let s = newGame();
  const log: number[] = [];
  while (!endReason(s)) {
    const m = chooseAiMove(s, rng);
    log.push(m);
    s = applyMove(s, m).state;
    if (seedsOnBoard(s.pits) + s.stores[0] + s.stores[1] !== 24) conserved = false;
  }
  longest = Math.max(longest, log.length);
  return log.join('');
};
for (let seed = 1; seed <= 200; seed++) if (run(seed) !== run(seed)) same = false;
eq('11a seeds are conserved in 200 games', conserved, true);
eq('11b every game ends within 20 moves', longest <= 20, true);
eq('11c same seed gives the same game', same, true);

console.log(failed ? `\n${failed} FAILED` : '\nall passed');
process.exit(failed ? 1 : 0);
