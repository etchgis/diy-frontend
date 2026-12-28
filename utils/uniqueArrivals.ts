interface Arrival {
  routeShortName?: string;
  destination?: string | null;
  timestamp?: number;
  arrivalScheduledTimestamp?: number | null;
  isRealtime?: boolean;
  _sourceService?: string;
}

const LIVE_COVERS_SCHEDULED_MS = 7 * 60 * 1000;

const scheduledTime = (arrival: Arrival) => arrival.arrivalScheduledTimestamp ?? arrival.timestamp ?? 0;

export const byScheduledTime = (a: Arrival, b: Arrival) => scheduledTime(a) - scheduledTime(b);

/**
 * Lists each departure once, in order of its scheduled time. Two services can hold the same timetable
 * of one agency, so a slide that asks both of them gets every departure twice; the first service's line
 * is kept. A live time replaces the scheduled one. Buses of different agencies are never compared, and
 * neither are two scheduled buses of one service: those can both be real.
 */
export function uniqueArrivals<T extends Arrival>(
  arrivals: T[],
  selections: Array<{ serviceId: string; agencyName?: string }> = []
): T[] {
  const agencies = new Map(selections.map((s) => [s.serviceId, s.agencyName?.trim().toLowerCase()]));
  const sameDeparture = (a: T, b: T) => {
    if (a.routeShortName !== b.routeShortName || (a.destination ?? '') !== (b.destination ?? '')) return false;
    if (a._sourceService === b._sourceService) return true;
    const agency = agencies.get(a._sourceService ?? '');
    return !!agency && agency === agencies.get(b._sourceService ?? '');
  };

  const live: T[] = [];
  for (const arrival of arrivals) {
    if (!arrival.isRealtime) continue;
    if (!live.some((l) => scheduledTime(l) === scheduledTime(arrival) && sameDeparture(l, arrival))) live.push(arrival);
  }
  const scheduled: T[] = [];
  for (const arrival of arrivals) {
    if (arrival.isRealtime) continue;
    const isLive = live.some(
      (l) => Math.abs(scheduledTime(l) - scheduledTime(arrival)) <= LIVE_COVERS_SCHEDULED_MS && sameDeparture(l, arrival)
    );
    const isCopy = scheduled.some(
      (s) =>
        s._sourceService !== arrival._sourceService &&
        scheduledTime(s) === scheduledTime(arrival) &&
        sameDeparture(s, arrival)
    );
    if (!isLive && !isCopy) scheduled.push(arrival);
  }
  return [...live, ...scheduled].sort(byScheduledTime);
}
