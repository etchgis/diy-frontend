'use client'
import { Button } from "@/components/ui/button"
import { MissingImagesNotice } from "@/components/missing-images-notice";
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { ChevronRight, Upload, Settings, Edit } from "lucide-react"
import QRSlide from "@/modules/qr/editor"
import TransitDestinationSlide from "@/modules/transit-destinations/editor"
import { useEffect, useRef, useState } from "react"
import { v4 as uuidv4 } from "uuid";
import QRSlidePreview from "@/modules/qr/preview"
import TransitDestinationPreview from "@/modules/transit-destinations/preview"
import StopArrivalsSlide from "@/modules/fixed-routes/editor"
import FixedRoutePreview from "@/modules/fixed-routes/preview"
import TransitRoutesPreview from "@/modules/transit-routes/preview"
import TransitRoutesSlide from "@/modules/transit-routes/editor"
import RouteTimesSlide from "@/modules/route-times/editor"
import RouteTimesPreview from "@/modules/route-times/preview"
import { useRouter } from 'next/navigation';
import Template1Slide from "@/modules/template-1/editor"
import Template1Preview from "@/modules/template-1/preview"
import Template2Slide from "@/modules/template-2/editor"
import Template2Preview from "@/modules/template-2/preview"
import Template3Slide from "@/modules/template-3/editor"
import Template3Preview from "@/modules/template-3/preview"
import ImageOnlySlide from "@/modules/image-only/editor"
import ImageOnlyPreview from "@/modules/image-only/preview"
import WebEmbedEditor from "@/modules/web-embed/editor"
import WebEmbedPreview from "@/modules/web-embed/preview"
import WeatherSlide from "@/modules/weather/editor"
import WeatherPreview from "@/modules/weather/preview"
import CitibikeSlide from "@/modules/citibike/editor"
import CitibikePreview from "@/modules/citibike/preview"
import TrafficCorridorSlide from "@/modules/traffic-corridor/editor"
import TrafficCorridorPreview from "@/modules/traffic-corridor/preview"
import TrafficCongestionSlide from "@/modules/traffic-congestion/editor"
import TrafficCongestionPreview from "@/modules/traffic-congestion/preview"
import EditFooter from "@/components/shared-components-editors/edit-footer"
import { useGeneralStore } from "@/stores/general"
import { useFooterStore } from "@/stores/footer"
import { getOrgConfig, getOrgConfigByDiyShortcode, getAllOrgSlideIds } from "@/lib/orgConfig"
import WatchPartyCountdownPreview from "@/modules/org-ferryhawks/watch-party-countdown/preview"
import FerryScheduleOrgPreview from "@/modules/org-ferryhawks/ferry-schedule/preview"
import SIRSchedulePreview from "@/modules/org-ferryhawks/sir-schedule/preview"
import { Lock, EyeOff } from "lucide-react"
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faCheckCircle, faTimesCircle, faGear } from '@fortawesome/free-solid-svg-icons';
import bcrypt from "bcryptjs";

import {
  DndContext,
  closestCenter,
  PointerSensor,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import {
  arrayMove,
  SortableContext,
  verticalListSortingStrategy,
  useSortable,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { SortableSlide } from "@/components/sortable-slide"
import SlideSettingsModal from "@/components/slide-settings-modal"
import { SetupSlides } from "@/services/setup"
import { buildPublishPayload, sendPublishPayload } from "@/services/publish"
import { changePublishPassword, checkPublishPassword, rememberPublishedPassword } from "@/services/publishPassword"
import { computePublishDiff, hasAnyChanges, savePublishedScreens, formatScreenType, type PublishDiff } from "@/services/publishDiff"
import { useTransitDestinationsStore } from "@/modules/transit-destinations/store"
import { getDestinationData } from "@/services/data-gathering/getDestinationData"
import { useQRStore } from "@/modules/qr/store"
import { useTemplate1Store } from "@/modules/template-1/store"
import { useTemplate2Store } from "@/modules/template-2/store"
import { useTemplate3Store } from "@/modules/template-3/store"
import { useImageOnlyStore } from "@/modules/image-only/store"
import { useWeatherStore } from "@/modules/weather/store"
import { useCitibikeStore } from "@/modules/citibike/store"
import { useRouteTimesStore } from "@/modules/route-times/store"
import { useTrafficCorridorStore } from "@/modules/traffic-corridor/store"
import { useTrafficCongestionStore } from "@/modules/traffic-congestion/store"
import { useFixedRouteStore } from "@/modules/fixed-routes/store"
import { useTransitRouteStore } from "@/modules/transit-routes/store"
import { useWebEmbedStore } from "@/modules/web-embed/store"
import { applyFontSizeToAllSlides } from "@/services/applyThemeToSlides"
import { ResolutionFrame } from "@/components/resolution-frame"


interface Slide {
  id: string;
  type: string;
}

function renderOrgSlidePreview(slide: any, showFooter?: boolean) {
  switch (slide.type) {
    case 'ferryhawks-watch-party-countdown':
      return <WatchPartyCountdownPreview config={slide} showFooter={showFooter} />;
    case 'ferryhawks-ferry-schedule':
      return <FerryScheduleOrgPreview config={slide} isEditor={true} showFooter={showFooter} />;
    case 'ferryhawks-sir-schedule':
      return <SIRSchedulePreview config={slide} isEditor={true} showFooter={showFooter} />;
    default:
      return <div className="w-full h-full bg-gray-200 flex items-center justify-center text-xs text-gray-500">{slide.type}</div>;
  }
}

function SortableOrgSlide({ slide, activeSlideId, setActiveSlideId }: { slide: any; activeSlideId: string; setActiveSlideId: (id: string) => void }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: slide.id });
  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.5 : 1,
  };

  const [showSettings, setShowSettings] = useState(false);
  const orgSlideOverrides = useGeneralStore((state) => state.orgSlideOverrides ?? {});
  const setOrgSlideOverride = useGeneralStore((state) => state.setOrgSlideOverride);
  const rotationInterval = useGeneralStore((state) => state.rotationInterval || 20);

  const override = orgSlideOverrides[slide.id] ?? {};
  const isHidden = override.hidden ?? false;
  const hasActiveSchedule = override.schedule?.enabled;
  const slideForModal = { label: override.label ?? '', duration: override.duration, hidden: isHidden, schedule: override.schedule, showFooter: override.showFooter ?? true };

  return (
    <>
      <div
        ref={setNodeRef}
        style={style}
        {...attributes}
        {...listeners}
        onClick={() => setActiveSlideId(slide.id)}
        className={`cursor-pointer rounded border bg-white p-1 relative ${slide.id === activeSlideId ? "ring-2 ring-blue-500" : ""} ${isHidden ? 'opacity-40' : ''}`}
      >
        <div className="w-full aspect-video overflow-hidden relative bg-gray-100 rounded">
          <div className="absolute inset-0">
            <ResolutionFrame logicalW={1920} logicalH={1080} background="transparent">
              {renderOrgSlidePreview(slide)}
            </ResolutionFrame>
          </div>
          {isHidden && (
            <div className="absolute inset-0 flex items-center justify-center bg-black/20 rounded">
              <EyeOff className="w-5 h-5 text-white drop-shadow" />
            </div>
          )}
        </div>

        {/* Settings button */}
        <button
          className="absolute top-1.5 right-1.5 z-10 p-0.5 rounded bg-white/80 hover:bg-white text-gray-500 hover:text-gray-800 shadow-sm"
          onClick={(e) => { e.stopPropagation(); setShowSettings(true); }}
          title="Screen settings"
        >
          <Settings className="w-3.5 h-3.5" />
          {hasActiveSchedule && (
            <span className="absolute -top-0.5 -right-0.5 w-2 h-2 bg-blue-500 rounded-full" />
          )}
        </button>

        <div className="mt-1 flex items-center gap-1 px-0.5">
          <Lock className="w-3 h-3 text-gray-400 shrink-0" />
          <span className="text-xs text-gray-400 truncate">{override.label || 'custom'}</span>
        </div>
      </div>
      {showSettings && (
        <SlideSettingsModal
          slide={slideForModal}
          globalDuration={rotationInterval}
          onSaveLabel={(label) => setOrgSlideOverride(slide.id, { label: label || undefined })}
          onSaveDuration={(duration) => setOrgSlideOverride(slide.id, { duration })}
          onSaveVisibility={(hidden) => setOrgSlideOverride(slide.id, { hidden })}
          onSaveSchedule={(schedule) => setOrgSlideOverride(slide.id, { schedule: schedule ?? undefined })}
          onSaveFooter={(showFooter) => setOrgSlideOverride(slide.id, { showFooter })}
          onDuplicate={() => {}}
          onDelete={() => {}}
          onClose={() => setShowSettings(false)}
          hideActions
        />
      )}
    </>
  );
}

function OrgSlideViewer({ slide, onPreview, onPublish }: { slide: any; onPreview: () => void; onPublish: () => void }) {
  const [showSettings, setShowSettings] = useState(false);
  const orgSlideOverrides = useGeneralStore((state) => state.orgSlideOverrides ?? {});
  const setOrgSlideOverride = useGeneralStore((state) => state.setOrgSlideOverride);
  const rotationInterval = useGeneralStore((state) => state.rotationInterval || 20);

  const override = orgSlideOverrides[slide.id] ?? {};
  const isHidden = override.hidden ?? false;
  const orgShowFooter = override.showFooter ?? true;
  const slideForModal = { label: override.label ?? '', duration: override.duration, hidden: isHidden, schedule: override.schedule, showFooter: orgShowFooter };

  return (
    <div className="flex-1 flex flex-col min-h-0 overflow-hidden p-6 overflow-y-auto">
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-2 text-sm text-gray-500">
          <Lock className="w-4 h-4 text-gray-400" />
          Custom Screen — Read Only
          {isHidden && <span className="text-xs bg-orange-100 text-orange-600 px-2 py-0.5 rounded font-medium">Hidden</span>}
          {override.duration && <span className="text-xs bg-gray-100 text-gray-500 px-2 py-0.5 rounded">{override.duration}s</span>}
        </div>
        <button
          className="flex items-center gap-1.5 text-xs text-gray-500 hover:text-gray-700 border border-gray-200 rounded px-2 py-1 hover:bg-gray-50"
          onClick={() => setShowSettings(true)}
        >
          <Settings className="w-3.5 h-3.5" />
          Settings
        </button>
      </div>
      <div className="h-[550px] rounded-lg border border-[#e2e8f0] overflow-hidden">
        <ResolutionFrame logicalW={1920} logicalH={1080} background="transparent">
          {renderOrgSlidePreview(slide, orgShowFooter)}
        </ResolutionFrame>
      </div>
      <div className="flex gap-3 mt-4">
        <Button className="bg-[#face00] hover:bg-[#face00]/90 text-black font-medium" onClick={onPreview}>Preview Screens</Button>
        <Button className="bg-[#face00] hover:bg-[#face00]/90 text-black font-medium" onClick={onPublish}>Publish Screens</Button>
      </div>
      <p className="text-xs text-gray-400 mt-3">
        Standalone URL: append <span className="font-mono bg-gray-100 px-1 rounded">?only={slide.type}</span> to your published link to display only this screen
      </p>
      {showSettings && (
        <SlideSettingsModal
          slide={slideForModal}
          globalDuration={rotationInterval}
          onSaveLabel={(label) => setOrgSlideOverride(slide.id, { label: label || undefined })}
          onSaveDuration={(duration) => setOrgSlideOverride(slide.id, { duration })}
          onSaveVisibility={(hidden) => setOrgSlideOverride(slide.id, { hidden })}
          onSaveSchedule={(schedule) => setOrgSlideOverride(slide.id, { schedule: schedule ?? undefined })}
          onSaveFooter={(showFooter) => setOrgSlideOverride(slide.id, { showFooter })}
          onDuplicate={() => {}}
          onDelete={() => {}}
          onClose={() => setShowSettings(false)}
          hideActions
        />
      )}
    </div>
  );
}

export default function EditorPage() {
  const [activeSlideId, setActiveSlideId] = useState('');
  const [activeSlide, setActiveSlide]: any = useState('');
  const [showModal, setShowModal] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [modalSlideIndex, setModalSlideIndex] = useState(0);
  const [isEditingFooter, setIsEditingFooter] = useState(false);

  const [publishing, setPublishing] = useState(false);
  const [publishStatus, setPublishStatus] = useState<'success' | 'error' | null>(null);
  const [publishMessage, setPublishMessage] = useState('');
  const [publishUrl, setPublishUrl] = useState('');

  const [pendingPublishPayload, setPendingPublishPayload] = useState<any>(null);
  const [currentDiff, setCurrentDiff] = useState<PublishDiff | null>(null);

  const [editorSettingsSlideId, setEditorSettingsSlideId] = useState<string | null>(null);

  const [showPasswordModal, setShowPasswordModal] = useState(false);
  const [passwordInput, setPasswordInput] = useState("");
  const [isSettingPassword, setIsSettingPassword] = useState(false);
  const [isChangingFromTemp, setIsChangingFromTemp] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [checkingPassword, setCheckingPassword] = useState(false);
  // The temporary password that was accepted, needed again to replace it.
  const acceptedTempPassword = useRef("");

  const template = useGeneralStore((state) => state.template || '');
  const setTemplate = useGeneralStore((state) => state.setTemplate);

  const slides: any = useGeneralStore((state) => state.slides || []);
  const setSlides = useGeneralStore((state) => state.setSlides);
  const storedCurrentOrgId = useGeneralStore((state) => state.currentOrgId);
  const persistedShortcode = useGeneralStore((state) => state.shortcode || '');
  // Derive currentOrgId synchronously so the first mergedOrder computation has the right context.
  // storedCurrentOrgId is set by SetupSlides (after Edit); on a plain reload it's undefined
  // because it's not persisted, so we fall back to looking up by the persisted shortcode.
  const currentOrgId = storedCurrentOrgId ?? getOrgConfigByDiyShortcode(persistedShortcode)?.orgId;
  const orgConfig = currentOrgId ? getOrgConfig(currentOrgId) : null;
  const orgCustomSlides = (orgConfig?.customSlides ?? []).filter((s: any) => !s.hidden);

  // Seed from persisted customSlideOrder so the user's drag order survives page reloads.
  // The mergedOrder effect below will preserve this order and only append truly new slide IDs.
  const [mergedOrder, setMergedOrder] = useState<string[]>(() =>
    useGeneralStore.getState().customSlideOrder ?? []
  );

  // Keep store's currentOrgId populated (publish.ts reads it directly from the store).
  useEffect(() => {
    if (persistedShortcode && !storedCurrentOrgId) {
      const orgCfg = getOrgConfigByDiyShortcode(persistedShortcode);
      if (orgCfg) {
        useGeneralStore.getState().setCurrentOrgId(orgCfg.orgId);
      }
    }
  }, [persistedShortcode, storedCurrentOrgId]);

  const toggleSlideHidden = useGeneralStore((state) => state.toggleSlideHidden);
  const setSchedule = useGeneralStore((state) => state.setSchedule);
  const setSlideLabel = useGeneralStore((state) => state.setSlideLabel);
  const setSlideDuration = useGeneralStore((state) => state.setSlideDuration);

  const url = useGeneralStore((state) => state.url || '');
  const setUrl = useGeneralStore((state) => state.setUrl);

  const rotationInterval = useGeneralStore((state) => state.rotationInterval || 0);
  const setRotationInterval = useGeneralStore((state) => state.setRotationInterval);

  const resolution = useGeneralStore((state) => state.resolution || '1920x1080');
  const setResolution = useGeneralStore((state) => state.setResolution);
  const logoBaseHeight = useGeneralStore((state) => state.logoBaseHeight);
  const setLogoBaseHeight = useGeneralStore((state) => state.setLogoBaseHeight);
  const footerBaseHeight = useFooterStore((state) => state.footerBaseHeight);
  const setFooterBaseHeight = useFooterStore((state) => state.setFooterBaseHeight);

  const publishPassword = useGeneralStore((state) => state.publishPassword || '');
  const setPublishPassword = useGeneralStore((state) => state.setPublishPassword);
  const isTempPassword = useGeneralStore((state) => state.isTempPassword ?? false);
  const passwordOnServer = useGeneralStore((state) => state.passwordOnServer ?? false);
  const hasPassword = passwordOnServer || !!publishPassword;
  const setIsTempPassword = useGeneralStore((state) => state.setIsTempPassword);

  const defaultBackgroundColor = useGeneralStore((state) => state.defaultBackgroundColor || '#192F51');
  const setDefaultBackgroundColor = useGeneralStore((state) => state.setDefaultBackgroundColor);
  const defaultTitleColor = useGeneralStore((state) => state.defaultTitleColor || '#FFFFFF');
  const setDefaultTitleColor = useGeneralStore((state) => state.setDefaultTitleColor);
  const defaultTextColor = useGeneralStore((state) => state.defaultTextColor || '#FFFFFF');
  const setDefaultTextColor = useGeneralStore((state) => state.setDefaultTextColor);
  const defaultFontFamily = useGeneralStore((state) => state.defaultFontFamily || 'System Default');
  const setDefaultFontFamily = useGeneralStore((state) => state.setDefaultFontFamily);

  // Theme state
  const theme = useGeneralStore((state) => state.theme);
  const setThemePrimaryBackground = useGeneralStore((state) => state.setThemePrimaryBackground);
  const setThemeSecondaryAccent = useGeneralStore((state) => state.setThemeSecondaryAccent);
  const setThemeTitleText = useGeneralStore((state) => state.setThemeTitleText);
  const setThemeBodyText = useGeneralStore((state) => state.setThemeBodyText);

  const [tempRotationInterval, setTempRotationInterval] = useState(rotationInterval);
  const [tempLogoBaseHeight, setTempLogoBaseHeight] = useState(logoBaseHeight);
  const [tempFooterBaseHeight, setTempFooterBaseHeight] = useState(footerBaseHeight);
  const [tempDefaultBackgroundColor, setTempDefaultBackgroundColor] = useState(defaultBackgroundColor);
  const [tempDefaultTitleColor, setTempDefaultTitleColor] = useState(defaultTitleColor);
  const [tempDefaultTextColor, setTempDefaultTextColor] = useState(defaultTextColor);
  const [tempDefaultFontFamily, setTempDefaultFontFamily] = useState(defaultFontFamily);

  // Font size defaults
  const defaultTitleTextSize = useGeneralStore((state) => state.defaultTitleTextSize || 5);
  const setDefaultTitleTextSize = useGeneralStore((state) => state.setDefaultTitleTextSize);
  const defaultContentTextSize = useGeneralStore((state) => state.defaultContentTextSize || 5);
  const setDefaultContentTextSize = useGeneralStore((state) => state.setDefaultContentTextSize);

  // Theme temp state
  const [tempThemePrimaryBackground, setTempThemePrimaryBackground] = useState(theme?.primaryBackground || '#192F51');
  const [tempThemeSecondaryAccent, setTempThemeSecondaryAccent] = useState(theme?.secondaryAccent || '#78B1DD');
  const [tempThemeTitleText, setTempThemeTitleText] = useState(theme?.titleText || '#ffffff');
  const [tempThemeBodyText, setTempThemeBodyText] = useState(theme?.bodyText || '#ffffff');
  const [tempDefaultTitleTextSize, setTempDefaultTitleTextSize] = useState(defaultTitleTextSize);
  const [tempDefaultContentTextSize, setTempDefaultContentTextSize] = useState(defaultContentTextSize);

  const PRESET_RESOLUTIONS = ['responsive', '1920x1080', '1080x1920', '1280x720'];
  const [useCustomResolution, setUseCustomResolution] = useState(() => !PRESET_RESOLUTIONS.includes(resolution));
  const [customW, setCustomW] = useState(() => {
    const [w] = resolution.split('x').map(Number);
    return w || 1920;
  });
  const [customH, setCustomH] = useState(() => {
    const [, h] = resolution.split('x').map(Number);
    return h || 1080;
  });
  const [tempResolution, setTempResolution] = useState(resolution);
  useEffect(() => {
    if (showSettings) {
      setTempRotationInterval(rotationInterval);
      setTempLogoBaseHeight(logoBaseHeight);
      setTempFooterBaseHeight(footerBaseHeight);
      setTempDefaultBackgroundColor(defaultBackgroundColor);
      setTempDefaultTitleColor(defaultTitleColor);
      setTempDefaultTextColor(defaultTextColor);
      setTempDefaultFontFamily(defaultFontFamily);
      setTempThemePrimaryBackground(theme?.primaryBackground || '#192F51');
      setTempThemeSecondaryAccent(theme?.secondaryAccent || '#78B1DD');
      setTempThemeTitleText(theme?.titleText || '#ffffff');
      setTempThemeBodyText(theme?.bodyText || '#ffffff');
      setTempDefaultTitleTextSize(defaultTitleTextSize);
      setTempDefaultContentTextSize(defaultContentTextSize);
      setTempResolution(resolution);
      const isCustom = !PRESET_RESOLUTIONS.includes(resolution);
      setUseCustomResolution(isCustom);
      if (isCustom) {
        const [w, h] = resolution.split('x').map(Number);
        if (w) setCustomW(w);
        if (h) setCustomH(h);
      }
    }
  }, [showSettings]);

  // Compute font family style for preview consistency with published page
  const fontFamilyStyle = defaultFontFamily && defaultFontFamily !== 'System Default'
    ? { fontFamily: defaultFontFamily }
    : {};

  const setDestinationData = useTransitDestinationsStore((state) => state.setDestinationData);
  const setDataError = useTransitDestinationsStore((state) => state.setDataError);

  const allSlidesState = useTransitDestinationsStore((state) => state.slides);
  const setLoading = useTransitDestinationsStore((state) => state.setLoading);

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: {
        distance: 5,
      },
    })
  );
  const router = useRouter();

  // Helper function to initialize default colors for a new slide
  const initializeSlideDefaults = (slideId: string, slideType: string) => {
    // Read theme colors directly from store to apply to new slides
    const { theme, defaultTitleTextSize, defaultContentTextSize } = useGeneralStore.getState();
    const primaryBg = theme?.primaryBackground || '#192F51';
    const secondaryAccent = theme?.secondaryAccent || '#78B1DD';
    const titleText = theme?.titleText || '#ffffff';
    const bodyText = theme?.bodyText || '#ffffff';
    const titleSize = defaultTitleTextSize || 5;
    const contentSize = defaultContentTextSize || 5;

    switch (slideType) {
      case 'qr':
        useQRStore.getState().setBackgroundColor(slideId, primaryBg);
        useQRStore.getState().setTextColor(slideId, bodyText);
        useQRStore.getState().setTextSize(slideId, contentSize);
        break;
      case 'transit-destinations':
        useTransitDestinationsStore.getState().setBackgroundColor(slideId, primaryBg);
        useTransitDestinationsStore.getState().setRowColor(slideId, secondaryAccent);
        useTransitDestinationsStore.getState().setAlternateRowColor(slideId, primaryBg);
        useTransitDestinationsStore.getState().setTableHeaderTextColor(slideId, titleText);
        useTransitDestinationsStore.getState().setTableTextColor(slideId, bodyText);
        useTransitDestinationsStore.getState().setAlternateRowTextColor(slideId, bodyText);
        useTransitDestinationsStore.getState().setTitleTextSize(slideId, titleSize);
        useTransitDestinationsStore.getState().setContentTextSize(slideId, contentSize);
        break;
      case 'template-1':
        useTemplate1Store.getState().setBackgroundColor(slideId, primaryBg);
        useTemplate1Store.getState().setTitleColor(slideId, titleText);
        useTemplate1Store.getState().setTextColor(slideId, bodyText);
        useTemplate1Store.getState().setTitleTextSize(slideId, titleSize);
        useTemplate1Store.getState().setContentTextSize(slideId, contentSize);
        break;
      case 'template-2':
        useTemplate2Store.getState().setBackgroundColor(slideId, primaryBg);
        useTemplate2Store.getState().setTitleColor(slideId, titleText);
        useTemplate2Store.getState().setTextColor(slideId, bodyText);
        useTemplate2Store.getState().setTitleTextSize(slideId, titleSize);
        useTemplate2Store.getState().setContentTextSize(slideId, contentSize);
        break;
      case 'template-3':
        useTemplate3Store.getState().setBackgroundColor(slideId, primaryBg);
        useTemplate3Store.getState().setTitleColor(slideId, titleText);
        useTemplate3Store.getState().setTextColor(slideId, bodyText);
        useTemplate3Store.getState().setTitleTextSize(slideId, titleSize);
        break;
      case 'image-only':
        useImageOnlyStore.getState().setBackgroundColor(slideId, primaryBg);
        break;
      case 'weather':
        useWeatherStore.getState().setBackgroundColor(slideId, primaryBg);
        useWeatherStore.getState().setContentBackgroundColor(slideId, secondaryAccent);
        useWeatherStore.getState().setTitleColor(slideId, titleText);
        useWeatherStore.getState().setTextColor(slideId, bodyText);
        useWeatherStore.getState().setTitleTextSize(slideId, titleSize);
        useWeatherStore.getState().setContentTextSize(slideId, contentSize);
        break;
      case 'citibike':
        useCitibikeStore.getState().setBackgroundColor(slideId, primaryBg);
        useCitibikeStore.getState().setTitleColor(slideId, titleText);
        useCitibikeStore.getState().setTextColor(slideId, bodyText);
        useCitibikeStore.getState().setTitleTextSize(slideId, titleSize);
        useCitibikeStore.getState().setContentTextSize(slideId, contentSize);
        break;
      case 'traffic-corridor':
        useTrafficCorridorStore.getState().setBackgroundColor(slideId, primaryBg);
        useTrafficCorridorStore.getState().setTableHeaderColor(slideId, secondaryAccent);
        useTrafficCorridorStore.getState().setRowColor(slideId, primaryBg);
        useTrafficCorridorStore.getState().setTitleColor(slideId, titleText);
        useTrafficCorridorStore.getState().setTextColor(slideId, bodyText);
        useTrafficCorridorStore.getState().setTitleTextSize(slideId, titleSize);
        useTrafficCorridorStore.getState().setContentTextSize(slideId, contentSize);
        useTrafficCorridorStore.getState().setTables(slideId, [
          { destination: '', corridors: [] },
          { destination: '', corridors: [] },
        ]);
        break;
      case 'traffic-congestion':
        useTrafficCongestionStore.getState().setBackgroundColor(slideId, primaryBg);
        useTrafficCongestionStore.getState().setTitleColor(slideId, titleText);
        useTrafficCongestionStore.getState().setTextColor(slideId, bodyText);
        useTrafficCongestionStore.getState().setTitleTextSize(slideId, titleSize);
        useTrafficCongestionStore.getState().setContentTextSize(slideId, contentSize);
        break;
      case 'route-times':
        useRouteTimesStore.getState().setBackgroundColor(slideId, primaryBg);
        useRouteTimesStore.getState().setTitleColor(slideId, titleText);
        useRouteTimesStore.getState().setTableColor(slideId, secondaryAccent);
        useRouteTimesStore.getState().setTableTextColor(slideId, bodyText);
        useRouteTimesStore.getState().setTitleTextSize(slideId, titleSize);
        useRouteTimesStore.getState().setContentTextSize(slideId, contentSize);
        break;
      case 'fixed-routes':
      case 'stop-arrivals':
        useFixedRouteStore.getState().setBackgroundColor(slideId, primaryBg);
        useFixedRouteStore.getState().setTitleColor(slideId, titleText);
        useFixedRouteStore.getState().setTableColor(slideId, secondaryAccent);
        useFixedRouteStore.getState().setTableTextColor(slideId, bodyText);
        useFixedRouteStore.getState().setTitleTextSize(slideId, titleSize);
        useFixedRouteStore.getState().setContentTextSize(slideId, contentSize);
        break;
      default:
        break;
    }
  };

  const handleAddSlide = () => {
    if (!template) {
      alert("Please select a template before adding a slide.");
      return;
    }
    const newSlide: Slide = { id: uuidv4(), type: template };

    // Initialize the new slide with default colors BEFORE adding to slides array
    // This ensures the store values are set before the component renders
    initializeSlideDefaults(newSlide.id, template);

    setSlides([...slides, newSlide]);
    setActiveSlideId(newSlide.id);
  }

  useEffect(() => {
    const hasGeneralStore = localStorage.getItem('general-store');
    if (!hasGeneralStore) {
      router.push('/');
    }
  }, []);

  // On mount, deduplicate any stale slides persisted from old broken sessions.
  // Org slide stubs (same IDs as customSlides) and duplicate IDs both get cleaned here.
  useEffect(() => {
    const { slides: storedSlides, setSlides: storeSetSlides } = useGeneralStore.getState();
    const orgSlideIds = getAllOrgSlideIds();
    const seen = new Set<string>();
    const cleaned = storedSlides.filter((s: any) => {
      if (!s.id || orgSlideIds.has(s.id) || seen.has(s.id)) return false;
      seen.add(s.id);
      return true;
    });
    if (cleaned.length !== storedSlides.length) {
      storeSetSlides(cleaned);
    }
  }, []);

  // Reads what the published set says about its password and admin settings.
  const refreshPublishedState = () => {
    const shortcode = useGeneralStore.getState().shortcode;
    if (!shortcode) return;
    const backendUrl = process.env.NEXT_PUBLIC_BACKEND_URL;
    if (!backendUrl) return;
    return fetch(`${backendUrl}/config/${shortcode}`, { cache: 'no-store' })
      .then(async (r) => {
        const data = r.ok ? await r.json() : null;
        // The person may have moved on to another set while this was loading.
        if (useGeneralStore.getState().shortcode !== shortcode) return;
        if (r.status === 404) useGeneralStore.getState().setPasswordOnServer(false);
        if (!data) return;
        rememberPublishedPassword(data);
        useGeneralStore.getState().setAdminSettings(data.adminSettings && typeof data.adminSettings === 'object' ? data.adminSettings : undefined);
      })
      .catch(() => {});
  };
  useEffect(() => { void refreshPublishedState(); }, []);

  // Auto-create the first slide (transit-destinations) only for truly new screens
  const hasAutoCreatedSlide = useRef(false);
  useEffect(() => {
    if (hasAutoCreatedSlide.current) return;
    if (slides.length > 0) return;

    // Check localStorage directly — if the persisted store already has slides,
    // Zustand just hasn't rehydrated yet. Don't overwrite.
    try {
      const stored = localStorage.getItem('general-store');
      if (!stored) return; // no store at all, skip
      const parsed = JSON.parse(stored);
      if ((parsed?.state?.slides?.length ?? 0) > 0) return; // existing slides, wait for hydration
    } catch {
      return;
    }

    hasAutoCreatedSlide.current = true;

    // Reset footer to defaults so stale persisted values
    const footerStore = useFooterStore.getState();
    footerStore.setLeftImage('/images/statewide-mobility-services.png');
    footerStore.setMiddleImage('');
    footerStore.setRightImage('/images/nysdot-footer-logo.png');
    footerStore.setLeftType('image');
    footerStore.setMiddleType('image');
    footerStore.setRightType('image');
    footerStore.setLeftText('');
    footerStore.setMiddleText('');
    footerStore.setRightText('');
    footerStore.setBackgroundColor('#F4F4F4');
    footerStore.setTimeTextColor('#000000');
    footerStore.setFooterBaseHeight(50);

    const newSlide = { id: uuidv4(), type: 'transit-destinations' };
    initializeSlideDefaults(newSlide.id, 'transit-destinations');
    setSlides([newSlide]);
    setActiveSlideId(newSlide.id);
  }, [slides.length]);

  const hasFetchedDestinations = useRef(false);

  const getTransitDestinationData = async () => {
    const transitSlides = slides.filter((slide: any) => slide.type === 'transit-destinations');

    if (!transitSlides.length) return;

    hasFetchedDestinations.current = true;

    for (const slide of transitSlides) {
      const slideState = allSlidesState[slide.id];
      const destinations = slideState?.destinations || [];
      const maxWalkDistance = slideState?.maxWalkDistance;

      try {
        setLoading(slide.id, true);
        const currentDestinationData = slideState?.destinationData || [];
        await getDestinationData(
          destinations,
          slide.id,
          setDestinationData,
          setDataError,
          currentDestinationData,
          maxWalkDistance != null ? { maxWalkDistance } : undefined
        );
      } finally {
        setLoading(slide.id, false);
      }
    }
  };

  useEffect(() => {

    if (hasFetchedDestinations.current) return;

    getTransitDestinationData();
  }, [slides, allSlidesState]);

  useEffect(() => {
    if (slides && slides.length > 0 && !activeSlideId) {
      setActiveSlideId(slides[0].id);
    }
  }, [slides]);

  useEffect(() => {
    if (slides && activeSlideId) {
      const slide = slides.find((s: any) => s.id === activeSlideId);
      setActiveSlide(slide);
    }
  }, [slides, activeSlideId]);

  useEffect(() => {
  }, [activeSlideId]);

  // Persist mergedOrder to the store so publish.ts and published-page can read it cross-device
  useEffect(() => {
    if (mergedOrder.length > 0) {
      useGeneralStore.getState().setCustomSlideOrder(mergedOrder);
    }
  }, [mergedOrder]);

  // Sync mergedOrder when DIY slides are added/removed, preserving any user-reordered positions.
  // Reads the saved order directly from the Zustand store so that order restored by SetupSlides
  // (after an Edit click + soft navigation that doesn't remount the component) is honoured.
  useEffect(() => {
    const orgIds = orgCustomSlides.map((s: any) => s.id);
    const orgIdSet = new Set(orgIds);
    const diyIds = slides.filter((s: any) => !orgIdSet.has(s.id)).map((s: any) => s.id);
    // Deduplicate allIds — dirty stored data can contain duplicate screen IDs
    const seen = new Set<string>();
    const allIds = [...orgIds, ...diyIds].filter(id => seen.has(id) ? false : (seen.add(id), true));

    // Use the store's saved order as the base rather than the React prev state.
    // This ensures SetupSlides-restored order is respected even without a full remount.
    const savedOrder = useGeneralStore.getState().customSlideOrder ?? [];
    const allIdSet = new Set(allIds);
    const deduped: string[] = [];
    const dedupedSet = new Set<string>();
    for (const id of savedOrder) {
      if (!dedupedSet.has(id) && allIdSet.has(id)) {
        deduped.push(id);
        dedupedSet.add(id);
      }
    }
    const newIds = allIds.filter(id => !dedupedSet.has(id));
    setMergedOrder([...deduped, ...newIds]);
    // depend on currentOrgId (stable reference) rather than the inline orgCustomSlides array
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slides, currentOrgId]);


  const handleDelete = (slideId: string) => {
    const confirmed = confirm("Are you sure you want to delete this screen? This action cannot be undone.");
    if (confirmed) {
      const filteredSlides: any = slides?.filter((slide: any) => slide.id !== slideId);
      setSlides(filteredSlides);
    }
  }

  const deleteSlide = (slideId: string) => {
    const filteredSlides: any = slides?.filter((slide: any) => slide.id !== slideId);
    setSlides(filteredSlides);
    if (filteredSlides.length > 0) {
      setActiveSlideId(filteredSlides[0].id);
    } else {
      setActiveSlideId('');
    }
  }

  const handlePreview = () => {

    setModalSlideIndex(0);
    setShowModal(true);
  }

  const handleEditFooter = () => {
    setIsEditingFooter(true);
    setActiveSlide(null);
    setActiveSlideId('');
  };

  const handleCancelFooterEdit = () => {
    setIsEditingFooter(false);
    // Return to first slide if slides exist
    if (slides.length > 0) {
      setActiveSlide(slides[0]);
      setActiveSlideId(slides[0].id);
    }
  };

  const handleSaveFooterEdit = () => {
    setIsEditingFooter(false);
    // Return to first slide if slides exist
    if (slides.length > 0) {
      setActiveSlide(slides[0]);
      setActiveSlideId(slides[0].id);
    }
  };

  const handleEdit = () => {
    hasFetchedDestinations.current = false;
    const shortcode = url.split('/').pop()?.split('?')[0];

    localStorage.clear();
    localStorage.removeItem('general-store');
    useGeneralStore.getState().setCurrentOrgId(undefined);

    if (shortcode) {
      const orgCfg = getOrgConfig(shortcode);
      const diyShortcode = orgCfg?.diyShortcode ?? shortcode;
      SetupSlides(diyShortcode).then(() => {
        router.push('/editor');
      });
    } else {
      console.error('Shortcode not found in URL');
    }
  };

  const openPasswordModal = () => {
    let payload: any;
    try {
      payload = buildPublishPayload();
    } catch (err: any) {
      setPublishStatus("error");
      setPublishMessage(err.message || "Failed to prepare publish.");
      return;
    }
    setPendingPublishPayload(payload);
    setCurrentDiff(computePublishDiff(payload.screens, payload.footer));

    if (!hasPassword) {
      setIsSettingPassword(true);
    } else {
      setIsSettingPassword(false);
    }
    setIsChangingFromTemp(false);
    setPasswordInput("");
    setErrorMessage("");
    setShowPasswordModal(true);
  };

  // Used when the server holds the password: it checks what was typed and saves a new one.
  const publishWithServerPassword = async () => {
    const shortcode = useGeneralStore.getState().shortcode || '';
    if (isChangingFromTemp) {
      if (!passwordInput.trim()) {
        setErrorMessage("Password cannot be empty.");
        return;
      }
      const changed = await changePublishPassword(shortcode, acceptedTempPassword.current, passwordInput);
      if (!changed.ok) {
        setErrorMessage(changed.message);
        return;
      }
      acceptedTempPassword.current = "";
      setIsTempPassword(false);
      setIsChangingFromTemp(false);
    } else {
      const checked = await checkPublishPassword(shortcode, passwordInput);
      if (!checked.ok) {
        setErrorMessage(checked.message);
        return;
      }
      if (checked.isTempPassword) {
        acceptedTempPassword.current = passwordInput;
        setIsChangingFromTemp(true);
        setPasswordInput("");
        setErrorMessage("");
        return;
      }
    }
    setErrorMessage("");
    setShowPasswordModal(false);
    handlePublishingStep(pendingPublishPayload);
  };

  const handlePublish = async () => {
    if (passwordOnServer) {
      if (checkingPassword) return;
      setCheckingPassword(true);
      try {
        await publishWithServerPassword();
      } finally {
        setCheckingPassword(false);
      }
      return;
    }

    if (isSettingPassword || isChangingFromTemp) {
      if (!passwordInput.trim()) {
        setErrorMessage("Password cannot be empty.");
        return;
      }
      const hashed = await bcrypt.hash(passwordInput, 10);
      setPublishPassword(hashed);
      setIsTempPassword(false);
      setShowPasswordModal(false);
      setIsChangingFromTemp(false);
      setErrorMessage("");
      if (isChangingFromTemp) {
        let freshPayload: any;
        try {
          freshPayload = buildPublishPayload();
        } catch (err: any) {
          setPublishStatus("error");
          setPublishMessage(err.message || "Failed to prepare publish.");
          return;
        }
        handlePublishingStep(freshPayload);
      } else {
        alert("Password set successfully. Please publish again.");
      }
      return;
    }

    const match = await bcrypt.compare(passwordInput, publishPassword);
    if (!match) {
      setErrorMessage("Incorrect password. Please try again.");
      return;
    }

    if (isTempPassword) {
      setIsChangingFromTemp(true);
      setIsSettingPassword(false);
      setPasswordInput("");
      setErrorMessage("");
      return;
    }

    setShowPasswordModal(false);
    handlePublishingStep(pendingPublishPayload);
  };

  const handlePublishingStep = async (payload: any) => {
    setPublishing(true);
    setPublishStatus(null);
    setPublishMessage("");
    setPublishUrl("");

    try {
      const response = await sendPublishPayload(payload, passwordInput);
      savePublishedScreens(payload.screens, payload.footer);
      void refreshPublishedState();
      setPublishStatus("success");
      setPublishMessage("Mobility Screen published successfully!");
      setPublishUrl(response.url);
    } catch (err: any) {
      setPublishStatus("error");
      setPublishMessage(err.message || "Failed to publish. Please try again.");
    } finally {
      setPublishing(false);
    }
  };

  const duplicateSlide = (sourceSlideId: string) => {
    const currentSlides = useGeneralStore.getState().slides;
    const sourceSlide = currentSlides.find((s: any) => s.id === sourceSlideId);
    if (!sourceSlide) return;

    const newId = uuidv4();

    const copyModuleData = (store: any) => {
      const data = store.getState().slides?.[sourceSlideId];
      if (data) {
        try {
          const cloned = JSON.parse(JSON.stringify(data));
          store.setState((state: any) => ({
            slides: { ...state.slides, [newId]: cloned },
          }));
        } catch {
          
        }
      }
    };

    switch (sourceSlide.type) {
      case 'qr': copyModuleData(useQRStore); break;
      case 'transit-destinations': copyModuleData(useTransitDestinationsStore); break;
      case 'fixed-routes':
      case 'stop-arrivals': copyModuleData(useFixedRouteStore); break;
      case 'transit-routes': copyModuleData(useTransitRouteStore); break;
      case 'route-times': copyModuleData(useRouteTimesStore); break;
      case 'template-1': copyModuleData(useTemplate1Store); break;
      case 'template-2': copyModuleData(useTemplate2Store); break;
      case 'template-3': copyModuleData(useTemplate3Store); break;
      case 'image-only': copyModuleData(useImageOnlyStore); break;
      case 'weather': copyModuleData(useWeatherStore); break;
      case 'citibike': copyModuleData(useCitibikeStore); break;
      case 'traffic-corridor': copyModuleData(useTrafficCorridorStore); break;
      case 'traffic-congestion': copyModuleData(useTrafficCongestionStore); break;
      case 'web-embed': copyModuleData(useWebEmbedStore); break;
    }

    const newSlide: any = {
      id: newId,
      type: sourceSlide.type,
      hidden: sourceSlide.hidden,
      showFooter: sourceSlide.showFooter,
      schedule: sourceSlide.schedule ? { ...sourceSlide.schedule } : undefined,
    };

    const sourceIndex = currentSlides.findIndex((s: any) => s.id === sourceSlideId);
    const newSlides = [
      ...currentSlides.slice(0, sourceIndex + 1),
      newSlide,
      ...currentSlides.slice(sourceIndex + 1),
    ];
    useGeneralStore.getState().setSlides(newSlides);
    setActiveSlideId(newId);
  };


  const renderSlideComponent = (type: string, slideId: string) => {
    const openSettings = () => setEditorSettingsSlideId(slideId);
    switch (type) {
      case "qr":
        return <QRSlide slideId={slideId} handleDelete={handleDelete} handlePreview={handlePreview} handlePublish={openPasswordModal} handleOpenSettings={openSettings} />;
      case "transit-destinations":
        return <TransitDestinationSlide slideId={slideId} handleDelete={handleDelete} handlePreview={handlePreview} handlePublish={openPasswordModal} handleOpenSettings={openSettings} />;
      case "fixed-routes": // for backwards compatibility
      case "stop-arrivals":
        return <StopArrivalsSlide slideId={slideId} handleDelete={handleDelete} handlePreview={handlePreview} handlePublish={openPasswordModal} handleOpenSettings={openSettings} />;
      case "transit-routes":
        return <TransitRoutesSlide slideId={slideId} handleDelete={handleDelete} handlePreview={handlePreview} handlePublish={openPasswordModal} handleOpenSettings={openSettings} />;
      case "route-times":
        return <RouteTimesSlide slideId={slideId} handleDelete={handleDelete} handlePreview={handlePreview} handlePublish={openPasswordModal} handleOpenSettings={openSettings} />;
      case "template-1":
        return <Template1Slide slideId={slideId} handleDelete={handleDelete} handlePreview={handlePreview} handlePublish={openPasswordModal} handleOpenSettings={openSettings} />;
      case "template-2":
        return <Template2Slide slideId={slideId} handleDelete={handleDelete} handlePreview={handlePreview} handlePublish={openPasswordModal} handleOpenSettings={openSettings} />;
      case "template-3":
        return <Template3Slide slideId={slideId} handleDelete={handleDelete} handlePreview={handlePreview} handlePublish={openPasswordModal} handleOpenSettings={openSettings} />;
      case "image-only":
        return <ImageOnlySlide slideId={slideId} handleDelete={handleDelete} handlePreview={handlePreview} handlePublish={openPasswordModal} handleOpenSettings={openSettings} />;
      case "weather":
        return <WeatherSlide slideId={slideId} handleDelete={handleDelete} handlePreview={handlePreview} handlePublish={openPasswordModal} handleOpenSettings={openSettings} />;
      case "citibike":
        return <CitibikeSlide slideId={slideId} handleDelete={handleDelete} handlePreview={handlePreview} handlePublish={openPasswordModal} handleOpenSettings={openSettings} />;
      case "traffic-corridor":
        return <TrafficCorridorSlide slideId={slideId} handleDelete={handleDelete} handlePreview={handlePreview} handlePublish={openPasswordModal} handleOpenSettings={openSettings} />;
      case "traffic-congestion":
        return <TrafficCongestionSlide slideId={slideId} handleDelete={handleDelete} handlePreview={handlePreview} handlePublish={openPasswordModal} handleOpenSettings={openSettings} />;
      case "web-embed":
        return <WebEmbedEditor slideId={slideId} handleDelete={handleDelete} handlePreview={handlePreview} handlePublish={openPasswordModal} handleOpenSettings={openSettings} />;
      default:
        return <Template1Slide slideId={slideId} handleDelete={handleDelete} handlePreview={handlePreview} handlePublish={openPasswordModal} handleOpenSettings={openSettings} />;
    }
  };
  const parseResolution = (res: string): { w: number; h: number } => {
    const [w, h] = res.split('x').map(Number);
    return { w: w || 1920, h: h || 1080 };
  };

  const renderSlidePreview = (type: string, slideId: string, noSizingDiv?: boolean, isFullPreview?: boolean) => {
    const shouldUsePreviewMode = !noSizingDiv || isFullPreview;

    const content = (() => {
      switch (type) {
        case "qr":
          return <QRSlidePreview slideId={slideId} previewMode={shouldUsePreviewMode} />;
        case "transit-destinations":
          return <TransitDestinationPreview slideId={slideId} />;
        case "fixed-routes":
        case "stop-arrivals":
          return <FixedRoutePreview slideId={slideId} previewMode={shouldUsePreviewMode} />;
        case "transit-routes":
          return <TransitRoutesPreview slideId={slideId} />;
        case "route-times":
          return <RouteTimesPreview slideId={slideId} />;
        case "template-1":
          return <Template1Preview slideId={slideId} previewMode={shouldUsePreviewMode} />;
        case "template-2":
          return <Template2Preview slideId={slideId} previewMode={shouldUsePreviewMode} />;
        case "template-3":
          return <Template3Preview slideId={slideId} previewMode={shouldUsePreviewMode} />;
        case "image-only":
          return <ImageOnlyPreview slideId={slideId} previewMode={shouldUsePreviewMode} />;
        case "weather":
          return <WeatherPreview slideId={slideId} previewMode={shouldUsePreviewMode} />;
        case "citibike":
          return <CitibikePreview slideId={slideId} previewMode={shouldUsePreviewMode} />;
        case "traffic-corridor":
          return <TrafficCorridorPreview slideId={slideId} previewMode={shouldUsePreviewMode} />;
        case "traffic-congestion":
          return <TrafficCongestionPreview slideId={slideId} previewMode={shouldUsePreviewMode} />;
        case "web-embed":
          return <WebEmbedPreview slideId={slideId} />;
        default:
          return null;
      }
    })();

    if (!noSizingDiv) {
      return <div className="h-[550px] rounded-lg" style={fontFamilyStyle}>{content}</div>;
    }

    if (resolution === 'responsive') {
      // In full preview always render at a fixed 1920×1080 frame so all slides appear the same size
      if (isFullPreview) {
        return (
          <ResolutionFrame logicalW={1920} logicalH={1080} fontFamilyStyle={fontFamilyStyle} background="transparent">
            {content}
          </ResolutionFrame>
        );
      }
      return <div className="w-full h-full" style={fontFamilyStyle}>{content}</div>;
    }

    const { w: logicalW, h: logicalH } = parseResolution(resolution);

    return (
      <ResolutionFrame
        logicalW={logicalW}
        logicalH={logicalH}
        fontFamilyStyle={fontFamilyStyle}
        background="transparent"
      >
        {content}
      </ResolutionFrame>
    );
  };


  return (
    <div className="h-screen bg-[#e5eaef] flex overflow-hidden">
      {/* Left Sidebar - Full Height */}
      <div className="w-[196px] bg-white border-r border-[#e2e8f0] flex flex-col">
        <div
          className="p-4 border-b border-[#e2e8f0]"
          onClick={() => router.push('/')}
          style={{ cursor: 'pointer' }}
        >
          <img
            src="/images/nysdot-logo.png"
            alt="New York State Department of Transportation"
            className="w-full mb-4"
          />
        </div>

        <div className="p-4 flex flex-col flex-1 min-h-0">
          <h3 className="text-[#4a5568] font-medium mb-3 text-sm">Screen Order Preview</h3>

          <DndContext
            sensors={sensors}
            collisionDetection={closestCenter}
            onDragEnd={(event) => {
              const { active, over } = event;
              if (active.id !== over?.id) {
                const oldIndex = mergedOrder.indexOf(active.id as string);
                const newIndex = mergedOrder.indexOf(over?.id as string);
                setMergedOrder(arrayMove(mergedOrder, oldIndex, newIndex));
              }
            }}
          >
            <SortableContext items={[...new Set(mergedOrder)]} strategy={verticalListSortingStrategy}>
              <div className="h-[60vh] max-h-[60vh] overflow-y-auto space-y-2 mb-4 pr-1 pl-1 pt-2">
                {[...new Set(mergedOrder)].map((id) => {
                  const orgSlide = orgCustomSlides.find((s) => s.id === id);
                  if (orgSlide) {
                    return (
                      <SortableOrgSlide
                        key={id}
                        slide={orgSlide}
                        activeSlideId={activeSlideId}
                        setActiveSlideId={setActiveSlideId}
                      />
                    );
                  }
                  const diySlide = slides.find((s: any) => s.id === id);
                  if (diySlide) {
                    return (
                      <SortableSlide
                        key={id}
                        slide={diySlide}
                        activeSlideId={activeSlideId}
                        setActiveSlideId={setActiveSlideId}
                        renderSlidePreview={renderSlidePreview}
                        toggleSlideHidden={toggleSlideHidden}
                        setSchedule={setSchedule}
                        setSlideLabel={setSlideLabel}
                        setSlideDuration={setSlideDuration}
                        globalDuration={rotationInterval || 20}
                        duplicateSlide={duplicateSlide}
                        deleteSlide={deleteSlide}
                      />
                    );
                  }
                  return null;
                })}
              </div>
            </SortableContext>
          </DndContext>

          <div className="mb-4">
            <Select value={template} onValueChange={(value) => setTemplate(value)}>
              <SelectTrigger className="w-full text-xs">
                <div className="flex items-left gap-2">
                  <SelectValue placeholder="Select a Template" />
                </div>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="transit-routes">
                  <div className="flex items-center gap-2 text-xs">
                    Transit Route Destination Map Page
                  </div>
                </SelectItem>
                <SelectItem value="transit-destinations">
                  <div className="flex items-center gap-2 text-xs">
                    Transit Destination Table Page
                  </div>
                </SelectItem>
                <SelectItem value="fixed-routes">
                  <div className="flex items-center gap-2 text-xs">
                    Stop Arrivals Page
                  </div>
                </SelectItem>
                <SelectItem value="route-times">
                  <div className="flex items-center gap-2 text-xs">
                    Route Times Page
                  </div>
                </SelectItem>
                <SelectItem value="qr">
                  <div className="flex items-center gap-2 text-xs">
                    QR Code Page
                  </div>
                </SelectItem>
                <SelectItem value="image-only">
                  <div className="flex items-center gap-2 text-xs">
                    Image Only Page
                  </div>
                </SelectItem>
                <SelectItem value="template-3">
                  <div className="flex items-center gap-2 text-xs">
                    Image and Title Page
                  </div>
                </SelectItem>
                <SelectItem value="template-1">
                  <div className="flex items-center gap-2 text-xs">
                    Left Content/Right Image Page
                  </div>
                </SelectItem>
                <SelectItem value="template-2">
                  <div className="flex items-center gap- text-xs">
                    Right Content/Left Image Page
                  </div>
                </SelectItem>
                <SelectItem value="weather">
                  <div className="flex items-center gap-2 text-xs">
                    Weather Page
                  </div>
                </SelectItem>
                <SelectItem value="citibike">
                  <div className="flex items-center gap-2 text-xs">
                    Micromobility Page
                  </div>
                </SelectItem>
                <SelectItem value="traffic-corridor">
                  <div className="flex items-center gap-2 text-xs">
                    Traffic Corridor Page
                  </div>
                </SelectItem>
                <SelectItem value="traffic-congestion">
                  <div className="flex items-center gap-2 text-xs">
                    Traffic Congestion Map
                  </div>
                </SelectItem>
                <SelectItem value="web-embed">
                  <div className="flex items-center gap-2 text-xs">
                    Web Embed Page
                  </div>
                </SelectItem>
              </SelectContent>
            </Select>
          </div>

          <Button
            variant="outline"
            className="w-full text-[#000000] bg-transparent bg-[#face00] hover:bg-[#face00]/90 mb-2"
            onClick={() => {
              handleAddSlide();
            }}
          >
            <Upload className="w-4 h-4 mr-2 border-none" />
            Add Slide
          </Button>

          <Button
            variant="outline"
            className="w-full text-[#000000] bg-transparent bg-[#face00] hover:bg-[#face00]/90 mb-2"
            onClick={() => {
              handleEditFooter();
            }}
          >
            <Edit className="w-4 h-4 mr-2 border-none" />
            Edit Footer
          </Button>

          <Button
            variant="outline"
            className="w-full text-[#000000] bg-transparent bg-[#D3D3D3] hover:bg-[#D3D3D3]/90"
            onClick={() => {
              showSettings ? setShowSettings(false) : setShowSettings(true);
            }}
          >
            <FontAwesomeIcon icon={faGear} className="w-4 h-4 mr-2" />
            Settings
          </Button>
        </div>
      </div>

      {/* Right Content Area */}
      <div className="flex-1 flex flex-col min-h-0 overflow-hidden">
        {/* Header */}
        <header className="bg-[#6e9ab5] px-6 py-4">
          <div className="flex items-center gap-4">
            <div className="relative flex-1">
              <img
                src="/images/edit-icon.png"
                alt="Edit"
                className="absolute left-3 top-1/2 transform -translate-y-1/2 w-4 h-4"
              />
              <Input
                placeholder="Insert a published Mobility Screen URL to edit an existing mobility screen"
                className="pl-10 bg-white text-[#1a202c]"
                onChange={(e) => setUrl(e.target.value)}
                value={url || ''}
              />
            </div>
            <Button className="bg-[#face00] hover:bg-[#face00]/90 text-black font-medium px-6" onClick={handleEdit}>Edit</Button>
          </div>
        </header>

        <MissingImagesNotice />

        {(() => {
          const activeOrgSlide = orgCustomSlides.find((s) => s.id === activeSlideId);
          return (
            <div key={activeOrgSlide?.id ?? activeSlide?.id ?? 'footer'} className="flex-1 min-h-0 flex overflow-hidden">
              {isEditingFooter ? (
                <EditFooter
                  handleCancel={handleCancelFooterEdit}
                  handleSave={handleSaveFooterEdit}
                />
              ) : activeOrgSlide ? (
                <OrgSlideViewer slide={activeOrgSlide} onPreview={handlePreview} onPublish={openPasswordModal} />
              ) : (
                activeSlide && renderSlideComponent(activeSlide.type, activeSlide.id)
              )}
            </div>
          );
        })()}


      </div>

      {showModal && (() => {
        const mergedPreviewSlides = mergedOrder
          .map((id) => {
            const orgSlide = orgCustomSlides.find((s) => s.id === id);
            if (orgSlide) return { id, isOrg: true as const, data: orgSlide };
            const diySlide = slides.find((s: any) => s.id === id && !s.hidden);
            if (diySlide) return { id, isOrg: false as const, data: diySlide };
            return null;
          })
          .filter(Boolean) as Array<{ id: string; isOrg: boolean; data: any }>;

        const isResponsive = resolution === 'responsive';
        const { w: modalLogicalW, h: modalLogicalH } = isResponsive ? { w: 1920, h: 1080 } : parseResolution(resolution);
        const isPortrait = !isResponsive && modalLogicalH > modalLogicalW;

        const CONTROLS_H = 64;
        const modalStyle: React.CSSProperties = {
          aspectRatio: `${modalLogicalW} / ${modalLogicalH}`,
          maxHeight: '90vh',
          maxWidth: isPortrait ? '60vw' : '92vw',
          width: isPortrait ? `calc((90vh - ${CONTROLS_H}px) * ${modalLogicalW / modalLogicalH})` : '100%',
        };
        const current = mergedPreviewSlides[modalSlideIndex];
        return (
          <div className="fixed inset-0 bg-black bg-opacity-60 z-50 flex items-center justify-center p-4">
            <div
              className="relative bg-white rounded shadow-lg overflow-hidden flex flex-col"
              style={modalStyle}
            >
              {/* Close button */}
              <button
                onClick={() => setShowModal(false)}
                className="absolute top-4 right-4 text-gray-500 hover:text-black text-2xl z-50"
              >
                ×
              </button>

              {/* Slide Preview */}
              <div className="flex-1 min-h-0 z-10">
                {current && (
                  current.isOrg
                    ? <ResolutionFrame logicalW={modalLogicalW} logicalH={modalLogicalH} background="transparent">
                        {renderOrgSlidePreview(current.data, (orgCustomSlides.find((s) => s.id === current.id) ? (useGeneralStore.getState().orgSlideOverrides?.[current.id]?.showFooter ?? true) : undefined))}
                      </ResolutionFrame>
                    : renderSlidePreview(current.data.type, current.data.id, true, true)
                )}
              </div>

              {/* Controls */}
              <div className="flex justify-between items-center p-4 border-t bg-gray-50 flex-shrink-0">
                <Button
                  onClick={() => setModalSlideIndex((prev) => Math.max(0, prev - 1))}
                  disabled={modalSlideIndex === 0}
                >
                  Previous
                </Button>
                <span className="text-sm text-gray-600">
                  Slide {modalSlideIndex + 1} of {mergedPreviewSlides.length}
                </span>
                <Button
                  onClick={() => setModalSlideIndex((prev) => Math.min(mergedPreviewSlides.length - 1, prev + 1))}
                  disabled={modalSlideIndex === mergedPreviewSlides.length - 1}
                >
                  Next
                </Button>
              </div>
            </div>
          </div>
        );
      })()}

      {showSettings && (
        <div className="fixed inset-0 bg-black bg-opacity-60 z-50 flex items-center justify-center">
          <div className="bg-white rounded-lg p-6 shadow-xl w-full max-w-md relative">
            <button
              onClick={() => {
                setShowSettings(false);
                setTempRotationInterval(rotationInterval);
                setTempResolution(resolution);
                setUseCustomResolution(!PRESET_RESOLUTIONS.includes(resolution));
                setTempDefaultBackgroundColor(defaultBackgroundColor);
                setTempDefaultTitleColor(defaultTitleColor);
                setTempDefaultTextColor(defaultTextColor);
                setTempDefaultFontFamily(defaultFontFamily);
                // Reset theme temp values
                setTempThemePrimaryBackground(theme?.primaryBackground || '#192F51');
                setTempThemeSecondaryAccent(theme?.secondaryAccent || '#78B1DD');
                setTempThemeTitleText(theme?.titleText || '#ffffff');
                setTempThemeBodyText(theme?.bodyText || '#ffffff');
                // Reset font size temp values
                setTempDefaultTitleTextSize(defaultTitleTextSize);
                setTempDefaultContentTextSize(defaultContentTextSize);
              }}
              className="absolute top-2 right-3 text-gray-400 hover:text-black text-2xl"
            >
              ×
            </button>
            <h2 className="text-xl font-semibold mb-4">Settings</h2>
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Screen Rotation Interval
                </label>
                <Input
                  type="number"
                  placeholder="Enter interval in seconds"
                  className="w-full"
                  value={tempRotationInterval || ''}
                  onChange={(e) => {
                    setTempRotationInterval(Number(e.target.value));
                  }}
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Screen Resolution
                </label>
                <select
                  value={useCustomResolution ? 'custom' : tempResolution}
                  onChange={(e) => {
                    if (e.target.value === 'custom') {
                      setUseCustomResolution(true);
                      setTempResolution(`${customW}x${customH}`);
                    } else {
                      setUseCustomResolution(false);
                      setTempResolution(e.target.value);
                    }
                  }}
                  className="select-padded w-full h-7 text-sm border border-gray-300 rounded cursor-pointer"
                >
                  <option value="responsive">Responsive — fills any screen</option>
                  <option value="1920x1080">1920×1080 — HD Landscape</option>
                  <option value="1080x1920">1080×1920 — HD Portrait</option>
                  <option value="1280x720">1280×720 — 720p Landscape</option>
                  <option value="custom">Custom…</option>
                </select>

                {useCustomResolution && (
                  <div className="flex items-center gap-2 mt-2">
                    <div className="flex-1">
                      <label className="block text-xs text-gray-500 mb-0.5">Width (px)</label>
                      <Input
                        type="number"
                        min={1}
                        max={7680}
                        value={customW}
                        onChange={(e) => {
                          const w = Math.max(1, Number(e.target.value) || 1);
                          setCustomW(w);
                          setTempResolution(`${w}x${customH}`);
                        }}
                        className="w-full text-sm"
                      />
                    </div>
                    <span className="text-gray-400 mt-4">×</span>
                    <div className="flex-1">
                      <label className="block text-xs text-gray-500 mb-0.5">Height (px)</label>
                      <Input
                        type="number"
                        min={1}
                        max={7680}
                        value={customH}
                        onChange={(e) => {
                          const h = Math.max(1, Number(e.target.value) || 1);
                          setCustomH(h);
                          setTempResolution(`${customW}x${h}`);
                        }}
                        className="w-full text-sm"
                      />
                    </div>
                  </div>
                )}

                <p className="text-xs text-gray-400 mt-1">Affects the aspect ratio shown in the Preview.</p>
              </div>

              <div className="border-t pt-4">
                <h3 className="text-sm font-semibold text-gray-700 mb-3">Sizing</h3>
                {/* <p className="text-xs text-gray-500 mb-1">Adjust the sizes of </p> */}
                <p className="text-xs text-amber-600 bg-amber-50 border border-amber-200 rounded px-2 py-1 mb-3">These settings only take effect on the published page and in preview mode, the editor always uses default sizes.</p>
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <label className="text-sm text-gray-700">Logo Height (px)</label>
                    <input
                      type="number"
                      min={16}
                      max={600}
                      value={tempLogoBaseHeight}
                      onChange={(e) => setTempLogoBaseHeight(Number(e.target.value))}
                      className="h-7 w-20 text-sm border border-gray-300 rounded px-2"
                    />
                  </div>
                  <div className="flex items-center justify-between">
                    <label className="text-sm text-gray-700">Footer Height (px)</label>
                    <input
                      type="number"
                      min={20}
                      max={400}
                      value={tempFooterBaseHeight}
                      onChange={(e) => setTempFooterBaseHeight(Number(e.target.value))}
                      className="h-7 w-20 text-sm border border-gray-300 rounded px-2"
                    />
                  </div>
                </div>
              </div>

              <div className="border-t pt-4">
                <h3 className="text-sm font-semibold text-gray-700 mb-3">Theme</h3>
                <p className="text-xs text-gray-500 mb-3">Changes apply to all existing and new slides.</p>

                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <label className="text-sm text-gray-700">Primary Background</label>
                    <div className="flex items-center gap-2">
                      <div className="w-6 h-6 rounded border border-gray-300 overflow-hidden flex-shrink-0">
                        <input
                          type="color"
                          value={tempThemePrimaryBackground}
                          onChange={(e) => setTempThemePrimaryBackground(e.target.value)}
                          className="w-9 h-9 -m-2 cursor-pointer border-none appearance-none p-0"
                        />
                      </div>
                      <span className="text-xs text-gray-500 w-16">{tempThemePrimaryBackground}</span>
                    </div>
                  </div>

                  <div className="flex items-center justify-between">
                    <label className="text-sm text-gray-700">Secondary/Accent</label>
                    <div className="flex items-center gap-2">
                      <div className="w-6 h-6 rounded border border-gray-300 overflow-hidden flex-shrink-0">
                        <input
                          type="color"
                          value={tempThemeSecondaryAccent}
                          onChange={(e) => setTempThemeSecondaryAccent(e.target.value)}
                          className="w-9 h-9 -m-2 cursor-pointer border-none appearance-none p-0"
                        />
                      </div>
                      <span className="text-xs text-gray-500 w-16">{tempThemeSecondaryAccent}</span>
                    </div>
                  </div>

                  <div className="flex items-center justify-between">
                    <label className="text-sm text-gray-700">Title Text</label>
                    <div className="flex items-center gap-2">
                      <div className="w-6 h-6 rounded border border-gray-300 overflow-hidden flex-shrink-0">
                        <input
                          type="color"
                          value={tempThemeTitleText}
                          onChange={(e) => setTempThemeTitleText(e.target.value)}
                          className="w-9 h-9 -m-2 cursor-pointer border-none appearance-none p-0"
                        />
                      </div>
                      <span className="text-xs text-gray-500 w-16">{tempThemeTitleText}</span>
                    </div>
                  </div>

                  <div className="flex items-center justify-between">
                    <label className="text-sm text-gray-700">Body Text</label>
                    <div className="flex items-center gap-2">
                      <div className="w-6 h-6 rounded border border-gray-300 overflow-hidden flex-shrink-0">
                        <input
                          type="color"
                          value={tempThemeBodyText}
                          onChange={(e) => setTempThemeBodyText(e.target.value)}
                          className="w-9 h-9 -m-2 cursor-pointer border-none appearance-none p-0"
                        />
                      </div>
                      <span className="text-xs text-gray-500 w-16">{tempThemeBodyText}</span>
                    </div>
                  </div>
                </div>
              </div>

              <div className="border-t pt-4">
                <h3 className="text-sm font-semibold text-gray-700 mb-3">Typography</h3>
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <label className="text-sm text-gray-700">Font Family</label>
                    <select
                      value={tempDefaultFontFamily}
                      onChange={(e) => setTempDefaultFontFamily(e.target.value)}
                      className="select-padded h-7 w-40 text-sm border border-gray-300 rounded cursor-pointer"
                    >
                      <option value="System Default">System Default</option>
                      <option value="Arial">Arial</option>
                      <option value="Helvetica">Helvetica</option>
                      <option value="Georgia">Georgia</option>
                      <option value="Times New Roman">Times New Roman</option>
                      <option value="Verdana">Verdana</option>
                      <option value="Trebuchet MS">Trebuchet MS</option>
                      <option value="Roboto">Roboto</option>
                      <option value="Open Sans">Open Sans</option>
                    </select>
                  </div>
                  <div className="flex items-center justify-between">
                    <label className="text-sm text-gray-700">Title Font Size</label>
                    <select
                      value={tempDefaultTitleTextSize}
                      onChange={(e) => setTempDefaultTitleTextSize(Number(e.target.value))}
                      className="select-padded h-7 w-40 text-sm border border-gray-300 rounded cursor-pointer"
                    >
                      {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((size) => (
                        <option key={size} value={size}>{size}</option>
                      ))}
                    </select>
                  </div>
                  <div className="flex items-center justify-between">
                    <label className="text-sm text-gray-700">Content Font Size</label>
                    <select
                      value={tempDefaultContentTextSize}
                      onChange={(e) => setTempDefaultContentTextSize(Number(e.target.value))}
                      className="select-padded h-7 w-40 text-sm border border-gray-300 rounded cursor-pointer"
                    >
                      {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((size) => (
                        <option key={size} value={size}>{size}</option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>

              <div className="pt-2 flex justify-end">
                <Button
                  onClick={() => {
                    setRotationInterval(tempRotationInterval);
                    setResolution(tempResolution);
                    setLogoBaseHeight(tempLogoBaseHeight);
                    setFooterBaseHeight(tempFooterBaseHeight);
                    // Apply theme to all slides
                    setThemePrimaryBackground(tempThemePrimaryBackground);
                    setThemeSecondaryAccent(tempThemeSecondaryAccent);
                    setThemeTitleText(tempThemeTitleText);
                    setThemeBodyText(tempThemeBodyText);
                    // Also update default colors for new slides
                    setDefaultBackgroundColor(tempThemePrimaryBackground);
                    setDefaultTitleColor(tempThemeTitleText);
                    setDefaultTextColor(tempThemeBodyText);
                    setDefaultFontFamily(tempDefaultFontFamily);
                    // Save font sizes and apply to all slides
                    setDefaultTitleTextSize(tempDefaultTitleTextSize);
                    setDefaultContentTextSize(tempDefaultContentTextSize);
                    applyFontSizeToAllSlides('titleTextSize', tempDefaultTitleTextSize);
                    applyFontSizeToAllSlides('contentTextSize', tempDefaultContentTextSize);
                    setShowSettings(false);
                  }}
                  className="px-4 py-2 text-[#000000] bg-transparent bg-[#face00] hover:bg-[#face00]/90"
                >
                  Save
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}

      {editorSettingsSlideId && (() => {
        const settingsSlide = slides.find((s: any) => s.id === editorSettingsSlideId);
        if (!settingsSlide) return null;
        return (
          <SlideSettingsModal
            slide={settingsSlide}
            globalDuration={rotationInterval || 20}
            onSaveLabel={(label) => setSlideLabel(settingsSlide.id, label)}
            onSaveDuration={(duration) => setSlideDuration(settingsSlide.id, duration)}
            onSaveVisibility={(hidden) => {
              if (hidden !== (settingsSlide.hidden ?? false)) toggleSlideHidden(settingsSlide.id);
            }}
            onSaveSchedule={(schedule) => setSchedule(settingsSlide.id, schedule)}
            onDuplicate={() => duplicateSlide(settingsSlide.id)}
            onDelete={() => { deleteSlide(settingsSlide.id); setEditorSettingsSlideId(null); }}
            onClose={() => setEditorSettingsSlideId(null)}
          />
        );
      })()}

      {showPasswordModal && (
        <div className="fixed inset-0 bg-black bg-opacity-60 z-50 flex items-center justify-center">
          <div className="bg-white rounded-lg p-6 shadow-xl w-full max-w-md relative">
            <button
              onClick={() => setShowPasswordModal(false)}
              className="absolute top-2 right-3 text-gray-400 hover:text-black text-2xl"
            >
              ×
            </button>

            <h2 className={`text-xl font-semibold ${
              !isChangingFromTemp && !isSettingPassword && hasPassword && (!currentDiff || !hasAnyChanges(currentDiff))
                ? 'mb-5'
                : 'mb-1'
            }`}>
              {isChangingFromTemp ? "Set a New Password" : isSettingPassword ? "Set Publishing Password" : "Enter Your Publishing Password"}
            </h2>
            {isChangingFromTemp && (
              <p className="mb-4 text-[#7e807f] text-sm">Your temporary password was accepted. Please set a permanent password to continue.</p>
            )}
            {!isChangingFromTemp && !hasPassword && (
              <p className="mb-4 text-[#7e807f] text-sm">Save this password somewhere safe</p>
            )}

            {!isSettingPassword && !isChangingFromTemp && currentDiff && hasAnyChanges(currentDiff) && (
              <div className="mb-4 rounded border border-gray-100 bg-gray-50 p-3 space-y-1">
                <p className="text-xs font-medium text-gray-400 mb-1.5">Changes since last publish</p>
                {currentDiff.added.length > 0 && (
                  <p className="text-xs text-green-700">+ {currentDiff.added.length} screen{currentDiff.added.length > 1 ? 's' : ''} added ({currentDiff.added.map((s) => formatScreenType(s.type)).join(', ')})</p>
                )}
                {currentDiff.removed.length > 0 && (
                  <p className="text-xs text-red-700">− {currentDiff.removed.length} screen{currentDiff.removed.length > 1 ? 's' : ''} removed ({currentDiff.removed.map((s) => formatScreenType(s.type)).join(', ')})</p>
                )}
                {currentDiff.modified.length > 0 && (
                  <p className="text-xs text-blue-700">~ {currentDiff.modified.length} screen{currentDiff.modified.length > 1 ? 's' : ''} modified ({currentDiff.modified.map((s) => formatScreenType(s.type)).join(', ')})</p>
                )}
                {currentDiff.reordered && (
                  <p className="text-xs text-orange-700">↕ Screen order changed</p>
                )}
                {currentDiff.footerChanged && (
                  <p className="text-xs text-blue-700">~ Footer updated</p>
                )}
              </div>
            )}
            <input
              type="password"
              value={passwordInput}
              onChange={(e) => setPasswordInput(e.target.value)}
              placeholder={isSettingPassword || isChangingFromTemp ? "Create a password" : "Enter password"}
              className="border border-gray-300 p-2 rounded w-full"
            />

            {errorMessage && <p className="text-red-500 text-sm mt-2">{errorMessage}</p>}

            <div className="mt-6 flex justify-end gap-2">

              <Button
                variant="outline"
                className="w-[120px] text-[#000000] bg-transparent bg-[#FFFFFF] hover:bg-[#FFFFFF]/90"
                onClick={() => setShowPasswordModal(false)}
              >

                Cancel
              </Button>
              <Button
                variant="outline"
                className="min-w-[120px] text-[#000000] bg-transparent bg-[#face00] hover:bg-[#face00]/90 border-none"
                onClick={() => {
                  handlePublish();
                }}
              >

                {isChangingFromTemp ? 'Set Password & Publish' : hasPassword ? 'Continue' : 'Set Password'}
              </Button>
            </div>
          </div>
        </div>
      )}

      {publishing || publishStatus ? (
        <div className="fixed inset-0 bg-black bg-opacity-60 z-50 flex items-center justify-center">
          <div className="bg-white rounded-lg p-6 shadow-xl w-full max-w-md relative">
            <button
              onClick={() => {
                setPublishStatus(null);
                setPublishMessage('');
                setShowModal(false);
              }}
              className="absolute top-2 right-3 text-gray-400 hover:text-black text-2xl"
            >
              ×
            </button>

            {publishing && (
              <div className="flex flex-col items-center space-y-4">
                <div className="animate-spin rounded-full h-12 w-12 border-t-4 border-blue-500 border-solid" />
                <p className="text-gray-700">Publishing...</p>
              </div>
            )}

            {publishStatus === 'success' && (
              <div className="text-center space-y-4 z-1000">
                <h2 className="text-xl font-semibold text-green-600 flex items-center gap-2 justify-center">
                  <FontAwesomeIcon style={{ width: '25px', height: '25px' }} icon={faCheckCircle} />
                  Published!
                </h2>
                <p>{publishMessage}</p>
                <a
                  href={publishUrl + '?mode=tv'}
                  target="_blank"
                  className="text-blue-600 underline break-words"
                >
                  {publishUrl + '?mode=tv'}
                </a>
              </div>
            )}

            {publishStatus === 'error' && (
              <div className="text-center space-y-4">
                <h2 className="text-xl font-semibold text-red-600"><FontAwesomeIcon icon={faTimesCircle} className="text-2xl" /> Error</h2>
                <p>{publishMessage}</p>
              </div>
            )}
          </div>
        </div>
      ) : null}
    </div>

  )
}

