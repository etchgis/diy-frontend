import { VENUE_GLOW, pixelsPerMeter, venuePath, type MapView, type Venue } from './venue-geometry'

// Sits on top of the congestion <img> inside the same relative container.
export default function VenueOverlay({ venues, view }: { venues: Venue[]; view: MapView }) {
  if (venues.length === 0) return null
  const ppm = pixelsPerMeter(view)
  return (
    <svg
      className="absolute inset-0 w-full h-full pointer-events-none"
      viewBox={`0 0 ${view.w} ${view.h}`}
      preserveAspectRatio="xMidYMid slice"
      aria-hidden
    >
      {venues.map((venue) => {
        const d = venuePath(venue.footprint, view)
        return (
          <g key={venue.name}>
            {/* A filled shape with a wide round stroke is the outline grown by
                half the stroke; the group opacity keeps each ring one even tint. */}
            {VENUE_GLOW.rings.map((ring) => (
              <g key={ring.meters} opacity={ring.opacity}>
                <path
                  d={d}
                  fill={VENUE_GLOW.color}
                  stroke={VENUE_GLOW.color}
                  strokeWidth={2 * ring.meters * ppm}
                  strokeLinejoin="round"
                />
              </g>
            ))}
            <path
              d={d}
              fill={VENUE_GLOW.color}
              fillOpacity={VENUE_GLOW.fillOpacity}
              stroke={VENUE_GLOW.edgeColor}
              strokeWidth={VENUE_GLOW.edgeWidth}
              strokeLinejoin="round"
            />
          </g>
        )
      })}
    </svg>
  )
}
