import React, { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  BarChart3,
  BookOpen,
  Check,
  Download,
  Droplets,
  Folder,
  Moon,
  Paperclip,
  Radio,
  Settings,
  Sun,
  Timer,
  Volume2,
  X,
} from "lucide-react";
import { detectCityIdFromTimezone, getCityById } from "./data/cities";
import { QURAN_VERSES } from "./data/verses";
import {
  AppSettings,
  ClipboardEntry,
  DEFAULT_SETTINGS,
  NotchTab,
  ShelfFile,
  SystemMetrics,
} from "./types";
import { computePrayerSchedule, formatCountdown } from "./utils/prayer";
import {
  checkForUpdatesSafe,
  fetchSystemMetrics,
  getNotchPositionInfoSafe,
  isTauriEnv,
  playSoftChime,
  quitAppSafe,
  readClipboardSafe,
  registerGlobalShortcutSafe,
  resetNotchPositionSafe,
  sendNativeNotificationSafe,
  setAutoStartSafe,
  setWindowModeSafe,
  startNotchMoveSafe,
  syncAutoStartSafe,
  updateHitRectSafe,
  UpdateCheckResult,
} from "./utils/tauriBridge";
import { PrayerTab } from "./components/PrayerTab";
import { DhikrTab } from "./components/DhikrTab";
import { SystemTab } from "./components/SystemTab";
import { WaterTab } from "./components/WaterTab";
import { TimerTab } from "./components/TimerTab";
import { QuranTab } from "./components/QuranTab";
import { RADIO_STATIONS, RadioTab } from "./components/RadioTab";
import { ClipboardTab } from "./components/ClipboardTab";
import { ShelfTab } from "./components/ShelfTab";
import { SettingsModal } from "./components/SettingsModal";
import { WelcomeModal } from "./components/WelcomeModal";

const SETTINGS_KEY = "noor-notch-apple-v5";
const AUTOSTART_MIGRATION_KEY = "noor-notch-autostart-default-on-v1";
const WELCOME_KEY = "noor-notch-welcome-seen-v1";
const WATER_KEY = "noor-notch-water-v1";

function loadSettings(): AppSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) {
      localStorage.setItem(AUTOSTART_MIGRATION_KEY, "1");
      return { ...DEFAULT_SETTINGS, cityId: detectCityIdFromTimezone(), autoStart: true };
    }
    const merged = { ...DEFAULT_SETTINGS, ...JSON.parse(raw) } as AppSettings;
    // One-time upgrade so users from older builds (where default was false) get auto-start enabled once.
    if (!localStorage.getItem(AUTOSTART_MIGRATION_KEY)) {
      merged.autoStart = true;
      localStorage.setItem(AUTOSTART_MIGRATION_KEY, "1");
      localStorage.setItem(SETTINGS_KEY, JSON.stringify(merged));
    }
    if (!["apple", "liquid", "midnight", "light"].includes(merged.islandTheme)) {
      merged.islandTheme = DEFAULT_SETTINGS.islandTheme;
    }
    if (!["raindrop", "silent"].includes(merged.prayerSound)) {
      merged.prayerSound = "raindrop";
    }
    return merged;
  } catch {
    return { ...DEFAULT_SETTINGS, cityId: detectCityIdFromTimezone(), autoStart: true };
  }
}

function getTodayKey(): string {
  return new Date().toISOString().slice(0, 10);
}

function loadWaterCups(): number {
  try {
    const raw = localStorage.getItem(WATER_KEY);
    if (!raw) return 0;
    const parsed = JSON.parse(raw) as { date: string; cups: number };
    return parsed.date === getTodayKey() ? parsed.cups : 0;
  } catch {
    return 0;
  }
}

export default function App() {
  const inTauri = isTauriEnv();
  const [settings, setSettings] = useState<AppSettings>(loadSettings);
  const [expanded, setExpanded] = useState<boolean>(settings.pinnedOpen || !inTauri);
  const [settingsOpen, setSettingsOpen] = useState<boolean>(false);
  const [showWelcome, setShowWelcome] = useState<boolean>(() => {
    try {
      return !localStorage.getItem(WELCOME_KEY);
    } catch {
      return true;
    }
  });
  const dismissWelcome = () => {
    setShowWelcome(false);
    try {
      localStorage.setItem(WELCOME_KEY, "1");
    } catch {
      // ignore
    }
  };
  const [activeTab, setActiveTab] = useState<NotchTab>("prayer");
  const [now, setNow] = useState<Date>(() => new Date());

  const [cupsToday, setCupsToday] = useState<number>(loadWaterCups);
  const [waterAlertActive, setWaterAlertActive] = useState<boolean>(false);
  const [prayerAlertName, setPrayerAlertName] = useState<string | null>(null);
  const lastNotifiedPrayerRef = useRef<string>("");
  const [availableUpdate, setAvailableUpdate] = useState<UpdateCheckResult | null>(null);
  const [installingUpdate, setInstallingUpdate] = useState<boolean>(false);
  const [updateStatusMsg, setUpdateStatusMsg] = useState<string | null>(null);
  const [updateBannerDismissed, setUpdateBannerDismissed] = useState<boolean>(false);
  const lastNotifiedUpdateRef = useRef<string>("");
  const [nextWaterAt, setNextWaterAt] = useState<number>(
    () => Date.now() + loadSettings().waterIntervalMin * 60 * 1000
  );

  const [verseIndex, setVerseIndex] = useState<number>(0);
  const [verseShowSeq, setVerseShowSeq] = useState<number>(0);
  const [pillMode, setPillMode] = useState<"status" | "verse">("status");
  const verseTimerRef = useRef<number | null>(null);

  const clearVerseTimer = () => {
    if (verseTimerRef.current !== null) {
      window.clearTimeout(verseTimerRef.current);
      verseTimerRef.current = null;
    }
  };

  const dismissVerseAlert = () => {
    clearVerseTimer();
    setPillMode("status");
  };

  const showVersePill = () => {
    clearVerseTimer();
    setVerseShowSeq((s) => s + 1);
    setPillMode("verse");
    verseTimerRef.current = window.setTimeout(() => {
      setPillMode("status");
      verseTimerRef.current = null;
    }, 15000);
  };

  // Persistent Quran Radio state (keeps playing across tabs & when collapsed!)
  const radioAudioRef = useRef<HTMLAudioElement | null>(null);
  const [radioStationIdx, setRadioStationIdx] = useState<number>(0);
  const [radioPlaying, setRadioPlaying] = useState<boolean>(false);
  const [radioLoading, setRadioLoading] = useState<boolean>(false);
  const [radioError, setRadioError] = useState<string | null>(null);
  const [radioVolume, setRadioVolume] = useState<number>(0.8);

  useEffect(() => {
    if (radioAudioRef.current) radioAudioRef.current.volume = radioVolume;
  }, [radioVolume]);

  const disconnectRadioStream = (el: HTMLAudioElement | null) => {
    if (!el) return;
    el.pause();
    el.removeAttribute("src");
    el.load(); // Forces the browser/WebView to immediately drop the live HTTP stream (0 KB/s)
  };

  useEffect(() => {
    return () => disconnectRadioStream(radioAudioRef.current);
  }, []);

  const toggleRadioPlay = async () => {
    setRadioError(null);
    const el = radioAudioRef.current;
    if (!el) return;
    if (radioPlaying) {
      disconnectRadioStream(el);
      setRadioPlaying(false);
      return;
    }
    try {
      setRadioLoading(true);
      const url = RADIO_STATIONS[radioStationIdx].url;
      el.src = url;
      await el.play();
      setRadioPlaying(true);
    } catch {
      disconnectRadioStream(el);
      setRadioError("تعذّر تشغيل البث — تأكد من الاتصال بالإنترنت");
      setRadioPlaying(false);
    } finally {
      setRadioLoading(false);
    }
  };

  const switchRadioStation = async (idx: number) => {
    setRadioStationIdx(idx);
    setRadioError(null);
    const el = radioAudioRef.current;
    if (!el) return;
    const wasPlaying = radioPlaying;
    disconnectRadioStream(el);
    if (wasPlaying) {
      try {
        setRadioLoading(true);
        el.src = RADIO_STATIONS[idx].url;
        await el.play();
        setRadioPlaying(true);
      } catch {
        disconnectRadioStream(el);
        setRadioError("تعذّر تشغيل البث");
        setRadioPlaying(false);
      } finally {
        setRadioLoading(false);
      }
    }
  };

  // Apple Timer + Pomodoro state (persists while collapsed and displays alongside prayer/CPU/RAM)
  const [timerTotalSec, setTimerTotalSec] = useState<number>(0);
  const [timerRemainingSec, setTimerRemainingSec] = useState<number>(0);
  const [timerRunning, setTimerRunning] = useState<boolean>(false);
  const [timerDoneAlert, setTimerDoneAlert] = useState<boolean>(false);
  const [pomodoroPhase, setPomodoroPhase] = useState<"focus" | "break" | null>(null);

  const startTimer = (seconds: number, phase: "focus" | "break" | null = null) => {
    setTimerTotalSec(seconds);
    setTimerRemainingSec(seconds);
    setPomodoroPhase(phase);
    setTimerRunning(true);
    setTimerDoneAlert(false);
  };

  const adjustTimer = (deltaSeconds: number) => {
    setTimerRemainingSec((prev) => Math.max(0, prev + deltaSeconds));
    setTimerTotalSec((prev) => Math.max(prev + deltaSeconds, timerRemainingSec + deltaSeconds, 60));
  };

  const stopTimer = () => {
    setTimerRunning(false);
    setTimerRemainingSec(0);
    setTimerTotalSec(0);
    setPomodoroPhase(null);
    setTimerDoneAlert(false);
  };

  useEffect(() => {
    if (!timerRunning) return;
    const id = window.setInterval(() => {
      setTimerRemainingSec((prev) => {
        if (prev <= 1) {
          if (settings.islandSounds) playSoftChime();
          if (pomodoroPhase === "focus") {
            setPomodoroPhase("break");
            setTimerTotalSec(5 * 60);
            void sendNativeNotificationSafe("وقت الاستراحة", "أنهيت 25 دقيقة تركيز — استرح 5 دقائق");
            return 5 * 60;
          }
          if (pomodoroPhase === "break") {
            setPomodoroPhase("focus");
            setTimerTotalSec(25 * 60);
            void sendNativeNotificationSafe("عودة للتركيز", "انتهت الاستراحة — بدأت جلسة 25 دقيقة");
            return 25 * 60;
          }
          setTimerRunning(false);
          setTimerDoneAlert(true);
          void sendNativeNotificationSafe("انتهى المؤقت", "انتهت مدة المؤقت الذي قمت بضبطه");
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [timerRunning, pomodoroPhase, settings.islandSounds]);

  const formatTimerCompact = (sec: number) => {
    const safe = Math.max(0, Math.floor(sec));
    const h = Math.floor(safe / 3600);
    const m = Math.floor((safe % 3600) / 60);
    const s = safe % 60;
    const pad = (n: number) => String(n).padStart(2, "0");
    return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
  };

  const [metrics, setMetrics] = useState<SystemMetrics>({
    cpu: 15,
    gpu: 12,
    ram: 39,
    disk: 64,
    downloadKbps: 120,
    uploadKbps: 38,
    pingMs: 52,
  });

  const [history, setHistory] = useState<{
    cpu: number[];
    gpu: number[];
    ram: number[];
    net: number[];
  }>({
    cpu: [12, 14, 13, 16, 14, 19, 15, 17, 15],
    gpu: [10, 12, 11, 14, 13, 12, 15, 11, 12],
    ram: [37, 38, 38, 38, 39, 39, 39, 39, 39],
    net: [280, 120, 45, 22, 60, 18, 30, 15, 12],
  });

  // Clipboard (Paperclip) & File Shelf state
  const [clipboardEntries, setClipboardEntries] = useState<ClipboardEntry[]>([]);
  const [shelfFiles, setShelfFiles] = useState<ShelfFile[]>([]);
  const [contextMenu, setContextMenu] = useState<{ x: number; y: number } | null>(null);
  const contextMenuRef = useRef<HTMLDivElement | null>(null);
  const [hasCustomPos, setHasCustomPos] = useState<boolean>(false);
  const [isDetachedFromTop, setIsDetachedFromTop] = useState<boolean>(false);
  const [previewPos, setPreviewPos] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const suppressNextClickRef = useRef<boolean>(false);
  const dragCleanupRef = useRef<(() => void) | null>(null);
  const [copiedNotice, setCopiedNotice] = useState<boolean>(false);
  const [volumeLevel, setVolumeLevel] = useState<number>(65);
  const [volumeHudVisible, setVolumeHudVisible] = useState<boolean>(false);
  const [brightnessLevel, setBrightnessLevel] = useState<number>(80);
  const [brightnessHudVisible, setBrightnessHudVisible] = useState<boolean>(false);
  const copiedTimerRef = useRef<number | null>(null);
  const volumeTimerRef = useRef<number | null>(null);
  const brightnessTimerRef = useRef<number | null>(null);
  const lastClipRef = useRef<string>("");

  const triggerCopiedNotice = () => {
    if (!settings.showCopiedToast) return;
    setCopiedNotice(true);
    if (copiedTimerRef.current) window.clearTimeout(copiedTimerRef.current);
    copiedTimerRef.current = window.setTimeout(() => setCopiedNotice(false), 1800);
  };

  const triggerVolumeHud = (nextLevel: number) => {
    const clamped = Math.min(100, Math.max(0, nextLevel));
    setVolumeLevel(clamped);
    if (!settings.showVolumeInIsland) return;
    setBrightnessHudVisible(false);
    setVolumeHudVisible(true);
    if (volumeTimerRef.current) window.clearTimeout(volumeTimerRef.current);
    volumeTimerRef.current = window.setTimeout(() => setVolumeHudVisible(false), 2000);
  };

  const triggerBrightnessHud = (nextLevel: number) => {
    const clamped = Math.min(100, Math.max(0, nextLevel));
    setBrightnessLevel(clamped);
    if (!settings.showBrightnessInIsland) return;
    setVolumeHudVisible(false);
    setBrightnessHudVisible(true);
    if (brightnessTimerRef.current) window.clearTimeout(brightnessTimerRef.current);
    brightnessTimerRef.current = window.setTimeout(
      () => setBrightnessHudVisible(false),
      2000
    );
  };

  // Listen to browser copy events so "Copied" notice AND Clipboard history capture instantly in preview
  useEffect(() => {
    const onCopy = () => {
      const selected = window.getSelection()?.toString().trim();
      if (selected) {
        addClipboardText(selected);
      } else {
        triggerCopiedNotice();
      }
    };
    document.addEventListener("copy", onCopy);
    return () => document.removeEventListener("copy", onCopy);
  }, [settings.showCopiedToast]);
  const leaveTimerRef = useRef<number | null>(null);

  const cancelLeaveTimer = () => {
    if (leaveTimerRef.current !== null) {
      window.clearTimeout(leaveTimerRef.current);
      leaveTimerRef.current = null;
    }
  };

  const notchBoxRef = useRef<HTMLDivElement | null>(null);
  const wasModalRef = useRef<boolean>(true);

  // Close right-click context menu on outside click or Escape
  useEffect(() => {
    if (!contextMenu) return;
    const onDown = (e: MouseEvent) => {
      if (contextMenuRef.current && !contextMenuRef.current.contains(e.target as Node)) {
        setContextMenu(null);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setContextMenu(null);
    };
    window.addEventListener("mousedown", onDown);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("mousedown", onDown);
      window.removeEventListener("keydown", onKey);
    };
  }, [contextMenu]);

  // Sync the live pixel bounding box to Rust for seamless click-through on empty areas!
  useEffect(() => {
    if (!inTauri || showWelcome || settingsOpen) return;
    const syncRect = () => {
      const el = notchBoxRef.current;
      if (!el) return;
      let r = el.getBoundingClientRect();
      let left = r.left;
      let top = r.top;
      let right = r.right;
      let bottom = r.bottom;
      // Include open right-click context menu inside interactive hit rect!
      if (contextMenuRef.current) {
        const mr = contextMenuRef.current.getBoundingClientRect();
        left = Math.min(left, mr.left);
        top = Math.min(top, mr.top);
        right = Math.max(right, mr.right);
        bottom = Math.max(bottom, mr.bottom);
      }
      void updateHitRectSafe(left, top, right, bottom);
    };
    syncRect();
    const ro = new ResizeObserver(syncRect);
    if (notchBoxRef.current) ro.observe(notchBoxRef.current);
    const id = window.setInterval(syncRect, 120);
    return () => {
      ro.disconnect();
      window.clearInterval(id);
    };
  }, [inTauri, expanded, contextMenu, showWelcome, settingsOpen, pillMode, settings.style, settings.distanceFromTop, settings.islandScale, settings.sizeWhenOpen]);

  const hasActivePillAlert =
    (Boolean(prayerAlertName) ||
      waterAlertActive ||
      timerDoneAlert ||
      (pillMode === "verse" && settings.showVerseInPill)) &&
    settings.showNotifications;

  const handlePointerEnter = () => {
    cancelLeaveTimer();
    // Keep the collapsed bar steady while an actionable alert ("تم") is showing
    if (settings.openOnHover && !settingsOpen && !hasActivePillAlert) {
      setExpanded(true);
    }
  };

  const handlePointerLeave = () => {
    if (!settings.openOnHover || settings.pinnedOpen || settingsOpen) return;
    cancelLeaveTimer();
    leaveTimerRef.current = window.setTimeout(() => {
      setExpanded(false);
    }, 220);
  };

  useEffect(() => {
    return () => {
      cancelLeaveTimer();
      clearVerseTimer();
    };
  }, []);

  const addClipboardText = (text: string) => {
    setClipboardEntries((prev) => {
      const filtered = prev.filter((item) => item.text !== text);
      return [{ id: `${Date.now()}`, text, timestamp: Date.now() }, ...filtered].slice(0, 20);
    });
    triggerCopiedNotice();
  };

  const addShelfFiles = (fileList: FileList) => {
    const additions: ShelfFile[] = Array.from(fileList).map((f) => ({
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      name: f.name,
      size: f.size,
      type: f.type,
      previewUrl: f.type.startsWith("image/") ? URL.createObjectURL(f) : undefined,
    }));
    setShelfFiles((prev) => [...additions, ...prev].slice(0, 18));
  };

  // Auto-poll clipboard in Tauri desktop app
  useEffect(() => {
    if (!inTauri) return;
    const id = setInterval(async () => {
      const text = await readClipboardSafe();
      if (text && text !== lastClipRef.current) {
        lastClipRef.current = text;
        addClipboardText(text);
      }
    }, 2000);
    return () => clearInterval(id);
  }, [inTauri]);

  const city = useMemo(
    () => settings.customCity ?? getCityById(settings.cityId),
    [settings.cityId, settings.customCity]
  );
  const schedule = useMemo(() => computePrayerSchedule(city, now), [city, now]);
  const currentVerse = QURAN_VERSES[verseIndex];

  const updateSettings = (patch: Partial<AppSettings>) => {
    setSettings((prev) => {
      const next = { ...prev, ...patch };
      localStorage.setItem(SETTINGS_KEY, JSON.stringify(next));
      if (patch.waterIntervalMin !== undefined) {
        setNextWaterAt(Date.now() + patch.waterIntervalMin * 60 * 1000);
      }
      if (patch.autoStart !== undefined) {
        void setAutoStartSafe(patch.autoStart);
      }
      if (patch.toggleShortcut !== undefined) {
        void registerGlobalShortcutSafe(patch.toggleShortcut);
      }
      return next;
    });
  };

  // Sync saved notch position state & listen for live updates from Rust drag/reset
  useEffect(() => {
    void getNotchPositionInfoSafe().then((info) => {
      setHasCustomPos(info.isCustom);
      setIsDetachedFromTop(info.isDetached);
    });
    if (!inTauri) return;
    let unlisten: (() => void) | undefined;
    import("@tauri-apps/api/event").then(({ listen }) => {
      listen<{ isCustom: boolean; isDetached: boolean }>(
        "notch-position-changed",
        (ev) => {
          setHasCustomPos(ev.payload.isCustom);
          setIsDetachedFromTop(ev.payload.isDetached);
          window.setTimeout(() => {
            suppressNextClickRef.current = false;
          }, 80);
        }
      ).then((fn) => {
        unlisten = fn;
      });
    });
    return () => {
      if (unlisten) unlisten();
      if (dragCleanupRef.current) dragCleanupRef.current();
    };
  }, [inTauri]);

  const handleNotchPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 || settings.positionLocked || settingsOpen || showWelcome) return;
    const target = e.target as HTMLElement | null;
    if (target?.closest("button, input, select, textarea, a, [role='slider']")) return;

    const startX = e.clientX;
    const startY = e.clientY;
    const startPreviewX = previewPos.x;
    const startPreviewY = previewPos.y;
    let started = false;

    const onMove = (ev: PointerEvent) => {
      const dx = ev.clientX - startX;
      const dy = ev.clientY - startY;
      if (!started) {
        if (Math.hypot(dx, dy) < 6) return;
        started = true;
        suppressNextClickRef.current = true;
        cancelLeaveTimer();
        if (inTauri) {
          cleanup();
          void startNotchMoveSafe();
          return;
        }
      }
      if (!inTauri) {
        const nx = startPreviewX + dx;
        const ny = Math.max(0, startPreviewY + dy);
        setPreviewPos({ x: nx, y: ny });
        setHasCustomPos(nx !== 0 || ny !== 0);
        setIsDetachedFromTop(ny > 8);
      }
    };

    const cleanup = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      dragCleanupRef.current = null;
    };

    const onUp = () => {
      cleanup();
      if (started) {
        window.setTimeout(() => {
          suppressNextClickRef.current = false;
        }, 80);
      }
    };

    if (dragCleanupRef.current) dragCleanupRef.current();
    dragCleanupRef.current = cleanup;
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  };

  const notifyAvailableUpdate = (res: UpdateCheckResult) => {
    if (!res.available || !res.version) return;
    setAvailableUpdate(res);
    setUpdateBannerDismissed(false);
    setUpdateStatusMsg(null);
    if (lastNotifiedUpdateRef.current !== res.version) {
      lastNotifiedUpdateRef.current = res.version;
      if (settings.islandSounds) playSoftChime();
      void sendNativeNotificationSafe(
        settings.language === "ar"
          ? `تحديث جديد متاح لـ Noor Notch (v${res.version})`
          : `Noor Notch update available (v${res.version})`,
        settings.language === "ar"
          ? "افتح النوتش واضغط «تحديث الآن» لتثبيت أحدث إصدار تلقائيًا."
          : "Open the notch and click “Update now” to install automatically."
      );
    }
  };

  const handleInstallUpdate = async () => {
    if (!availableUpdate?.install || installingUpdate) return;
    setInstallingUpdate(true);
    setUpdateStatusMsg(
      settings.language === "ar"
        ? `جاري تنزيل وتثبيت التحديث v${availableUpdate.version}...`
        : `Downloading & installing v${availableUpdate.version}...`
    );
    try {
      await availableUpdate.install();
    } catch {
      setUpdateStatusMsg(
        settings.language === "ar" ? "تعذّر تثبيت التحديث" : "Update failed"
      );
    } finally {
      setInstallingUpdate(false);
    }
  };

  const triggerTestUpdateAlert = () => {
    lastNotifiedUpdateRef.current = "";
    const demoVer = "1.0.7";
    const demoUpdate: UpdateCheckResult = {
      available: true,
      version: demoVer,
      body: "Demo local update preview",
      install: async () => {
        await new Promise((r) => window.setTimeout(r, 1400));
        setUpdateStatusMsg(
          settings.language === "ar"
            ? "اكتملت التجربة ✓ — في النسخة الرسمية سيثبّت ويعيد التشغيل تلقائيًا"
            : "Preview complete ✓ — real build installs & relaunches automatically"
        );
        window.setTimeout(() => {
          setAvailableUpdate(null);
          setUpdateStatusMsg(null);
          setUpdateBannerDismissed(false);
        }, 2800);
      },
    };
    notifyAvailableUpdate(demoUpdate);
  };

  // Silent background update check on app boot (after 5s) and every 6 hours
  useEffect(() => {
    if (!inTauri) return;
    let cancelled = false;
    const checkNow = async () => {
      const res = await checkForUpdatesSafe();
      if (!cancelled && res.available && res.version) {
        notifyAvailableUpdate(res);
      }
    };
    const bootTimer = window.setTimeout(() => void checkNow(), 5000);
    const intervalId = window.setInterval(() => void checkNow(), 6 * 60 * 60 * 1000);
    return () => {
      cancelled = true;
      window.clearTimeout(bootTimer);
      window.clearInterval(intervalId);
    };
  }, [inTauri]);

  // Sync Windows Startup preference on every app boot (enabled by default unless user turned it off)
  useEffect(() => {
    void syncAutoStartSafe(settings.autoStart);
  }, []);

  // Register global shortcut on startup & listen for toggle events (Tauri + browser)
  useEffect(() => {
    void registerGlobalShortcutSafe(settings.toggleShortcut);

    if (inTauri) {
      let unlisten: (() => void) | undefined;
      import("@tauri-apps/api/event").then(({ listen }) => {
        listen("toggle-notch", () => {
          cancelLeaveTimer();
          setExpanded((v) => !v);
        }).then((fn) => {
          unlisten = fn;
        });
      });
      return () => {
        if (unlisten) unlisten();
      };
    }

    if (!settings.toggleShortcut || settingsOpen) return;
    const expected = settings.toggleShortcut.toLowerCase();
    const onKeyDown = (e: KeyboardEvent) => {
      if (["Control", "Shift", "Alt", "Meta"].includes(e.key)) return;
      const parts: string[] = [];
      if (e.ctrlKey || e.metaKey) parts.push("ctrl");
      if (e.altKey) parts.push("alt");
      if (e.shiftKey) parts.push("shift");
      const key = e.key === " " ? "space" : e.key.toLowerCase();
      parts.push(key);
      if (parts.join("+") === expected) {
        e.preventDefault();
        cancelLeaveTimer();
        setExpanded((v) => !v);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [settings.toggleShortcut, settingsOpen, inTauri]);

  // Close Settings automatically when clicking anywhere outside (Tauri blur event)
  useEffect(() => {
    if (!settingsOpen || !inTauri) return;
    const openedAt = Date.now();
    const onBlur = () => {
      if (Date.now() - openedAt < 450) return;
      closeSettings();
    };
    window.addEventListener("blur", onBlur);
    return () => window.removeEventListener("blur", onBlur);
  }, [settingsOpen, inTauri]);

  useEffect(() => {
    if (showWelcome) {
      wasModalRef.current = true;
      void setWindowModeSafe("welcome");
      return;
    }
    if (settingsOpen) {
      wasModalRef.current = true;
      void setWindowModeSafe("modal");
      return;
    }
    if (wasModalRef.current || !inTauri) {
      wasModalRef.current = false;
      void setWindowModeSafe("notch");
    }
  }, [settingsOpen, showWelcome, inTauri]);

  useEffect(() => {
    const id = setInterval(() => {
      const current = new Date();
      setNow(current);

      if (current.getTime() >= nextWaterAt) {
        setWaterAlertActive(true);
        if (settings.islandSounds) playSoftChime();
        setNextWaterAt(current.getTime() + settings.waterIntervalMin * 60 * 1000);
      }
    }, 1000);
    return () => clearInterval(id);
  }, [nextWaterAt, settings.waterIntervalMin, settings.islandSounds]);

  useEffect(() => {
    const intervalMs = Math.max(1, settings.verseIntervalMin) * 60 * 1000;
    const id = setInterval(() => {
      setVerseIndex((i) => {
        const nextIdx = (i + 1) % QURAN_VERSES.length;
        const nextVerse = QURAN_VERSES[nextIdx];
        if (settings.showVerseInPill && settings.showNotifications) {
          showVersePill();
          if (settings.islandSounds) playSoftChime();
          void sendNativeNotificationSafe(
            `آية قرآنية • سورة ${nextVerse.surah}`,
            `﴿ ${nextVerse.text} ﴾`
          );
        }
        return nextIdx;
      });
    }, intervalMs);
    return () => clearInterval(id);
  }, [settings.verseIntervalMin, settings.showVerseInPill, settings.showNotifications, settings.islandSounds]);

  useEffect(() => {
    const poll = async () => {
      const data = await fetchSystemMetrics();
      setMetrics(data);
      setHistory((prev) => ({
        cpu: [...prev.cpu.slice(-11), data.cpu],
        gpu: [...prev.gpu.slice(-11), data.gpu],
        ram: [...prev.ram.slice(-11), data.ram],
        net: [...prev.net.slice(-11), Math.max(0, data.downloadKbps)],
      }));
    };
    void poll();
    const id = setInterval(poll, 2000);
    return () => clearInterval(id);
  }, []);

  const closeSettings = () => {
    cancelLeaveTimer();
    setSettingsOpen(false);
    setExpanded(false);
  };

  const playPrayerAlertSound = () => {
    if (!settings.islandSounds || settings.prayerSound === "silent") return;
    playSoftChime();
  };

  // Detect when an obligatory prayer time arrives and notify once
  useEffect(() => {
    const todayStr = now.toISOString().slice(0, 10);
    for (const p of schedule.prayers) {
      if (p.key === "sunrise") continue;
      const diffMs = now.getTime() - p.time.getTime();
      const notifId = `${todayStr}-${p.key}`;
      if (diffMs >= 0 && diffMs < 60_000 && lastNotifiedPrayerRef.current !== notifId) {
        lastNotifiedPrayerRef.current = notifId;
        setPrayerAlertName(p.labelAr);
        playPrayerAlertSound();
        void sendNativeNotificationSafe(
          "حان وقت الصلاة",
          `حان الآن وقت صلاة ${p.labelAr} (${p.formattedTime})`
        );
        break;
      }
    }
  }, [now, schedule.prayers, settings.islandSounds, settings.prayerSound]);

  const handleTestPrayerAlert = () => {
    setPrayerAlertName(schedule.nextPrayer.labelAr);
    playPrayerAlertSound();
    void sendNativeNotificationSafe(
      "حان وقت الصلاة",
      `حان الآن وقت صلاة ${schedule.nextPrayer.labelAr}`
    );
    setExpanded(false);
  };

  const handleDrinkCup = () => {
    setCupsToday((prev) => {
      const next = prev + 1;
      localStorage.setItem(
        WATER_KEY,
        JSON.stringify({ date: getTodayKey(), cups: next })
      );
      return next;
    });
    setWaterAlertActive(false);
    setNextWaterAt(Date.now() + settings.waterIntervalMin * 60 * 1000);
  };

  const handleResetCups = () => {
    setCupsToday(0);
    localStorage.setItem(WATER_KEY, JSON.stringify({ date: getTodayKey(), cups: 0 }));
  };

  const handleTestWaterAlert = () => {
    setWaterAlertActive(true);
    if (settings.islandSounds) playSoftChime();
    setExpanded(false);
  };

  const nextWaterMs = Math.max(0, nextWaterAt - now.getTime());

  const allTabs: Array<{ id: NotchTab; icon: React.ReactNode; label: string }> = [
    { id: "prayer", icon: <Moon className="w-[15px] h-[15px]" strokeWidth={1.9} />, label: "الصلاة" },
    {
      id: "dhikr",
      icon: (
        <svg className="w-[15px] h-[15px]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="12" cy="5" r="2" />
          <circle cx="17.5" cy="8.5" r="2" />
          <circle cx="17.5" cy="14.5" r="2" />
          <circle cx="12" cy="18" r="2" />
          <circle cx="6.5" cy="14.5" r="2" />
          <circle cx="6.5" cy="8.5" r="2" />
          <path d="M12 20v2.5" />
        </svg>
      ),
      label: "الأذكار",
    },
    { id: "quran", icon: <BookOpen className="w-[15px] h-[15px]" strokeWidth={1.9} />, label: "القرآن" },
    { id: "radio", icon: <Radio className="w-[15px] h-[15px]" strokeWidth={1.9} />, label: "إذاعة القرآن" },
    { id: "water", icon: <Droplets className="w-[15px] h-[15px]" strokeWidth={1.9} />, label: "المياه" },
    { id: "timer", icon: <Timer className="w-[15px] h-[15px]" strokeWidth={1.9} />, label: "المؤقت" },
    { id: "clipboard", icon: <Paperclip className="w-[15px] h-[15px]" strokeWidth={1.9} />, label: "Clipboard" },
    { id: "shelf", icon: <Folder className="w-[15px] h-[15px]" strokeWidth={1.9} />, label: "Shelf" },
    { id: "system", icon: <BarChart3 className="w-[15px] h-[15px]" strokeWidth={2} />, label: "System" },
  ];

  const tabs = allTabs
    .filter((t) => settings.enabledTabs.includes(t.id))
    .sort((a, b) => {
      const ia = settings.tabOrder.indexOf(a.id);
      const ib = settings.tabOrder.indexOf(b.id);
      return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
    });

  // If user removes the currently active tab, jump to the first remaining tab
  useEffect(() => {
    if (tabs.length > 0 && !settings.enabledTabs.includes(activeTab)) {
      setActiveTab(tabs[0].id);
    }
  }, [settings.enabledTabs, activeTab, tabs]);

  // Style & size calculations from macOS Settings
  const isNotchStyle = settings.style === "notch" && !isDetachedFromTop;
  const shouldHideAuto =
    settings.style === "auto" &&
    !expanded &&
    !waterAlertActive &&
    pillMode !== "verse" &&
    !settingsOpen;

  const isShowingVersePill =
    !expanded &&
    pillMode === "verse" &&
    settings.showVerseInPill &&
    settings.showNotifications &&
    !brightnessHudVisible &&
    !volumeHudVisible &&
    !copiedNotice &&
    !timerDoneAlert &&
    !prayerAlertName &&
    !waterAlertActive;

  const openWidthClass =
    settings.sizeWhenOpen === "compact"
      ? "w-[330px]"
      : settings.sizeWhenOpen === "medium"
      ? "w-[420px]"
      : settings.sizeWhenOpen === "large"
      ? "w-[540px]"
      : "w-[396px]";

  const outlineClass = settings.lightOutline
    ? isNotchStyle
      ? "apple-notch-outline-notch"
      : "apple-notch-outline"
    : "";

  const glassClass = settings.glassBackground ? "apple-notch-glass" : "";
  const earFill =
    settings.glassBackground || settings.islandTheme === "liquid"
      ? "rgba(255, 255, 255, 0.14)"
      : settings.islandTheme === "light"
      ? "#ffffff"
      : settings.islandTheme === "midnight"
      ? "#0b1633"
      : "#000000";
  const topOffset = isNotchStyle ? 0 : Math.max(8, settings.distanceFromTop + 8);

  return (
    <div
      className={`w-full h-full flex flex-col items-center justify-start pt-0 select-none ${
        inTauri ? "in-tauri bg-transparent" : "apple-preview-bg"
      }`}
    >
      {/* Persistent hidden audio element for Quran Radio */}
      <audio ref={radioAudioRef} preload="none" />

      {/* Dynamic Island / MacBook Notch (hidden only while centered modal is open inside Tauri) */}
      {settings.islandEnabled &&
        !shouldHideAuto &&
        !(inTauri && (showWelcome || settingsOpen)) && (
        <div
          className="relative inline-flex items-start justify-center"
          style={{
            marginTop: topOffset,
            transform: inTauri
              ? `scale(${settings.islandScale})`
              : `translate(${previewPos.x}px, ${previewPos.y}px) scale(${settings.islandScale})`,
            transformOrigin: "top center",
            transition: inTauri
              ? "margin-top 260ms cubic-bezier(0.25, 0.9, 0.3, 1), transform 260ms cubic-bezier(0.25, 0.9, 0.3, 1)"
              : "margin-top 260ms cubic-bezier(0.25, 0.9, 0.3, 1)",
          }}
        >
          {/* Concave ears only in Notch mode */}
          {isNotchStyle && (
            <>
              <svg
                className="apple-notch-ear apple-notch-ear-left"
                viewBox="0 0 20 20"
                fill="none"
                aria-hidden="true"
              >
                <path d="M20 0H0C11.0457 0 20 8.9543 20 20V0Z" fill={earFill} />
              </svg>
              <svg
                className="apple-notch-ear apple-notch-ear-right"
                viewBox="0 0 20 20"
                fill="none"
                aria-hidden="true"
              >
                <path d="M20 0H0C11.0457 0 20 8.9543 20 20V0Z" fill={earFill} />
              </svg>
            </>
          )}

          {/* Body — always fixed at top-center, exact same 60fps browser transitions inside Tauri */}
          <div
            ref={notchBoxRef}
            data-island-theme={settings.islandTheme}
            onMouseEnter={handlePointerEnter}
            onMouseLeave={handlePointerLeave}
            onPointerDown={handleNotchPointerDown}
            onContextMenu={(e) => {
              e.preventDefault();
              e.stopPropagation();
              cancelLeaveTimer();
              const maxX = Math.max(8, window.innerWidth - 210);
              const maxY = Math.max(8, window.innerHeight - 290);
              setContextMenu({
                x: Math.min(e.clientX, maxX),
                y: Math.min(e.clientY, maxY),
              });
            }}
            className={`apple-notch ${glassClass} ${outlineClass} relative overflow-hidden ${
              expanded
                ? `${openWidthClass} max-w-[94vw] max-h-[280px] ${
                    isNotchStyle ? "rounded-b-[28px] rounded-t-none" : "rounded-[26px]"
                  } px-4 pt-2 pb-4`
                : isShowingVersePill
                ? `w-[390px] max-w-[92vw] max-h-[155px] ${
                    isNotchStyle ? "rounded-b-[22px] rounded-t-none" : "rounded-[24px]"
                  } px-4 py-3 cursor-pointer`
                : `min-w-[300px] max-h-[38px] ${
                    isNotchStyle ? "rounded-b-[16px] rounded-t-none" : "rounded-[19px]"
                  } px-4 py-1.5 cursor-pointer`
            }`}
          >
            {/* Shrinking perimeter countdown border while a Quran verse is showing */}
            {isShowingVersePill && (
              <svg
                key={`verse-ring-${verseIndex}-${verseShowSeq}`}
                className="pointer-events-none absolute inset-0 w-full h-full z-30"
                aria-hidden="true"
              >
                <rect
                  x="1"
                  y="1"
                  width="calc(100% - 2px)"
                  height="calc(100% - 2px)"
                  rx={isNotchStyle ? 21 : 23}
                  ry={isNotchStyle ? 21 : 23}
                  fill="none"
                  pathLength={100}
                  stroke={settings.islandTheme === "light" ? "#0a84ff" : "#f5d58c"}
                  strokeWidth="2"
                  strokeLinecap="round"
                  className="verse-border-progress"
                />
              </svg>
            )}
            {/* Collapsed Pill */}
            {!expanded && (
              <div
                key="pill"
                onClick={() => {
                  if (suppressNextClickRef.current) {
                    suppressNextClickRef.current = false;
                    return;
                  }
                  cancelLeaveTimer();
                  setExpanded(true);
                }}
                className={`apple-content-enter flex items-center justify-center gap-3 text-[11.5px] ${
                  isShowingVersePill ? "whitespace-normal w-full" : "whitespace-nowrap"
                }`}
              >
                {brightnessHudVisible && settings.showBrightnessInIsland ? (
                  <div className="flex items-center gap-2.5 w-full px-1" dir="ltr">
                    <Sun className="w-3.5 h-3.5 text-white shrink-0" strokeWidth={2} />
                    <div className="flex-1 h-1.5 rounded-full bg-white/20 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-white transition-all duration-150"
                        style={{ width: `${brightnessLevel}%` }}
                      />
                    </div>
                    <span className="font-mono text-[11px] text-white tabular-nums w-8 text-right">
                      {brightnessLevel}%
                    </span>
                  </div>
                ) : volumeHudVisible && settings.showVolumeInIsland ? (
                  <div className="flex items-center gap-2.5 w-full px-1" dir="ltr">
                    <Volume2 className="w-3.5 h-3.5 text-white shrink-0" strokeWidth={2} />
                    <div className="flex-1 h-1.5 rounded-full bg-white/20 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-white transition-all duration-150"
                        style={{ width: `${volumeLevel}%` }}
                      />
                    </div>
                    <span className="font-mono text-[11px] text-white tabular-nums w-8 text-right">
                      {volumeLevel}%
                    </span>
                  </div>
                ) : copiedNotice && settings.showCopiedToast ? (
                  <div className="flex items-center gap-2 text-[#30d158]">
                    <Check className="w-3.5 h-3.5" strokeWidth={2.5} />
                    <span className="font-semibold text-white">
                      {settings.language === "ar" ? "تم النسخ" : "Copied"}
                    </span>
                  </div>
                ) : timerDoneAlert && settings.showNotifications ? (
                  <div className="flex items-center gap-2 text-[#ff9f0a]">
                    <Timer className="w-3.5 h-3.5" strokeWidth={2.2} />
                    <span className="font-semibold text-white">انتهى المؤقت</span>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        setTimerDoneAlert(false);
                      }}
                      className="flex items-center gap-1 rounded-full bg-[#ff9f0a] px-2 py-0.5 text-[10.5px] font-semibold text-black"
                    >
                      <Check className="w-3 h-3" />
                      <span>تم</span>
                    </button>
                  </div>
                ) : prayerAlertName && settings.showNotifications ? (
                  <div className="flex items-center gap-2 text-[#f5d58c]">
                    <Moon className="w-3.5 h-3.5" strokeWidth={2} />
                    <span className="font-semibold text-white">
                      حان الآن وقت صلاة {prayerAlertName}
                    </span>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        setPrayerAlertName(null);
                      }}
                      className="flex items-center gap-1 rounded-full bg-[#f5d58c] px-2 py-0.5 text-[10.5px] font-semibold text-black"
                    >
                      <Check className="w-3 h-3" />
                      <span>تم</span>
                    </button>
                  </div>
                ) : waterAlertActive && settings.showNotifications ? (
                  <div className="flex items-center gap-2 text-[#0a84ff]">
                    <Droplets className="w-3.5 h-3.5" strokeWidth={2} />
                    <span className="font-semibold text-white">اشرب مياه</span>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        handleDrinkCup();
                      }}
                      className="flex items-center gap-1 rounded-full bg-[#0a84ff] px-2 py-0.5 text-[10.5px] font-semibold text-white"
                    >
                      <Check className="w-3 h-3" />
                      <span>تم</span>
                    </button>
                  </div>
                ) : pillMode === "verse" && settings.showVerseInPill && settings.showNotifications ? (
                  <div className="flex flex-col w-full min-h-[70px]" dir="rtl">
                    <div className="flex items-center justify-between gap-2 h-5 shrink-0">
                      <div className="flex items-center gap-1.5 text-[#f5d58c]">
                        <BookOpen className="w-3.5 h-3.5 shrink-0" strokeWidth={2} />
                        <span className="text-[11px] font-medium opacity-90">
                          سورة {currentVerse.surah}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          dismissVerseAlert();
                        }}
                        title={settings.language === "ar" ? "إغلاق الآية" : "Close verse"}
                        aria-label={settings.language === "ar" ? "إغلاق الآية" : "Close verse"}
                        className="verse-close-btn w-5 h-5 rounded-full flex items-center justify-center shrink-0 transition-colors"
                      >
                        <X className="w-3 h-3" strokeWidth={2.4} />
                      </button>
                    </div>
                    <div className="flex-1 flex items-center justify-center pt-0.5 pb-4">
                      <div className="font-quran text-[18px] leading-[1.6] text-center text-[#f5e6c8] px-2">
                        ﴿ {currentVerse.text} ﴾
                      </div>
                    </div>
                  </div>
                ) : radioPlaying ? (
                  /* Exact Apple Dynamic Island Now Playing pill when Radio is live */
                  <div className="flex items-center justify-between gap-4 w-full px-0.5" dir="ltr">
                    <div className="flex items-center gap-2 min-w-0">
                      <div className="w-5 h-5 rounded-[6px] bg-gradient-to-br from-[#0f3d2e] to-[#0a1f18] border border-[#30d158]/30 flex items-center justify-center shrink-0">
                        <Radio className="w-3 h-3 text-[#30d158]" strokeWidth={2} />
                      </div>
                      <span className="text-[11px] font-medium text-[#e5e5ea] truncate">
                        {RADIO_STATIONS[radioStationIdx].shortName}
                      </span>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <div className="flex items-center gap-[2.5px] h-3.5" aria-hidden="true">
                        {[0, 0.16, 0.32, 0.18].map((delay, i) => (
                          <span
                            key={i}
                            className="wave-bar"
                            style={{
                              width: 2.5,
                              height: i === 1 || i === 2 ? 13 : 9,
                              background: "#f5e6c8",
                              animationDelay: `${delay}s`,
                            }}
                          />
                        ))}
                      </div>
                      <span className="w-2 h-2 rounded-full bg-[#ff9f0a]" />
                    </div>
                  </div>
                ) : (
                  <div className="flex items-center gap-3">
                    <div className="flex items-center gap-1.5">
                      <Moon className="w-3.5 h-3.5 text-[#f5d58c]" strokeWidth={2} />
                      <span className="text-white font-semibold">
                        {schedule.nextPrayer.labelAr}
                      </span>
                      <span className="font-mono text-[#f5e6c8] tabular-nums">
                        {formatCountdown(schedule.remainingMs).replace(/^0:/, "")}
                      </span>
                    </div>
                    <span className="w-1 h-1 rounded-full bg-white/25" />
                    <span className="font-mono text-[10.5px] text-[#8e8e93] tabular-nums" dir="ltr">
                      <span className="text-[#c7c7cc]">CPU</span> {metrics.cpu}%{" "}
                      <span className="text-white/25">•</span>{" "}
                      <span className="text-[#c7c7cc]">RAM</span> {metrics.ram}%
                    </span>
                    {timerRemainingSec > 0 && (
                      <>
                        <span className="w-1 h-1 rounded-full bg-white/25" />
                        <span
                          className="flex items-center gap-1 font-mono text-[11px] font-semibold text-[#ff9f0a] tabular-nums"
                          dir="ltr"
                        >
                          <Timer className="w-3 h-3" strokeWidth={2.2} />
                          {formatTimerCompact(timerRemainingSec)}
                          {timerRunning && (
                            <span className="w-1.5 h-1.5 rounded-full bg-[#ff9f0a] animate-pulse" />
                          )}
                        </span>
                      </>
                    )}
                    {availableUpdate?.available && (
                      <span
                        className="w-2 h-2 rounded-full bg-[#0a84ff] animate-pulse shrink-0"
                        title={
                          settings.language === "ar"
                            ? `تحديث جديد متاح v${availableUpdate.version}`
                            : `Update available v${availableUpdate.version}`
                        }
                      />
                    )}
                  </div>
                )}
              </div>
            )}

            {/* Expanded Apple Notch */}
            {expanded && (
              <div key="expanded" className="apple-content-enter space-y-2.5">
                {/* Top Icon Bar */}
                <div className="flex items-center justify-between" dir="ltr">
                  <div className="flex items-center gap-1">
                    {tabs.map((tab) => {
                      const isActive = activeTab === tab.id;
                      return (
                        <button
                          key={tab.id}
                          onClick={() => setActiveTab(tab.id)}
                          className={`apple-tab-btn ${
                            isActive ? "apple-tab-btn-active" : ""
                          }`}
                          title={tab.label}
                        >
                          {tab.icon}
                        </button>
                      );
                    })}
                  </div>

                  <button
                    onClick={() => setSettingsOpen(true)}
                    className={`apple-tab-btn relative ${
                      settingsOpen ? "apple-tab-btn-active" : ""
                    }`}
                    title={
                      availableUpdate?.available
                        ? settings.language === "ar"
                          ? `تحديث متاح v${availableUpdate.version} — الإعدادات`
                          : `Update available v${availableUpdate.version} — Settings`
                        : "Dynamic Island Settings"
                    }
                  >
                    <Settings className="w-[15px] h-[15px]" strokeWidth={1.9} />
                    {availableUpdate?.available && (
                      <span className="absolute top-1 right-1 w-2 h-2 rounded-full bg-[#0a84ff] ring-2 ring-black" />
                    )}
                  </button>
                </div>

                {/* Inline Update Available Banner */}
                <AnimatePresence>
                  {availableUpdate?.available && !updateBannerDismissed && (
                    <motion.div
                      initial={{ opacity: 0, y: -4 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -4 }}
                      dir={settings.language === "ar" ? "rtl" : "ltr"}
                      className="flex items-center justify-between gap-2 rounded-[12px] bg-[#0a84ff]/15 border border-[#0a84ff]/35 px-3 py-1.5 text-[11.5px]"
                    >
                      <span className="text-white flex items-center gap-1.5 min-w-0 truncate">
                        <Download className="w-3.5 h-3.5 text-[#0a84ff] shrink-0" />
                        <span className="truncate">
                          {updateStatusMsg ||
                            (settings.language === "ar"
                              ? `تحديث جديد متاح (v${availableUpdate.version})`
                              : `New update available (v${availableUpdate.version})`)}
                        </span>
                      </span>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          disabled={installingUpdate}
                          onClick={() => void handleInstallUpdate()}
                          className="rounded-full bg-[#0a84ff] hover:bg-[#3395ff] disabled:opacity-60 text-white px-2.5 py-0.5 text-[10.5px] font-semibold transition-colors whitespace-nowrap"
                        >
                          {installingUpdate
                            ? settings.language === "ar"
                              ? "جاري..."
                              : "..."
                            : settings.language === "ar"
                            ? "تحديث الآن"
                            : "Update now"}
                        </button>
                        {!installingUpdate && (
                          <button
                            type="button"
                            onClick={() => setUpdateBannerDismissed(true)}
                            title={settings.language === "ar" ? "إخفاء مؤقتًا" : "Dismiss"}
                            aria-label={settings.language === "ar" ? "إخفاء مؤقتًا" : "Dismiss"}
                            className="verse-close-btn w-4 h-4 rounded-full flex items-center justify-center shrink-0 transition-colors"
                          >
                            <X className="w-2.5 h-2.5" strokeWidth={2.5} />
                          </button>
                        )}
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>

                {/* Inline Prayer Time Notification */}
                <AnimatePresence>
                  {prayerAlertName && settings.showNotifications && (
                    <motion.div
                      initial={{ opacity: 0, y: -4 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -4 }}
                      className="flex items-center justify-between rounded-[12px] bg-[#f5d58c]/15 border border-[#f5d58c]/35 px-3 py-1.5 text-[11.5px]"
                    >
                      <span className="text-white flex items-center gap-1.5">
                        <Moon className="w-3.5 h-3.5 text-[#f5d58c]" />
                        حان الآن وقت صلاة {prayerAlertName}
                      </span>
                      <button
                        onClick={() => setPrayerAlertName(null)}
                        className="rounded-full bg-[#f5d58c] text-black px-2.5 py-0.5 text-[10.5px] font-semibold"
                      >
                        تم
                      </button>
                    </motion.div>
                  )}
                </AnimatePresence>

                {/* Inline Water Alert */}
                <AnimatePresence>
                  {waterAlertActive && settings.showNotifications && (
                    <motion.div
                      initial={{ opacity: 0, y: -4 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -4 }}
                      className="flex items-center justify-between rounded-[12px] bg-[#0a84ff]/15 border border-[#0a84ff]/30 px-3 py-1.5 text-[11.5px]"
                    >
                      <span className="text-white flex items-center gap-1.5">
                        <Droplets className="w-3.5 h-3.5 text-[#0a84ff]" />
                        حان وقت شرب المياه
                      </span>
                      <button
                        onClick={handleDrinkCup}
                        className="rounded-full bg-[#0a84ff] text-white px-2.5 py-0.5 text-[10.5px] font-semibold"
                      >
                        شربت
                      </button>
                    </motion.div>
                  )}
                </AnimatePresence>

                {/* Active Panel */}
                <AnimatePresence mode="wait">
                  <motion.div
                    key={activeTab}
                    initial={{ opacity: 0, y: 4 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -3 }}
                    transition={{ duration: 0.14 }}
                  >
                    {activeTab === "prayer" && (
                      <PrayerTab schedule={schedule} city={city} />
                    )}
                    {activeTab === "dhikr" && <DhikrTab />}
                    {activeTab === "clipboard" && (
                      <ClipboardTab
                        entries={clipboardEntries}
                        onAdd={addClipboardText}
                        onRemove={(id) =>
                          setClipboardEntries((prev) => prev.filter((e) => e.id !== id))
                        }
                        onClear={() => setClipboardEntries([])}
                      />
                    )}
                    {activeTab === "shelf" && (
                      <ShelfTab
                        files={shelfFiles}
                        onAddFiles={addShelfFiles}
                        onRemoveFile={(id) =>
                          setShelfFiles((prev) => prev.filter((f) => f.id !== id))
                        }
                        onClear={() => setShelfFiles([])}
                      />
                    )}
                    {activeTab === "system" && (
                      <SystemTab metrics={metrics} history={history} />
                    )}
                    {activeTab === "quran" && (
                      <QuranTab
                        verse={currentVerse}
                        index={verseIndex}
                        total={QURAN_VERSES.length}
                        intervalMin={settings.verseIntervalMin}
                        onPrev={() =>
                          setVerseIndex((i) => (i - 1 + QURAN_VERSES.length) % QURAN_VERSES.length)
                        }
                        onNext={() => setVerseIndex((i) => (i + 1) % QURAN_VERSES.length)}
                      />
                    )}
                    {activeTab === "radio" && (
                      <RadioTab
                        stationIdx={radioStationIdx}
                        playing={radioPlaying}
                        loading={radioLoading}
                        error={radioError}
                        volume={radioVolume}
                        onTogglePlay={toggleRadioPlay}
                        onSwitchStation={switchRadioStation}
                        onVolumeChange={setRadioVolume}
                      />
                    )}
                    {activeTab === "water" && (
                      <WaterTab
                        cupsToday={cupsToday}
                        goalCups={settings.waterGoalCups}
                        nextReminderMs={nextWaterMs}
                        intervalMin={settings.waterIntervalMin}
                        onDrinkCup={handleDrinkCup}
                        onResetCups={handleResetCups}
                        onTestReminder={handleTestWaterAlert}
                      />
                    )}
                    {activeTab === "timer" && (
                      <TimerTab
                        totalSeconds={timerTotalSec}
                        remainingSeconds={timerRemainingSec}
                        running={timerRunning}
                        pomodoroPhase={pomodoroPhase}
                        onStart={startTimer}
                        onTogglePause={() => setTimerRunning((r) => !r)}
                        onStop={stopTimer}
                        onAdjust={adjustTimer}
                      />
                    )}
                  </motion.div>
                </AnimatePresence>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Authentic macOS Right-Click Context Menu (matched to screenshot) */}
      <AnimatePresence>
        {contextMenu && (
          <motion.div
            ref={contextMenuRef}
            initial={{ opacity: 0, scale: 0.96 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.96 }}
            transition={{ duration: 0.12 }}
            dir={settings.language === "ar" ? "rtl" : "ltr"}
            style={{ left: contextMenu.x, top: contextMenu.y }}
            className="fixed z-[70] w-[200px] rounded-[11px] bg-[#26272b]/95 backdrop-blur-2xl border border-white/[0.15] shadow-[0_18px_45px_rgba(0,0,0,0.65)] p-1.5 text-[12.5px] select-none"
          >
            <button
              type="button"
              onClick={() => {
                setContextMenu(null);
                setSettingsOpen(true);
              }}
              className="w-full text-start rounded-[7px] px-2.5 py-1.5 text-[#f5f5f7] hover:bg-[#0a84ff] hover:text-white transition-colors"
            >
              {settings.language === "ar" ? "الإعدادات" : "Settings"}
            </button>

            <button
              type="button"
              disabled={!hasCustomPos}
              onClick={() => {
                setContextMenu(null);
                if (inTauri) {
                  void resetNotchPositionSafe();
                } else {
                  setPreviewPos({ x: 0, y: 0 });
                  setHasCustomPos(false);
                  setIsDetachedFromTop(false);
                }
              }}
              className="w-full text-start rounded-[7px] px-2.5 py-1.5 text-[#f5f5f7] disabled:text-[#6e6e73] disabled:hover:bg-transparent hover:bg-[#0a84ff] hover:text-white transition-colors"
            >
              {settings.language === "ar" ? "إعادة للمنتصف" : "Reset location"}
            </button>

            <button
              type="button"
              onClick={() => {
                setContextMenu(null);
                updateSettings({ positionLocked: !settings.positionLocked });
              }}
              className="w-full flex items-center justify-between text-start rounded-[7px] px-2.5 py-1.5 text-[#f5f5f7] hover:bg-[#0a84ff] hover:text-white transition-colors"
            >
              <span>
                {settings.language === "ar"
                  ? settings.positionLocked
                    ? "إلغاء قفل الموقع"
                    : "تثبيت الموقع"
                  : settings.positionLocked
                  ? "Unlock location"
                  : "Lock location"}
              </span>
              {settings.positionLocked && <Check className="w-3.5 h-3.5 shrink-0" strokeWidth={2.5} />}
            </button>

            <button
              type="button"
              onClick={() => {
                setContextMenu(null);
                updateSettings({ pinnedOpen: !settings.pinnedOpen });
                if (!settings.pinnedOpen) setExpanded(true);
              }}
              className="w-full text-start rounded-[7px] px-2.5 py-1.5 text-[#f5f5f7] hover:bg-[#0a84ff] hover:text-white transition-colors"
            >
              {settings.language === "ar"
                ? settings.pinnedOpen
                  ? "إلغاء التثبيت مفتوحًا"
                  : "تثبيت مفتوحًا"
                : settings.pinnedOpen
                ? "Unpin notch"
                : "Pin notch open"}
            </button>

            <button
              type="button"
              onClick={() => {
                setContextMenu(null);
                setExpanded(false);
                setVerseIndex((i) => (i + 1) % QURAN_VERSES.length);
                showVersePill();
                if (settings.islandSounds) playSoftChime();
              }}
              className="w-full text-start rounded-[7px] px-2.5 py-1.5 text-[#f5f5f7] hover:bg-[#0a84ff] hover:text-white transition-colors"
            >
              {settings.language === "ar" ? "عرض آية الآن" : "Show verse now"}
            </button>

            {import.meta.env.DEV && (
              <button
                type="button"
                onClick={() => {
                  setContextMenu(null);
                  setExpanded(true);
                  triggerTestUpdateAlert();
                }}
                className="w-full text-start rounded-[7px] px-2.5 py-1.5 text-[#64d2ff] hover:bg-[#0a84ff] hover:text-white transition-colors"
              >
                {settings.language === "ar"
                  ? "تجربة تنبيه التحديث (تجريبي)"
                  : "Preview update alert (dev)"}
              </button>
            )}

            <div className="my-1 h-px bg-white/[0.1]" />

            <button
              type="button"
              disabled={shelfFiles.length === 0}
              onClick={() => {
                setContextMenu(null);
                setShelfFiles([]);
              }}
              className="w-full text-start rounded-[7px] px-2.5 py-1.5 text-[#f5f5f7] disabled:text-[#6e6e73] disabled:hover:bg-transparent hover:bg-[#0a84ff] hover:text-white transition-colors"
            >
              {settings.language === "ar"
                ? `مسح الرف (${shelfFiles.length})`
                : `Clear the shelf (${shelfFiles.length})`}
            </button>

            <button
              type="button"
              disabled={clipboardEntries.length === 0}
              onClick={() => {
                setContextMenu(null);
                setClipboardEntries([]);
              }}
              className="w-full text-start rounded-[7px] px-2.5 py-1.5 text-[#f5f5f7] disabled:text-[#6e6e73] disabled:hover:bg-transparent hover:bg-[#0a84ff] hover:text-white transition-colors"
            >
              {settings.language === "ar"
                ? `مسح الدبوس (${clipboardEntries.length})`
                : `Clear clipboard (${clipboardEntries.length})`}
            </button>

            <div className="my-1 h-px bg-white/[0.1]" />

            <button
              type="button"
              onClick={() => {
                setContextMenu(null);
                if (inTauri) void quitAppSafe();
                else setExpanded(false);
              }}
              className="w-full text-start rounded-[7px] px-2.5 py-1.5 font-medium text-[#f5f5f7] bg-[#0a84ff]/85 hover:bg-[#0a84ff] text-white transition-colors"
            >
              {settings.language === "ar" ? "خروج من نور نوتش" : "Quit Noor Notch"}
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* One-time First-Launch Sadaqah Jariyah Welcome Card */}
      <AnimatePresence>
        {showWelcome && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
          >
            <WelcomeModal onDismiss={dismissWelcome} />
          </motion.div>
        )}
      </AnimatePresence>

      {/* macOS Dynamic Island Settings Window (Overlay) */}
      <AnimatePresence>
        {settingsOpen && (
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 8 }}
            transition={{ duration: 0.16 }}
            className={`fixed inset-0 z-50 flex items-center justify-center ${
              inTauri ? "p-2 bg-transparent" : "p-4 bg-black/30 backdrop-blur-[2px]"
            }`}
            onClick={closeSettings}
          >
            <div onClick={(e) => e.stopPropagation()}>
              <SettingsModal
                settings={settings}
                onChange={updateSettings}
                onClose={closeSettings}
                availableUpdate={availableUpdate}
                installingUpdate={installingUpdate}
                updateStatusMsg={updateStatusMsg}
                onInstallUpdate={handleInstallUpdate}
                onUpdateFound={notifyAvailableUpdate}
              />
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Browser Preview Quick Controls */}
      {!inTauri && (
        <div className="mt-auto mb-6 flex items-center gap-2 flex-wrap justify-center px-4">
          <button
            onClick={() => setSettingsOpen(true)}
            className="rounded-full bg-[#0a84ff] hover:bg-[#3395ff] px-3.5 py-1 text-[11px] font-semibold text-white shadow"
          >
            فتح إعدادات Dynamic Island
          </button>
          <button
            onClick={() => setActiveTab("prayer")}
            className="rounded-full bg-black/50 hover:bg-black/70 border border-white/15 px-3 py-1 text-[11px] text-white backdrop-blur"
          >
            تاب الصلاة
          </button>
          <button
            onClick={() => setActiveTab("system")}
            className="rounded-full bg-black/50 hover:bg-black/70 border border-white/15 px-3 py-1 text-[11px] text-white backdrop-blur"
          >
            تاب System
          </button>
          <button
            onClick={() => {
              setExpanded(false);
              triggerBrightnessHud(brightnessLevel >= 100 ? 25 : brightnessLevel + 15);
            }}
            className="rounded-full bg-black/50 hover:bg-black/70 border border-white/15 px-3 py-1 text-[11px] text-white backdrop-blur"
          >
            تجربة شريط الإضاءة
          </button>
          <button
            onClick={() => {
              setExpanded(false);
              triggerVolumeHud(volumeLevel >= 100 ? 30 : volumeLevel + 15);
            }}
            className="rounded-full bg-black/50 hover:bg-black/70 border border-white/15 px-3 py-1 text-[11px] text-white backdrop-blur"
          >
            تجربة شريط الصوت
          </button>
          <button
            onClick={() => {
              setExpanded(false);
              triggerCopiedNotice();
            }}
            className="rounded-full bg-black/50 hover:bg-black/70 border border-[#30d158]/40 px-3 py-1 text-[11px] text-[#7ef09b] backdrop-blur"
          >
            تجربة «تم النسخ»
          </button>
          <button
            onClick={() => {
              setExpanded(false);
              setVerseIndex((i) => (i + 1) % QURAN_VERSES.length);
              showVersePill();
              if (settings.islandSounds) playSoftChime();
            }}
            className="rounded-full bg-black/50 hover:bg-black/70 border border-[#f5d58c]/40 px-3 py-1 text-[11px] text-[#f5e6c8] backdrop-blur"
          >
            تجربة تنبيه الآية
          </button>
          <button
            onClick={handleTestPrayerAlert}
            className="rounded-full bg-black/50 hover:bg-black/70 border border-[#f5d58c]/40 px-3 py-1 text-[11px] text-[#f5e6c8] backdrop-blur"
          >
            تجربة تنبيه الصلاة
          </button>
          <button
            onClick={() => {
              setExpanded(true);
              triggerTestUpdateAlert();
            }}
            className="rounded-full bg-black/50 hover:bg-black/70 border border-[#0a84ff]/50 px-3 py-1 text-[11px] text-[#64d2ff] backdrop-blur"
          >
            تجربة تنبيه التحديث
          </button>
          <button
            onClick={() => {
              cancelLeaveTimer();
              setExpanded((v) => !v);
            }}
            className="rounded-full bg-black/50 hover:bg-black/70 border border-white/15 px-3 py-1 text-[11px] text-white backdrop-blur"
          >
            {expanded ? "تصغير" : "توسيع"}
          </button>
        </div>
      )}
    </div>
  );
}
