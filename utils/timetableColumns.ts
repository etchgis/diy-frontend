// A loop route calls at a stop more than once in one trip, most often at its first stop, which is also its
// last. Such a stop gets one timetable column for each call.

interface Call {
  tripId: string;
  headsign?: string;
  departTime: number;
}

interface StopCalls<D> {
  stopId: string;
  departures: D[];
}

export interface Column<S> {
  stop: S;
  key: string;
}

/**
 * Builds the columns for a list of stops, and places each departure of each trip in one of them.
 *
 * A trip is ordered by one of its times: the time at the first stop in the service's answer that
 * the trip calls at. For a trip that calls at a stop twice it is the time in the first filled column, because
 * the answer can give such a trip's last call first.
 *
 * A trip stays listed until that same time has passed. A trip that calls at a stop twice stays until its last
 * departure in a shown column has passed, because riders further along the loop can still board it.
 */
export function buildTimetable<S extends { id: string }, D extends Call>(stops: S[], calls: StopCalls<D>[]) {
  // Each trip with its calls, in the order of the service's answer
  const answered = new Map<string, Array<{ stopId: string; departure: D }>>();
  for (const { stopId, departures } of calls) {
    for (const departure of departures) {
      if (!answered.has(departure.tripId)) answered.set(departure.tripId, []);
      answered.get(departure.tripId)!.push({ stopId, departure });
    }
  }
  const known = new Set(stops.map(s => s.id));
  const trips = [...answered].map(([tripId, list]) => ({ tripId, first: list[0].departure, calls: inTripOrder(list) }));

  const columns: Column<S>[] = stops.map(stop => ({ stop, key: stop.id }));
  // The longest trips go first, so that the added columns follow the order of a complete trip.
  for (const trip of [...trips].sort((a, b) => b.calls.length - a.calls.length)) {
    const count = new Map<string, number>();
    let previous = -1;
    for (const { stopId } of trip.calls) {
      if (!known.has(stopId)) continue;
      const n = (count.get(stopId) ?? 0) + 1;
      count.set(stopId, n);
      const own = columns.filter(c => c.stop.id === stopId);
      if (own.length >= n) {
        previous = columns.indexOf(own[n - 1]);
      } else {
        columns.splice(++previous, 0, { stop: own[0].stop, key: `${stopId}#${n}` });
      }
    }
  }
  const rows = trips.map(trip => {
    const cells = new Map<string, D>();
    let previous = -1;
    for (const { stopId, departure } of trip.calls) {
      const free = columns
        .map((column, index) => ({ column, index }))
        .filter(c => c.column.stop.id === stopId && !cells.has(c.column.key));
      const place = free.find(c => c.index > previous) ?? free[0];
      if (!place) continue;
      cells.set(place.column.key, departure);
      previous = place.index;
    }
    const leftmost = columns.find(c => cells.has(c.key));
    const repeats = new Set(trip.calls.map(c => c.stopId)).size < trip.calls.length;
    const time = (repeats && leftmost ? cells.get(leftmost.key)! : trip.first).departTime;
    // A trip that ends at a stop where it called before arrives there, and a rider cannot board it.
    const last = trip.calls[trip.calls.length - 1];
    const arrival = trip.calls.slice(0, -1).some(c => c.stopId === last.stopId) ? last.departure : undefined;
    return { tripId: trip.tripId, headsign: trip.first.headsign, time, repeats, cells, arrival };
  });
  rows.sort((a, b) => a.time - b.time);

  return { columns, rows };
}

// The calls of one trip by time. A call listed twice for the same minute counts once. Of two calls in the same minute, a second call at a stop goes last, so that
// a trip that ends where it started does not seem to end before the stop ahead of it.
function inTripOrder<C extends { stopId: string; departure: Call }>(calls: C[]): C[] {
  const once = new Map(calls.map(c => [`${c.stopId} ${c.departure.departTime}`, c]));
  const left = [...once.values()].sort((a, b) => a.departure.departTime - b.departure.departTime);
  const ordered: C[] = [];
  const called = new Set<string>();
  while (left.length > 0) {
    const time = left[0].departure.departTime;
    const fresh = left.findIndex(c => c.departure.departTime === time && !called.has(c.stopId));
    const [next] = left.splice(Math.max(fresh, 0), 1);
    called.add(next.stopId);
    ordered.push(next);
  }
  return ordered;
}

/**
 * The trips that riders can still board in the columns that are shown. A wall screen has room for only the
 * first columns. When no trip is left, the whole list is returned: it is for the next day, or every bus
 * still running has passed the shown columns.
 */
export function upcomingRows<D extends Call, R extends { time: number; repeats: boolean; cells: Map<string, D>; arrival?: D }>(
  rows: R[], now: number, shown: Array<{ key: string }>,
): R[] {
  const upcoming = rows.filter(row => row.repeats
    ? shown.some(({ key }) => {
      const departure = row.cells.get(key);
      return departure !== undefined && departure !== row.arrival && departure.departTime >= now;
    })
    : row.time >= now);
  return upcoming.length > 0 ? upcoming : rows;
}

/** The departures that are arrivals at the end of a loop, which a list of next departures leaves out. */
export function loopEndArrivals<D>(rows: Array<{ arrival?: D }>) {
  return new Set(rows.flatMap(row => row.arrival ?? []));
}
