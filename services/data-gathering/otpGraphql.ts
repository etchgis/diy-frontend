// Walking speed is 1.25 meters per second in both queries.
export const PLAN_TRANSIT_QUERY = `query PlanTransit($origin: PlanCoordinateInput!, $destination: PlanCoordinateInput!, $dateTime: OffsetDateTime!, $first: Int!, $searchWindow: Duration, $transit: [PlanTransitModePreferenceInput!]) {
  planConnection(origin: {location: {coordinate: $origin}}, destination: {location: {coordinate: $destination}}, dateTime: {earliestDeparture: $dateTime}, first: $first, searchWindow: $searchWindow, modes: {directOnly: false, transit: {transit: $transit}}, preferences: {street: {walk: {speed: 1.25}}}) {
    edges { node { start end duration numberOfTransfers walkDistance
      legs { mode duration distance transitLeg
        start { scheduledTime } end { scheduledTime }
        from { name lat lon } to { name lat lon }
        legGeometry { points }
        headsign
        route { shortName longName color textColor agency { gtfsId name } }
        trip { tripShortName }
      } } } } }`;

export const PLAN_WALK_QUERY = `query PlanWalk($origin: PlanCoordinateInput!, $destination: PlanCoordinateInput!, $dateTime: OffsetDateTime!, $searchWindow: Duration) {
  planConnection(origin: {location: {coordinate: $origin}}, destination: {location: {coordinate: $destination}}, dateTime: {earliestDeparture: $dateTime}, first: 1, searchWindow: $searchWindow, modes: {directOnly: true, direct: [WALK]}, preferences: {street: {walk: {speed: 1.25}}}) {
    edges { node { start end duration numberOfTransfers walkDistance
      legs { mode duration distance transitLeg
        start { scheduledTime } end { scheduledTime }
        from { name lat lon } to { name lat lon }
        legGeometry { points }
        headsign
        route { shortName longName color textColor agency { gtfsId name } }
        trip { tripShortName }
      } } } } }`;

const DEFAULT_TRANSIT_MODES = ["BUS", "SUBWAY", "RAIL", "TRAM"];

const ALLOWED_TRANSIT_MODES = new Set([
  "BUS",
  "SUBWAY",
  "RAIL",
  "TRAM",
  "FERRY",
  "CABLE_CAR",
  "GONDOLA",
  "FUNICULAR",
  "MONORAIL",
  "TROLLEYBUS",
]);

export interface OtpQueryOptions {
  fromPlace: string;
  toPlace: string;
  allowedModes?: string[];
  maxWalkDistance?: number;
  when?: Date;
}

type FetchLike = (
  input: string,
  init?: {
    method?: string;
    headers?: Record<string, string>;
    body?: string;
  }
) => Promise<{
  ok: boolean;
  status: number;
  text: () => Promise<string>;
  json: () => Promise<any>;
}>;

// Parse a "lat,lon" coordinate string into numeric latitude and longitude values.
export function parseLatLon(place: string): { latitude: number; longitude: number } {
  if (typeof place !== "string") {
    throw new Error("Invalid coordinate string: expected a string");
  }
  const parts = place.split(",");
  if (parts.length !== 2) {
    throw new Error(`Invalid coordinate string: "${place}"`);
  }
  const latStr = parts[0].trim();
  const lonStr = parts[1].trim();
  if (!latStr || !lonStr) {
    throw new Error(`Invalid coordinate string: "${place}"`);
  }
  const latitude = Number(latStr);
  const longitude = Number(lonStr);
  if (
    !Number.isFinite(latitude) ||
    !Number.isFinite(longitude) ||
    latitude < -90 ||
    latitude > 90 ||
    longitude < -180 ||
    longitude > 180
  ) {
    throw new Error(`Invalid coordinate values: "${place}"`);
  }
  return { latitude, longitude };
}

// True when the allowed modes leave room for any transit mode (no list, or at least one non-walk mode).
export function wantsTransit(allowedModes?: string[]): boolean {
  if (!Array.isArray(allowedModes) || allowedModes.length === 0) {
    return true;
  }
  return allowedModes.some(
    (rawMode) =>
      typeof rawMode === "string" && ALLOWED_TRANSIT_MODES.has(rawMode.trim().toUpperCase())
  );
}

// True when at least one leg of the itinerary is on a transit vehicle.
export function hasTransitLeg(itinerary: any): boolean {
  return Array.isArray(itinerary?.legs) && itinerary.legs.some((leg: any) => leg?.transitLeg === true);
}

// Drop itineraries that walk farther than maxWalkDistance meters. No limit keeps everything.
export function limitWalking(itineraries: any[], maxWalkDistance?: number): any[] {
  if (maxWalkDistance == null || !Number.isFinite(maxWalkDistance)) {
    return itineraries;
  }
  return itineraries.filter((it) => Number(it?.walkDistance ?? 0) <= maxWalkDistance);
}

// Build the OTP2 transit mode preference list from optional allowed mode names.
export function transitModesFor(allowedModes?: string[]): Array<{ mode: string }> {
  if (!Array.isArray(allowedModes) || allowedModes.length === 0) {
    return DEFAULT_TRANSIT_MODES.map((mode) => ({ mode }));
  }

  const seen = new Set<string>();
  const filtered: string[] = [];
  for (const rawMode of allowedModes) {
    if (typeof rawMode !== "string") continue;
    const mode = rawMode.trim().toUpperCase();
    if (mode === "WALK" || !ALLOWED_TRANSIT_MODES.has(mode) || seen.has(mode)) {
      continue;
    }
    seen.add(mode);
    filtered.push(mode);
  }

  const modes = filtered.length > 0 ? filtered : DEFAULT_TRANSIT_MODES;
  return modes.map((mode) => ({ mode }));
}

function parseEpochMs(iso: unknown): number {
  if (typeof iso !== "string" || !iso) {
    return 0;
  }
  const ms = Date.parse(iso);
  return Number.isNaN(ms) ? 0 : ms;
}

function cleanText(value: unknown): string {
  if (typeof value !== "string") {
    return "";
  }
  return value.trim().length > 0 ? value : "";
}

function stripLeadingHash(value: unknown): string {
  if (typeof value !== "string") {
    return "";
  }
  return value.trim().replace(/^#+/, "");
}

function stripFeedPrefix(gtfsId: unknown): string {
  if (typeof gtfsId !== "string") {
    return "";
  }
  const trimmed = gtfsId.trim();
  if (!trimmed) {
    return "";
  }
  const colonIndex = trimmed.indexOf(":");
  return colonIndex >= 0 ? trimmed.slice(colonIndex + 1) : trimmed;
}

// Format a Date as an ISO-8601 timestamp with the local UTC offset.
function formatOffsetDateTime(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  const year = date.getFullYear();
  const month = pad(date.getMonth() + 1);
  const day = pad(date.getDate());
  const hours = pad(date.getHours());
  const minutes = pad(date.getMinutes());
  const seconds = pad(date.getSeconds());
  const offsetMinutes = -date.getTimezoneOffset();
  const sign = offsetMinutes >= 0 ? "+" : "-";
  const absOffset = Math.abs(offsetMinutes);
  const offsetHours = pad(Math.floor(absOffset / 60));
  const offsetMins = pad(absOffset % 60);
  return `${year}-${month}-${day}T${hours}:${minutes}:${seconds}${sign}${offsetHours}:${offsetMins}`;
}

function convertLeg(leg: any): Record<string, any> {
  const converted: Record<string, any> = {
    mode: leg?.mode ?? "",
    duration: Number(leg?.duration ?? 0),
    distance: Number(leg?.distance ?? 0),
    startTime: parseEpochMs(leg?.start?.scheduledTime),
    endTime: parseEpochMs(leg?.end?.scheduledTime),
    from: {
      name: leg?.from?.name ?? "",
      lat: leg?.from?.lat,
      lon: leg?.from?.lon,
    },
    to: {
      name: leg?.to?.name ?? "",
      lat: leg?.to?.lat,
      lon: leg?.to?.lon,
    },
    legGeometry: {
      points: typeof leg?.legGeometry?.points === "string" ? leg.legGeometry.points : "",
    },
    headsign: leg?.headsign ?? null,
    transitLeg: Boolean(leg?.transitLeg),
  };

  if (converted.transitLeg) {
    const shortName = cleanText(leg?.route?.shortName);
    const longName = cleanText(leg?.route?.longName);
    converted.route = shortName || longName || "";
    if (shortName) {
      converted.routeShortName = shortName;
    }
    if (longName) {
      converted.routeLongName = longName;
    }
    const routeColor = stripLeadingHash(leg?.route?.color);
    if (routeColor) {
      converted.routeColor = routeColor;
    }
    const routeTextColor = stripLeadingHash(leg?.route?.textColor);
    if (routeTextColor) {
      converted.routeTextColor = routeTextColor;
    }
    const agencyName = cleanText(leg?.route?.agency?.name);
    if (agencyName) {
      converted.agencyName = agencyName;
    }
    const agencyId = stripFeedPrefix(leg?.route?.agency?.gtfsId);
    if (agencyId) {
      converted.agencyId = agencyId;
    }
    const tripShortName = cleanText(leg?.trip?.tripShortName);
    if (tripShortName) {
      converted.tripShortName = tripShortName;
    }
  }

  return converted;
}

// Convert OTP2 planConnection edges into flat itinerary objects for the app.
export function convertEdges(connection: any): any[] {
  const edges = connection?.edges;
  if (!Array.isArray(edges)) {
    return [];
  }

  const itineraries: any[] = [];
  for (const edge of edges) {
    const node = edge?.node;
    if (!node) continue;
    const rawLegs = Array.isArray(node.legs) ? node.legs : [];
    itineraries.push({
      duration: Number(node.duration ?? 0),
      startTime: parseEpochMs(node.start),
      endTime: parseEpochMs(node.end),
      walkDistance: Number(node.walkDistance ?? 0),
      transfers: Number(node.numberOfTransfers ?? 0),
      legs: rawLegs.map(convertLeg),
    });
  }
  return itineraries;
}

// Fetch transit itineraries from an OTP2 GraphQL endpoint.
export async function fetchOtpItineraries(
  url: string,
  options: OtpQueryOptions,
  fetchImpl: FetchLike = fetch
): Promise<any[]> {
  const { fromPlace, toPlace, allowedModes, maxWalkDistance, when } = options;
  // The walking limit is applied by the caller with limitWalking.
  void maxWalkDistance;

  const variables = {
    origin: parseLatLon(fromPlace),
    destination: parseLatLon(toPlace),
    dateTime: formatOffsetDateTime(when ?? new Date()),
    // Ask for more when a walking limit will filter some results out afterwards.
    first: maxWalkDistance != null ? 10 : 5,
    searchWindow: "PT6H",
    transit: transitModesFor(allowedModes),
  };

  const response = await fetchImpl(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ query: PLAN_TRANSIT_QUERY, variables }),
  });

  if (!response.ok) {
    const bodyText = await response.text();
    throw new Error(`OTP GraphQL HTTP ${response.status}: ${bodyText}`);
  }

  const payload = await response.json();
  if (Array.isArray(payload?.errors) && payload.errors.length > 0) {
    const firstMessage =
      payload.errors[0]?.message || JSON.stringify(payload.errors[0]);
    throw new Error(`OTP GraphQL error: ${firstMessage}`);
  }

  // OTP2 also returns a walk-only itinerary among the results; the walk-only query handles walking.
  return convertEdges(payload?.data?.planConnection).filter(hasTransitLeg);
}

// Fetch a single walk-only itinerary from OTP2, returning null on any failure.
export async function fetchOtpWalkItinerary(
  url: string,
  options: OtpQueryOptions,
  fetchImpl: FetchLike = fetch
): Promise<any | null> {
  try {
    const { fromPlace, toPlace, maxWalkDistance, when } = options;
    // The walking limit is applied by the caller with limitWalking.
    void maxWalkDistance;

    const variables = {
      origin: parseLatLon(fromPlace),
      destination: parseLatLon(toPlace),
      dateTime: formatOffsetDateTime(when ?? new Date()),
      searchWindow: "PT6H",
    };

    const response = await fetchImpl(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ query: PLAN_WALK_QUERY, variables }),
    });

    if (!response.ok) {
      return null;
    }

    const payload = await response.json();
    if (Array.isArray(payload?.errors) && payload.errors.length > 0) {
      return null;
    }

    const itineraries = convertEdges(payload?.data?.planConnection);
    return itineraries.length > 0 ? itineraries[0] : null;
  } catch {
    return null;
  }
}

// Collect the itineraries the app chooses from: transit trips (when the allowed modes allow
// transit) plus a walk-only trip when walking is allowed, it takes under 20 minutes and it is
// within the walking limit. Throws when nothing is left.
export async function collectItineraries(
  url: string,
  options: OtpQueryOptions,
  fetchImpl: FetchLike = fetch
): Promise<any[]> {
  const { allowedModes, maxWalkDistance } = options;
  const transit = wantsTransit(allowedModes)
    ? limitWalking(await fetchOtpItineraries(url, options, fetchImpl), maxWalkDistance)
    : [];
  const all: any[] = [...transit];

  const walkAllowed = !allowedModes || allowedModes.includes("WALK");
  if (walkAllowed) {
    const walk = await fetchOtpWalkItinerary(url, options, fetchImpl);
    const [withinLimit] = limitWalking(walk ? [walk] : [], maxWalkDistance);
    if (withinLimit && withinLimit.duration < 1200) {
      all.push(withinLimit);
    }
  }

  if (all.length === 0) {
    throw new Error("There is currently no good trip for this destination.");
  }
  return all;
}
