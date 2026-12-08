// Site-specific labels drawn on the micromobility (Citi Bike) map, keyed by screen
// shortcode. These are hand-placed for individual sites and never appear on any other
// screen. To add a site, add its shortcode (upper case) with one entry per label.

export interface MapAnnotation {
  // 'entrance' is drawn as a highlighted callout; 'ferry' matches the transit stop labels.
  kind: 'entrance' | 'ferry';
  label: string;
  lat: number;
  lng: number;
}

const EMPTY: MapAnnotation[] = [];

// NYU Langone Hospital Brooklyn, 150 55th St. Positions are from OpenStreetMap:
// the hospital's main entrance node (55th St side) and the Sunset Park ferry terminal.
const NYU_LANGONE_BROOKLYN: MapAnnotation[] = [
  { kind: 'entrance', label: 'Entrance · 55th St', lat: 40.6469415, lng: -74.0212902 },
  { kind: 'ferry', label: 'NYC Ferry', lat: 40.6462989, lng: -74.0264841 },
];

const MAP_ANNOTATIONS_BY_SHORTCODE: Record<string, MapAnnotation[]> = {
  R01JED: NYU_LANGONE_BROOKLYN,
  // Test screen set to the same location as R01JED
  '1WNHST': NYU_LANGONE_BROOKLYN,
};

export function getMapAnnotations(shortcode: string | undefined): MapAnnotation[] {
  if (!shortcode) return EMPTY;
  return MAP_ANNOTATIONS_BY_SHORTCODE[shortcode.toUpperCase()] ?? EMPTY;
}
