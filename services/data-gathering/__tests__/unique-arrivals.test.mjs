import assert from 'node:assert/strict';
import { test } from 'node:test';
import { arrivalsFrom, namedServices, uniqueArrivals } from '../../../utils/uniqueArrivals.ts';

const MINUTE = 60_000;
const selections = [
  { serviceId: 'a', agencyName: 'Hill Trailways' },
  { serviceId: 'copy', agencyName: 'hill trailways ' },
  { serviceId: 'other', agencyName: 'Valley Transit' },
  { serviceId: 'unnamed' },
];
const bus = (_sourceService, minute, more = {}) => ({
  _sourceService, routeShortName: '7', destination: 'Utica', timestamp: minute * MINUTE,
  arrivalScheduledTimestamp: minute * MINUTE, isRealtime: false, ...more,
});
const live = (service, minute, late, more = {}) =>
  bus(service, minute, { isRealtime: true, timestamp: (minute + late) * MINUTE, ...more });
const shown = (...arrivals) =>
  uniqueArrivals(arrivals, selections).map((a) => `${a._sourceService} ${a.arrivalScheduledTimestamp / MINUTE}${a.isRealtime ? ' live' : ''}`);

test('a departure in two services of one agency is listed once, from the first', () => {
  assert.deepEqual(shown(bus('a', 10), bus('a', 70), bus('copy', 10), bus('copy', 70)), ['a 10', 'a 70']);
});

test('a departure that only the second service has stays', () => {
  assert.deepEqual(shown(bus('a', 10), bus('copy', 10), bus('copy', 40)), ['a 10', 'copy 40']);
});

test('buses of two agencies with the same route name, destination and minute both stay', () => {
  assert.deepEqual(shown(bus('a', 10), bus('other', 10)), ['a 10', 'other 10']);
  assert.deepEqual(shown(live('a', 10, 2), live('other', 10, 0)), ['a 10 live', 'other 10 live']);
  assert.deepEqual(shown(live('a', 10, 2), bus('other', 10)), ['a 10 live', 'other 10']);
});

test('services without an agency name are not compared', () => {
  assert.deepEqual(shown(bus('unnamed', 10), bus('a', 10), bus('missing', 10)), ['unnamed 10', 'a 10', 'missing 10']);
});

test('another destination, route or minute is another departure', () => {
  const arrivals = [bus('a', 10), bus('copy', 10, { destination: 'Kingston' }), bus('copy', 10, { routeShortName: '8' }), bus('copy', 11)];
  assert.equal(shown(...arrivals).length, 4);
});

test('two scheduled buses of one service at the same minute both stay', () => {
  assert.deepEqual(shown(bus('a', 10), bus('a', 10), bus('copy', 10), bus('copy', 10)), ['a 10', 'a 10']);
});

test('the live time is shown, whichever service has it', () => {
  assert.deepEqual(shown(bus('a', 10), live('copy', 10, 3)), ['copy 10 live']);
  assert.deepEqual(shown(live('a', 10, 3), bus('copy', 10), bus('a', 10)), ['a 10 live']);
  assert.deepEqual(shown(live('a', 10, 3), live('copy', 10, 3)), ['a 10 live']);
});

test('a slide that names the agency only on its stops is compared by those names', () => {
  const saved = [{ serviceId: 'a' }, { serviceId: 'copy' }, { serviceId: 'x' }, { serviceId: 'y' }];
  const stops = [
    { services: [{ id: 'a', agencyName: 'Hill Trailways' }, { id: 'x', agencyName: 'Unknown' }] },
    { services: [{ id: 'copy', agencyName: 'Hill Trailways' }, { id: 'y', agencyName: 'Unknown' }] },
    undefined,
  ];
  const lines = uniqueArrivals([bus('a', 10), bus('copy', 10), bus('x', 10), bus('y', 10)], namedServices(saved, stops));
  assert.deepEqual(lines.map((l) => l._sourceService), ['a', 'x', 'y']);
});

test('a bus that is early by its live time does not come back with the line of the second service', () => {
  const from = (...arrivals) => arrivalsFrom(arrivals, selections, 10 * MINUTE).map((a) => a._sourceService);
  assert.deepEqual(from(live('a', 12, -4), bus('copy', 12)), []);
  assert.deepEqual(from(live('a', 12, -4), bus('other', 12), bus('copy', 40)), ['other', 'copy']);
  assert.deepEqual(from(bus('a', 9), bus('a', 10), live('a', 8, 5)), ['a', 'a']);
});

test('a live time covers the scheduled line of the second service up to 7 minutes apart', () => {
  assert.deepEqual(shown(live('a', 10, 0), bus('copy', 17), bus('copy', 18)), ['a 10 live', 'copy 18']);
});

test('departures without a destination are compared by service, route and minute', () => {
  const none = { destination: null };
  assert.deepEqual(shown(bus('a', 10, none), bus('copy', 10, none), bus('copy', 10)), ['a 10', 'copy 10']);
});

test('the route name of the service is compared, not the label made for the screen', () => {
  const label = (service, routeShortName) => bus(service, 10, { routeShortName, _routeName: '2' });
  assert.deepEqual(shown(label('a', '2 - Hempstead'), label('copy', '2')), ['a 10']);
});
