"use client";

import { useRef, useState } from "react";

type FileUploadSurfaceProps = {
  accept?: string;
  buttonLabel: string;
  description: string;
  hint?: string;
  label: string;
  multiple?: boolean;
  onFilesSelected: (files: File[]) => void;
  selectedText?: string;
  title: string;
};

export function FileUploadSurface({
  accept,
  buttonLabel,
  description,
  hint = "or drop files here",
  label,
  multiple = false,
  onFilesSelected,
  selectedText,
  title,
}: FileUploadSurfaceProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  function pushFiles(fileList: FileList | null) {
    if (!fileList) {
      return;
    }

    onFilesSelected(Array.from(fileList));
  }

  return (
    <div
      className={`uploadSurface ${isDragging ? "isDragging" : ""}`}
      onDragLeave={() => setIsDragging(false)}
      onDragOver={(event) => {
        event.preventDefault();
        setIsDragging(true);
      }}
      onDrop={(event) => {
        event.preventDefault();
        setIsDragging(false);
        pushFiles(event.dataTransfer.files);
      }}
      >
      <input
        accept={accept}
        className="hiddenFileInput"
        multiple={multiple}
        onChange={(event) => {
          pushFiles(event.target.files);
          event.currentTarget.value = "";
        }}
        ref={inputRef}
        type="file"
      />

      <div className="uploadSurfaceHero">
        <div className="uploadSurfaceIcon" aria-hidden="true">
          +
        </div>

        <div className="uploadSurfaceBody">
          <p className="uploadEyebrow">{label}</p>
          <h4>{title}</h4>
          <p>{description}</p>
        </div>
      </div>

      <div className="uploadSurfaceActions">
        <button
          className="primaryButton uploadButton"
          onClick={() => inputRef.current?.click()}
          type="button"
        >
          {buttonLabel}
        </button>
        <span className="uploadDropHint">{hint}</span>
      </div>

      {selectedText ? (
        <div className="uploadSurfaceStatus">
          <span className="uploadSurfaceMeta">Ready</span>
          <span className="uploadSurfaceNote">{selectedText}</span>
        </div>
      ) : null}
    </div>
  );
}
