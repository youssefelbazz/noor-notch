import React, { useState } from "react";
import { ChevronDown, ChevronUp, Pause, Play, Radio, Volume2 } from "lucide-react";

export const RADIO_STATIONS = [
  {
    id: "cairo",
    name: "إذاعة القرآن الكريم — القاهرة",
    shortName: "القاهرة",
    subtitle: "بث مباشر 24 ساعة",
    url: "https://stream.radiojar.com/8s5u5tpdtwzuv",
  },
  {
    id: "makkah",
    name: "تلاوات الحرم المكي",
    shortName: "الحرم المكي",
    subtitle: "بث مباشر متواصل",
    url: "https://backup.qurango.net/radio/tarateel",
  },
  {
    id: "minshawi",
    name: "محمد صديق المنشاوي",
    shortName: "المنشاوي",
    subtitle: "تلاوة مجوّدة / مرتّلة",
    url: "https://backup.qurango.net/radio/mohammed_siddiq_alminshawi",
  },
  {
    id: "abdulbasit",
    name: "عبدالباسط عبدالصمد",
    shortName: "عبدالباسط",
    subtitle: "بث متواصل",
    url: "https://backup.qurango.net/radio/abdulbasit_abdulsamad_mojawwad",
  },
  {
    id: "husary",
    name: "محمود خليل الحصري",
    shortName: "الحصري",
    subtitle: "بث متواصل",
    url: "https://backup.qurango.net/radio/mahmoud_khalil_alhussary",
  },
  {
    id: "alafasy",
    name: "مشاري راشد العفاسي",
    shortName: "العفاسي",
    subtitle: "بث متواصل",
    url: "https://backup.qurango.net/radio/mishary_alafasi",
  },
  {
    id: "sudais",
    name: "عبدالرحمن السديس",
    shortName: "السديس",
    subtitle: "بث متواصل",
    url: "https://backup.qurango.net/radio/abdulrahman_alsudaes",
  },
  {
    id: "maher",
    name: "ماهر المعيقلي",
    shortName: "المعيقلي",
    subtitle: "بث متواصل",
    url: "https://backup.qurango.net/radio/maher_al_meaqli",
  },
  {
    id: "dosari",
    name: "ياسر الدوسري",
    shortName: "الدوسري",
    subtitle: "بث متواصل",
    url: "https://backup.qurango.net/radio/yasser_aldosari",
  },
  {
    id: "fares",
    name: "فارس عباد",
    shortName: "فارس عباد",
    subtitle: "بث متواصل",
    url: "https://backup.qurango.net/radio/fares_abbad",
  },
  {
    id: "ayyub",
    name: "محمد أيوب",
    shortName: "محمد أيوب",
    subtitle: "بث متواصل",
    url: "https://backup.qurango.net/radio/mohammed_ayyub",
  },
  {
    id: "alijaber",
    name: "علي جابر",
    shortName: "علي جابر",
    subtitle: "بث متواصل",
    url: "https://backup.qurango.net/radio/ali_jaber",
  },
];

interface RadioTabProps {
  stationIdx: number;
  playing: boolean;
  loading: boolean;
  error: string | null;
  volume: number;
  onTogglePlay: () => void;
  onSwitchStation: (idx: number) => void;
  onVolumeChange: (v: number) => void;
}

export const RadioTab: React.FC<RadioTabProps> = ({
  stationIdx,
  playing,
  loading,
  error,
  volume,
  onTogglePlay,
  onSwitchStation,
  onVolumeChange,
}) => {
  const [listOpen, setListOpen] = useState(false);
  const station = RADIO_STATIONS[stationIdx] ?? RADIO_STATIONS[0];

  return (
    <div className="space-y-2.5 pt-1">
      {/* Main Station Card */}
      <div className="apple-card p-3 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-[12px] bg-gradient-to-br from-[#0f3d2e] to-[#0a1f18] border border-[#30d158]/25 flex items-center justify-center shrink-0">
            <Radio className="w-5 h-5 text-[#30d158]" strokeWidth={1.9} />
          </div>
          <div className="min-w-0">
            <div className="text-[13px] font-bold text-white truncate">
              {station.name}
            </div>
            <div className="text-[10.5px] text-[#8e8e93] mt-0.5 flex items-center gap-1.5">
              {playing && (
                <span className="w-1.5 h-1.5 rounded-full bg-[#ff9f0a] animate-pulse" />
              )}
              <span>{loading ? "جاري الاتصال..." : error || station.subtitle}</span>
            </div>
          </div>
        </div>

        <button
          onClick={onTogglePlay}
          className="w-9 h-9 rounded-full bg-white text-black hover:bg-zinc-200 flex items-center justify-center shrink-0 transition-transform active:scale-95"
          title={playing ? "إيقاف وفصل البث" : "تشغيل"}
        >
          {playing ? (
            <Pause className="w-4 h-4 fill-current" />
          ) : (
            <Play className="w-4 h-4 fill-current ml-0.5" />
          )}
        </button>
      </div>

      {/* Expandable Reciters / Stations List */}
      {listOpen && (
        <div className="apple-card p-1.5 max-h-[108px] overflow-y-auto space-y-0.5">
          {RADIO_STATIONS.map((s, i) => {
            const active = i === stationIdx;
            return (
              <button
                key={s.id}
                onClick={() => {
                  onSwitchStation(i);
                  setListOpen(false);
                }}
                className={`w-full flex items-center justify-between rounded-[10px] px-2.5 py-1.5 text-[11.5px] transition-colors ${
                  active
                    ? "bg-[#232326] text-white font-semibold"
                    : "text-[#c7c7cc] hover:bg-white/[0.06]"
                }`}
              >
                <span className="truncate">{s.name}</span>
                {active && (
                  <span className="w-1.5 h-1.5 rounded-full bg-[#30d158] shrink-0" />
                )}
              </button>
            );
          })}
        </div>
      )}

      {/* List Toggle + Volume */}
      <div className="flex items-center justify-between gap-2 px-0.5">
        <button
          onClick={() => setListOpen((v) => !v)}
          className="flex items-center gap-1.5 rounded-full bg-[#1c1c1e] hover:bg-[#2c2c2e] px-3 py-1 text-[11px] font-medium text-white transition-colors"
        >
          <span>اختر القارئ / الإذاعة ({RADIO_STATIONS.length})</span>
          {listOpen ? (
            <ChevronUp className="w-3.5 h-3.5 text-[#8e8e93]" />
          ) : (
            <ChevronDown className="w-3.5 h-3.5 text-[#8e8e93]" />
          )}
        </button>

        <div className="flex items-center gap-1.5 w-[108px]" dir="ltr">
          <Volume2 className="w-3.5 h-3.5 text-[#8e8e93] shrink-0" />
          <input
            type="range"
            min={0}
            max={1}
            step={0.05}
            value={volume}
            onChange={(e) => onVolumeChange(Number(e.target.value))}
            className="macos-slider flex-1"
            style={{
              background: `linear-gradient(to right, #30d158 ${Math.round(
                volume * 100
              )}%, #3a3a3c ${Math.round(volume * 100)}%)`,
            }}
          />
        </div>
      </div>
    </div>
  );
};
