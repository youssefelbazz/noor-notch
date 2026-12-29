import React from "react";
import { Heart, Moon } from "lucide-react";
import { isTauriEnv } from "../utils/tauriBridge";

interface WelcomeModalProps {
  onDismiss: () => void;
}

export const WelcomeModal: React.FC<WelcomeModalProps> = ({ onDismiss }) => {
  const inTauri = isTauriEnv();
  return (
    <div
      dir="rtl"
      className={`fixed inset-0 z-[60] flex items-center justify-center p-2 ${
        inTauri ? "bg-transparent" : "bg-black/65 backdrop-blur-md p-4"
      }`}
    >
      <div className="apple-notch w-[404px] max-w-[96vw] rounded-[28px] border border-white/[0.1] p-6 text-center space-y-4">
        <div className="mx-auto w-12 h-12 rounded-[16px] apple-card flex items-center justify-center">
          <Moon className="w-6 h-6 text-[#f5d58c]" strokeWidth={1.85} />
        </div>

        <div className="space-y-2">
          <h2 className="text-[18px] font-bold text-white tracking-tight">
            مرحبًا بك
          </h2>
          <p className="text-[12.5px] leading-relaxed text-[#a1a1a6]">
            هذا البرنامج <span className="text-white font-semibold">صدقة جارية</span>{" "}
            على روح{" "}
            <span className="text-[#f5e6c8] font-semibold">جدتي، وجدي، وخالتي</span>{" "}
            رحمهم الله — لا تنسوهم من صالح دعائكم.
          </p>
        </div>

        <div className="apple-card px-4 py-3.5 font-quran text-[15.5px] leading-[1.95] text-[#f5e6c8]">
          «اللَّهُمَّ اغْفِرْ لَهُمْ وَارْحَمْهُمْ، وَعَافِهِمْ وَاعْفُ عَنْهُمْ،
          وَاجْعَلْ قُبُورَهُمْ رَوْضَةً مِنْ رِيَاضِ الْجَنَّةِ»
        </div>

        <p className="text-[11px] text-[#78787d] flex items-center justify-center gap-1.5">
          <Heart className="w-3 h-3 text-[#f5d58c]/75" />
          <span>شارك البرنامج مع أصدقائك بنية الأجر والدعاء</span>
        </p>

        <button
          type="button"
          onClick={onDismiss}
          className="w-full rounded-full bg-white hover:bg-[#e5e5ea] text-black py-2.5 text-[13px] font-semibold transition-all active:scale-[0.98]"
        >
          آمين • ابدأ
        </button>
      </div>
    </div>
  );
};
