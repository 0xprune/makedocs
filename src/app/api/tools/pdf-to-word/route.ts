import { NextResponse } from "next/server";
import {
  convertPdfToDocx,
  createZipArchive,
  normalizeUploadFiles,
  uploadNameToDocx,
} from "@/lib/server/document-tools";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    const formData = await request.formData();
    const files = normalizeUploadFiles(formData.getAll("files"));

    if (files.length === 0) {
      return NextResponse.json({ error: "File PDF belum dipilih." }, { status: 400 });
    }

    const outputs = await Promise.all(
      files.map(async (file) => {
        const buffer = Buffer.from(await file.arrayBuffer());
        const docx = await convertPdfToDocx(buffer, file.name);
        return {
          name: uploadNameToDocx(file.name),
          buffer: docx,
        };
      }),
    );

    if (outputs.length === 1) {
      return new NextResponse(new Uint8Array(outputs[0].buffer), {
        headers: {
          "Content-Type":
            "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
          "Content-Disposition": `attachment; filename="${outputs[0].name}"`,
          "Cache-Control": "no-store",
        },
      });
    }

    const archive = await createZipArchive(outputs);
    return new NextResponse(new Uint8Array(archive), {
      headers: {
        "Content-Type": "application/zip",
        "Content-Disposition": 'attachment; filename="pdf-to-word.zip"',
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    return NextResponse.json(
      {
        error:
          error instanceof Error ? error.message : "Konversi PDF ke Word gagal diproses.",
      },
      { status: 500 },
    );
  }
}
