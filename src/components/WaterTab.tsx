import React from "react";
import { Bell, Droplets, Plus, RotateCcw } from "lucide-react";
import { formatCountdown } from "../utils/prayer";

interface WaterTabProps {
  cupsToday: number;
  goalCups: number;
  nextReminderMs: number;
  intervalMin: number;
  onDrinkCup: () => void;
  onResetCups: () => void;
  onTestReminder: () => void;
}

export const WaterTab: React.FC<WaterTabProps> = ({
  cupsToday,
  goalCups,
  nextReminderMs,
  intervalMin,
  onDrinkCup,
  onResetCups,
  onTestReminder,
}) => {
  const pct = Math.min(100, Math.round((cupsToday / Math.max(1, goalCups)) * 100));

  return (
    <div className="space-y-3 pt-1">
      <div className="apple-card p-3.5 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-[12px] bg-[#0a84ff]/15 flex items-center justify-center">
            <Droplets className="w-5 h-5 text-[#0a84ff]" strokeWidth={2} />
          </div>
          <div>
            <div className="text-[11px] text-[#8e8e93]">شرب المياه</div>
            <div className="text-[20px] font-semibold text-white tabular-nums leading-tight">
              {cupsToday} <span className="text-[12px] text-[#8e8e93] font-normal">/ {goalCups}</span>
            </div>
          </div>
        </div>

        <button
          onClick={onDrinkCup}
          className="flex items-center gap-1 rounded-full bg-white text-black hover:bg-zinc-200 px-3 py-1.5 text-[11.5px] font-semibold transition-colors active:scale-95"
        >
          <Plus className="w-3.5 h-3.5" strokeWidth={2.4} />
          <span>شربت</span>
        </button>
      </div>

      {/* Progress bar */}
      <div className="flex items-center gap-2.5 px-1" dir="ltr">
        <span className="text-[11px] font-mono text-[#0a84ff] tabular-nums">{pct}%</span>
        <div className="flex-1 h-[4px] rounded-full bg-white/15 overflow-hidden">
          <div
            className="h-full rounded-full bg-[#0a84ff] transition-all duration-500"
            style={{ width: `${pct}%` }}
          />
        </div>
        <span className="text-[11px] font-mono text-[#8e8e93] tabular-nums">
          {formatCountdown(nextReminderMs).replace(/^0:/, "")}
        </span>
      </div>

      <div className="flex items-center justify-between text-[11px] text-[#8e8e93] px-1">
        <button
          onClick={onTestReminder}
          className="hover:text-white transition-colors flex items-center gap-1"
        >
          <Bell className="w-3 h-3" />
          <span>جرّب التنبيه (كل {intervalMin} د)</span>
        </button>
        <button
          onClick={onResetCups}
          className="hover:text-white transition-colors flex items-center gap-1"
        >
          <RotateCcw className="w-3 h-3" />
          <span>تصفير</span>
        </button>
      </div>
    </div>
  );
};
