"use client";

import { useMemo, useState } from "react";
import { usePathname } from "next/navigation";
import { FileUploadSurface } from "@/components/file-upload-surface";
import { ToolFlow, type FlowPreviewItem, type ToolStage } from "@/components/tool-flow";
import { useDownloadArtifact } from "@/hooks/use-download-artifact";
import { recordRecentJob } from "@/lib/recent-jobs";
import { formatBytes, getErrorMessage, getFilenameFromDisposition } from "@/lib/tool-client";

export function MergeTool() {
  const pathname = usePathname();
  const [files, setFiles] = useState<File[]>([]);
  const [message, setMessage] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const { artifact, clearArtifact, downloadArtifact, replaceArtifact } = useDownloadArtifact();

  const stage: ToolStage = isSubmitting ? "processing" : artifact ? "result" : "setup";
  const detectedType =
    files.length > 0
      ? Array.from(new Set(files.map((file) => file.name.split(".").pop()?.toUpperCase() ?? "FILE"))).join(" / ")
      : "Belum ada";

  const items: FlowPreviewItem[] = useMemo(
    () =>
      files.map((file, index) => ({
        badge: file.name.split(".").pop()?.toUpperCase() ?? "FILE",
        detail: `${index + 1}. ${formatBytes(file.size)}`,
        id: `${file.name}-${file.size}-${index}`,
        name: file.name,
      })),
    [files],
  );

  function appendFiles(nextFiles: File[]) {
    setFiles((current) => [...current, ...nextFiles]);
    clearArtifact();
  }

  function moveFile(index: number, direction: -1 | 1) {
    setFiles((current) => {
      const nextIndex = index + direction;
      if (nextIndex < 0 || nextIndex >= current.length) {
        return current;
      }

      const next = [...current];
      const [item] = next.splice(index, 1);
      next.splice(nextIndex, 0, item);
      return next;
    });
    clearArtifact();
  }

  function removeFile(index: number) {
    setFiles((current) => current.filter((_, itemIndex) => itemIndex !== index));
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

    if (files.length < 2) {
      setMessage("Masukkan minimal dua file dengan tipe yang sama.");
      return;
    }

    setIsSubmitting(true);

    try {
      const formData = new FormData();
      files.forEach((file) => formData.append("files", file));

      const response = await fetch("/api/tools/merge", {
        method: "POST",
        body: formData,
      });

      if (!response.ok) {
        throw new Error(await getErrorMessage(response));
      }

      const blob = await response.blob();
      const filename = getFilenameFromDisposition(response, "merged-output");
      replaceArtifact(blob, filename);
      recordRecentJob({
        href: pathname,
        inputLabel: `${files.length} files`,
        outputLabel: filename,
        size: blob.size,
        tool: "Merge File",
      });
      setMessage("Dokumen gabungan siap diunduh.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Merge gagal.");
    } finally {
      setIsSubmitting(false);
    }
  }

  const sidebar =
    stage === "result" && artifact ? null : (
      <form className="flowSidebarCard" onSubmit={handleSubmit}>
        <h4>{stage === "processing" ? "Merging" : "Merge options"}</h4>

        <div className="flowProcessingInfo">
          <strong>{stage === "processing" ? "Combining files..." : "Order matters"}</strong>
          <p>
            {stage === "processing"
              ? "File sedang digabung sesuai urutan yang kamu atur."
              : "Atur urutan file sebelum merge. PDF hanya bisa digabung dengan PDF, DOCX dengan DOCX."}
          </p>
        </div>

        {stage !== "result" ? (
          <button className="primaryButton flowSubmitButton" disabled={isSubmitting} type="submit">
            {isSubmitting ? "Processing..." : "Merge now"}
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
        accept=".pdf,.docx"
        buttonLabel={files.length > 0 ? "Add more files" : "Select files"}
        description="Masukkan file lalu rapikan urutannya dulu sebelum digabung jadi satu."
        label="PDF or DOCX"
        multiple
        onFilesSelected={appendFiles}
        selectedText={files.length > 0 ? `${files.length} file siap digabung` : undefined}
        title="Pilih file yang mau disatukan"
      />

      {files.length > 0 ? (
        <div className="toolStatGrid">
          <article className="toolStatCard">
            <span>Total file</span>
            <strong>{files.length}</strong>
          </article>
          <article className="toolStatCard">
            <span>Tipe terdeteksi</span>
            <strong>{detectedType}</strong>
          </article>
          <article className="toolStatCard">
            <span>Status urutan</span>
            <strong>Siap diatur</strong>
          </article>
        </div>
      ) : null}

      {files.length > 0 ? (
        <div className="flowFiles flowFilesOrdered">
          <div className="mergeListHead">
            <span>Urutan final dokumen</span>
            <small>Naikkan, turunkan, atau hapus file sebelum merge.</small>
          </div>
          {files.map((file, index) => (
            <article className="flowFileCard flowFileCardInteractive" key={`${file.name}-${file.size}-${index}`}>
              <span className="flowFileBadge">{file.name.split(".").pop()?.toUpperCase() ?? "FILE"}</span>
              <strong>{`${index + 1}. ${file.name}`}</strong>
              <span>{formatBytes(file.size)}</span>
              <div className="inlineActions">
                <button
                  className="miniAction"
                  disabled={index === 0}
                  onClick={() => moveFile(index, -1)}
                  type="button"
                >
                  Naik
                </button>
                <button
                  className="miniAction"
                  disabled={index === files.length - 1}
                  onClick={() => moveFile(index, 1)}
                  type="button"
                >
                  Turun
                </button>
                <button className="miniAction danger" onClick={() => removeFile(index)} type="button">
                  Hapus
                </button>
              </div>
            </article>
          ))}
        </div>
      ) : (
        <div className="flowEmptyState compact">
          <strong>Belum ada file</strong>
          <p>Pilih minimal dua file dengan tipe yang sama, lalu atur urutannya.</p>
        </div>
      )}

      <div className="toolHintRow">
        <div className="toolHintPill">
          <strong>PDF + PDF</strong>
          <span>Hasil akhir tetap jadi satu PDF dengan urutan yang kamu atur.</span>
        </div>
        <div className="toolHintPill">
          <strong>DOCX + DOCX</strong>
          <span>Word digabung jadi satu file final, bukan campur format lain.</span>
        </div>
      </div>
    </div>
  );

  return (
    <div className="toolStack">
      <ToolFlow
        emptyDescription="Upload at least two files with the same type."
        emptyTitle="No files selected"
        items={items}
        processingDescription="Sedang menyiapkan file gabungan berdasarkan urutan yang kamu atur."
        processingTitle="Merging documents"
        result={
          artifact
            ? {
                description: "Dokumen gabungan selesai dan siap diunduh.",
                detail: `${files.length} file • ${formatBytes(artifact.size)}`,
                filename: artifact.filename,
                onDownload: downloadArtifact,
                onReset: resetFlow,
                primaryLabel: "Download merged file",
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
