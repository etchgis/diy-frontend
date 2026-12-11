import { proxyImageUrl } from "@/utils/proxyImageUrl";
import { useAvailableImage } from "@/lib/uploadedImages";
import { useWeatherStore } from "./store";
import { useGeneralStore } from "@/stores/general";
import { fetchWeatherData } from "@/services/data-gathering/fetchWeatherData";
import { useResScale } from "@/hooks/useResScale";
import { usePathname } from "next/navigation";
import { useEffect } from "react";
import Footer from "@/components/shared-components/footer";
import { useFrameSize } from "@/components/resolution-frame";
import WeatherIcon from "@/components/shared-components/weather-icon";
import HtmlTextEditor from "@/components/shared-components/html-text-editor";

// Same row count as the 7-day list, so both layouts fit the panel at every text size.
const HOURLY_ROW_COUNT = 7;

function RainDrop() {
  return (
    <svg viewBox="0 0 16 16" aria-hidden="true" style={{ width: "0.8em", height: "0.8em", flexShrink: 0 }}>
      <path d="M8 1.5 C8 1.5 3 7.2 3 10.2 a5 5 0 0 0 10 0 C13 7.2 8 1.5 8 1.5 Z" fill="currentColor" />
    </svg>
  );
}

function Snowflake() {
  return (
    <svg viewBox="0 0 16 16" aria-hidden="true" style={{ width: "0.85em", height: "0.85em", flexShrink: 0 }}>
      <g stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" fill="none">
        <line x1="8" y1="1.5" x2="8" y2="14.5" />
        <line x1="2.4" y1="4.75" x2="13.6" y2="11.25" />
        <line x1="2.4" y1="11.25" x2="13.6" y2="4.75" />
      </g>
    </svg>
  );
}

export default function WeatherPreview({
  slideId,
  previewMode = false,
}: {
  slideId: string;
  previewMode?: boolean;
}) {
  const pathname = usePathname();
  const isEditor = pathname.includes("/editor") && !previewMode;
  const frame = useFrameSize();
  const portrait = !isEditor && !!frame && frame.h > frame.w;

  const title = useWeatherStore(
    (state) => state.slides[slideId]?.title || ""
  );
  const setTitle = useWeatherStore((state) => state.setTitle);
  const backgroundColor = useWeatherStore(
    (state) => state.slides[slideId]?.backgroundColor || "#192F51"
  );
  const bgImage = useAvailableImage(useWeatherStore(
    (state) => state.slides[slideId]?.bgImage || ""
  ));
  const titleColor = useWeatherStore(
    (state) => state.slides[slideId]?.titleColor || "#ffffff"
  );
  const textColor = useWeatherStore(
    (state) => state.slides[slideId]?.textColor || "#ffffff"
  );
  const logoImage = useWeatherStore(
    (state) => state.slides[slideId]?.logoImage || ""
  );
  const contentBackgroundColor = useWeatherStore(
    (state) => state.slides[slideId]?.contentBackgroundColor || ""
  );
  const weatherData = useWeatherStore(
    (state) => state.slides[slideId]?.weatherData || null
  );
  const dataError = useWeatherStore(
    (state) => state.slides[slideId]?.dataError || false
  );
  const showTitle = useWeatherStore(
    (state) => state.slides[slideId]?.showTitle !== false
  );
  const forecastMode = useWeatherStore(
    (state) => state.slides[slideId]?.forecastMode === "hourly" ? "hourly" : "daily"
  );
  const titleTextSize = useWeatherStore(
    (state) => state.slides[slideId]?.titleTextSize || 5
  );
  const contentTextSize = useWeatherStore(
    (state) => state.slides[slideId]?.contentTextSize || 5
  );

  const coordinates = useGeneralStore((state) => state.coordinates);
  const defaultFontFamily = useGeneralStore((state) => state.defaultFontFamily);
  const showFooter = useGeneralStore((state) => state.slides.find((s) => s.id === slideId)?.showFooter ?? true);
  const logoBaseHeight = useGeneralStore((state) => state.logoBaseHeight);
  const resolution = useGeneralStore((state) => state.resolution);
  const resScale = useResScale(resolution);
  const logoHeight = isEditor ? logoBaseHeight : logoBaseHeight * resScale;

  // Convert 1-10 scale to multiplier (5 = 1.0x, 1 = 0.6x, 10 = 1.5x)
  const titleSizeMultiplier = 0.5 + titleTextSize * 0.1;
  const contentSizeMultiplier = 0.5 + contentTextSize * 0.1;

  // Fetch weather data in editor mode when slide is first shown or coordinates change
  useEffect(() => {
    if (isEditor && coordinates?.lat && coordinates?.lng) {
      fetchWeatherData(slideId);
    }
  }, [isEditor, slideId, coordinates?.lat, coordinates?.lng]);

  // Weather saved before the hourly forecast existed has no hourly rows; fetch them
  // the first time the editor switches this screen to hourly.
  const hourlyRows = (weatherData?.hourly ?? []).slice(0, HOURLY_ROW_COUNT);
  const needsHourlyData = forecastMode === "hourly" && !!weatherData && hourlyRows.length === 0;
  useEffect(() => {
    if (isEditor && needsHourlyData && coordinates?.lat && coordinates?.lng) {
      fetchWeatherData(slideId);
    }
  }, [isEditor, needsHourlyData, slideId, coordinates?.lat, coordinates?.lng]);

  // Fall back to the 7-day list rather than an empty panel if hourly rows are missing.
  const showHourly = forecastMode === "hourly" && hourlyRows.length > 0;
  const snowRowCount = hourlyRows.filter((hour: any) => hour.precipType === "snow").length;
  const precipLabel =
    snowRowCount === 0 ? "Chance of rain"
    : snowRowCount === hourlyRows.length ? "Chance of snow"
    : "Chance of rain / snow";
  const rowStyle = (isLast: boolean) => ({
    padding: isEditor ? "5px 0" : "var(--cqmin) 0",
    borderBottom: isLast ? "none" : "1px solid rgba(255,255,255,0.1)",
    fontSize: isEditor ? `${17.6 * contentSizeMultiplier}px` : `calc(${3.8 * contentSizeMultiplier}*var(--cqmin))`,
    gap: isEditor ? "8px" : "var(--cqmin)",
    minWidth: 0,
  });
  const rowIconSize = isEditor ? `${24 * contentSizeMultiplier}px` : `calc(${4.5 * contentSizeMultiplier}*var(--cqmin))`;

  return (
    <div
      className="w-full h-full flex flex-col overflow-hidden relative"
      style={{
        backgroundColor: !bgImage ? backgroundColor : undefined,
        backgroundImage: bgImage ? `url(${proxyImageUrl(bgImage)})` : undefined,
        backgroundSize: "cover",
        backgroundPosition: "center",
        color: textColor,
        fontFamily: defaultFontFamily && defaultFontFamily !== 'System Default' ? defaultFontFamily : undefined,
      }}
    >
      {/* Title + Logo */}
      {showTitle && (
        <div className="p-3 border-b border-white/20 flex-shrink-0 flex items-center">
          <div
            className={`flex-1 rounded px-4 ${
              isEditor ? "border-2 border-[#11d1f7] py-2" : ""
            }`}
          >
            {isEditor ? (
              <HtmlTextEditor
                content={title}
                onChange={(html) => setTitle(slideId, html)}
                textColor={titleColor}
                fontSize={Math.round(36 * titleSizeMultiplier)}
                minHeight="1.4em"
              />
            ) : (
              <div
                className="w-full bg-transparent font-light rich-text-content"
                style={{
                  color: titleColor,
                  fontSize: `calc(${6 * titleSizeMultiplier}*var(--cqmin))`,
                  lineHeight: "1.2",
                }}
                dangerouslySetInnerHTML={{ __html: title || "" }}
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

      {/* Weather Content */}
      <div
        className={`flex-1 min-h-0 p-6 flex ${portrait ? "flex-col justify-center" : ""}`}
        style={{ gap: isEditor ? "8px" : `calc(${portrait ? 4 : 1}*var(--cqmin))` }}
      >
        {dataError ? (
          <div className="w-full flex items-center justify-center">
            <p style={{ color: textColor, opacity: 0.7, fontSize: isEditor ? `${16 * contentSizeMultiplier}px` : `calc(${3 * contentSizeMultiplier}*var(--cqmin))` }}>
              Unable to load weather data.
            </p>
          </div>
        ) : !weatherData ? (
          <div className="w-full flex items-center justify-center">
            <p style={{ color: textColor, opacity: 0.7, fontSize: isEditor ? `${16 * contentSizeMultiplier}px` : `calc(${3 * contentSizeMultiplier}*var(--cqmin))` }}>
              Loading weather data...
            </p>
          </div>
        ) : (
          <>
            {/* Left: Current Weather */}
            <div
              className={`${portrait ? "flex-none" : "flex-1"} flex flex-col justify-center items-center`}
              style={{
                backgroundColor: contentBackgroundColor || undefined,
                borderRadius: contentBackgroundColor ? "8px" : undefined,
                padding: contentBackgroundColor ? (isEditor ? "16px" : "calc(2*var(--cqmin))") : undefined,
              }}
            >
              <div
                style={{
                  fontSize: isEditor ? `${17.6 * contentSizeMultiplier}px` : `calc(${3.5 * contentSizeMultiplier}*var(--cqmin))`,
                  opacity: 0.8,
                  marginBottom: isEditor ? "8px" : "calc(1*var(--cqmin))",
                }}
              >
                {weatherData.current.date}
              </div>

              <div style={{ lineHeight: 1 }}>
                <WeatherIcon code={weatherData.current.code} size={isEditor ? `${80 * contentSizeMultiplier}px` : `calc(${18 * contentSizeMultiplier}*var(--cqmin))`} />
              </div>

              <div
                style={{
                  fontSize: isEditor ? `${72 * contentSizeMultiplier}px` : `calc(${15 * contentSizeMultiplier}*var(--cqmin))`,
                  fontWeight: 200,
                  lineHeight: 1,
                  marginTop: isEditor ? "8px" : "calc(1*var(--cqmin))",
                }}
              >
                {weatherData.current.temp}°F
              </div>

              <div
                style={{
                  fontSize: isEditor ? `${24 * contentSizeMultiplier}px` : `calc(${5 * contentSizeMultiplier}*var(--cqmin))`,
                  fontWeight: 300,
                  marginTop: isEditor ? "4px" : "calc(0.5*var(--cqmin))",
                }}
              >
                {weatherData.current.condition}
              </div>

              <div
                className="flex gap-4 mt-2"
                style={{
                  fontSize: isEditor ? `${16 * contentSizeMultiplier}px` : `calc(${3 * contentSizeMultiplier}*var(--cqmin))`,
                  opacity: 0.7,
                }}
              >
                <span>Wind: {weatherData.current.windSpeed} mph</span>
                <span>Humidity: {weatherData.current.humidity}%</span>
              </div>
            </div>

            {/* Right: 7-Day or Hourly Forecast */}
            <div
              className={`${portrait ? "flex-none" : "flex-1"} flex flex-col justify-center`}
              style={{
                backgroundColor: contentBackgroundColor || undefined,
                borderRadius: contentBackgroundColor ? "8px" : undefined,
                padding: contentBackgroundColor ? (isEditor ? "16px" : "calc(2*var(--cqmin))") : undefined,
              }}
            >
              <div
                className="font-medium mb-2 flex items-baseline justify-between"
                style={{
                  fontSize: isEditor ? `${20.8 * contentSizeMultiplier}px` : `calc(${4 * contentSizeMultiplier}*var(--cqmin))`,
                  borderBottom: "1px solid rgba(255,255,255,0.2)",
                  paddingBottom: isEditor ? "4px" : "calc(0.5*var(--cqmin))",
                  gap: isEditor ? "8px" : "var(--cqmin)",
                }}
              >
                <span>{showHourly ? "Hourly Forecast" : "7-Day Forecast"}</span>
                {showHourly && (
                  <span className="font-normal flex-shrink-0" style={{ fontSize: "0.65em", opacity: 0.7 }}>
                    {precipLabel}
                  </span>
                )}
              </div>
              {showHourly
                ? hourlyRows.map((hour: any, i: number) => (
                    <div
                      key={hour.time}
                      className="flex items-center"
                      style={rowStyle(i === hourlyRows.length - 1)}
                    >
                      <span className="font-medium flex-shrink-0" style={{ width: "22%" }}>
                        {hour.hourLabel}
                      </span>
                      <span className="flex-shrink-0" style={{ width: "15%" }}>
                        {hour.temp}°
                      </span>
                      <span className="flex items-center overflow-hidden" style={{ flex: 1, gap: isEditor ? "6px" : "calc(0.8*var(--cqmin))", minWidth: 0 }}>
                        <WeatherIcon code={hour.code} size={rowIconSize} />
                        <span className="truncate" style={{ opacity: 0.8 }}>{hour.condition}</span>
                      </span>
                      <span
                        className="flex items-center justify-end flex-shrink-0"
                        style={{ gap: "0.25em", minWidth: "3.4em", opacity: hour.rainChance ? 1 : 0.6 }}
                      >
                        {hour.precipType === "snow" ? <Snowflake /> : <RainDrop />}
                        {hour.rainChance == null ? "–" : `${hour.rainChance}%`}
                      </span>
                    </div>
                  ))
                : weatherData.daily.map((day: any, i: number) => {
                    const dayOfMonth = new Date(day.date + "T12:00:00").getDate().toString().padStart(2, "0");
                    return (
                      <div
                        key={day.date}
                        className="flex items-center"
                        style={rowStyle(i === weatherData.daily.length - 1)}
                      >
                        <span className="font-medium flex-shrink-0" style={{ width: "30%" }}>
                          {day.dayName} {dayOfMonth}
                        </span>
                        <span className="flex-shrink-0" style={{ width: "25%" }}>
                          {day.high}°/{day.low}°
                        </span>
                        <span className="flex items-center overflow-hidden" style={{ flex: 1, gap: isEditor ? "6px" : "calc(0.8*var(--cqmin))", minWidth: 0 }}>
                          <WeatherIcon code={day.code} size={rowIconSize} />
                          <span className="truncate" style={{ opacity: 0.8 }}>{day.condition}</span>
                        </span>
                      </div>
                    );
                  })}
            </div>
          </>
        )}
      </div>

      {/* Footer */}
      {showFooter && <Footer previewMode={previewMode} />}
    </div>
  );
}
