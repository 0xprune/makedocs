import { NextResponse } from "next/server";
import { createZipArchive, normalizeUploadFiles } from "@/lib/server/document-tools";
import { protectPdfBuffer, unlockPdfBuffer } from "@/lib/server/pdf-workflows";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    const formData = await request.formData();
    const action = `${formData.get("action") ?? ""}`;
    const password = `${formData.get("password") ?? ""}`.trim();
    const files = normalizeUploadFiles(formData.getAll("files"));

    if (!password) {
      return NextResponse.json({ error: "Password wajib diisi." }, { status: 400 });
    }

    if (files.length === 0) {
      return NextResponse.json({ error: "Belum ada PDF yang dipilih." }, { status: 400 });
    }

    const outputs = await Promise.all(
      files.map(async (file) => {
        const buffer = Buffer.from(await file.arrayBuffer());
        if (action === "protect") {
          return protectPdfBuffer(buffer, file.name, password);
        }
        if (action === "unlock") {
          return unlockPdfBuffer(buffer, file.name, password);
        }

        throw new Error("Aksi keamanan PDF tidak dikenali.");
      }),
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
        "Content-Disposition": `attachment; filename="${action || "pdf-security"}-batch.zip"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    return NextResponse.json(
      {
        error: error instanceof Error ? error.message : "Proses keamanan PDF gagal diproses.",
      },
      { status: 500 },
    );
  }
}
