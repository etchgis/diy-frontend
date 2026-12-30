import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { test } from 'node:test';
import { arrivalsFrom } from '../../../utils/uniqueArrivals.ts';

const hooks = registerHooks({
  resolve(name, context, next) {
    if (name === '@/utils/formats' || name === '@/utils/uniqueArrivals') {
      return { url: new URL('../../..' + name.slice(1) + '.ts', import.meta.url).href, shortCircuit: true };
    }
    return next(name, context);
  },
});
const { fetchStopData, rowsToShow, timedArrivals, upcomingArrivals } = await import('../fetchStopData.ts');
hooks.deregister();

const at = (hour, minute, day = 24) => new Date(2026, 11, day, hour, minute).getTime();
const live = (arriveScheduled, arrive) => ({ realtime: true, arriveScheduled, arrive });

function feed(t, arrivals) {
  t.mock.method(globalThis, 'fetch', async () => ({ ok: true, json: async () => ({ arrivals }) }));
  return async (now, options) => {
    t.mock.method(Date, 'now', () => now);
    return (await fetchStopData('stop', 'service', 'org', options)).trains;
  };
}

test('a late train stays past its schedule until its live time passes', async (t) => {
  const rows = feed(t, [live(at(18, 11), at(18, 22))]);
  const [row] = await rows(at(18, 12));
  assert.equal(row.arrivalTime, '6:22 PM');
  assert.equal(row.arrival, '10 min');
  assert.equal(row.arrivalTimestamp, at(18, 22));
  assert.equal(row.arrivalScheduledTimestamp, at(18, 11));
  assert.equal(row.status, 'Delayed');
  assert.equal((await rows(at(18, 22)))[0].status, 'Arriving');
  assert.deepEqual(await rows(at(18, 22) + 1), []);
});

test('an early train leaves before its scheduled time', async (t) => {
  const rows = feed(t, [live(at(18, 22), at(18, 11))]);
  const [row] = await rows(at(18, 5));
  assert.equal(row.arrival, '6 min');
  assert.equal(row.status, 'On Time');
  assert.deepEqual(await rows(at(18, 12)), []);
});

test('an on-time train keeps its minutes and status', async (t) => {
  const [row] = await feed(t, [live(at(18, 11), at(18, 11))])(at(18, 0));
  assert.equal(row.arrival, '11 min');
  assert.equal(row.status, 'On Time');
});

test('scheduled rows keep their clock, minutes, status and cutoff without live data', async (t) => {
  const rows = feed(t, [
    { realtime: false, arriveScheduled: at(18, 11), arrive: at(18, 11) },
    { realtime: false, arriveScheduled: at(18, 11) },
  ]);
  const [row, missing] = await rows(at(18, 0));
  assert.deepEqual(missing, row);
  assert.equal(row.arrivalTime, '6:11 PM');
  assert.equal(row.arrival, '11 min');
  assert.equal(row.status, 'Scheduled');
  assert.equal((await rows(at(18, 11) + 500)).length, 2);
  assert.deepEqual(await rows(at(18, 11) + 501), []);
});

test('the live time decides the day on either side of midnight', async (t) => {
  const today = at(23, 58);
  const tomorrow = at(0, 9, 25);
  const rows = feed(t, [live(today, tomorrow), live(tomorrow, today)]);
  assert.deepEqual((await rows(at(23, 50))).map(r => [r.arrivalTime, r.arrival]), [
    ['12:09 AM', 'Fri 12/25'], ['11:58 PM', '8 min'],
  ]);
  assert.deepEqual((await rows(at(0, 1, 25))).map(r => r.arrival), ['8 min']);
});

test('a second feed cannot bring back an early train even with no minimum', async (t) => {
  const scheduled = at(18, 22);
  const rows = feed(t, [live(scheduled, at(18, 11)), { realtime: false, arriveScheduled: scheduled }]);
  const trains = await rows(at(18, 12), { keepEarlyDepartures: true });
  const services = ['a', 'b'].map(serviceId => ({ serviceId, agencyName: 'Rail' }));
  const arrivals = trains.map((r, i) => ({
    ...r, timestamp: r.arrivalTimestamp, _sourceService: services[i].serviceId,
  }));
  assert.equal(arrivals.length, 2);
  assert.deepEqual(arrivalsFrom(arrivals, services, at(18, 12), true), []);
  assert.deepEqual(arrivalsFrom(arrivals, services, at(18, 17)), []);
});

const minute = 60000;
const start = at(18, 0);
const after = n => start + n * minute;
const row = (scheduled, timestamp, routeShortName = 'A') => ({
  arrivalScheduledTimestamp: scheduled, timestamp: timestamp ?? scheduled,
  isRealtime: timestamp != null, routeShortName, receivedAt: start,
});
const display = (rows, n, minimum = 0, received = 0) =>
  upcomingArrivals(rows.map(r => ({ ...r, receivedAt: after(received) })), after(n), [], minimum, false)
    .map(r => [r.time, r.duration, r.status]);

test('a stopped feed stays live at four and five minutes, uses schedule at six and recovers', () => {
  const rows = [row(after(10), after(21)), row(after(5), after(16), 'B')];
  assert.deepEqual(display(rows, 4), [['6:16 PM', '12 min', 'Delayed'], ['6:21 PM', '17 min', 'Delayed']]);
  assert.deepEqual(display(rows, 5), [['6:16 PM', '11 min', 'Delayed'], ['6:21 PM', '16 min', 'Delayed']]);
  assert.deepEqual(display(rows, 5 + 1000 / minute), [['6:10 PM', '4 min', 'Scheduled']]);
  assert.deepEqual(display(rows, 6), [['6:10 PM', '4 min', 'Scheduled']]);
  assert.deepEqual(display(rows, 10), [['6:10 PM', '0 min', 'Scheduled']]);
  assert.deepEqual(display(rows, 11), []);
  assert.deepEqual(display([row(after(10), after(23))], 12, 0, 12), [['6:23 PM', '11 min', 'Delayed']]);
});

test('an early departure leaves between answers and returns only when the schedule takes over', () => {
  const rows = [row(after(9), after(2))];
  assert.deepEqual(display(rows, 2), [['6:02 PM', '0 min', 'Arriving']]);
  assert.deepEqual(display(rows, 3), []);
  assert.deepEqual(display(rows, 6), [['6:09 PM', '3 min', 'Scheduled']]);
});

test('scheduled minutes tick down, the next row fills the gap, and the list empties', () => {
  const rows = Array.from({ length: 7 }, (_, i) => row(after(i + 1)));
  assert.equal(display(rows, 0).length, 6);
  assert.deepEqual(display(rows, 2)[5], ['6:07 PM', '5 min', 'Scheduled']);
  assert.deepEqual(display(rows, 8), []);
});

test('the minimum follows the displayed time including equality and stale schedules', () => {
  const rows = [row(after(8), after(7))];
  assert.equal(display(rows, 4, 3).length, 1);
  assert.deepEqual(display(rows, 5, 3), []);
  assert.deepEqual(display(rows, 6, 3), []);
  assert.deepEqual(display(rows, 6, 2), [['6:08 PM', '2 min', 'Scheduled']]);
});

test('both columns keep their own rows until their shown times pass', () => {
  const rows = ['left', 'right'].map((id, i) => ({
    ...row(after(8), after(2 + i)), _queryStopId: id,
  }));
  const columns = n => {
    const all = timedArrivals(rows, after(n));
    if (n === 4) assert.deepEqual(upcomingArrivals(rows, after(n), [], 0, true), []);
    return ['left', 'right'].map(id =>
      rowsToShow(all.filter(r => r._queryStopId === id), after(n), [], 0).map(r => r.duration));
  };
  assert.deepEqual(columns(1), [['1 min'], ['2 min']]);
  assert.deepEqual(columns(3), [[], ['0 min']]);
  assert.deepEqual(columns(4), [[], []]);
  assert.deepEqual(columns(6), [['2 min'], ['2 min']]);
});

test('an early departure of one column leaves another departure in the other column', () => {
  const services = ['a', 'b'].map(serviceId => ({ serviceId, agencyName: 'Bus' }));
  const rows = [{ ...row(after(10), after(-1)), _sourceService: 'a' }, { ...row(after(15)), _sourceService: 'b' }];
  const all = timedArrivals(rows, start);
  assert.deepEqual(upcomingArrivals(rows, start, services, 0, true).map(r => r._sourceService), ['b']);
  const column = id => rowsToShow(all.filter(r => r._sourceService === id), start, services, 0).length;
  assert.deepEqual([column('a'), column('b')], [0, 1]);
});

test('a hidden departure is not listed but still takes away its scheduled copy', () => {
  const services = ['a', 'b'].map(serviceId => ({ serviceId, agencyName: 'Rail' }));
  const rows = [
    { ...row(after(10), after(3)), _sourceService: 'a', hidden: true },
    { ...row(after(10)), _sourceService: 'b' },
    { ...row(after(20), null, 'X'), _sourceService: 'a' },
    { ...row(after(25), null, 'Y'), _sourceService: 'a', hidden: true },
  ];
  assert.deepEqual(upcomingArrivals(rows, start, services, 5, false).map(r => r.duration), ['20 min']);
});

test('each row ages from the answer of its own stop', () => {
  const rows = [row(after(10), after(20)), { ...row(after(11), after(21), 'B'), receivedAt: after(6) }];
  assert.deepEqual(upcomingArrivals(rows, after(6), [], 0, false).map(r => r.duration), ['4 min', '15 min']);
});

test('a live train without a usable live time counts by the schedule', async t => {
  for (const arrive of [undefined, null, NaN, 0, 1, 1e16, '1']) {
    const [train] = await feed(t, [live(at(18, 10), arrive)])(at(18, 0));
    assert.deepEqual([train.arrival, train.status, train.isRealtime], ['10 min', 'Scheduled', false]);
  }
});

test('a cached live time just after midnight changes from a day to minutes', () => {
  const rows = [{ ...row(at(23, 59), at(0, 3, 25)), receivedAt: at(23, 58) }];
  const show = now => upcomingArrivals(rows, now, [], 0, false)[0]?.duration;
  assert.equal(show(at(23, 59)), 'Fri 12/25');
  assert.equal(show(at(0, 1, 25)), '2 min');
});

for (const [night, before, clock] of [
  ['March 14', '2027-03-14T01:58:00-05:00', '3:03 AM'],
  ['November 7', '2027-11-07T01:58:00-04:00', '1:03 AM'],
]) {
  test(night + ' in New York counts elapsed minutes across the clock change', async t => {
    const zone = process.env.TZ;
    process.env.TZ = 'America/New_York';
    t.after(() => {
      if (zone === undefined) delete process.env.TZ;
      else process.env.TZ = zone;
    });
    const now = Date.parse(before);
    const train = live(now + minute, now + 5 * minute);
    const [result] = await feed(t, [train])(now);
    assert.equal(result.arrival, '5 min');
    assert.equal(result.arrivalTime, clock);
    const rows = [{ ...row(train.arriveScheduled, train.arrive), receivedAt: now }];
    assert.equal(upcomingArrivals(rows, now + 3 * minute, [], 0, false)[0].duration, '2 min');
  });
}
