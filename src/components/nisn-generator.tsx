"use client";

import { useEffect, useMemo, useState } from "react";
import * as XLSX from "xlsx";
import { FileUploadSurface } from "@/components/file-upload-surface";
import {
  buildPreviewText,
  parseWorkbook,
  renderDocxTemplatePreview,
  sanitizeFilename,
  TEMPLATE_PLACEHOLDERS,
  validateBatchSettings,
  type BatchSettings,
  type StudentRow,
} from "@/lib/nisn";

const EMPTY_SETTINGS: BatchSettings = {
  namaPkbm: "",
  npsn: "",
  sejak: "",
};

function arrayBufferToBase64(buffer: ArrayBuffer) {
  const bytes = new Uint8Array(buffer);
  let binary = "";
  const chunkSize = 0x8000;

  for (let index = 0; index < bytes.length; index += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(index, index + chunkSize));
  }

  return btoa(binary);
}

function base64ToUint8Array(value: string) {
  const binary = atob(value);
  const bytes = new Uint8Array(binary.length);

  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index);
  }

  return bytes;
}

function SummaryCard({
  label,
  value,
}: {
  label: string;
  value: string | number;
}) {
  return (
    <div className="summaryCard">
      <span>{label}</span>
      <strong>{value}</strong>
    </div>
  );
}

export function NisnGenerator() {
  const [settings, setSettings] = useState<BatchSettings>(EMPTY_SETTINGS);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [templateName, setTemplateName] = useState("");
  const [templateBase64, setTemplateBase64] = useState("");
  const [templateError, setTemplateError] = useState("");
  const [sheetName, setSheetName] = useState("");
  const [sourceFilename, setSourceFilename] = useState("");
  const [rows, setRows] = useState<StudentRow[]>([]);
  const [selectedId, setSelectedId] = useState<string>("");
  const [previewText, setPreviewText] = useState("");
  const [formError, setFormError] = useState("");
  const [isPreviewing, setIsPreviewing] = useState(false);
  const [isExporting, setIsExporting] = useState(false);

  const validRows = useMemo(() => rows.filter((row) => row.errors.length === 0), [rows]);
  const invalidRows = useMemo(() => rows.filter((row) => row.errors.length > 0), [rows]);
  const activeRow =
    rows.find((row) => row.id === selectedId) ?? validRows[0] ?? rows[0] ?? null;

  function updateSetting<K extends keyof BatchSettings>(key: K, value: BatchSettings[K]) {
    setSettings((current) => ({ ...current, [key]: value }));
  }

  useEffect(() => {
    let cancelled = false;

    async function syncPreview() {
      if (!activeRow) {
        setPreviewText("");
        return;
      }

      if (!templateBase64) {
        setPreviewText(buildPreviewText(settings, activeRow));
        return;
      }

      try {
        const rendered = await renderDocxTemplatePreview(
          base64ToUint8Array(templateBase64),
          settings,
          activeRow,
        );

        if (!cancelled) {
          setTemplateError("");
          setPreviewText(rendered || buildPreviewText(settings, activeRow));
        }
      } catch (error) {
        if (!cancelled) {
          setTemplateError(
            error instanceof Error
              ? error.message
              : "Template DOCX tidak bisa dipreview.",
          );
          setPreviewText(buildPreviewText(settings, activeRow));
        }
      }
    }

    void syncPreview();

    return () => {
      cancelled = true;
    };
  }, [activeRow, settings, templateBase64]);

  async function handleTemplateChange(file: File | null) {
    setTemplateError("");

    if (!file) {
      setTemplateName("");
      setTemplateBase64("");
      return;
    }

    if (!file.name.toLowerCase().endsWith(".docx")) {
      setTemplateName("");
      setTemplateBase64("");
      setTemplateError("Template harus berupa file DOCX.");
      return;
    }

    try {
      const buffer = await file.arrayBuffer();
      setTemplateName(file.name);
      setTemplateBase64(arrayBufferToBase64(buffer));
    } catch (error) {
      setTemplateName("");
      setTemplateBase64("");
      setTemplateError(
        error instanceof Error ? error.message : "Template DOCX gagal dibaca.",
      );
    }
  }

  async function handlePreview(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError("");

    const settingErrors = validateBatchSettings(settings);
    if (settingErrors.length > 0) {
      setRows([]);
      setSelectedId("");
      setFormError(settingErrors.join(" "));
      return;
    }

    if (!selectedFile) {
      setRows([]);
      setSelectedId("");
      setFormError("Silakan pilih file Excel `.xlsx` terlebih dahulu.");
      return;
    }

    setIsPreviewing(true);

    try {
      const buffer = await selectedFile.arrayBuffer();
      const workbook = XLSX.read(buffer, {
        type: "array",
        cellDates: true,
      });
      const result = parseWorkbook(workbook);

      setSheetName(result.sheetName);
      setSourceFilename(selectedFile.name);
      setRows(result.rows);
      setSelectedId(result.rows[0]?.id ?? "");
      setFormError(
        result.rows.length === 0
          ? "Tidak ada data siswa yang bisa diproses dari sheet terpilih."
          : "",
      );
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "File Excel gagal diproses.";
      setRows([]);
      setSelectedId("");
      setFormError(message);
    } finally {
      setIsPreviewing(false);
    }
  }

  async function handleDownloadAll() {
    setFormError("");

    const settingErrors = validateBatchSettings(settings);
    if (settingErrors.length > 0) {
      setFormError(settingErrors.join(" "));
      return;
    }

    if (validRows.length === 0) {
      setFormError("Tidak ada baris valid yang bisa diunduh.");
      return;
    }

    setIsExporting(true);

    try {
      const response = await fetch("/api/export", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          settings,
          rows: validRows,
          template: templateBase64
            ? {
                name: templateName || "template.docx",
                contentBase64: templateBase64,
              }
            : null,
        }),
      });

      if (!response.ok) {
        const payload = (await response.json().catch(() => null)) as { error?: string } | null;
        throw new Error(payload?.error ?? "Gagal membuat dokumen.");
      }

      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = `${sanitizeFilename(sourceFilename.replace(/\.xlsx$/i, "")) || "nisn"}-dokumen.zip`;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(url);
    } catch (error) {
      setFormError(error instanceof Error ? error.message : "Dokumen gagal diunduh.");
    } finally {
      setIsExporting(false);
    }
  }

  return (
    <div className="toolStack">
      <section className="overviewGrid">
        <div className="overviewCard">
          <span>Baris valid</span>
          <strong>{validRows.length}</strong>
        </div>
        <div className="overviewCard">
          <span>Sheet aktif</span>
          <strong>{sheetName || "-"}</strong>
        </div>
        <div className="overviewCard">
          <span>Output</span>
          <strong>DOCX + ZIP</strong>
        </div>
        <div className="overviewCard">
          <span>Template</span>
          <strong>{templateName || "Default"}</strong>
        </div>
      </section>

      <section className="workspaceGrid">
        <form className="panel formPanel" onSubmit={handlePreview}>
          <div className="panelHeader">
            <div>
              <h3 className="panelTitle">Setup</h3>
            </div>
            <span className="badge">Excel</span>
          </div>

          <FileUploadSurface
            accept=".xlsx"
            buttonLabel={selectedFile ? "Replace Excel file" : "Select Excel file"}
            description="Upload your source Excel sheet, then preview the generated Word documents."
            label="Excel"
            onFilesSelected={(files) => setSelectedFile(files[0] ?? null)}
            selectedText={selectedFile?.name}
            title="Choose Excel source"
          />

          <FileUploadSurface
            accept=".docx"
            buttonLabel={templateName ? "Replace DOCX template" : "Select DOCX template"}
            description="Optional. Use a DOCX example document so the generated files follow the same structure."
            label="Template DOCX"
            onFilesSelected={(files) => {
              void handleTemplateChange(files[0] ?? null);
            }}
            selectedText={templateName || undefined}
            title="Choose Word template"
          />

          <div className="templateGuide">
            <strong>Placeholder template</strong>
            <div className="tokenWrap">
              {TEMPLATE_PLACEHOLDERS.map((item) => (
                <code className="tokenPill" key={item.key}>
                  {`{{${item.key}}}`}
                </code>
              ))}
            </div>
          </div>

          <div className="fieldGrid">
            <label className="field">
              <span>Nama PKBM</span>
              <input
                type="text"
                value={settings.namaPkbm}
                onChange={(event) => updateSetting("namaPkbm", event.target.value)}
                placeholder="Contoh: PKBM Maju Bersama"
              />
            </label>

            <label className="field">
              <span>NPSN</span>
              <input
                type="text"
                value={settings.npsn}
                onChange={(event) => updateSetting("npsn", event.target.value)}
                placeholder="Masukkan NPSN"
              />
            </label>
          </div>

          <label className="field">
            <span>Sejak</span>
            <input
              type="text"
              value={settings.sejak}
              onChange={(event) => updateSetting("sejak", event.target.value)}
              placeholder="Contoh: tahun pelajaran 2024/2025"
            />
          </label>

          <div className="actions">
            <button className="primaryButton" disabled={isPreviewing} type="submit">
              {isPreviewing ? "Memproses preview..." : "Preview"}
            </button>
            <button
              className="secondaryButton"
              disabled={isExporting || validRows.length === 0}
              onClick={handleDownloadAll}
              type="button"
            >
              {isExporting ? "Membuat ZIP..." : "Download Semua"}
            </button>
          </div>

          {formError ? <p className="message error">{formError}</p> : null}
          {templateError ? <p className="message error">{templateError}</p> : null}

          <div className="tips">
            <p>Header: Nama, JK, Tempat Lahir, Tanggal Lahir, NIK, Data Ibu, paket.</p>
            <p>Sheet utama: `DATA TIDAK ADA NISN`.</p>
            <p>Template DOCX bisa pakai placeholder atau contoh surat jadi seperti format titik-titik.</p>
          </div>
        </form>

        <section className="panel previewPanel">
          <div className="panelHeader">
            <div>
              <h3 className="panelTitle">Preview</h3>
            </div>
            {sheetName ? <span className="badge">Sheet: {sheetName}</span> : null}
          </div>

          <div className="summaryGrid">
            <SummaryCard label="File sumber" value={sourceFilename || "-"} />
            <SummaryCard label="Baris valid" value={validRows.length} />
            <SummaryCard label="Baris error" value={invalidRows.length} />
          </div>

          {rows.length === 0 ? (
            <div className="emptyState">
              <h3>No preview</h3>
              <p>Upload file lalu jalankan preview.</p>
            </div>
          ) : (
            <div className="previewLayout">
              <div className="studentList">
                {rows.map((row, index) => (
                  <button
                    className={`studentItem ${row.id === activeRow?.id ? "active" : ""}`}
                    key={row.id}
                    onClick={() => setSelectedId(row.id)}
                    type="button"
                  >
                    <div>
                      <strong>{row.nama || `Baris ${index + 2}`}</strong>
                      <span>{row.errors.length === 0 ? row.paket : "Perlu dicek"}</span>
                    </div>
                    <small className={row.errors.length === 0 ? "ok" : "bad"}>
                      {row.errors.length === 0 ? "Valid" : `${row.errors.length} error`}
                    </small>
                  </button>
                ))}
              </div>

              <div className="previewContent">
                {activeRow ? (
                  <>
                    <div className="previewMeta">
                      <div>
                        <h3 className="panelTitle">{activeRow.nama}</h3>
                      </div>
                      <span className={`statusPill ${activeRow.errors.length === 0 ? "ok" : "bad"}`}>
                        {activeRow.errors.length === 0 ? "Siap diekspor" : "Butuh perbaikan"}
                      </span>
                    </div>

                    {activeRow.errors.length > 0 ? (
                      <div className="message error soft">
                        {activeRow.errors.map((error) => (
                          <p key={error}>{error}</p>
                        ))}
                      </div>
                    ) : null}

                    <pre className="previewText">{previewText}</pre>
                  </>
                ) : null}
              </div>
            </div>
          )}
        </section>
      </section>
    </div>
  );
}
