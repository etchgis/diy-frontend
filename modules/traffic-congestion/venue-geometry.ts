// Places a venue outline on the congestion static map. 

export type VenueFootprint =
  | { type: 'Polygon'; coordinates: number[][][] }
  | { type: 'MultiPolygon'; coordinates: number[][][][] }

export interface Venue {
  name: string
  footprint: VenueFootprint
}

/** The same numbers that go into the static.png URL. */
export interface MapView {
  lat: number
  lon: number
  zoom: number
  w: number
  h: number
}
const MAX_IMAGE_ZOOM = 14
const WORLD_PX = 512
const EARTH_CIRCUMFERENCE_M = 40075016.686

export const VENUE_GLOW = {
  color: '#38bdf8',
  edgeColor: '#bae6fd',
  fillOpacity: 0.4,
  edgeWidth: 3,
  rings: [
    { meters: 370, opacity: 0.06 },
    { meters: 250, opacity: 0.11 },
    { meters: 150, opacity: 0.18 },
    { meters: 70, opacity: 0.28 },
  ],
}

const mercatorX = (lon: number) => (lon + 180) / 360
const mercatorY = (lat: number) => {
  const sin = Math.sin((lat * Math.PI) / 180)
  return 0.5 - Math.log((1 + sin) / (1 - sin)) / (4 * Math.PI)
}

const worldPx = (view: MapView) => WORLD_PX * 2 ** Math.min(view.zoom, MAX_IMAGE_ZOOM)

/** Screen pixels per metre at the centre of the view. */
export function pixelsPerMeter(view: MapView): number {
  return worldPx(view) / (EARTH_CIRCUMFERENCE_M * Math.cos((view.lat * Math.PI) / 180))
}

/** SVG path data for the footprint, in the viewBox "0 0 w h". */
export function venuePath(footprint: VenueFootprint, view: MapView): string {
  const size = worldPx(view)
  const cx = mercatorX(view.lon)
  const cy = mercatorY(view.lat)
  const point = ([lon, lat]: number[]) =>
    `${(view.w / 2 + (mercatorX(lon) - cx) * size).toFixed(1)},${(view.h / 2 + (mercatorY(lat) - cy) * size).toFixed(1)}`
  const polygons = footprint.type === 'Polygon' ? [footprint.coordinates] : footprint.coordinates
  return polygons
    .flatMap((rings) => rings.map((ring) => `M${ring.map(point).join('L')}Z`))
    .join('')
}
