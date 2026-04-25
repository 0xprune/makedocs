import path from "node:path";
import { NextResponse } from "next/server";
import { sanitizeFilename } from "@/lib/nisn";
import {
  compressImageBuffer,
  compressOfficeBuffer,
  compressPdfBuffer,
  createZipArchive,
  normalizeUploadFiles,
  resolvePreset,
} from "@/lib/server/document-tools";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const formData = await request.formData();
  const files = normalizeUploadFiles(formData.getAll("files"));

  if (files.length === 0) {
    return NextResponse.json({ error: "File belum dipilih." }, { status: 400 });
  }

  const preset = resolvePreset(formData.get("preset"));
  const outputs: Array<{ name: string; buffer: Buffer }> = [];
  const notes: string[] = [];

  for (const file of files) {
    const extension = path.extname(file.name).toLowerCase();
    const buffer = Buffer.from(await file.arrayBuffer());
    let compressed: Uint8Array = buffer;

    if (extension === ".pdf") {
      compressed = await compressPdfBuffer(buffer, file.name, preset);
    } else if ([".jpg", ".jpeg", ".png", ".webp"].includes(extension)) {
      compressed = await compressImageBuffer(buffer, extension, preset);
    } else if ([".docx", ".xlsx", ".pptx"].includes(extension)) {
      compressed = await compressOfficeBuffer(buffer, preset);
    } else {
      notes.push(`- ${file.name}: tipe file belum didukung, dikirim apa adanya.`);
    }

    outputs.push({
      name: `${sanitizeFilename(path.parse(file.name).name)}${extension}`,
      buffer: Buffer.from(compressed),
    });
  }

  const report =
    notes.length > 0
      ? [
          "Laporan kompresi",
          "",
          ...notes,
        ].join("\n")
      : "Semua file berhasil diproses.";

  if (outputs.length === 1) {
    const [file] = outputs;
    const extension = path.extname(file.name).toLowerCase();
    const contentTypes: Record<string, string> = {
      ".pdf": "application/pdf",
      ".jpg": "image/jpeg",
      ".jpeg": "image/jpeg",
      ".png": "image/png",
      ".webp": "image/webp",
      ".docx":
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      ".xlsx":
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      ".pptx":
        "application/vnd.openxmlformats-officedocument.presentationml.presentation",
    };

    return new NextResponse(new Uint8Array(file.buffer), {
      headers: {
        "Content-Type": contentTypes[extension] ?? "application/octet-stream",
        "Content-Disposition": `attachment; filename="${file.name}"`,
        "Cache-Control": "no-store",
        "X-Compression-Note": report,
      },
    });
  }

  const archive = await createZipArchive(outputs, [
    { name: "laporan-kompresi.txt", content: report },
  ]);

  return new NextResponse(new Uint8Array(archive), {
    headers: {
      "Content-Type": "application/zip",
      "Content-Disposition": 'attachment; filename="compressed-files.zip"',
      "Cache-Control": "no-store",
    },
  });
}
