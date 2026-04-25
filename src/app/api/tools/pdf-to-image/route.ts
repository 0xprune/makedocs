import { NextResponse } from "next/server";
import { createZipArchive, normalizeUploadFiles } from "@/lib/server/document-tools";
import { convertPdfToImages } from "@/lib/server/pdf-workflows";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    const formData = await request.formData();
    const files = normalizeUploadFiles(formData.getAll("files"));
    const format = formData.get("format") === "png" ? "png" : "jpg";

    if (files.length === 0) {
      return NextResponse.json({ error: "Belum ada PDF yang dipilih." }, { status: 400 });
    }

    const outputs = (
      await Promise.all(
        files.map(async (file) =>
          convertPdfToImages(Buffer.from(await file.arrayBuffer()), file.name, format),
        ),
      )
    ).flat();

    if (outputs.length === 1) {
      return new NextResponse(new Uint8Array(outputs[0].buffer), {
        headers: {
          "Content-Type": format === "png" ? "image/png" : "image/jpeg",
          "Content-Disposition": `attachment; filename="${outputs[0].name}"`,
          "Cache-Control": "no-store",
        },
      });
    }

    const archive = await createZipArchive(outputs);
    return new NextResponse(new Uint8Array(archive), {
      headers: {
        "Content-Type": "application/zip",
        "Content-Disposition": `attachment; filename="pdf-to-${format}.zip"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    return NextResponse.json(
      {
        error: error instanceof Error ? error.message : "PDF ke gambar gagal diproses.",
      },
      { status: 500 },
    );
  }
}
