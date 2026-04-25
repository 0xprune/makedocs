import {
  AlignmentType,
  Document,
  Packer,
  Paragraph,
  TextRun,
} from "docx";
import JSZip from "jszip";
import { NextResponse } from "next/server";
import {
  applyDocxTemplate,
  sanitizeFilename,
  validateBatchSettings,
  type BatchSettings,
  type StudentRow,
  type TemplateUpload,
} from "@/lib/nisn";

export const runtime = "nodejs";

type ExportPayload = {
  settings?: BatchSettings;
  rows?: StudentRow[];
  template?: TemplateUpload | null;
};

function buildDocument(settings: BatchSettings, row: StudentRow) {
  const lines = [
    ["Nama PKBM", settings.namaPkbm],
    ["NPSN", settings.npsn],
    ["Nama Siswa", row.nama],
    ["NISN", "-belum terbit"],
    ["NIK", row.nik],
    ["Jenis Kelamin", row.jenisKelamin],
    ["Nama Ibu Kandung", row.namaIbu],
    ["Tempat Lahir", row.tempatLahir],
    ["Tanggal Lahir", row.tanggalLahirLabel],
  ];

  return new Document({
    sections: [
      {
        properties: {},
        children: [
          new Paragraph({
            alignment: AlignmentType.CENTER,
            spacing: { after: 260 },
            children: [
              new TextRun({
                text: "PERMOHONAN PENERBITAN NISN (Tingkat Lanjut)",
                bold: true,
                size: 28,
              }),
            ],
          }),
          ...lines.map(
            ([label, value]) =>
              new Paragraph({
                spacing: { after: 120 },
                children: [
                  new TextRun({ text: `${label} : `, bold: true }),
                  new TextRun({ text: value }),
                ],
              }),
          ),
          new Paragraph({ spacing: { after: 120 }, children: [] }),
          new Paragraph({
            spacing: { after: 120 },
            children: [
              new TextRun({ text: "Status : ", bold: true }),
              new TextRun({ text: "AKTIF" }),
            ],
          }),
          new Paragraph({
            spacing: { after: 120 },
            children: [
              new TextRun({ text: "KETERANGAN MASALAH: ", bold: true }),
              new TextRun({
                text: `NISN belum ada/terbit sejak ${settings.sejak} PAKET ${row.paket}`,
              }),
            ],
          }),
        ],
      },
    ],
  });
}

function isStudentRow(value: unknown): value is StudentRow {
  if (!value || typeof value !== "object") {
    return false;
  }

  const row = value as StudentRow;
  return (
    typeof row.id === "string" &&
    typeof row.nama === "string" &&
    typeof row.jenisKelamin === "string" &&
    typeof row.tempatLahir === "string" &&
    typeof row.tanggalLahirLabel === "string" &&
    typeof row.nik === "string" &&
    typeof row.namaIbu === "string" &&
    typeof row.paket === "string" &&
    Array.isArray(row.errors)
  );
}

function badRequest(message: string) {
  return NextResponse.json({ error: message }, { status: 400 });
}

export async function POST(request: Request) {
  const payload = (await request.json().catch(() => null)) as ExportPayload | null;

  if (!payload?.settings || !payload.rows) {
    return badRequest("Payload ekspor tidak lengkap.");
  }

  const settingErrors = validateBatchSettings(payload.settings);
  if (settingErrors.length > 0) {
    return badRequest(settingErrors.join(" "));
  }

  if (!Array.isArray(payload.rows) || payload.rows.length === 0) {
    return badRequest("Tidak ada data siswa valid untuk diekspor.");
  }

  const invalidPayload = payload.rows.some((row) => !isStudentRow(row) || row.errors.length > 0);
  if (invalidPayload) {
    return badRequest("Data siswa tidak valid. Lakukan preview ulang sebelum mengunduh.");
  }

  let templateBuffer: Buffer | null = null;
  if (payload.template) {
    if (
      typeof payload.template.name !== "string" ||
      typeof payload.template.contentBase64 !== "string" ||
      !payload.template.contentBase64
    ) {
      return badRequest("Template DOCX tidak valid.");
    }

    templateBuffer = Buffer.from(payload.template.contentBase64, "base64");
  }

  const zip = new JSZip();

  try {
    await Promise.all(
      payload.rows.map(async (row) => {
        const buffer = templateBuffer
          ? await applyDocxTemplate(templateBuffer, payload.settings as BatchSettings, row)
          : await Packer.toBuffer(buildDocument(payload.settings as BatchSettings, row));
        zip.file(`${sanitizeFilename(row.nama)}.docx`, buffer);
      }),
    );
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Template DOCX gagal diproses.";
    return badRequest(message);
  }

  const archive = await zip.generateAsync({ type: "nodebuffer" });
  const body = new Uint8Array(archive);

  return new NextResponse(body, {
    status: 200,
    headers: {
      "Content-Type": "application/zip",
      "Content-Disposition": 'attachment; filename="dokumen-nisn.zip"',
      "Cache-Control": "no-store",
    },
  });
}
