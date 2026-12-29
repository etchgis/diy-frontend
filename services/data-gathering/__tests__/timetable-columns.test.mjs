import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildTimetable, loopEndArrivals, upcomingRows } from '../../../utils/timetableColumns.ts';

const stops = (...ids) => ids.map(id => ({ id }));
// Each trip is a list of [stop, time]. The service answers with the departures of one stop at a time.
function calls(ids, trips) {
  return ids.map(stopId => ({
    stopId,
    departures: Object.entries(trips).flatMap(([tripId, list]) =>
      list.filter(([id]) => id === stopId).map(([, departTime]) => ({ tripId, departTime }))),
  }));
}
const table = ({ columns, rows }) => [
  columns.map(c => c.stop.id).join(' '),
  ...rows.map(r => `${r.tripId}: ${columns.map(c => r.cells.get(c.key)?.departTime ?? '-').join(' ')}`),
];
const build = (ids, trips) => buildTimetable(stops(...ids), calls(ids, trips));

test('a loop shows its start time first and its end time last', () => {
  const result = build(['a', 'b'], { one: [['a', 0], ['b', 3], ['a', 10]], two: [['a', 10], ['b', 13], ['a', 20]] });
  assert.deepEqual(table(result), ['a b a', 'one: 0 3 10', 'two: 10 13 20']);
});
test('two stops that are visited twice keep the order of the trip', () => {
  const result = build(['s', 'g', 'n'], { one: [['s', 0], ['g', 4], ['n', 7], ['g', 10], ['s', 14]] });
  assert.deepEqual(table(result), ['s g n g s', 'one: 0 4 7 10 14']);
});
test('a route with no repeated stop keeps one column for each stop, in both directions', () => {
  const result = build(['a', 'b', 'c'], { out: [['a', 0], ['b', 1], ['c', 2]], back: [['c', 5], ['b', 6], ['a', 7]] });
  assert.deepEqual(table(result), ['a b c', 'out: 0 1 2', 'back: 7 6 5']);
  assert.equal(loopEndArrivals(result.rows).size, 0);
});
test('the arrival that ends a loop is not a departure, a second call on the way is', () => {
  const result = build(['s', 'g'], { one: [['s', 0], ['g', 4], ['s', 7], ['g', 9], ['s', 14]] });
  assert.deepEqual([...loopEndArrivals(result.rows)].map(d => d.departTime), [14]);
});
test('a stop of another pattern listed after the loop end does not hide the end', () => {
  const result = build(['a', 'b', 'x'], { one: [['a', 0], ['b', 3], ['a', 10]] });
  assert.deepEqual(table(result), ['a b a x', 'one: 0 3 10 -']);
  assert.deepEqual([...loopEndArrivals(result.rows)].map(d => d.departTime), [10]);
});
test('a trip on the road stays listed until it has left the first stop of the service answer', () => {
  // The return trip starts at c and is still due at a, the first column.
  const result = build(['a', 'b', 'c'], { back: [['c', 5], ['b', 6], ['a', 17]], out: [['a', 8], ['b', 9], ['c', 10]] });
  assert.deepEqual(upcomingRows(result.rows, 7, result.columns).map(r => [r.tripId, r.time]), [['out', 8], ['back', 17]]);
});
test('a loop trip is listed by the time in its first column, whatever order the service answers in', () => {
  const result = buildTimetable(stops('a', 'b'), calls(['b', 'a'], { one: [['a', 5], ['b', 8], ['a', 15]] }));
  assert.deepEqual(result.rows.map(r => r.time), [5]);
});
test('a trip that leaves the loop start for another stop keeps its departure', () => {
  const result = build(['a', 'b', 'c', 'x'], {
    loop: [['a', 0], ['b', 1], ['c', 2], ['a', 3]], other: [['a', 10], ['x', 12]],
  });
  assert.deepEqual(table(result), ['a b c a x', 'loop: 0 1 2 3 -', 'other: 10 - - - 12']);
  assert.deepEqual([...loopEndArrivals(result.rows)].map(d => d.departTime), [3]);
});
test('a second call that the trip goes on from is a departure', () => {
  const result = build(['a', 'b', 'c', 'd', 'e'], {
    long: [['a', 0], ['b', 1], ['d', 2], ['e', 3], ['a', 4]], short: [['a', 10], ['b', 11], ['a', 12], ['c', 13]],
  });
  assert.deepEqual([...loopEndArrivals(result.rows)].map(d => d.departTime), [4]);
});
test('the loop end stays in the last column when it shares a minute with the stop before it', () => {
  const result = build(['a', 'b', 'c'], { one: [['a', 0], ['b', 3], ['c', 6], ['a', 6]] });
  assert.deepEqual(table(result), ['a b c a', 'one: 0 3 6 6']);
  assert.equal([...loopEndArrivals(result.rows)].length, 1);
  assert.equal([...loopEndArrivals(result.rows)][0], result.rows[0].cells.get('a#2'));
});
test('a trip with no repeated stop is listed the same way on a route that also has a loop', () => {
  // The short trip starts at c and is still due at a.
  const result = build(['a', 'b', 'c'], { loop: [['a', 0], ['b', 1], ['c', 2], ['a', 3]], short: [['c', 5], ['a', 17]] });
  assert.equal(result.rows.find(r => r.tripId === 'short').time, 17);
  assert.equal(result.rows.find(r => r.tripId === 'loop').time, 0);
});
test('a stop listed twice for the same minute gets one column', () => {
  const result = build(['a', 'b', 'c'], { one: [['a', 0], ['b', 3], ['b', 3], ['c', 3]] });
  assert.deepEqual(table(result), ['a b c', 'one: 0 3 3']);
});
// Answers of the trip planner for the two Hofstra loop routes, saved on a weekday late morning.
const hofstra = JSON.parse(readFileSync(new URL('./hofstra-timetables.json', import.meta.url)));
for (const [name, { stops: ids, calls: answer }] of Object.entries(hofstra.routes)) {
  test(`${name}: every bus still due at a shown stop is listed`, () => {
    const { columns, rows } = buildTimetable(stops(...ids), answer);
    const listed = new Map(upcomingRows(rows, hofstra.now, columns).map(r => [r.tripId, r]));
    const arrivals = loopEndArrivals(rows);
    const due = rows.flatMap(r => [...r.cells.values()]
      .filter(d => d.departTime >= hofstra.now && !arrivals.has(d)).map(d => [r.tripId, d]));
    assert.ok(due.length > 0);
    for (const [tripId, departure] of due) {
      assert.ok([...listed.get(tripId)?.cells.values() ?? []].some(d => d.departTime === departure.departTime),
        `${tripId} due at ${new Date(departure.departTime).toISOString()} is not listed`);
    }
    // A bus that has only its arrival left is not listed.
    for (const row of listed.values()) {
      assert.ok([...row.cells.values()].some(d => d.departTime >= hofstra.now && d !== row.arrival), row.tripId);
    }
  });
}
test('a wall screen leaves out a loop trip that is past every column it shows', () => {
  const result = build(['a', 'b', 'c'], {
    gone: [['a', 0], ['b', 1], ['c', 8], ['a', 9]], coming: [['a', 6], ['b', 7], ['c', 14], ['a', 15]],
  });
  const listed = columns => upcomingRows(result.rows, 5, columns).map(r => r.tripId);
  assert.deepEqual(listed(result.columns.slice(0, 2)), ['coming']);
  assert.deepEqual(listed(result.columns), ['gone', 'coming']);
});
