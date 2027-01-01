'use client';
import { getOrgConfig, getOrgConfigByDiyShortcode } from '@/lib/orgConfig';
import WatchPartyCountdownPreview from '@/modules/org-ferryhawks/watch-party-countdown/preview';
import FerrySchedulePreview from '@/modules/org-ferryhawks/ferry-schedule/preview';
import SIRSchedulePreview from '@/modules/org-ferryhawks/sir-schedule/preview';
import FixedRoutePreview from '@/modules/fixed-routes/preview';
import QRSlidePreview from '@/modules/qr/preview';
import Template1Preview from '@/modules/template-1/preview';
import Template2Preview from '@/modules/template-2/preview';
import Template3Preview from '@/modules/template-3/preview';
import TransitDestinationPreview from '@/modules/transit-destinations/preview';
import ImageOnlyPreview from '@/modules/image-only/preview';
import WeatherPreview from '@/modules/weather/preview';
import { fetchWeatherData } from '@/services/data-gathering/fetchWeatherData';
import { fetchCitibikeData } from '@/services/data-gathering/fetchCitibikeData';
import { fetchStopData, upcomingArrivals } from '@/services/data-gathering/fetchStopData';
import { currentRouteIds, type StopAnswer } from '@/lib/currentRouteIds';
import { reportRouteFallbacks } from '@/lib/reportRouteFallbacks';
import { matchesHeadsign } from '@/lib/stop-arrivals-filters';
import TrafficCorridorPreview from '@/modules/traffic-corridor/preview';
import TrafficCongestionPreview from '@/modules/traffic-congestion/preview';
import WebEmbedPreview from '@/modules/web-embed/preview';
import { fetchTrafficData } from '@/services/data-gathering/fetchTrafficData';
import { useTrafficCorridorStore } from '@/modules/traffic-corridor/store';
import { getDestinationData } from '@/services/data-gathering/getDestinationData';
import { SetupSlides } from '@/services/setup';
import { hideBrokenImages, reportMissingImages } from '@/lib/uploadedImages';
import { buildRouteLineNameMap, arrivalRouteLabel } from '@/utils/routeLineNames';
import { namedServices } from '@/utils/uniqueArrivals';
import { useFixedRouteStore } from '@/modules/fixed-routes/store';
import { useGeneralStore } from '@/stores/general';
import { ResolutionFrame } from '@/components/resolution-frame';
import { useTransitDestinationsStore } from '@/modules/transit-destinations/store';
import { useTransitRouteStore } from '@/modules/transit-routes/store';
import { useRouteTimesStore } from '@/modules/route-times/store';
import { fetchCompleteRouteData } from '@/services/route-times/routeDataFetcher';
import { useEffect, useState, useCallback, useRef } from 'react';
import { useSearchParams } from 'next/navigation';
import dynamic from 'next/dynamic';
import { SlideErrorBoundary } from '@/components/slide-error-boundary';
import Footer, { HideSlideFootersContext } from '@/components/shared-components/footer';
import { withMapSupport } from '@/components/map-slide-gate';

// Map slides load on demand, and only on displays that can draw maps; others show a notice instead.
const TransitRoutesPreview = withMapSupport(
  dynamic(() => import('@/modules/transit-routes/preview'), { ssr: false }),
  'Transit Route Destination Map Page',
);
const CitibikePreview = withMapSupport(
  dynamic(() => import('@/modules/citibike/preview'), { ssr: false }),
  'Micromobility Page',
);
const RouteTimesPreview = withMapSupport(
  dynamic(() => import('@/modules/route-times/preview'), { ssr: false }),
  'Route Times Page',
);


function isSlideVisible(slide: any, now: Date): boolean {
  if (slide.hidden) return false;
  const schedule = slide.schedule;
  if (!schedule?.enabled) return true;

  const currentMinutes = now.getHours() * 60 + now.getMinutes();
  const [startH, startM] = (schedule.startTime || '00:00').split(':').map(Number);
  const [endH, endM] = (schedule.endTime || '23:59').split(':').map(Number);
  const startMinutes = startH * 60 + startM;
  const endMinutes = endH * 60 + endM;

  if (startMinutes <= endMinutes) {
    return currentMinutes >= startMinutes && currentMinutes <= endMinutes;
  }
  return currentMinutes >= startMinutes || currentMinutes <= endMinutes;
}

export default function PublishedPage({ shortcode }: { shortcode: string }) {
  const searchParams = useSearchParams();
  const isTvMode = searchParams.get('mode') === 'tv';

  const [now, setNow] = useState(() => new Date());

  const allSlides = useGeneralStore((state) => state.slides);
  const customSlideOrder = useGeneralStore((state) => state.customSlideOrder);
  const orgSlideOverrides = useGeneralStore((state) => state.orgSlideOverrides ?? {});

  // Inject org custom slides into the rotation (no editor, published-only)
  // Match by org shortcode key OR by diyShortcode (so BQMHXD and /ferryhawks both work)
  const orgConfig = getOrgConfig(shortcode) ?? getOrgConfigByDiyShortcode(shortcode);
  const orgSlides = orgConfig?.customSlides ?? [];
  const orgSlideMap = Object.fromEntries(orgSlides.map((s) => [s.id, s]));

  // Use customSlideOrder (restored from the backend by SetupSlides) to interleave org and DIY
  // slides in the user's chosen order. Falls back to position-based prepend/append for legacy
  // payloads that pre-date custom ordering, or before SetupSlides has populated allSlides.
  let mergedSlides: any[];
  if (customSlideOrder && customSlideOrder.length > 0 && allSlides.length > 0) {
    const diySlideMap = new Map(allSlides.map((s: any) => [s.id, s]));
    mergedSlides = customSlideOrder
      .map((id: string) => {
        const orgSlide = orgSlideMap[id];
        if (orgSlide && !orgSlide.hidden) {
          const override = orgSlideOverrides[id];
          if (override) {
            return {
              ...orgSlide,
              ...(override.hidden != null ? { hidden: override.hidden } : {}),
              ...(override.duration != null ? { duration: override.duration } : {}),
              ...(override.schedule ? { schedule: override.schedule } : {}),
            };
          }
          return orgSlide;
        }
        return diySlideMap.get(id) ?? null;
      })
      .filter(Boolean);
    const orderSet = new Set(customSlideOrder);
    for (const s of allSlides) {
      if (!orderSet.has(s.id)) mergedSlides.push(s);
    }
  } else {
    const prependSlides = orgSlides.filter((s: any) => !s.position || s.position === 'prepend');
    const appendSlides = orgSlides.filter((s: any) => s.position === 'append');
    const orgSlideIdsInAllSlides = new Set(
      allSlides.filter((s: any) => orgSlides.some((os: any) => os.id === s.id)).map((s: any) => s.id)
    );
    const prependToInject = prependSlides.filter((s: any) => !orgSlideIdsInAllSlides.has(s.id));
    const appendToInject = appendSlides.filter((s: any) => !orgSlideIdsInAllSlides.has(s.id));
    mergedSlides = [...prependToInject, ...allSlides, ...appendToInject];
  }

  const onlyParam = searchParams.get('only')?.toLowerCase().trim().replace(/\+/g, ' ') || null;
  const slides = mergedSlides.filter((s: any) => {
    if (!isSlideVisible(s, now)) return false;
    if (!onlyParam) return true;
    return (
      s.type?.toLowerCase() === onlyParam ||
      s.label?.toLowerCase() === onlyParam
    );
  });
  const rotationInterval = useGeneralStore((state) => state.rotationInterval || 20);
  const resolution = useGeneralStore((state) => state.resolution || '1920x1080');
  const defaultFontFamily = useGeneralStore((state) => state.defaultFontFamily);

  const parseResolution = (res: string) => {
    const [w, h] = res.split('x').map(Number);
    return { w: w || 1920, h: h || 1080 };
  };
  const { w: logicalW, h: logicalH } = parseResolution(resolution);

  const fontFamilyStyle = defaultFontFamily && defaultFontFamily !== 'System Default'
    ? { fontFamily: defaultFontFamily }
    : {};
  const [activeIndex, setActiveIndex] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [screens] = useState<any[]>([]);
  // Measured after mount so the first render matches the server's.
  const [viewportSize, setViewportSize] = useState({ w: 0, h: 0 });
  const intervalRef = useRef<NodeJS.Timeout | null>(null);
  const versionPollRef = useRef<NodeJS.Timeout | null>(null);
  const deployedBuildId = useRef<string | null>(null);

  const currentSlide = slides?.[activeIndex] || null;

  const setDestinationData = useTransitDestinationsStore((state) => state.setDestinationData);
  const setDataError = useTransitDestinationsStore((state) => state.setDataError);


  const setScheduleData = useFixedRouteStore((state) => state.setScheduleData);
  const setFixedRouteDataError = useFixedRouteStore((state) => state.setDataError);
  const setFixedRouteIsLoading = useFixedRouteStore((state) => state.setIsLoading);

  const setTransitRoutesDataError = useTransitRouteStore((state) => state.setDataError);

  const setRoutesData = useTransitRouteStore((state) => state.setRoutes);
  const setRouteTimesPatternData = useRouteTimesStore((state) => state.setPatternData);
  const setRouteTimesRouteData = useRouteTimesStore((state) => state.setRouteData);
  const setRouteTimesIsLoading = useRouteTimesStore((state) => state.setIsLoading);
  const setRouteTimesDataError = useRouteTimesStore((state) => state.setDataError);

  const shouldSkipSlide = (slide: any): boolean => {
    if (slide.type === 'transit-destinations') {
      const s = useTransitDestinationsStore.getState().slides[slide.id];
      return !!(s?.skipOnError && s?.dataError);
    }
    if (slide.type === 'fixed-routes') {
      const s = useFixedRouteStore.getState().slides[slide.id];
      return !!(s?.skipOnError && s?.dataError);
    }
    if (slide.type === 'route-times') {
      const s = useRouteTimesStore.getState().slides[slide.id];
      return !!(s?.skipOnError && s?.dataError);
    }
    return false;
  };

  const goToNextSlide = useCallback(() => {
    setActiveIndex((prev) => {
      const total = slides.length;
      for (let i = 1; i <= total; i++) {
        const nextIdx = (prev + i) % total;
        if (!shouldSkipSlide(slides[nextIdx])) return nextIdx;
      }
      return (prev + 1) % total;
    });
  }, [slides]);

  const handleKeyDown = useCallback(
    (event: KeyboardEvent) => {
      if (!isTvMode) {return;} // Only handle keyboard navigation in TV mode

      if (event.key === 'ArrowRight') {
        setActiveIndex((currentIndex) => (currentIndex + 1) % slides.length);
      } else if (event.key === 'ArrowLeft') {
        setActiveIndex((currentIndex) => (currentIndex - 1 + slides.length) % slides.length);
      }
    },
    [slides.length, isTvMode]
  );

  useEffect(() => {
    const interval = setInterval(() => setNow(new Date()), 60_000);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    if (slides.length > 0 && activeIndex >= slides.length) {
      setActiveIndex(0);
    }
  }, [slides.length]);

  useEffect(() => {
    if (!isTvMode) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    document.documentElement.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prev;
      document.documentElement.style.overflow = '';
    };
  }, [isTvMode]);

  useEffect(() => {
    const update = () => setViewportSize({ w: window.innerWidth, h: window.innerHeight });
    update();
    window.addEventListener('resize', update);
    return () => window.removeEventListener('resize', update);
  }, []);

  // Auto-rotation effect - only in TV mode
  useEffect(() => {
    if (!isTvMode || slides.length <= 1) return;
    const slideDuration = (slides[activeIndex]?.duration ?? rotationInterval);
    if (slideDuration <= 0) return;
    const timer = setTimeout(goToNextSlide, slideDuration * 1000);
    return () => clearTimeout(timer);
  }, [isTvMode, slides.length, activeIndex, rotationInterval, goToNextSlide]);

  useEffect(() => {
    const loadSlides = async () => {
      // For org sites, load DIY slides from diyShortcode if set; otherwise skip SetupSlides
      const effectiveShortcode = orgConfig?.diyShortcode ?? (orgConfig ? null : shortcode);
      try {
        if (effectiveShortcode) {
          const config = await SetupSlides(effectiveShortcode);
          reportMissingImages(shortcode, config);
        }
      } catch (err) {
        console.error('[SETUP] SetupSlides failed:', err);
      }
      if (shortcode) {
        setIsLoading(false);
        // Non-SKIDS — fire immediately
        getWeatherData();
        getTrafficCorridorData();
        // SKIDS fetchers — stagger to avoid overwhelming the API with simultaneous requests
        getFixedRouteData();
        setTimeout(() => getTransitDestinationData(), 2000);
        setTimeout(() => getCitibikeData(), 4000);
        setTimeout(() => getTransitRoutesData(), 6000);
        setTimeout(() => getRouteTimesData(), 8000);
      }
    };
    loadSlides();
  }, [shortcode]);

  useEffect(() => hideBrokenImages(), []);

  // Log page visit for metrics
  useEffect(() => {
    if (!shortcode) return;
    const backendUrl = process.env.NEXT_PUBLIC_BACKEND_URL;
    if (!backendUrl) return;

    const events: string[] = ['screen_view'];
    if (!isTvMode) events.push('qr_visit');

    events.forEach(event => {
      fetch(`${backendUrl}/logs`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ shortcode, event }),
      })
        .then(res => console.log(`[METRICS] ${event} logged — ${shortcode} — ${res.ok ? 'ok' : `failed ${res.status}`}`))
        .catch(err => console.warn(`[METRICS] ${event} log failed:`, err));
    });
  }, [shortcode, isTvMode]);

  // Heartbeat: log every 5 minutes while tab is visible
  useEffect(() => {
    if (!shortcode) return;
    const backendUrl = process.env.NEXT_PUBLIC_BACKEND_URL;
    if (!backendUrl) return;

    const HEARTBEAT_INTERVAL_MS = 30 * 1000; // 30 seconds

    const sendHeartbeat = () => {
      if (document.visibilityState !== 'visible') return;
      fetch(`${backendUrl}/logs`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ shortcode, event: 'heartbeat' }),
      })
        .then(res => console.log(`[METRICS] heartbeat logged — ${shortcode} — ${new Date().toLocaleTimeString()} — ${res.ok ? 'ok' : `failed ${res.status}`}`))
        .catch(err => console.warn(`[METRICS] heartbeat log failed:`, err));
    };

    const intervalId = setInterval(sendHeartbeat, HEARTBEAT_INTERVAL_MS);

    // Resume/pause heartbeat when tab visibility changes
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        // Tab just became visible again — send one immediately then let interval continue
        sendHeartbeat();
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      clearInterval(intervalId);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [shortcode]);

  // Function and useEffect to fetch transit destination data every 60 seconds
  const getTransitDestinationData = async () => {
    console.log('[DATA UPDATE] Fetching transit destination data...', new Date().toLocaleTimeString());
    // Get current slides from store to avoid stale closure
    const currentSlides = useGeneralStore.getState().slides;
    const transitSlides = currentSlides.filter((slide: any) => slide.type === 'transit-destinations');

    if (!transitSlides.length) {
      console.log('[DATA UPDATE] No transit destination slides found');
      return;
    }

    for (const slide of transitSlides) {
      const currentState = useTransitDestinationsStore.getState().slides;
      const destinations = currentState[slide.id]?.destinations || [];
      const currentDestinationData = currentState[slide.id]?.destinationData || [];
      const maxWalkDistance = currentState[slide.id]?.maxWalkDistance;

      try {
        await getDestinationData(
          destinations,
          slide.id,
          setDestinationData,
          setDataError,
          currentDestinationData,
          maxWalkDistance != null ? { maxWalkDistance } : undefined
        );
        const updatedState = useTransitDestinationsStore.getState().slides;
        const updatedData = updatedState[slide.id]?.destinationData || [];
        console.log(`[DATA UPDATE] Transit destinations updated for slide ${slide.id}:`, updatedData);
      } catch (error) {
        console.error(`[DATA UPDATE] Failed to fetch data for slide ID ${slide.id}:`, error);
      }
    }
  };

  const getFixedRouteData = async () => {
    const currentSlides = useGeneralStore.getState().slides;
    const fixedRouteSlides = currentSlides.filter((slide: any) => slide.type === 'fixed-routes');
    if (!fixedRouteSlides.length) return;

    for (const slide of fixedRouteSlides) {
      const currentState = useFixedRouteStore.getState().slides;
      const selectedStop = currentState[slide.id]?.selectedStop;
      const serviceSelections = currentState[slide.id]?.serviceSelections;
      const columnMode = currentState[slide.id]?.columnMode;
      const columnServiceSelections = currentState[slide.id]?.columnServiceSelections;

      if (!selectedStop?.id || !selectedStop?.services?.length || !serviceSelections?.length) {
        console.warn('[STOP ARRIVALS] Skipping slide', slide.id, '— missing stop/service data. selectedStop:', selectedStop?.id, 'services:', selectedStop?.services?.length, 'selections:', serviceSelections?.length);
        continue;
      }

      const queryMap = new Map<string, { serviceId: string; stopId: string; organizationId: string }>();
      const activeSelections = columnMode && columnServiceSelections
        ? [...columnServiceSelections[0], ...columnServiceSelections[1]]
        : serviceSelections;

      for (const selection of activeSelections) {
        if (!selection.enabled) continue;

        const orgId = (selection as any).organizationId
          || selectedStop.services?.find((svc: any) => svc.id === selection.serviceId)?.organizationId;

        if (!orgId) continue;

        const stopIds = selection.selectedStopId.split(',').filter(Boolean);
        for (const stopId of stopIds) {
          const key = `${selection.serviceId}:${stopId}`;
          if (!queryMap.has(key)) {
            queryMap.set(key, { serviceId: selection.serviceId, stopId, organizationId: orgId });
          }
        }
      }

      const queries = Array.from(queryMap.values());
      console.log('[STOP ARRIVALS] Querying', queries.length, 'stop(s) for slide', slide.id, ':', queries.map(q => `${q.stopId}@${q.serviceId}`).join(', '));
      if (queries.length === 0) {
        setScheduleData(slide.id, []);
        setFixedRouteDataError(slide.id, false);
        setFixedRouteIsLoading(slide.id, false);
        continue;
      }

      const hasRowsLeft = () => {
        const { scheduleData, additionalStops, minArrivalMinutes } = useFixedRouteStore.getState().slides[slide.id] ?? {};
        const services = namedServices(serviceSelections, [selectedStop, ...(additionalStops || [])]);
        return upcomingArrivals(scheduleData ?? [], Date.now(), services, minArrivalMinutes ?? 0, !!(columnMode && columnServiceSelections)).length > 0;
      };

      setFixedRouteIsLoading(slide.id, true);
      try {
        const answers: StopAnswer[] = [];
        const allArrivals: any[] = [];
        const servingRoutesByService: Record<string, any[]> = {};
        let serverErrorCount = 0;
        let unknownStopCount = 0;
        for (const q of queries) {
          try {
            const data = await fetchStopData(q.stopId, q.serviceId, q.organizationId, { keepEarlyDepartures: true });
            if (!data) {
              unknownStopCount++;
              console.warn('[STOP ARRIVALS] No data returned for stop', q.stopId, '(likely 4xx from API)');
            }
            const tagged = (data?.trains || []).map((item: any) => ({
              destination: item.destination,
              routeId: item.routeId,
              agencyShortName: item.agencyShortName,
              routeShortName: item.routeShortName,
              routeLongName: item.routeLongName || '',
              routeType: item.routeType,
              routeColor: item.routeColor,
              routeTextColor: item.routeTextColor,
              time: item.arrivalTime,
              timestamp: item.arrivalTimestamp,
              arrivalScheduledTimestamp: item.arrivalScheduledTimestamp,
              isRealtime: item.isRealtime,
              tripId: item.tripId,
              duration: item.arrival,
              status: item.status,
              _sourceService: q.serviceId,
              _queryStopId: q.stopId,
              receivedAt: Date.now(),
            }));
            allArrivals.push(...tagged);
            if (data) answers.push({ serviceId: q.serviceId, stopId: q.stopId, routes: data.routes });
            if (data?.routes?.length) {
              if (!servingRoutesByService[q.serviceId]) servingRoutesByService[q.serviceId] = [];
              const existing = new Set(servingRoutesByService[q.serviceId].map((r: any) => r.id));
              for (const r of data.routes) {
                if (!existing.has(r.id)) { servingRoutesByService[q.serviceId].push(r); existing.add(r.id); }
              }
            }
          } catch (err) {
            serverErrorCount++;
            console.warn('[DATA UPDATE] Failed to fetch arrivals:', err);
          }
        }

        if (serverErrorCount + unknownStopCount === queries.length) {
          // Services and stops that are all unknown have no times, so earlier ones are cleared. After a server error they stay.
          if (unknownStopCount === queries.length) setScheduleData(slide.id, []);
          // All queries failed — only show the error banner if there's no cached data to fall back on
          setFixedRouteDataError(slide.id, !hasRowsLeft());
          setFixedRouteIsLoading(slide.id, false);
          continue;
        }

        const columns = !!(columnMode && columnServiceSelections);
        const saved = [...serviceSelections, ...(columnServiceSelections?.[0] || []), ...(columnServiceSelections?.[1] || [])];
        const resolved = activeSelections.map(s => currentRouteIds(s, answers, allArrivals, saved, columns));
        const fallbacks = [];
        for (const result of resolved) {
          if (!columns && resolved.find(r => r.selection.serviceId === result.selection.serviceId) !== result) continue;
          if (result.selection.enabled && result.fallback) fallbacks.push(result.fallback);
        }
        reportRouteFallbacks(shortcode, slide.id, fallbacks);

        if (!(columnMode && columnServiceSelections)) {
          const serviceSelections = resolved.map(result => result.selection);
          const onChosenRoute = (arr: any) => {
            const selection = serviceSelections.find((s: any) => s.serviceId === arr._sourceService);
            if (!selection || !selection.enabledRouteIds || selection.enabledRouteIds.length === 0) return true;
            if (selection.exactRouteIds && arr.routeId) return selection.exactRouteIds.has(arr.routeId);
            if (!arr.routeId && !arr.routeShortName) return true;
            if (arr.routeId && selection.enabledRouteIds.includes(arr.routeId)) return true;
            if (arr.routeShortName && selection.enabledRouteIds.includes(arr.routeShortName)) return true;
            const servingRoutes = servingRoutesByService[arr._sourceService] || [];
            if (arr.routeShortName && servingRoutes.length) {
              for (const route of servingRoutes) {
                if (selection.enabledRouteIds.includes(route.id) && route.shortName === arr.routeShortName) return true;
              }
            }
            return false;
          };
          for (const arr of allArrivals) {
            const selection = serviceSelections.find((s: any) => s.serviceId === arr._sourceService);
            arr.hidden = !onChosenRoute(arr) || !matchesHeadsign(arr, selection);
          }
        }

        const routeLineNameMap = buildRouteLineNameMap(
          Object.entries(servingRoutesByService).map(([serviceId, routes]) => ({ serviceId, routes }))
        );

        const commuterRailNameMap: Record<string, string> = {};
        for (const sel of serviceSelections) {
          if (!(sel as any).serviceId || !(sel as any).agencyName) continue;
          const agency = (sel as any).agencyName;
          if (/long island rail road|lirr/i.test(agency)) commuterRailNameMap[(sel as any).serviceId] = 'LIRR';
          else if (/metro.north railroad/i.test(agency)) commuterRailNameMap[(sel as any).serviceId] = 'MNR';
          else if (/staten island railway/i.test(agency)) commuterRailNameMap[(sel as any).serviceId] = 'SIR';
          else if (/nj transit rail/i.test(agency)) commuterRailNameMap[(sel as any).serviceId] = 'NJT';
          else if (/amtrak/i.test(agency)) commuterRailNameMap[(sel as any).serviceId] = 'AMT';
        }

        const displayArrivals = allArrivals.map((arr: any) => {
          const label = arrivalRouteLabel(arr, routeLineNameMap, commuterRailNameMap);
          return label === arr.routeShortName ? arr : { ...arr, routeShortName: label, _routeName: arr.routeShortName };
        });

        setScheduleData(slide.id, displayArrivals, answers);
        setFixedRouteDataError(slide.id, false);
        setFixedRouteIsLoading(slide.id, false);
        console.log(`[DATA UPDATE] Fixed route data updated for slide ${slide.id}:`, displayArrivals);
      } catch (error) {
        console.error(`[DATA UPDATE] Error fetching fixed route data for slide ${slide.id}:`, error);
        setFixedRouteDataError(slide.id, !hasRowsLeft());
        setFixedRouteIsLoading(slide.id, false);
      }
    }
  };

  const getTransitRoutesData = async () => {
    console.log('[DATA UPDATE] Fetching transit routes data...', new Date().toLocaleTimeString());
    // Get current slides from store to avoid stale closure
    const currentSlides = useGeneralStore.getState().slides;
    const transitRoutesSlides = currentSlides.filter((slide: any) => slide.type === 'transit-routes');

    if (!transitRoutesSlides.length) {
      console.log('[DATA UPDATE] No transit routes slides found');
      return;
    }

    for (const slide of transitRoutesSlides) {
      const currentState = useTransitRouteStore.getState().slides;
      const transitRouteData = currentState[slide.id]?.routes || [];
      // Pass includeGeometry: true for transit-routes (needed for map visualization)
      await getDestinationData(transitRouteData, slide.id, setRoutesData, setTransitRoutesDataError, [], { includeGeometry: true });
      const updatedState = useTransitRouteStore.getState().slides;
      const updatedData = updatedState[slide.id]?.routes || [];
      console.log(`[DATA UPDATE] Transit routes updated for slide ${slide.id}:`, updatedData);
    }
  };

  const getRouteTimesData = async () => {
    console.log('[DATA UPDATE] Fetching route times data...', new Date().toLocaleTimeString());
    // Get current slides from store to avoid stale closure
    const currentSlides = useGeneralStore.getState().slides;
    const routeTimesSlides = currentSlides.filter((slide: any) => slide.type === 'route-times');

    if (!routeTimesSlides.length) {
      console.log('[DATA UPDATE] No route times slides found');
      return;
    }

    for (const slide of routeTimesSlides) {
      const currentState = useRouteTimesStore.getState().slides;
      const slideData = currentState[slide.id];
      if (!slideData?.selectedRoute) {continue;}

      const hasExistingRouteData = !!slideData.routeData?.length;
      const hasPatternData = !!slideData.patternData;
      try {
        if (!hasExistingRouteData) {
          setRouteTimesIsLoading(slide.id, true);
        }

        const result = await fetchCompleteRouteData(slideData.selectedRoute, hasPatternData);

        if (result.patternData) {
          setRouteTimesPatternData(slide.id, result.patternData);
        }

        setRouteTimesRouteData(slide.id, result.timetableData, result.isNextDay, result.isLaterToday);
        setRouteTimesDataError(slide.id, false);
        setRouteTimesIsLoading(slide.id, false);

        console.log(`[DATA UPDATE] Route times updated for slide ${slide.id}:`, {
          patternData: result.patternData,
          timetableData: result.timetableData,
          isNextDay: result.isNextDay,
          isLaterToday: result.isLaterToday
        });
      } catch (error) {
        console.error(`[DATA UPDATE] Error fetching route times data for slide ${slide.id}:`, error);
        if (!hasExistingRouteData) {
          setRouteTimesDataError(slide.id, true);
          setRouteTimesIsLoading(slide.id, false);
        }
      }
    }
  };

  const getWeatherData = async () => {
    console.log('[DATA UPDATE] Fetching weather data...', new Date().toLocaleTimeString());
    const currentSlides = useGeneralStore.getState().slides;
    const weatherSlides = currentSlides.filter((slide: any) => slide.type === 'weather');

    if (!weatherSlides.length) {
      console.log('[DATA UPDATE] No weather slides found');
      return;
    }

    for (const slide of weatherSlides) {
      try {
        await fetchWeatherData(slide.id);
        console.log(`[DATA UPDATE] Weather data updated for slide ${slide.id}`);
      } catch (error) {
        console.error(`[DATA UPDATE] Error fetching weather data for slide ${slide.id}:`, error);
      }
    }
  };

  const getCitibikeData = async () => {
    console.log('[DATA UPDATE] Fetching citibike data...', new Date().toLocaleTimeString());
    const currentSlides = useGeneralStore.getState().slides;
    const citibikeSlides = currentSlides.filter((slide: any) => slide.type === 'citibike');

    if (!citibikeSlides.length) {
      console.log('[DATA UPDATE] No citibike slides found');
      return;
    }

    for (const slide of citibikeSlides) {
      try {
        await fetchCitibikeData(slide.id);
        console.log(`[DATA UPDATE] Citibike data updated for slide ${slide.id}`);
      } catch (error) {
        console.error(`[DATA UPDATE] Error fetching citibike data for slide ${slide.id}:`, error);
      }
    }
  };

  const getTrafficCorridorData = async () => {
    console.log('[DATA UPDATE] Fetching traffic corridor data...', new Date().toLocaleTimeString());
    const currentSlides = useGeneralStore.getState().slides;
    const corridorSlides = currentSlides.filter((slide: any) => slide.type === 'traffic-corridor');

    if (!corridorSlides.length) {
      console.log('[DATA UPDATE] No traffic corridor slides found');
      return;
    }

    const generalState = useGeneralStore.getState();
    const origin = generalState.coordinates;
    if (!origin?.lat || !origin?.lng) return;
    const originCoords: [number, number] = [origin.lng, origin.lat];

    for (const slide of corridorSlides) {
      const slideState = useTrafficCorridorStore.getState().slides[slide.id];
      if (!slideState?.tables) continue;

      const tables = slideState.tables;
      const destinations = tables
        .map((t: any) => t.coordinates)
        .filter((c: any): c is [number, number] => Array.isArray(c));

      if (!destinations.length) continue;

      try {
        const results = await fetchTrafficData(originCoords, destinations);
        const newTables = tables.map((table: any, i: number) => {
          const alternatives = results[i]?.alternatives ?? [];
          // Only update the time on existing corridors
          const updatedCorridors = (table.corridors ?? []).map((corridor: any) => {
            const match = alternatives.find((alt: any) => alt.label === corridor.apiLabel);
            return match ? { ...corridor, time: `${match.minutes} min` } : corridor;
          });
          return { ...table, corridors: updatedCorridors };
        });
        useTrafficCorridorStore.getState().setTables(slide.id, newTables);
        console.log(`[DATA UPDATE] Traffic corridor updated for slide ${slide.id}`);
      } catch (error) {
        console.error(`[DATA UPDATE] Error fetching traffic corridor data for slide ${slide.id}:`, error);
      }
    }
  };

  useEffect(() => {
    // Non-overlapping refresh loop. The old bare setInterval re-fired every 60s
    // regardless of whether the previous cycle had finished, so a slow/stalled
    // backend stacked overlapping cycles into a request storm that could pin the
    // API pod (the Jul 2026 incident). Here each cycle is fully awaited and the
    // next is scheduled only after it completes, with exponential backoff on
    // failure.
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | null = null;
    let consecutiveFailures = 0;
    const BASE_MS = 60000;
    const MAX_BACKOFF_MS = 5 * 60000;
    const sleep = (ms: number) => new Promise<void>((resolve) => { timer = setTimeout(resolve, ms); });

    const runCycle = async (): Promise<boolean> => {
      let hadError = false;
      const guard = async (label: string, fn: () => Promise<unknown>) => {
        try { await fn(); } catch (e) { hadError = true; console.error(`[DATA UPDATE] ${label} failed`, e); }
      };
      console.log('[DATA UPDATE] ========== refresh cycle start ==========');
      // Light/independent fetches together.
      await Promise.all([
        guard('weather', getWeatherData),
        guard('trafficCorridor', getTrafficCorridorData),
        guard('fixedRoute', getFixedRouteData),
      ]);
      // Stagger the heavier SKIDS fetches ~2s apart (as before) but awaited.
      const staggered: [string, () => Promise<unknown>][] = [
        ['transitDestination', getTransitDestinationData],
        ['citibike', getCitibikeData],
        ['transitRoutes', getTransitRoutesData],
        ['routeTimes', getRouteTimesData],
      ];
      for (const [label, fn] of staggered) {
        if (cancelled) return hadError;
        await sleep(2000);
        if (cancelled) return hadError;
        await guard(label, fn);
      }
      return hadError;
    };

    const loop = async () => {
      if (cancelled) return;
      const hadError = await runCycle();
      if (cancelled) return;
      consecutiveFailures = hadError ? consecutiveFailures + 1 : 0;
      const delay = hadError
        ? Math.min(BASE_MS * 2 ** consecutiveFailures, MAX_BACKOFF_MS)
        : BASE_MS;
      console.log(`[DATA UPDATE] next refresh in ${Math.round(delay / 1000)}s`);
      timer = setTimeout(loop, delay);
    };

    // Initial data load is handled by the loadSlides effect; start the recurring
    // loop one interval after mount.
    timer = setTimeout(loop, BASE_MS);
    console.log('[DATA UPDATE] Auto-refresh loop started (60 seconds, non-overlapping)');

    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
    };
  }, []);

  useEffect(() => {
    const poll = async () => {
      try {
        const res = await fetch('/api/version', { cache: 'no-store' });
        if (!res.ok) return;
        const { buildId } = await res.json();
        if (!deployedBuildId.current) {
          deployedBuildId.current = buildId;
        } else if (buildId !== deployedBuildId.current) {
          console.log('[VERSION] New deployment detected, reloading...');
          window.location.reload();
        }
      } catch {
        // network error — skip this poll
      }
    };

    poll();
    versionPollRef.current = setInterval(poll, 5 * 60 * 1000);

    return () => {
      if (versionPollRef.current) clearInterval(versionPollRef.current);
    };
  }, []);

  useEffect(() => {
    if (isTvMode) {
      window.addEventListener('keydown', handleKeyDown);
      return () => window.removeEventListener('keydown', handleKeyDown);
    }
  }, [handleKeyDown, isTvMode]);

  const renderSlidePreview = (type: string, slideId: string) => (
    <SlideErrorBoundary resetKey={slideId}>{renderSlideContent(type, slideId)}</SlideErrorBoundary>
  );

  const renderSlideContent = (type: string, slideId: string) => {
    switch (type) {
      case 'ferryhawks-watch-party-countdown': {
        const slideConfig = orgSlideMap[slideId];
        return slideConfig ? <WatchPartyCountdownPreview config={slideConfig} showFooter={orgSlideOverrides[slideId]?.showFooter ?? true} /> : null;
      }
      case 'ferryhawks-ferry-schedule': {
        const slideConfig = orgSlideMap[slideId];
        return slideConfig ? <FerrySchedulePreview config={slideConfig} showFooter={orgSlideOverrides[slideId]?.showFooter ?? true} /> : null;
      }
      case 'ferryhawks-sir-schedule': {
        const slideConfig = orgSlideMap[slideId];
        return slideConfig ? <SIRSchedulePreview config={slideConfig} showFooter={orgSlideOverrides[slideId]?.showFooter ?? true} /> : null;
      }
      case 'qr':
        return <QRSlidePreview slideId={slideId} interactive={!isTvMode} />;
      case 'transit-destinations':
        return <TransitDestinationPreview slideId={slideId} />;
      case 'fixed-routes':
        return <FixedRoutePreview slideId={slideId} />;
      case 'template-1':
        return <Template1Preview slideId={slideId} />;
      case 'template-2':
        return <Template2Preview slideId={slideId} />;
      case 'template-3':
        return <Template3Preview slideId={slideId} />;
      case 'image-only':
        return <ImageOnlyPreview slideId={slideId} />;
      case 'weather':
        return <WeatherPreview slideId={slideId} />;
      case 'citibike':
        return <CitibikePreview slideId={slideId} interactive={!isTvMode && isMobilePortrait} />;
      case 'transit-routes':
        return <TransitRoutesPreview slideId={slideId} noMapScroll={!isTvMode}/>;
      case 'route-times':
        return <RouteTimesPreview slideId={slideId} interactive={!isTvMode && isMobilePortrait} />;
      case 'traffic-corridor':
        return <TrafficCorridorPreview slideId={slideId} />;
      case 'traffic-congestion':
        return <TrafficCongestionPreview slideId={slideId} interactive={!isTvMode && isMobilePortrait} />;
      case 'web-embed':
        return <WebEmbedPreview slideId={slideId} />;
      default:
        return null;
    }
  };

  const isMobilePortrait = viewportSize.w > 0 && viewportSize.w < 768 && viewportSize.h > viewportSize.w;
  const isResponsive = resolution === 'responsive';
  const effectiveLW = isResponsive && isMobilePortrait ? 1080 : logicalW;
  const effectiveLH = isResponsive && isMobilePortrait ? 1920 : logicalH;
  const effectiveIsResponsive = isResponsive && !isMobilePortrait;

  // Phones always get portrait slides; the screen's resolution is for the TV.
  if (!isTvMode && isMobilePortrait) {
    const showPageFooter = slides.some((s: any) =>
      orgSlideMap[s.id] ? (orgSlideOverrides[s.id]?.showFooter ?? true) : (s.showFooter ?? true)
    );
    return (
      <div className="w-full min-h-screen bg-black" style={fontFamilyStyle}>
        {isLoading ? (
          <div className="flex flex-col items-center justify-center w-full h-screen bg-white">
            <h1 className="text-2xl font-bold">Loading slides...</h1>
          </div>
        ) : (
          <>
            <HideSlideFootersContext.Provider value={true}>
              {slides.map((slide: any) => (
                <ResolutionFrame key={slide.id} fit="width" logicalW={1080} logicalH={1920} fontFamilyStyle={fontFamilyStyle}>
                  {renderSlidePreview(slide.type, slide.id)}
                </ResolutionFrame>
              ))}
            </HideSlideFootersContext.Provider>
            {showPageFooter && <Footer height={44} />}
          </>
        )}
      </div>
    );
  }

  // Scrollable mode - show all slides vertically
  if (!isTvMode) {
    return (
      <div className="w-full min-h-screen bg-gray-100" style={fontFamilyStyle}>
        {isLoading ? (
          <div className="flex flex-col items-center justify-center w-full h-screen">
            <h1 className="text-2xl font-bold">Loading slides...</h1>
          </div>
        ) : (
          <div className="">
            {slides.map((slide: any, index: number) => (
              <div key={slide.id} className="w-full">
                <div className="bg-white rounded-lg shadow-lg overflow-hidden">
                  <div className="bg-gray-800 text-white px-4 py-2 text-sm font-medium">
                    Slide {index + 1}: {slide.type}
                  </div>
                  <div className="w-full h-[90vh]">
                    {effectiveIsResponsive ? (
                      <div className="w-full h-full" style={fontFamilyStyle}>{renderSlidePreview(slide.type, slide.id)}</div>
                    ) : (
                      <ResolutionFrame logicalW={effectiveLW} logicalH={effectiveLH} fontFamilyStyle={fontFamilyStyle}>
                        {renderSlidePreview(slide.type, slide.id)}
                      </ResolutionFrame>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  }

  // TV mode - slideshow with rotation
  const transitRoutesSlides = slides.filter((s: any) => s.type === 'transit-routes');
  const citibikeSlides = slides.filter((s: any) => s.type === 'citibike');
  const routeTimesSlides = slides.filter((s: any) => s.type === 'route-times');
  const webEmbedSlides = slides.filter((s: any) => s.type === 'web-embed');
  const congestionSlides = slides.filter((s: any) => s.type === 'traffic-congestion');
  const persistentTypes = new Set(['transit-routes', 'citibike', 'route-times', 'web-embed', 'traffic-congestion']);

  const innerContent = (
    <div className="w-full h-full bg-white relative overflow-hidden">
      {transitRoutesSlides.map((slide: any) => (
        <div
          key={slide.id}
          className={`absolute top-0 left-0 w-full h-full transition-opacity duration-300 ${
            currentSlide?.id === slide.id ? 'opacity-100 z-10' : 'opacity-0 pointer-events-none z-0'
          }`}
        >
          <SlideErrorBoundary resetKey={currentSlide?.id === slide.id}><TransitRoutesPreview slideId={slide.id} /></SlideErrorBoundary>
        </div>
      ))}

      {/* Persistent CitibikePreview — avoids WebGL context churn from mount/unmount */}
      {citibikeSlides.map((slide: any) => (
        <div
          key={slide.id}
          className={`absolute top-0 left-0 w-full h-full transition-opacity duration-300 ${
            currentSlide?.id === slide.id ? 'opacity-100 z-10' : 'opacity-0 pointer-events-none z-0'
          }`}
        >
          <SlideErrorBoundary resetKey={currentSlide?.id === slide.id}><CitibikePreview slideId={slide.id} /></SlideErrorBoundary>
        </div>
      ))}

      {/* Persistent RouteTimesPreview — same rationale as Citibike */}
      {routeTimesSlides.map((slide: any) => (
        <div
          key={slide.id}
          className={`absolute top-0 left-0 w-full h-full transition-opacity duration-300 ${
            currentSlide?.id === slide.id ? 'opacity-100 z-10' : 'opacity-0 pointer-events-none z-0'
          }`}
        >
          <SlideErrorBoundary resetKey={currentSlide?.id === slide.id}><RouteTimesPreview slideId={slide.id} /></SlideErrorBoundary>
        </div>
      ))}

      {congestionSlides.map((slide: any) => (
        <div
          key={slide.id}
          className={`absolute top-0 left-0 w-full h-full transition-opacity duration-300 ${
            currentSlide?.id === slide.id ? 'opacity-100 z-10' : 'opacity-0 pointer-events-none z-0'
          }`}
        >
          <SlideErrorBoundary resetKey={currentSlide?.id === slide.id}><TrafficCongestionPreview slideId={slide.id} /></SlideErrorBoundary>
        </div>
      ))}

      {webEmbedSlides.map((slide: any) => (
        <div
          key={slide.id}
          className={`absolute top-0 left-0 w-full h-full transition-opacity duration-300 ${
            currentSlide?.id === slide.id ? 'opacity-100 z-10' : 'opacity-0 pointer-events-none z-0'
          }`}
        >
          <SlideErrorBoundary resetKey={currentSlide?.id === slide.id}><WebEmbedPreview slideId={slide.id} /></SlideErrorBoundary>
        </div>
      ))}

      {currentSlide && currentSlide.id && !persistentTypes.has(currentSlide.type) ? (
        <div className="w-full h-full z-10 relative">
          {renderSlidePreview(currentSlide.type, currentSlide.id)}
        </div>
      ) : null}

      {/* Loading overlay — absolute so it covers any localStorage-hydrated slides underneath */}
      {isLoading && (
        <div className="absolute inset-0 z-50 bg-white flex flex-col items-center justify-center">
          <h1 className="text-2xl font-bold">Loading slides...</h1>
        </div>
      )}
    </div>
  );

  return (
    <div className="w-screen h-screen overflow-hidden bg-black">
      {effectiveIsResponsive ? (
        <div className="w-full h-full" style={fontFamilyStyle}>{innerContent}</div>
      ) : (
        <ResolutionFrame logicalW={effectiveLW} logicalH={effectiveLH} fontFamilyStyle={fontFamilyStyle}>
          {innerContent}
        </ResolutionFrame>
      )}
    </div>
  );
}
