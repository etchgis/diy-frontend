import { Button } from "@/components/ui/button";
import { useAvailableImage } from "@/lib/uploadedImages";
import { cqUnitsToVars } from "@/lib/cqUnitsToVars";
import { Input } from "@/components/ui/input";
import { proxyImageUrl } from "@/utils/proxyImageUrl";
import { byScheduledTime, namedServices, uniqueArrivals } from "@/utils/uniqueArrivals";
import { hasLiveMtaTime } from "@/utils/mtaServices";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { currentRouteIds, type Selection } from "@/lib/currentRouteIds";
import { matchesHeadsign } from "@/lib/stop-arrivals-filters";
import { useFixedRouteStore } from "./store";

function parseMidSegments(s: string): string {
  const parts = s.split(' - ');
  return parts.length >= 3 ? parts.slice(1, -1).join(' - ') : (parts[parts.length - 1] || '');
}

function routeLabel(shortName: string, routeId: string): string {
  const s = (shortName || '').trim();
  return (s.includes(' - ') ? s.split(' - ')[0] : s) || routeId;
}

// Returns "{code}-{longName}" badge label (e.g. "4-Ronkonkoma", "52A-Central Islip...").
function badgeLabel(shortName: string, routeId: string, longName?: string): string {
  const raw = (shortName || '').trim();
  const code = (raw.includes(' - ') ? raw.split(' - ')[0] : raw) || routeId;
  const long = (longName || '').trim();
  if (!long || long === code) return code;
  return `${code}-${long}`;
}

function routeDestination(destination: string, shortName: string, routeId: string): string {
  const dest = (destination || '').trim();
  const sn = (shortName || '').trim();
  if (!dest) return sn.includes(' - ') ? parseMidSegments(sn) : (sn || routeId);
  if (dest === sn) return sn.includes(' - ') ? parseMidSegments(sn) : dest;
  if (sn && dest.startsWith(sn + ' - ')) return parseMidSegments(dest);
  return dest;
}
import { MAX_ARRIVALS_PER_SLIDE, rowsToShow, timedArrivals, upcomingArrivals } from "@/services/data-gathering/fetchStopData";
import { useGeneralStore } from "@/stores/general";
import { HelpCircle, ChevronRight, Plus } from "lucide-react";
import { useResScale } from "@/hooks/useResScale";
import { usePathname } from "next/navigation";
import React, { useMemo, useLayoutEffect, useRef } from "react";

const FIT_MIN_SCALE = 0.6;
const FIT_STEP = 0.05;

function FitHeadsign({ text, fontSize, className }: { text: string; fontSize: string; className?: string }) {
  const ref = useRef<HTMLSpanElement>(null);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const fit = () => {
      el.style.webkitLineClamp = "2";
      for (let scale = 1; scale >= FIT_MIN_SCALE - 1e-9; scale -= FIT_STEP) {
        el.style.fontSize = `calc(${fontSize} * ${scale.toFixed(2)})`;
        if (el.scrollHeight <= el.clientHeight + 1) return;
      }
      el.style.webkitLineClamp = "3";
    };
    fit();
    const parent = el.parentElement;
    if (!parent || typeof ResizeObserver === "undefined") return;
    let lastWidth = parent.clientWidth;
    const ro = new ResizeObserver(() => {
      if (parent.clientWidth === lastWidth) return;
      lastWidth = parent.clientWidth;
      fit();
    });
    ro.observe(parent);
    return () => ro.disconnect();
  }, [text, fontSize]);

  return (
    <span
      ref={ref}
      className={className}
      style={{
        fontSize,
        flex: "0 1 auto",
        display: "-webkit-box",
        WebkitBoxOrient: "vertical",
        overflow: "hidden",
        overflowWrap: "anywhere",
      }}
    >
      {text}
    </span>
  );
}
import { useFitText } from "@/hooks/useFitText";
import Footer from "@/components/shared-components/footer";
import HtmlTextEditor from "@/components/shared-components/html-text-editor";


export default function FixedRoutePreview({ slideId, previewMode = false }: { slideId: string; previewMode?: boolean }) {
  const stopName = useFixedRouteStore(
    (state) => state.slides[slideId]?.stopName || ""
  );
  const displayName = useFixedRouteStore(
    (state) => state.slides[slideId]?.displayName || ""
  );
  const showDisplayName = useFixedRouteStore(
    (state) => state.slides[slideId]?.showDisplayName !== false
  );
  const description = useFixedRouteStore(
    (state) => state.slides[slideId]?.description || ""
  );
  const backgroundColor = useFixedRouteStore(
    (state) => state.slides[slideId]?.backgroundColor || "#192F51"
  );
  const titleColor = useFixedRouteStore(
    (state) => state.slides[slideId]?.titleColor || "#FFFFFF"
  );
  const tableColor = useFixedRouteStore(
    (state) => state.slides[slideId]?.tableColor || "#78B1DD"
  );
  const tableTextColor = useFixedRouteStore(
    (state) => state.slides[slideId]?.tableTextColor || "#FFFFFF"
  );
  const bgImage = useAvailableImage(useFixedRouteStore(
    (state) => state.slides[slideId]?.bgImage || ""
  ));
  const logoImage = useFixedRouteStore(
    (state) => state.slides[slideId]?.logoImage || ""
  );
  const selectedStop = useFixedRouteStore(
    (state) => state.slides[slideId]?.selectedStop || null
  );
  const cachedRows = useFixedRouteStore(
    (state) => state.slides[slideId]?.scheduleData || null
  );
  const dataError = useFixedRouteStore(
    (state) => state.slides[slideId]?.dataError || false
  );
  const outageMessage = useFixedRouteStore(
    (state) => state.slides[slideId]?.outageMessage || ''
  );
  const showTitle = useFixedRouteStore(
    (state) => state.slides[slideId]?.showTitle !== false
  );

  const pathname = usePathname();
  const isEditor = pathname.includes("/editor") && !previewMode;
  const defaultFontFamily = useGeneralStore((state) => state.defaultFontFamily);
  const showFooter = useGeneralStore((state) => state.slides.find((s) => s.id === slideId)?.showFooter ?? true);
  const logoBaseHeight = useGeneralStore((state) => state.logoBaseHeight);
  const resolution = useGeneralStore((state) => state.resolution);
  const resScale = useResScale(resolution);
  const logoHeight = isEditor ? logoBaseHeight : logoBaseHeight * resScale;

  const isLoading = useFixedRouteStore(
    (state) => state.slides[slideId]?.isLoading
  );
  const columnMode = useFixedRouteStore(
    (state) => state.slides[slideId]?.columnMode || false
  );
  const columnLabels = useFixedRouteStore(
    (state) => state.slides[slideId]?.columnLabels
  );
  const showColumnHeaders = useFixedRouteStore(
    (state) => state.slides[slideId]?.showColumnHeaders || false
  );
  const columnHeaderBgColor = useFixedRouteStore(
    (state) => state.slides[slideId]?.columnHeaderBgColor || tableTextColor
  );
  const columnHeaderTextColor = useFixedRouteStore(
    (state) => state.slides[slideId]?.columnHeaderTextColor || tableColor
  );
  const columnHeaderTextSize = useFixedRouteStore(
    (state) => state.slides[slideId]?.columnHeaderTextSize || 5
  );
  const stopAnswers = useFixedRouteStore(state => state.slides[slideId]?.stopAnswers);
  const columnServiceSelections = useFixedRouteStore(
    (state) => state.slides[slideId]?.columnServiceSelections
  );
  const serviceSelections = useFixedRouteStore(
    (state) => state.slides[slideId]?.serviceSelections
  );

  const additionalStops = useFixedRouteStore(
    (state) => state.slides[slideId]?.additionalStops
  );
  const showStopNames = useFixedRouteStore(
    (state) => state.slides[slideId]?.showStopNames || false
  );
  const stopLabels = useFixedRouteStore(
    (state) => state.slides[slideId]?.stopLabels
  );

  const combinedStopLabels = useMemo(() => {
    const map = new Map<string, string>();
    for (const stop of additionalStops || []) {
      const label = stopLabels?.[stop.id]?.trim() || stop.name || '';
      for (const svc of stop.services || []) {
        const stopIds: string[] = svc._stopIds?.length ? svc._stopIds : [stop.id];
        for (const id of stopIds) map.set(`${svc.id}:${id}`, label);
      }
    }
    return map;
  }, [additionalStops, stopLabels]);
  const tagStops = showStopNames && combinedStopLabels.size > 0;
  const mainStopLabel = stopLabels?.[selectedStop?.id]?.trim() || selectedStop?.name || stopName;

  const renderStopTag = (item: any, baseFontSize: string) => {
    if (!tagStops) return null;
    const label = combinedStopLabels.get(`${item._sourceService}:${item._queryStopId}`) ?? mainStopLabel;
    if (!label) return null;
    return (
      <span
        className="truncate"
        style={{
          flex: "0 1 auto",
          minWidth: "3em",
          maxWidth: "50%",
          marginLeft: `calc(${baseFontSize} * 0.5)`,
          padding: "0.1em 0.5em",
          fontSize: `calc(${baseFontSize} * 0.68)`,
          lineHeight: 1.25,
          fontWeight: 500,
          border: "1px solid currentColor",
          borderRadius: "0.45em",
          opacity: 0.85,
        }}
      >
        {label}
      </span>
    );
  };

  const renderDestinationCell = (
    item: any,
    opts: { fontSize: string; tagFontSize: string; bold?: boolean; badgeFontSize: string; badgePadding: string },
  ) => (
    <div
      className="flex-1 min-w-0 flex flex-col items-start justify-center"
      style={{ paddingRight: `calc(${opts.fontSize} * 0.75)` }}
    >
      <div className="w-full min-w-0 flex items-center">
        <FitHeadsign
          className={`min-w-0 leading-snug ${opts.bold ? "font-medium" : ""}`}
          fontSize={opts.fontSize}
          text={applyAlias(routeDestination(item.destination, item.routeShortName, item.routeId), routeLabel(item.routeShortName, item.routeId))}
        />
        {renderStopTag(item, opts.tagFontSize)}
      </div>
      <div
        className="rounded font-bold truncate"
        style={{
          marginTop: "0.35em",
          padding: opts.badgePadding,
          fontSize: opts.badgeFontSize,
          lineHeight: 1.2,
          maxWidth: "100%",
          color: `#${item.routeTextColor}`,
          backgroundColor: `#${item.routeColor}`,
        }}
      >
        {badgeLabel(item.routeShortName, item.routeId, item.routeLongName)}
      </div>
    </div>
  );

  // Build a merged alias map: headsignFilter (lowercase) → alias display name
  const headsignAliasMap = useMemo(() => {
    const map: Record<string, string> = {};
    (serviceSelections || []).forEach((sel: any) => {
      if (sel.headsignAliases) {
        Object.entries(sel.headsignAliases).forEach(([key, val]) => {
          map[key.toLowerCase().trim()] = val as string;
        });
      }
    });
    return map;
  }, [serviceSelections]);

  const applyAlias = (destination: string, routeShortName?: string) => {
    const key = (destination || '').toLowerCase().trim();
    if (routeShortName) {
      const rsn = routeShortName.toLowerCase().trim();
      const routeKey = `${rsn}|${key}`;
      if (headsignAliasMap[routeKey] !== undefined) return headsignAliasMap[routeKey];
      if (key === rsn) {
        const routeAliases = Object.entries(headsignAliasMap).filter(([k]) => k.startsWith(`${rsn}|`));
        if (routeAliases.length === 1) return routeAliases[0][1];
      }
    }
    return headsignAliasMap[key] ?? destination;
  };

  // The editor asks for times once, so its rows stay as they were when they came.
  const inEditor = pathname.includes("/editor");
  const minimum = useFixedRouteStore(state => state.slides[slideId]?.minArrivalMinutes || 0);
  const [, tick] = React.useState(0);
  React.useEffect(() => {
    if (!cachedRows?.length || inEditor) return;
    const timer = setInterval(() => tick(n => n + 1), 15000);
    return () => clearInterval(timer);
  }, [cachedRows, inEditor]);

  const services = namedServices(serviceSelections, [selectedStop, ...(additionalStops || [])]);
  const now = inEditor && cachedRows?.length ? cachedRows[0].receivedAt : Date.now();
  const scheduleData = cachedRows && upcomingArrivals(
    cachedRows, now, services, minimum, !!(columnMode && columnServiceSelections)
  );

  const columnData = useMemo(() => {
    if (!columnMode || !scheduleData?.length) return null;
    const rows = columnServiceSelections ? timedArrivals(cachedRows, now).sort(byScheduledTime) : scheduleData;
    const labels = columnLabels || ["Left", "Right"];

    const filterForColumn = (colSels: any[] | undefined, arrivals: any[]) => {
      const distinct = (rows: any[]) => uniqueArrivals(rowsToShow(rows, now, services, minimum), services);
      if (!colSels?.length) return distinct(arrivals);
      return distinct(arrivals.filter((arr: any) => {
        const sel = colSels.find((s: any) => s.serviceId === arr._sourceService);
        if (!sel || !sel.enabled) return false;
        // Match the stop ID queried for this column
        if (arr._queryStopId && sel.selectedStopId) {
          const selStopIds = sel.selectedStopId.split(',').map((s: string) => s.trim()).filter(Boolean);
          if (!selStopIds.includes(arr._queryStopId)) return false;
        }
        // Route filter
        if (sel.enabledRouteIds?.length && arr.routeId && !sel.enabledRouteIds.includes(arr.routeId)) return false;
        // Headsign filter
        if (sel.selectedHeadsignFilters?.length) {
          const dest = (arr.destination || '').toLowerCase().trim();
          if (!sel.selectedHeadsignFilters.some((f: string) => dest === f.toLowerCase().trim())) return false;
        }
        return true;
      }));
    };

    const saved = [...(serviceSelections || []), ...(columnServiceSelections?.[0] || []), ...(columnServiceSelections?.[1] || [])];
    const columnRows = (column?: Selection[]) => {
      const selections = column?.map(s => currentRouteIds(s, stopAnswers, cachedRows, saved, true).selection);
      // The column filter expects strings. Check route-specific destinations first.
      if (selections?.some(s => s.selectedHeadsignFilters?.some(f => typeof f !== 'string'))) {
        const matching = rows.filter((row: Parameters<typeof matchesHeadsign>[0]) =>
          matchesHeadsign(row, selections.find(s => s.serviceId === row._sourceService)));
        return filterForColumn(selections.map(s => ({ ...s, selectedHeadsignFilters: undefined })), matching);
      }
      return filterForColumn(selections, rows);
    };

    const arrivalCap = showColumnHeaders ? MAX_ARRIVALS_PER_SLIDE - 1 : MAX_ARRIVALS_PER_SLIDE;
    return [
      { label: labels[0], arrivals: columnRows(columnServiceSelections?.[0]).slice(0, arrivalCap) },
      { label: labels[1], arrivals: columnRows(columnServiceSelections?.[1]).slice(0, arrivalCap) },
    ];
  }, [columnMode, scheduleData, cachedRows, stopAnswers, serviceSelections, columnServiceSelections, services, now, minimum, columnLabels, showColumnHeaders]);
  const shownRows = columnData ? columnData.flatMap((column) => column.arrivals) : scheduleData ?? [];
  const showLiveTimesNote = !isLoading && !dataError && hasLiveMtaTime(shownRows);
  const titleTextSize = useFixedRouteStore(
    (state) => state.slides[slideId]?.titleTextSize || 5
  );
  const subtitleTextSize = useFixedRouteStore(
    (state) => state.slides[slideId]?.subtitleTextSize ?? state.slides[slideId]?.titleTextSize ?? 5
  );
  const contentTextSize = useFixedRouteStore(
    (state) => state.slides[slideId]?.contentTextSize || 5
  );
  const titleHtml = useFixedRouteStore((state) => state.slides[slideId]?.titleHtml || "");
  const setTitleHtml = useFixedRouteStore((state) => state.setTitleHtml);
  const showTitleHtml = useFixedRouteStore((state) => state.slides[slideId]?.showTitleHtml || false);
  const subtitleText = useFixedRouteStore((state) => state.slides[slideId]?.subtitleText || "");
  const showSubtitle = useFixedRouteStore((state) => state.slides[slideId]?.showSubtitle !== false);
  const logoHeightOverride = useFixedRouteStore((state) => state.slides[slideId]?.logoHeightOverride);
  const effectiveLogoHeight = logoHeightOverride != null
    ? (isEditor ? logoHeightOverride : logoHeightOverride * resScale)
    : logoHeight;
  const showTableColumnHeaders = useFixedRouteStore((state) => state.slides[slideId]?.showTableColumnHeaders || false);
  const tableHeaderLeft = useFixedRouteStore((state) => state.slides[slideId]?.tableHeaderLeft || "Transit Service Line");
  const tableHeaderRight = useFixedRouteStore((state) => state.slides[slideId]?.tableHeaderRight || "Est Arrival Time");
  const columnDividerColor = useFixedRouteStore((state) => state.slides[slideId]?.columnDividerColor || 'rgba(128,128,128,0.4)');
  const columnDividerWeight = useFixedRouteStore((state) => state.slides[slideId]?.columnDividerWeight ?? 1);
  const columnGap = useFixedRouteStore((state) => state.slides[slideId]?.columnGap ?? 0);

  const titleSizeMultiplier = 0.5 + titleTextSize * 0.1;
  const subtitleSizeMultiplier = 0.5 + subtitleTextSize * 0.1;
  const contentSizeMultiplier = 0.5 + contentTextSize * 0.1;

  const hasContent = (html: string) => !!html && !!html.replace(/<[^>]*>/g, '').trim();

  const stopNameText = hasContent(displayName) ? displayName : (stopName || selectedStop?.name || selectedStop?.stop_name || '');
  const stopNameRef = useFitText(`calc(${6 * titleSizeMultiplier}*var(--cqmin))`, [stopNameText, titleSizeMultiplier], 8);
  const titleHtmlRef = useFitText(`calc(${5 * titleSizeMultiplier}*var(--cqmin))`, [titleHtml, titleSizeMultiplier], 8);

  // Get rail icon based on organization/agency name
  const getRailIcon = (): string => {
    const orgId =
      selectedStop?.services?.[0]?.organizationId ||
      selectedStop?.organizationId ||
      "";
    const orgName =
      selectedStop?.services?.[0]?.agencyName || selectedStop?.agencyName || "";
    const combined = `${orgId} ${orgName}`.toLowerCase();

    if (combined.includes("lirr") || combined.includes("long island")) {
      return "/images/lirr-rail-icon.png";
    }
    if (
      combined.includes("mnr") ||
      combined.includes("metro-north") ||
      combined.includes("metronorth") ||
      combined.includes("metro north")
    ) {
      return "/images/mn-rail-icon.png";
    }
    if (combined.includes("amtrak") || combined.includes("amtk")) {
      return "/images/amtrack-rail-icon.png";
    }
    return "/images/rail-icon.png";
  };

  // Determine the correct icon based on routeType from schedule data
  const getModeIcon = (): string => {
    // Get routeType from first arrival in scheduleData
    const routeTypeRaw = scheduleData?.[0]?.routeType;
    const routeType =
      routeTypeRaw !== undefined ? Number(routeTypeRaw) : undefined;

    // GTFS route types: 0=tram/light rail, 1=subway, 2=rail, 3=bus
    switch (routeType) {
      case 0: // Tram/Light Rail
      case 2: // Rail (LIRR, Metro-North, Amtrak, etc.)
        return getRailIcon();
      case 1: // Subway/Metro
        return "/images/subway-icon.png";
      case 3: // Bus
        return "/images/bus-icon.png";
      default:
        return getRailIcon();
    }
  };

  const modeIcon = getModeIcon();

  // Loading Spinner Component
  const LoadingSpinner = () => (
    <div className="flex flex-col items-center justify-center h-full">
      <div className="w-16 h-16 border-4 border-gray-300 rounded-full animate-spin border-t-white"></div>
      <div className="mt-4 text-white text-lg font-medium">
        Loading schedule...
      </div>
    </div>
  );

  return (
    <>
      {/* Transit Schedule Display */}
      <div
        className={`w-full h-full flex flex-col justify-between text-white overflow-hidden mb-6 relative`}
      >
        <div
          className={`w-full h-full flex flex-col justify-between text-white overflow-hidden relative `}
          style={{
            backgroundColor: !bgImage ? backgroundColor : undefined,
            backgroundImage: bgImage ? `url(${proxyImageUrl(bgImage)})` : undefined,
            backgroundSize: "cover",
            backgroundPosition: "center",
            color: titleColor || "#ffffff",
            fontFamily:
              defaultFontFamily && defaultFontFamily !== "System Default"
                ? defaultFontFamily
                : undefined,
          }}
        >
          {/* Schedule Header */}
          {showTitle &&
            (isEditor ? (
              <div className="p-6 flex items-center">
                <div className="flex-1">
                  {showTitleHtml && (
                    <div className="rounded px-2 mb-2 border-2 border-[#11d1f7]">
                      <HtmlTextEditor
                        content={titleHtml}
                        onChange={(html) => setTitleHtml(slideId, html)}
                        textColor={titleColor}
                        fontSize={Math.round(28 * titleSizeMultiplier)}
                        minHeight="1.4em"
                      />
                    </div>
                  )}

                  {showSubtitle && (
                    <div
                      className="mb-2"
                      style={{
                        display: "flex",
                        alignItems: "center",
                        fontSize: `${18 * subtitleSizeMultiplier}px`,
                      }}
                    >
                      <img
                        src={modeIcon}
                        style={{
                          height: `${38 * subtitleSizeMultiplier}px`,
                          width: `${38 * subtitleSizeMultiplier}px`,
                          marginRight: "8px",
                          objectFit: "contain",

                        }}
                        alt=""
                      />
                      {hasContent(subtitleText)
                        ? <span className="rich-text-content" dangerouslySetInnerHTML={{ __html: cqUnitsToVars(subtitleText) }} />
                        : <span>{`Stop #${selectedStop?.id} arrival times`}</span>
                      }
                    </div>
                  )}

                  {showDisplayName && (
                    <h2
                      className="font-bold mb-2 flex items-center gap-2"
                      style={{ fontSize: `${30 * titleSizeMultiplier}px`, textTransform: 'uppercase' }}
                    >
                      {hasContent(displayName) ? (
                        <span
                          className="rich-text-content"
                          dangerouslySetInnerHTML={{ __html: cqUnitsToVars(displayName) }}
                        />
                      ) : (
                        <span>{selectedStop?.name || selectedStop?.stop_name || 'UNKNOWN STOP'}</span>
                      )}
                      {selectedStop?.wheelchairBoarding === 1 && (
                        <span
                          title="Wheelchair accessible"
                          style={{ fontSize: `${22 * titleSizeMultiplier}px` }}
                        >
                          ♿
                        </span>
                      )}
                    </h2>
                  )}

                  {hasContent(description) && (
                    <p className="rich-text-content" style={{ fontSize: `${16 * titleSizeMultiplier}px` }}
                      dangerouslySetInnerHTML={{ __html: cqUnitsToVars(description) }}
                    />
                  )}
                </div>
                {logoImage && (
                  <img
                    src={proxyImageUrl(logoImage)}
                    alt="Logo"
                    className="object-contain ml-4 flex-shrink-0"
                    style={{ height: effectiveLogoHeight }}
                  />
                )}
              </div>
            ) : (
              <div
                className="p-2 sm:p-4 lg:p-6 xl:p-8 flex items-center flex-shrink-0 overflow-hidden"
                style={{
                  padding: "calc(2*var(--cqw))",
                  maxHeight: "25%",
                }}
              >
                <div className="flex-1 overflow-hidden">
                  {showTitleHtml && titleHtml && (
                    <div
                      ref={titleHtmlRef as React.RefObject<HTMLDivElement>}
                      className="font-bold rich-text-content"
                      style={{
                        color: titleColor,
                        marginBottom: "calc(0.5*var(--cqw))",
                        overflow: 'hidden',
                      }}
                      dangerouslySetInnerHTML={{ __html: cqUnitsToVars(titleHtml) }}
                    />
                  )}

                  {showSubtitle && (
                    <div
                      className="mb-1 sm:mb-2 overflow-hidden"
                      style={{
                        fontSize: `calc(${2.5 * subtitleSizeMultiplier}*var(--cqmin))`,
                        marginBottom: "calc(0.5*var(--cqw))",
                        display: "flex",
                        alignItems: "center",
                      }}
                    >
                      <img
                        src={modeIcon}
                        style={{
                          height: `calc(${5.5 * subtitleSizeMultiplier}*var(--cqmin))`,
                          width: `calc(${5.5 * subtitleSizeMultiplier}*var(--cqmin))`,
                          marginRight: "8px",
                          objectFit: "contain",

                        }}
                        alt=""
                      />
                      {hasContent(subtitleText)
                        ? <span className="rich-text-content" dangerouslySetInnerHTML={{ __html: cqUnitsToVars(subtitleText) }} />
                        : <span className="truncate">{`Stop #${selectedStop?.id} arrival times`}</span>
                      }
                    </div>
                  )}

                  {showDisplayName && (
                    <h2
                      ref={stopNameRef as React.RefObject<HTMLHeadingElement>}
                      className="font-bold flex items-center gap-2 overflow-hidden"
                      style={{
                        marginBottom: "calc(0.5*var(--cqw))",
                        textTransform: 'uppercase',
                      }}
                    >
                      {hasContent(displayName) ? (
                        <span
                          className="rich-text-content"
                          dangerouslySetInnerHTML={{ __html: cqUnitsToVars(displayName) }}
                        />
                      ) : (
                        <span>{stopName || selectedStop?.name || selectedStop?.stop_name || 'UNKNOWN STOP'}</span>
                      )}
                      {selectedStop?.wheelchairBoarding === 1 && (
                        <span
                          title="Wheelchair accessible"
                          className="flex-shrink-0"
                          style={{
                            fontSize: `calc(${4 * titleSizeMultiplier}*var(--cqmin))`,
                          }}
                        >
                          ♿
                        </span>
                      )}
                    </h2>
                  )}

                  {hasContent(description) && (
                    <p
                      className="truncate rich-text-content"
                      style={{ fontSize: `calc(${2 * titleSizeMultiplier}*var(--cqmin))` }}
                      dangerouslySetInnerHTML={{ __html: cqUnitsToVars(description) }}
                    />
                  )}
                </div>
                {logoImage && (
                  <img
                    src={proxyImageUrl(logoImage)}
                    alt="Logo"
                    className="object-contain ml-4 flex-shrink-0"
                    style={{ height: effectiveLogoHeight }}
                  />
                )}
              </div>
            ))}

          {/* Schedule Table or Loading Spinner */}
          {isLoading ? (
            <LoadingSpinner />
          ) : dataError ? (
            // Show warning message if dataError is true
            <div className="flex items-center justify-center h-full">
              <div
                className="p-6 bg-white rounded-lg shadow-md"
                style={{
                  backgroundColor: tableColor,
                  color: tableTextColor,
                  maxWidth: "400px",
                  textAlign: "center",
                }}
              >
                <p className="text-yellow-600 text-sm">
                  ⚠️ Stop arrival data currently not available. Please check
                  again later.
                </p>
              </div>
            </div>
          ) : scheduleData && scheduleData.length === 0 ? (
            // No upcoming arrivals: show a message instead of blank rows.
            <div className="flex items-center justify-center h-full">
              <div
                className="p-6 rounded-lg shadow-md"
                style={{
                  backgroundColor: tableColor,
                  color: tableTextColor,
                  maxWidth: "400px",
                  textAlign: "center",
                }}
              >
                <p className="text-sm">
                  No upcoming service at this stop right now.
                </p>
              </div>
            </div>
          ) : columnMode && columnData ? (
            /* ── Split column view ── */
            <div
              style={{
                display: "flex",
                flex: "1 1 0",
                minHeight: 0,
                overflow: "hidden",
                gap: isEditor ? `${columnGap}px` : `calc(${columnGap * 0.15}*var(--cqw))`,
              }}
            >
              {columnData.map(
                (col: { label: string; arrivals: any[] }, colIdx: number) => (
                  <React.Fragment key={colIdx}>
                    {colIdx === 1 && (
                      <div
                        style={{
                          width: `${columnDividerWeight}px`,
                          flexShrink: 0,
                          alignSelf: "stretch",
                          backgroundColor: columnDividerColor,
                        }}
                      />
                    )}
                  <div
                    style={{
                      flex: "1 1 0",
                      minWidth: 0,
                      display: "flex",
                      flexDirection: "column",
                      overflow: "hidden",
                    }}
                  >
                    {showColumnHeaders && (
                      <div
                        className="flex items-center justify-center font-semibold flex-shrink-0"
                        style={{
                          backgroundColor: columnHeaderBgColor,
                          color: columnHeaderTextColor,
                          fontSize: isEditor
                            ? `${(10 + columnHeaderTextSize * 0.8) * contentSizeMultiplier}px`
                            : `calc(${(1.5 + columnHeaderTextSize * 0.3) * contentSizeMultiplier}*var(--cqmin))`,
                          padding: isEditor ? "6px 8px" : `calc(${1.2 * contentSizeMultiplier}*var(--cqmin)) calc(2*var(--cqw))`,
                        }}
                      >
                        {col.label}
                      </div>
                    )}
                    {isEditor ? (
                      <div
                        className="text-black flex flex-col overflow-hidden"
                        style={{ flex: "1 1 0", minHeight: 0 }}
                      >
                        {showTableColumnHeaders && (
                          <div
                            className="flex items-center justify-between border-b flex-shrink-0"
                            style={{
                              backgroundColor: backgroundColor,
                              color: titleColor,
                              padding: "4px 10px",
                              fontSize: `${11 * contentSizeMultiplier}px`,
                              fontWeight: 500,
                              opacity: 0.8,
                            }}
                          >
                            <span className="flex-1">{tableHeaderLeft}</span>
                            <span className="flex-shrink-0 pr-1">{tableHeaderRight}</span>
                          </div>
                        )}
                        {col.arrivals.map((item: any, idx: number) => (
                          <div
                            key={idx}
                            className="flex items-center justify-between border-b border-[#e2e8f0] last:border-b-0 overflow-hidden"
                            style={{
                              flex: "1 1 0",
                              minHeight: 0,
                              backgroundColor: !bgImage
                                ? tableColor
                                : "transparent",
                              color: tableTextColor,
                              padding: `${description ? "10px" : "12px"}`,
                            }}
                          >
                            {renderDestinationCell(item, {
                              fontSize: `${12 * contentSizeMultiplier}px`,
                              tagFontSize: `${12 * contentSizeMultiplier}px`,
                              bold: false,
                              badgeFontSize: `${10 * contentSizeMultiplier}px`,
                              badgePadding: "0.2em 0.4em",
                            })}
                            <div className="flex items-center gap-2 flex-shrink-0">
                              <div
                                className="text-right flex-shrink-0"
                                style={{
                                  fontSize: `${12 * contentSizeMultiplier}px`,
                                  whiteSpace: "nowrap",
                                  width: `${55 * contentSizeMultiplier}px`,
                                }}
                              >
                                {item.time}
                              </div>
                              <div
                                className="text-right flex-shrink-0"
                                style={{
                                  fontSize: `${11 * contentSizeMultiplier}px`,
                                  whiteSpace: "nowrap",
                                  width: `${50 * contentSizeMultiplier}px`,
                                  opacity: 0.8,
                                }}
                              >
                                {item.duration}
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div
                        className="text-black flex flex-col overflow-hidden"
                        style={{ flex: "1 1 0", minHeight: 0 }}
                      >
                        {showTableColumnHeaders && (
                          <div
                            className="flex items-center justify-between border-b flex-shrink-0"
                            style={{
                              backgroundColor: backgroundColor,
                              color: titleColor,
                              padding: `calc(0.4*var(--cqmin)) calc(1.5*var(--cqw))`,
                              fontSize: `calc(${1.8 * contentSizeMultiplier}*var(--cqmin))`,
                              fontWeight: 500,
                              opacity: 0.8,
                            }}
                          >
                            <span className="flex-1">{tableHeaderLeft}</span>
                            <span className="flex-shrink-0">{tableHeaderRight}</span>
                          </div>
                        )}
                        {col.arrivals.map((item: any, idx: number) => (
                          <div
                            key={idx}
                            className="flex items-center justify-between border-b border-[#e2e8f0] last:border-b-0 overflow-hidden"
                            style={{
                              flex: "1 1 0",
                              minHeight: 0,
                              backgroundColor: !bgImage
                                ? tableColor
                                : "transparent",
                              color: tableTextColor,
                              padding: `calc(1*var(--cqmin)) calc(1.5*var(--cqw))`,
                            }}
                          >
                            {renderDestinationCell(item, {
                              fontSize: `calc(${2.5 * contentSizeMultiplier}*var(--cqmin))`,
                              tagFontSize: `${2.5 * contentSizeMultiplier}cqmin`,
                              bold: true,
                              badgeFontSize: `calc(${2 * contentSizeMultiplier}*var(--cqmin))`,
                              badgePadding: "0.3em 0.6em",
                            })}
                            <div
                              className="flex items-center flex-shrink-0"
                              style={{ gap: "calc(1*var(--cqmin))" }}
                            >
                              <div
                                className="font-medium text-right flex-shrink-0"
                                style={{
                                  fontSize: `calc(${2.5 * contentSizeMultiplier}*var(--cqmin))`,
                                  whiteSpace: "nowrap",
                                  width: "4.5em",
                                }}
                              >
                                {item.time}
                              </div>
                              <div
                                className="text-right flex-shrink-0"
                                style={{
                                  fontSize: `calc(${2 * contentSizeMultiplier}*var(--cqmin))`,
                                  whiteSpace: "nowrap",
                                  width: "5em",
                                  opacity: 0.85,
                                }}
                              >
                                {item.duration}
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                  </React.Fragment>
                )
              )}
            </div>
          ) : (
            <>
              {isEditor ? (
                <div className="text-black">
                  {showTableColumnHeaders && (
                    <div
                      className="flex items-center justify-between border-b flex-shrink-0"
                      style={{
                        backgroundColor: backgroundColor,
                        color: titleColor,
                        padding: "4px 12px",
                        fontSize: `${11 * contentSizeMultiplier}px`,
                        fontWeight: 500,
                        opacity: 0.8,
                      }}
                    >
                      <span className="flex-1">{tableHeaderLeft}</span>
                      <span className="flex-shrink-0 pr-1">{tableHeaderRight}</span>
                    </div>
                  )}
                  {scheduleData &&
                    scheduleData.map((item: any, index: number) => (
                      <div
                        key={index}
                        className={`flex items-center justify-between ${
                          description ? "p-[10px]" : "p-[12px]"
                        } border-b border-[#e2e8f0] last:border-b-0`}
                        style={{
                          backgroundColor: !bgImage
                            ? tableColor
                            : "transparent",
                          color: tableTextColor,
                        }}
                      >
                        {renderDestinationCell(item, {
                          fontSize: `${14 * contentSizeMultiplier}px`,
                          tagFontSize: `${14 * contentSizeMultiplier}px`,
                          bold: true,
                          badgeFontSize: `${12 * contentSizeMultiplier}px`,
                          badgePadding: "0.3em 0.6em",
                        })}
                        <div className="flex items-center gap-4">
                          <div
                            className="font-medium flex-shrink-0 overflow-hidden"
                            style={{
                              fontSize: `${14 * contentSizeMultiplier}px`,
                              width: `${70 * contentSizeMultiplier}px`,
                              whiteSpace: "nowrap",
                            }}
                          >
                            {item.time}
                          </div>
                          <div
                            className="flex-shrink-0 overflow-hidden"
                            style={{
                              fontSize: `${14 * contentSizeMultiplier}px`,
                              width: `${80 * contentSizeMultiplier}px`,
                              whiteSpace: "nowrap",
                            }}
                          >
                            {item.duration}
                          </div>
                          <Button
                            variant="outline"
                            className="bg-transparent flex-shrink-0"
                            style={{
                              fontSize: `${12 * contentSizeMultiplier}px`,
                              width: `${90 * contentSizeMultiplier}px`,
                              padding: "0.3em 0.6em",
                              height: "auto",
                            }}
                          >
                            {item.status}
                          </Button>
                        </div>
                      </div>
                    ))}
                </div>
              ) : (
                <div
                  className="text-black flex flex-col overflow-hidden"
                  style={{ flex: "1 1 0", minHeight: 0 }}
                >
                  {showTableColumnHeaders && (
                    <div
                      className="flex items-center justify-between border-b flex-shrink-0"
                      style={{
                        backgroundColor: backgroundColor,
                        color: titleColor,
                        padding: `calc(0.4*var(--cqmin)) calc(1.5*var(--cqw))`,
                        fontSize: `calc(${1.8 * contentSizeMultiplier}*var(--cqmin))`,
                        fontWeight: 500,
                        opacity: 0.8,
                      }}
                    >
                      <span className="flex-1">{tableHeaderLeft}</span>
                      <span className="flex-shrink-0">{tableHeaderRight}</span>
                    </div>
                  )}
                  {scheduleData &&
                    scheduleData.map((item: any, index: number) => (
                      <div
                        key={index}
                        className="flex items-center border-b border-[#e2e8f0] last:border-b-0 overflow-hidden"
                        style={{
                          flex: "1 1 0",
                          minHeight: 0,
                          backgroundColor: !bgImage
                            ? tableColor
                            : "transparent",
                          color: tableTextColor,
                          padding: `calc(1*var(--cqmin)) calc(1.5*var(--cqw))`,
                        }}
                      >
                        {renderDestinationCell(item, {
                          fontSize: `calc(${3 * contentSizeMultiplier}*var(--cqmin))`,
                          tagFontSize: `${3 * contentSizeMultiplier}cqmin`,
                          bold: true,
                          badgeFontSize: `calc(${2.5 * contentSizeMultiplier}*var(--cqmin))`,
                          badgePadding: "0.3em 0.4em",
                        })}
                        {/* Right-side columns — em widths track font size so nothing ever clips */}
                        <div
                          className="flex items-center flex-shrink-0"
                          style={{
                            fontSize: `calc(${
                              3 * contentSizeMultiplier
                            }*var(--cqmin))`,
                            gap: "1em",
                          }}
                        >
                          <div
                            className="font-medium text-right flex-shrink-0"
                            style={{ width: "4.5em", whiteSpace: "nowrap" }}
                          >
                            {item.time}
                          </div>
                          <div
                            className="text-right flex-shrink-0"
                            style={{
                              width: "7em",
                              whiteSpace: "nowrap",
                              marginLeft: "-0.5em",
                            }}
                          >
                            {item.duration}
                          </div>
                          <div
                            className="border rounded text-center flex-shrink-0"
                            style={{
                              width: "9em",
                              padding: "0.3em 0.4em",
                              fontSize: `calc(${
                                2.5 * contentSizeMultiplier
                              }*var(--cqmin))`,
                              whiteSpace: "nowrap",
                              overflow: "hidden",
                              textOverflow: "ellipsis",
                              borderColor: "currentColor",
                              lineHeight: 1.2,
                            }}
                          >
                            {item.status}
                          </div>
                        </div>
                      </div>
                    ))}
                </div>
              )}
            </>
          )}
          {showLiveTimesNote && (
            <div
              className="flex-shrink-0"
              style={{
                padding: isEditor ? "2px 12px" : "0 calc(1.5*var(--cqw))",
                // Large list text does not make this line larger, so the rows keep their height.
                fontSize: isEditor
                  ? `${12 * Math.min(1, contentSizeMultiplier)}px`
                  : `calc(${2.5 * Math.min(1, contentSizeMultiplier)}*var(--cqmin))`,
                lineHeight: 1.2,
              }}
            >
              Live times may be a few minutes behind.
            </div>
          )}
        </div>
        {/* Footer */}
      {showFooter && <Footer previewMode={previewMode} />}

      {dataError && (
        <div className="absolute bottom-0 left-0 right-0 z-50 bg-black/80 text-white text-center px-4 py-3 text-base font-medium">
          {outageMessage || 'Live transit data is currently unavailable.'}
        </div>
      )}
      </div>
    </>
  );
}
