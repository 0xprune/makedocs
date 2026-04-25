import path from "node:path";
import { NextResponse } from "next/server";
import {
  mergeDocxBuffers,
  mergePdfBuffers,
  normalizeUploadFiles,
} from "@/lib/server/document-tools";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const formData = await request.formData();
  const files = normalizeUploadFiles(formData.getAll("files"));

  if (files.length < 2) {
    return NextResponse.json(
      { error: "Minimal dua file dibutuhkan untuk merge." },
      { status: 400 },
    );
  }

  const extensions = new Set(files.map((file) => path.extname(file.name).toLowerCase()));
  if (extensions.size !== 1) {
    return NextResponse.json(
      { error: "File harus bertipe sama. Jangan campur PDF dan DOCX." },
      { status: 400 },
    );
  }

  const extension = Array.from(extensions)[0];
  const normalized = await Promise.all(
    files.map(async (file) => ({
      name: file.name,
      buffer: Buffer.from(await file.arrayBuffer()),
    })),
  );

  if (extension === ".pdf") {
    const merged = await mergePdfBuffers(normalized);
    return new NextResponse(new Uint8Array(merged), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": 'attachment; filename="merged-document.pdf"',
        "Cache-Control": "no-store",
      },
    });
  }

  if (extension === ".docx") {
    const merged = await mergeDocxBuffers(normalized);
    return new NextResponse(new Uint8Array(merged), {
      headers: {
        "Content-Type":
          "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        "Content-Disposition": 'attachment; filename="merged-document.docx"',
        "Cache-Control": "no-store",
      },
    });
  }

  return NextResponse.json(
    { error: "Saat ini merge hanya mendukung PDF atau DOCX." },
    { status: 400 },
  );
}
