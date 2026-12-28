// A loop route calls at a stop more than once in one trip, most often at its first stop, which is also its
// last. Such a stop gets one timetable column for each call.

interface Call {
  tripId: string;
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
 * Trips are returned in the order of their first time, each with its departures by column key.
 */
export function buildTimetable<S extends { id: string }, D extends Call>(stops: S[], calls: StopCalls<D>[]) {
  const known = new Set(stops.map(s => s.id));
  const trips = new Map<string, Array<{ stopId: string; departure: D }>>();
  for (const { stopId, departures } of calls) {
    if (!known.has(stopId)) continue;
    for (const departure of departures) {
      if (!trips.has(departure.tripId)) trips.set(departure.tripId, []);
      trips.get(departure.tripId)!.push({ stopId, departure });
    }
  }
  for (const trip of trips.values()) trip.sort((a, b) => a.departure.departTime - b.departure.departTime);

  const columns: Column<S>[] = stops.map(stop => ({ stop, key: stop.id }));
  // The longest trips go first, so that the added columns follow the order of a complete trip.
  for (const trip of [...trips.values()].sort((a, b) => b.length - a.length)) {
    const count = new Map<string, number>();
    let previous = -1;
    for (const { stopId } of trip) {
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

  const rows = [...trips].map(([tripId, trip]) => {
    const cells = new Map<string, D>();
    // Placed from the last call back, because a trip that is under way has lost its first calls.
    let before = columns.length;
    for (let i = trip.length - 1; i >= 0; i--) {
      const free = columns
        .map((column, index) => ({ column, index }))
        .filter(c => c.column.stop.id === trip[i].stopId && !cells.has(c.column.key));
      const place = free.filter(c => c.index < before).pop() ?? free.pop();
      if (!place) continue;
      cells.set(place.column.key, trip[i].departure);
      before = place.index;
    }
    return { tripId, firstTime: trip[0].departure.departTime, cells };
  });
  rows.sort((a, b) => a.firstTime - b.firstTime);

  return { columns, rows };
}

/**
 * The departures that end a trip at a stop where the trip also called earlier. A rider cannot board them,
 * so a list of next departures leaves them out.
 */
export function loopEndArrivals<D extends Call>(rows: Array<{ cells: Map<string, D> }>) {
  // The longest trip is a complete one, so its last call shows which column ends a trip. The stop list can
  // go on past that column with stops of other trip patterns.
  const longest = [...rows].sort((a, b) => b.cells.size - a.cells.size)[0];
  const end = [...longest?.cells ?? []].sort((a, b) => b[1].departTime - a[1].departTime)[0]?.[0];
  return new Set(end?.includes('#') ? rows.flatMap(row => row.cells.get(end) ?? []) : []);
}
