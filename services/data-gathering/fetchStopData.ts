import { arrivalsFrom, byScheduledTime, type NamedService, uniqueArrivals } from '@/utils/uniqueArrivals';
import { formatTime } from '@/utils/formats';

const SKIDS_URL = process.env.NEXT_PUBLIC_SKIDS_URL;

// Maximum number of arrivals to display per slide
export const MAX_ARRIVALS_PER_SLIDE = 6;


function findStatus(realtime: boolean, arrive: number, arriveScheduled: number, currentTime: number) {
  const timeDiff = arrive - currentTime;
  const scheduledTimeDiff = arrive - arriveScheduled;
  if (!realtime) {
    return 'Scheduled';
  }
  if (timeDiff < 60000) {
    // 1 minute
    return 'Arriving';
  }
  if (scheduledTimeDiff > 300000) {
    // 5 minutes
    return 'Delayed';
  } else {
    return 'On Time';
  }
}

// Default colors when route colors are not available from API
const DEFAULT_ROUTE_COLOR = '0074D9';
const DEFAULT_ROUTE_TEXT_COLOR = 'FFFFFF';

const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

/**
 * Format arrival as duration for same-day, or day + date for future dates.
 * - Same day: "4 hr 24 min" or "45 min"
 * - Future: "Tue 4/22", "Wed 4/23", etc.
 */
function formatSmartDuration(arrivalTimestamp: number, currentTime: number): string {
  const arrivalDate = new Date(arrivalTimestamp);
  const currentDate = new Date(currentTime);

  // Get calendar dates (midnight) for comparison
  const arrivalDay = new Date(arrivalDate.getFullYear(), arrivalDate.getMonth(), arrivalDate.getDate());
  const currentDay = new Date(currentDate.getFullYear(), currentDate.getMonth(), currentDate.getDate());

  if (arrivalDay.getTime() === currentDay.getTime()) {
    // Same day - show duration
    const durationSeconds = Math.round((arrivalTimestamp - currentTime) / 1000);
    const hours = Math.floor(durationSeconds / 3600);
    const minutes = Math.floor((durationSeconds % 3600) / 60);
    return `${hours > 0 ? `${hours} hr ` : ''}${minutes} min`;
  } else {
    // Future day - show day name + date (e.g., "Tue 4/22")
    const dayName = DAY_NAMES[arrivalDate.getDay()];
    const month = arrivalDate.getMonth() + 1;
    const day = arrivalDate.getDate();
    return `${dayName} ${month}/${day}`;
  }
}

/** The rows of one list that a slide still shows, given the minimum number of minutes set for it. */
export function rowsToShow(rows: any[], now: number, services: NamedService[], minimum: number) {
  return arrivalsFrom(rows, services, now + minimum * 60000, !minimum);
}

/** The rows of the last answer as they read now. A live time counts for five minutes, then the schedule does. */
export function timedArrivals(rows: any[], now: number) {
  return rows.map(row => {
    const isRealtime = row.isRealtime && now - row.receivedAt <= 5 * 60000;
    const scheduled = row.arrivalScheduledTimestamp;
    const timestamp = isRealtime ? row.timestamp : scheduled;
    return {
      ...row,
      timestamp,
      isRealtime,
      time: formatTime(timestamp),
      duration: formatSmartDuration(timestamp, now),
      status: findStatus(isRealtime, timestamp, scheduled, now),
    };
  });
}

/**
 * The rows still to come. A hidden row belongs to a route or destination the slide leaves out: it only
 * takes away the scheduled copy of a bus that has left. With two columns these are the rows of both, each
 * judged alone, because an early bus of one column must not take away a bus of the other.
 */
export function upcomingArrivals(
  rows: any[], now: number, services: NamedService[], minimum: number, columns: boolean
) {
  const timed = timedArrivals(rows, now);
  if (columns) return timed.filter(row => rowsToShow([row], now, services, minimum).length).sort(byScheduledTime);
  const left = rowsToShow(timed, now, services, minimum).filter(row => !row.hidden);
  return uniqueArrivals(left, services).slice(0, MAX_ARRIVALS_PER_SLIDE);
}

// A live time more than a day from the schedule is not a usable time.
const isLive = (train: any): boolean => !!train.realtime && typeof train.arrive === 'number' &&
  Math.abs(train.arrive - train.arriveScheduled) <= 86400000;

const shownTime = (train: any): number => isLive(train) ? train.arrive : train.arriveScheduled;

function formatBusData(data: any, keepEarlyDepartures: boolean) {
  const currentTime = Date.now();
  const stationName = (data.name || '').toLowerCase().trim();

  const arrivals = data.arrivals.filter((train: any) => {
    const time = shownTime(train);
    if (isLive(train)) {
      // Keep early departures until we can remove their scheduled copies.
      if (time < currentTime && !(keepEarlyDepartures && train.arriveScheduled >= currentTime)) return false;
    } else if (Math.round((time - currentTime) / 1000) < 0) return false;
    // Filter out trains terminating at this station (headsign matches station name)
    const headsign = (train.headsign || '').toLowerCase().trim();
    if (headsign && headsign === stationName) return false;
    return true;
  });

  // Authoritative, schedule-derived set of routes serving this stop (skids `routes`).
  // Time-independent, so it includes peak-only/express routes with no upcoming trips.
  const servingRoutes = (data.routes || []).map((r: any) => ({
    id: r.id ?? r.routeId,
    shortName: r.shortName ?? r.id ?? r.routeId,
    longName: r.longName ?? '',
    color: r.color ?? '',
    textColor: r.textColor ?? '',
  }));

  return {
    station: data.name,
    routes: servingRoutes,
    trains: arrivals.map((train: any) => ({
      destination: (() => {
        const headsign = (train.headsign || '').trim();
        const shortName = (train.shortName || '').trim();
        const parseMidSegments = (s: string) => {
          const parts = s.split(' - ');
          return parts.length >= 3 ? parts.slice(1, -1).join(' - ') : parts[parts.length - 1] || '';
        };
        // headsign is empty — parse route name if it has the "Route X - A - B - Terminal" format
        if (!headsign) {
          return shortName.includes(' - ') ? parseMidSegments(shortName) : null;
        }
        // headsign is identical to shortName — same situation
        if (headsign === shortName) {
          return shortName.includes(' - ') ? parseMidSegments(shortName) : headsign;
        }
        // headsign IS the full route name (e.g. "Route 2 - A - B - C") while shortName is just "Route 2"
        if (shortName && headsign.startsWith(shortName + ' - ')) {
          return parseMidSegments(headsign);
        }
        // Normal headsign (e.g. "Flushing", "Jamaica - Far Rockaway") — use as-is
        return headsign;
      })(),
      tripId: train.id || '',
      routeId: train.routeId || train.id?.split(':')[0] || '',
      agencyShortName: train.shortName,
      routeShortName: (() => {
        const raw = train.shortName || train.routeId || train.id?.split(':')[0] || '';
        return raw.includes(' - ') ? raw.split(' - ')[0] : raw;
      })(),
      routeLongName: (() => {
        const id = train.routeId || train.id?.split(':')[0] || '';
        const trainCode = (() => {
          const raw = train.shortName || id;
          return raw.includes(' - ') ? raw.split(' - ')[0] : raw;
        })();
        const matched =
          servingRoutes.find((r: any) => r.id === id) ||
          servingRoutes.find((r: any) => {
            const rCode = r.shortName?.includes(' - ') ? r.shortName.split(' - ')[0] : r.shortName;
            return rCode === trainCode;
          });
        if (!matched?.longName) return '';
        // Strip all code-prefix segments: "52A - Central Islip..." → "Central Islip..."
        return (matched.longName as string)
          .split(' - ')
          .filter((p: string) => p.trim() !== trainCode)
          .join(' - ')
          .trim();
      })(),
      routeType: train.routeType,
      routeColor: train.color || DEFAULT_ROUTE_COLOR,
      routeTextColor: train.textColor || DEFAULT_ROUTE_TEXT_COLOR,
      arrivalTime: formatTime(Math.round(shownTime(train))),
      arrivalTimestamp: Math.round(shownTime(train)),
      arrivalScheduledTimestamp: Math.round(train.arriveScheduled),
      isRealtime: isLive(train),
      arrival: formatSmartDuration(shownTime(train), currentTime),
      status: findStatus(isLive(train), shownTime(train), train.arriveScheduled, currentTime),
    })),
  };
}

async function fetchStopById(stopId: string, serviceId: string, organizationId: string) {
  // `timestamp` is a flag, not a value: skids only tests whether it parses as a number
  // (routers/feed.ts wantArrivals) and takes the arrivals clock from its own server-side
  // clock. Keep it CONSTANT. Date.now() made every URL unique, and because this request
  // carries non-safelisted headers it needs a CORS preflight - which the browser caches
  // per-URL, so a unique URL meant an extra OPTIONS round trip on every poll (preflights
  // were ~45% of all skids traffic). Freshness comes from the endpoint's
  // Cache-Control: no-store, not from URL uniqueness.
  const url = `${SKIDS_URL}/feed/${encodeURIComponent(serviceId)}/stops/${encodeURIComponent(stopId)}?timestamp=1&n=20&nysdot=true`;
  return fetch(url, {
    method: 'GET',
    headers: {
      'Content-Type': 'application/json',
      'X-Organization-Id': organizationId,
      'X-Skids-Route-Key': serviceId,
    },
  });
}

export async function fetchStopData(
  stopId: string,
  serviceId: string,
  organizationId: string,
  { keepEarlyDepartures = false } = {}
) {
  let response: Response;
  try {
    response = await fetchStopById(stopId, serviceId, organizationId);
  } catch {
    throw new Error('Network error fetching stop data');
  }

  // If the stop ID has no directional suffix and the API rejects it,
  // automatically retry with N and S variants
  if (response.status === 400 && !/[NSEW]$/.test(stopId)) {
    const fallbacks = [`${stopId}N`, `${stopId}S`];
    for (const fallbackId of fallbacks) {
      const fallbackResponse = await fetchStopById(fallbackId, serviceId, organizationId);
      if (fallbackResponse.ok) {
        response = fallbackResponse;
        break;
      }
    }
  }

  if (!response.ok) {
    if (response.status >= 400 && response.status < 500) {
      return undefined;
    }
    throw new Error(`Failed to fetch stop data: ${response.status} ${response.statusText}`);
  }

  const result = await response.json();
  return formatBusData(result, keepEarlyDepartures);
}
