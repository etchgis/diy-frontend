import type { Venue } from './venue-geometry'
import belmontParkVenues from './belmont-park.venues.json'
// OpenStreetMap way 88646092 (the hospital campus, 259 1st St, Mineola).
import nyuLangoneLongIslandVenues from './nyu-langone-long-island.venues.json'

// Venues that can be highlighted on the traffic congestion map. A screen opts in
// through its config's adminSettings.congestionVenues 
export const CONGESTION_VENUES: Record<string, { label: string; venues: Venue[] }> = {
  'belmont-park': { label: 'Belmont Park', venues: belmontParkVenues as Venue[] },
  'nyu-langone-long-island': { label: 'NYU Langone Hospital Long Island (Mineola campus)', venues: nyuLangoneLongIslandVenues as Venue[] },
}

const EMPTY: Venue[] = []

export function resolveCongestionVenues(ids: string[] | undefined): Venue[] {
  if (!ids || ids.length === 0) return EMPTY
  return ids.flatMap((id) => CONGESTION_VENUES[id]?.venues ?? [])
}
