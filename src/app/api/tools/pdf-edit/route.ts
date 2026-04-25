import { NextResponse } from "next/server";
import { normalizeUploadFiles } from "@/lib/server/document-tools";
import {
  addPdfPageNumbers,
  addPdfWatermark,
  cropPdfPages,
  redactPdfAreas,
  rotatePdfPages,
} from "@/lib/server/pdf-workflows";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    const formData = await request.formData();
    const action = `${formData.get("action") ?? ""}`;
    const files = normalizeUploadFiles(formData.getAll("files"));

    if (files.length !== 1) {
      return NextResponse.json({ error: "Pilih tepat satu file PDF." }, { status: 400 });
    }

    const file = files[0];
    const buffer = Buffer.from(await file.arrayBuffer());

    const output =
      action === "rotate"
        ? await rotatePdfPages(buffer, file.name, Number.parseInt(`${formData.get("degrees") ?? "90"}`, 10))
        : action === "number"
          ? await addPdfPageNumbers(
              buffer,
              file.name,
              `${formData.get("position") ?? "bottom"}` === "top" ? "top" : "bottom",
              Number.parseInt(`${formData.get("startAt") ?? "1"}`, 10),
            )
          : action === "watermark"
            ? await addPdfWatermark(buffer, file.name, `${formData.get("text") ?? ""}`.trim(), {
                angle: Number.parseInt(`${formData.get("angle") ?? "-32"}`, 10),
                color:
                  `${formData.get("color") ?? "red"}` === "black" ||
                  `${formData.get("color") ?? "red"}` === "blue" ||
                  `${formData.get("color") ?? "red"}` === "gray"
                    ? (`${formData.get("color") ?? "red"}` as "black" | "blue" | "gray")
                    : "red",
                opacity: Math.min(
                  0.9,
                  Math.max(
                    0.08,
                    Number.parseInt(`${formData.get("opacity") ?? "18"}`, 10) / 100,
                  ),
                ),
                position:
                  `${formData.get("position") ?? "center"}` === "top-left" ||
                  `${formData.get("position") ?? "center"}` === "top-center" ||
                  `${formData.get("position") ?? "center"}` === "top-right" ||
                  `${formData.get("position") ?? "center"}` === "bottom-left" ||
                  `${formData.get("position") ?? "center"}` === "bottom-center" ||
                  `${formData.get("position") ?? "center"}` === "bottom-right"
                    ? (`${formData.get("position") ?? "center"}` as
                        | "top-left"
                        | "top-center"
                        | "top-right"
                        | "bottom-left"
                        | "bottom-center"
                        | "bottom-right")
                    : "center",
                scale:
                  `${formData.get("size") ?? "standard"}` === "small"
                    ? 0.048
                    : `${formData.get("size") ?? "standard"}` === "large"
                      ? 0.1
                      : 0.075,
              })
            : action === "crop"
              ? await cropPdfPages(
                  buffer,
                  file.name,
                  Number.parseInt(`${formData.get("marginPercent") ?? "5"}`, 10),
                )
              : action === "redact"
                ? await redactPdfAreas(
                    buffer,
                    file.name,
                    JSON.parse(`${formData.get("redactions") ?? "[]"}`) as Array<{
                      height: number;
                      pageNumber: number;
                      width: number;
                      x: number;
                      y: number;
                    }>,
                  )
              : null;

    if (!output) {
      return NextResponse.json({ error: "Aksi edit PDF tidak dikenali." }, { status: 400 });
    }

    return new NextResponse(new Uint8Array(output.buffer), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${output.name}"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    return NextResponse.json(
      {
        error: error instanceof Error ? error.message : "Edit PDF gagal diproses.",
      },
      { status: 500 },
    );
  }
}
