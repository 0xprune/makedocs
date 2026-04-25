import { NextResponse } from "next/server";
import { normalizeUploadFiles } from "@/lib/server/document-tools";
import { previewPdfTables } from "@/lib/server/pdf-workflows";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    const formData = await request.formData();
    const files = normalizeUploadFiles(formData.getAll("files"));

    if (files.length !== 1) {
      return NextResponse.json({ error: "Pilih tepat satu file PDF." }, { status: 400 });
    }

    const file = files[0];
    const tables = await previewPdfTables(Buffer.from(await file.arrayBuffer()), file.name);

    return NextResponse.json(
      {
        filename: file.name,
        pages: tables,
      },
      { status: 200 },
    );
  } catch (error) {
    return NextResponse.json(
      {
        error: error instanceof Error ? error.message : "Preview tabel PDF gagal diproses.",
      },
      { status: 500 },
    );
  }
}
