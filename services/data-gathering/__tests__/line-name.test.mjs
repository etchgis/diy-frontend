import assert from 'node:assert/strict';
import { test } from 'node:test';
import { transformSkidsResponse } from '../fetchSkidsDestinationData.ts';

const NOON = 12 * 3600;
const stop = { id: '1', name: 'Jamaica' };
const train = (route, boardTime = NOON) => ({
  type: 'transit', boardTime, alightTime: boardTime + 1200, headsign: '', stops: [], boardStop: stop, alightStop: stop,
  route: { shortName: '', longName: '', type: 2, mode: 'RAIL', serviceId: '1', ...route },
});

/** The trip a screen gets for these legs. */
function trip(legs) {
  const response = {
    results: [{
      destinationName: 'Work', destinationCoordinate: { lat: 0, lon: 0 }, reachable: true, legs,
      arrivalTime: NOON + 1200, duration: 1200,
    }],
    date: '20261228',
    metadata: { timezone: 'America/New_York' },
  };
  return transformSkidsResponse(response, [], new Date('2026-12-28T12:00:00-05:00'))[0];
}
const names = (legs) => trip(legs).legs.map((leg) => leg.routeName);

test('a line with a short name shows it', () => {
  assert.deepEqual(names([train({ shortName: 'Q25', longName: 'College Point - Jamaica', agencyName: 'MTA Bus' })]), ['Q25']);
});

test('a line without a short name shows its long name', () => {
  assert.deepEqual(names([train({ longName: 'Harlem', agencyName: 'Metro-North Railroad' })]), ['Harlem']);
});

test('the word Branch is left off the end of a long name', () => {
  assert.deepEqual(names([train({ longName: 'Ronkonkoma Branch' })]), ['Ronkonkoma']);
});

test('a line without a short or long name shows the agency', () => {
  assert.deepEqual(names([train({ longName: ' ', agencyName: 'Amtrak' })]), ['Amtrak']);
});

test('the text of the trip has the name of every line', () => {
  assert.equal(trip([train({ shortName: 'Q25' }), train({ longName: 'Harlem' }, NOON + 1800)]).route, 'Q25 > Harlem');
});

test('a change between two train lines without short names stays visible', () => {
  assert.deepEqual(
    names([train({ longName: 'Ronkonkoma Branch' }), train({ longName: 'Babylon Branch' }, NOON + 1500)]),
    ['Ronkonkoma', 'Babylon'],
  );
});

test('two rides on the same line are shown as one', () => {
  assert.deepEqual(names([train({ longName: 'Harlem' }), train({ longName: 'Harlem' }, NOON + 1500)]), ['Harlem']);
});
