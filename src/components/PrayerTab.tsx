import React from "react";
import { Moon } from "lucide-react";
import { CityOption } from "../types";
import { formatCountdown, PrayerSchedule } from "../utils/prayer";

interface PrayerTabProps {
  schedule: PrayerSchedule;
  city: CityOption;
}

export const PrayerTab: React.FC<PrayerTabProps> = ({ schedule, city }) => {
  const elapsedMs = Math.max(0, Date.now() - schedule.previousTime.getTime());

  const formatShortHm = (ms: number) => {
    const totalMin = Math.floor(Math.max(0, ms) / 60000);
    const h = Math.floor(totalMin / 60);
    const m = totalMin % 60;
    return `${h}:${String(m).padStart(2, "0")}`;
  };

  return (
    <div className="space-y-3 pt-1">
      {/* Top Row — Apple Media Card feel */}
      <div className="flex items-center justify-between gap-3 px-1">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-11 h-11 rounded-[12px] bg-gradient-to-br from-[#2b2416] via-[#1c1a17] to-[#0f172a] border border-white/10 flex items-center justify-center shrink-0">
            <Moon className="w-5 h-5 text-[#f5d58c]" strokeWidth={1.85} />
          </div>
          <div className="min-w-0">
            <div className="text-[10.5px] text-[#8e8e93] font-medium mb-0.5">
              الصلاة القادمة
            </div>
            <div className="text-[15px] font-bold text-white leading-tight truncate">
              {schedule.nextPrayer.labelAr} • {schedule.nextPrayer.formattedTime}
            </div>
            <div className="text-[11px] text-[#8e8e93] mt-0.5 truncate">
              {city.nameAr} • {schedule.hijriDate}
            </div>
          </div>
        </div>
      </div>

      {/* Progress Bar Row (Elapsed ━━━ -Remaining) */}
      <div className="flex items-center gap-2.5 px-1" dir="ltr">
        <span className="text-[11px] font-mono text-[#e5e5ea] tabular-nums w-9">
          {formatShortHm(elapsedMs)}
        </span>
        <div className="flex-1 h-[4px] rounded-full bg-white/20 overflow-hidden">
          <div
            className="h-full rounded-full bg-white transition-all duration-700"
            style={{ width: `${schedule.progressPercent}%` }}
          />
        </div>
        <span className="text-[11px] font-mono text-[#f5e6c8] tabular-nums w-12 text-right">
          -{formatCountdown(schedule.remainingMs).replace(/^0:/, "")}
        </span>
      </div>

      {/* Bottom Prayer Times Row (display-only, no Dhikr hijack on click) */}
      <div className="flex items-center justify-between gap-1 pt-0.5 px-0.5">
        {schedule.prayers
          .filter((p) => p.key !== "sunrise")
          .map((prayer) => (
            <div
              key={prayer.key}
              className={`flex-1 rounded-[10px] py-1.5 px-1 text-center transition-colors ${
                prayer.isNext ? "bg-[#232326] text-white" : "text-[#8e8e93]"
              }`}
            >
              <div className="text-[10px] font-medium leading-tight">
                {prayer.labelAr}
              </div>
              <div
                className={`text-[10.5px] font-semibold tabular-nums mt-0.5 ${
                  prayer.isNext ? "text-white" : "text-[#c7c7cc]"
                }`}
              >
                {prayer.formattedTime.replace(" ص", "").replace(" م", "")}
              </div>
            </div>
          ))}
      </div>
    </div>
  );
};
