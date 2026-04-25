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
import type { ToolField } from "./server-file-tool";

type PreviewType = "crop" | "number" | "rotate" | "watermark";

type PdfEditPreviewToolProps = {
  action: string;
  actionLabel: string;
  buttonLabel: string;
  fallbackFilename: string;
  fields: ToolField[];
  previewType: PreviewType;
  processingDescription: string;
  processingTitle: string;
  resultDescription: string;
  route: string;
  uploadDescription: string;
  uploadTitle: string;
};

function getInitialValues(fields: ToolField[]) {
  return fields.reduce<Record<string, string>>((all, field) => {
    all[field.name] = field.defaultValue ?? "";
    return all;
  }, {});
}

function normalizeColor(value: string) {
  if (value === "black") return "#111111";
  if (value === "blue") return "#2757b5";
  if (value === "gray") return "#72767f";
  return "#d33939";
}

export function PdfEditPreviewTool({
  action,
  actionLabel,
  buttonLabel,
  fallbackFilename,
  fields,
  previewType,
  processingDescription,
  processingTitle,
  resultDescription,
  route,
  uploadDescription,
  uploadTitle,
}: PdfEditPreviewToolProps) {
  const pathname = usePathname();
  const [file, setFile] = useState<File | null>(null);
  const [message, setMessage] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [values, setValues] = useState<Record<string, string>>(() => getInitialValues(fields));
  const [activePageNumber, setActivePageNumber] = useState(1);
  const { artifact, clearArtifact, downloadArtifact, replaceArtifact } = useDownloadArtifact();
  const {
    error: previewError,
    isLoading: isPreviewLoading,
    loadPreview,
    pages,
    resetPreview,
  } = usePdfPagePreview();

  const stage: ToolStage = isSubmitting ? "processing" : artifact ? "result" : "setup";
  const activePreviewPage =
    pages.find((page) => page.pageNumber === activePageNumber) ?? pages[0] ?? null;

  const overlay = useMemo(() => {
    if (!activePreviewPage) {
      return null;
    }

    if (previewType === "rotate") {
      const degrees = Number.parseInt(values.degrees ?? "90", 10) || 90;
      return (
        <img
          alt={`Preview page ${activePageNumber}`}
          className="signaturePlacementImage isRotated"
          src={activePreviewPage.imageUrl}
          style={{ transform: `rotate(${degrees}deg) scale(${degrees % 180 === 0 ? 1 : 0.78})` }}
        />
      );
    }

    if (previewType === "crop") {
      const marginPercent = Math.min(20, Math.max(1, Number.parseInt(values.marginPercent ?? "5", 10) || 5));
      const inset = `${marginPercent}%`;
      return (
        <>
          <img
            alt={`Preview page ${activePageNumber}`}
            className="signaturePlacementImage"
            src={activePreviewPage.imageUrl}
          />
          <div
            className="pdfEditCropFrame"
            style={{
              inset,
            }}
          />
        </>
      );
    }

    if (previewType === "number") {
      const position = values.position === "top" ? "top" : "bottom";
      const startAt = Math.max(1, Number.parseInt(values.startAt ?? "1", 10) || 1);
      return (
        <>
          <img
            alt={`Preview page ${activePageNumber}`}
            className="signaturePlacementImage"
            src={activePreviewPage.imageUrl}
          />
          <div className={`pdfEditNumberBadge is-${position}`}>{startAt + activePageNumber - 1}</div>
        </>
      );
    }

    const watermarkText = values.text?.trim() || "CONFIDENTIAL";
    const opacity = Math.min(0.8, Math.max(0.08, (Number.parseInt(values.opacity ?? "18", 10) || 18) / 100));
    const angle = Number.parseInt(values.angle ?? "-32", 10) || -32;
    const size =
      values.size === "small" ? 0.8 : values.size === "large" ? 1.25 : 1;
    const position = values.position || "center";

    return (
      <>
        <img
          alt={`Preview page ${activePageNumber}`}
          className="signaturePlacementImage"
          src={activePreviewPage.imageUrl}
        />
        <div
          className={`pdfEditWatermark is-${position}`}
          style={{
            color: normalizeColor(values.color ?? "red"),
            opacity,
            transform: `translate(-50%, -50%) rotate(${angle}deg) scale(${size})`,
          }}
        >
          {watermarkText}
        </div>
      </>
    );
  }, [activePageNumber, activePreviewPage, previewType, values]);

  async function handleFileSelection(nextFiles: File[]) {
    const nextFile = nextFiles[0] ?? null;
    setFile(nextFile);
    setMessage("");
    clearArtifact();
    setActivePageNumber(1);

    if (!nextFile) {
      resetPreview();
      return;
    }

    await loadPreview(nextFile);
  }

  function resetFlow() {
    setFile(null);
    setValues(getInitialValues(fields));
    setMessage("");
    setActivePageNumber(1);
    clearArtifact();
    resetPreview();
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage("");

    if (!file) {
      setMessage("Pilih satu PDF dulu.");
      return;
    }

    for (const field of fields) {
      if (field.required && !values[field.name]?.trim()) {
        setMessage(`${field.label} wajib diisi.`);
        return;
      }
    }

    setIsSubmitting(true);

    try {
      const formData = new FormData();
      formData.append("files", file);
      formData.append("action", action);
      Object.entries(values).forEach(([key, value]) => formData.append(key, value));

      const response = await fetch(route, {
        method: "POST",
        body: formData,
      });

      if (!response.ok) {
        throw new Error(await getErrorMessage(response));
      }

      const blob = await response.blob();
      const filename = getFilenameFromDisposition(response, fallbackFilename);
      replaceArtifact(blob, filename);
      recordRecentJob({
        href: pathname,
        inputLabel: file.name,
        outputLabel: filename,
        size: blob.size,
        tool: actionLabel,
      });
      setMessage("Hasil sudah siap.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Proses PDF gagal.");
    } finally {
      setIsSubmitting(false);
    }
  }

  const sidebar =
    stage === "result" && artifact ? null : (
      <form className="flowSidebarCard" onSubmit={handleSubmit}>
        <h4>{actionLabel}</h4>
        <div className="toolForm">
          {fields.map((field) => (
            <label className="field" key={field.name}>
              <span>{field.label}</span>
              {field.type === "select" ? (
                <select
                  onChange={(event) =>
                    setValues((current) => ({ ...current, [field.name]: event.target.value }))
                  }
                  value={values[field.name] ?? ""}
                >
                  {field.options?.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              ) : field.type === "textarea" ? (
                <textarea
                  onChange={(event) =>
                    setValues((current) => ({ ...current, [field.name]: event.target.value }))
                  }
                  placeholder={field.placeholder}
                  rows={4}
                  value={values[field.name] ?? ""}
                />
              ) : (
                <input
                  max={field.max}
                  min={field.min}
                  onChange={(event) =>
                    setValues((current) => ({ ...current, [field.name]: event.target.value }))
                  }
                  placeholder={field.placeholder}
                  required={field.required}
                  step={field.step}
                  type={field.type}
                  value={values[field.name] ?? ""}
                />
              )}
              {field.helper ? <small className="fieldHint">{field.helper}</small> : null}
            </label>
          ))}
        </div>

        <button
          className="primaryButton flowSubmitButton"
          disabled={isSubmitting || !file || isPreviewLoading}
          type="submit"
        >
          {isSubmitting ? "Processing..." : actionLabel}
        </button>

        {message ? <p className={`message ${artifact ? "success" : "error"}`}>{message}</p> : null}
        {previewError ? <p className="message error">{previewError}</p> : null}
      </form>
    );

  return (
    <div className="toolStack">
      <ToolFlow
        emptyDescription={uploadDescription}
        emptyTitle="Belum ada PDF"
        hideSidebarOnResult
        items={[]}
        processingDescription={processingDescription}
        processingTitle={processingTitle}
        result={
          artifact
            ? {
                description: resultDescription,
                detail: `${formatBytes(artifact.size)} • 1 file`,
                filename: artifact.filename,
                onDownload: downloadArtifact,
                onReset: resetFlow,
                primaryLabel: "Unduh PDF",
              }
            : null
        }
        setupContent={
          <div className="flowSetupCanvas">
            {!file ? (
              <FileUploadSurface
                accept=".pdf"
                buttonLabel={buttonLabel}
                description={uploadDescription}
                label="PDF"
                onFilesSelected={handleFileSelection}
                title={uploadTitle}
              />
            ) : (
              <div className="signaturePlacementCard">
                <div className="signaturePlacementHeader">
                  <div>
                    <span className="panelLabel">Preview</span>
                    <strong>Cek hasilnya dulu sebelum diunduh</strong>
                  </div>
                  <div className="signaturePlacementHeaderActions">
                    <span className="statusPill">Preview ready</span>
                    <button
                      className="miniAction"
                      onClick={() => {
                        void handleFileSelection([]);
                      }}
                      type="button"
                    >
                      Ganti PDF
                    </button>
                  </div>
                </div>
                <div className="signaturePlacementStage">
                  {isPreviewLoading ? (
                    <div className="flowProcessingCard compactPreviewState">
                      <div className="flowSpinner" />
                      <strong>Preparing PDF preview</strong>
                      <p>Preview lagi disiapkan supaya hasil edit lebih gampang dicek.</p>
                    </div>
                  ) : activePreviewPage ? (
                    <div className="signaturePlacementPreview">
                      <div
                        className={`signaturePlacementPage ${previewType === "rotate" ? "isRotatingPreview" : ""}`}
                        style={{
                          aspectRatio: `${activePreviewPage.imageWidth} / ${activePreviewPage.imageHeight}`,
                        }}
                      >
                        {overlay}
                      </div>
                      {pages.length > 1 ? (
                        <div className="signaturePlacementThumbStrip">
                          {pages.map((page) => (
                            <button
                              className={`signaturePlacementThumb ${page.pageNumber === activePageNumber ? "isActive" : ""}`}
                              key={page.pageNumber}
                              onClick={() => setActivePageNumber(page.pageNumber)}
                              type="button"
                            >
                              <img alt={`Page ${page.pageNumber}`} src={page.imageUrl} />
                              <span>p. {page.pageNumber}</span>
                            </button>
                          ))}
                        </div>
                      ) : null}
                    </div>
                  ) : (
                    <div className="flowEmptyState compact">
                      <strong>Preview belum muncul</strong>
                      <p>Pilih satu PDF dulu, nanti hasil editnya langsung keliatan di sini.</p>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        }
        sidebar={sidebar}
        stage={stage}
      />
    </div>
  );
}
