import React, { useState } from "react";
import { Check, Paperclip, Plus, Trash2, X } from "lucide-react";
import { ClipboardEntry } from "../types";
import { writeClipboardSafe } from "../utils/tauriBridge";

interface ClipboardTabProps {
  entries: ClipboardEntry[];
  onAdd: (text: string) => void;
  onRemove: (id: string) => void;
  onClear: () => void;
}

export const ClipboardTab: React.FC<ClipboardTabProps> = ({
  entries,
  onAdd,
  onRemove,
  onClear,
}) => {
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [adding, setAdding] = useState(false);

  const handleCopy = async (entry: ClipboardEntry) => {
    const ok = await writeClipboardSafe(entry.text);
    if (ok) {
      setCopiedId(entry.id);
      setTimeout(() => setCopiedId(null), 1200);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft.trim()) return;
    onAdd(draft.trim());
    setDraft("");
    setAdding(false);
  };

  if (entries.length === 0 && !adding) {
    return (
      <div
        className="flex flex-col items-center justify-center py-8 gap-2 text-[#8e8e93] cursor-pointer hover:text-[#c7c7cc] transition-colors"
        onClick={() => setAdding(true)}
        dir="ltr"
      >
        <Paperclip className="w-7 h-7 opacity-70" strokeWidth={1.6} />
        <span className="text-[12.5px] font-medium">
          What you copy shows up here
        </span>
      </div>
    );
  }

  return (
    <div className="space-y-2 pt-1" dir="ltr">
      {adding && (
        <form onSubmit={handleSubmit} className="flex items-center gap-1.5">
          <input
            autoFocus
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder="Paste or type text to pin..."
            className="flex-1 apple-card px-3 py-1.5 text-[12px] text-white placeholder-[#636366] focus:outline-none focus:ring-1 focus:ring-white/25"
          />
          <button
            type="submit"
            className="rounded-full bg-[#0a84ff] text-white px-2.5 py-1 text-[11px] font-semibold"
          >
            Add
          </button>
          <button
            type="button"
            onClick={() => setAdding(false)}
            className="text-[#8e8e93] hover:text-white p-1"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </form>
      )}

      {entries.length > 0 && (
        <div className="space-y-1.5 max-h-[126px] overflow-y-auto pr-0.5">
          {entries.map((item) => (
            <div
              key={item.id}
              className="apple-card apple-card-hover px-3 py-2 flex items-center justify-between gap-2 group"
            >
              <button
                onClick={() => handleCopy(item)}
                className="flex-1 text-left text-[12px] text-[#e5e5ea] truncate"
                title={item.text}
              >
                {item.text}
              </button>
              <div className="flex items-center gap-1.5 shrink-0">
                {copiedId === item.id ? (
                  <Check className="w-3.5 h-3.5 text-[#30d158]" strokeWidth={2.2} />
                ) : (
                  <button
                    onClick={() => onRemove(item.id)}
                    className="text-[#636366] hover:text-[#ff453a] opacity-0 group-hover:opacity-100 transition-opacity"
                    title="Remove"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      <div className="flex items-center justify-between px-1 text-[11px] text-[#8e8e93]">
        <button
          onClick={() => setAdding((v) => !v)}
          className="hover:text-white transition-colors flex items-center gap-1"
        >
          <Plus className="w-3 h-3" />
          <span>Add clip</span>
        </button>
        {entries.length > 0 && (
          <button
            onClick={onClear}
            className="hover:text-[#ff453a] transition-colors flex items-center gap-1"
          >
            <Trash2 className="w-3 h-3" />
            <span>Clear</span>
          </button>
        )}
      </div>
    </div>
  );
};
