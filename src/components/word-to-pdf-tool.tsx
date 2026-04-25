"use client";

import { useMemo, useState } from "react";
import { usePathname } from "next/navigation";
import { FileUploadSurface } from "@/components/file-upload-surface";
import { ToolFlow, type FlowPreviewItem, type ToolStage } from "@/components/tool-flow";
import { useDownloadArtifact } from "@/hooks/use-download-artifact";
import { recordRecentJob } from "@/lib/recent-jobs";
import { formatBytes, getErrorMessage, getFilenameFromDisposition } from "@/lib/tool-client";

export function WordToPdfTool() {
  const pathname = usePathname();
  const [files, setFiles] = useState<File[]>([]);
  const [message, setMessage] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const { artifact, clearArtifact, downloadArtifact, replaceArtifact } = useDownloadArtifact();

  const stage: ToolStage = isSubmitting ? "processing" : artifact ? "result" : "setup";

  const items: FlowPreviewItem[] = useMemo(
    () =>
      files.map((file, index) => ({
        badge: "DOCX",
        detail: formatBytes(file.size),
        id: `${file.name}-${file.size}-${index}`,
        name: file.name,
      })),
    [files],
  );

  function appendFiles(nextFiles: File[]) {
    setFiles((current) => [...current, ...nextFiles]);
    clearArtifact();
  }

  function resetFlow() {
    setFiles([]);
    setMessage("");
    clearArtifact();
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage("");

    if (files.length === 0) {
      setMessage("Masukkan minimal satu file DOCX.");
      return;
    }

    setIsSubmitting(true);

    try {
      const formData = new FormData();
      files.forEach((file) => formData.append("files", file));

      const response = await fetch("/api/tools/word-to-pdf", {
        method: "POST",
        body: formData,
      });

      if (!response.ok) {
        throw new Error(await getErrorMessage(response));
      }

      const blob = await response.blob();
      const filename = getFilenameFromDisposition(response, "word-to-pdf.zip");
      replaceArtifact(blob, filename);
      recordRecentJob({
        href: pathname,
        inputLabel: files.length === 1 ? files[0].name : `${files.length} files`,
        outputLabel: filename,
        size: blob.size,
        tool: "Word to PDF",
      });
      setMessage("Hasil konversi siap diunduh.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Konversi gagal.");
    } finally {
      setIsSubmitting(false);
    }
  }

  const sidebar =
    stage === "result" && artifact ? null : (
      <form className="flowSidebarCard" onSubmit={handleSubmit}>
        <h4>{stage === "processing" ? "Converting" : "Word to PDF"}</h4>

        <div className="flowProcessingInfo">
          <strong>{stage === "processing" ? "Converting documents..." : "Ready to convert"}</strong>
          <p>
            {stage === "processing"
              ? "Dokumen Word sedang diubah ke PDF."
              : "Upload satu atau banyak file DOCX, lalu proses jadi PDF."}
          </p>
        </div>

        {stage !== "result" ? (
          <button className="primaryButton flowSubmitButton" disabled={isSubmitting} type="submit">
            {isSubmitting ? "Processing..." : "Convert now"}
          </button>
        ) : null}

        {message ? (
          <p className={`message ${message.includes("siap") ? "success" : "error"}`}>{message}</p>
        ) : null}
      </form>
    );

  const setupContent = (
    <div className="flowSetupCanvas">
      <FileUploadSurface
        accept=".docx"
        buttonLabel={files.length > 0 ? "Add more DOCX" : "Select DOCX files"}
        description="Masukkan satu atau banyak file Word lalu ubah jadi PDF yang siap dibagikan."
        label="DOCX"
        multiple
        onFilesSelected={appendFiles}
        selectedText={files.length > 0 ? `${files.length} file Word siap dikonversi` : undefined}
        title="Pilih file Word"
      />

      {items.length > 0 ? (
        <div className="flowFiles">
          {items.map((item) => (
            <article className="flowFileCard" key={item.id}>
              <span className="flowFileBadge">{item.badge}</span>
              <strong>{item.name}</strong>
              <span>{item.detail}</span>
            </article>
          ))}
        </div>
      ) : (
        <div className="flowEmptyState compact">
          <strong>Belum ada file Word</strong>
          <p>Pilih satu atau beberapa file DOCX untuk mulai konversi.</p>
        </div>
      )}
    </div>
  );

  return (
    <div className="toolStack">
      <ToolFlow
        emptyDescription="Upload one or more DOCX files."
        emptyTitle="No files selected"
        items={items}
        processingDescription="Sedang mengubah file Word menjadi PDF."
        processingTitle="Converting to PDF"
        result={
          artifact
            ? {
                description: "Konversi selesai dan hasil PDF sudah siap diunduh.",
                detail: `${files.length} file • ${formatBytes(artifact.size)}`,
                filename: artifact.filename,
                onDownload: downloadArtifact,
                onReset: resetFlow,
                primaryLabel: "Download PDF",
              }
            : null
        }
        setupContent={setupContent}
        sidebar={sidebar}
        stage={stage}
      />
    </div>
  );
}
