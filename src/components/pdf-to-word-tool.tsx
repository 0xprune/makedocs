"use client";

import { useMemo, useState } from "react";
import { usePathname } from "next/navigation";
import { FileUploadSurface } from "@/components/file-upload-surface";
import { ToolFlow, type FlowPreviewItem, type ToolStage } from "@/components/tool-flow";
import { useDownloadArtifact } from "@/hooks/use-download-artifact";
import { recordRecentJob } from "@/lib/recent-jobs";
import { formatBytes, getErrorMessage, getFilenameFromDisposition } from "@/lib/tool-client";

export function PdfToWordTool() {
  const pathname = usePathname();
  const [files, setFiles] = useState<File[]>([]);
  const [message, setMessage] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const { artifact, clearArtifact, downloadArtifact, replaceArtifact } = useDownloadArtifact();

  const stage: ToolStage = isSubmitting ? "processing" : artifact ? "result" : "setup";

  const items: FlowPreviewItem[] = useMemo(
    () =>
      files.map((file, index) => ({
        badge: "PDF",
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
      setMessage("Masukkan minimal satu file PDF.");
      return;
    }

    setIsSubmitting(true);

    try {
      const formData = new FormData();
      files.forEach((file) => formData.append("files", file));

      const response = await fetch("/api/tools/pdf-to-word", {
        method: "POST",
        body: formData,
      });

      if (!response.ok) {
        throw new Error(await getErrorMessage(response));
      }

      const blob = await response.blob();
      const filename = getFilenameFromDisposition(response, "pdf-to-word.zip");
      replaceArtifact(blob, filename);
      recordRecentJob({
        href: pathname,
        inputLabel: files.length === 1 ? files[0].name : `${files.length} files`,
        outputLabel: filename,
        size: blob.size,
        tool: "PDF to Word",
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
        <h4>{stage === "processing" ? "Converting" : "PDF to Word"}</h4>

        <div className="flowProcessingInfo">
          <strong>{stage === "processing" ? "Converting documents..." : "Ready to convert"}</strong>
          <p>
            {stage === "processing"
              ? "PDF sedang diubah menjadi file Word yang editable."
              : "Gunakan PDF digital untuk hasil konversi Word yang lebih rapi."}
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
        accept=".pdf"
        buttonLabel={files.length > 0 ? "Add more PDFs" : "Select PDF files"}
        description="Upload digital PDF files and convert them into editable DOCX output."
        label="PDF"
        multiple
        onFilesSelected={appendFiles}
        selectedText={files.length > 0 ? `${files.length} PDFs ready` : undefined}
        title="Choose PDF files"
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
          <strong>No PDF selected</strong>
          <p>Choose one or more PDF files to continue.</p>
        </div>
      )}
    </div>
  );

  return (
    <div className="toolStack">
      <ToolFlow
        emptyDescription="Upload one or more PDF files."
        emptyTitle="No files selected"
        items={items}
        processingDescription="Sedang menyiapkan hasil Word dari PDF yang kamu upload."
        processingTitle="Converting to DOCX"
        result={
          artifact
            ? {
                description: "Konversi selesai dan hasil DOCX sudah siap diunduh.",
                detail: `${files.length} file • ${formatBytes(artifact.size)}`,
                filename: artifact.filename,
                note: "PDF scan bisa menghasilkan layout Word yang sedikit berbeda.",
                onDownload: downloadArtifact,
                onReset: resetFlow,
                primaryLabel: "Download DOCX",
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
