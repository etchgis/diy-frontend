import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { registerHooks, stripTypeScriptTypes } from 'node:module';
import test from 'node:test';
import { currentRouteIds, savedShortName } from '../../../lib/currentRouteIds.ts';
import { matchesHeadsign, migrateHeadsignFilters } from '../../../lib/stop-arrivals-filters.ts';
import { reportRouteFallbacks } from '../../../lib/reportRouteFallbacks.ts';

// Run the app's filter bodies without loading React.
function section(path, start, end, property = false) {
  const text = readFileSync(new URL('../../../' + path, import.meta.url), 'utf8');
  const a = text.indexOf(start);
  const b = text.indexOf(end, a);
  assert.ok(a >= 0 && b > a, path);
  const code = text.slice(a, b);
  return stripTypeScriptTypes(property ? '({' + code + '})' : code);
}
const editor = 'modules/fixed-routes/editor.tsx';
const preview = 'modules/fixed-routes/preview.tsx';
const identity = rows => rows;
const published = Function('matchesHeadsign', 'serviceSelections', 'allArrivals', 'servingRoutesByService',
  section('app/pages/published-page.tsx', 'const onChosenRoute', '\n        }\n\n        const routeLineNameMap') +
  ';return allArrivals.filter(row => !row.hidden)').bind(null, matchesHeadsign);
const edit = Function('matchesHeadsign', 'uniqueArrivals', 'services', 'serviceSelections', 'offsetArrivals',
  'let filteredArrivals;' + section(editor, 'const routeFilteredArrivals', '\n      }\n\n      // Prefer the routes') +
  ';return filteredArrivals').bind(null, matchesHeadsign, identity, []);
const column = Function('uniqueArrivals', 'rowsToShow', 'now', 'services', 'minimum',
  section(preview, 'const filterForColumn', 'const saved =') + ';return filterForColumn')(identity, identity);
const previewRows = Function('filterForColumn', 'currentRouteIds', 'matchesHeadsign', 'columnServiceSelections',
  'serviceSelections', 'stopAnswers', 'cachedRows', 'rows', section(preview, 'const saved =', 'const arrivalCap') +
  ';return columnRows(columnServiceSelections[0])').bind(null, column, currentRouteIds, matchesHeadsign);

const route = (id, shortName) => ({ id, shortName });
const routes = [route('r1', '1'), route('r2', '2'), route('r3', '3')];
const old = route('1-251', '1');
const select = (ids, extra) => ({
  serviceId: 'A', enabled: true, selectedStopId: 'X', routes: [old, ...routes], enabledRouteIds: ids, ...extra,
});
const answer = (list = routes, stopId = 'X', serviceId = 'A') => ({ serviceId, stopId, routes: list });
const row = (r, stop = 'X', service = 'A') => ({
  routeId: r.id, routeShortName: r.shortName, _queryStopId: stop, _sourceService: service, destination: 'North',
});
const rows = routes.map(r => row(r));
const resolve = (s, list = routes, arrivals = rows) => currentRouteIds(s, [answer(list)], arrivals, []);
const ids = list => list.map(r => r.routeId);

test('valid, unfiltered, row-only and idle routes keep the same selection', () => {
  for (const choices of [undefined, [], ['r1'], ['r2'], ['r1', 'r2']]) {
    const s = select(choices);
    const result = resolve(s, [routes[0]], [rows[1]]);
    assert.equal(result.selection, s);
    assert.equal(result.fallback, undefined);
  }
  const idle = select(['r1']);
  assert.deepEqual(edit([resolve(idle, routes, [rows[1]]).selection], [rows[1]]), []);
  const otherStop = [answer([]), answer([routes[0]], 'Y')];
  assert.equal(currentRouteIds(idle, otherStop, [], []).selection, idle);
});

test('all old IDs resolve exactly, including multiple successors but never 10 or 1X', () => {
  const list = [...routes, route('also', '1'), route('ten', '10'), route('express', '1X')];
  const s = select([old.id]);
  const { selection, fallback } = resolve(s, list);
  assert.deepEqual(selection.enabledRouteIds, ['r1', 'also']);
  assert.deepEqual(fallback.replacements, [{ oldId: old.id, ids: ['r1', 'also'] }]);
  assert.deepEqual(s.enabledRouteIds, [old.id]);
  assert.deepEqual(resolve(s, [route('1', '1')]).selection.enabledRouteIds, ['1']);
});

test('single lists never match a replacement ID as a number or a shortened name', () => {
  for (const list of [
    [route('10', '1'), route('x', '10')],
    [route('1', '1 - Main'), route('park', '1 - Park')],
  ]) {
    const buses = list.map(r => ({ ...row(r), routeShortName: r.shortName.split(' - ')[0] }));
    const choice = select(['old'], { routes: [route('old', list[0].shortName)] });
    const next = resolve(choice, list, buses).selection;
    assert.deepEqual(ids(published([next], buses, { A: list })), [list[0].id]);
    assert.deepEqual(ids(edit([next], buses)), [list[0].id]);
  }
});

test('dropping an ID keeps saved numbers and the old checks for rows without IDs', () => {
  const list = [route('10', '1'), route('x', '10'), routes[1], route('also', '2')];
  const buses = [...list.map(r => row(r)), row(route('', '2')), row(route('', '3'))];
  const next = resolve(select(['gone', '10', '2']), list, buses).selection;
  for (const filter of [published, edit]) {
    assert.deepEqual(ids(filter([next], buses, { A: list })), ['10', 'r2', 'also', '']);
  }
  assert.equal(publish({ serviceSelections: [next] }).serviceSelections[0].exactRouteIds, undefined);
});

test('mixed choices report even the IDs without successors', () => {
  const { selection, fallback } = resolve(select(['gone', 'r2', old.id]));
  assert.deepEqual(selection.enabledRouteIds, ['r2', 'r1']);
  assert.deepEqual(fallback.oldIds, ['gone', old.id]);
  assert.equal(fallback.showAll, false);
  assert.deepEqual(resolve(select(['gone', 'r2'])).fallback.oldIds, ['gone']);
});

test('only complete answers allow all routes when nothing resolves', () => {
  const s = select([old.id], { routes: undefined, selectedStopId: 'X,Y' });
  assert.equal(currentRouteIds(s, undefined, rows, []).selection, s);
  assert.equal(currentRouteIds(s, [], rows, []).selection, s);
  assert.deepEqual(resolve(s).selection.enabledRouteIds, [old.id]);
  assert.deepEqual(resolve({ ...s, routes: [old] }).selection.enabledRouteIds, ['r1']);
  const result = currentRouteIds(s, [answer(), answer([], 'Y')], rows, []);
  assert.equal(result.selection.enabledRouteIds, undefined);
  assert.equal(result.fallback.showAll, true);
  assert.deepEqual(edit([result.selection], rows), rows);
});

test('a second service cannot supply a saved name, a current ID or a successor', () => {
  const other = select([old.id], { serviceId: 'B' });
  const answers = [answer([routes[1]]), answer([old, route('foreign', '1')], 'X', 'B')];
  const arrivals = [rows[1], row(old, 'X', 'B')];
  assert.equal(currentRouteIds(select([old.id]), answers, arrivals, [other]).fallback.showAll, true);
  assert.equal(currentRouteIds(select([old.id], { routes: [] }), [answer()], rows, [other]).fallback.showAll, true);
});

const publish = Function('savedShortName', 'slideData', 'const { serviceSelections } = slideData; const screenObj = {data:{}};' +
  section('services/publish.ts', 'const { columnServiceSelections }', '\n      } else {') +
  ';return JSON.parse(JSON.stringify(screenObj.data))').bind(null, savedShortName);

test('publishing saves discovered routes from the same service', () => {
  const choice = select(['r1'], { routes: routes.slice(1) });
  const data = publish({
    serviceSelections: [choice], columnServiceSelections: [[choice], []],
    stopAnswers: [answer([route('r1', '9')], 'X', 'B'), answer()],
  });
  assert.deepEqual(data.serviceSelections[0].savedRoutes, [routes[0]]);
  assert.deepEqual(data.columnServiceSelections[0][0].savedRoutes, [routes[0]]);
  assert.equal(data.stopAnswers, undefined);
});

test('publishing keeps a route-specific destination with all routes enabled', () => {
  const choice = select([], { selectedHeadsignFilters: [{ routeId: old.id, headsign: 'north' }] });
  const [saved] = publish({ serviceSelections: [choice] }).serviceSelections;
  assert.deepEqual(saved.savedRoutes, [old]);
  assert.deepEqual(ids(edit([resolve(saved).selection], rows)), ['r1']);
});

test('published choices survive setup, editor route restoration and republishing', () => {
  const setup = Function('migrateHeadsignFilters', section('services/setup.ts', 'function migrateServiceSelections', '\n// ====') +
    ';return migrateServiceSelections')(migrateHeadsignFilters);
  const refresh = Function('freshSelections', 'dedupedStop', 'computeDirectionOptions',
    'const extraServiceIds = new Set(), allStops = [];' + section(editor, 'let changed = false;\n    const updated = freshSelections', '\n    if (changed)') +
    ';return updated');
  const base = [select(['r2'], { routes: [routes[1]] }), select([old.id, 'r2'], {
    routes: [{ ...old, longName: 'Main', headsigns: ['North'] }, ...routes],
  }), select([])];
  const col = select([old.id], { routes: undefined });
  const data = publish({ serviceSelections: base, columnServiceSelections: [[col], [col]] });
  assert.deepEqual(data.serviceSelections[1].savedRoutes, [old, routes[1]]);
  assert.equal(data.serviceSelections[2].savedRoutes, undefined);
  for (const list of data.columnServiceSelections) assert.deepEqual(list[0].savedRoutes, [old]);
  const loaded = setup(data.serviceSelections);
  assert.equal(loaded[1].routes, undefined);
  assert.deepEqual(resolve(loaded[1]).selection.enabledRouteIds, ['r1', 'r2']);
  const restored = refresh(loaded, { services: [{ id: 'A', routes }] }, () => []);
  assert.deepEqual(restored[1].routes, routes);
  assert.deepEqual(restored[1].enabledRouteIds, [old.id, 'r2']);
  assert.deepEqual(publish({ serviceSelections: restored }).serviceSelections[1].savedRoutes, [old, routes[1]]);
  assert.deepEqual(setup(base)[1].routes, base[1].routes);
});

test('columns search past the first base selection and recheck cached rows on edits', () => {
  const base = [select(['r2'], { routes: [routes[1]] }), select([old.id])];
  const col = select([old.id], { routes: undefined });
  const show = (s, answers) => ids(previewRows([[s], []], base, answers, rows, rows));
  assert.deepEqual(show(col, [answer()]), ['r1']);
  assert.deepEqual(show(select(['r2']), [answer()]), ['r2']);
  assert.deepEqual(show(select(['r2']), undefined), ['r2']);
  assert.deepEqual(show(col, undefined), []);
  assert.deepEqual(show({ ...col, routes: [route(old.id, '3')] }, [answer()]), ['r3']);
});

test('stop answers stay with cached rows and never enter local storage', () => {
  const store = 'modules/fixed-routes/store.ts';
  const setter = section(store, 'setScheduleData: (slideId, scheduleData, stopAnswers)', 'setIsLoading:', true);
  const persist = section(store, 'partialize: (state)', '\n    }\n  )', true);
  let state = { slides: {} };
  const save = Function('set', 'return ' + setter + '.setScheduleData')(fn => { state = fn(state); });
  const partialize = Function('return ' + persist + '.partialize')();
  const answers = [answer()];
  save('one', rows, answers);
  assert.deepEqual(state.slides.one, { scheduleData: rows, stopAnswers: answers });
  assert.deepEqual(partialize(state).slides.one, {});
  save('one', []);
  assert.equal(state.slides.one.stopAnswers, answers);
});

test('agency names survive display shortening, even without serving routes', async t => {
  const hooks = registerHooks({
    resolve(name, context, next) {
      if (name === '@/utils/formats' || name === '@/utils/uniqueArrivals') {
        return { url: new URL('../../..' + name.slice(1) + '.ts', import.meta.url).href, shortCircuit: true };
      }
      return next(name, context);
    },
  });
  const { fetchStopData } = await import('../fetchStopData.ts');
  hooks.deregister();
  const list = [route('main', '1 - Main'), route('park', '1 - Park'), routes[1]];
  const arrivals = list.map(r => ({ routeId: r.id, shortName: r.shortName, arriveScheduled: Date.now() + 60000 }));
  t.mock.method(globalThis, 'fetch', async () => ({ ok: true, json: async () => ({ arrivals }) }));
  const data = await fetchStopData('X', 'A', 'org');
  const buses = data.trains.map(r => ({ ...r, _sourceService: 'A' }));
  assert.deepEqual(buses.map(r => r.routeShortName), ['1', '1', '2']);
  const s = select([old.id, 'r2'], { routes: [route(old.id, '1 - Main')] });
  for (const serving of [list, []]) {
    assert.deepEqual(resolve(s, serving, buses).selection.enabledRouteIds, ['main', 'r2']);
    assert.deepEqual(resolve(select([old.id, 'r2']), serving, buses).selection.enabledRouteIds, ['r2']);
  }
  assert.deepEqual(resolve(s, [routes[1]], buses).selection.enabledRouteIds, ['r2']);
});

test('migrated destinations follow each successor or become strings, even with all routes enabled', () => {
  const filters = migrateHeadsignFilters(['North'], [{ ...old, headsigns: ['North'] }], [old.id]);
  const list = [...routes, route('also', '1')];
  const buses = [...rows, row(list[3]), { ...rows[0], destination: 'South' }];
  for (const choices of [[old.id], [], undefined]) {
    const s = select(choices, { selectedHeadsignFilters: filters });
    const next = resolve(s, list, buses).selection;
    assert.deepEqual(next.selectedHeadsignFilters.map(f => f.routeId), ['r1', 'also']);
    assert.deepEqual(ids(edit([next], buses)), ['r1', 'also']);
    assert.deepEqual(ids(previewRows([[s], []], [], [answer(list)], buses, buses)), ['r1', 'also']);
    const unknown = resolve({ ...s, routes: [] }, list, buses).selection;
    assert.deepEqual(unknown.selectedHeadsignFilters, ['North']);
    assert.deepEqual(ids(edit([unknown], buses)), ['r1', 'r2', 'r3', 'also']);
  }
});

test('numbers stay unchanged in a single list and resolve with an event in columns', () => {
  const s = select(['1'], { routes: undefined });
  assert.equal(resolve(s).selection, s);
  assert.equal(resolve(s).fallback, undefined);
  assert.deepEqual(ids(edit([s], rows)), ['r1']);
  const result = currentRouteIds(s, [answer()], rows, [], true);
  assert.deepEqual(result.selection.enabledRouteIds, ['r1']);
  assert.deepEqual(result.fallback.oldIds, ['1']);
});

test('only the first selection per service contributes to single-list events', () => {
  const collect = Function('resolved', 'columns', section('app/pages/published-page.tsx',
    'const fallbacks = [];', 'reportRouteFallbacks(shortcode') + 'return fallbacks;');
  const first = resolve(select(['r2']));
  const later = resolve(select([old.id], { selectedStopId: 'Y' }));
  assert.deepEqual(collect([first, later], false), []);
  assert.deepEqual(collect([later, first], false), [later.fallback]);
  assert.deepEqual(collect([first, later], true), [later.fallback]);
});

test('logging runs once per slide and tolerates thrown and rejected requests', t => {
  const previous = process.env.NEXT_PUBLIC_BACKEND_URL;
  process.env.NEXT_PUBLIC_BACKEND_URL = 'https://example.invalid';
  t.after(() => {
    if (previous === undefined) delete process.env.NEXT_PUBLIC_BACKEND_URL;
    else process.env.NEXT_PUBLIC_BACKEND_URL = previous;
  });
  const sent = [];
  t.mock.method(globalThis, 'fetch', (_, options) => {
    sent.push(JSON.parse(options.body));
    if (sent.length === 1) throw Error();
    return Promise.reject(Error());
  });
  const fallbacks = [resolve(select(['gone', 'r2'])).fallback];
  for (const id of ['one', 'one', 'two']) reportRouteFallbacks('code', id, fallbacks);
  assert.equal(sent.length, 2);
  assert.deepEqual(sent[0], { shortcode: 'code', event: 'route_id_fallback', slideId: 'one', fallbacks });
});

test('random valid choices preserve all three filters, including repeated and disabled services', () => {
  let seed = 8654;
  const random = n => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) % n;
  const answers = [answer(), answer(routes, 'Y'), answer(routes, 'X', 'B')];
  for (let i = 0; i < 5000; i++) {
    const selections = answers.map(({ serviceId, stopId }) => select([routes[random(3)].id], {
      serviceId, selectedStopId: stopId, enabled: random(3) > 0,
      selectedHeadsignFilters: [undefined, ['North'], ['South']][random(3)],
    })).filter(() => random(5) > 0);
    const buses = answers.flatMap(a => routes.map(r => ({
      ...row(r, a.stopId, a.serviceId), routeId: random(4) ? r.id : '', destination: random(3) ? 'North' : 'South',
    })));
    const next = selections.map(s => currentRouteIds(s, answers, buses, selections).selection);
    next.forEach((s, j) => assert.equal(s, selections[j]));
    const single = sels => published(sels, buses.map(r => ({ ...r })), { A: routes, B: routes });
    assert.deepEqual(single(next), single(selections));
    assert.deepEqual(edit(next, buses), edit(selections, buses));
    assert.deepEqual(previewRows([selections, []], [], answers, buses, buses), column(selections, buses));
  }
});
