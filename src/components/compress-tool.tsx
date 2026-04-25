"use client";

import { useMemo, useState } from "react";
import { usePathname } from "next/navigation";
import { FileUploadSurface } from "@/components/file-upload-surface";
import { ToolFlow, type FlowPreviewItem, type ToolStage } from "@/components/tool-flow";
import { useDownloadArtifact } from "@/hooks/use-download-artifact";
import { recordRecentJob } from "@/lib/recent-jobs";
import { formatBytes, getErrorMessage, getFilenameFromDisposition } from "@/lib/tool-client";

type CompressPreset = "balanced" | "strong";

export function CompressTool() {
  const pathname = usePathname();
  const [files, setFiles] = useState<File[]>([]);
  const [preset, setPreset] = useState<CompressPreset>("balanced");
  const [message, setMessage] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const { artifact, clearArtifact, downloadArtifact, replaceArtifact } = useDownloadArtifact();

  const totalSize = useMemo(
    () => files.reduce((sum, file) => sum + file.size, 0),
    [files],
  );

  const stage: ToolStage = isSubmitting ? "processing" : artifact ? "result" : "setup";
  const presetLabel = preset === "balanced" ? "Recommended" : "Stronger";

  const items: FlowPreviewItem[] = useMemo(
    () =>
      files.map((file, index) => ({
        badge: file.name.split(".").pop()?.toUpperCase() ?? "FILE",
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
      setMessage("Masukkan minimal satu file untuk dikompres.");
      return;
    }

    setIsSubmitting(true);

    try {
      const formData = new FormData();
      files.forEach((file) => formData.append("files", file));
      formData.append("preset", preset);

      const response = await fetch("/api/tools/compress", {
        method: "POST",
        body: formData,
      });

      if (!response.ok) {
        throw new Error(await getErrorMessage(response));
      }

      const blob = await response.blob();
      const filename = getFilenameFromDisposition(response, "compressed-files.zip");
      replaceArtifact(blob, filename);
      recordRecentJob({
        href: pathname,
        inputLabel: files.length === 1 ? files[0].name : `${files.length} files`,
        outputLabel: filename,
        size: blob.size,
        tool: "Compress File",
      });
      setMessage("File hasil kompres siap diunduh.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Kompresi gagal diproses.");
    } finally {
      setIsSubmitting(false);
    }
  }

  const sidebar =
    stage === "result" && artifact ? null : (
      <form className="flowSidebarCard" onSubmit={handleSubmit}>
        <h4>{stage === "processing" ? "Compressing" : "Compression level"}</h4>

        {stage === "setup" ? (
          <div className="flowOptionList">
            <button
              className={`flowOption ${preset === "balanced" ? "active" : ""}`}
              onClick={() => setPreset("balanced")}
              type="button"
            >
              <strong>Recommended</strong>
              <span>Ukuran turun secukupnya, tampilan tetap aman untuk dokumen harian.</span>
            </button>
            <button
              className={`flowOption ${preset === "strong" ? "active" : ""}`}
              onClick={() => setPreset("strong")}
              type="button"
            >
              <strong>Stronger</strong>
              <span>Lebih agresif, paling terasa untuk PDF atau file yang banyak gambar.</span>
            </button>
          </div>
        ) : (
          <div className="flowProcessingInfo">
            <strong>{stage === "processing" ? "Please wait..." : "Ready"}</strong>
            <p>
              {stage === "processing"
                ? "Sedang menyiapkan hasil kompres untuk file yang kamu pilih."
                : "Hasil kompres sudah selesai dan siap diunduh."}
            </p>
          </div>
        )}

        {stage !== "result" ? (
          <button className="primaryButton flowSubmitButton" disabled={isSubmitting} type="submit">
            {isSubmitting ? "Processing..." : "Compress now"}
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
        buttonLabel={files.length > 0 ? "Add more files" : "Select files"}
        description="Masukkan PDF, Office, atau gambar, lalu pilih level kompres yang paling pas."
        label="File"
        multiple
        onFilesSelected={appendFiles}
        selectedText={files.length > 0 ? `${files.length} file siap dikompres` : undefined}
        title="Pilih file untuk dikecilkan"
      />

      {files.length > 0 ? (
        <div className="toolStatGrid">
          <article className="toolStatCard">
            <span>File</span>
            <strong>{files.length}</strong>
          </article>
          <article className="toolStatCard">
            <span>Total ukuran</span>
            <strong>{formatBytes(totalSize)}</strong>
          </article>
          <article className="toolStatCard">
            <span>Mode aktif</span>
            <strong>{presetLabel}</strong>
          </article>
        </div>
      ) : null}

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
          <strong>Belum ada file</strong>
          <p>Pilih satu atau beberapa file dulu, lalu jalankan kompresnya.</p>
        </div>
      )}

      <div className="toolHintRow">
        <div className="toolHintPill">
          <strong>Recommended</strong>
          <span>Pas buat file kerja harian yang tetap harus enak dilihat.</span>
        </div>
        <div className="toolHintPill">
          <strong>Stronger</strong>
          <span>Paling terasa untuk PDF scan, gambar, dan dokumen yang berat di visual.</span>
        </div>
      </div>
    </div>
  );

  return (
    <div className="toolStack">
      <ToolFlow
        emptyDescription="Upload file PDF, Office, atau image untuk mulai kompres."
        emptyTitle="No files selected"
        items={items}
        processingDescription="Kami sedang mengecilkan ukuran file sesuai level yang kamu pilih."
        processingTitle="Compressing files"
        result={
          artifact
            ? {
                description: "Hasil kompres selesai. Kamu bisa download sekarang atau mulai ulang.",
                detail: `${formatBytes(totalSize)} -> ${formatBytes(artifact.size)}`,
                filename: artifact.filename,
                note:
                  artifact.size >= totalSize && files.length === 1
                    ? "File ini sudah cukup optimal, jadi hasilnya mungkin tidak jauh lebih kecil."
                    : undefined,
                onDownload: downloadArtifact,
                onReset: resetFlow,
                primaryLabel: "Download compressed file",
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
