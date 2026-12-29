import assert from 'node:assert/strict';
import { test } from 'node:test';
import { transformSkidsResponse } from '../fetchSkidsDestinationData.ts';

const EIGHT_PM = 20 * 3600;
const stop = { id: '1', name: 'Church Av' };
const ride = (boardTime, alightTime) => ({
  type: 'transit', boardTime, alightTime, headsign: '', stops: [], boardStop: stop, alightStop: stop,
  route: { shortName: 'Q', longName: '', type: 1, mode: 'SUBWAY', serviceId: '1' },
});
const walk = (duration) => ({ type: 'walk', duration, distanceMeters: duration * 1.4 });
const transfer = (duration) => ({ type: 'transfer', duration, fromStop: stop, toStop: stop });

/** What a screen shows for a trip. arrivalTime and duration are the ones Skids sends. */
function shown(trip) {
  const response = {
    results: [{ destinationName: 'Home', destinationCoordinate: { lat: 0, lon: 0 }, reachable: true, ...trip }],
    date: '20261224',
    metadata: { timezone: 'America/New_York' },
  };
  const now = new Date('2026-12-24T20:00:00-05:00');
  const [{ departure, arrival, travel, allItineraries }] = transformSkidsResponse(response, [], now);
  return { departure, arrival, travel, allItineraries };
}

test('arrival and travel include the walk after the last ride', () => {
  const { departure, arrival, travel } = shown({
    legs: [walk(300), ride(EIGHT_PM, EIGHT_PM + 1800), walk(360)], arrivalTime: EIGHT_PM + 1800, duration: 1800,
  });
  assert.deepEqual([departure, arrival, travel], ['8:00 PM', '8:36 PM', '36 min']);
});

test('a last walk too short to be listed still counts', () => {
  const { arrival, travel } = shown({
    legs: [ride(EIGHT_PM, EIGHT_PM + 1800), walk(180)], arrivalTime: EIGHT_PM + 1800, duration: 1800,
  });
  assert.deepEqual([arrival, travel], ['8:33 PM', '33 min']);
});

test('a trip that ends at the last stop keeps its times', () => {
  const { arrival, travel } = shown({
    legs: [walk(300), ride(EIGHT_PM, EIGHT_PM + 1800)], arrivalTime: EIGHT_PM + 1800, duration: 1800,
  });
  assert.deepEqual([arrival, travel], ['8:30 PM', '30 min']);
});

test('only the walk after the last of several rides is added', () => {
  const { arrival, travel } = shown({
    legs: [ride(EIGHT_PM, EIGHT_PM + 600), transfer(300), ride(EIGHT_PM + 1200, EIGHT_PM + 2400), walk(300)],
    arrivalTime: EIGHT_PM + 2400,
    duration: 2400,
  });
  assert.deepEqual([arrival, travel], ['8:45 PM', '45 min']);
});

test('a late ride moves the arrival', () => {
  // The ride boards 2 minutes late and ends 10 minutes late.
  const { departure, arrival, travel } = shown({
    legs: [ride(EIGHT_PM + 120, EIGHT_PM + 2400), walk(360)], arrivalTime: EIGHT_PM + 2400, duration: 2280,
  });
  assert.deepEqual([departure, arrival, travel], ['8:02 PM', '8:46 PM', '44 min']);
});

test('a trip on foot only keeps its times', () => {
  const { departure, arrival, travel } = shown({ legs: [walk(600)], arrivalTime: EIGHT_PM + 600, duration: 600 });
  assert.deepEqual([departure, arrival, travel], ['8:00 PM', '8:10 PM', '10 min']);
});

test('the walk can move the arrival past midnight', () => {
  const start = 23 * 3600 + 1800;
  const { arrival } = shown({ legs: [ride(start, start + 1700), walk(360)], arrivalTime: start + 1700, duration: 1700 });
  assert.equal(arrival, 'Fri 12:04 AM');
});

test('every listed trip includes its own last walk', () => {
  const trip = (end, lastWalk) => ({
    legs: [ride(EIGHT_PM, EIGHT_PM + end), walk(lastWalk)], arrivalTime: EIGHT_PM + end, duration: end,
  });
  const { allItineraries } = shown({ itineraries: [trip(1800, 300), trip(2400, 600)] });
  assert.deepEqual(allItineraries.map((t) => [t.arrival, t.travel]), [['8:35 PM', '35 min'], ['8:50 PM', '50 min']]);
});
