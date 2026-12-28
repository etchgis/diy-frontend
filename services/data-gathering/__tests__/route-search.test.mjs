import test from 'node:test';
import assert from 'node:assert/strict';
import { mergeRoutes, routesForSearch } from '../../../utils/routeSearch.ts';

const route = (id, short, long, agency) => ({ route_id: id, route_short_name: short, route_long_name: long, services: [{ agency_name: agency }] });
const yellow = route('yellow', 'Yellow', 'Yellow Line', 'Hofstra University');
const blue = route('blue', 'Blue', 'Blue Line', 'Hofstra University');
const e = route('E', 'E', '8 Avenue Local', 'MTA');
const e5 = route('5', 'E5', 'Mall', 'Other');

test('routes found by their agency are listed after routes found by name', () => {
  const n70 = route('n70', 'n70', 'Hofstra - Melville', 'NICE');
  assert.deepEqual(routesForSearch([e, blue, n70], [n70, blue, yellow], ' Hofstra '), [n70, blue, yellow]);
});
test('routes known from an earlier search are not listed when they do not match', () => {
  assert.deepEqual(routesForSearch([yellow, blue, e], [], 'hofstra'), []);
});
test('a full short name comes before one that only starts the same', () => {
  assert.deepEqual(routesForSearch([e5, e], [e], 'e'), [e5, e].reverse());
});
test('the same route id at two agencies stays two routes, and a repeat is joined', () => {
  const a = route('1', '1', 'Central', 'CDTA'), b = route('1', '1', 'Main', 'TCAT');
  assert.deepEqual(mergeRoutes([a], [b, { ...a }]), [a, b]);
});
