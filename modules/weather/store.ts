import { create } from 'zustand';
import { persist } from 'zustand/middleware';

interface WeatherCurrent {
  temp: number;
  condition: string;
  code: number;
  humidity: number;
  windSpeed: number;
  date: string;
}

interface WeatherDaily {
  date: string;
  dayName: string;
  high: number;
  low: number;
  condition: string;
  code: number;
}

interface WeatherHourly {
  time: string;
  hourLabel: string;
  temp: number;
  condition: string;
  code: number;
  rainChance: number | null;
  precipType?: 'rain' | 'snow';
}

interface WeatherData {
  current: WeatherCurrent;
  daily: WeatherDaily[];
  hourly?: WeatherHourly[];
}

export type WeatherForecastMode = 'daily' | 'hourly';

interface WeatherSlideData {
  title: string;
  showTitle?: boolean;
  backgroundColor: string;
  contentBackgroundColor: string;
  bgImage: string;
  titleColor: string;
  textColor: string;
  logoImage: string;
  weatherData: WeatherData | null;
  dataError: boolean;
  titleTextSize?: number;
  contentTextSize?: number;
  forecastMode?: WeatherForecastMode;
}

interface WeatherStore {
  slides: Record<string, WeatherSlideData>;
  setTitle: (slideId: string, title: string) => void;
  setShowTitle: (slideId: string, show: boolean) => void;
  setBackgroundColor: (slideId: string, color: string) => void;
  setContentBackgroundColor: (slideId: string, color: string) => void;
  setBgImage: (slideId: string, bgImage: string) => void;
  setTitleColor: (slideId: string, color: string) => void;
  setTextColor: (slideId: string, color: string) => void;
  setLogoImage: (slideId: string, logoImage: string) => void;
  setWeatherData: (slideId: string, data: WeatherData | null) => void;
  setDataError: (slideId: string, error: boolean) => void;
  setTitleTextSize: (slideId: string, size: number) => void;
  setContentTextSize: (slideId: string, size: number) => void;
  setForecastMode: (slideId: string, mode: WeatherForecastMode) => void;
}

export const useWeatherStore = create<WeatherStore>()(
  persist(
    (set) => ({
      slides: {},

      setTitle: (slideId, title) =>
        set((state) => ({
          slides: {
            ...state.slides,
            [slideId]: { ...(state.slides[slideId] || {}), title },
          },
        })),

      setShowTitle: (slideId, show) =>
        set((state) => ({
          slides: {
            ...state.slides,
            [slideId]: { ...(state.slides[slideId] || {}), showTitle: show },
          },
        })),

      setBackgroundColor: (slideId, color) =>
        set((state) => ({
          slides: {
            ...state.slides,
            [slideId]: { ...(state.slides[slideId] || {}), backgroundColor: color },
          },
        })),

      setContentBackgroundColor: (slideId, color) =>
        set((state) => ({
          slides: {
            ...state.slides,
            [slideId]: { ...(state.slides[slideId] || {}), contentBackgroundColor: color },
          },
        })),

      setBgImage: (slideId, bgImage) =>
        set((state) => ({
          slides: {
            ...state.slides,
            [slideId]: { ...(state.slides[slideId] || {}), bgImage },
          },
        })),

      setTitleColor: (slideId, color) =>
        set((state) => ({
          slides: {
            ...state.slides,
            [slideId]: { ...(state.slides[slideId] || {}), titleColor: color },
          },
        })),

      setTextColor: (slideId, color) =>
        set((state) => ({
          slides: {
            ...state.slides,
            [slideId]: { ...(state.slides[slideId] || {}), textColor: color },
          },
        })),

      setLogoImage: (slideId, logoImage) =>
        set((state) => ({
          slides: {
            ...state.slides,
            [slideId]: { ...(state.slides[slideId] || {}), logoImage },
          },
        })),

      setWeatherData: (slideId, data) =>
        set((state) => ({
          slides: {
            ...state.slides,
            [slideId]: { ...(state.slides[slideId] || {}), weatherData: data },
          },
        })),

      setDataError: (slideId, error) =>
        set((state) => ({
          slides: {
            ...state.slides,
            [slideId]: { ...(state.slides[slideId] || {}), dataError: error },
          },
        })),

      setTitleTextSize: (slideId, size) =>
        set((state) => ({
          slides: {
            ...state.slides,
            [slideId]: { ...(state.slides[slideId] || {}), titleTextSize: size },
          },
        })),

      setContentTextSize: (slideId, size) =>
        set((state) => ({
          slides: {
            ...state.slides,
            [slideId]: { ...(state.slides[slideId] || {}), contentTextSize: size },
          },
        })),

      setForecastMode: (slideId, mode) =>
        set((state) => ({
          slides: {
            ...state.slides,
            [slideId]: { ...(state.slides[slideId] || {}), forecastMode: mode },
          },
        })),
    }),
    {
      name: 'weather-store',
    }
  )
);
