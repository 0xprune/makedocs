"use client";
/* eslint-disable @next/next/no-img-element */

import { useMemo, useState } from "react";
import { usePathname } from "next/navigation";
import { FileUploadSurface } from "@/components/file-upload-surface";
import { ToolFlow, type ToolStage } from "@/components/tool-flow";
import { useDownloadArtifact } from "@/hooks/use-download-artifact";
import { usePdfPagePreview } from "@/hooks/use-pdf-page-preview";
import { recordRecentJob } from "@/lib/recent-jobs";
import { formatBytes, getErrorMessage, getFilenameFromDisposition } from "@/lib/tool-client";

type PdfPagesAction = "extract" | "organize" | "remove" | "split";

type PdfPagesToolProps = {
  action: PdfPagesAction;
  actionLabel: string;
  processingDescription: string;
  processingTitle: string;
  resultDescription: string;
};

type PageCard = {
  imageUrl: string;
  pageNumber: number;
  selected: boolean;
};

function actionHint(action: PdfPagesAction) {
  if (action === "organize") {
    return "Drag kartu halaman untuk mengatur urutan akhir PDF.";
  }

  if (action === "extract") {
    return "Pilih halaman yang ingin diambil. Urutan kartu yang dipilih akan jadi urutan hasil akhir.";
  }

  if (action === "remove") {
    return "Pilih halaman yang ingin dibuang dari dokumen.";
  }

  return "Preview semua halaman sebelum dipisah per file.";
}

export function PdfPagesTool({
  action,
  actionLabel,
  processingDescription,
  processingTitle,
  resultDescription,
}: PdfPagesToolProps) {
  const pathname = usePathname();
  const { artifact, clearArtifact, downloadArtifact, replaceArtifact } = useDownloadArtifact();
  const { error: previewError, isLoading: isPreviewLoading, loadPreview, pageCount, resetPreview } =
    usePdfPagePreview();
  const [file, setFile] = useState<File | null>(null);
  const [pageCards, setPageCards] = useState<PageCard[]>([]);
  const [dragPageNumber, setDragPageNumber] = useState<number | null>(null);
  const [message, setMessage] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  const selectedCards = useMemo(
    () => pageCards.filter((page) => page.selected),
    [pageCards],
  );

  const stage: ToolStage = isSubmitting ? "processing" : artifact ? "result" : "setup";

  function resetFlow() {
    setFile(null);
    setPageCards([]);
    setDragPageNumber(null);
    setMessage("");
    clearArtifact();
    resetPreview();
  }

  async function handleFileSelection(files: File[]) {
    const nextFile = files[0] ?? null;
    setFile(nextFile);
    setMessage("");
    clearArtifact();
    setPageCards([]);
    if (!nextFile) {
      resetPreview();
      return;
    }

    const preview = await loadPreview(nextFile);
    if (!preview) {
      return;
    }

    setPageCards(
      preview.pages.map((page) => ({
        ...page,
        selected: action === "organize" || action === "split",
      })),
    );
  }

  function moveCard(pageNumber: number, targetPageNumber: number) {
    if (pageNumber === targetPageNumber) {
      return;
    }

    setPageCards((current) => {
      const fromIndex = current.findIndex((page) => page.pageNumber === pageNumber);
      const toIndex = current.findIndex((page) => page.pageNumber === targetPageNumber);
      if (fromIndex === -1 || toIndex === -1) {
        return current;
      }

      const next = [...current];
      const [page] = next.splice(fromIndex, 1);
      next.splice(toIndex, 0, page);
      return next;
    });
    clearArtifact();
  }

  function toggleSelection(pageNumber: number) {
    if (action === "organize" || action === "split") {
      return;
    }

    setPageCards((current) =>
      current.map((page) =>
        page.pageNumber === pageNumber ? { ...page, selected: !page.selected } : page,
      ),
    );
    clearArtifact();
  }

  function moveByOffset(index: number, offset: -1 | 1) {
    const nextIndex = index + offset;
    if (nextIndex < 0 || nextIndex >= pageCards.length) {
      return;
    }

    moveCard(pageCards[index].pageNumber, pageCards[nextIndex].pageNumber);
  }

  function selectAll(nextValue: boolean) {
    if (action === "organize" || action === "split") {
      return;
    }

    setPageCards((current) => current.map((page) => ({ ...page, selected: nextValue })));
    clearArtifact();
  }

  function buildPagesValue() {
    if (action === "organize") {
      return pageCards.map((page) => page.pageNumber).join(",");
    }

    if (action === "split") {
      return "";
    }

    return selectedCards.map((page) => page.pageNumber).join(",");
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage("");

    if (!file) {
      setMessage("Pilih satu file PDF dulu.");
      return;
    }

    if ((action === "extract" || action === "remove") && selectedCards.length === 0) {
      setMessage(action === "extract" ? "Pilih minimal satu halaman untuk diambil." : "Pilih minimal satu halaman untuk dibuang.");
      return;
    }

    setIsSubmitting(true);

    try {
      const formData = new FormData();
      formData.append("files", file);
      formData.append("action", action);
      if (action !== "split") {
        formData.append("pages", buildPagesValue());
      }

      const response = await fetch("/api/tools/pdf-pages", {
        method: "POST",
        body: formData,
      });

      if (!response.ok) {
        throw new Error(await getErrorMessage(response));
      }

      const blob = await response.blob();
      const resolvedFilename = getFilenameFromDisposition(
        response,
        action === "split" ? "split-pdf.zip" : `${action}-pages.pdf`,
      );
      replaceArtifact(blob, resolvedFilename);
      recordRecentJob({
        href: pathname,
        inputLabel: file.name,
        outputLabel: resolvedFilename,
        size: blob.size,
        tool: actionLabel,
      });
      setMessage("Hasil sudah siap.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Proses halaman PDF gagal.");
    } finally {
      setIsSubmitting(false);
    }
  }

  const sidebar =
    stage === "result" && artifact ? null : (
      <form className="flowSidebarCard" onSubmit={handleSubmit}>
        <h4>{actionLabel}</h4>

        <div className="flowProcessingInfo">
          <strong>{isPreviewLoading ? "Loading preview..." : "Visual page control"}</strong>
          <p>{isPreviewLoading ? "Sedang merender thumbnail setiap halaman." : actionHint(action)}</p>
        </div>

        {action === "extract" || action === "remove" ? (
          <div className="actions">
            <button className="secondaryButton" onClick={() => selectAll(true)} type="button">
              Select all
            </button>
            <button className="secondaryButton" onClick={() => selectAll(false)} type="button">
              Clear
            </button>
          </div>
        ) : null}

        {stage !== "result" ? (
          <button className="primaryButton flowSubmitButton" disabled={isSubmitting || !file || isPreviewLoading} type="submit">
            {isSubmitting ? "Processing..." : actionLabel}
          </button>
        ) : null}

        {message ? <p className={`message ${message === "Hasil sudah siap." ? "success" : "error"}`}>{message}</p> : null}
        {previewError ? <p className="message error">{previewError}</p> : null}
      </form>
    );

  const setupContent = (
    <div className="flowSetupCanvas">
      {!file ? (
        <FileUploadSurface
          accept=".pdf"
          buttonLabel="Select PDF"
          description="Upload satu PDF, lalu atur halaman lewat preview visual di bawah."
          label="PDF"
          onFilesSelected={handleFileSelection}
          title="Choose PDF"
        />
      ) : (
        <div className="pdfPagesToolbar">
          <span>Preview sudah siap. Tinggal atur halaman sesuai yang kamu mau.</span>
          <button
            className="secondaryButton"
            onClick={() => {
              void handleFileSelection([]);
            }}
            type="button"
          >
            Ganti PDF
          </button>
        </div>
      )}

      {isPreviewLoading ? (
        <div className="flowProcessingCard compactPreviewState">
          <div className="flowSpinner" />
          <strong>Preparing page thumbnails</strong>
          <p>Setiap halaman sedang dirender supaya bisa diatur langsung secara visual.</p>
        </div>
      ) : null}

      {!isPreviewLoading && pageCards.length > 0 ? (
        <>
          <div className="pdfPagesToolbar">
            <span>{actionHint(action)}</span>
            {(action === "organize" || action === "extract") && pageCards.length > 1 ? (
              <button
                className="secondaryButton"
                onClick={() => setPageCards((current) => [...current].reverse())}
                type="button"
              >
                Reverse order
              </button>
            ) : null}
          </div>

          <div className="pdfPageGrid">
            {pageCards.map((page, index) => (
              <article
                className={`pdfPageCard ${page.selected ? "isSelected" : ""} ${dragPageNumber === page.pageNumber ? "isDragging" : ""}`}
                draggable={action === "organize" || action === "extract"}
                key={page.pageNumber}
                onClick={() => toggleSelection(page.pageNumber)}
                onDragOver={(event) => {
                  if (action === "organize" || action === "extract") {
                    event.preventDefault();
                  }
                }}
                onDragStart={() => setDragPageNumber(page.pageNumber)}
                onDrop={() => {
                  if (dragPageNumber !== null) {
                    moveCard(dragPageNumber, page.pageNumber);
                    setDragPageNumber(null);
                  }
                }}
                onDragEnd={() => setDragPageNumber(null)}
              >
                <div className="pdfPageThumbWrap">
                  <img alt={`Page ${page.pageNumber}`} className="pdfPageThumb" src={page.imageUrl} />
                </div>
                <div className="pdfPageMeta">
                  <strong>Page {page.pageNumber}</strong>
                  <span>
                    {action === "organize"
                      ? `Position ${index + 1}`
                      : page.selected
                        ? action === "remove"
                          ? "Will be removed"
                          : "Will be kept"
                        : action === "extract"
                          ? "Tap to include"
                          : action === "remove"
                            ? "Tap to remove"
                            : "Ready"}
                  </span>
                </div>
                {(action === "organize" || action === "extract") && pageCards.length > 1 ? (
                  <div className="pdfPageActions">
                    <button
                      className="miniAction"
                      disabled={index === 0}
                      onClick={(event) => {
                        event.stopPropagation();
                        moveByOffset(index, -1);
                      }}
                      type="button"
                    >
                      Up
                    </button>
                    <button
                      className="miniAction"
                      disabled={index === pageCards.length - 1}
                      onClick={(event) => {
                        event.stopPropagation();
                        moveByOffset(index, 1);
                      }}
                      type="button"
                    >
                      Down
                    </button>
                  </div>
                ) : null}
              </article>
            ))}
          </div>
        </>
      ) : null}

      {!isPreviewLoading && !file ? (
        <div className="flowEmptyState compact">
          <strong>No PDF selected</strong>
          <p>Setelah file dipilih, semua halaman akan muncul di sini untuk diatur secara visual.</p>
        </div>
      ) : null}
    </div>
  );

  return (
    <div className="toolStack">
      <ToolFlow
        emptyDescription="Upload satu PDF untuk mulai mengatur halaman."
        emptyTitle="No PDF selected"
        items={[]}
        processingDescription={processingDescription}
        processingTitle={processingTitle}
        result={
          artifact
            ? {
                description: resultDescription,
                detail:
                  action === "split"
                    ? `${pageCount} pages • ${formatBytes(artifact.size)}`
                    : `${selectedCards.length || pageCount} pages • ${formatBytes(artifact.size)}`,
                filename: artifact.filename,
                onDownload: downloadArtifact,
                onReset: resetFlow,
                primaryLabel: action === "split" ? "Download ZIP" : "Download PDF",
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
