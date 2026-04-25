import { NextResponse } from "next/server";
import { createZipArchive, normalizeUploadFiles } from "@/lib/server/document-tools";
import { convertOfficeFileToPdf } from "@/lib/server/pdf-workflows";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    const formData = await request.formData();
    const files = normalizeUploadFiles(formData.getAll("files"));

    if (files.length === 0) {
      return NextResponse.json({ error: "Belum ada file yang dipilih." }, { status: 400 });
    }

    const outputs = await Promise.all(
      files.map(async (file) => ({
        name: `${file.name.replace(/\.[^.]+$/, "")}.pdf`,
        buffer: await convertOfficeFileToPdf(Buffer.from(await file.arrayBuffer()), file.name),
      })),
    );

    if (outputs.length === 1) {
      return new NextResponse(new Uint8Array(outputs[0].buffer), {
        headers: {
          "Content-Type": "application/pdf",
          "Content-Disposition": `attachment; filename="${outputs[0].name}"`,
          "Cache-Control": "no-store",
        },
      });
    }

    const archive = await createZipArchive(outputs);
    return new NextResponse(new Uint8Array(archive), {
      headers: {
        "Content-Type": "application/zip",
        "Content-Disposition": 'attachment; filename="office-to-pdf.zip"',
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    return NextResponse.json(
      {
        error: error instanceof Error ? error.message : "Konversi ke PDF gagal diproses.",
      },
      { status: 500 },
    );
  }
}
