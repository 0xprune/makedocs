import { NextResponse } from "next/server";
import { renderTextArtifactPdfBuffer } from "@/lib/server/pdf-intelligence";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      filename?: string;
      text?: string;
      title?: string;
      variant?: "summary" | "translation" | "compare";
    };

    const filename = `${body.filename ?? ""}`.trim() || "document-output.pdf";
    const title = `${body.title ?? ""}`.trim() || "LENIEKY Document";
    const text = `${body.text ?? ""}`.trim();

    if (!text) {
      return NextResponse.json({ error: "Isi dokumen belum tersedia." }, { status: 400 });
    }

    const pdfBuffer = await renderTextArtifactPdfBuffer({
      filename,
      text,
      title,
      variant: body.variant ?? "summary",
    });

    return new NextResponse(new Uint8Array(pdfBuffer), {
      headers: {
        "Content-Disposition": `attachment; filename="${filename}"`,
        "Content-Type": "application/pdf",
      },
      status: 200,
    });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Export PDF gagal diproses." },
      { status: 500 },
    );
  }
}
