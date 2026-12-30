import { useTransitDestinationsStore } from "./store";
import { useGeneralStore } from "@/stores/general";
import { formatDuration, formatTime } from "@/utils/formats";
import { usePathname } from "next/navigation";
import { use, useEffect, type CSSProperties } from "react";
import Footer from "@/components/shared-components/footer";
import { useFrameSize } from "@/components/resolution-frame";
import { DARK_TEXT, readableTextColor } from "./contrast";

// A length on the slide. 2.5 units of text are 12 pixels high on a phone 360 pixels wide.
const cq = (units: number) => `calc(${units}*var(--cqmin))`;

export default function TransitDestinationPreview({
  slideId,
  mobileMode = false,
}: {
  slideId: string;
  mobileMode?: boolean;
}) {
  const pathname = usePathname();
  const isEditor = pathname.includes("/editor");
  const frame = useFrameSize();
  const portrait = !isEditor && !!frame && frame.h > frame.w;
  const phone = portrait && frame.phone;
  const backgroundColor = useTransitDestinationsStore(
    (state) => state.slides[slideId]?.backgroundColor || "#192F51"
  );
  const rowColor = useTransitDestinationsStore(
    (state) => state.slides[slideId]?.rowColor || "#192F51"
  );
  const alternateRowColor = useTransitDestinationsStore(
    (state) => state.slides[slideId]?.alternateRowColor || "#78B1DD"
  );
  const tableHeaderTextColor = useTransitDestinationsStore(
    (state) => state.slides[slideId]?.tableHeaderTextColor || "#ffffff"
  );
  const tableTextColor = useTransitDestinationsStore(
    (state) => state.slides[slideId]?.tableTextColor || "#ffffff"
  );
  const alternateRowTextColor = useTransitDestinationsStore(
    (state) => state.slides[slideId]?.alternateRowTextColor || "#ffffff"
  );
  const titleTextSize = useTransitDestinationsStore(
    (state) => state.slides[slideId]?.titleTextSize || 5
  );
  const contentTextSize = useTransitDestinationsStore(
    (state) => state.slides[slideId]?.contentTextSize || 5
  );
  const titleSizeMultiplier = 0.5 + titleTextSize * 0.1;
  const contentSizeMultiplier = 0.5 + contentTextSize * 0.1;
  const dataError = useTransitDestinationsStore(
    (state) => state.slides[slideId]?.dataError || false
  );
  const outageMessage = useTransitDestinationsStore(
    (state) => state.slides[slideId]?.outageMessage || ''
  );
  const defaultFontFamily = useGeneralStore((state) => state.defaultFontFamily);
  const showFooter = useGeneralStore((state) => state.slides.find((s) => s.id === slideId)?.showFooter ?? true);

  const mockDestinations: any = [];
  const destinationData = useTransitDestinationsStore(
    (state) => state.slides[slideId]?.destinationData || mockDestinations
  );

  const totalRows = 5;

  const destinationTags = [
    "Albany International Airport",
    "Downtown Schenectady",
    "Albany Medical Center",
    "Downtown Saratoga Springs",
    "Albany-Rensselaer Train Station",
  ];

  // Dynamic styling based on editor mode
  const getHeaderStyles = () => {
    if (mobileMode) return { className: "p-2", fontSize: `${14 * titleSizeMultiplier}px` };
    if (isEditor) return { className: "p-4", fontSize: `${18 * titleSizeMultiplier}px` };
    return { className: "p-[calc(2.5*var(--cqmin))]", fontSize: `calc(${3.0 * titleSizeMultiplier}*var(--cqmin))` };
  };

  const getRowStyles = () => {
    if (mobileMode) return { className: "", fontSize: `${14 * contentSizeMultiplier}px` };
    if (isEditor) return { className: "", fontSize: `${16 * contentSizeMultiplier}px` };
    return { className: "", fontSize: `calc(${2.8 * contentSizeMultiplier}*var(--cqmin))` };
  };

  const getGridGap = () => {
    if (mobileMode) return "gap-2";
    return isEditor ? "gap-4" : "gap-[calc(1*var(--cqmin))]";
  };

  const getRowPadding = () => {
    if (mobileMode) return "px-2";
    return isEditor ? "px-4" : "px-[calc(1.5*var(--cqmin))]";
  };

  const getIconSize = () => {
    if (mobileMode) return { width: "20px", height: "20px" };
    if (isEditor) return { width: "35px", height: "35px" };
    return { width: "calc(3*var(--cqmin))", height: "calc(3*var(--cqmin))" };
  };

  const getIconSizeForManyLegs = (hasMany: boolean, mode?: string) => {
    if (mode === "RAIL") {
      if (mobileMode || hasMany) return { width: "42px", height: "42px" };
      if (isEditor) return { width: "48px", height: "48px" };
      return { width: "calc(6*var(--cqmin))", height: "calc(6*var(--cqmin))" };
    }

    if (mobileMode || hasMany) return { width: "30px", height: "30px" };
    if (isEditor) return { width: "35px", height: "35px" };
    return { width: "calc(4.2*var(--cqmin))", height: "calc(4.2*var(--cqmin))" };
  };

  const getBusPadding = (hasMany: boolean) => {
    if (mobileMode || hasMany) return "px-1 py-0.5";
    if (isEditor) return "px-2 py-1";
    return "px-[calc(0.8*var(--cqmin))] py-[calc(0.4*var(--cqmin))]";
  };

  const getBusTextSize = (hasMany: boolean) => {
    if (mobileMode || hasMany) return "text-xs";
    if (isEditor) return "text-sm";
    return "text-[calc(1.8*var(--cqmin))]";
  };

  const formatRouteName = (leg: any): string => {
    const name = leg.routeShortName || leg.tripShortName;
    if (!name) return leg.routeName || "N/A";
    if (name.length <= 5) return name;
    const routeNumber = name.match(/\d+/)?.[0];
    if (routeNumber && leg.agencyId) {
      return `${leg.agencyId} ${routeNumber}`;
    }
    return name;
  };
    const formatRailName = (leg: any): string => {
    const name = leg.routeShortName || leg.tripShortName;
    if (!name) return leg.routeName || "N/A";
    if (name.length <= 5) return name;
    const num = name.match(/\d+/)?.[0];
    const agency = (leg.agencyId || '').toLowerCase();
    if (agency.includes("lirr") || agency.includes("long island")) return num || "LIRR";
    if (agency.includes("mnr") || agency.includes("metro-north") || agency.includes("metro north") || agency.includes("metronorth")) return num || "MNR";
    if (agency.includes("amtrak")) return num || "AMT";
    return num ? `${(leg.agencyId || '').substring(0, 4)} ${num}` : name.substring(0, 5);
  };

  const getDurationTextSize = (hasMany: boolean) => {
    if (mobileMode || hasMany) return "text-sm";
    if (isEditor) return "text-sm";
    return "text-[calc(2.4*var(--cqmin))]";
  };

  /**
   * Get the appropriate rail icon based on agency ID
   * Returns specific icons for LIRR, Metro-North, and Amtrak
   * Falls back to default rail icon for other rail services
   */
  const getRailIcon = (agencyId: string | undefined): string => {
    if (!agencyId) return "/images/rail-icon.png";

    const agency = agencyId.toLowerCase();

    // LIRR (Long Island Rail Road)
    if (agency.includes("lirr") || agency.includes("long island")) {
      return "/images/lirr-rail-icon.png";
    }

    // Metro-North
    if (agency.includes("mnr") || agency.includes("metro-north") || agency.includes("metronorth") || agency.includes("metro north")) {
      return "/images/mn-rail-icon.png";
    }

    // Amtrak
    if (agency.includes("amtrak") || agency.includes("amtk")) {
      return "/images/amtrack-rail-icon.png";
    }

    // Default rail icon
    return "/images/rail-icon.png";
  };

  const getArrowSize = (hasMany: boolean) => {
    if (mobileMode || hasMany) return { width: "18px", height: "18px" };
    if (isEditor) return { width: "25px", height: "25px" };
    return { width: "calc(2.5*var(--cqmin))", height: "calc(2.5*var(--cqmin))" };
  };

  const getArrowMargin = (hasMany: boolean) => {
    if (mobileMode || hasMany) return "2px";
    if (isEditor) return "8px";
    return "calc(0.6*var(--cqmin))";
  };

  const getFooterPadding = () => {
    if (mobileMode) return "p-2";
    return isEditor ? "p-3" : "p-[calc(1.2*var(--cqmin))]";
  };

  const getFooterImageSize = () => {
    if (mobileMode) return { logo: "h-[20px] w-[180px]", nysdot: "h-6" };
    if (isEditor) return { logo: "h-[25px] w-[246px]", nysdot: "h-8" };
    return { logo: "h-[calc(2.5*var(--cqmin))] w-[calc(20*var(--cqmin))]", nysdot: "h-[calc(3*var(--cqmin))]" };
  };

  const getEmptyRowTextSize = () => {
    if (mobileMode) return "text-lg";
    if (isEditor) return "text-2xl";
    return "text-[calc(2.5*var(--cqmin))]";
  };

  const phoneText = cq(2.5);
  const legendItem = phone ? "flex items-center gap-[calc(0.4*var(--cqmin))] whitespace-nowrap" : "flex items-center gap-1";

  const getLegendIconSize = () => {
    if (phone) return { width: cq(3.2), height: cq(3.2), filter: iconFilter(backgroundColor) };
    if (mobileMode) return { width: "24px", height: "24px" };
    if (isEditor) return { width: "35px", height: "35px" };
    return { width: "calc(5*var(--cqmin))", height: "calc(5*var(--cqmin))" };
  };

  const getLegendTextSize = () => {
    if (phone) return "";
    if (mobileMode) return "text-xs";
    if (isEditor) return "text-sm";
    return "text-[calc(3*var(--cqmin))]";
  };

  // The icons are white. On a light background they are drawn in black.
  const iconFilter = (background: string) =>
    readableTextColor(background, "#ffffff") === DARK_TEXT ? "brightness(0)" : undefined;

  // Each part of the trip is one block, so a long trip wraps between parts.
  const renderPhoneLegs = (legs: any[], background: string) => {
    if (!legs.length) return "No transit option available";
    const visible = legs.filter(leg => !(leg.mode === "WALK" && leg.duration <= 240));
    const icons: Record<string, string> = {
      WALK: "/images/walking-man.png",
      "LIGHT RAIL": "/images/rail-icon.png",
      SUBWAY: "/images/subway-icon.png",
    };

    return visible.map((leg, index) => {
      const rail = leg.mode === "RAIL";
      const icon = rail ? getRailIcon(leg.agencyId) : icons[leg.mode] || "/images/bus-icon.png";
      return (
        <div
          key={index}
          className="flex flex-none items-center whitespace-nowrap"
          style={{ gap: cq(0.8) }}
        >
          <div className="flex flex-col items-start">
            <div className="flex items-center" style={{ gap: cq(0.5) }}>
              <img src={icon} alt="" style={{ width: cq(3.2), height: cq(3.2), filter: iconFilter(background) }} />
              {leg.mode !== "WALK" && (
                <span
                  className="rounded"
                  style={{
                    padding: `${cq(0.1)} ${cq(0.6)}`,
                    backgroundColor: leg.routeColor ? `#${leg.routeColor}` : "white",
                    color: leg.routeTextColor ? `#${leg.routeTextColor}` : "black",
                  }}
                >
                  {rail ? formatRailName(leg) : formatRouteName(leg)}
                </span>
              )}
            </div>
            <span>{leg.duration ? formatDuration(leg.duration) : "-"}</span>
          </div>
          {index < visible.length - 1 && (
            <img src="/images/right-arrow.png" alt="" style={{ width: cq(2), height: cq(2), filter: iconFilter(background) }} />
          )}
        </div>
      );
    });
  };

  const renderLegs = (legs: any[]) =>
    legs && legs.length > 0
      ? legs.map((leg: any, legIndex: number) => {
          if (leg.mode === "WALK" && leg.duration <= 240)
            return null;

          const visibleLegs = legs.filter(
            (l: any) =>
              !(l.mode === "WALK" && l.duration <= 240)
          );
          const hasMany = visibleLegs.length > 3;
          const currentVisibleIndex = visibleLegs.findIndex(
            (l: any) => l === leg
          );
          const isLastVisibleLeg =
            currentVisibleIndex === visibleLegs.length - 1;

          return (
            <div
              className="flex items-center gap-1"
              key={legIndex}
            >
              <div
                className={
                  hasMany
                    ? "all-leg-content"
                    : "all-leg-content"
                }
              >
                <div
                  className={
                    hasMany
                      ? "flex flex-col items-center gap-0.5"
                      : "flex items-center gap-1"
                  }
                >
                  {leg.mode === "WALK" ? (
                    <img
                      className="leg-icon"
                      src="/images/walking-man.png"
                      style={getIconSizeForManyLegs(hasMany)}
                      alt=""
                    />
                  ) : leg.mode == "LIGHT RAIL" ? (
                    <div className="rail-leg flex items-center gap-0.5">
                      <img
                        className="leg-icon"
                        src="/images/rail-icon.png"
                        style={getIconSizeForManyLegs(
                          hasMany
                        )}
                        alt=""
                      />
                      <div
                        className={`rail-info rounded ${getBusPadding(
                          hasMany
                        )}`}
                        style={{
                          backgroundColor: leg.routeColor
                            ? `#${leg.routeColor}`
                            : "white",
                        }}
                      >
                        <p
                          className={`${getBusTextSize(
                            hasMany
                          )} leading-tight text-center`}
                          style={{
                            color: leg.routeTextColor
                              ? `#${leg.routeTextColor}`
                              : "black",
                          }}
                        >
                          {formatRouteName(leg)}
                        </p>
                      </div>
                    </div>
                  ) : leg.mode === "SUBWAY" ? (
                    <div className="rail-leg flex items-center gap-0.5">
                      <img
                        className="leg-icon"
                        src="/images/subway-icon.png"
                        style={getIconSizeForManyLegs(
                          hasMany
                        )}
                        alt=""
                      />
                      <div
                        className={`rail-info rounded ${getBusPadding(
                          hasMany
                        )}`}
                        style={{
                          backgroundColor: leg.routeColor
                            ? `#${leg.routeColor}`
                            : "white",
                        }}
                      >
                        <p
                          className={`${getBusTextSize(
                            hasMany
                          )} leading-tight text-center`}
                          style={{
                            color: leg.routeTextColor
                              ? `#${leg.routeTextColor}`
                              : "black",
                          }}
                        >
                          {formatRouteName(leg)}
                        </p>
                      </div>
                    </div>
                  ) : leg.mode == "RAIL" ? (
                    <div className="rail-leg flex items-center gap-0.5">
                      <img
                        className="train-icon"
                        src={getRailIcon(leg.agencyId)}
                        style={getIconSizeForManyLegs(
                          hasMany,
                          "RAIL"
                        )}
                        alt=""
                      />
                      <div
                        className={`rail-info rounded ${getBusPadding(
                          hasMany
                        )}`}
                        style={{
                          backgroundColor: leg.routeColor
                            ? `#${leg.routeColor}`
                            : "white",
                        }}
                      >
                        <p
                          className={`${getBusTextSize(
                            hasMany
                          )} leading-tight text-center`}
                          style={{
                            color: leg.routeTextColor
                              ? `#${leg.routeTextColor}`
                              : "black",
                          }}
                        >
                          {formatRailName(leg)}
                        </p>
                      </div>
                    </div>
                  )
                  : (
                    <div className="bus-leg flex items-center gap-0.5">
                      <img
                        className="leg-icon"
                        src="/images/bus-icon.png"
                        style={getIconSizeForManyLegs(
                          hasMany
                        )}
                        alt=""
                      />
                      <div
                        className={`bus-info rounded ${getBusPadding(
                          hasMany
                        )}`}
                        style={{
                          backgroundColor: leg.routeColor
                            ? `#${leg.routeColor}`
                            : "white",
                        }}
                      >
                        <p
                          className={`${getBusTextSize(
                            hasMany
                          )} leading-tight text-center`}
                          style={{
                            color: leg.routeTextColor
                              ? `#${leg.routeTextColor}`
                              : "black",
                          }}
                        >
                          {formatRouteName(leg)}
                        </p>
                      </div>
                    </div>
                  )}
                </div>
                <p
                  className={`leg-duration mt-2 ${
                    leg.mode === "WALK" ? "walk-duration" : ""
                  } ${getDurationTextSize(
                    hasMany
                  )} leading-tight`}
                >
                  {leg.duration
                    ? formatDuration(leg.duration)
                    : "-"}
                </p>
              </div>
              {!isLastVisibleLeg && (
                <img
                  src="/images/right-arrow.png"
                  alt=""
                  className="arrow-icon flex-shrink-0"
                  style={{
                    ...getArrowSize(hasMany),
                    marginLeft: getArrowMargin(hasMany),
                    display:
                      mobileMode && hasMany
                        ? "none"
                        : "block",
                  }}
                />
              )}
            </div>
          );
        })
      : "No transit option available";

  return (
    <div
      className={`w-full h-full flex flex-col text-white overflow-hidden relative ${
        mobileMode ? "mb-4" : "mb-6"
      }`}
      style={{
        backgroundColor,
        fontFamily: defaultFontFamily && defaultFontFamily !== 'System Default' ? defaultFontFamily : undefined,
        ...(portrait && frame ? { "--cqmin": `${frame.w * 0.014}px` } as CSSProperties : {}),
      }}
    >
      {/* Header - Fixed height */}
      {!portrait && <div
        className={`text-white flex-shrink-0 ${getHeaderStyles().className}`}
        style={{ backgroundColor, color: tableHeaderTextColor, fontSize: getHeaderStyles().fontSize }}
      >
        <div
          className={`grid ${
            mobileMode
              ? "grid-cols-[1.5fr_1.5fr_1fr_1fr_1fr]"
              : "grid-cols-[1.5fr_2fr_1fr_1fr_1fr]"
          } ${getGridGap()} font-medium`}
        >
          <div>Destination</div>
          <div>Route</div>
          <div>Departure</div>
          <div>Arrival</div>
          <div>Travel</div>
        </div>
      </div>}

      {/* Row Container - Flexible height */}
      <div className="flex-1 flex flex-col min-h-0">
        {dataError ? (
          // Show warning message in the first row if dataError is true
          <div
            className={`flex-1 grid ${
              mobileMode
                ? "grid-cols-[1.5fr_1.5fr_1fr_1fr_1fr]"
                : "grid-cols-[1.5fr_2fr_1fr_1fr_1fr]"
            } ${getGridGap()} ${getRowPadding()} ${getRowStyles().className} w-full min-w-0 items-center`}
            style={{
              backgroundColor: rowColor,
              color: tableTextColor,
              fontSize: getRowStyles().fontSize,
            }}
          >
            <div className="col-span-5 flex items-center justify-center">
              <p className="text-yellow-600 text-sm" style={phone ? { fontSize: phoneText, lineHeight: 1.2 } : undefined}>
                ⚠️ Transit destination data currently not available. Please try
                again later.
              </p>
            </div>
          </div>
        ) : (
          // Render actual destinations if no dataError
          <>
            {destinationData &&
              destinationData.slice(0, totalRows).map((dest: any, index: number) => {
                // Sanitize values with a dash if nothing exists
                const name = dest.name || "-";
                const route = dest.route || "-";
                const departure = dest.departure || "-";
                const arrival = dest.arrival || "-";
                const travel = dest.travel || "-";
                const legs = dest.legs && dest.legs.length > 0 ? dest.legs : [];

                if (phone) {
                  const background = index % 2 === 0 ? rowColor : alternateRowColor;
                  const preferred = index % 2 === 0 ? tableTextColor : alternateRowTextColor;
                  const textColor = readableTextColor(background, preferred);
                  return (
                    <div
                      key={index}
                      className="flex-auto flex flex-col justify-center"
                      style={{
                        backgroundColor: background,
                        color: textColor,
                        fontSize: phoneText,
                        lineHeight: 1.12,
                        padding: `${cq(0.4)} ${cq(2)}`,
                        gap: cq(0.6),
                      }}
                    >
                      <div className="flex items-baseline justify-between font-semibold" style={{ gap: cq(1), lineHeight: 1.1 }}>
                        <span
                          className="min-w-0 break-words"
                          style={{ fontSize: cq(Math.max(2.4, Math.min(3.2, 3.4 * contentSizeMultiplier))) }}
                        >
                          {name}
                        </span>
                        <span className="whitespace-nowrap" style={{ fontSize: cq(2.9) }}>{travel}</span>
                      </div>
                      <div className="flex flex-wrap items-center" style={{ rowGap: cq(0.5), columnGap: cq(0.8) }}>
                        {renderPhoneLegs(legs, background)}
                      </div>
                      <div>Departs {departure} · Arrives {arrival}</div>
                    </div>
                  );
                }

                if (portrait) {
                  return (
                    <div
                      key={index}
                      className="flex-1 min-h-0 flex flex-col justify-center overflow-hidden"
                      style={{
                        backgroundColor: index % 2 === 0 ? rowColor : alternateRowColor,
                        color: index % 2 === 0 ? tableTextColor : alternateRowTextColor,
                        padding: "calc(1*var(--cqmin)) calc(2*var(--cqmin))",
                        gap: "calc(0.8*var(--cqmin))",
                      }}
                    >
                      <div className="flex items-baseline justify-between" style={{ gap: "calc(2*var(--cqmin))" }}>
                        <span
                          className="font-semibold min-w-0 break-words"
                          style={{ fontSize: `calc(${3.4 * contentSizeMultiplier}*var(--cqmin))`, lineHeight: 1.15 }}
                        >
                          {name}
                        </span>
                        <span
                          className="font-semibold whitespace-nowrap flex-shrink-0"
                          style={{ fontSize: `calc(${3 * contentSizeMultiplier}*var(--cqmin))` }}
                        >
                          {travel}
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center" style={{ gap: "calc(0.6*var(--cqmin))" }}>
                        {renderLegs(legs)}
                      </div>
                      <div style={{ fontSize: `calc(${2.4 * contentSizeMultiplier}*var(--cqmin))`, opacity: 0.85 }}>
                        Departs {departure} · Arrives {arrival}
                      </div>
                    </div>
                  );
                }

                return (
                  <div
                    key={index}
                    className={`flex-1 grid ${
                      mobileMode
                        ? "grid-cols-[1fr_1.5fr_1fr_1fr_1fr]"
                        : "grid-cols-[1.5fr_2fr_1fr_1fr_1fr]"
                    } ${getGridGap()} ${getRowPadding()} ${getRowStyles().className} w-full min-w-0 items-center`}
                    style={{
                      backgroundColor:
                        index % 2 === 0 ? rowColor : alternateRowColor,
                      color:
                        index % 2 === 0
                          ? tableTextColor
                          : alternateRowTextColor,
                      fontSize: getRowStyles().fontSize,
                    }}
                  >
                    <div className="flex items-center gap-2">
                      <span className="break-words">{name}</span>
                    </div>
                    <div
                      className={`flex items-center gap-1 overflow-hidden ${
                        legs.filter(
                          (l: any) => !(l.mode === "WALK" && l.duration <= 240)
                        ).length > 3
                          ? "flex-wrap py-1"
                          : ""
                      }`}
                    >
                      {renderLegs(legs)}
                    </div>
                    <div className="overflow-hidden text-ellipsis">{departure}</div>
                    <div className="overflow-hidden text-ellipsis">{arrival}</div>
                    <div>{travel}</div>
                  </div>
                );
              })}


            {/* Legend Row */}
            <div
              className={phone
                ? "flex-shrink-0 flex justify-center"
                : `flex-shrink-0 flex items-center justify-center ${getRowPadding()} ${mobileMode ? "py-2" : isEditor ? "py-3" : "py-[calc(1.5*var(--cqmin))]"} w-full`}
              style={{
                backgroundColor: backgroundColor,
                color: phone ? readableTextColor(backgroundColor, tableHeaderTextColor) : tableHeaderTextColor,
                ...(phone && { fontSize: phoneText, lineHeight: 1.1, padding: cq(0.8) }),
              }}
            >
              <div className={phone
                ? "grid grid-cols-[auto_auto_auto] gap-x-[calc(2*var(--cqmin))] gap-y-[calc(0.5*var(--cqmin))]"
                : `flex items-center ${mobileMode ? "gap-3" : isEditor ? "gap-6" : "gap-[calc(4*var(--cqmin))]"} flex-wrap justify-center`}>

                {/* Walk */}
                <div className={legendItem}>
                  <img
                    src="/images/walking-man.png"
                    alt="Walk"
                    style={getLegendIconSize()}
                  />
                  <span className={getLegendTextSize()}>Walk</span>
                </div>
                {/* Bus */}
                <div className={legendItem}>
                  <img
                    src="/images/bus-icon.png"
                    alt="Bus"
                    style={getLegendIconSize()}
                  />
                  <span className={getLegendTextSize()}>Bus</span>
                </div>
                {/* Subway */}
                <div className={legendItem}>
                  <img
                    src="/images/subway-icon.png"
                    alt="Subway"
                    style={getLegendIconSize()}
                  />
                  <span className={getLegendTextSize()}>Subway</span>
                </div>
                {/* LIRR Light Rail */}
                <div className={legendItem}>
                  <img
                    src="/images/lirr-rail-icon.png"
                    alt="Light Rail"
                    style={getLegendIconSize()}
                  />
                  <span className={getLegendTextSize()}>LIRR</span>
                </div>

                {/* Metro North Light Rail */}
                <div className={legendItem}>
                  <img
                    src="/images/mn-rail-icon.png"
                    alt="Light Rail"
                    style={getLegendIconSize()}
                  />
                  <span className={getLegendTextSize()}>Metro-North</span>
                </div>

                {/* Amtrack Light Rail */}
                <div className={legendItem}>
                  <img
                    src="/images/amtrack-rail-icon.png"
                    alt="Light Rail"
                    style={getLegendIconSize()}
                  />
                  <span className={getLegendTextSize()}>Amtrak</span>
                </div>

              </div>
            </div>
          </>
        )}
      </div>

      {showFooter && <Footer />}

      {dataError && (
        <div
          className="absolute bottom-0 left-0 right-0 z-50 bg-black/80 text-white text-center px-4 py-3 text-base font-medium"
          style={phone ? { fontSize: phoneText, lineHeight: 1.2 } : undefined}
        >
          {outageMessage || 'Live transit data is currently unavailable.'}
        </div>
      )}
    </div>
  );
}
