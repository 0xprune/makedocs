import { NextResponse } from "next/server";
import sharp from "sharp";
import { normalizeUploadFiles } from "@/lib/server/document-tools";
import { convertPdfToImages } from "@/lib/server/pdf-workflows";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    const formData = await request.formData();
    const files = normalizeUploadFiles(formData.getAll("files"));
    const pageNumber = Number.parseInt(`${formData.get("pageNumber") ?? ""}`, 10);

    if (files.length !== 1) {
      return NextResponse.json({ error: "Pilih tepat satu file PDF." }, { status: 400 });
    }

    const file = files[0];
    const pages = await convertPdfToImages(
      Buffer.from(await file.arrayBuffer()),
      file.name,
      "jpg",
      Number.isFinite(pageNumber) && pageNumber > 0 ? { pageNumber } : undefined,
    );

    return NextResponse.json(
      {
        filename: file.name,
        pageCount: pages.length,
        pages: await Promise.all(
          pages.map(async (page, index) => {
            const metadata = await sharp(page.buffer).metadata();
            return {
              imageBase64: page.buffer.toString("base64"),
              imageHeight: metadata.height ?? 1,
              imageWidth: metadata.width ?? 1,
              pageNumber: page.pageNumber ?? index + 1,
            };
          }),
        ),
      },
      { status: 200 },
    );
  } catch (error) {
    return NextResponse.json(
      {
        error: error instanceof Error ? error.message : "Preview halaman PDF gagal diproses.",
      },
      { status: 500 },
    );
  }
}
