import type { RouteFallback } from './currentRouteIds';

const reported = new Set<string>();

// Report all affected selections together on the first fallback for this slide.
export function reportRouteFallbacks(shortcode: string, slideId: string, fallbacks: RouteFallback[]) {
  const backendUrl = process.env.NEXT_PUBLIC_BACKEND_URL;
  if (!backendUrl || !shortcode || !fallbacks.length) return;
  try {
    const key = JSON.stringify([shortcode, slideId]);
    if (reported.has(key)) return;
    reported.add(key);
    fetch(`${backendUrl}/logs`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ shortcode, event: 'route_id_fallback', slideId, fallbacks }),
    }).catch(() => {});
  } catch {
    // Logging failures leave the display alone.
  }
}
