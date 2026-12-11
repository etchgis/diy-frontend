import { proxyImageUrl } from "@/utils/proxyImageUrl";
import { useAvailableImage } from "@/lib/uploadedImages";
import { useRouteTimesStore } from './store';
import { useGeneralStore } from '@/stores/general';
import { useEffect, useState, useRef, type CSSProperties } from 'react';
import { formatDepartureTime } from '@/services/data-gathering/fetchRouteData';
import { formatTime12Hour } from '@/utils/timeFormatters';
import mapboxgl from 'mapbox-gl';
import 'mapbox-gl/dist/mapbox-gl.css';
import { renderRouteOnMap, calculateRouteBounds } from '@/services/map/renderRouteOnMap';
import type { RouteDataItem, TripData, StopInfo, Departure, StopWithDepartures, PatternStop } from '@/types/route-times';
import { useResScale } from "@/hooks/useResScale";
import { useFrameSize } from "@/components/resolution-frame";

mapboxgl.accessToken = process.env.NEXT_PUBLIC_MAPBOX_KEY;

const PORTRAIT_TEXT_ZOOM = 2.75;

export default function RouteTimesPreview({ slideId, interactive = false }: { slideId: string; interactive?: boolean }) {
  const slideData = useRouteTimesStore((state) => state.slides[slideId]);

  const backgroundColor = slideData?.backgroundColor || '#192F51';
  const titleColor = slideData?.titleColor || '#FFFFFF';
  const tableColor = slideData?.tableColor || '#FFFFFF';
  const tableTextColor = slideData?.tableTextColor || '#000000';
  const bgImage = useAvailableImage(slideData?.bgImage || '');
  const logoImage = slideData?.logoImage || '';
  const routeName = slideData?.routeName || '';
  const displayName = slideData?.displayName || '';
  const showTitle = slideData?.showTitle !== false;
  const description = slideData?.description || '';
  const selectedRoute = slideData?.selectedRoute;
  const viewMode = slideData?.viewMode || 'map';
  const routeData: any = slideData?.routeData || [];
  const patternData = slideData?.patternData;
  const isLoading = slideData?.isLoading || false;
  const dataError = slideData?.dataError || false;
  const outageMessage = slideData?.outageMessage || '';
  const isShowingNextDay = slideData?.isShowingNextDay || false;
  const isShowingLaterToday = slideData?.isShowingLaterToday || false;
  const titleTextSize = slideData?.titleTextSize || 5;
  const contentTextSize = slideData?.contentTextSize || 5;
  const defaultFontFamily = useGeneralStore((state) => state.defaultFontFamily);
  const logoBaseHeight = useGeneralStore((state) => state.logoBaseHeight);
  const resolution = useGeneralStore((state) => state.resolution);
  const resScale = useResScale(resolution);
  const logoHeight = logoBaseHeight * resScale;
  const frame = useFrameSize();
  const portrait = !!frame && frame.h > frame.w;
  const textZoom = portrait ? { zoom: PORTRAIT_TEXT_ZOOM } : undefined;

  // Convert 1-10 scale to multiplier (5 = 1.0x, 1 = 0.6x, 10 = 1.5x)
  const titleSizeMultiplier = 0.5 + titleTextSize * 0.1;
  const contentSizeMultiplier = 0.5 + contentTextSize * 0.1;

  const hasContent = (html: string) => !!html && !!html.replace(/<[^>]*>/g, '').trim();

  const [currentTime, setCurrentTime] = useState(Date.now());
  const [mapLoaded, setMapLoaded] = useState(false);
  const [mapContainer, setMapContainer] = useState<HTMLDivElement | null>(null);
  const [selectedStop, setSelectedStop] = useState<number | null>(null);
  const mapRef = useRef<mapboxgl.Map | null>(null);
  const markersRef = useRef<mapboxgl.Marker[]>([]);
  const mapIdRef = useRef<string>(`map-${Math.random().toString(36).substr(2, 9)}`);
  const patternDataRef = useRef(patternData);
  const selectedRouteRef = useRef(selectedRoute);
  useEffect(() => { patternDataRef.current = patternData; }, [patternData]);
  useEffect(() => { selectedRouteRef.current = selectedRoute; }, [selectedRoute]);

  useEffect(() => {
    const interval = setInterval(() => {
      setCurrentTime(Date.now());
    }, 30000); // Update every 30 seconds

    return () => clearInterval(interval);
  }, []);

  // Initialize map when in map view
  useEffect(() => {
    setMapLoaded(false);

    if (viewMode !== 'map') {
      // Clean up map when switching away from map view
      if (mapRef.current) {
        try {
          markersRef.current.forEach(marker => marker.remove());
          markersRef.current = [];
          mapRef.current.remove();
          mapRef.current = null;
        } catch (e) {
          console.error('Error cleaning up map:', e);
          mapRef.current = null;
        }
      }
      return;
    }

    // Wait for container to be available
    if (!mapContainer) {
      return;
    }

    // Clean up any existing map
    if (mapRef.current) {
      try {
        markersRef.current.forEach(marker => marker.remove());
        markersRef.current = [];
        mapRef.current.remove();
      } catch (e) {
        console.error('Error removing existing map:', e);
      }
      mapRef.current = null;
    }

    // Calculate initial bounds from pattern data if available.
    const pd = patternDataRef.current;
    const initialBounds = (pd?.stops && pd.stops.length > 0)
      ? calculateRouteBounds(pd.stops, pd.coordinates)
      : null;

    let removed = false;

    try {
      // Create new map - use bounds if available, otherwise default center
      const map = new mapboxgl.Map({
        container: mapContainer,
        style: 'mapbox://styles/mapbox/streets-v12',
        ...(initialBounds ? {
          bounds: initialBounds,
          fitBoundsOptions: { padding: 50, maxZoom: 15 }
        } : {
          center: [-73.7562, 42.6526] as [number, number], // Default to Albany
          zoom: 12
        }),
        attributionControl: false,
      });

      // Store reference
      mapRef.current = map;

      map.scrollZoom.disable();
      map.boxZoom.disable();
      map.dragRotate.disable();
      map.keyboard.disable();
      if (interactive) {
        map.touchZoomRotate.disableRotation();
        map.addControl(new mapboxgl.NavigationControl({ showCompass: false }), 'top-right');
        const controls = map.getContainer().querySelector<HTMLElement>('.mapboxgl-ctrl-top-right');
        if (controls) controls.style.zoom = String(PORTRAIT_TEXT_ZOOM);
      } else {
        map.dragPan.disable();
        map.doubleClickZoom.disable();
        map.touchZoomRotate.disable();
      }

      // Force a resize and mark as loaded after map loads
      map.once('load', () => {
        if (removed) return; 
        map.resize();
        setMapLoaded(true);

        const currentPd = patternDataRef.current;
        const currentRoute = selectedRouteRef.current;
        if (currentPd) {
          const newMarkers = renderRouteOnMap({
            map,
            patternData: currentPd,
            selectedRoute: currentRoute,
            markers: markersRef.current,
          });
          markersRef.current = newMarkers;
          sizeMarkers(null);

          if ((currentPd.stops && currentPd.stops.length > 0) || (currentPd.coordinates && currentPd.coordinates.length > 0)) {
            const bounds = calculateRouteBounds(currentPd.stops, currentPd.coordinates);
            if (bounds) {
              requestAnimationFrame(() => {
                if (!removed) {
                  map.resize();
                  map.fitBounds(bounds, { padding: 80, maxZoom: 15 });
                }
              });
            }
          }
        }
      });
    } catch (e) {
      console.error('Error creating map:', e);
    }

    return () => {
      removed = true;
      setMapLoaded(false);
      if (mapRef.current) {
        try {
          markersRef.current.forEach(marker => marker.remove());
          markersRef.current = [];
          mapRef.current.remove();
          mapRef.current = null;
        } catch (e) {
          console.error('Error in cleanup:', e);
          mapRef.current = null;
        }
      }
    };
  }, [viewMode, slideId, mapContainer, interactive]);

  // Update map with pattern data changes
  useEffect(() => {
    if (!mapRef.current || viewMode !== 'map' || !patternData) {return;}

    const updateMapData = () => {
      if (!mapRef.current) {return;}

      // Render route and stops
      const newMarkers = renderRouteOnMap({
        map: mapRef.current,
        patternData,
        selectedRoute,
        markers: markersRef.current,
      });
      markersRef.current = newMarkers;
      sizeMarkers(null);

      // Update bounds if we have stops or route coordinates
      if ((patternData.stops && patternData.stops.length > 0) || (patternData.coordinates && patternData.coordinates.length > 0)) {
        const bounds = calculateRouteBounds(patternData.stops, patternData.coordinates);
        if (bounds) {
          // Ensure map knows its container size before fitting bounds
          mapRef.current.resize();
          mapRef.current.fitBounds(bounds, {
            padding: 80,
            maxZoom: 15,
          });
        }
      }
    };

    // Wait for map to be fully idle before updating
    if (mapRef.current.loaded()) {
      // Use requestAnimationFrame to ensure container is sized
      requestAnimationFrame(() => updateMapData());
    } else {
      mapRef.current.once('idle', updateMapData);
    }
  }, [patternData, selectedRoute, viewMode]);

  useEffect(() => {
    if (!mapContainer || !mapLoaded) return;
    const observer = new ResizeObserver(() => {
      const map = mapRef.current;
      const pd = patternDataRef.current;
      if (!map) return;
      map.resize();
      const bounds = pd ? calculateRouteBounds(pd.stops, pd.coordinates) : null;
      if (bounds) map.fitBounds(bounds, { padding: 80, maxZoom: 15, duration: 0 });
    });
    observer.observe(mapContainer);
    return () => observer.disconnect();
  }, [mapContainer, mapLoaded]);


  // Get unique trips for timetable view
  const getUniqueTrips = (): TripData[] => {
    if (!routeData || routeData.length === 0) {return [];}

    const tripsMap = new Map<string, TripData>();

    // Process timetable data format (from fetchRouteTimetable)
    (routeData as RouteDataItem[]).forEach(item => {
      // Check if this is timetable format with stops array containing departures
      if (item.stops && item.stops[0] && 'departures' in item.stops[0]) {
        const stop = item.stops[0] as StopWithDepartures;
        const stopId = stop.stopId || stop.stop_id;

        stop.departures?.forEach((dep: Departure) => {
          if (!tripsMap.has(dep.tripId)) {
            tripsMap.set(dep.tripId, {
              tripId: dep.tripId,
              headsign: dep.headsign,
              stops: new Map(),
            });
          }
          const tripData = tripsMap.get(dep.tripId);
          if (tripData) {
            tripData.stops.set(stopId, dep);
          }
        });
      }
    });

    // Sort trips by first departure time
    const trips = Array.from(tripsMap.values());
    trips.sort((a, b) => {
      const aFirstDep = Array.from(a.stops.values())[0] as Departure | undefined;
      const bFirstDep = Array.from(b.stops.values())[0] as Departure | undefined;
      return (aFirstDep?.departTime || 0) - (bFirstDep?.departTime || 0);
    });

    // If no upcoming trips, show all trips (they'll be for tomorrow)
    const upcomingTrips = trips.filter(trip => {
      const firstDep = Array.from(trip.stops.values())[0] as Departure | undefined;
      return firstDep && firstDep.departTime >= currentTime;
    });

    // Return upcoming trips if available, otherwise return all trips (next day's schedule)
    return upcomingTrips.length > 0 ? upcomingTrips : trips;
  };

  // Get all stops for timetable columns
  const getAllStops = (): StopInfo[] => {
    // First try patternData stops
    if (patternData?.stops && patternData.stops.length > 0) {
      return patternData.stops.map((stop: PatternStop) => ({
        id: stop.stopId || stop.id || '',
        name: stop.name || stop.stopName || '',
      }));
    }

    // Fall back to routeData if available
    if (routeData && routeData.length > 0) {
      return (routeData as RouteDataItem[]).map((item) => {
        const stop = item.stops?.[0];
        return {
          id: stop?.stopId || stop?.stop_id || '',
          name: stop?.stopName || stop?.stop_name || '',
        };
      });
    }

    return [];
  };

  /**
   * Get the appropriate rail icon based on agency name
   * Returns specific icons for LIRR, Metro-North, and Amtrak
   * Falls back to default rail icon for other rail services
   */
  const getRailIcon = (): string => {
    const agencyName = selectedRoute?.agency_name || selectedRoute?.services?.[0]?.agency_name || '';
    const agency = agencyName.toLowerCase();

    // LIRR (Long Island Rail Road)
    if (agency.includes('lirr') || agency.includes('long island')) {
      return 'images/lirr-rail-icon.png';
    }

    // Metro-North
    if (agency.includes('mnr') || agency.includes('metro-north') || agency.includes('metronorth') || agency.includes('metro north')) {
      return 'images/mn-rail-icon.png';
    }

    // Amtrak
    if (agency.includes('amtrak') || agency.includes('amtk')) {
      return 'images/amtrack-rail-icon.png';
    }

    // Default rail icon
    return 'images/rail-icon.png';
  };

  const getModeIcon = (type: string) => {
    // Use CSS mask to apply titleColor to the icon
    const iconStyle: React.CSSProperties = {
      height: '29px',
      width: '29px',
      marginRight: '5px',
      backgroundColor: titleColor,
      WebkitMaskSize: 'contain',
      maskSize: 'contain',
      WebkitMaskRepeat: 'no-repeat',
      maskRepeat: 'no-repeat',
      WebkitMaskPosition: 'center',
      maskPosition: 'center',
    };

    if(type == '0' || type == '2'){
      const railIcon = getRailIcon();
      return (
        <div style={{...iconStyle, WebkitMaskImage: `url(${railIcon})`, maskImage: `url(${railIcon})`}}></div>
      )
    } else if(type == '1') {
      return (
        <div style={{...iconStyle, WebkitMaskImage: 'url(images/subway-icon.png)', maskImage: 'url(images/subway-icon.png)'}}></div>
      )
    } else if(type == '3') {
      return (
        <div style={{...iconStyle, WebkitMaskImage: 'url(images/bus-icon.png)', maskImage: 'url(images/bus-icon.png)'}}></div>
      )
    }
  }

  const sizeMarkers = (selectedIndex: number | null) => {
    if (!interactive) return;
    markersRef.current.forEach((marker) => {
      const el = marker.getElement();
      const selected = el.textContent === String((selectedIndex ?? -1) + 1);
      el.style.width = el.style.height = selected ? '66px' : '42px';
      el.style.fontSize = selected ? '30px' : '20px';
      el.style.borderWidth = selected ? '5px' : '3px';
      el.style.zIndex = selected ? '20' : '10';
    });
  };

  const focusStop = (stop: PatternStop, index: number) => {
    const map = mapRef.current;
    const lngLat = stop.coordinates?.length === 2
      ? stop.coordinates as [number, number]
      : stop.lon !== undefined && stop.lat !== undefined ? [stop.lon, stop.lat] as [number, number] : null;
    if (!map || !lngLat) return;
    setSelectedStop(index);
    map.flyTo({ center: lngLat, zoom: 16, duration: 800 });
    sizeMarkers(index);
    const panel = mapContainer?.parentElement;
    if (panel && panel.getBoundingClientRect().top < 0) panel.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const renderMapView = () => {
    const stops = patternData?.stops || [];

    return (
      <div className={`flex h-full ${portrait ? "flex-col-reverse" : ""}`}>
        {/* Left Panel - Stop Times */}
        <div
          className={`${portrait ? "relative z-10 flex-1 min-h-0 border-t" : "w-[30%] border-r"} border-gray-200 overflow-y-auto`}
          style={{ backgroundColor: tableColor }}
        >
          <div className="p-4" style={textZoom}>
            <h3 className="font-semibold mb-3" style={{ color: tableTextColor, fontSize: `${16 * contentSizeMultiplier}px` }}>Stop Times</h3>
            <div className="space-y-3">
              {stops.map((stop: PatternStop, index: number) => {
                // Find departures for this stop - check both stop.id and stop.stopId
                const stopId = stop.stopId || stop.id;
                const stopData = (routeData as RouteDataItem[]).find(rd => {
                  const firstStop = rd.stops[0];
                  return firstStop && (
                    firstStop.stop_id === stopId ||
                    ('stopId' in firstStop && (firstStop as StopWithDepartures).stopId === stopId)
                  );
                });

                const stopDepartures = stopData?.stops[0] && 'departures' in stopData.stops[0]
                  ? (stopData.stops[0] as StopWithDepartures).departures
                  : [];

                // Get next 4 upcoming departures
                const upcomingDepartures = stopDepartures
                  .filter((dep: Departure) => dep.departTime >= currentTime)
                  .slice(0, 4);

                return (
                  <div
                    key={stopId || `stop-${index}`}
                    className={`border-b border-gray-100 pb-3 ${interactive ? "cursor-pointer -mx-2 px-2 pt-2 rounded" : ""}`}
                    style={interactive && selectedStop === index ? { backgroundColor: 'rgba(0,0,0,0.06)' } : undefined}
                    onClick={interactive ? () => focusStop(stop, index) : undefined}
                  >
                    <div className="flex items-start gap-2">
                      <div
                        className="w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold flex-shrink-0"
                        style={{
                          backgroundColor: selectedRoute?.route_color ? `#${selectedRoute.route_color}` : '#0074D9',
                          color: selectedRoute?.route_text_color ? `#${selectedRoute.route_text_color}` : '#FFFFFF',
                        }}
                      >
                        {index + 1}
                      </div>
                      <div className="flex-1">
                        <div className="font-medium text-sm mb-1" style={{ color: tableTextColor }}>
                          {stop.name}
                        </div>
                        {upcomingDepartures.length > 0 ? (
                          <div className="flex flex-wrap gap-x-2 gap-y-1">
                            {upcomingDepartures.map((dep: Departure, depIndex: number) => (
                              <div
                                key={`${dep.tripId}-${depIndex}`}
                                className="text-xs"
                                style={{
                                  color: tableTextColor,
                                  opacity: depIndex === 0 ? 1 : 0.7,
                                }}
                              >
                                <span className={depIndex === 0 ? 'font-semibold' : ''}>
                                  {formatDepartureTime(dep.departTime, currentTime)}
                                </span>
                                {dep.realtime && depIndex === 0 && (
                                  <span className="ml-1 text-green-600">●</span>
                                )}
                                {depIndex < upcomingDepartures.length - 1 && (
                                  <span className="mx-1">•</span>
                                )}
                              </div>
                            ))}
                          </div>
                        ) : (
                          <div className="text-xs" style={{ color: tableTextColor, opacity: 0.5 }}>
                            No upcoming departures
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Right Panel - Map */}
        <div
          className={portrait ? "relative z-0 flex-shrink-0 h-[40%] overflow-hidden" : "flex-1 relative"}
          style={portrait ? { clipPath: 'inset(0)', isolation: 'isolate' } : { minHeight: '400px' }}
        >
          <div
            ref={setMapContainer}
            id={mapIdRef.current}
            className="absolute inset-0"
            style={{
              width: '100%',
              height: '100%',
              visibility: mapLoaded ? 'visible' : 'hidden',
            }}
          />
          {!mapLoaded && (
            <div className="absolute inset-0 flex items-center justify-center bg-gray-100">
              <div className="text-center">
                <div className="animate-spin rounded-full h-8 w-8 border-t-2 border-blue-500 mx-auto mb-2" />
                <p className="text-gray-500">Loading map...</p>
              </div>
            </div>
          )}
        </div>
      </div>
    );
  };

  const renderTimetableView = () => {
    const stops = getAllStops();
    const trips = getUniqueTrips();

    const maxStops = interactive ? stops.length : portrait ? 3 : 5;
    const displayStops = stops.slice(0, maxStops);
    const stickyCell = (shaded: boolean): CSSProperties | undefined => interactive ? {
      position: 'sticky',
      left: 0,
      zIndex: 1,
      backgroundColor: tableColor,
      backgroundImage: shaded ? 'linear-gradient(rgba(0,0,0,0.05), rgba(0,0,0,0.05))' : undefined,
    } : undefined;

    // Check if there are different headsigns
    const uniqueHeadsigns = new Set(trips.map(trip => trip.headsign));
    const showTripColumn = uniqueHeadsigns.size > 1;

    // Check if there are no trips at all
    const hasNoTrips = trips.length === 0;

    return (
      <div className="h-full overflow-hidden p-4" style={{ backgroundColor: tableColor }}>
        <div className={portrait ? "" : "h-full"} style={textZoom}>
        {(isShowingNextDay || isShowingLaterToday) && (
          <div className="mb-3 px-3 py-2 bg-blue-50 border border-blue-200 rounded-lg">
            <p className="text-blue-800 text-sm font-medium">
              {isShowingLaterToday
                ? '🌙 Showing schedule for later today'
                : '📅 Showing tomorrow\'s schedule - no more departures today'}
            </p>
          </div>
        )}

        {hasNoTrips ? (
          <div className="h-full flex items-center justify-center">
            <div className="text-center p-8">
              <div className="mb-4">
                <svg className="w-16 h-16 mx-auto text-gray-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
              </div>
              <p className="text-lg font-medium mb-2" style={{ color: tableTextColor }}>
                No Schedule Available
              </p>
              <p className="text-sm opacity-75" style={{ color: tableTextColor }}>
                No departure times are currently available for this route.
              </p>
            </div>
          </div>
        ) : (
          <div className={interactive ? "overflow-x-auto" : "h-full"}>
            <table className={interactive ? "min-w-full border-collapse" : "w-full border-collapse table-fixed"}>
              <thead>
                <tr>
                  {showTripColumn && (
                    <th
                      className="text-left p-3 border-b-2 font-semibold"
                      style={{ color: tableTextColor, borderColor: tableTextColor, ...stickyCell(false), ...(interactive && { minWidth: '6rem' }) }}
                    >
                      Trip
                    </th>
                  )}
                  {displayStops.map((stop: StopInfo) => (
                    <th
                      key={stop.id}
                      className={`text-center p-2 border-b-2 font-semibold ${portrait ? "break-words leading-tight" : "truncate"}`}
                      style={{ color: tableTextColor, borderColor: tableTextColor, ...(interactive && { minWidth: '7rem' }) }}
                      title={stop.name}
                    >
                      {stop.name}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {trips.slice(0, 10).map((trip: TripData, tripIndex: number) => (
                  <tr key={trip.tripId} className={tripIndex % 2 === 0 ? 'bg-black/5' : ''}>
                    {showTripColumn && (
                      <td
                        className={`p-2 border-b font-medium ${interactive ? "" : "max-w-0"}`}
                        style={{ color: tableTextColor, ...stickyCell(tripIndex % 2 === 0) }}
                      >
                        <div className="flex items-center gap-2">
                          {!portrait && <span
                            className="px-2 py-1 text-xs font-bold rounded flex-shrink-0"
                            style={{
                              backgroundColor: selectedRoute?.route_color ? `#${selectedRoute.route_color}` : '#0074D9',
                              color: selectedRoute?.route_text_color ? `#${selectedRoute.route_text_color}` : '#FFFFFF',
                            }}
                          >
                            {selectedRoute?.route_short_name || 'Route'}
                          </span>}
                          <span className={`text-sm ${portrait ? "break-words leading-tight" : "truncate"}`} title={trip.headsign}>{trip.headsign}</span>
                        </div>
                      </td>
                    )}
                    {displayStops.map((stop: StopInfo) => {
                      const departure = trip.stops.get(stop.id);
                      return (
                        <td
                          key={stop.id || `stop-${stop.name}`}
                          className="text-center p-2 border-b whitespace-nowrap"
                          style={{ color: tableTextColor }}
                        >
                          {departure ? formatTime12Hour(departure.departTime) : '-'}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>

            {!interactive && stops.length > maxStops && (
              <div className="mt-4 p-3 bg-yellow-50 border border-yellow-200 rounded">
                <p className="text-yellow-800 text-sm">
                  ⚠️ Showing first {maxStops} stops only. Timetable view works best with fewer stops.
                </p>
              </div>
            )}
          </div>
        )}
        </div>
      </div>
    );
  };

  return (
    <div
      className="h-full w-full flex flex-col relative overflow-hidden"
      style={{
        backgroundColor: !bgImage ? backgroundColor : undefined,
        backgroundImage: bgImage ? `url(${proxyImageUrl(bgImage)})` : undefined,
        backgroundSize: 'cover',
        backgroundPosition: 'center',
        fontFamily: defaultFontFamily && defaultFontFamily !== 'System Default' ? defaultFontFamily : undefined,
      }}
    >

      {/* Header */}
      {showTitle && (
        <div className="p-4 z-10 flex items-center" style={textZoom}>
          <div className="flex-1">
            <h1
              className="font-bold flex items-center gap-3"
              style={{ color: titleColor, fontSize: `${24 * titleSizeMultiplier}px` }}
            >
              {selectedRoute ? (
                <>
                  {getModeIcon(selectedRoute.route_type)}

                  {selectedRoute.route_short_name && (
                    <span
                      className="inline-block px-3 py-1 rounded"
                      style={{
                        backgroundColor: selectedRoute.route_color
                          ? `#${selectedRoute.route_color}`
                          : '#0074D9',
                        color: selectedRoute.route_text_color
                          ? `#${selectedRoute.route_text_color}`
                          : '#FFFFFF',
                      }}
                    >
                      {selectedRoute.route_short_name}
                    </span>
                  )}

                  {hasContent(displayName)
                    ? <span className="rich-text-content" dangerouslySetInnerHTML={{ __html: displayName }} />
                    : <span>{selectedRoute.route_long_name || routeName}</span>
                  }
                </>
              ) : (
                hasContent(displayName)
                  ? <span className="rich-text-content" dangerouslySetInnerHTML={{ __html: displayName }} />
                  : <span>{routeName || 'Select a Route'}</span>
              )}
            </h1>
            {hasContent(description) && (
              <p className="mt-2 rich-text-content" style={{ color: titleColor, opacity: 0.9, fontSize: `${14 * titleSizeMultiplier}px` }}
                dangerouslySetInnerHTML={{ __html: description }}
              />
            )}
          </div>
          {logoImage && (
            <img
              src={proxyImageUrl(logoImage)}
              alt="Logo"
              className="object-contain ml-4 flex-shrink-0"
              style={{ height: logoHeight }}
            />
          )}
        </div>
      )}

      {/* Content Area */}
      <div className="flex-1 relative z-10 overflow-hidden">
        {isLoading ? (
          <div className="h-full flex items-center justify-center">
            <div className="text-center">
              <div className="animate-spin rounded-full h-12 w-12 border-t-4 border-blue-500 border-solid mx-auto mb-4" />
              <p style={{ color: titleColor }}>Loading route data...</p>
            </div>
          </div>
        ) : selectedRoute ? (
          viewMode === 'map' ? renderMapView() : renderTimetableView()
        ) : (
          <div className="h-full flex items-center justify-center">
            <p className="text-gray-500">Please select a route to display</p>
          </div>
        )}

      {dataError && (
        <div className="absolute bottom-0 left-0 right-0 z-50 bg-black/80 text-white text-center px-4 py-3 text-base font-medium">
          {outageMessage || 'Live transit data is currently unavailable.'}
        </div>
      )}
      </div>
    </div>
  );
}
