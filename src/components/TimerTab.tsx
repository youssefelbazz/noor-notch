import React, { useState } from "react";
import { ChevronDown, ChevronUp, Pause, Play, Square, Timer } from "lucide-react";

interface TimerTabProps {
  totalSeconds: number;
  remainingSeconds: number;
  running: boolean;
  pomodoroPhase: "focus" | "break" | null;
  onStart: (seconds: number, phase?: "focus" | "break" | null) => void;
  onTogglePause: () => void;
  onStop: () => void;
  onAdjust: (deltaSeconds: number) => void;
}

function formatTimer(sec: number): string {
  const safe = Math.max(0, Math.floor(sec));
  const h = Math.floor(safe / 3600);
  const m = Math.floor((safe % 3600) / 60);
  const s = safe % 60;
  const pad = (n: number) => String(n).padStart(2, "0");
  return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
}

export const TimerTab: React.FC<TimerTabProps> = ({
  totalSeconds,
  remainingSeconds,
  running,
  pomodoroPhase,
  onStart,
  onTogglePause,
  onStop,
  onAdjust,
}) => {
  const [customMin, setCustomMin] = useState("");
  const [customSec, setCustomSec] = useState("");

  const isActive = remainingSeconds > 0 || running;
  const pct =
    totalSeconds > 0
      ? Math.min(1, Math.max(0, remainingSeconds / totalSeconds))
      : 0;

  const r = 38;
  const circumference = 2 * Math.PI * r;
  const dashOffset = circumference * (1 - pct);

  const ringColor = pomodoroPhase === "break" ? "#30d158" : "#ff9f0a";

  const endsAt = new Date(Date.now() + remainingSeconds * 1000);
  const endsAtLabel = new Intl.DateTimeFormat("en-US", {
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  }).format(endsAt);

  if (!isActive) {
    const presets = [5, 10, 15, 25, 45, 60];
    const handleCustomStart = (e: React.FormEvent) => {
      e.preventDefault();
      const total =
        Math.max(0, parseInt(customMin || "0", 10) || 0) * 60 +
        Math.max(0, parseInt(customSec || "0", 10) || 0);
      if (total <= 0) return;
      onStart(total, null);
      setCustomMin("");
      setCustomSec("");
    };

    return (
      <div className="space-y-2 pt-0.5" dir="ltr">
        {/* Quick Pomodoro launcher */}
        <button
          onClick={() => onStart(25 * 60, "focus")}
          className="w-full apple-card apple-card-hover px-3 py-1.5 flex items-center justify-between text-[11.5px]"
        >
          <span className="text-white font-semibold flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-[#ff9f0a]" />
            Pomodoro
          </span>
          <span className="text-[#8e8e93]">25m focus ↔ 5m break</span>
        </button>

        <div className="grid grid-cols-3 gap-1.5">
          {presets.map((min) => (
            <button
              key={min}
              onClick={() => onStart(min * 60, null)}
              className="apple-card apple-card-hover py-2 flex items-center justify-center gap-1.5 active:scale-95 transition-transform"
            >
              <span className="text-[13.5px] font-semibold text-white tabular-nums">
                {min}m
              </span>
            </button>
          ))}
        </div>

        {/* Custom duration input with sleek dark macOS stepper arrows */}
        <form onSubmit={handleCustomStart} className="flex items-center gap-2">
          <div className="flex-1 apple-card flex items-center pl-3 pr-1.5 py-1 focus-within:ring-1 focus-within:ring-[#ff9f0a]/60">
            <input
              type="number"
              min={0}
              max={999}
              value={customMin}
              onChange={(e) => setCustomMin(e.target.value)}
              placeholder="min"
              className="no-native-spin flex-1 min-w-0 bg-transparent text-[12px] text-white placeholder-[#636366] focus:outline-none tabular-nums"
            />
            <div className="flex flex-col -space-y-0.5 shrink-0">
              <button
                type="button"
                onClick={() =>
                  setCustomMin(String(Math.min(999, (parseInt(customMin || "0", 10) || 0) + 1)))
                }
                className="text-[#8e8e93] hover:text-white transition-colors leading-none"
              >
                <ChevronUp className="w-3.5 h-3.5" strokeWidth={2.2} />
              </button>
              <button
                type="button"
                onClick={() =>
                  setCustomMin(String(Math.max(0, (parseInt(customMin || "0", 10) || 0) - 1)))
                }
                className="text-[#8e8e93] hover:text-white transition-colors leading-none"
              >
                <ChevronDown className="w-3.5 h-3.5" strokeWidth={2.2} />
              </button>
            </div>
          </div>

          <span className="text-[#8e8e93] font-bold">:</span>

          <div className="w-[78px] apple-card flex items-center pl-3 pr-1.5 py-1 focus-within:ring-1 focus-within:ring-[#ff9f0a]/60">
            <input
              type="number"
              min={0}
              max={59}
              value={customSec}
              onChange={(e) => setCustomSec(e.target.value)}
              placeholder="sec"
              className="no-native-spin flex-1 min-w-0 bg-transparent text-[12px] text-white placeholder-[#636366] focus:outline-none tabular-nums"
            />
            <div className="flex flex-col -space-y-0.5 shrink-0">
              <button
                type="button"
                onClick={() =>
                  setCustomSec(String(Math.min(59, (parseInt(customSec || "0", 10) || 0) + 5)))
                }
                className="text-[#8e8e93] hover:text-white transition-colors leading-none"
              >
                <ChevronUp className="w-3.5 h-3.5" strokeWidth={2.2} />
              </button>
              <button
                type="button"
                onClick={() =>
                  setCustomSec(String(Math.max(0, (parseInt(customSec || "0", 10) || 0) - 5)))
                }
                className="text-[#8e8e93] hover:text-white transition-colors leading-none"
              >
                <ChevronDown className="w-3.5 h-3.5" strokeWidth={2.2} />
              </button>
            </div>
          </div>

          <button
            type="submit"
            className="rounded-full bg-[#ff9f0a] hover:bg-[#ffb340] text-black px-4 py-1.5 text-[11.5px] font-semibold transition-colors active:scale-95 shrink-0"
          >
            Start
          </button>
        </form>
      </div>
    );
  }

  return (
    <div className="flex items-center gap-4 px-2 py-2" dir="ltr">
      <div className="relative w-[88px] h-[88px] shrink-0 flex items-center justify-center">
        <svg className="w-full h-full -rotate-90" viewBox="0 0 88 88">
          <circle
            cx="44"
            cy="44"
            r={r}
            fill="none"
            stroke={pomodoroPhase === "break" ? "rgba(48,209,88,0.18)" : "rgba(255,159,10,0.18)"}
            strokeWidth="5"
          />
          <circle
            cx="44"
            cy="44"
            r={r}
            fill="none"
            stroke={ringColor}
            strokeWidth="5"
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={dashOffset}
            className="transition-[stroke-dashoffset] duration-700 linear"
          />
        </svg>
        <div className="absolute inset-0 flex items-center justify-center">
          <Timer className="w-6 h-6" style={{ color: ringColor }} strokeWidth={2} />
        </div>
      </div>

      <div className="flex-1 min-w-0 space-y-2">
        <div>
          <div className="text-[32px] font-bold text-white leading-none tracking-tight tabular-nums">
            {formatTimer(remainingSeconds)}
          </div>
          <div className="text-[11.5px] text-[#8e8e93] mt-1">
            {pomodoroPhase === "focus"
              ? `Focus • Ends at ${endsAtLabel}`
              : pomodoroPhase === "break"
              ? `Break • Ends at ${endsAtLabel}`
              : running
              ? `Ends at ${endsAtLabel}`
              : "Paused"}
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            onClick={onTogglePause}
            className="w-9 h-9 rounded-full bg-[#1c1c1e] hover:bg-[#2c2c2e] flex items-center justify-center transition-colors active:scale-95"
            style={{ color: ringColor }}
            title={running ? "Pause" : "Resume"}
          >
            {running ? (
              <Pause className="w-4 h-4 fill-current" />
            ) : (
              <Play className="w-4 h-4 fill-current ml-0.5" />
            )}
          </button>

          <button
            onClick={onStop}
            className="w-9 h-9 rounded-full bg-[#1c1c1e] hover:bg-[#2c2c2e] text-white flex items-center justify-center transition-colors active:scale-95"
            title="Stop"
          >
            <Square className="w-3.5 h-3.5 fill-current" />
          </button>

          <button
            onClick={() => onAdjust(-60)}
            className="h-9 px-3 rounded-full bg-[#1c1c1e] hover:bg-[#2c2c2e] text-[12px] font-semibold text-white transition-colors active:scale-95"
          >
            −1m
          </button>

          <button
            onClick={() => onAdjust(60)}
            className="h-9 px-3 rounded-full bg-[#1c1c1e] hover:bg-[#2c2c2e] text-[12px] font-semibold text-white transition-colors active:scale-95"
          >
            +1m
          </button>
        </div>
      </div>
    </div>
  );
};
