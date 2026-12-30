import React, { useState } from "react";
import { ChevronLeft, ChevronRight, RotateCcw } from "lucide-react";
import { ADHKAR, EVENING_ADHKAR, MORNING_ADHKAR } from "../data/adhkar";

type DhikrCategory = "tasbih" | "morning" | "evening";

export const DhikrTab: React.FC = () => {
  const [category, setCategory] = useState<DhikrCategory>("tasbih");
  const [dhikrIdx, setDhikrIdx] = useState(0);
  const [counts, setCounts] = useState<Record<number, number>>({});

  const list =
    category === "morning"
      ? MORNING_ADHKAR
      : category === "evening"
      ? EVENING_ADHKAR
      : ADHKAR;

  const safeIdx = dhikrIdx % list.length;
  const currentDhikr = list[safeIdx];
  const currentCount = counts[currentDhikr.id] ?? 0;
  const pct = Math.min(100, (currentCount / currentDhikr.target) * 100);

  const handleCategory = (cat: DhikrCategory) => {
    setCategory(cat);
    setDhikrIdx(0);
  };

  const handleTap = () => {
    const next = currentCount + 1;
    setCounts((prev) => ({ ...prev, [currentDhikr.id]: next }));
    if (next >= currentDhikr.target) {
      setTimeout(() => setDhikrIdx((i) => (i + 1) % list.length), 240);
    }
  };

  return (
    <div className="space-y-2.5 pt-0.5">
      {/* Category selector: Tasbih / Morning / Evening */}
      <div className="flex items-center justify-center gap-1">
        {(
          [
            { id: "tasbih", label: "تسبيح" },
            { id: "morning", label: "الصباح" },
            { id: "evening", label: "المساء" },
          ] as Array<{ id: DhikrCategory; label: string }>
        ).map((c) => (
          <button
            key={c.id}
            onClick={() => handleCategory(c.id)}
            className={`px-3 py-0.5 rounded-full text-[11px] font-medium transition-colors ${
              category === c.id
                ? "bg-[#232326] text-white"
                : "text-[#8e8e93] hover:text-white"
            }`}
          >
            {c.label}
          </button>
        ))}
      </div>

      <button
        onClick={handleTap}
        className="w-full relative overflow-hidden apple-card apple-card-hover px-4 py-3.5 text-center active:scale-[0.985] transition-transform"
      >
        <div
          className="absolute inset-y-0 right-0 bg-[#f5d58c]/10 transition-all duration-300"
          style={{ width: `${pct}%` }}
        />
        <div className="relative">
          <div className="font-quran text-[17.5px] text-white leading-relaxed">
            {currentDhikr.text}
          </div>
          <div className="text-[11px] text-[#8e8e93] mt-1 tabular-nums">
            {currentCount} / {currentDhikr.target} • {currentDhikr.benefit}
          </div>
        </div>
      </button>

      <div className="flex items-center justify-between text-[11px] px-1">
        <div className="flex items-center gap-3">
          <button
            onClick={() => setDhikrIdx((i) => (i - 1 + list.length) % list.length)}
            className="text-[#8e8e93] hover:text-white transition-colors"
            title="الذكر السابق"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
          <span className="font-mono text-[#8e8e93] tabular-nums">
            {safeIdx + 1} / {list.length}
          </span>
          <button
            onClick={() => setDhikrIdx((i) => (i + 1) % list.length)}
            className="text-[#8e8e93] hover:text-white transition-colors"
            title="الذكر التالي"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
        </div>

        <button
          onClick={() => setCounts((prev) => ({ ...prev, [currentDhikr.id]: 0 }))}
          className="text-[#8e8e93] hover:text-white transition-colors flex items-center gap-1"
        >
          <RotateCcw className="w-3 h-3" />
          <span>تصفير</span>
        </button>
      </div>

      <div className="dhikr-dua-note text-center text-[12px] font-semibold pt-1">
        اذكر جدتي وجدي وخالتي بدعوة صادقة بالرحمة والمغفرة 🤍
      </div>
    </div>
  );
};
