// Run with: npm test (Node 22.18 or later)
import test from 'node:test';
import assert from 'node:assert/strict';
import { transformSkidsResponse } from '../fetchSkidsDestinationData.ts';
import { formatTimeWithDay } from '../../../utils/formats.ts';

const at = (time) => { const [h, m] = time.split(':').map(Number); return h * 3600 + m * 60; };

/** Departure and arrival as the screen shows them. Times count from midnight of the service date. */
function shown(now, date, board, arrive, timezone = 'America/New_York') {
  const [trip] = transformSkidsResponse({
    origin: { coordinate: { lat: 0, lon: 0 }, candidateStops: [] },
    date,
    metadata: { routingTimeMs: 1, usingPrebuiltGraph: true, usingRealtimeData: true, timezone },
    results: [{
      destinationName: 'New York', destinationCoordinate: { lat: 0, lon: 0 }, reachable: true,
      arrivalTime: at(arrive), duration: at(arrive) - at(board),
      legs: [{ type: 'transit', route: { shortName: 'Train', mode: 'RAIL', type: 2 }, boardTime: at(board), alightTime: at(arrive), stops: [] }],
    }],
  }, [{ name: 'New York', coordinates: { lat: 0, lng: 0 } }], new Date(now));
  return [trip.departure, trip.arrival];
}

test('a trip today shows no day', () => {
  assert.deepEqual(shown('2026-12-24T20:15:00-05:00', '20261224', '21:00', '23:40'), ['9:00 PM', '11:40 PM']);
});

test('a trip that leaves tomorrow shows the day on both times', () => {
  assert.deepEqual(shown('2026-12-24T20:15:00-05:00', '20261224', '29:00', '31:40'), ['Fri 5:00 AM', 'Fri 7:40 AM']);
});

test('an afternoon trip tomorrow shows the day when today has no trips left', () => {
  assert.deepEqual(shown('2026-12-25T14:00:00-05:00', '20261225', '38:30', '39:10'), ['Sat 2:30 PM', 'Sat 3:10 PM']);
});

test('without a usable service date only the time is shown', () => {
  for (const date of [undefined, '', '2026-12-24', '20261']) {
    assert.deepEqual(shown('2026-12-24T20:15:00-05:00', date, '29:00', '31:40'), ['5:00 AM', '7:40 AM']);
  }
});

test('a trip that leaves tonight and arrives after midnight shows the day on the arrival only', () => {
  assert.deepEqual(shown('2026-12-24T22:15:00-05:00', '20261224', '23:10', '25:05'), ['11:10 PM', 'Fri 1:05 AM']);
});

test('a late trip of the service day before shows no day after midnight', () => {
  assert.deepEqual(shown('2026-12-25T00:10:00-05:00', '20261224', '24:30', '25:05'), ['12:30 AM', '1:05 AM']);
  assert.deepEqual(shown('2026-12-25T00:10:00-05:00', '20261225', '0:30', '1:05'), ['12:30 AM', '1:05 AM']);
});

test('New Year\'s Eve goes over to the next year', () => {
  assert.deepEqual(shown('2026-12-31T23:00:00-05:00', '20261231', '23:30', '29:00'), ['11:30 PM', 'Fri 5:00 AM']);
});

test('today is the day in the time zone of the agency', () => {
  assert.deepEqual(shown('2026-12-25T00:30:00-05:00', '20261224', '23:45', '24:20', 'America/Chicago'), ['11:45 PM', 'Fri 12:20 AM']);
});

test('the backup planner shows the day by the same rule', () => {
  const now = new Date(2026, 11, 31, 23, 0);
  const text = (...time) => formatTimeWithDay(new Date(...time).getTime(), now);
  assert.equal(text(2026, 11, 31, 23, 30), '11:30 PM');
  assert.equal(text(2027, 0, 1, 5, 0), 'Fri 5:00 AM');
});
