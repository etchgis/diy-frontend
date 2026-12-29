interface SearchRoute {
  route_id: string;
  route_short_name?: string;
  route_long_name?: string;
  services?: Array<{ agency_name?: string }>;
}

// Two agencies can use the same route id, so the agency is part of what makes a route different from another.
const routeKey = (route: SearchRoute) => `${route.route_id}|${route.services?.[0]?.agency_name ?? ''}`;

export function mergeRoutes<T extends SearchRoute>(...lists: T[][]): T[] {
  return [...new Map(lists.flat().map(r => [routeKey(r), r])).values()];
}

/**
 * The routes to list for a search. Routes with a matching name come first, the full short name before others.
 * Then come the other routes that the server found for the same text, which match by the name of their agency.
 */
export function routesForSearch<T extends SearchRoute>(known: T[], found: T[], search: string): T[] {
  const q = search.trim().toLowerCase();
  const rank = (route: T) => {
    const short = route.route_short_name?.toLowerCase();
    if (short === q) return 0;
    if (short?.startsWith(q)) return 1;
    return route.route_long_name?.toLowerCase().includes(q) ? 2 : 3;
  };
  const byName = known.filter(r => rank(r) < 3).sort((a, b) => rank(a) - rank(b));
  const listed = new Set(byName.map(routeKey));
  return [...byName, ...mergeRoutes(found).filter(r => !listed.has(routeKey(r)))];
}
