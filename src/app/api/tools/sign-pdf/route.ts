import { NextResponse } from "next/server";
import { normalizeUploadFiles } from "@/lib/server/document-tools";
import { signPdfVisually } from "@/lib/server/pdf-workflows";

export const runtime = "nodejs";

function decodeDataUrl(value: string) {
  const match = value.match(/^data:(.+?);base64,(.+)$/);
  if (!match) {
    throw new Error("Format gambar tanda tangan tidak valid.");
  }

  return Buffer.from(match[2], "base64");
}

export async function POST(request: Request) {
  try {
    const formData = await request.formData();
    const pdfFiles = normalizeUploadFiles(formData.getAll("pdf"));
    const signatureFiles = normalizeUploadFiles(formData.getAll("signature"));
    const signatureMode = `${formData.get("signatureMode") ?? "draw"}` as "draw" | "image" | "text";
    const signatureText = `${formData.get("signatureText") ?? ""}`.trim();
    const drawDataUrl = `${formData.get("drawDataUrl") ?? ""}`;
    const includeDate = `${formData.get("includeDate") ?? "true"}` !== "false";
    const pageNumber = Number.parseInt(`${formData.get("pageNumber") ?? "1"}`, 10);
    const pageScope = `${formData.get("pageScope") ?? "current"}` as "all" | "current" | "custom";
    const pageSelection = `${formData.get("pageSelection") ?? ""}`.trim();
    const anchorX = Number.parseFloat(`${formData.get("anchorX") ?? ""}`);
    const anchorY = Number.parseFloat(`${formData.get("anchorY") ?? ""}`);
    const signatureScale = Number.parseFloat(`${formData.get("signatureScale") ?? "1"}`);
    const signatureOpacity = Number.parseFloat(`${formData.get("signatureOpacity") ?? "1"}`);
    const signatureRotation = Number.parseFloat(`${formData.get("signatureRotation") ?? "0"}`);
    const position = `${formData.get("position") ?? "bottom-right"}` as
      | "bottom-right"
      | "bottom-left"
      | "top-right"
      | "top-left";

    if (pdfFiles.length !== 1) {
      return NextResponse.json(
        { error: "Pilih tepat satu file PDF." },
        { status: 400 },
      );
    }

    const signature =
      signatureMode === "image"
        ? signatureFiles.length === 1
          ? {
              buffer: Buffer.from(await signatureFiles[0].arrayBuffer()),
              kind: "image" as const,
            }
          : null
        : signatureMode === "text"
          ? signatureText
            ? {
                kind: "text" as const,
                text: signatureText,
              }
            : null
          : drawDataUrl
            ? {
                buffer: decodeDataUrl(drawDataUrl),
                kind: "draw" as const,
              }
            : null;

    if (!signature) {
      return NextResponse.json(
        { error: "Tanda tangan belum lengkap untuk mode yang dipilih." },
        { status: 400 },
      );
    }

    const output = await signPdfVisually({
      filename: pdfFiles[0].name,
      includeDate,
      opacity: Number.isFinite(signatureOpacity) ? signatureOpacity : undefined,
      pageNumber,
      pageScope,
      pageSelection,
      pdfBuffer: Buffer.from(await pdfFiles[0].arrayBuffer()),
      placement:
        Number.isFinite(anchorX) && Number.isFinite(anchorY)
          ? {
              x: anchorX,
              y: anchorY,
            }
          : undefined,
      position,
      rotation: Number.isFinite(signatureRotation) ? signatureRotation : undefined,
      scale: Number.isFinite(signatureScale) ? signatureScale : undefined,
      signature,
    });

    return new NextResponse(new Uint8Array(output.buffer), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${output.name}"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Sign PDF gagal diproses." },
      { status: 500 },
    );
  }
}
