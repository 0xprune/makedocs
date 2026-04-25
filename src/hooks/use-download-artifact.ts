"use client";

import { useEffect, useRef, useState } from "react";

export type DownloadArtifact = {
  filename: string;
  mimeType: string;
  size: number;
  url: string;
};

function triggerDownload(url: string, filename: string) {
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
}

export function useDownloadArtifact() {
  const [artifact, setArtifact] = useState<DownloadArtifact | null>(null);
  const currentUrlRef = useRef<string | null>(null);

  useEffect(() => {
    return () => {
      if (currentUrlRef.current) {
        URL.revokeObjectURL(currentUrlRef.current);
      }
    };
  }, []);

  function replaceArtifact(blob: Blob, filename: string) {
    if (currentUrlRef.current) {
      URL.revokeObjectURL(currentUrlRef.current);
    }

    const url = URL.createObjectURL(blob);
    currentUrlRef.current = url;
    setArtifact({
      filename,
      mimeType: blob.type,
      size: blob.size,
      url,
    });
  }

  function clearArtifact() {
    if (currentUrlRef.current) {
      URL.revokeObjectURL(currentUrlRef.current);
      currentUrlRef.current = null;
    }

    setArtifact(null);
  }

  function downloadArtifact() {
    if (!artifact) {
      return;
    }

    triggerDownload(artifact.url, artifact.filename);
  }

  return {
    artifact,
    clearArtifact,
    downloadArtifact,
    replaceArtifact,
  };
}
