"use client";

import { useMemo, useState } from "react";
import { usePathname } from "next/navigation";
import { FileUploadSurface } from "@/components/file-upload-surface";
import { ToolFlow, type FlowPreviewItem, type ToolStage } from "@/components/tool-flow";
import { useDownloadArtifact } from "@/hooks/use-download-artifact";
import { recordRecentJob } from "@/lib/recent-jobs";
import { formatBytes, getErrorMessage, getFilenameFromDisposition } from "@/lib/tool-client";

type ToolFieldOption = {
  label: string;
  value: string;
};

export type ToolField = {
  defaultValue?: string;
  helper?: string;
  label: string;
  max?: number;
  min?: number;
  name: string;
  options?: ToolFieldOption[];
  placeholder?: string;
  required?: boolean;
  step?: number;
  type: "text" | "password" | "number" | "textarea" | "select";
};

type ServerFileToolProps = {
  accept?: string;
  action?: string;
  actionLabel: string;
  buttonLabel: string;
  downloadLabel?: string;
  emptyDescription: string;
  emptyTitle: string;
  fallbackFilename: string;
  fields?: ToolField[];
  minimumFiles?: number;
  multiple?: boolean;
  outputLabel: string;
  processingDescription: string;
  processingTitle: string;
  resultDescription: string;
  resultNote?: string;
  route: string;
  selectedTextLabel?: string;
  successMessage?: string;
  tips?: string[];
  uploadDescription: string;
  uploadLabel: string;
  uploadTitle: string;
};

function getInitialValues(fields: ToolField[]) {
  return fields.reduce<Record<string, string>>((all, field) => {
    all[field.name] = field.defaultValue ?? "";
    return all;
  }, {});
}

function getFileBadge(file: File) {
  const extension = file.name.split(".").pop()?.toUpperCase();
  return extension && extension.length <= 6 ? extension : "FILE";
}

export function ServerFileTool({
  accept,
  action,
  actionLabel,
  buttonLabel,
  downloadLabel = "Download result",
  emptyDescription,
  emptyTitle,
  fallbackFilename,
  fields = [],
  minimumFiles = 1,
  multiple = false,
  processingDescription,
  processingTitle,
  resultDescription,
  resultNote,
  route,
  selectedTextLabel = "files ready",
  successMessage = "Proses selesai dan hasil siap diunduh.",
  tips,
  uploadDescription,
  uploadLabel,
  uploadTitle,
}: ServerFileToolProps) {
  const pathname = usePathname();
  const [files, setFiles] = useState<File[]>([]);
  const [values, setValues] = useState<Record<string, string>>(() => getInitialValues(fields));
  const [message, setMessage] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const { artifact, clearArtifact, downloadArtifact, replaceArtifact } = useDownloadArtifact();

  const items: FlowPreviewItem[] = useMemo(
    () =>
      files.map((file, index) => ({
        badge: getFileBadge(file),
        detail: formatBytes(file.size),
        id: `${file.name}-${file.size}-${index}`,
        name: file.name,
      })),
    [files],
  );

  const stage: ToolStage = isSubmitting ? "processing" : artifact ? "result" : "setup";

  function appendFiles(nextFiles: File[]) {
    setFiles((current) =>
      multiple ? [...current, ...nextFiles] : nextFiles.slice(0, 1),
    );
    clearArtifact();
    setMessage("");
  }

  function resetFlow() {
    setFiles([]);
    setValues(getInitialValues(fields));
    setMessage("");
    clearArtifact();
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage("");

    if (files.length < minimumFiles) {
      setMessage(
        minimumFiles > 1
          ? `Masukkan minimal ${minimumFiles} file untuk melanjutkan.`
          : "Masukkan minimal satu file untuk melanjutkan.",
      );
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
      files.forEach((file) => formData.append("files", file));
      if (action) {
        formData.append("action", action);
      }

      Object.entries(values).forEach(([key, value]) => {
        formData.append(key, value);
      });

      const response = await fetch(route, {
        method: "POST",
        body: formData,
      });

      if (!response.ok) {
        throw new Error(await getErrorMessage(response));
      }

      const blob = await response.blob();
      const resolvedFilename = getFilenameFromDisposition(response, fallbackFilename);
      replaceArtifact(blob, resolvedFilename);
      recordRecentJob({
        href: pathname,
        inputLabel: files.length === 1 ? files[0].name : `${files.length} files`,
        outputLabel: resolvedFilename,
        size: blob.size,
        tool: actionLabel,
      });
      setMessage(successMessage);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Proses gagal dijalankan.");
    } finally {
      setIsSubmitting(false);
    }
  }

  const sidebar =
    stage === "result" && artifact ? null : (
      <form className="flowSidebarCard" onSubmit={handleSubmit}>
        <h4>{stage === "processing" ? "Processing" : actionLabel}</h4>

        {fields.length > 0 ? (
          <div className="toolForm">
            {fields.map((field) => (
              <label className="field" key={field.name}>
                <span>{field.label}</span>

                {field.type === "textarea" ? (
                  <textarea
                    minLength={field.required ? 1 : undefined}
                    onChange={(event) =>
                      setValues((current) => ({ ...current, [field.name]: event.target.value }))
                    }
                    placeholder={field.placeholder}
                    rows={4}
                    value={values[field.name] ?? ""}
                  />
                ) : null}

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
                ) : null}

                {field.type !== "textarea" && field.type !== "select" ? (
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
                ) : null}

                {field.helper ? <small className="fieldHint">{field.helper}</small> : null}
              </label>
            ))}
          </div>
        ) : (
          <div className="flowProcessingInfo">
            <strong>{stage === "processing" ? "Tunggu sebentar..." : "Siap diproses"}</strong>
            <p>
              {stage === "processing"
                ? processingDescription
                : "Masukkan file yang dibutuhkan, atur opsinya, lalu lanjutkan dari panel ini."}
            </p>
          </div>
        )}

        {tips?.length ? (
          <div className="tips">
            {tips.map((tip) => (
              <span key={tip}>{tip}</span>
            ))}
          </div>
        ) : null}

        {stage !== "result" ? (
          <button className="primaryButton flowSubmitButton" disabled={isSubmitting} type="submit">
            {isSubmitting ? "Processing..." : actionLabel}
          </button>
        ) : null}

        {message ? (
          <p className={`message ${message === successMessage ? "success" : "error"}`}>{message}</p>
        ) : null}
      </form>
    );

  const setupContent = (
    <div className="flowSetupCanvas">
            <FileUploadSurface
              accept={accept}
              buttonLabel={files.length > 0 ? (multiple ? "Add more files" : "Ganti file") : buttonLabel}
              description={uploadDescription}
              label={uploadLabel}
        multiple={multiple}
        onFilesSelected={appendFiles}
        selectedText={files.length > 0 ? `${files.length} ${selectedTextLabel}` : undefined}
        title={uploadTitle}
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
          <strong>{emptyTitle}</strong>
          <p>{emptyDescription}</p>
        </div>
      )}
    </div>
  );

  return (
    <div className="toolStack">
      <ToolFlow
        emptyDescription={emptyDescription}
        emptyTitle={emptyTitle}
        items={items}
        processingDescription={processingDescription}
        processingTitle={processingTitle}
        result={
          artifact
            ? {
                description: resultDescription,
                detail: `${files.length} file • ${formatBytes(artifact.size)}`,
                filename: artifact.filename,
                note: resultNote,
                onDownload: downloadArtifact,
                onReset: resetFlow,
                primaryLabel: downloadLabel,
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
