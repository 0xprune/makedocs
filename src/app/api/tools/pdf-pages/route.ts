import { NextResponse } from "next/server";
import { createZipArchive, normalizeUploadFiles } from "@/lib/server/document-tools";
import {
  extractPdfPages,
  organizePdfPages,
  removePdfPages,
  splitPdfPages,
} from "@/lib/server/pdf-workflows";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    const formData = await request.formData();
    const action = `${formData.get("action") ?? ""}`;
    const pages = `${formData.get("pages") ?? ""}`;
    const files = normalizeUploadFiles(formData.getAll("files"));

    if (files.length !== 1) {
      return NextResponse.json({ error: "Pilih tepat satu file PDF." }, { status: 400 });
    }

    const file = files[0];
    const buffer = Buffer.from(await file.arrayBuffer());

    if (action === "split") {
      const outputs = await splitPdfPages(buffer, file.name);
      const archive = await createZipArchive(outputs);
      return new NextResponse(new Uint8Array(archive), {
        headers: {
          "Content-Type": "application/zip",
          "Content-Disposition": 'attachment; filename="split-pdf.zip"',
          "Cache-Control": "no-store",
        },
      });
    }

    const output =
      action === "extract"
        ? await extractPdfPages(buffer, file.name, pages)
        : action === "remove"
          ? await removePdfPages(buffer, file.name, pages)
          : action === "organize"
            ? await organizePdfPages(buffer, file.name, pages)
            : null;

    if (!output) {
      return NextResponse.json({ error: "Aksi halaman PDF tidak dikenali." }, { status: 400 });
    }

    return new NextResponse(new Uint8Array(output.buffer), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${output.name}"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    return NextResponse.json(
      {
        error: error instanceof Error ? error.message : "Proses halaman PDF gagal.",
      },
      { status: 500 },
    );
  }
}
