// Pure checks for save migration and stamps (spec §5). Run: npm run check:save
import { CHURCHES } from '../src/app/core/data/churches.data';
import { nextChurch } from '../src/app/core/models/church-progress';
import { SAVE_VERSION, awardStamp, freshSave, migrate, parseSave, resetSave } from '../src/app/core/models/save.model';

let failed = 0;
const eq = (name: string, actual: unknown, expected: unknown) => {
  const ok = JSON.stringify(actual) === JSON.stringify(expected);
  if (!ok) failed++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok ? '' : `\n  got      ${JSON.stringify(actual)}\n  expected ${JSON.stringify(expected)}`}`);
};

// --- migrate / parse -------------------------------------------------------
eq('no save (null)', parseSave(null), freshSave());
eq('empty string', parseSave(''), freshSave());
eq('corrupt JSON', parseSave('{not json'), freshSave());
eq('JSON but not an object', parseSave('[1,2]'), freshSave());
eq('future version (3)', parseSave(JSON.stringify({ version: 3, visited: ['x'], stamps: { a: 1 } })), freshSave());
eq('version missing', parseSave(JSON.stringify({ player: { x: 1, y: 2 } })), freshSave());
eq('version is a string', parseSave(JSON.stringify({ version: '2' })), freshSave());

const v1 = { version: 1, player: { x: 10, y: 20 }, visited: ['st-mark-accra', 'st-peter-kasoa', 'st-peter-kasoa', 7] };
eq('v1 save keeps player + visited (legacy id mapped, deduped, non-strings dropped)', parseSave(JSON.stringify(v1)),
  { ...freshSave(), player: { x: 10, y: 20 }, visited: ['st-mark-achimota', 'st-peter-kasoa'] });
eq('v1 with null player', migrate({ version: 1, player: null, visited: [] }), freshSave());
eq('v1 with malformed fields', migrate({ version: 1, player: { x: 'a' }, visited: 'nope' }), freshSave());

const v2 = {
  ...freshSave(), player: { x: 5, y: 6 }, visited: ['a'],
  stamps: { a: { firstAt: 100, bestStars: 2, plays: 3 } }, wordsHeard: ['w'], cocoa: ['pod-1'],
  milestonesSeen: ['existence'], arrivalSeen: ['a'], destination: 'b', playerName: 'Mina', endingSeen: true, settings: { sound: false },
};
eq('v2 round-trips unchanged', parseSave(JSON.stringify(v2)), v2);
eq('v2 with malformed fields → defaults per field', migrate({
  version: 2, player: 'x', visited: ['ok', 5], stamps: { a: { firstAt: 1, bestStars: 9, plays: 1 }, b: { firstAt: 2, bestStars: 3, plays: -4 } },
  wordsHeard: 'no', cocoa: null, milestonesSeen: {}, arrivalSeen: [1], destination: 4, playerName: '   ', endingSeen: 'yes', settings: { sound: 'loud' },
}), { ...freshSave(), visited: ['ok'], stamps: { b: { firstAt: 2, bestStars: 3, plays: 1 } } });
eq('v2 name trimmed and limited to 24', migrate({ version: 2, playerName: `  ${'x'.repeat(40)}  ` }).playerName, 'x'.repeat(24));
eq('current version constant', freshSave().version, SAVE_VERSION);

// --- awardStamp ------------------------------------------------------------
const a = awardStamp(freshSave(), 'c1', 2, 1000);
eq('first stamp', a.result, { isFirst: true, improved: false });
eq('first stamp record', a.data.stamps['c1'], { firstAt: 1000, bestStars: 2, plays: 1 });
const b = awardStamp(a.data, 'c1', 3, 2000);
eq('replay with better stars', b.result, { isFirst: false, improved: true });
eq('replay record', b.data.stamps['c1'], { firstAt: 1000, bestStars: 3, plays: 2 });
const c = awardStamp(b.data, 'c1', 1, 3000);
eq('replay with worse stars keeps best', c.data.stamps['c1'], { firstAt: 1000, bestStars: 3, plays: 3 });
eq('replay with worse stars not improved', c.result, { isFirst: false, improved: false });
eq('awardStamp does not mutate its input', Object.keys(freshSave().stamps).length + Object.keys(a.data.stamps).length, 1);

// --- reset -----------------------------------------------------------------
eq('reset keeps settings only', resetSave({ ...v2 }), { ...freshSave(), settings: { sound: false } });

// --- next church (spec §9.1) -------------------------------------------------
eq('next church with no stamps is order 1', nextChurch(CHURCHES, {})?.order, 1);
eq('next church excludes the current one', nextChurch(CHURCHES, {}, 'st-mark-achimota')?.order, 2);
eq('next church skips stamped churches', nextChurch(CHURCHES, { 'st-mark-achimota': 1, 'st-george-hobor-asalaja': 1 })?.order, 3);
eq('next church is null when all are stamped', nextChurch(CHURCHES, Object.fromEntries(CHURCHES.map((c) => [c.id, 1]))), null);
eq('next church is null when only the current one is left', nextChurch(CHURCHES, Object.fromEntries(CHURCHES.filter((c) => c.order !== 4).map((c) => [c.id, 1])), 'st-philopater-dansoman'), null);

console.log(failed ? `\n${failed} FAILED` : '\nAll save checks passed.');
process.exit(failed ? 1 : 0);
