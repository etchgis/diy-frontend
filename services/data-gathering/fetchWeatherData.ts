import { useGeneralStore } from "@/stores/general";
import { useWeatherStore } from "@/modules/weather/store";

function getWeatherCondition(code: number): string {
  if (code === 0) return "Clear";
  if (code <= 3) return "Partly Cloudy";
  if (code <= 48) return "Foggy";
  if (code <= 57) return "Drizzle";
  if (code <= 67) return "Rain";
  if (code <= 77) return "Snow";
  if (code <= 82) return "Showers";
  if (code <= 86) return "Snow Showers";
  if (code <= 99) return "Thunderstorm";
  return "Unknown";
}

function getWeatherIcon(code: number): string {
  if (code === 0) return "\u2600\uFE0F"; // sun
  if (code <= 3) return "\u26C5"; // partly cloudy
  if (code <= 48) return "\uD83C\uDF2B\uFE0F"; // fog
  if (code <= 57) return "\uD83C\uDF26\uFE0F"; // drizzle
  if (code <= 67) return "\uD83C\uDF27\uFE0F"; // rain
  if (code <= 77) return "\uD83C\uDF28\uFE0F"; // snow
  if (code <= 82) return "\uD83C\uDF26\uFE0F"; // showers
  if (code <= 86) return "\uD83C\uDF28\uFE0F"; // snow showers
  if (code <= 99) return "\u26C8\uFE0F"; // thunderstorm
  return "\u2601\uFE0F"; // cloud
}

function getDayName(dateStr: string): string {
  const date = new Date(dateStr + "T12:00:00");
  const today = new Date();
  today.setHours(12, 0, 0, 0);

  const diffDays = Math.round(
    (date.getTime() - today.getTime()) / (1000 * 60 * 60 * 24)
  );

  if (diffDays === 0) return "Today";
  if (diffDays === 1) return "Tomorrow";

  return date.toLocaleDateString("en-US", { weekday: "short" });
}

function getHourLabel(timeStr: string): string {
  const hour = parseInt(timeStr.slice(11, 13), 10);
  if (Number.isNaN(hour)) return "";
  const hour12 = hour % 12 === 0 ? 12 : hour % 12;
  return `${hour12} ${hour < 12 ? "AM" : "PM"}`;
}

function getPrecipType(code: number, tempF: number): "rain" | "snow" {
  const isSnow = (code >= 71 && code <= 77) || code === 85 || code === 86;
  if (isSnow) return "snow";
  const isRain = (code >= 51 && code <= 67) || (code >= 80 && code <= 82) || code >= 95;
  if (isRain) return "rain";
  return tempF <= 32 ? "snow" : "rain";
}

export async function fetchWeatherData(slideId: string) {
  const coordinates = useGeneralStore.getState().coordinates;
  const hasExistingData = !!useWeatherStore.getState().slides[slideId]?.weatherData;
  if (!coordinates) {
    console.error("[WEATHER] No coordinates available");
    if (!hasExistingData) useWeatherStore.getState().setDataError(slideId, true);
    return;
  }

  const { lat, lng } = coordinates;

  try {
    const url = `/api/weather?lat=${lat}&lng=${lng}`;

    const response = await fetch(url);
    if (!response.ok) throw new Error(`Weather API error: ${response.status}`);

    const data = await response.json();

    const current = {
      temp: Math.round(data.current.temperature_2m),
      condition: getWeatherCondition(data.current.weather_code),
      code: data.current.weather_code,
      icon: getWeatherIcon(data.current.weather_code),
      humidity: data.current.relative_humidity_2m,
      windSpeed: Math.round(data.current.wind_speed_10m),
      date: new Date().toLocaleDateString("en-US", {
        weekday: "long",
        year: "numeric",
        month: "long",
        day: "numeric",
      }),
    };

    const daily = data.daily.time.map((dateStr: string, i: number) => ({
      date: dateStr,
      dayName: getDayName(dateStr),
      high: Math.round(data.daily.temperature_2m_max[i]),
      low: Math.round(data.daily.temperature_2m_min[i]),
      condition: getWeatherCondition(data.daily.weather_code[i]),
      code: data.daily.weather_code[i],
      icon: getWeatherIcon(data.daily.weather_code[i]),
    }));

    const hourlyTimes: string[] = data.hourly?.time ?? [];
    const hourly = hourlyTimes.map((timeStr: string, i: number) => {
      const code = data.hourly.weather_code?.[i] ?? 0;
      const rain = data.hourly.precipitation_probability?.[i];
      const temp = data.hourly.temperature_2m?.[i] ?? 0;
      return {
        time: timeStr,
        hourLabel: i === 0 ? "Now" : getHourLabel(timeStr),
        temp: Math.round(temp),
        condition: getWeatherCondition(code),
        code,
        // Chance of any precipitation; null when the model has no probability for that hour
        rainChance: typeof rain === "number" ? Math.round(rain) : null,
        precipType: getPrecipType(code, temp),
      };
    });

    useWeatherStore.getState().setWeatherData(slideId, { current, daily, hourly });
    useWeatherStore.getState().setDataError(slideId, false);

    console.log("[WEATHER] Data fetched successfully for slide:", slideId);
  } catch (error) {
    console.error("[WEATHER] Failed to fetch weather data:", error);
    if (!hasExistingData) useWeatherStore.getState().setDataError(slideId, true);
  }
}
