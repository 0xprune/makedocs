"use client";

import { useEffect, useMemo, useState } from "react";
import { usePathname } from "next/navigation";
import { FileUploadSurface } from "@/components/file-upload-surface";
import { ToolFlow, type ToolStage } from "@/components/tool-flow";
import { useDownloadArtifact } from "@/hooks/use-download-artifact";
import { usePdfTablePreview } from "@/hooks/use-pdf-table-preview";
import { recordRecentJob } from "@/lib/recent-jobs";
import { formatBytes, getErrorMessage, getFilenameFromDisposition } from "@/lib/tool-client";

export function PdfToExcelTool() {
  const pathname = usePathname();
  const [files, setFiles] = useState<File[]>([]);
  const [message, setMessage] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const { artifact, clearArtifact, downloadArtifact, replaceArtifact } = useDownloadArtifact();
  const { error, isLoading, loadPreview, pages, resetPreview } = usePdfTablePreview();

  const stage: ToolStage = isSubmitting ? "processing" : artifact ? "result" : "setup";
  const firstFile = files[0] ?? null;
  const previewPages = useMemo(
    () => pages.filter((page) => page.rows.some((row) => row.some((cell) => cell.trim().length > 0))).slice(0, 3),
    [pages],
  );

  useEffect(() => {
    if (!firstFile) {
      resetPreview();
      return;
    }

    void loadPreview(firstFile);
  }, [firstFile, loadPreview, resetPreview]);

  function handleFilesSelected(nextFiles: File[]) {
    setFiles(nextFiles);
    setMessage("");
    clearArtifact();
  }

  function resetFlow() {
    setFiles([]);
    setMessage("");
    clearArtifact();
    resetPreview();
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

      const response = await fetch("/api/tools/pdf-to-excel", {
        method: "POST",
        body: formData,
      });

      if (!response.ok) {
        throw new Error(await getErrorMessage(response));
      }

      const blob = await response.blob();
      const filename = getFilenameFromDisposition(response, files.length === 1 ? "pdf-to-excel.xlsx" : "pdf-to-excel.zip");
      replaceArtifact(blob, filename);
      recordRecentJob({
        href: pathname,
        inputLabel: files.length === 1 ? files[0].name : `${files.length} files`,
        outputLabel: filename,
        size: blob.size,
        tool: "PDF to Excel",
      });
      setMessage("Workbook hasil ekstraksi sudah siap.");
    } catch (submitError) {
      setMessage(submitError instanceof Error ? submitError.message : "PDF ke Excel gagal.");
    } finally {
      setIsSubmitting(false);
    }
  }

  const sidebar =
    stage === "result" && artifact ? null : (
      <form className="flowSidebarCard" onSubmit={handleSubmit}>
        <h4>PDF to Excel</h4>

        <div className="flowProcessingInfo">
          <strong>{isLoading ? "Reading table structure..." : "Table-aware extraction"}</strong>
          <p>
            Preview ini nunjukin sample baris yang kebaca dari PDF pertama supaya kamu bisa cek sebelum convert.
          </p>
        </div>

        <button className="primaryButton flowSubmitButton" disabled={isSubmitting || files.length === 0} type="submit">
          {isSubmitting ? "Processing..." : "Convert to Excel"}
        </button>

        {message ? <p className={`message ${artifact ? "success" : "error"}`}>{message}</p> : null}
      </form>
    );

  return (
    <div className="toolStack">
      <ToolFlow
        emptyDescription="Upload satu atau beberapa PDF untuk lihat sample tabel sebelum dikonversi."
        emptyTitle="No PDF selected"
        items={[]}
        processingDescription="Sedang membaca posisi teks PDF dan menyiapkan workbook Excel."
        processingTitle="Converting to Excel"
        result={
          artifact
            ? {
                description: "Workbook Excel sudah siap diunduh.",
                detail: `${files.length} file • ${formatBytes(artifact.size)}`,
                filename: artifact.filename,
                onDownload: downloadArtifact,
                onReset: resetFlow,
                primaryLabel: files.length === 1 ? "Download XLSX" : "Download ZIP",
              }
            : null
        }
        setupContent={
          <div className="flowSetupCanvas">
            {files.length === 0 ? (
              <FileUploadSurface
                accept=".pdf"
                buttonLabel="Select PDF files"
                description="Pilih satu atau banyak PDF. Preview tabel di bawah akan membaca PDF pertama yang kamu pilih."
                label="PDF"
                multiple
                onFilesSelected={handleFilesSelected}
                title="Choose PDF files"
              />
            ) : (
              <div className="pdfPagesToolbar">
                <span>Preview tabel sudah siap. PDF pertama dipakai buat sample sebelum convert.</span>
                <button
                  className="secondaryButton"
                  onClick={() => handleFilesSelected([])}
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
                <strong>Preparing table preview</strong>
                <p>Tabel dari PDF pertama sedang dibaca supaya hasil Excel lebih bisa diprediksi.</p>
              </div>
            ) : null}

            {!isLoading && previewPages.length > 0 ? (
              <div className="tablePreviewGrid">
                {previewPages.map((page) => (
                  <article className="tablePreviewCard" key={page.pageNumber}>
                    <div className="tablePreviewHeader">
                      <strong>Page {page.pageNumber}</strong>
                      <span>{page.rows.length} rows</span>
                    </div>
                    <div className="tablePreviewWrap">
                      <table className="tablePreviewTable">
                        <tbody>
                          {page.rows.slice(0, 6).map((row, rowIndex) => (
                            <tr key={`${page.pageNumber}-${rowIndex}`}>
                              {row.slice(0, 6).map((cell, cellIndex) => (
                                <td key={`${page.pageNumber}-${rowIndex}-${cellIndex}`}>{cell || "—"}</td>
                              ))}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </article>
                ))}
              </div>
            ) : null}

            {!isLoading && firstFile && previewPages.length === 0 ? (
              <div className="flowEmptyState compact">
                <strong>No clear table preview found</strong>
                <p>PDF tetap bisa dicoba dikonversi, tapi struktur tabelnya mungkin tidak terlalu tegas.</p>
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
