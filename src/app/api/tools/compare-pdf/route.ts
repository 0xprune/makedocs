import { NextResponse } from "next/server";
import { normalizeUploadFiles } from "@/lib/server/document-tools";
import { comparePdfFiles } from "@/lib/server/pdf-intelligence";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    const formData = await request.formData();
    const files = normalizeUploadFiles(formData.getAll("files"));

    if (files.length !== 2) {
      return NextResponse.json({ error: "Pilih tepat dua file PDF untuk dibandingkan." }, { status: 400 });
    }

    const result = await comparePdfFiles({
      leftBuffer: Buffer.from(await files[0].arrayBuffer()),
      leftFilename: files[0].name,
      rightBuffer: Buffer.from(await files[1].arrayBuffer()),
      rightFilename: files[1].name,
    });

    return NextResponse.json(result, { status: 200 });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Compare PDF gagal diproses." },
      { status: 500 },
    );
  }
}
