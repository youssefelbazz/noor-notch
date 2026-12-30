import React, { useEffect, useRef, useState } from "react";
import {
  BarChart3,
  BookOpen,
  Check,
  ChevronLeft,
  ChevronRight,
  ChevronsUpDown,
  Droplets,
  Folder,
  GripVertical,
  Minus,
  Moon,
  Paperclip,
  Plus,
  Radio,
  RotateCcw,
  Search,
  Timer,
} from "lucide-react";
import { CITIES, detectCityIdFromTimezone, searchCitiesOnline } from "../data/cities";
import {
  checkForUpdatesSafe,
  isTauriEnv,
  openExternalUrlSafe,
  playSoftChime,
  startWindowDragSafe,
  UpdateCheckResult,
} from "../utils/tauriBridge";
import {
  ALL_TABS,
  AppSettings,
  CityOption,
  DEFAULT_SETTINGS,
  IslandStyle,
  IslandTheme,
  NotchTab,
  OpenSize,
  PrayerSound,
} from "../types";

interface SettingsModalProps {
  settings: AppSettings;
  onChange: (patch: Partial<AppSettings>) => void;
  onClose: () => void;
  availableUpdate?: UpdateCheckResult | null;
  installingUpdate?: boolean;
  updateStatusMsg?: string | null;
  onInstallUpdate?: () => void;
  onUpdateFound?: (res: UpdateCheckResult) => void;
}

const MacSwitch: React.FC<{
  checked: boolean;
  onToggle: () => void;
  isRtl: boolean;
}> = ({ checked, onToggle, isRtl }) => (
  <button
    type="button"
    onClick={onToggle}
    aria-pressed={checked}
    className={`w-[38px] h-[22px] rounded-full relative transition-colors shrink-0 ${
      checked ? "bg-[#0a84ff]" : "bg-[#4a4d52]"
    }`}
  >
    <span
      className="w-[18px] h-[18px] rounded-full bg-white shadow absolute top-[2px] transition-all duration-150"
      style={{
        left: isRtl
          ? checked
            ? "2px"
            : "18px"
          : checked
          ? "18px"
          : "2px",
      }}
    />
  </button>
);

interface SelectOption<T extends string | number> {
  value: T;
  label: string;
}

function MacSelect<T extends string | number>({
  value,
  options,
  onChange,
  isRtl,
}: {
  value: T;
  options: SelectOption<T>[];
  onChange: (v: T) => void;
  isRtl: boolean;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    if (open) document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, [open]);

  const current = options.find((o) => o.value === value) ?? options[0];

  return (
    <div ref={ref} className="relative shrink-0">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex items-center gap-2 rounded-[7px] px-2.5 py-1 text-[12.5px] font-medium text-[#f5f5f7] hover:bg-white/[0.08] transition-colors whitespace-nowrap"
      >
        <span>{current?.label}</span>
        <ChevronsUpDown className="w-3.5 h-3.5 text-[#98989d] shrink-0" />
      </button>

      {open && (
        <div
          className={`absolute top-[calc(100%+6px)] ${
            isRtl ? "left-0" : "right-0"
          } min-w-[190px] max-h-[220px] overflow-y-auto rounded-[10px] bg-[#2a2b2f]/95 backdrop-blur-xl border border-white/15 shadow-[0_18px_40px_rgba(0,0,0,0.65)] p-1 z-50`}
        >
          {options.map((opt) => {
            const active = opt.value === value;
            return (
              <button
                key={String(opt.value)}
                type="button"
                onClick={() => {
                  onChange(opt.value);
                  setOpen(false);
                }}
                className={`w-full flex items-center gap-2 rounded-[6px] px-2.5 py-1.5 text-[12.5px] transition-colors whitespace-nowrap ${
                  active
                    ? "bg-[#0a84ff] text-white font-medium"
                    : "text-[#e5e5ea] hover:bg-white/[0.08]"
                } ${isRtl ? "text-right" : "text-left"}`}
              >
                <span className="w-3.5 h-3.5 flex items-center justify-center shrink-0">
                  {active && <Check className="w-3.5 h-3.5" strokeWidth={2.5} />}
                </span>
                <span className="flex-1">{opt.label}</span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

const RowHeader: React.FC<{ title: string; description?: string }> = ({
  title,
  description,
}) => (
  <div className="min-w-0 flex-1">
    <div className="text-[13px] font-medium text-[#f5f5f7] leading-snug">
      {title}
    </div>
    {description && (
      <div className="text-[11px] text-[#98989d] leading-snug mt-0.5">
        {description}
      </div>
    )}
  </div>
);

export const SettingsModal: React.FC<SettingsModalProps> = ({
  settings,
  onChange,
  onClose,
  availableUpdate,
  installingUpdate = false,
  updateStatusMsg = null,
  onInstallUpdate,
  onUpdateFound,
}) => {
  const isRtl = settings.language === "ar";
  const [recordingShortcut, setRecordingShortcut] = useState(false);
  const [dragTabId, setDragTabId] = useState<NotchTab | null>(null);
  const [cityQuery, setCityQuery] = useState("");
  const [cityResults, setCityResults] = useState<CityOption[]>([]);
  const [searchingCity, setSearchingCity] = useState(false);
  const [updateStatus, setUpdateStatus] = useState<string | null>(null);
  const [updating, setUpdating] = useState(false);
  const [dragOffset, setDragOffset] = useState({ x: 0, y: 0 });
  const dragStartRef = useRef<{ mx: number; my: number; ox: number; oy: number } | null>(null);

  const handleTitleMouseDown = (e: React.MouseEvent) => {
    if ((e.target as HTMLElement).closest("button")) return;
    if (isTauriEnv()) {
      void startWindowDragSafe();
      return;
    }
    dragStartRef.current = {
      mx: e.clientX,
      my: e.clientY,
      ox: dragOffset.x,
      oy: dragOffset.y,
    };
    const onMove = (ev: MouseEvent) => {
      if (!dragStartRef.current) return;
      setDragOffset({
        x: dragStartRef.current.ox + (ev.clientX - dragStartRef.current.mx),
        y: dragStartRef.current.oy + (ev.clientY - dragStartRef.current.my),
      });
    };
    const onUp = () => {
      dragStartRef.current = null;
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
    };
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
  };

  const handleCheckUpdate = async () => {
    if (availableUpdate?.available && onInstallUpdate) {
      onInstallUpdate();
      return;
    }
    setUpdating(true);
    setUpdateStatus(isRtl ? "جاري التحقق من التحديثات..." : "Checking for updates...");
    const res = await checkForUpdatesSafe();
    if (!res.available) {
      setUpdateStatus(
        isRtl ? "أنت تستخدم أحدث إصدار (v1.0.7) ✓" : "You're on the latest version (v1.0.7) ✓"
      );
      setUpdating(false);
      return;
    }
    onUpdateFound?.(res);
    setUpdateStatus(
      isRtl
        ? `تحديث جديد متاح (v${res.version}) — اضغط «تحديث الآن»`
        : `New update available (v${res.version}) — click “Update now”`
    );
    setUpdating(false);
  };

  const handleCitySearch = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = cityQuery.trim();
    if (!q) {
      setCityResults([]);
      return;
    }
    const localMatches = CITIES.filter(
      (c) =>
        c.nameAr.includes(q) ||
        c.nameEn.toLowerCase().includes(q.toLowerCase())
    );
    setCityResults(localMatches);
    try {
      setSearchingCity(true);
      const online = await searchCitiesOnline(q);
      if (online.length > 0) {
        setCityResults([
          ...localMatches,
          ...online.filter((o) => !localMatches.some((l) => l.nameAr === o.nameAr)),
        ]);
      }
    } catch {
      // keep local matches
    } finally {
      setSearchingCity(false);
    }
  };

  useEffect(() => {
    if (!recordingShortcut) return;
    const onKeyDown = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();

      if (e.key === "Escape") {
        setRecordingShortcut(false);
        return;
      }

      // Wait until a non-modifier key is pressed
      if (["Control", "Shift", "Alt", "Meta"].includes(e.key)) return;

      const parts: string[] = [];
      if (e.ctrlKey || e.metaKey) parts.push("Ctrl");
      if (e.altKey) parts.push("Alt");
      if (e.shiftKey) parts.push("Shift");

      const keyLabel =
        e.key === " "
          ? "Space"
          : e.key.length === 1
          ? e.key.toUpperCase()
          : e.key;
      parts.push(keyLabel);

      onChange({ toggleShortcut: parts.join("+") });
      setRecordingShortcut(false);
    };

    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [recordingShortcut, onChange]);

  const distPct = Math.round((settings.distanceFromTop / 40) * 100);
  const scalePct = Math.round(((settings.islandScale - 0.85) / (1.2 - 0.85)) * 100);

  const t = isRtl
    ? {
        title: "Dynamic Island — الإعدادات",
        sectionMain: "النوتش (Dynamic Island)",
        sectionThemes: "الثيمات",
        sectionThemesDesc: "شكل النوتش — يتغيّر فورًا.",
        themes: {
          apple: { name: "Apple", desc: "أسود داكن نقي مثل شاشات OLED" },
          liquid: { name: "Liquid Glass", desc: "زجاج سائل شفاف بلمعة انكسار أبل" },
          midnight: { name: "Midnight", desc: "أزرق كحلي مع لون تمييز صلب" },
          light: { name: "Light", desc: "خلفية بيضاء ونص داكن" },
        },
        language: "اللغة",
        enabled: "تفعيل النوتش",
        enabledDesc:
          "تعرض مواقيت الصلاة، الآيات القرآنية، تذكير المياه، ومراقبة النظام أعلى الشاشة.",
        style: "الشكل",
        styleNotch: "نوتش (Notch)",
        styleIsland: "جزيرة عائمة (Island)",
        styleAuto: "تظهر عند التنبيه فقط",
        sizeOpen: "الحجم عند الفتح",
        sizeNormal: "عادي (Normal)",
        sizeCompact: "مضغوط (Compact)",
        sizeMedium: "متوسط (Medium)",
        sizeLarge: "كبير (Large)",
        openHover: "فتح عند تمرير الماوس",
        distance: "المسافة من الأعلى",
        atTop: "بالأعلى",
        lower: "للأسفل",
        islandSize: "حجم النوتش",
        smaller: "أصغر",
        larger: "أكبر",
        lightOutline: "إطار أبيض رفيع",
        lightOutlineDesc: "خط أبيض خفيف حول النوتش حتى لا تختفي على الخلفيات الداكنة.",
        glass: "خلفية زجاجية شفافة",
        glassDesc: "تجعل خلفية النوتش شفافة بضبابية (Blur) بدل اللون الأسود.",
        notifications: "عرض التنبيهات داخل النوتش",
        copiedToast: "إظهار «تم النسخ» عند النسخ",
        copiedToastDesc: "تنبيه سريع داخل النوتش عند نسخ نص أو صورة أو ملف.",
        volumeHud: "إظهار مستوى الصوت في النوتش",
        brightnessHud: "إظهار مستوى الإضاءة في النوتش",
        sounds: "أصوات النوتش",
        soundsDesc: "صوت تنبيه هادئ عند تذكير المياه والإشعارات.",
        shortcut: "اختصار الفتح والغلق",
        shortcutDesc: "يعمل في أي مكان على ويندوز — اضغط لتغيير الاختصار.",
        shortcutRecord: "اضغط المفاتيح الآن...",
        shortcutNone: "بدون اختصار",
        shortcutClear: "مسح",
        sectionTabs: "التابات داخل النوتش",
        add: "إضافة",
        remove: "حذف",
        sectionPrayer: "الصلاة والتذكيرات",
        city: "المدينة (مواقيت الصلاة)",
        autoCity: "تلقائي",
        waterEvery: "تذكير المياه كل",
        verseEvery: "تغيير الآية كل",
        everyMin: (m: number) => `كل ${m} دقيقة`,
        showVerse: "إظهار تنبيهات الآيات",
        showVerseDesc: "إظهار آية قرآنية تلقائيًا كل فترة داخل النوتش.",
        prayerSound: "صوت تنبيه الصلاة",
        soundRaindrop: "قطرة مطر",
        soundAdhan: "أذان قصير هادئ",
        soundSilent: "صامت",
        resetAll: "إعادة ضبط الإعدادات الافتراضية",
        startup: "التشغيل مع بداية ويندوز",
        startupDesc: "مفعّل تلقائيًا — يفتح نور نوتش فور تشغيل الجهاز ويمكنك إلغاؤه في أي وقت.",
        tabs: {
          prayer: { title: "مواقيت الصلاة", desc: "العداد التنازلي ومواقيت اليوم" },
          dhikr: { title: "الأذكار (سبحة)", desc: "تسبيح وأذكار الصباح والمساء" },
          quran: { title: "آيات قرآنية", desc: "آيات مختارة تتجدد تلقائيًا" },
          radio: { title: "إذاعة القرآن", desc: "بث مباشر (القاهرة / الحرم المكي)" },
          water: { title: "تذكير المياه", desc: "متابعة الأكواب والتنبيه الدوري" },
          timer: { title: "المؤقت (Pomodoro)", desc: "مؤقت وتبديل 25 د تركيز / 5 د راحة" },
          clipboard: { title: "الدبوس (Clipboard)", desc: "سجل سريع للنصوص المنسوخة" },
          shelf: { title: "رف الملفات (Shelf)", desc: "سحب وإفلات الملفات مؤقتًا" },
          system: { title: "مراقبة النظام", desc: "CPU / GPU / RAM / الشبكة" },
        },
      }
    : {
        title: "Dynamic Island",
        sectionMain: "Dynamic Island",
        sectionThemes: "Themes",
        sectionThemesDesc: "The look of the Island panel. Changes right away.",
        themes: {
          apple: { name: "Apple", desc: "Pure ultra-dark OLED black" },
          liquid: { name: "Liquid Glass", desc: "Refractive frosted glass with specular rim" },
          midnight: { name: "Midnight", desc: "Navy blue with solid accent" },
          light: { name: "Light", desc: "White background and dark text" },
        },
        language: "Language",
        enabled: "Dynamic Island",
        enabledDesc:
          "Shows prayer times, Quran verses, water reminders and system stats at the top of the screen.",
        style: "Style",
        styleNotch: "Notch",
        styleIsland: "Island",
        styleAuto: "Only when something happens",
        sizeOpen: "Size when open",
        sizeNormal: "Normal",
        sizeCompact: "Compact (visualizer)",
        sizeMedium: "Medium (compact panel)",
        sizeLarge: "Large (panel with a sidebar)",
        openHover: "Open on hover",
        distance: "Distance from top",
        atTop: "At the top",
        lower: "Lower",
        islandSize: "Island size",
        smaller: "Smaller",
        larger: "Larger",
        lightOutline: "Light outline",
        lightOutlineDesc:
          "A thin white line around the island, so it doesn't disappear on dark wallpapers.",
        glass: "Glass background",
        glassDesc:
          "The island background becomes translucent, blurring what is behind it.",
        notifications: "Show notifications in the island",
        copiedToast: "Show “Copied” when copying",
        copiedToastDesc:
          "A quick notice on the island when you copy text, an image or files.",
        volumeHud: "Show volume in the island",
        brightnessHud: "Show brightness in the island",
        sounds: "Island sounds",
        soundsDesc: "A soft chime on water reminders and island notifications.",
        shortcut: "Toggle shortcut",
        shortcutDesc: "Works globally on Windows — click to record your own shortcut.",
        shortcutRecord: "Press keys...",
        shortcutNone: "No shortcut",
        shortcutClear: "Clear",
        sectionTabs: "Tabs in Island",
        add: "Add",
        remove: "Remove",
        sectionPrayer: "Prayer & Reminders",
        city: "City (Prayer Times)",
        autoCity: "Auto",
        waterEvery: "Water reminder interval",
        verseEvery: "Quran verse rotation",
        everyMin: (m: number) => `Every ${m} min`,
        showVerse: "Show Quran verse alerts",
        showVerseDesc: "Automatically display a Quranic verse on the island on each interval.",
        prayerSound: "Prayer alert sound",
        soundRaindrop: "Raindrop",
        soundAdhan: "Soft Adhan cue",
        soundSilent: "Silent",
        resetAll: "Reset to default settings",
        startup: "Launch at Windows startup",
        startupDesc: "Enabled by default — Noor Notch opens automatically when Windows starts.",
        tabs: {
          prayer: { title: "Prayer Times", desc: "Next prayer countdown & daily times" },
          dhikr: { title: "Dhikr (Tasbih)", desc: "Tasbih, morning & evening adhkar" },
          quran: { title: "Quran Verses", desc: "Rotating short verses every few minutes" },
          radio: { title: "Quran Radio", desc: "Live broadcast (Cairo / Makkah)" },
          water: { title: "Water Reminder", desc: "Daily hydration goal & periodic alerts" },
          timer: { title: "Timer & Pomodoro", desc: "Countdown & 25m/5m focus mode" },
          clipboard: { title: "Clipboard (Pin)", desc: "Quick history of copied texts" },
          shelf: { title: "File Shelf", desc: "Drag & drop temporary file shelf" },
          system: { title: "System Monitor", desc: "Live CPU, GPU, RAM & Network" },
        },
      };

  const tabIcons: Record<NotchTab, React.ReactNode> = {
    prayer: <Moon className="w-4 h-4" />,
    dhikr: (
      <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
        <circle cx="12" cy="5" r="2" />
        <circle cx="17.5" cy="8.5" r="2" />
        <circle cx="17.5" cy="14.5" r="2" />
        <circle cx="12" cy="18" r="2" />
        <circle cx="6.5" cy="14.5" r="2" />
        <circle cx="6.5" cy="8.5" r="2" />
        <path d="M12 20v2.5" />
      </svg>
    ),
    quran: <BookOpen className="w-4 h-4" />,
    radio: <Radio className="w-4 h-4" />,
    water: <Droplets className="w-4 h-4" />,
    timer: <Timer className="w-4 h-4" />,
    clipboard: <Paperclip className="w-4 h-4" />,
    shelf: <Folder className="w-4 h-4" />,
    system: <BarChart3 className="w-4 h-4" />,
  };

  const orderedTabs: NotchTab[] = [
    ...settings.tabOrder.filter((id) => ALL_TABS.includes(id)),
    ...ALL_TABS.filter((id) => !settings.tabOrder.includes(id)),
  ];

  const handleDropTab = (targetId: NotchTab) => {
    if (!dragTabId || dragTabId === targetId) return;
    const next = [...orderedTabs];
    const fromIdx = next.indexOf(dragTabId);
    const toIdx = next.indexOf(targetId);
    if (fromIdx === -1 || toIdx === -1) return;
    next.splice(fromIdx, 1);
    next.splice(toIdx, 0, dragTabId);
    onChange({ tabOrder: next });
    setDragTabId(null);
  };

  const sliderGradient = (pct: number) =>
    isRtl
      ? `linear-gradient(to left, #0a84ff ${pct}%, #4a4d52 ${pct}%)`
      : `linear-gradient(to right, #0a84ff ${pct}%, #4a4d52 ${pct}%)`;

  return (
    <div
      className={`macos-settings-window w-[520px] max-w-[94vw] max-h-[80vh] flex flex-col overflow-hidden ${
        isRtl ? "text-right" : "text-left"
      }`}
      style={
        !isTauriEnv()
          ? { transform: `translate(${dragOffset.x}px, ${dragOffset.y}px)` }
          : undefined
      }
      dir={isRtl ? "rtl" : "ltr"}
    >
      {/* Draggable macOS Window Titlebar */}
      <div
        onMouseDown={handleTitleMouseDown}
        className="flex items-center justify-between px-4 py-3 shrink-0 border-b border-white/[0.06] cursor-grab active:cursor-grabbing select-none"
      >
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-1.5 text-[#8e8e93]">
            <button
              onClick={onClose}
              className="hover:text-white transition-colors"
              title="Back"
            >
              {isRtl ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
            </button>
            {isRtl ? (
              <ChevronLeft className="w-4 h-4 opacity-35" />
            ) : (
              <ChevronRight className="w-4 h-4 opacity-35" />
            )}
          </div>
          <span className="text-[14px] font-semibold text-white">{t.title}</span>
        </div>

        {/* macOS Traffic Lights */}
        <div className="flex items-center gap-2" dir="ltr">
          <button
            onClick={onClose}
            className="w-3 h-3 rounded-full bg-[#ff5f57] hover:brightness-110"
            title="Close"
          />
          <button
            onClick={onClose}
            className="w-3 h-3 rounded-full bg-[#febc2e] hover:brightness-110"
            title="Minimize"
          />
          <button
            onClick={onClose}
            className="w-3 h-3 rounded-full bg-[#28c840] hover:brightness-110"
            title="Zoom"
          />
        </div>
      </div>

      {/* Scrollable Body */}
      <div className="overflow-y-auto px-5 py-4 space-y-3">
        {/* Visual Themes Picker — Exact match to uploaded screenshot */}
        <div className="space-y-2">
          <div className="flex items-baseline gap-2">
            <span className="text-[13px] font-semibold text-[#f5f5f7]">
              {t.sectionThemes}
            </span>
            <span className="text-[11px] text-[#98989d]">
              {t.sectionThemesDesc}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-2">
            {(
              [
                {
                  id: "apple",
                  previewBg: "#000000",
                  cardBg: "#0c0c0e",
                  cardBorder: "rgba(255,255,255,0.08)",
                  pillBg: "#1a1a1d",
                },
                {
                  id: "liquid",
                  previewBg:
                    "linear-gradient(145deg, rgba(255,255,255,0.38) 0%, rgba(255,255,255,0.10) 45%, rgba(120,160,255,0.22) 100%), linear-gradient(135deg, #2b1d36 0%, #1c2f4f 100%)",
                  cardBg: "rgba(255,255,255,0.18)",
                  cardBorder: "rgba(255,255,255,0.42)",
                  pillBg: "rgba(255,255,255,0.3)",
                },
                {
                  id: "midnight",
                  previewBg: "linear-gradient(180deg, #0e1e47 0%, #09132e 100%)",
                  cardBg: "#162a5c",
                  cardBorder: "rgba(94,162,255,0.22)",
                  pillBg: "#0a84ff",
                },
                {
                  id: "light",
                  previewBg: "#ffffff",
                  cardBg: "#e9e9ee",
                  cardBorder: "rgba(0,0,0,0.06)",
                  pillBg: "#d1d1d6",
                },
              ] as Array<{
                id: IslandTheme;
                previewBg: string;
                cardBg: string;
                cardBorder: string;
                pillBg: string;
              }>
            ).map((th) => {
              const active = settings.islandTheme === th.id;
              const info = t.themes[th.id];
              return (
                <button
                  key={th.id}
                  type="button"
                  onClick={() =>
                    onChange({
                      islandTheme: th.id,
                      theme: th.id === "light" ? "light" : "dark",
                    })
                  }
                  className={`relative rounded-[12px] p-2 flex flex-col gap-2 text-start transition-all border ${
                    active
                      ? "bg-[#1a1f2b] border-[#0a84ff] shadow-[0_0_0_1px_rgba(10,132,255,0.4)]"
                      : "bg-[#26282b] border-white/[0.08] hover:border-white/20"
                  }`}
                >
                  {/* Miniature visual preview */}
                  <div
                    className="w-full h-[48px] rounded-[8px] p-1.5 flex flex-col justify-between border border-white/10"
                    style={{ background: th.previewBg }}
                  >
                    <div className="flex justify-center">
                      <div
                        className="w-10 h-2 rounded-full"
                        style={{ background: th.pillBg }}
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-1">
                      <div
                        className="h-3.5 rounded-[4px] flex items-center px-1 gap-0.5"
                        style={{
                          background: th.cardBg,
                          border: `1px solid ${th.cardBorder}`,
                        }}
                      >
                        <span className="w-1.5 h-1.5 rounded-[2px] bg-[#0a84ff]" />
                        <span className="flex-1 h-[2px] rounded-full bg-white/40" />
                      </div>
                      <div
                        className="h-3.5 rounded-[4px] flex items-center px-1 gap-0.5"
                        style={{
                          background: th.cardBg,
                          border: `1px solid ${th.cardBorder}`,
                        }}
                      >
                        <span className="w-1.5 h-1.5 rounded-[2px] bg-[#ff375f]" />
                        <span className="flex-1 h-[2px] rounded-full bg-white/40" />
                      </div>
                    </div>
                    <div
                      className="h-1.5 rounded-full"
                      style={{ background: th.cardBg }}
                    />
                  </div>

                  {/* Label + description */}
                  <div className="min-w-0">
                    <div className="text-[12px] font-bold text-white leading-tight">
                      {info.name}
                    </div>
                    <div className="text-[9.5px] text-[#98989d] leading-snug mt-0.5 line-clamp-2">
                      {info.desc}
                    </div>
                  </div>

                  {/* Active blue checkmark badge */}
                  {active && (
                    <span
                      className={`absolute top-1.5 ${
                        isRtl ? "left-1.5" : "right-1.5"
                      } w-4 h-4 rounded-full bg-[#0a84ff] text-white flex items-center justify-center`}
                    >
                      <Check className="w-2.5 h-2.5" strokeWidth={3} />
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        <div className="text-[13px] font-semibold text-[#f5f5f7] pt-1">
          {t.sectionMain}
        </div>

        <div className="macos-settings-group">
          {/* Language Switcher */}
          <div className="macos-settings-row flex items-center justify-between gap-4">
            <RowHeader title={t.language} />
            <div className="inline-flex items-center rounded-[8px] bg-[#1b1c1f] p-0.5 border border-white/[0.08]">
              <button
                type="button"
                onClick={() => onChange({ language: "ar" })}
                className={`px-3 py-1 rounded-[6px] text-[11.5px] font-medium transition-colors ${
                  isRtl ? "bg-[#0a84ff] text-white" : "text-[#98989d] hover:text-white"
                }`}
              >
                العربية
              </button>
              <button
                type="button"
                onClick={() => onChange({ language: "en" })}
                className={`px-3 py-1 rounded-[6px] text-[11.5px] font-medium transition-colors ${
                  !isRtl ? "bg-[#0a84ff] text-white" : "text-[#98989d] hover:text-white"
                }`}
              >
                English
              </button>
            </div>
          </div>

          {/* Master toggle */}
          <div className="macos-settings-row flex items-center justify-between gap-4">
            <RowHeader title={t.enabled} description={t.enabledDesc} />
            <MacSwitch
              checked={settings.islandEnabled}
              onToggle={() => onChange({ islandEnabled: !settings.islandEnabled })}
              isRtl={isRtl}
            />
          </div>

          {/* Style */}
          <div className="macos-settings-row flex items-center justify-between gap-4">
            <RowHeader title={t.style} />
            <MacSelect<IslandStyle>
              value={settings.style}
              isRtl={isRtl}
              onChange={(v) => onChange({ style: v })}
              options={[
                { value: "notch", label: t.styleNotch },
                { value: "island", label: t.styleIsland },
                { value: "auto", label: t.styleAuto },
              ]}
            />
          </div>

          {/* Size when open */}
          <div className="macos-settings-row flex items-center justify-between gap-4">
            <RowHeader title={t.sizeOpen} />
            <MacSelect<OpenSize>
              value={settings.sizeWhenOpen}
              isRtl={isRtl}
              onChange={(v) => onChange({ sizeWhenOpen: v })}
              options={[
                { value: "normal", label: t.sizeNormal },
                { value: "compact", label: t.sizeCompact },
                { value: "medium", label: t.sizeMedium },
                { value: "large", label: t.sizeLarge },
              ]}
            />
          </div>

          {/* Open on hover */}
          <div className="macos-settings-row flex items-center justify-between gap-4">
            <RowHeader title={t.openHover} />
            <MacSwitch
              checked={settings.openOnHover}
              onToggle={() => onChange({ openOnHover: !settings.openOnHover })}
              isRtl={isRtl}
            />
          </div>

          {/* Distance from top */}
          <div className="macos-settings-row flex items-center justify-between gap-4">
            <span className="text-[13px] font-medium text-[#f5f5f7] shrink-0">
              {t.distance}
            </span>
            <div className="flex items-center gap-2.5 flex-1 max-w-[260px]">
              <span className="text-[11px] text-[#98989d] whitespace-nowrap">
                {t.atTop}
              </span>
              <input
                type="range"
                min={0}
                max={40}
                step={2}
                value={settings.distanceFromTop}
                onChange={(e) => onChange({ distanceFromTop: Number(e.target.value) })}
                className="macos-slider flex-1"
                style={{ background: sliderGradient(distPct) }}
              />
              <span className="text-[11px] text-[#98989d] whitespace-nowrap">
                {t.lower}
              </span>
            </div>
          </div>

          {/* Island size */}
          <div className="macos-settings-row flex items-center justify-between gap-4">
            <span className="text-[13px] font-medium text-[#f5f5f7] shrink-0">
              {t.islandSize}
            </span>
            <div className="flex items-center gap-2.5 flex-1 max-w-[260px]">
              <span className="text-[11px] text-[#98989d] whitespace-nowrap">
                {t.smaller}
              </span>
              <input
                type="range"
                min={0.85}
                max={1.2}
                step={0.05}
                value={settings.islandScale}
                onChange={(e) => onChange({ islandScale: Number(e.target.value) })}
                className="macos-slider flex-1"
                style={{ background: sliderGradient(scalePct) }}
              />
              <span className="text-[11px] text-[#98989d] whitespace-nowrap">
                {t.larger}
              </span>
            </div>
          </div>

          {/* Light outline */}
          <div className="macos-settings-row flex items-center justify-between gap-4">
            <RowHeader title={t.lightOutline} description={t.lightOutlineDesc} />
            <MacSwitch
              checked={settings.lightOutline}
              onToggle={() => onChange({ lightOutline: !settings.lightOutline })}
              isRtl={isRtl}
            />
          </div>

          {/* Glass background */}
          <div className="macos-settings-row flex items-center justify-between gap-4">
            <RowHeader title={t.glass} description={t.glassDesc} />
            <MacSwitch
              checked={settings.glassBackground}
              onToggle={() => onChange({ glassBackground: !settings.glassBackground })}
              isRtl={isRtl}
            />
          </div>

          {/* Show notifications */}
          <div className="macos-settings-row flex items-center justify-between gap-4">
            <RowHeader title={t.notifications} />
            <MacSwitch
              checked={settings.showNotifications}
              onToggle={() => onChange({ showNotifications: !settings.showNotifications })}
              isRtl={isRtl}
            />
          </div>

          {/* Show "Copied" when copying */}
          <div className="macos-settings-row flex items-center justify-between gap-4">
            <RowHeader title={t.copiedToast} description={t.copiedToastDesc} />
            <MacSwitch
              checked={settings.showCopiedToast}
              onToggle={() => onChange({ showCopiedToast: !settings.showCopiedToast })}
              isRtl={isRtl}
            />
          </div>

          {/* Show volume in the island */}
          <div className="macos-settings-row flex items-center justify-between gap-4">
            <RowHeader title={t.volumeHud} />
            <MacSwitch
              checked={settings.showVolumeInIsland}
              onToggle={() =>
                onChange({ showVolumeInIsland: !settings.showVolumeInIsland })
              }
              isRtl={isRtl}
            />
          </div>

          {/* Show brightness in the island */}
          <div className="macos-settings-row flex items-center justify-between gap-4">
            <RowHeader title={t.brightnessHud} />
            <MacSwitch
              checked={settings.showBrightnessInIsland}
              onToggle={() =>
                onChange({
                  showBrightnessInIsland: !settings.showBrightnessInIsland,
                })
              }
              isRtl={isRtl}
            />
          </div>

          {/* Island sounds */}
          <div className="macos-settings-row flex items-center justify-between gap-4">
            <RowHeader title={t.sounds} description={t.soundsDesc} />
            <MacSwitch
              checked={settings.islandSounds}
              onToggle={() =>
                onChange({
                  islandSounds: !settings.islandSounds,
                  waterSoundEnabled: !settings.islandSounds,
                })
              }
              isRtl={isRtl}
            />
          </div>

          {/* Global Toggle Shortcut Recorder */}
          <div className="macos-settings-row flex items-center justify-between gap-4">
            <RowHeader title={t.shortcut} description={t.shortcutDesc} />
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => setRecordingShortcut((v) => !v)}
                dir="ltr"
                className={`rounded-[7px] px-2.5 py-1 text-[11.5px] font-mono font-medium transition-colors border whitespace-nowrap ${
                  recordingShortcut
                    ? "bg-[#0a84ff] border-[#0a84ff] text-white animate-pulse"
                    : "bg-[#1b1c1f] border-white/15 text-[#f5f5f7] hover:border-white/30"
                }`}
              >
                {recordingShortcut
                  ? t.shortcutRecord
                  : settings.toggleShortcut || t.shortcutNone}
              </button>
              {settings.toggleShortcut && !recordingShortcut && (
                <button
                  type="button"
                  onClick={() => onChange({ toggleShortcut: "" })}
                  className="text-[11px] text-[#98989d] hover:text-[#ff6961] transition-colors px-1"
                >
                  {t.shortcutClear}
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Tabs Manager (Add / Remove + Drag & Drop Reorder) */}
        <div className="text-[13px] font-semibold text-[#f5f5f7] pt-1">
          {t.sectionTabs}
        </div>
        <div className="macos-settings-group">
          {orderedTabs.map((tabId) => {
            const isAdded = settings.enabledTabs.includes(tabId);
            const isOnlyOne = isAdded && settings.enabledTabs.length <= 1;
            const info = t.tabs[tabId];

            const handleToggleTab = () => {
              if (isAdded) {
                if (isOnlyOne) return;
                onChange({
                  enabledTabs: settings.enabledTabs.filter((id) => id !== tabId),
                });
              } else {
                onChange({
                  enabledTabs: [...settings.enabledTabs, tabId],
                });
              }
            };

            return (
              <div
                key={tabId}
                draggable
                onDragStart={() => setDragTabId(tabId)}
                onDragOver={(e) => e.preventDefault()}
                onDrop={() => handleDropTab(tabId)}
                onDragEnd={() => setDragTabId(null)}
                className={`macos-settings-row flex items-center justify-between gap-3 cursor-grab active:cursor-grabbing ${
                  dragTabId === tabId ? "opacity-50" : ""
                }`}
              >
                <div className="flex items-center gap-2 min-w-0 flex-1">
                  <GripVertical className="w-3.5 h-3.5 text-[#636366] shrink-0" />
                  <div className="w-7 h-7 rounded-[8px] bg-[#32353b] text-[#e5e5ea] flex items-center justify-center shrink-0">
                    {tabIcons[tabId]}
                  </div>
                  <RowHeader title={info.title} description={info.desc} />
                </div>

                <button
                  type="button"
                  onClick={handleToggleTab}
                  disabled={isOnlyOne}
                  className={`flex items-center gap-1 rounded-full px-3 py-1 text-[11px] font-semibold shrink-0 transition-colors ${
                    isAdded
                      ? isOnlyOne
                        ? "bg-white/5 text-[#636366] cursor-not-allowed"
                        : "bg-[#ff453a]/15 hover:bg-[#ff453a]/25 text-[#ff6961]"
                      : "bg-[#0a84ff] hover:bg-[#3395ff] text-white"
                  }`}
                >
                  {isAdded ? (
                    <>
                      <Minus className="w-3 h-3" strokeWidth={2.4} />
                      <span>{t.remove}</span>
                    </>
                  ) : (
                    <>
                      <Plus className="w-3 h-3" strokeWidth={2.4} />
                      <span>{t.add}</span>
                    </>
                  )}
                </button>
              </div>
            );
          })}
        </div>

        {/* Prayer & Reminders */}
        <div className="text-[13px] font-semibold text-[#f5f5f7] pt-1">
          {t.sectionPrayer}
        </div>
        <div className="macos-settings-group">
          <div className="macos-settings-row space-y-2">
            <div className="flex items-center justify-between gap-4">
              <RowHeader
                title={t.city}
                description={
                  settings.customCity
                    ? `${settings.customCity.nameEn}`
                    : undefined
                }
              />
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    onChange({
                      cityId: detectCityIdFromTimezone(),
                      customCity: null,
                    });
                    setCityResults([]);
                    setCityQuery("");
                  }}
                  className="rounded-[7px] bg-white/[0.06] hover:bg-white/[0.12] px-2 py-1 text-[11px] font-medium text-[#e5e5ea] transition-colors"
                  title={isRtl ? "تحديد تلقائي حسب المنطقة الزمنية" : "Auto-detect from timezone"}
                >
                  {t.autoCity}
                </button>
                <MacSelect<string>
                  value={settings.customCity ? settings.customCity.id : settings.cityId}
                  isRtl={isRtl}
                  onChange={(v) => {
                    if (settings.customCity && v === settings.customCity.id) return;
                    onChange({ cityId: v, customCity: null });
                  }}
                  options={[
                    ...(settings.customCity
                      ? [
                          {
                            value: settings.customCity.id,
                            label: isRtl
                              ? settings.customCity.nameAr
                              : settings.customCity.nameEn,
                          },
                        ]
                      : []),
                    ...CITIES.map((c) => ({
                      value: c.id,
                      label: isRtl ? c.nameAr : c.nameEn,
                    })),
                  ]}
                />
              </div>
            </div>

            {/* Global city search bar */}
            <form onSubmit={handleCitySearch} className="flex items-center gap-1.5">
              <div className="flex-1 flex items-center gap-1.5 rounded-[8px] bg-[#1b1c1f] border border-white/[0.08] px-2.5 py-1.5">
                <Search className="w-3.5 h-3.5 text-[#8e8e93] shrink-0" />
                <input
                  value={cityQuery}
                  onChange={(e) => setCityQuery(e.target.value)}
                  placeholder={isRtl ? "ابحث عن أي مدينة (مثل: الزقازيق، لندن، Paris)..." : "Search any city worldwide..."}
                  className="flex-1 min-w-0 bg-transparent text-[11.5px] text-white placeholder-[#636366] focus:outline-none"
                />
              </div>
              <button
                type="submit"
                className="rounded-[8px] bg-[#0a84ff] hover:bg-[#3395ff] text-white px-3 py-1.5 text-[11px] font-semibold shrink-0 transition-colors"
              >
                {searchingCity ? "..." : isRtl ? "بحث" : "Search"}
              </button>
            </form>

            {cityResults.length > 0 && (
              <div className="max-h-[120px] overflow-y-auto rounded-[8px] bg-[#1b1c1f] border border-white/[0.08] p-1 space-y-0.5">
                {cityResults.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => {
                      const isPreset = CITIES.some((p) => p.id === c.id);
                      if (isPreset) {
                        onChange({ cityId: c.id, customCity: null });
                      } else {
                        onChange({ cityId: c.id, customCity: c });
                      }
                      setCityResults([]);
                      setCityQuery("");
                    }}
                    className="w-full flex items-center justify-between rounded-[6px] px-2.5 py-1.5 text-[11.5px] text-[#e5e5ea] hover:bg-[#0a84ff] hover:text-white transition-colors"
                  >
                    <span className="truncate">{isRtl ? c.nameAr : c.nameEn}</span>
                    <span className="text-[10px] opacity-65 shrink-0">{c.nameEn.includes("•") ? c.nameEn.split("•")[1].trim() : c.method}</span>
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="macos-settings-row flex items-center justify-between gap-4">
            <RowHeader title={t.waterEvery} />
            <MacSelect<number>
              value={settings.waterIntervalMin}
              isRtl={isRtl}
              onChange={(v) => onChange({ waterIntervalMin: v })}
              options={[15, 30, 45, 60, 90, 120].map((m) => ({
                value: m,
                label: t.everyMin(m),
              }))}
            />
          </div>

          <div className="macos-settings-row flex items-center justify-between gap-4">
            <RowHeader title={t.verseEvery} />
            <MacSelect<number>
              value={settings.verseIntervalMin}
              isRtl={isRtl}
              onChange={(v) => onChange({ verseIntervalMin: v })}
              options={[1, 3, 5, 10, 15, 30].map((m) => ({
                value: m,
                label: t.everyMin(m),
              }))}
            />
          </div>

          <div className="macos-settings-row flex items-center justify-between gap-4">
            <RowHeader title={t.showVerse} description={t.showVerseDesc} />
            <MacSwitch
              checked={settings.showVerseInPill}
              onToggle={() => onChange({ showVerseInPill: !settings.showVerseInPill })}
              isRtl={isRtl}
            />
          </div>

          <div className="macos-settings-row flex items-center justify-between gap-4">
            <RowHeader title={t.prayerSound} />
            <MacSelect<PrayerSound>
              value={settings.prayerSound}
              isRtl={isRtl}
              onChange={(v) => {
                onChange({ prayerSound: v });
                if (v === "raindrop") playSoftChime();
              }}
              options={[
                { value: "raindrop", label: t.soundRaindrop },
                { value: "silent", label: t.soundSilent },
              ]}
            />
          </div>

          <div className="macos-settings-row flex items-center justify-between gap-4">
            <RowHeader title={t.startup} description={t.startupDesc} />
            <MacSwitch
              checked={settings.autoStart}
              onToggle={() => onChange({ autoStart: !settings.autoStart })}
              isRtl={isRtl}
            />
          </div>

          {/* Automatic Updater Check */}
          <div className="macos-settings-row flex items-center justify-between gap-4">
            <RowHeader
              title={isRtl ? "التحديثات التلقائية" : "Updates"}
              description={
                updateStatusMsg ||
                updateStatus ||
                (availableUpdate?.available
                  ? isRtl
                    ? `يتوفر إصدار جديد (v${availableUpdate.version}) جاهز للتثبيت`
                    : `New version v${availableUpdate.version} is ready to install`
                  : isRtl
                  ? "الإصدار الحالي v1.0.7 — تحديث تلقائي من GitHub"
                  : "Current version v1.0.7 — auto-update via GitHub")
              }
            />
            <button
              type="button"
              disabled={updating || installingUpdate}
              onClick={handleCheckUpdate}
              className={`rounded-full disabled:opacity-60 px-3 py-1 text-[11px] font-semibold shrink-0 transition-colors ${
                availableUpdate?.available
                  ? "bg-[#30d158] hover:bg-[#34d75b] text-black"
                  : "bg-[#0a84ff] hover:bg-[#3395ff] text-white"
              }`}
            >
              {updating || installingUpdate
                ? "..."
                : availableUpdate?.available
                ? isRtl
                  ? "تحديث الآن"
                  : "Update now"
                : isRtl
                ? "تحقق الآن"
                : "Check now"}
            </button>
          </div>
        </div>

        {/* Reset to defaults button */}
        <button
          type="button"
          onClick={() => onChange({ ...DEFAULT_SETTINGS })}
          className="w-full rounded-[10px] border border-[#ff453a]/30 bg-[#ff453a]/10 hover:bg-[#ff453a]/20 text-[#ff6961] py-2 text-[12px] font-semibold flex items-center justify-center gap-1.5 transition-colors"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span>{t.resetAll}</span>
        </button>

        {/* Quiet Sadaqah Jariyah footer */}
        <div className="pt-2 pb-1 text-center space-y-1">
          <div className="text-[11px] text-[#c7c7cc]">
            {isRtl
              ? "صدقة جارية على روح جدتي وجدي وخالتي رحمهم الله • نسألكم الدعاء"
              : "Sadaqah Jariyah for my grandmother, grandfather & aunt — please pray for them"}
          </div>
          <div className="text-[10.5px] text-[#8e8e93]">
            {isRtl
              ? "شارك البرنامج مع أصدقائك بنية الأجر والدعاء 🤍"
              : "Share this app with friends for ongoing reward & dua 🤍"}
          </div>
          <div className="flex items-center justify-center gap-3 pt-1 text-[10.5px] text-[#98989d]" dir="ltr">
            <button
              type="button"
              onClick={() => void openExternalUrlSafe("https://www.linkedin.com/in/youssefelbaz/")}
              className="hover:text-[#0a84ff] transition-colors"
            >
              LinkedIn
            </button>
            <span className="opacity-35">•</span>
            <button
              type="button"
              onClick={() => void openExternalUrlSafe("mailto:youssefelbaz119@gmail.com")}
              className="hover:text-[#0a84ff] transition-colors"
            >
              youssefelbaz119@gmail.com
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
