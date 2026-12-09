import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import {
  PLAN_TRANSIT_QUERY,
  PLAN_WALK_QUERY,
  parseLatLon,
  transitModesFor,
  convertEdges,
  fetchOtpItineraries,
  fetchOtpWalkItinerary,
  wantsTransit,
  hasTransitLeg,
  limitWalking,
  collectItineraries,
} from "./otpGraphql.ts";

const busFixture = JSON.parse(
  fs.readFileSync(
    new URL("./__fixtures__/otp2-response-bus.json", import.meta.url),
    "utf8"
  )
);

const lirrFixture = JSON.parse(
  fs.readFileSync(
    new URL("./__fixtures__/otp2-response-lirr.json", import.meta.url),
    "utf8"
  )
);

const planQueryFixture = fs.readFileSync(
  new URL("./__fixtures__/otp2-plan-query.graphql", import.meta.url),
  "utf8"
);

test("query constants match expected OTP2 GraphQL shapes", () => {
  assert.equal(PLAN_TRANSIT_QUERY.trim(), planQueryFixture.trim());
  assert.match(PLAN_WALK_QUERY, /modes:\s*\{directOnly:\s*true,\s*direct:\s*\[WALK\]\}/);
  assert.match(PLAN_WALK_QUERY, /first:\s*1/);
  assert.doesNotMatch(PLAN_WALK_QUERY, /\$transit/);
});

test("parseLatLon parses valid coordinate strings", () => {
  assert.deepEqual(parseLatLon("42.6526,-73.7562"), {
    latitude: 42.6526,
    longitude: -73.7562,
  });
  assert.deepEqual(parseLatLon(" 40.7128 , -74.006 "), {
    latitude: 40.7128,
    longitude: -74.006,
  });
});

test("parseLatLon throws on invalid coordinate strings", () => {
  const badInputs = [
    "",
    "42.6526",
    "42.6526,",
    ", -73.7562",
    "abc,-73.7562",
    "42.6526,-73.7562,10",
    "95.0,-73.7562",
    "42.6526,-190.0",
    null,
  ];
  for (const input of badInputs) {
    assert.throws(() => parseLatLon(input), Error);
  }
});

test("transitModesFor handles defaults, filtering, and WALK-only fallback", () => {
  const expectedDefault = [
    { mode: "BUS" },
    { mode: "SUBWAY" },
    { mode: "RAIL" },
    { mode: "TRAM" },
  ];
  assert.deepEqual(transitModesFor(), expectedDefault);
  assert.deepEqual(transitModesFor([]), expectedDefault);
  assert.deepEqual(transitModesFor(["WALK"]), expectedDefault);
  assert.deepEqual(transitModesFor(["WALK", "UNKNOWN_MODE"]), expectedDefault);

  assert.deepEqual(
    transitModesFor(["bus", "WALK", "ferry", "BOGUS", "RAIL", "BUS"]),
    [{ mode: "BUS" }, { mode: "FERRY" }, { mode: "RAIL" }]
  );
});

test("convertEdges converts bus fixture into app itinerary shape", () => {
  const itineraries = convertEdges(busFixture.data.planConnection);
  assert.equal(itineraries.length, 2);

  const walkOnly = itineraries[0];
  assert.equal(walkOnly.duration, 1454);
  assert.equal(typeof walkOnly.startTime, "number");
  assert.equal(walkOnly.startTime, Date.parse("2026-12-09T09:00:00-05:00"));
  assert.equal(walkOnly.endTime, Date.parse("2026-12-09T09:24:14-05:00"));
  assert.equal(walkOnly.walkDistance, 1879.23);
  assert.equal(walkOnly.transfers, 0);
  assert.equal(walkOnly.legs.length, 1);
  assert.equal(walkOnly.legs[0].mode, "WALK");
  assert.equal(walkOnly.legs[0].transitLeg, false);
  assert.equal("routeShortName" in walkOnly.legs[0], false);
  assert.equal("route" in walkOnly.legs[0], false);
  assert.equal(
    walkOnly.legs[0].legGeometry.points,
    busFixture.data.planConnection.edges[0].node.legs[0].legGeometry.points
  );

  const busTrip = itineraries[1];
  assert.equal(busTrip.duration, 595);
  assert.deepEqual(
    busTrip.legs.map((leg) => leg.mode),
    ["WALK", "BUS", "WALK"]
  );

  const busLeg = busTrip.legs[1];
  assert.equal(busLeg.transitLeg, true);
  assert.equal(busLeg.route, "13");
  assert.equal(busLeg.routeShortName, "13");
  assert.equal(busLeg.routeLongName, "New Scotland Avenue");
  assert.equal(busLeg.routeColor, "123573");
  assert.equal(busLeg.routeTextColor, "FFFFFF");
  assert.equal(busLeg.agencyName, "CDTA");
  assert.equal(busLeg.agencyId, "1");
  assert.equal(busLeg.agencyId.includes(":"), false);
  assert.equal("tripShortName" in busLeg, false);
  assert.equal(
    busLeg.legGeometry.points,
    busFixture.data.planConnection.edges[1].node.legs[1].legGeometry.points
  );
  assert.equal("routeShortName" in busTrip.legs[0], false);
  assert.equal("routeShortName" in busTrip.legs[2], false);
});

test("convertEdges converts LIRR fixture and handles missing routeShortName", () => {
  const itineraries = convertEdges(lirrFixture.data.planConnection);
  assert.equal(itineraries.length, 2);

  const direct = itineraries[0];
  assert.equal(direct.duration, 4541);
  assert.equal(typeof direct.startTime, "number");
  assert.equal(direct.transfers, 0);
  assert.deepEqual(
    direct.legs.map((leg) => leg.mode),
    ["WALK", "RAIL", "WALK"]
  );

  const railLeg = direct.legs[1];
  assert.equal(railLeg.transitLeg, true);
  assert.equal(railLeg.route, "Port Jefferson Branch");
  assert.equal("routeShortName" in railLeg, false);
  assert.equal(railLeg.routeLongName, "Port Jefferson Branch");
  assert.equal(railLeg.routeColor, "006EC7");
  assert.equal(railLeg.routeTextColor, "FFFFFF");
  assert.equal(railLeg.agencyName, "Long Island Rail Road");
  assert.equal(railLeg.agencyId, "LI");
  assert.equal(railLeg.agencyId.includes(":"), false);
  assert.equal(railLeg.tripShortName, "614");
  assert.equal(
    railLeg.legGeometry.points,
    lirrFixture.data.planConnection.edges[0].node.legs[1].legGeometry.points
  );
  assert.equal("routeShortName" in direct.legs[0], false);

  const transferTrip = itineraries[1];
  assert.equal(transferTrip.transfers, 1);
  assert.deepEqual(
    transferTrip.legs.map((leg) => leg.mode),
    ["WALK", "RAIL", "RAIL", "WALK"]
  );
  assert.equal(transferTrip.legs[1].tripShortName, "1524");
  assert.equal(transferTrip.legs[2].tripShortName, "650");
});

test("convertEdges handles null connection and strips leading hash from colors", () => {
  assert.deepEqual(convertEdges(null), []);
  assert.deepEqual(convertEdges({}), []);
  assert.deepEqual(convertEdges({ edges: null }), []);

  const converted = convertEdges({
    edges: [
      {
        node: {
          start: "2026-12-09T09:00:00-05:00",
          end: "2026-12-09T09:10:00-05:00",
          duration: 600,
          numberOfTransfers: 0,
          walkDistance: 100,
          legs: [
            {
              mode: "BUS",
              duration: 600,
              distance: 2000,
              transitLeg: true,
              start: { scheduledTime: "2026-12-09T09:00:00-05:00" },
              end: { scheduledTime: "2026-12-09T09:10:00-05:00" },
              from: { name: "A", lat: 40.7, lon: -74.0 },
              to: { name: "B", lat: 40.71, lon: -74.01 },
              legGeometry: { points: "abcd" },
              headsign: "Downtown",
              route: {
                shortName: "",
                longName: "",
                color: "#AABBCC",
                textColor: "",
                agency: { gtfsId: "feed:MTA", name: "MTA" },
              },
              trip: { tripShortName: "" },
            },
          ],
        },
      },
    ],
  });

  const leg = converted[0].legs[0];
  assert.equal(leg.route, "");
  assert.equal("routeShortName" in leg, false);
  assert.equal(leg.routeColor, "AABBCC");
  assert.equal("routeTextColor" in leg, false);
  assert.equal(leg.agencyId, "MTA");
  assert.equal("tripShortName" in leg, false);
});

test("fetchOtpItineraries posts GraphQL request and returns converted itineraries", async () => {
  const endpoint = "https://511ny.etch.app/otp2/otp/gtfs/v1";
  const calls = [];
  const fakeFetch = async (url, init) => {
    calls.push({ url, init });
    return {
      ok: true,
      status: 200,
      text: async () => JSON.stringify(busFixture),
      json: async () => busFixture,
    };
  };

  const when = new Date("2026-12-09T14:00:00Z");
  const result = await fetchOtpItineraries(
    endpoint,
    {
      fromPlace: "42.6526,-73.7562",
      toPlace: "42.6542,-73.774",
      allowedModes: ["BUS", "WALK"],
      maxWalkDistance: 800,
      when,
    },
    fakeFetch
  );

  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, endpoint);
  assert.equal(calls[0].init.method, "POST");
  assert.equal(calls[0].init.headers["Content-Type"], "application/json");

  const body = JSON.parse(calls[0].init.body);
  assert.equal(body.query, PLAN_TRANSIT_QUERY);
  assert.equal(body.variables.origin.latitude, 42.6526);
  assert.equal(body.variables.origin.longitude, -73.7562);
  assert.equal(body.variables.destination.latitude, 42.6542);
  assert.equal(body.variables.destination.longitude, -73.774);
  assert.match(
    body.variables.dateTime,
    /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}[+-]\d{2}:\d{2}$/
  );
  // A walking limit (800 here) asks for more results because some are filtered out afterwards.
  assert.equal(body.variables.first, 10);
  assert.equal(body.variables.searchWindow, "PT6H");
  assert.deepEqual(body.variables.transit, [{ mode: "BUS" }]);

  // The fixture holds one walk-only itinerary and one bus itinerary; only the bus one is kept.
  assert.equal(result.length, 1);
  assert.equal(result[0].legs[1].routeShortName, "13");
});

test("fetchOtpItineraries throws on non-OK HTTP response", async () => {
  const fakeFetch = async () => ({
    ok: false,
    status: 503,
    text: async () => "service unavailable",
    json: async () => ({}),
  });

  await assert.rejects(
    () =>
      fetchOtpItineraries(
        "https://511ny.etch.app/otp2/otp/gtfs/v1",
        { fromPlace: "42.6526,-73.7562", toPlace: "42.6542,-73.774" },
        fakeFetch
      ),
    /503.*service unavailable/
  );
});

test("fetchOtpItineraries throws on GraphQL errors response", async () => {
  const fakeFetch = async () => ({
    ok: true,
    status: 200,
    text: async () => "",
    json: async () => ({
      errors: [{ message: "Validation error of type FieldUndefined" }],
    }),
  });

  await assert.rejects(
    () =>
      fetchOtpItineraries(
        "https://511ny.etch.app/otp2/otp/gtfs/v1",
        { fromPlace: "42.6526,-73.7562", toPlace: "42.6542,-73.774" },
        fakeFetch
      ),
    /Validation error of type FieldUndefined/
  );
});

test("fetchOtpWalkItinerary returns first itinerary and returns null on failure", async () => {
  const calls = [];
  const okFetch = async (url, init) => {
    calls.push({ url, init });
    return {
      ok: true,
      status: 200,
      text: async () => "",
      json: async () => busFixture,
    };
  };

  const walk = await fetchOtpWalkItinerary(
    "https://511ny.etch.app/otp2/otp/gtfs/v1",
    { fromPlace: "42.6526,-73.7562", toPlace: "42.6542,-73.774" },
    okFetch
  );
  assert.equal(walk.duration, 1454);
  const posted = JSON.parse(calls[0].init.body);
  assert.equal(posted.query, PLAN_WALK_QUERY);
  assert.equal("transit" in posted.variables, false);

  const failingFetch = async () => {
    throw new Error("network down");
  };
  const fallback = await fetchOtpWalkItinerary(
    "https://511ny.etch.app/otp2/otp/gtfs/v1",
    { fromPlace: "42.6526,-73.7562", toPlace: "42.6542,-73.774" },
    failingFetch
  );
  assert.equal(fallback, null);
});

test('both queries ask for a 1.25 meters per second walking speed', () => {
  assert.match(PLAN_TRANSIT_QUERY, /walk: \{speed: 1\.25\}/);
  assert.match(PLAN_WALK_QUERY, /walk: \{speed: 1\.25\}/);
});

test('wantsTransit is false only when the allowed modes name no transit mode', () => {
  assert.equal(wantsTransit(undefined), true);
  assert.equal(wantsTransit([]), true);
  assert.equal(wantsTransit(['WALK']), false);
  assert.equal(wantsTransit(['WALK', 'bus']), true);
  assert.equal(wantsTransit(['UNKNOWN']), false);
});

test('hasTransitLeg is true only for itineraries with a transit leg', () => {
  assert.equal(hasTransitLeg({ legs: [{ transitLeg: false }] }), false);
  assert.equal(hasTransitLeg({ legs: [{ transitLeg: false }, { transitLeg: true }] }), true);
  assert.equal(hasTransitLeg({}), false);
});

test('limitWalking drops itineraries that walk farther than the limit', () => {
  const list = [{ walkDistance: 300 }, { walkDistance: 900 }];
  assert.equal(limitWalking(list, undefined).length, 2);
  assert.equal(limitWalking(list, 400).length, 1);
  assert.equal(limitWalking(list, 1000).length, 2);
  assert.equal(limitWalking([], 400).length, 0);
});

// A fake server: the transit query returns the bus fixture; the walk query returns a walk of the given seconds.
function fakeServer(walkSeconds, calls) {
  return async (_url, init) => {
    const body = JSON.parse(init.body);
    calls.push(body.query === PLAN_WALK_QUERY ? 'walk' : 'transit');
    if (body.query === PLAN_WALK_QUERY) {
      const walk = {
        data: { planConnection: { edges: [{ node: {
          start: '2026-12-09T09:00:00-05:00', end: '2026-12-09T09:10:00-05:00',
          duration: walkSeconds, numberOfTransfers: 0, walkDistance: 600,
          legs: [{ mode: 'WALK', duration: walkSeconds, distance: 600, transitLeg: false,
            start: { scheduledTime: '2026-12-09T09:00:00-05:00' }, end: { scheduledTime: '2026-12-09T09:10:00-05:00' },
            from: { name: 'a', lat: 1, lon: 1 }, to: { name: 'b', lat: 1, lon: 2 }, legGeometry: { points: '' } }],
        } }] } },
      };
      return { ok: true, status: 200, text: async () => JSON.stringify(walk), json: async () => walk };
    }
    return { ok: true, status: 200, text: async () => JSON.stringify(busFixture), json: async () => busFixture };
  };
}
const OPTS = { fromPlace: '42.6526,-73.7562', toPlace: '42.6542,-73.774', when: new Date('2026-12-09T14:00:00Z') };

test('collectItineraries: no mode list asks transit and walk; short walk is added', async () => {
  const calls = [];
  const out = await collectItineraries('u', OPTS, fakeServer(900, calls));
  assert.deepEqual(calls, ['transit', 'walk']);
  assert.equal(out.length, 2);
});

test('collectItineraries: a walk of 1200 seconds or more is not added', async () => {
  const out = await collectItineraries('u', OPTS, fakeServer(1454, []));
  assert.equal(out.length, 1);
  assert.equal(out[0].legs.some((l) => l.transitLeg), true);
});

test('collectItineraries: only WALK allowed makes no transit query', async () => {
  const calls = [];
  const out = await collectItineraries('u', { ...OPTS, allowedModes: ['WALK'] }, fakeServer(900, calls));
  assert.deepEqual(calls, ['walk']);
  assert.equal(out.length, 1);
});

test('collectItineraries: BUS only makes no walk query', async () => {
  const calls = [];
  await collectItineraries('u', { ...OPTS, allowedModes: ['BUS'] }, fakeServer(900, calls));
  assert.deepEqual(calls, ['transit']);
});

test('collectItineraries: the walking limit removes trips and the walk; empty result throws', async () => {
  await assert.rejects(
    collectItineraries('u', { ...OPTS, maxWalkDistance: 100 }, fakeServer(900, [])),
    /no good trip/
  );
  const out = await collectItineraries('u', { ...OPTS, maxWalkDistance: 1000 }, fakeServer(900, []));
  assert.equal(out.length >= 1, true);
});

test('collectItineraries: a long walk alone throws instead of returning nothing', async () => {
  await assert.rejects(
    collectItineraries('u', { ...OPTS, allowedModes: ['WALK'] }, fakeServer(1454, [])),
    /no good trip/
  );
});
