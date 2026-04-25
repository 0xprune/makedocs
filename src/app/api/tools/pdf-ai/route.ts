import { NextResponse } from "next/server";
import { normalizeUploadFiles } from "@/lib/server/document-tools";
import {
  summarizePdfWithMiniMax,
  translatePdfWithMiniMax,
} from "@/lib/server/pdf-intelligence";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    const formData = await request.formData();
    const action = `${formData.get("action") ?? ""}`;
    const targetLanguage = `${formData.get("targetLanguage") ?? "Bahasa Indonesia"}`;
    const files = normalizeUploadFiles(formData.getAll("files"));

    if (files.length !== 1) {
      return NextResponse.json({ error: "Pilih tepat satu file dokumen." }, { status: 400 });
    }

    const file = files[0];
    const buffer = Buffer.from(await file.arrayBuffer());
    const result =
      action === "summarize"
        ? await summarizePdfWithMiniMax({
            buffer,
            filename: file.name,
          })
        : action === "translate"
          ? await translatePdfWithMiniMax({
              buffer,
              filename: file.name,
              targetLanguage,
            })
          : null;

    if (!result) {
      return NextResponse.json({ error: "Aksi AI dokumen tidak dikenali." }, { status: 400 });
    }

    return NextResponse.json(result, { status: 200 });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "AI dokumen gagal diproses." },
      { status: 500 },
    );
  }
}
