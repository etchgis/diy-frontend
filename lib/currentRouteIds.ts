import type { RouteInfo, ServiceSelection } from '@/modules/fixed-routes/store';

export type HeadsignFilter = string | { routeId: string; headsign: string };
export type Selection = Omit<ServiceSelection, 'selectedHeadsignFilters'> & {
  selectedHeadsignFilters?: HeadsignFilter[];
};
export interface StopAnswer {
  serviceId: string;
  stopId: string;
  routes: RouteInfo[];
}
interface Row {
  _sourceService: string;
  routeId?: string;
  routeShortName?: string;
  _routeName?: string;
  agencyShortName?: string;
}
export interface RouteFallback {
  serviceId: string;
  oldIds: string[];
  replacements: { oldId: string; ids: string[] }[];
  showAll: boolean;
}

export function savedShortName(selection: Selection, id: string, others: Pick<Selection, 'serviceId' | 'routes' | 'savedRoutes'>[]) {
  for (const s of [selection, ...others]) {
    if (s.serviceId !== selection.serviceId) continue;
    const name = s.routes?.find(r => r.id === id)?.shortName ||
      s.savedRoutes?.find(r => r.id === id)?.shortName;
    if (name) return name;
  }
}

export function currentRouteIds(
  selection: Selection, answers: StopAnswer[] | undefined, rows: Row[],
  slideSelections: Selection[], column = false
): { selection: Selection & { exactRouteIds?: Set<string> }; fallback?: RouteFallback } {
  const { serviceId, enabledRouteIds, selectedHeadsignFilters } = selection;
  if (!enabledRouteIds?.length && !selectedHeadsignFilters?.some(f => typeof f !== 'string')) return { selection };
  const replies = answers?.filter(a => a.serviceId === serviceId);
  if (!replies?.length) return { selection };

  const serving: RouteInfo[] = [];
  for (const reply of replies) serving.push(...reply.routes);
  const arrivals = rows.filter(row => row._sourceService === serviceId);
  const routes = serving.length ? serving : arrivals.map(row => ({
    id: row.routeId,
    shortName: row.agencyShortName || row._routeName || row.routeShortName,
  }));
  const current = new Set([...serving.map(r => r.id), ...arrivals.map(r => r.routeId)]);
  const numbers = new Set(routes.map(r => r.shortName));
  const old = new Map<string, string[]>();

  function resolve(id: string, chosen: boolean): string[] {
    if (current.has(id)) return [id];
    // The single list also compares IDs directly with display numbers.
    if (chosen && !column && (numbers.has(id) || arrivals.some(r => r.routeShortName === id))) return [id];
    const known = old.get(id);
    if (known) return known;
    const number = numbers.has(id) ? id : savedShortName(selection, id, slideSelections);
    const ids = new Set<string>();
    for (const route of routes) {
      if (number && route.shortName === number && route.id) ids.add(route.id);
    }
    const matches = Array.from(ids);
    old.set(id, matches);
    return matches;
  }

  const kept = new Set<string>();
  for (const id of enabledRouteIds || []) resolve(id, true).forEach(next => kept.add(next));
  const changedChoices = old.size > 0;
  const filters: HeadsignFilter[] = [];
  for (const filter of selectedHeadsignFilters || []) {
    if (typeof filter === 'string') {
      filters.push(filter);
    } else {
      const ids = resolve(filter.routeId, false);
      if (!ids.length) filters.push(filter.headsign);
      for (const routeId of ids) filters.push({ ...filter, routeId });
    }
  }
  if (!old.size) return { selection };

  const stops = (selection.selectedStopId || '').split(',').map(s => s.trim()).filter(Boolean);
  const showAll = !!enabledRouteIds?.length && !kept.size && stops.every(id => replies.some(a => a.stopId === id));
  // Keep the old comparisons for rows without an ID.
  let exactRouteIds: Set<string> | undefined;
  if (!column && changedChoices && !showAll) {
    exactRouteIds = new Set<string>();
    for (const id of kept) {
      if (current.has(id)) {
        exactRouteIds.add(id);
        continue;
      }
      // This choice was saved as a number.
      for (const route of routes) {
        if (route.shortName === id && route.id) exactRouteIds.add(route.id);
      }
      for (const row of arrivals) {
        if (row.routeShortName === id && row.routeId) exactRouteIds.add(row.routeId);
      }
    }
  }
  const replacements = Array.from(old, ([oldId, ids]) => ({ oldId, ids })).filter(r => r.ids.length);
  return {
    selection: {
      ...selection,
      exactRouteIds,
      enabledRouteIds: showAll ? undefined : kept.size ? Array.from(kept) : enabledRouteIds,
      selectedHeadsignFilters: selectedHeadsignFilters && filters,
    },
    fallback: { serviceId, oldIds: Array.from(old.keys()), replacements, showAll },
  };
}
