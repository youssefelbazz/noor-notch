import React from "react";
import { CITIES } from "../data/cities";
import { AppSettings } from "../types";

interface SettingsTabProps {
  settings: AppSettings;
  onChange: (patch: Partial<AppSettings>) => void;
}

const MiniToggle: React.FC<{
  label: string;
  checked: boolean;
  onToggle: () => void;
}> = ({ label, checked, onToggle }) => (
  <button
    onClick={onToggle}
    className="flex items-center justify-between apple-card apple-card-hover px-3 py-2 text-[11.5px] w-full"
  >
    <span className="text-[#e5e5ea]">{label}</span>
    <span
      className={`w-7 h-4 rounded-full relative transition-colors ${
        checked ? "bg-[#30d158]" : "bg-[#3a3a3c]"
      }`}
    >
      <span
        className={`w-3 h-3 rounded-full bg-white shadow absolute top-0.5 transition-all ${
          checked ? "left-0.5" : "right-0.5"
        }`}
      />
    </span>
  </button>
);

export const SettingsTab: React.FC<SettingsTabProps> = ({ settings, onChange }) => {
  return (
    <div className="space-y-2 pt-1">
      <div className="grid grid-cols-2 gap-2">
        <div className="apple-card px-3 py-1.5 flex items-center justify-between text-[11.5px]">
          <span className="text-[#8e8e93]">المدينة</span>
          <select
            value={settings.cityId}
            onChange={(e) => onChange({ cityId: e.target.value })}
            className="bg-transparent text-white font-medium focus:outline-none text-left"
          >
            {CITIES.map((c) => (
              <option key={c.id} value={c.id} className="bg-[#141416] text-white">
                {c.nameAr}
              </option>
            ))}
          </select>
        </div>

        <div className="apple-card px-3 py-1.5 flex items-center justify-between text-[11.5px]">
          <span className="text-[#8e8e93]">المياه كل</span>
          <select
            value={settings.waterIntervalMin}
            onChange={(e) => onChange({ waterIntervalMin: Number(e.target.value) })}
            className="bg-transparent text-white font-medium focus:outline-none"
          >
            {[15, 30, 45, 60, 90, 120].map((m) => (
              <option key={m} value={m} className="bg-[#141416] text-white">
                {m} د
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <MiniToggle
          label="الآية في النوتش"
          checked={settings.showVerseInPill}
          onToggle={() => onChange({ showVerseInPill: !settings.showVerseInPill })}
        />
        <MiniToggle
          label="تشغيل مع ويندوز"
          checked={settings.autoStart}
          onToggle={() => onChange({ autoStart: !settings.autoStart })}
        />
      </div>
    </div>
  );
};
