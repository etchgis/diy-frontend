import { useEffect, useRef, useState } from 'react'
import mapboxgl from 'mapbox-gl'
import 'mapbox-gl/dist/mapbox-gl.css'
import { VENUE_GLOW, type Venue } from './venue-geometry'

mapboxgl.accessToken = process.env.NEXT_PUBLIC_MAPBOX_KEY as string

const TRAFFIC_TILES =
  'https://api.etch.app/astrostation/tiles/4bbf4313-bf01-4de0-ac4a-8955f28cd98a/ny-tmc-congestion-network-9e599386/{z}/{x}/{y}.pbf?v=2'
const TRAFFIC_REFRESH_MS = 2 * 60 * 1000
// Tiles are cached for a day, so the time bucket forces fresh speeds every refresh.
const trafficTiles = () => [`${TRAFFIC_TILES}&t=${Math.floor(Date.now() / TRAFFIC_REFRESH_MS)}`]

export const CONGESTION_STOPS: [number, string][] = [
  [0, '#22c55e'],
  [0.3, '#f59e0b'],
  [0.5, '#ef4444'],
  [0.7, '#7f1d1d'],
]

const EARTH_CIRCUMFERENCE_M = 40075016.686

// Line width in pixels for a distance in metres, at every zoom.
function metersWide(meters: number, lat: number): mapboxgl.ExpressionSpecification {
  const atZoom0 = (meters * 512) / (EARTH_CIRCUMFERENCE_M * Math.cos((lat * Math.PI) / 180))
  return ['interpolate', ['exponential', 2], ['zoom'], 0, atZoom0, 22, atZoom0 * 2 ** 22]
}

function addLayers(map: mapboxgl.Map, venues: Venue[], lat: number) {
  const beforeId = map.getStyle().layers?.find((l) => l.type === 'symbol')?.id

  if (venues.length > 0) {
    map.addSource('venues', {
      type: 'geojson',
      data: {
        type: 'FeatureCollection',
        features: venues.map((v) => ({ type: 'Feature', properties: { name: v.name }, geometry: v.footprint })),
      },
    })
    VENUE_GLOW.rings.forEach((ring, i) => {
      map.addLayer({
        id: `venue-ring-${i}`,
        type: 'line',
        source: 'venues',
        paint: { 'line-color': VENUE_GLOW.color, 'line-opacity': ring.opacity, 'line-width': metersWide(2 * ring.meters, lat) },
        layout: { 'line-join': 'round' },
      }, beforeId)
    })
    map.addLayer({
      id: 'venue-fill',
      type: 'fill',
      source: 'venues',
      paint: { 'fill-color': VENUE_GLOW.color, 'fill-opacity': VENUE_GLOW.fillOpacity },
    }, beforeId)
    map.addLayer({
      id: 'venue-edge',
      type: 'line',
      source: 'venues',
      paint: { 'line-color': VENUE_GLOW.edgeColor, 'line-width': VENUE_GLOW.edgeWidth },
      layout: { 'line-join': 'round' },
    }, beforeId)
  }

  map.addSource('traffic', { type: 'vector', tiles: trafficTiles(), minzoom: 6, maxzoom: 14 })
  map.addLayer({
    id: 'traffic',
    type: 'line',
    source: 'traffic',
    'source-layer': 'default',
    layout: { 'line-join': 'round', 'line-cap': 'round' },
    paint: {
      'line-width': ['interpolate', ['linear'], ['zoom'], 8, 1.5, 11, 3, 13, 5, 16, 9],
      'line-color': ['interpolate', ['linear'], ['max', 0, ['get', 'congestion']], ...CONGESTION_STOPS.flat()],
    },
  }, beforeId)
}

export default function TrafficMap({
  lat,
  lon,
  zoom,
  venues,
  interactive = false,
  controlZoom = 1,
}: {
  lat: number
  lon: number
  zoom: number
  venues: Venue[]
  interactive?: boolean
  controlZoom?: number
}) {
  const containerRef = useRef<HTMLDivElement>(null)
  const mapRef = useRef<mapboxgl.Map | null>(null)
  const [loaded, setLoaded] = useState(false)
  const venuesRef = useRef(venues)
  venuesRef.current = venues

  useEffect(() => {
    const container = containerRef.current
    if (!container) return
    const map = new mapboxgl.Map({
      container,
      style: 'mapbox://styles/mapbox/dark-v11',
      center: [lon, lat],
      zoom,
      attributionControl: false,
      interactive,
    })
    mapRef.current = map
    map.addControl(new mapboxgl.AttributionControl({ compact: true }), 'bottom-right')
    if (interactive) {
      map.scrollZoom.disable()
      map.dragRotate.disable()
      map.touchZoomRotate.disableRotation()
      map.addControl(new mapboxgl.NavigationControl({ showCompass: false }), 'top-left')
      const controls = container.querySelector<HTMLElement>('.mapboxgl-ctrl-top-left')
      if (controls) controls.style.zoom = String(controlZoom)
    }

    map.on('load', () => {
      addLayers(map, venuesRef.current, lat)
      setLoaded(true)
    })

    const refresh = setInterval(() => {
      const source = map.getSource('traffic') as mapboxgl.VectorTileSource | undefined
      source?.setTiles(trafficTiles())
    }, TRAFFIC_REFRESH_MS)

    const observer = new ResizeObserver(() => map.resize())
    observer.observe(container)

    return () => {
      clearInterval(refresh)
      observer.disconnect()
      map.remove()
      mapRef.current = null
      setLoaded(false)
    }
    // Venues and camera changes are applied below without rebuilding the map.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [interactive])

  useEffect(() => {
    mapRef.current?.jumpTo({ center: [lon, lat], zoom })
  }, [lat, lon, zoom])

  useEffect(() => {
    const map = mapRef.current
    if (!map || !loaded) return
    for (const id of ['venue-edge', 'venue-fill', ...VENUE_GLOW.rings.map((_, i) => `venue-ring-${i}`), 'traffic']) {
      if (map.getLayer(id)) map.removeLayer(id)
    }
    for (const id of ['venues', 'traffic']) {
      if (map.getSource(id)) map.removeSource(id)
    }
    addLayers(map, venues, lat)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [venues])

  return (
    <div className="absolute inset-0">
      <div ref={containerRef} className="absolute inset-0" style={{ width: '100%', height: '100%' }} />
      {!loaded && (
        <div className="absolute top-3 right-3 z-20 flex items-center gap-2 bg-black/50 rounded-full px-3 py-1.5 pointer-events-none">
          <div className="w-3 h-3 border-2 border-white/30 border-t-white rounded-full animate-spin flex-shrink-0" />
          <span className="text-white text-xs font-medium">Loading map...</span>
        </div>
      )}
    </div>
  )
}
