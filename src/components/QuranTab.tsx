import React from "react";
import { Check, ChevronLeft, ChevronRight, Copy } from "lucide-react";
import { QuranVerse } from "../types";
import { writeClipboardSafe } from "../utils/tauriBridge";

interface QuranTabProps {
  verse: QuranVerse;
  index: number;
  total: number;
  intervalMin: number;
  onPrev: () => void;
  onNext: () => void;
}

export const QuranTab: React.FC<QuranTabProps> = ({
  verse,
  index,
  total,
  intervalMin,
  onPrev,
  onNext,
}) => {
  const [copied, setCopied] = React.useState(false);

  const handleCopy = async () => {
    const formatted = `﴿${verse.text}﴾ [${verse.surah}: ${verse.ayah}]`;
    const ok = await writeClipboardSafe(formatted);
    if (ok) {
      setCopied(true);
      setTimeout(() => setCopied(false), 1200);
    }
  };

  return (
    <div className="space-y-3 pt-1">
      <div className="apple-card px-4 py-3.5 text-center">
        <p className="font-quran text-[18px] leading-[1.9] text-white">
          ﴿ {verse.text} ﴾
        </p>
        <div className="text-[11px] text-[#8e8e93] mt-1">
          {verse.surah} • آية {verse.ayah} • كل {intervalMin} د
        </div>
      </div>

      {/* Minimalist centered icon controls (matches Screenshot 1 bottom controls!) */}
      <div className="flex items-center justify-center gap-6 text-white">
        <button
          onClick={onPrev}
          className="text-[#c7c7cc] hover:text-white transition-colors active:scale-90"
          title="السابقة"
        >
          <ChevronRight className="w-5 h-5" strokeWidth={2.2} />
        </button>

        <button
          onClick={handleCopy}
          className="text-white hover:opacity-80 transition-opacity active:scale-90 flex items-center gap-1.5 text-[11px]"
          title="نسخ الآية"
        >
          {copied ? (
            <Check className="w-4 h-4 text-[#30d158]" strokeWidth={2.2} />
          ) : (
            <Copy className="w-4 h-4" strokeWidth={2} />
          )}
          <span className="font-mono text-[#8e8e93] tabular-nums">
            {index + 1}/{total}
          </span>
        </button>

        <button
          onClick={onNext}
          className="text-[#c7c7cc] hover:text-white transition-colors active:scale-90"
          title="التالية"
        >
          <ChevronLeft className="w-5 h-5" strokeWidth={2.2} />
        </button>
      </div>
    </div>
  );
};
