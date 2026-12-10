import { useTransitDestinationsStore } from "@/modules/transit-destinations/store";
import { useFixedRouteStore } from "@/modules/fixed-routes/store";
import { useQRStore } from '@/modules/qr/store';
import { useGeneralStore } from '@/stores/general';
import { useTransitRouteStore } from "@/modules/transit-routes/store";
import { useTemplate1Store } from "@/modules/template-1/store";
import { useTemplate2Store } from "@/modules/template-2/store";
import { useTemplate3Store } from "@/modules/template-3/store";
import { useRouteTimesStore } from "@/modules/route-times/store";
import { useImageOnlyStore } from "@/modules/image-only/store";
import { useWeatherStore } from "@/modules/weather/store";
import { useCitibikeStore, KNOWN_PROVIDERS as CITIBIKE_KNOWN_PROVIDERS } from "@/modules/citibike/store";
import { useTrafficCorridorStore } from "@/modules/traffic-corridor/store";
import { useTrafficCongestionStore } from "@/modules/traffic-congestion/store";
import { useWebEmbedStore } from "@/modules/web-embed/store";
import { useFooterStore } from "@/stores/footer";
import { migrateHeadsignFilters } from "@/lib/stop-arrivals-filters";
import { getAllOrgSlideIds, getOrgConfigByDiyShortcode } from "@/lib/orgConfig";

// =============================================================================
// TEMPORARY MIGRATION: Remove after all stored configs have been re-published
// Migrates old API format (stop_id, service_guid, snake_case) to new format (id, serviceId, camelCase)
// Old format in database: stop_id, stop_name, services[].service_guid, route_short_name, etc.
// New format: id, name, services[].id, shortName, etc.
// =============================================================================

function migrateSelectedStop(stop: any): any {
  if (!stop) return stop;

  // Check if already in new format (has proper stop structure with services array)
  // New format has: { id: "stopId", services: [{ id: "serviceGuid", ... }] }
  if (stop.services && Array.isArray(stop.services) && stop.services[0]?.id && !stop.services[0]?.service_guid) {
    return stop;
  }

  // OLD FORMAT: selectedStop is actually a SERVICE object with _stopIds embedded:
  // { service_guid, organization_guid, agency_name, routes, _stopIds: ["12337"], _stopIdData: {...} }
  //
  // NEW FORMAT: selectedStop is a proper STOP object with services array:
  // { id: "12337", name: "...", services: [{ id: "service_guid", organizationId: "...", routes: [...] }] }

  // Handle old flat service format (service_guid at root level)
  if (stop.service_guid || (stop._stopIds && !stop.services)) {
    const stopId = stop._stopIds?.[0] || '';
    return {
      id: stopId,
      name: stop.stop_name ?? stop.name ?? '',
      lat: stop.stop_lat ?? stop.lat,
      lon: stop.stop_lon ?? stop.lon,
      locationType: stop._stopIdData?.[stopId]?.location_type ?? stop.location_type ?? stop.locationType,
      services: [{
        id: stop.service_guid ?? stop.id,
        organizationId: stop.organization_guid ?? stop.organizationId,
        agencyName: stop.agency_name ?? stop.agencyName,
        routes: (stop.routes || []).map((r: any) => ({
          id: r.route_id ?? r.id,
          shortName: r.route_short_name ?? r.shortName,
          longName: r.route_long_name ?? r.longName,
          color: r.route_color ?? r.color,
          textColor: r.route_text_color ?? r.textColor,
          headsigns: r.headsigns || [],
        })),
        _stopIds: stop._stopIds,
        _stopIdData: stop._stopIdData,
      }],
      linkedStops: [],
      _allStopIds: stop._allStopIds || stop._stopIds,
    };
  }

  // Handle intermediate format (stop with services array but old field names)
  return {
    id: stop.stop_id ?? stop.id,
    name: stop.stop_name ?? stop.name,
    lat: stop.stop_lat ?? stop.lat,
    lon: stop.stop_lon ?? stop.lon,
    locationType: stop.location_type ?? stop.locationType,
    services: (stop.services || []).map((svc: any) => ({
      id: svc.service_guid ?? svc.id,
      organizationId: svc.organization_guid ?? svc.organizationId,
      agencyName: svc.agency_name ?? svc.agencyName,
      routes: (svc.routes || []).map((r: any) => ({
        id: r.route_id ?? r.id,
        shortName: r.route_short_name ?? r.shortName,
        longName: r.route_long_name ?? r.longName,
        color: r.route_color ?? r.color,
        textColor: r.route_text_color ?? r.textColor,
        headsigns: r.headsigns || [],
      })),
      _stopIds: svc._stopIds,
      _stopIdData: svc._stopIdData,
    })),
    linkedStops: (stop.complex_stops || stop.linkedStops || []).map((ls: any) => ({
      id: ls.stop_id ?? ls.id,
      name: ls.stop_name ?? ls.name,
      services: (ls.services || []).map((svc: any) => ({
        id: svc.service_guid ?? svc.id,
        organizationId: svc.organization_guid ?? svc.organizationId,
        agencyName: svc.agency_name ?? svc.agencyName,
        routes: (svc.routes || []).map((r: any) => ({
          id: r.route_id ?? r.id,
          shortName: r.route_short_name ?? r.shortName,
          longName: r.route_long_name ?? r.longName,
          color: r.route_color ?? r.color,
          textColor: r.route_text_color ?? r.textColor,
          headsigns: r.headsigns || [],
        })),
      })),
    })),
    _allStopIds: stop._allStopIds,
    distance: stop.distance,
  };
}

function migrateServiceSelections(selections: any[], selectedStop: any): any[] {
  // If serviceSelections is missing, generate default from selectedStop.services
  if (!selections || !Array.isArray(selections) || selections.length === 0) {
    const services = selectedStop?.services || [];
    if (services.length === 0) return [];

    // Generate default selections - all services enabled, using the stop's ID
    const stopId = selectedStop?.id ?? selectedStop?.stop_id ?? '';
    return services.map((svc: any) => ({
      serviceId: svc.id ?? svc.service_guid,
      agencyName: svc.agencyName ?? svc.agency_name ?? 'Unknown',
      routes: (svc.routes || []).map((r: any) => ({
        id: r.id ?? r.route_id,
        shortName: r.shortName ?? r.route_short_name,
        longName: r.longName ?? r.route_long_name,
        color: r.color ?? r.route_color,
        textColor: r.textColor ?? r.route_text_color,
        headsigns: r.headsigns || [],
      })),
      enabled: true,
      selectedStopId: stopId,
      directionOptions: [{ stopId, label: 'All Directions', isAllDirections: true }],
      // undefined === all routes enabled (matcher convention).
      enabledRouteIds: undefined,
    }));
  }

  return selections.map((sel: any) => {
    // Migrate filters here, not in the editor's allStops effect, so the published page
    // and a no-network editor session both see route-scoped filters for legacy slides.
    const normalized = (sel.serviceId !== undefined && sel.service_guid === undefined)
      ? sel
      : {
          serviceId: sel.service_guid ?? sel.serviceId,
          agencyName: sel.agency_name ?? sel.agencyName,
          routes: (sel.routes || []).map((r: any) => ({
            id: r.route_id ?? r.id,
            shortName: r.route_short_name ?? r.shortName,
            longName: r.route_long_name ?? r.longName,
            color: r.route_color ?? r.color,
            textColor: r.route_text_color ?? r.textColor,
            headsigns: r.headsigns,
          })),
          enabled: sel.enabled,
          selectedStopId: sel.selectedStopId,
          selectedHeadsignFilters: sel.selectedHeadsignFilters,
          directionOptions: (sel.directionOptions || []).map((opt: any) => ({
            stopId: opt.stop_id ?? opt.stopId,
            label: opt.label,
            isAllDirections: opt.isAllDirections,
          })),
          enabledRouteIds: sel.enabledRouteIds,
        };

    return {
      ...normalized,
      selectedHeadsignFilters: migrateHeadsignFilters(
        normalized.selectedHeadsignFilters,
        normalized.routes,
        normalized.enabledRouteIds,
      ),
    };
  });
}

// =============================================================================

export async function SetupSlides(shortcode: string) {

  const backendUrl = process.env.NEXT_PUBLIC_BACKEND_URL;

  if (!backendUrl) {
    console.error('Backend URL is not defined in environment variables.');
    return Promise.reject(new Error('Missing backend URL'));
  }



  try {
    const response = await fetch(`${backendUrl}/config/${shortcode}`, {
      method: 'GET',
      headers: {
        'Content-Type': 'application/json',
      },
      cache: 'no-store',
    });

    if (!response.ok) {
      throw new Error(`Failed to publish: ${response.statusText}`);
    }

    const data = await response.json();

    await importData(data);
    return data;
  } catch (error) {
    console.error('Error publishing JSON:', error);
    throw error;
  }
}

async function importData(setup: any) {

  const {
    setCoordinates,
    setAddress,
    setSlides,
    setShortcode,
    setRotationInterval,
    setResolution,
    setPublishPassword,
    setIsTempPassword,
    setDefaultBackgroundColor,
    setDefaultTitleColor,
    setDefaultTextColor,
    setDefaultFontFamily,
    setDefaultTitleTextSize,
    setDefaultContentTextSize,
    setLogoBaseHeight
  } = useGeneralStore.getState();

  setCoordinates({ lat: setup.coordinates.lat, lng: setup.coordinates.lng });
  setAddress(setup.address || 'Albany, NY');
  setShortcode(setup.shortcode || '');
  setRotationInterval(setup.rotationInterval || 20);
  if (setup.resolution) setResolution(setup.resolution);
  if (setup.logoBaseHeight != null) setLogoBaseHeight(setup.logoBaseHeight);
  setPublishPassword(setup.publishPassword || '');
  setIsTempPassword(setup.isTempPassword === true);

  // Restore default styling settings
  if (setup.defaultBackgroundColor) {
    setDefaultBackgroundColor(setup.defaultBackgroundColor);
  }
  if (setup.defaultTitleColor) {
    setDefaultTitleColor(setup.defaultTitleColor);
  }
  if (setup.defaultTextColor) {
    setDefaultTextColor(setup.defaultTextColor);
  }
  if (setup.defaultFontFamily) {
    setDefaultFontFamily(setup.defaultFontFamily);
  }
  if (setup.defaultTitleTextSize) {
    setDefaultTitleTextSize(setup.defaultTitleTextSize);
  }
  if (setup.defaultContentTextSize) {
    setDefaultContentTextSize(setup.defaultContentTextSize);
  }

  if (setup.theme) {
    // Directly set theme state without triggering applyThemeColorToAllSlides
    useGeneralStore.setState({
      theme: {
        primaryBackground: setup.theme.primaryBackground || '#192F51',
        secondaryAccent: setup.theme.secondaryAccent || '#78B1DD',
        titleText: setup.theme.titleText || '#ffffff',
        bodyText: setup.theme.bodyText || '#ffffff',
      }
    });
  }

  // Restore footer data - always set them to override localStorage defaults
  const {
    setLeftImage,
    setMiddleImage,
    setRightImage,
    setLeftType,
    setMiddleType,
    setRightType,
    setLeftText,
    setMiddleText,
    setRightText,
    setBackgroundColor,
    setTimeTextColor,
    setFooterBaseHeight
  } = useFooterStore.getState();

  const leftImageValue = setup.footer?.leftImage !== undefined
    ? setup.footer.leftImage
    : '/images/statewide-mobility-services.png';
  const middleImageValue = setup.footer?.middleImage !== undefined
    ? setup.footer.middleImage
    : '';
  const rightImageValue = setup.footer?.rightImage !== undefined
    ? setup.footer.rightImage
    : '/images/nysdot-footer-logo.png';
  const leftTypeValue = setup.footer?.leftType !== undefined
    ? setup.footer.leftType
    : 'image';
  const middleTypeValue = setup.footer?.middleType !== undefined
    ? setup.footer.middleType
    : 'image';
  const rightTypeValue = setup.footer?.rightType !== undefined
    ? setup.footer.rightType
    : 'image';
  const backgroundColorValue = setup.footer?.backgroundColor !== undefined
    ? setup.footer.backgroundColor
    : '#F4F4F4';
  const timeTextColorValue = setup.footer?.timeTextColor !== undefined
    ? setup.footer.timeTextColor
    : '#000000';

  setLeftImage(leftImageValue);
  setMiddleImage(middleImageValue);
  setRightImage(rightImageValue);
  setLeftType(leftTypeValue);
  setMiddleType(middleTypeValue);
  setRightType(rightTypeValue);
  setLeftText(setup.footer?.leftText ?? '');
  setMiddleText(setup.footer?.middleText ?? '');
  setRightText(setup.footer?.rightText ?? '');
  setBackgroundColor(backgroundColorValue);
  setTimeTextColor(timeTextColorValue);
  if (setup.footer?.footerBaseHeight != null) setFooterBaseHeight(setup.footer.footerBaseHeight);

  const slides: any = [];

  setup.screens.forEach((slide: any) => {
    slides.push({ id: slide.id, type: slide.type, hidden: slide.hidden ?? false, showFooter: slide.showFooter ?? true, schedule: slide.schedule ?? undefined, label: slide.label ?? undefined, duration: slide.duration ?? undefined });
    if (slide.type === 'transit-destinations') {
      const {
        setBackgroundColor,
        setRowColor,
        setAlternateRowColor,
        setTableHeaderTextColor,
        setTableTextColor,
        setDestinations,
        setAlternateRowTextColor,
        setTitleTextSize,
        setContentTextSize,
        setMaxWalkDistance,
        setOutageMessage: setTDOutageMessage,
        setSkipOnError: setTDSkipOnError,
      } = useTransitDestinationsStore.getState();

      setBackgroundColor(slide.id, slide.data.backgroundColor || '#192F51');
      setRowColor(slide.id, slide.data.rowColor || '#192F51');
      setAlternateRowColor(slide.id, slide.data.alternatingRowColor || '#78B1DD');
      setTableHeaderTextColor(slide.id, slide.data.tableHeaderTextColor || '#ffffff');
      setTableTextColor(slide.id, slide.data.tableTextColor || '#ffffff');
      setAlternateRowTextColor(slide.id, slide.data.alternateRowTextColor || '#ffffff');
      // Destinations include optional allowedModes per entry — pass through as-is
      setDestinations(slide.id, slide.data.destinations || []);
      setTitleTextSize(slide.id, slide.data.titleTextSize || 5);
      setContentTextSize(slide.id, slide.data.contentTextSize || 5);
      if (slide.data.maxWalkDistance != null) {
        setMaxWalkDistance(slide.id, slide.data.maxWalkDistance);
      }
      setTDOutageMessage(slide.id, slide.data.outageMessage || '');
      setTDSkipOnError(slide.id, slide.data.skipOnError ?? false);
    }

    if (slide.type === 'fixed-routes') {
      const {
        setStopName,
        setDisplayName,
        setShowDisplayName,
        setShowTitle,
        setDescription,
        setBackgroundColor,
        setTitleColor,
        setTableColor,
        setTableTextColor,
        setBgImage,
        setLogoImage,
        setSelectedStop,
        setAdditionalStops,
        setShowStopNames,
        setStopLabels,
        setServiceSelections,
        setTitleTextSize,
        setSubtitleTextSize,
        setContentTextSize,
        setColumnMode,
        setColumnLabels,
        setShowColumnHeaders,
        setColumnHeaderBgColor,
        setColumnHeaderTextColor,
        setColumnHeaderTextSize,
        setColumnDividerColor,
        setColumnDividerWeight,
        setColumnGap,
        setMinArrivalMinutes,
        setColumnServiceSelections,
        setShowTitleHtml,
        setTitleHtml,
        setShowSubtitle,
        setSubtitleText,
        setLogoHeightOverride,
        setShowTableColumnHeaders,
        setTableHeaderLeft,
        setTableHeaderRight,
        setIsLoading: setFRIsLoading,
        setDataError: setFRDataError,
        setOutageMessage: setFROutageMessage,
        setSkipOnError: setFRSkipOnError,
      } = useFixedRouteStore.getState();

      setStopName(slide.id, slide.data.stopName || '');
      setDisplayName(slide.id, slide.data.displayName || '');
      setShowTitle(slide.id, slide.data.showTitle !== false);
      setDescription(slide.id, slide.data.description || '');
      setBackgroundColor(slide.id, slide.data.backgroundColor || '#192F51');
      setTitleColor(slide.id, slide.data.slideTitleColor || '#FFFFFF');
      setTableColor(slide.id, slide.data.tableColor || '#78B1DD');
      setTableTextColor(slide.id, slide.data.tableTextColor || '#FFFFFF');
      setBgImage(slide.id, slide.data.bgImage || '');
      setLogoImage(slide.id, slide.data.logoImage || '');
      // TEMPORARY MIGRATION: Apply migration for old stored format
      const migratedStop = migrateSelectedStop(slide.data.selectedStop);
      const migratedSelections = migrateServiceSelections(slide.data.serviceSelections, migratedStop) || [];
      setSelectedStop(slide.id, migratedStop || undefined);
      // Always set, so a locally persisted list can't outlive a published config without one.
      setAdditionalStops(slide.id, Array.isArray(slide.data.additionalStops) ? slide.data.additionalStops : []);
      setShowStopNames(slide.id, slide.data.showStopNames ?? false);
      setStopLabels(slide.id, slide.data.stopLabels && typeof slide.data.stopLabels === 'object' ? slide.data.stopLabels : {});
      setServiceSelections(slide.id, migratedSelections);
      setTitleTextSize(slide.id, slide.data.titleTextSize || 5);
      setSubtitleTextSize(slide.id, slide.data.subtitleTextSize ?? slide.data.titleTextSize ?? 5);
      setContentTextSize(slide.id, slide.data.contentTextSize || 5);
      setColumnMode(slide.id, slide.data.columnMode || false);
      if (slide.data.columnLabels) {
        setColumnLabels(slide.id, slide.data.columnLabels);
      }
      setShowColumnHeaders(slide.id, slide.data.showColumnHeaders ?? false);
      if (slide.data.columnHeaderBgColor) setColumnHeaderBgColor(slide.id, slide.data.columnHeaderBgColor);
      if (slide.data.columnHeaderTextColor) setColumnHeaderTextColor(slide.id, slide.data.columnHeaderTextColor);
      if (slide.data.columnHeaderTextSize) setColumnHeaderTextSize(slide.id, slide.data.columnHeaderTextSize);
      if (slide.data.columnDividerColor) setColumnDividerColor(slide.id, slide.data.columnDividerColor);
      if (slide.data.columnDividerWeight != null) setColumnDividerWeight(slide.id, slide.data.columnDividerWeight);
      if (slide.data.columnGap != null) setColumnGap(slide.id, slide.data.columnGap);
      setMinArrivalMinutes(slide.id, slide.data.minArrivalMinutes ?? 0);
      if (slide.data.columnServiceSelections) {
        setColumnServiceSelections(slide.id, slide.data.columnServiceSelections);
      }
      setFRIsLoading(slide.id, true);
      setFRDataError(slide.id, false);
      setShowDisplayName(slide.id, slide.data.showDisplayName !== false);
      setShowTitleHtml(slide.id, slide.data.showTitleHtml ?? false);
      setTitleHtml(slide.id, slide.data.titleHtml ?? '');
      setShowSubtitle(slide.id, slide.data.showSubtitle !== false);
      setSubtitleText(slide.id, slide.data.subtitleText ?? '');
      setLogoHeightOverride(slide.id, slide.data.logoHeightOverride ?? undefined);
      setShowTableColumnHeaders(slide.id, slide.data.showTableColumnHeaders ?? false);
      setTableHeaderLeft(slide.id, slide.data.tableHeaderLeft ?? 'Transit Service Line');
      setTableHeaderRight(slide.id, slide.data.tableHeaderRight ?? 'Est Arrival Time');
      setFROutageMessage(slide.id, slide.data.outageMessage || '');
      setFRSkipOnError(slide.id, slide.data.skipOnError ?? false);
    }

    if (slide.type === 'transit-routes') {
      const {
        setDestination,
        setLocation,
        setRoutes
      } = useTransitRouteStore.getState();

      setDestination(slide.id, slide.data.destination || '');
      setLocation(slide.id, slide.data.location || '');
      setRoutes(slide.id, slide.data.routes || []);

    }

    if (slide.type === 'qr') {
      const {
        setText,
        setUrl,
        setBackgroundColor,
        setQRSize,
        setBgImage,
        setLogoImage,
        setTextSize
      } = useQRStore.getState();

      setText(slide.id, slide.data.text || '');
      setUrl(slide.id, slide.data.url || '');
      setBackgroundColor(slide.id, slide.data.backgroundColor || '#192F51');
      setQRSize(slide.id, slide.data.qrSize || 5);
      setBgImage(slide.id, slide.data.bgImage || '');
      setLogoImage(slide.id, slide.data.logoImage || '');
      setTextSize(slide.id, slide.data.textSize || 5);
    }

    if (slide.type === 'template-1') {
      const {
        setText,
        setTitle,
        setImage,
        setBgImage,
        setBackgroundColor,
        setLeftContentSize,
        setRightContentSize,
        setTextColor,
        setTitleColor,
        setLogoImage,
        setImageWidth,
        setImageHeight,
        setImageObjectFit,
        setTitleTextSize,
        setContentTextSize
      } = useTemplate1Store.getState();

      setText(slide.id, slide.data.text || '');
      setTitle(slide.id, slide.data.title || '');
      setImage(slide.id, slide.data.image || null);
      setBgImage(slide.id, slide.data.bgImage || null);
      setBackgroundColor(slide.id, slide.data.backgroundColor || '#305fff');
      setLeftContentSize(slide.id, slide.data.leftContentSize || '60%');
      setRightContentSize(slide.id, slide.data.rightContentSize || '40%');
      setTextColor(slide.id, slide.data.textColor || '#ffffff');
      setTitleColor(slide.id, slide.data.titleColor || '#ffffff');
      setLogoImage(slide.id, slide.data.logoImage || '');
      setImageWidth(slide.id, slide.data.imageWidth || 400);
      setImageHeight(slide.id, slide.data.imageHeight || 280);
      setImageObjectFit(slide.id, slide.data.imageObjectFit || 'contain');
      setTitleTextSize(slide.id, slide.data.titleTextSize || 5);
      setContentTextSize(slide.id, slide.data.contentTextSize || 5);
    }

    if (slide.type === 'template-2') {
      const {
        setText,
        setTitle,
        setImage,
        setBgImage,
        setBackgroundColor,
        setLeftContentSize,
        setRightContentSize,
        setTextColor,
        setTitleColor,
        setLogoImage,
        setImageWidth,
        setImageHeight,
        setImageObjectFit,
        setTitleTextSize,
        setContentTextSize
      } = useTemplate2Store.getState();

      setText(slide.id, slide.data.text || '');
      setTitle(slide.id, slide.data.title || '');
      setImage(slide.id, slide.data.image || null);
      setBgImage(slide.id, slide.data.bgImage || null);
      setBackgroundColor(slide.id, slide.data.backgroundColor || '#305fff');
      setLeftContentSize(slide.id, slide.data.leftContentSize || '60%');
      setRightContentSize(slide.id, slide.data.rightContentSize || '40%');
      setTextColor(slide.id, slide.data.textColor || '#ffffff');
      setTitleColor(slide.id, slide.data.titleColor || '#ffffff');
      setLogoImage(slide.id, slide.data.logoImage || '');
      setImageWidth(slide.id, slide.data.imageWidth || 400);
      setImageHeight(slide.id, slide.data.imageHeight || 280);
      setImageObjectFit(slide.id, slide.data.imageObjectFit || 'contain');
      setTitleTextSize(slide.id, slide.data.titleTextSize || 5);
      setContentTextSize(slide.id, slide.data.contentTextSize || 5);

    }

    if (slide.type === 'template-3') {
      const {
        setTitle,
        setImage,
        setBgImage,
        setBackgroundColor,
        setTextColor,
        setTitleColor,
        setLogoImage,
        setImageWidth,
        setImageHeight,
        setImageObjectFit,
        setTitleTextSize
      } = useTemplate3Store.getState();
      setTitle(slide.id, slide.data.title || '');
      setImage(slide.id, slide.data.image || null);
      setBgImage(slide.id, slide.data.bgImage || null);
      setBackgroundColor(slide.id, slide.data.backgroundColor || '#305fff');
      setTextColor(slide.id, slide.data.textColor || '#ffffff');
      setTitleColor(slide.id, slide.data.titleColor || '#ffffff');
      setLogoImage(slide.id, slide.data.logoImage || '');
      setImageWidth(slide.id, slide.data.imageWidth || 600);
      setImageHeight(slide.id, slide.data.imageHeight || 400);
      setImageObjectFit(slide.id, slide.data.imageObjectFit || 'contain');
      setTitleTextSize(slide.id, slide.data.titleTextSize || 5);
    }

    if (slide.type === 'image-only') {
      const {
        setImage,
        setImageObjectFit,
        setBackgroundColor,
        setFullScreen,
        setImageWidth,
        setImageHeight
      } = useImageOnlyStore.getState();

      setImage(slide.id, slide.data.image || null);
      setImageObjectFit(slide.id, slide.data.imageObjectFit || 'cover');
      setBackgroundColor(slide.id, slide.data.backgroundColor || '#000000');
      setFullScreen(slide.id, slide.data.fullScreen ?? true);
      setImageWidth(slide.id, slide.data.imageWidth || 600);
      setImageHeight(slide.id, slide.data.imageHeight || 400);
    }

    if (slide.type === 'weather') {
      const {
        setTitle,
        setBackgroundColor,
        setContentBackgroundColor,
        setBgImage,
        setTitleColor,
        setTextColor,
        setLogoImage,
        setTitleTextSize,
        setContentTextSize,
        setForecastMode
      } = useWeatherStore.getState();

      setTitle(slide.id, slide.data.title || '');
      setBackgroundColor(slide.id, slide.data.backgroundColor || '#192F51');
      setContentBackgroundColor(slide.id, slide.data.contentBackgroundColor || '');
      setBgImage(slide.id, slide.data.bgImage || '');
      setTitleColor(slide.id, slide.data.titleColor || '#ffffff');
      setTextColor(slide.id, slide.data.textColor || '#ffffff');
      setLogoImage(slide.id, slide.data.logoImage || '');
      setTitleTextSize(slide.id, slide.data.titleTextSize || 5);
      setContentTextSize(slide.id, slide.data.contentTextSize || 5);
      setForecastMode(slide.id, slide.data.forecastMode === 'hourly' ? 'hourly' : 'daily');
    }

    if (slide.type === 'citibike') {
      const {
        setTitle,
        setBackgroundColor,
        setBgImage,
        setTitleColor,
        setTextColor,
        setLogoImage,
        setSearchRadius,
        setTitleTextSize,
        setContentTextSize,
        setSelectedProviders,
      } = useCitibikeStore.getState();

      setTitle(slide.id, slide.data.title || '');
      setBackgroundColor(slide.id, slide.data.backgroundColor || '#192F51');
      setBgImage(slide.id, slide.data.bgImage || '');
      setTitleColor(slide.id, slide.data.titleColor || '#ffffff');
      setTextColor(slide.id, slide.data.textColor || '#ffffff');
      setLogoImage(slide.id, slide.data.logoImage || '');
      setSearchRadius(slide.id, slide.data.searchRadius || 0.5);
      setTitleTextSize(slide.id, slide.data.titleTextSize || 5);
      setContentTextSize(slide.id, slide.data.contentTextSize || 5);

      if (slide.data.selectedProviders?.length) {
        setSelectedProviders(slide.id, slide.data.selectedProviders);
      } else if (slide.data.selectedProvider) {
        const match = CITIBIKE_KNOWN_PROVIDERS.find((p) => p.id === slide.data.selectedProvider?.id);
        setSelectedProviders(slide.id, [match ?? CITIBIKE_KNOWN_PROVIDERS[0]]);
      } else {
        setSelectedProviders(slide.id, [CITIBIKE_KNOWN_PROVIDERS[0]]);
      }
    }

    if (slide.type === 'traffic-corridor') {
      const {
        setTitle,
        setShowTitle,
        setBackgroundColor,
        setBgImage,
        setLogoImage,
        setTitleColor,
        setTextColor,
        setTableHeaderColor,
        setRowColor,
        setAlternateRowColor,
        setTables,
        setShowSecondTable,
        setTableLayout,
        setOrigin,
        setTitleTextSize,
        setContentTextSize,
      } = useTrafficCorridorStore.getState();

      setTitle(slide.id, slide.data.title || '');
      setShowTitle(slide.id, slide.data.showTitle !== false);
      setBackgroundColor(slide.id, slide.data.backgroundColor || '#192F51');
      setBgImage(slide.id, slide.data.bgImage || '');
      setLogoImage(slide.id, slide.data.logoImage || '');
      setTitleColor(slide.id, slide.data.titleColor || '#ffffff');
      setTextColor(slide.id, slide.data.textColor || '#ffffff');
      setTableHeaderColor(slide.id, slide.data.tableHeaderColor || '#78B1DD');
      setRowColor(slide.id, slide.data.rowColor || '#192F51');
      setAlternateRowColor(slide.id, slide.data.alternateRowColor ?? undefined);
      setTables(slide.id, slide.data.tables || [{ destination: '', corridors: [] }, { destination: '', corridors: [] }]);
      setShowSecondTable(slide.id, slide.data.showSecondTable || false);
      if (slide.data.tableLayout) setTableLayout(slide.id, slide.data.tableLayout);
      if (slide.data.origin) setOrigin(slide.id, slide.data.origin);
      setTitleTextSize(slide.id, slide.data.titleTextSize || 5);
      setContentTextSize(slide.id, slide.data.contentTextSize || 5);
    }

    if (slide.type === 'traffic-congestion') {
      const {
        setTitle, setShowTitle, setBackgroundColor, setBgImage, setLogoImage,
        setTitleColor, setTextColor, setOrgId, setSlug, setMapCenter, setMapZoom,
        setTitleTextSize, setContentTextSize,
      } = useTrafficCongestionStore.getState();

      setTitle(slide.id, slide.data.title || '');
      setShowTitle(slide.id, slide.data.showTitle !== false);
      setBackgroundColor(slide.id, slide.data.backgroundColor || '#192F51');
      setBgImage(slide.id, slide.data.bgImage || '');
      setLogoImage(slide.id, slide.data.logoImage || '');
      setTitleColor(slide.id, slide.data.titleColor || '#ffffff');
      setTextColor(slide.id, slide.data.textColor || '#ffffff');
      setOrgId(slide.id, slide.data.orgId || '');
      setSlug(slide.id, slide.data.slug || '');
      if (slide.data.mapCenter) setMapCenter(slide.id, slide.data.mapCenter);
      if (slide.data.mapZoom) setMapZoom(slide.id, slide.data.mapZoom);
      setTitleTextSize(slide.id, slide.data.titleTextSize || 5);
      setContentTextSize(slide.id, slide.data.contentTextSize || 5);
    }

    if (slide.type === 'route-times') {
      const {
        setRouteName,
        setSelectedRoute,
        setDescription,
        setViewMode,
        setBackgroundColor,
        setTitleColor,
        setTableColor,
        setTableTextColor,
        setBgImage,
        setLogoImage,
        setTitleTextSize,
        setContentTextSize,
        setOutageMessage: setRTOutageMessage,
        setSkipOnError: setRTSkipOnError,
      } = useRouteTimesStore.getState();

      setRouteName(slide.id, slide.data.routeName || '');
      setSelectedRoute(slide.id, slide.data.selectedRoute || undefined);
      setDescription(slide.id, slide.data.description || '');
      setViewMode(slide.id, slide.data.viewMode || 'map');
      setBackgroundColor(slide.id, slide.data.backgroundColor || '#192F51');
      setTitleColor(slide.id, slide.data.slideTitleColor || '#ffffff');
      setTableColor(slide.id, slide.data.tableColor || '#ffffff');
      setTableTextColor(slide.id, slide.data.tableTextColor || '#000000');
      setBgImage(slide.id, slide.data.bgImage || '');
      setLogoImage(slide.id, slide.data.logoImage || '');
      setTitleTextSize(slide.id, slide.data.titleTextSize || 5);
      setContentTextSize(slide.id, slide.data.contentTextSize || 5);
      setRTOutageMessage(slide.id, slide.data.outageMessage || '');
      setRTSkipOnError(slide.id, slide.data.skipOnError ?? false);
    }

    if (slide.type === 'web-embed') {
      const { setUrl, setZoom, setScrollX, setScrollY, setRefreshInterval } = useWebEmbedStore.getState();
      setUrl(slide.id, slide.data.url || '');
      setZoom(slide.id, slide.data.zoom ?? 1.0);
      setScrollX(slide.id, slide.data.scrollX ?? 0);
      setScrollY(slide.id, slide.data.scrollY ?? 0);
      setRefreshInterval(slide.id, slide.data.refreshInterval ?? 0);
    }
  });

  const orgCfg = getOrgConfigByDiyShortcode(setup.shortcode || '');
  useGeneralStore.getState().setCurrentOrgId(orgCfg?.orgId ?? undefined);

  // Restore the published screen order so the editor sidebar respects the user's
  // custom drag order after clicking Edit (handleEdit clears localStorage beforehand).
  // setup.screens is already in the user's published order (set by publish.ts).
  const screenOrder = ((setup.screens ?? []) as any[]).map((s: any) => s.id).filter(Boolean);
  if (screenOrder.length > 0) {
    useGeneralStore.getState().setCustomSlideOrder(screenOrder);
  }

  if (setup.orgSlideOverrides && typeof setup.orgSlideOverrides === 'object') {
    useGeneralStore.getState().setOrgSlideOverrides(setup.orgSlideOverrides);
  }

  // Always set, so a screen without admin settings never inherits another's.
  useGeneralStore.getState().setAdminSettings(
    setup.adminSettings && typeof setup.adminSettings === 'object' ? setup.adminSettings : undefined
  );

  const fixedRouteSlideIds = slides
    .filter((s: any) => s.type === 'fixed-routes')
    .map((s: any) => s.id);

  if (fixedRouteSlideIds.length > 0) {
    type RouteTask = { orgId: string; serviceId: string; slideIds: string[] };
    const taskMap = new Map<string, RouteTask>();

    for (const slideId of fixedRouteSlideIds) {
      const slideState = useFixedRouteStore.getState().slides[slideId];
      for (const sel of slideState?.serviceSelections || []) {
        // Only fetch when the slide has routes that are missing long names. A slide with
        // no routes gets them from the stops API instead.
        const needsRoutes = !!sel.routes?.length && sel.routes.every((r: any) => !r.longName);
        if (!needsRoutes) continue;
        const orgId = (sel as any).organizationId
          || slideState?.selectedStop?.services?.find((svc: any) => svc.id === sel.serviceId)?.organizationId;
        if (!orgId || !sel.serviceId) continue;
        const key = `${orgId}:${sel.serviceId}`;
        if (!taskMap.has(key)) taskMap.set(key, { orgId, serviceId: sel.serviceId, slideIds: [] });
        taskMap.get(key)!.slideIds.push(slideId);
      }
    }

    if (taskMap.size > 0) {
      (async () => {
        console.log('[ROUTE RESTORE] Fetching longNames for', taskMap.size, 'service(s):', Array.from(taskMap.keys()));
        const { setServiceSelections: setFRSelections } = useFixedRouteStore.getState();
        for (const { orgId, serviceId, slideIds } of Array.from(taskMap.values())) {
          try {
            const skidsUrl = process.env.NEXT_PUBLIC_SKIDS_URL;
            const res = await fetch(`${skidsUrl}/feed/routes?geometry=false&stops=false&nysdot=true&serviceIds=${encodeURIComponent(serviceId)}`, {
              headers: {
                'Content-Type': 'application/json',
                'X-Organization-Id': orgId,
                'X-Skids-Route-Key': serviceId,
              },
            });
            if (!res.ok) { console.warn('[ROUTE RESTORE] Proxy returned', res.status, 'for service', serviceId); continue; }
            const data = await res.json();
            const routes: any[] = data.routes || [];
            console.log('[ROUTE RESTORE] Got', routes.length, 'routes for service', serviceId, '— sample longNames:', routes.slice(0, 3).map((r: any) => r.longName));
            if (!routes.length) continue;
            // This is the whole agency's route list, so use it only to look up a missing
            // long name. Copying it onto a slide would list every route in the line picker.
            const longNameById = new Map<string, string>();
            const longNameByShortName = new Map<string, string>();
            for (const r of routes) {
              if (r.id) longNameById.set(r.id, r.longName || '');
              if (r.shortName) longNameByShortName.set(r.shortName, r.longName || '');
            }
            for (const slideId of slideIds) {
              const state = useFixedRouteStore.getState().slides[slideId];
              if (!state?.serviceSelections) continue;
              const updated = state.serviceSelections.map((sel: any) => {
                if (sel.serviceId !== serviceId) return sel;
                if (!sel.routes?.length) return sel;
                if (!sel.routes.every((r: any) => !r.longName)) return sel;
                const mergedRoutes = sel.routes.map((existing: any) => {
                  const longName = longNameById.get(existing.id)
                    ?? (existing.shortName ? longNameByShortName.get(existing.shortName) : undefined);
                  return longName ? { ...existing, longName } : existing;
                });
                return { ...sel, routes: mergedRoutes };
              });
              setFRSelections(slideId, updated);
            }
          } catch {
          }
        }
      })();
    }
  }

  const orgSlideIds = getAllOrgSlideIds();
  const seenIds = new Set<string>();
  const cleanSlides = slides.filter((s: any) => {
    if (orgSlideIds.has(s.id) || seenIds.has(s.id)) return false;
    seenIds.add(s.id);
    return true;
  });
  setSlides(cleanSlides);
}
