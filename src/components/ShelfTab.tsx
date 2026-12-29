import React, { useRef, useState } from "react";
import { FileText, Folder, Plus, Trash2, X } from "lucide-react";
import { ShelfFile } from "../types";

interface ShelfTabProps {
  files: ShelfFile[];
  onAddFiles: (fileList: FileList) => void;
  onRemoveFile: (id: string) => void;
  onClear: () => void;
}

function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export const ShelfTab: React.FC<ShelfTabProps> = ({
  files,
  onAddFiles,
  onRemoveFile,
  onClear,
}) => {
  const [dragging, setDragging] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      onAddFiles(e.dataTransfer.files);
    }
  };

  return (
    <div
      dir="ltr"
      onDragOver={(e) => {
        e.preventDefault();
        setDragging(true);
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={handleDrop}
      className="space-y-2 pt-1"
    >
      <input
        ref={inputRef}
        type="file"
        multiple
        className="hidden"
        onChange={(e) => {
          if (e.target.files && e.target.files.length > 0) {
            onAddFiles(e.target.files);
            e.target.value = "";
          }
        }}
      />

      {files.length === 0 ? (
        <button
          onClick={() => inputRef.current?.click()}
          className={`w-full flex flex-col items-center justify-center py-7 gap-2 rounded-[16px] border border-dashed transition-colors ${
            dragging
              ? "border-[#0a84ff] bg-[#0a84ff]/10 text-white"
              : "border-white/15 bg-transparent text-[#8e8e93] hover:text-[#c7c7cc] hover:border-white/25"
          }`}
        >
          <Folder className="w-7 h-7 opacity-75" strokeWidth={1.6} />
          <span className="text-[12.5px] font-medium">
            {dragging ? "Release to add to Shelf" : "Drop files here or click to add"}
          </span>
        </button>
      ) : (
        <>
          <div className="grid grid-cols-3 gap-2 max-h-[126px] overflow-y-auto pr-0.5">
            {files.map((file) => (
              <div
                key={file.id}
                className="relative apple-card p-2 flex flex-col items-center text-center group"
              >
                <button
                  onClick={() => onRemoveFile(file.id)}
                  className="absolute top-1 right-1 w-4 h-4 rounded-full bg-black/80 text-[#c7c7cc] hover:text-white flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity"
                  title="Remove"
                >
                  <X className="w-2.5 h-2.5" />
                </button>
                {file.previewUrl ? (
                  <img
                    src={file.previewUrl}
                    alt={file.name}
                    className="w-10 h-10 rounded-[8px] object-cover mb-1.5"
                  />
                ) : (
                  <div className="w-10 h-10 rounded-[8px] bg-[#232326] flex items-center justify-center mb-1.5">
                    <FileText className="w-5 h-5 text-[#c7c7cc]" strokeWidth={1.7} />
                  </div>
                )}
                <div className="text-[10.5px] text-white font-medium truncate w-full">
                  {file.name}
                </div>
                <div className="text-[9.5px] text-[#8e8e93] tabular-nums">
                  {formatSize(file.size)}
                </div>
              </div>
            ))}
          </div>

          <div className="flex items-center justify-between px-1 text-[11px] text-[#8e8e93]">
            <button
              onClick={() => inputRef.current?.click()}
              className="hover:text-white transition-colors flex items-center gap-1"
            >
              <Plus className="w-3 h-3" />
              <span>Add files</span>
            </button>
            <button
              onClick={onClear}
              className="hover:text-[#ff453a] transition-colors flex items-center gap-1"
            >
              <Trash2 className="w-3 h-3" />
              <span>Clear shelf</span>
            </button>
          </div>
        </>
      )}
    </div>
  );
};
