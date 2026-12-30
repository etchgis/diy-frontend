interface Arrival {
  routeShortName?: string;
  /** The route name of the service, when routeShortName holds the label made for the screen. */
  _routeName?: string;
  destination?: string | null;
  timestamp?: number;
  arrivalScheduledTimestamp?: number | null;
  isRealtime?: boolean;
  _sourceService?: string;
}

export interface NamedService {
  serviceId: string;
  agencyName?: string;
}

const LIVE_COVERS_SCHEDULED_MS = 7 * 60 * 1000;

const scheduledTime = (arrival: Arrival) => arrival.arrivalScheduledTimestamp ?? arrival.timestamp ?? 0;

export const byScheduledTime = (a: Arrival, b: Arrival) => scheduledTime(a) - scheduledTime(b);

/** The services of a slide with their agency names. Some saved slides name the agency only on the stop. */
export function namedServices(
  selections: NamedService[] | undefined,
  stops: Array<{ services?: Array<{ id: string; agencyName?: string }> } | null | undefined>
): NamedService[] {
  const onStops = stops.flatMap((stop) =>
    (stop?.services ?? []).map((service) => ({ serviceId: service.id, agencyName: service.agencyName }))
  );
  return [...onStops, ...(selections ?? [])].filter((s) => s.agencyName && s.agencyName !== 'Unknown');
}

function departureMatcher(services: NamedService[]) {
  const agencies = new Map(services.map((s) => [s.serviceId, s.agencyName?.trim().toLowerCase()]));
  const routeName = (arrival: Arrival) => arrival._routeName ?? arrival.routeShortName;
  return (a: Arrival, b: Arrival) => {
    if (routeName(a) !== routeName(b) || (a.destination ?? '') !== (b.destination ?? '')) return false;
    if (a._sourceService === b._sourceService) return true;
    const agency = agencies.get(a._sourceService ?? '');
    return !!agency && agency === agencies.get(b._sourceService ?? '');
  };
}

const isNear = (a: Arrival, b: Arrival) => Math.abs(scheduledTime(a) - scheduledTime(b)) <= LIVE_COVERS_SCHEDULED_MS;

/**
 * Leaves out what comes before the earliest time a slide shows. A bus that is early by its live time is
 * left out with its scheduled line too, so that the line of a second service does not bring it back.
 */
export function arrivalsFrom<T extends Arrival>(
  arrivals: T[], services: NamedService[], earliest = Date.now(), roundScheduled = false
): T[] {
  const sameDeparture = departureMatcher(services);
  const tooSoon = (arrival: T) => {
    const remaining = (arrival.timestamp || 0) - earliest;
    return roundScheduled && !arrival.isRealtime ? Math.round(remaining / 1000) < 0 : remaining < 0;
  };
  const liveTooSoon = arrivals.filter((a) => a.isRealtime && tooSoon(a));
  return arrivals.filter(
    (a) => !tooSoon(a) && (a.isRealtime || !liveTooSoon.some((l) => isNear(l, a) && sameDeparture(l, a)))
  );
}

/**
 * Lists each departure once, in order of its scheduled time. Two services can hold the same timetable
 * of one agency, so a slide that asks both of them gets every departure twice; the first service's line
 * is kept. A live time replaces the scheduled one. Buses of different agencies are never compared, and
 * neither are two scheduled buses of one service: those can both be real.
 */
export function uniqueArrivals<T extends Arrival>(arrivals: T[], services: NamedService[] = []): T[] {
  const sameDeparture = departureMatcher(services);
  const live: T[] = [];
  for (const arrival of arrivals) {
    if (!arrival.isRealtime) continue;
    if (!live.some((l) => scheduledTime(l) === scheduledTime(arrival) && sameDeparture(l, arrival))) live.push(arrival);
  }
  const scheduled: T[] = [];
  for (const arrival of arrivals) {
    if (arrival.isRealtime) continue;
    const isLive = live.some((l) => isNear(l, arrival) && sameDeparture(l, arrival));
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
