"use client";
/* eslint-disable @next/next/no-img-element */

import { useState } from "react";
import { usePathname } from "next/navigation";
import { FileUploadSurface } from "@/components/file-upload-surface";
import { ToolFlow, type ToolStage } from "@/components/tool-flow";
import { useDownloadArtifact } from "@/hooks/use-download-artifact";
import { usePdfPagePreview } from "@/hooks/use-pdf-page-preview";
import { recordRecentJob } from "@/lib/recent-jobs";
import { formatBytes, getErrorMessage, getFilenameFromDisposition } from "@/lib/tool-client";

export function PdfToPowerpointTool() {
  const pathname = usePathname();
  const [files, setFiles] = useState<File[]>([]);
  const [message, setMessage] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [activePreviewIndex, setActivePreviewIndex] = useState(0);
  const { artifact, clearArtifact, downloadArtifact, replaceArtifact } = useDownloadArtifact();
  const {
    error,
    isLoading,
    loadPreview,
    pageCount,
    pages,
    resetPreview,
  } = usePdfPagePreview();

  const stage: ToolStage = isSubmitting ? "processing" : artifact ? "result" : "setup";
  const firstFile = files[0] ?? null;
  const activePreviewPage = pages[activePreviewIndex] ?? pages[0];

  async function handleFilesSelected(nextFiles: File[]) {
    setFiles(nextFiles);
    setMessage("");
    clearArtifact();

    const nextFile = nextFiles[0] ?? null;
    setActivePreviewIndex(0);

    if (!nextFile) {
      resetPreview();
      return;
    }

    await loadPreview(nextFile);
  }

  function resetFlow() {
    setFiles([]);
    setMessage("");
    clearArtifact();
    resetPreview();
    setActivePreviewIndex(0);
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage("");

    if (files.length === 0) {
      setMessage("Pilih minimal satu PDF dulu.");
      return;
    }

    setIsSubmitting(true);

    try {
      const formData = new FormData();
      files.forEach((file) => formData.append("files", file));

      const response = await fetch("/api/tools/pdf-to-powerpoint", {
        method: "POST",
        body: formData,
      });

      if (!response.ok) {
        throw new Error(await getErrorMessage(response));
      }

      const blob = await response.blob();
      const filename = getFilenameFromDisposition(
        response,
        files.length === 1 ? "pdf-to-powerpoint.pptx" : "pdf-to-powerpoint.zip",
      );
      replaceArtifact(blob, filename);
      recordRecentJob({
        href: pathname,
        inputLabel: files.length === 1 ? files[0].name : `${files.length} files`,
        outputLabel: filename,
        size: blob.size,
        tool: "PDF to PowerPoint",
      });
      setMessage("Slide PowerPoint sudah siap.");
    } catch (submitError) {
      setMessage(submitError instanceof Error ? submitError.message : "PDF ke PowerPoint gagal.");
    } finally {
      setIsSubmitting(false);
    }
  }

  const sidebar =
    stage === "result" && artifact ? null : (
      <form className="flowSidebarCard" onSubmit={handleSubmit}>
        <h4>PDF to PowerPoint</h4>

        <div className="flowProcessingInfo">
          <strong>{isLoading ? "Rendering slide preview..." : "Slide-per-page conversion"}</strong>
          <p>
            Setiap halaman PDF akan jadi satu slide PowerPoint. Preview di kiri nunjukin tampilan awal slide.
          </p>
        </div>

        <button className="primaryButton flowSubmitButton" disabled={isSubmitting || files.length === 0} type="submit">
          {isSubmitting ? "Processing..." : "Convert to PowerPoint"}
        </button>

        {message ? <p className={`message ${artifact ? "success" : "error"}`}>{message}</p> : null}
      </form>
    );

  return (
    <div className="toolStack">
      <ToolFlow
        emptyDescription="Upload satu atau beberapa PDF untuk cek sample slide sebelum convert."
        emptyTitle="No PDF selected"
        items={[]}
        processingDescription="Sedang mengubah halaman PDF jadi slide PowerPoint."
        processingTitle="Converting to PowerPoint"
        result={
          artifact
            ? {
                description: "PowerPoint hasil konversi sudah siap diunduh.",
                detail: `${files.length} file • ${formatBytes(artifact.size)}`,
                filename: artifact.filename,
                onDownload: downloadArtifact,
                onReset: resetFlow,
                primaryLabel: files.length === 1 ? "Download PPTX" : "Download ZIP",
              }
            : null
        }
        setupContent={
          <div className="flowSetupCanvas">
            {files.length === 0 ? (
              <FileUploadSurface
                accept=".pdf"
                buttonLabel="Select PDF files"
                description="Pilih satu atau banyak PDF. Preview slide di bawah membaca PDF pertama yang kamu pilih."
                label="PDF"
                multiple
                onFilesSelected={handleFilesSelected}
                title="Choose PDF files"
              />
            ) : (
              <div className="pdfPagesToolbar">
                <span>Preview slide sudah siap. PDF pertama dipakai buat sample sebelum convert.</span>
                <button
                  className="secondaryButton"
                  onClick={() => {
                    void handleFilesSelected([]);
                  }}
                  type="button"
                >
                  Ganti file
                </button>
              </div>
            )}

            {files.length > 0 ? (
              <div className="flowFiles">
                {files.map((file, index) => (
                  <article className="flowFileCard" key={`${file.name}-${index}`}>
                    <span className="flowFileBadge">PDF</span>
                    <strong>{file.name}</strong>
                    <span>{formatBytes(file.size)}</span>
                  </article>
                ))}
              </div>
            ) : null}

            {isLoading ? (
              <div className="flowProcessingCard compactPreviewState">
                <div className="flowSpinner" />
                <strong>Preparing slide preview</strong>
                <p>Halaman PDF pertama sedang dirender supaya kamu bisa lihat sample slide-nya.</p>
              </div>
            ) : null}

            {!isLoading && activePreviewPage ? (
              <div className="aiPdfPreview">
                <div className="tablePreviewHeader">
                  <strong>Slide sample</strong>
                  <span>{pageCount} slides from first PDF</span>
                </div>
                <div className="aiPdfStage">
                  <img
                    alt={`Slide preview ${activePreviewPage.pageNumber}`}
                    className="aiPdfStageImage"
                    src={activePreviewPage.imageUrl}
                  />
                </div>
                {pages.length > 1 ? (
                  <div className="aiPdfThumbStrip">
                    {pages.slice(0, 8).map((page, index) => (
                      <button
                        className={`aiPdfThumb ${index === activePreviewIndex ? "isActive" : ""}`}
                        key={page.pageNumber}
                        onClick={() => setActivePreviewIndex(index)}
                        type="button"
                      >
                        <img alt={`Page ${page.pageNumber}`} src={page.imageUrl} />
                        <span>slide {page.pageNumber}</span>
                      </button>
                    ))}
                  </div>
                ) : null}
              </div>
            ) : null}

            {!isLoading && firstFile && !activePreviewPage ? (
              <div className="flowEmptyState compact">
                <strong>Preview not available yet</strong>
                <p>Kamu tetap bisa lanjut convert walau preview slide belum berhasil dibuat.</p>
              </div>
            ) : null}

            {error ? <p className="message error">{error}</p> : null}
          </div>
        }
        sidebar={sidebar}
        stage={stage}
      />
    </div>
  );
}
