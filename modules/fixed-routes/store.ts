import type { StopAnswer } from '@/lib/currentRouteIds';
import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import { StateStorage, PersistOptions } from 'zustand/middleware';

// Route info from gtfs-stops API (expanded format)
export interface RouteInfo {
  id: string;
  shortName: string;
  longName?: string;
  color?: string;
  textColor?: string;
  headsigns?: string[];
}

// Direction option for a stop (e.g., "Northbound", "All Directions")
export interface DirectionOption {
  stopId: string;
  label: string;
  isAllDirections: boolean;
  headsignFilter?: string;  // If set, filter arrivals to only show this headsign (e.g., "Jamaica", "Hempstead")
  directionGroup?: string;  // Which N/S/E/W group this headsign belongs to (e.g., "Northbound")
  groupHeadsigns?: string[]; // For group buttons: the headsignFilter values to bulk-select/deselect
  routeShortName?: string;   // Route short name, used to create per-route rename cards
}

// Service selection state for multi-select UI
export interface ServiceSelection {
  serviceId: string;
  organizationId?: string;          // Organization ID for the SKIDS API (stored so linked-stop services work)
  agencyName: string;
  routes?: RouteInfo[];
  savedRoutes?: Pick<RouteInfo, 'id' | 'shortName'>[];
  enabled: boolean;
  selectedStopId: string;           
  selectedHeadsignFilters?: string[];  // Filter arrivals by headsigns (multi-select, exact match)
  directionOptions: DirectionOption[];  // Available direction choices for this service
  enabledRouteIds?: string[];       // Which routes are enabled (undefined = all enabled)
  columnIndex?: 0 | 1;          
  headsignAliases?: Record<string, string>; 
}

interface FixedRouteSlideData {
  stopName: string;
  displayName?: string;
  showDisplayName?: boolean;
  showTitle?: boolean;
  titleHtml?: string;
  showTitleHtml?: boolean;
  subtitleText?: string;
  showSubtitle?: boolean;
  logoHeightOverride?: number;
  showTableColumnHeaders?: boolean;
  tableHeaderLeft?: string;
  tableHeaderRight?: string;
  description: string;
  backgroundColor: string;
  titleColor: string;
  tableColor: string;
  tableTextColor: string;
  bgImage: string;
  logoImage: string;
  selectedStop: any;
  // Other stops whose arrivals are combined with selectedStop on this screen (e.g. a bus
  // stop next to a rail station). Same shape as selectedStop.
  additionalStops?: any[];
  // Tag each arrival row with the stop it leaves from (only used with additionalStops)
  showStopNames?: boolean;
  // Optional on-screen names for those tags, keyed by stop id; blank = the agency's name
  stopLabels?: Record<string, string>;
  serviceSelections?: ServiceSelection[];
  dataError: boolean;
  outageMessage: string;
  skipOnError: boolean;
  scheduleData?: any;
  stopAnswers?: StopAnswer[];
  isLoading: boolean;
  titleTextSize?: number;
  subtitleTextSize?: number;
  contentTextSize?: number;
  columnMode?: boolean;
  columnLabels?: [string, string];
  showColumnHeaders?: boolean;
  columnHeaderBgColor?: string;
  columnHeaderTextColor?: string;
  columnHeaderTextSize?: number;
  columnDividerColor?: string;
  columnDividerWeight?: number;
  columnGap?: number;
  columnScheduleData?: { label: string; arrivals: any[] }[];
  columnServiceSelections?: [ServiceSelection[], ServiceSelection[]];
  minArrivalMinutes?: number;
}

interface SlideStore {
  slides: Record<string, FixedRouteSlideData>;
  setStopName: (slideId: string, name: string) => void;
  setDisplayName: (slideId: string, name: string) => void;
  setShowDisplayName: (slideId: string, show: boolean) => void;
  setShowTitle: (slideId: string, show: boolean) => void;
  setDescription: (slideId: string, description: string) => void;
  setBackgroundColor: (slideId: string, color: string) => void;
  setTitleColor: (slideId: string, color: string) => void;
  setTableColor: (slideId: string, color: string) => void;
  setTableTextColor: (slideId: string, color: string) => void;
  setBgImage: (slideId: string, bgImage: string) => void;
  setLogoImage: (slideId: string, bgImage: string) => void;
  setSelectedStop: (slideId: string, stop: any) => void;
  setAdditionalStops: (slideId: string, stops: any[]) => void;
  setShowStopNames: (slideId: string, show: boolean) => void;
  setStopLabels: (slideId: string, labels: Record<string, string>) => void;
  setServiceSelections: (slideId: string, selections: ServiceSelection[]) => void;
  setScheduleData: (slideId: string, scheduleData: any, stopAnswers?: StopAnswer[]) => void;
  setIsLoading: (slideId: string, isLoading: boolean) => void;
  setDataError: (slideId: string, error: boolean) => void;
  setOutageMessage: (slideId: string, message: string) => void;
  setSkipOnError: (slideId: string, skip: boolean) => void;
  setTitleTextSize: (slideId: string, size: number) => void;
  setSubtitleTextSize: (slideId: string, size: number) => void;
  setContentTextSize: (slideId: string, size: number) => void;
  setColumnMode: (slideId: string, enabled: boolean) => void;
  setColumnLabels: (slideId: string, labels: [string, string]) => void;
  setShowColumnHeaders: (slideId: string, show: boolean) => void;
  setColumnHeaderBgColor: (slideId: string, color: string) => void;
  setColumnHeaderTextColor: (slideId: string, color: string) => void;
  setColumnHeaderTextSize: (slideId: string, size: number) => void;
  setColumnDividerColor: (slideId: string, color: string) => void;
  setColumnDividerWeight: (slideId: string, weight: number) => void;
  setColumnGap: (slideId: string, gap: number) => void;
  setMinArrivalMinutes: (slideId: string, minutes: number) => void;
  setColumnScheduleData: (slideId: string, data: { label: string; arrivals: any[] }[]) => void;
  setColumnServiceSelections: (slideId: string, data: [ServiceSelection[], ServiceSelection[]] | undefined) => void;
  setTitleHtml: (slideId: string, html: string) => void;
  setShowTitleHtml: (slideId: string, show: boolean) => void;
  setSubtitleText: (slideId: string, text: string) => void;
  setShowSubtitle: (slideId: string, show: boolean) => void;
  setLogoHeightOverride: (slideId: string, height: number | undefined) => void;
  setShowTableColumnHeaders: (slideId: string, show: boolean) => void;
  setTableHeaderLeft: (slideId: string, label: string) => void;
  setTableHeaderRight: (slideId: string, label: string) => void;
}

export const useFixedRouteStore = create<SlideStore>()(
  persist<SlideStore>(
    (set, get) => ({
      slides: {},

      setStopName: (slideId, name) =>
        set((state) => ({
          slides: {
            ...state.slides,
            [slideId]: {
              ...(state.slides[slideId] || {}),
              stopName: name,
            },
          },
        })),

      setDisplayName: (slideId, name) =>
        set((state) => ({
          slides: {
            ...state.slides,
            [slideId]: {
              ...(state.slides[slideId] || {}),
              displayName: name,
            },
          },
        })),

      setShowDisplayName: (slideId, show) =>
        set((state) => ({
          slides: { ...state.slides, [slideId]: { ...(state.slides[slideId] || {}), showDisplayName: show } },
        })),

      setShowTitle: (slideId, show) =>
        set((state) => ({
          slides: {
            ...state.slides,
            [slideId]: {
              ...(state.slides[slideId] || {}),
              showTitle: show,
            },
          },
        })),

      setDescription: (slideId, description) =>
        set((state) => ({
          slides: {
            ...state.slides,
            [slideId]: { ...(state.slides[slideId] || {}), description },
          },
        })),

      setBackgroundColor: (slideId, color) =>
        set((state) => ({
          slides: {
            ...state.slides,
            [slideId]: { ...(state.slides[slideId] || {}), backgroundColor: color },
          },
        })),

      setTitleColor: (slideId, color) =>
        set((state) => ({
          slides: {
            ...state.slides,
            [slideId]: { ...(state.slides[slideId] || {}), titleColor: color },
          },
        })),

      setTableColor: (slideId, color) =>
        set((state) => ({
          slides: {
            ...state.slides,
            [slideId]: { ...(state.slides[slideId] || {}), tableColor: color },
          },
        })),

      setTableTextColor: (slideId, color) =>
        set((state) => ({
          slides: {
            ...state.slides,
            [slideId]: { ...(state.slides[slideId] || {}), tableTextColor: color },
          },
        })),

      setBgImage: (slideId, image) =>
        set((state) => ({
          slides: {
            ...state.slides,
            [slideId]: {
              ...(state.slides[slideId] || {}),
              bgImage: image
            },
          },
        })),

        setLogoImage: (slideId, image) =>
          set((state) => ({
            slides: {
              ...state.slides,
              [slideId]: {
                ...(state.slides[slideId] || {}),
                logoImage: image
              },
            },
          })),

      setSelectedStop: (slideId, stop) =>
        set((state) => ({
          slides: {
            ...state.slides,
            [slideId]: { ...(state.slides[slideId] || {}), selectedStop: stop },
          },
        })),

      setAdditionalStops: (slideId, stops) =>
        set((state) => ({
          slides: {
            ...state.slides,
            [slideId]: { ...(state.slides[slideId] || {}), additionalStops: stops },
          },
        })),

      setShowStopNames: (slideId, show) =>
        set((state) => ({
          slides: { ...state.slides, [slideId]: { ...(state.slides[slideId] || {}), showStopNames: show } },
        })),

      setStopLabels: (slideId, labels) =>
        set((state) => ({
          slides: { ...state.slides, [slideId]: { ...(state.slides[slideId] || {}), stopLabels: labels } },
        })),

      setServiceSelections: (slideId, selections) =>
        set((state) => ({
          slides: {
            ...state.slides,
            [slideId]: { ...(state.slides[slideId] || {}), serviceSelections: selections },
          },
        })),

      setScheduleData: (slideId, scheduleData, stopAnswers) =>
        set((state) => ({
          slides: {
            ...state.slides,
            [slideId]: { ...state.slides[slideId], scheduleData, ...(stopAnswers && { stopAnswers }) },
          },
        })),

      setIsLoading: (slideId, isLoading) =>
        set((state) => ({
          slides: {
            ...state.slides,
            [slideId]: { ...(state.slides[slideId] || {}), isLoading },
          },
        })),

      setDataError: (slideId, error) =>
        set((state) => ({
          slides: {
            ...state.slides,
            [slideId]: { ...(state.slides[slideId] || {}), dataError: error },
          },
        })),

      setOutageMessage: (slideId, message) =>
        set((state) => ({
          slides: {
            ...state.slides,
            [slideId]: { ...(state.slides[slideId] || {}), outageMessage: message },
          },
        })),

      setSkipOnError: (slideId, skip) =>
        set((state) => ({
          slides: {
            ...state.slides,
            [slideId]: { ...(state.slides[slideId] || {}), skipOnError: skip },
          },
        })),

      setTitleTextSize: (slideId, size) =>
        set((state) => ({
          slides: {
            ...state.slides,
            [slideId]: { ...(state.slides[slideId] || {}), titleTextSize: size },
          },
        })),

      setSubtitleTextSize: (slideId, size) =>
        set((state) => ({
          slides: {
            ...state.slides,
            [slideId]: { ...(state.slides[slideId] || {}), subtitleTextSize: size },
          },
        })),

      setContentTextSize: (slideId, size) =>
        set((state) => ({
          slides: {
            ...state.slides,
            [slideId]: { ...(state.slides[slideId] || {}), contentTextSize: size },
          },
        })),

      setColumnMode: (slideId, enabled) =>
        set((state) => ({
          slides: {
            ...state.slides,
            [slideId]: { ...(state.slides[slideId] || {}), columnMode: enabled },
          },
        })),

      setColumnLabels: (slideId, labels) =>
        set((state) => ({
          slides: {
            ...state.slides,
            [slideId]: { ...(state.slides[slideId] || {}), columnLabels: labels },
          },
        })),

      setShowColumnHeaders: (slideId, show) =>
        set((state) => ({
          slides: { ...state.slides, [slideId]: { ...(state.slides[slideId] || {}), showColumnHeaders: show } },
        })),

      setColumnHeaderBgColor: (slideId, color) =>
        set((state) => ({
          slides: { ...state.slides, [slideId]: { ...(state.slides[slideId] || {}), columnHeaderBgColor: color } },
        })),

      setColumnHeaderTextColor: (slideId, color) =>
        set((state) => ({
          slides: { ...state.slides, [slideId]: { ...(state.slides[slideId] || {}), columnHeaderTextColor: color } },
        })),

      setColumnHeaderTextSize: (slideId, size) =>
        set((state) => ({
          slides: { ...state.slides, [slideId]: { ...(state.slides[slideId] || {}), columnHeaderTextSize: size } },
        })),

      setColumnDividerColor: (slideId, color) =>
        set((state) => ({
          slides: { ...state.slides, [slideId]: { ...(state.slides[slideId] || {}), columnDividerColor: color } },
        })),

      setColumnDividerWeight: (slideId, weight) =>
        set((state) => ({
          slides: { ...state.slides, [slideId]: { ...(state.slides[slideId] || {}), columnDividerWeight: weight } },
        })),

      setColumnGap: (slideId, gap) =>
        set((state) => ({
          slides: { ...state.slides, [slideId]: { ...(state.slides[slideId] || {}), columnGap: gap } },
        })),

      setMinArrivalMinutes: (slideId, minutes) =>
        set((state) => ({
          slides: { ...state.slides, [slideId]: { ...(state.slides[slideId] || {}), minArrivalMinutes: minutes } },
        })),

      setColumnScheduleData: (slideId, data) =>
        set((state) => ({
          slides: {
            ...state.slides,
            [slideId]: { ...(state.slides[slideId] || {}), columnScheduleData: data },
          },
        })),

      setColumnServiceSelections: (slideId, data) =>
        set((state) => ({
          slides: {
            ...state.slides,
            [slideId]: { ...(state.slides[slideId] || {}), columnServiceSelections: data },
          },
        })),

      setTitleHtml: (slideId, html) =>
        set((state) => ({
          slides: { ...state.slides, [slideId]: { ...(state.slides[slideId] || {}), titleHtml: html } },
        })),

      setShowTitleHtml: (slideId, show) =>
        set((state) => ({
          slides: { ...state.slides, [slideId]: { ...(state.slides[slideId] || {}), showTitleHtml: show } },
        })),

      setSubtitleText: (slideId, text) =>
        set((state) => ({
          slides: { ...state.slides, [slideId]: { ...(state.slides[slideId] || {}), subtitleText: text } },
        })),

      setShowSubtitle: (slideId, show) =>
        set((state) => ({
          slides: { ...state.slides, [slideId]: { ...(state.slides[slideId] || {}), showSubtitle: show } },
        })),

      setLogoHeightOverride: (slideId, height) =>
        set((state) => ({
          slides: { ...state.slides, [slideId]: { ...(state.slides[slideId] || {}), logoHeightOverride: height } },
        })),

      setShowTableColumnHeaders: (slideId, show) =>
        set((state) => ({
          slides: { ...state.slides, [slideId]: { ...(state.slides[slideId] || {}), showTableColumnHeaders: show } },
        })),

      setTableHeaderLeft: (slideId, label) =>
        set((state) => ({
          slides: { ...state.slides, [slideId]: { ...(state.slides[slideId] || {}), tableHeaderLeft: label } },
        })),

      setTableHeaderRight: (slideId, label) =>
        set((state) => ({
          slides: { ...state.slides, [slideId]: { ...(state.slides[slideId] || {}), tableHeaderRight: label } },
        })),
    }),
    {
      name: 'fixed-route-storage',
      partialize: (state) => ({
        ...state,
        slides: Object.fromEntries(
          Object.entries(state.slides).map(([id, slide]) => {
            const { scheduleData, stopAnswers, isLoading, dataError, ...rest } = slide as any;
            return [id, rest];
          })
        ),
      }),
    }
  )
);
