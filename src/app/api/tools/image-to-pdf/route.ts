import { NextResponse } from "next/server";
import { normalizeUploadFiles } from "@/lib/server/document-tools";
import { convertImagesToPdf } from "@/lib/server/pdf-workflows";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    const formData = await request.formData();
    const files = normalizeUploadFiles(formData.getAll("files"));

    if (files.length === 0) {
      return NextResponse.json({ error: "Belum ada gambar yang dipilih." }, { status: 400 });
    }

    const pdf = await convertImagesToPdf(
      await Promise.all(
        files.map(async (file) => ({
          name: file.name,
          buffer: Buffer.from(await file.arrayBuffer()),
        })),
      ),
    );

    return new NextResponse(new Uint8Array(pdf), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": 'attachment; filename="images-to-pdf.pdf"',
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    return NextResponse.json(
      {
        error: error instanceof Error ? error.message : "Gagal membuat PDF dari gambar.",
      },
      { status: 500 },
    );
  }
}
