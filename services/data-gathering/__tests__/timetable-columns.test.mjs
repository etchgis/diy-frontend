import test from 'node:test';
import assert from 'node:assert/strict';
import { buildTimetable, loopEndArrivals } from '../../../utils/timetableColumns.ts';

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
test('a trip under way or cut off by the time window stays in the right columns', () => {
  const result = build(['a', 'b', 'c'], {
    under: [['c', 1], ['a', 2]],
    full: [['a', 5], ['b', 6], ['c', 7], ['a', 8]],
    cut: [['a', 9], ['b', 10]],
  });
  assert.deepEqual(table(result), ['a b c a', 'under: - - 1 2', 'full: 5 6 7 8', 'cut: 9 10 - -']);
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
