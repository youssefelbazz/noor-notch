export type NotchTab =
  | "prayer"
  | "dhikr"
  | "quran"
  | "radio"
  | "water"
  | "timer"
  | "clipboard"
  | "shelf"
  | "system";
export type PrayerSound = "raindrop" | "silent";

export interface ShelfFile {
  id: string;
  name: string;
  size: number;
  type: string;
  previewUrl?: string;
}
export type PrayerSubTab = "times" | "dhikr";
export type IslandStyle = "notch" | "island" | "auto";
export type OpenSize = "normal" | "compact" | "medium" | "large";
export type IslandTheme = "apple" | "liquid" | "midnight" | "light";

export interface CityOption {
  id: string;
  nameAr: string;
  nameEn: string;
  lat: number;
  lng: number;
  method: "Egyptian" | "UmmAlQura" | "MuslimWorldLeague" | "Dubai" | "Kuwait";
}

export interface QuranVerse {
  id: number;
  text: string;
  surah: string;
  ayah: number;
}

export interface DhikrItem {
  id: number;
  text: string;
  target: number;
  benefit: string;
}

export interface PrayerItem {
  key: "fajr" | "sunrise" | "dhuhr" | "asr" | "maghrib" | "isha";
  labelAr: string;
  time: Date;
  formattedTime: string;
  isNext: boolean;
  isPassed: boolean;
}

export interface SystemMetrics {
  cpu: number;
  gpu: number;
  ram: number;
  disk: number;
  downloadKbps: number;
  uploadKbps: number;
  pingMs: number;
}

export interface ClipboardEntry {
  id: string;
  text: string;
  timestamp: number;
}

export const ALL_TABS: NotchTab[] = [
  "prayer",
  "dhikr",
  "quran",
  "radio",
  "water",
  "timer",
  "clipboard",
  "shelf",
  "system",
];

export interface AppSettings {
  language: "ar" | "en";
  theme: "dark" | "light";
  islandTheme: IslandTheme;
  // macOS Dynamic Island settings (matched to reference screenshots)
  islandEnabled: boolean;
  style: IslandStyle;
  sizeWhenOpen: OpenSize;
  openOnHover: boolean;
  distanceFromTop: number; // 0..48 px
  islandScale: number; // 0.85..1.2
  notchPos: { x: number; y: number } | null;
  lightOutline: boolean;
  glassBackground: boolean;
  showNotifications: boolean;
  showCopiedToast: boolean;
  showVolumeInIsland: boolean;
  showBrightnessInIsland: boolean;
  islandSounds: boolean;
  enabledTabs: NotchTab[];
  tabOrder: NotchTab[];
  prayerSound: PrayerSound;
  toggleShortcut: string;
  // Noor Notch features
  cityId: string;
  customCity: CityOption | null;
  waterIntervalMin: number;
  waterGoalCups: number;
  waterSoundEnabled: boolean;
  verseIntervalMin: number;
  showVerseInPill: boolean;
  autoStart: boolean;
  pinnedOpen: boolean;
}

export const DEFAULT_SETTINGS: AppSettings = {
  language: "ar",
  theme: "dark",
  islandTheme: "apple",
  islandEnabled: true,
  style: "notch",
  sizeWhenOpen: "normal",
  openOnHover: true,
  distanceFromTop: 0,
  islandScale: 1,
  notchPos: null,
  lightOutline: false,
  glassBackground: false,
  showNotifications: true,
  showCopiedToast: true,
  showVolumeInIsland: true,
  showBrightnessInIsland: true,
  islandSounds: true,
  enabledTabs: [...ALL_TABS],
  tabOrder: [...ALL_TABS],
  prayerSound: "raindrop",
  toggleShortcut: "Ctrl+Alt+N",
  cityId: "cairo",
  customCity: null,
  waterIntervalMin: 45,
  waterGoalCups: 8,
  waterSoundEnabled: true,
  verseIntervalMin: 10,
  showVerseInPill: true,
  autoStart: false,
  pinnedOpen: false,
};
