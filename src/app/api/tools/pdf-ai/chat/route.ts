import { NextResponse } from "next/server";
import { normalizeUploadFiles } from "@/lib/server/document-tools";
import { streamDocumentQuestionWithMiniMax } from "@/lib/server/pdf-intelligence";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    const formData = await request.formData();
    const files = normalizeUploadFiles(formData.getAll("files"));
    const question = `${formData.get("question") ?? ""}`.trim();
    const answerLanguage = `${formData.get("answerLanguage") ?? "Bahasa Indonesia"}`.trim();
    const historyRaw = `${formData.get("history") ?? "[]"}`;

    if (files.length !== 1) {
      return NextResponse.json({ error: "Pilih tepat satu dokumen untuk chat." }, { status: 400 });
    }

    if (!question) {
      return NextResponse.json({ error: "Pertanyaan belum diisi." }, { status: 400 });
    }

    const history = JSON.parse(historyRaw) as Array<{ role: "assistant" | "user"; text: string }>;
    const file = files[0];
    const prepared = await streamDocumentQuestionWithMiniMax({
      answerLanguage,
      buffer: Buffer.from(await file.arrayBuffer()),
      filename: file.name,
      history,
      question,
    });

    const encoder = new TextEncoder();

    return new Response(
      new ReadableStream({
        async start(controller) {
          const push = (payload: Record<string, unknown>) => {
            controller.enqueue(encoder.encode(`${JSON.stringify(payload)}\n`));
          };

          try {
            for await (const delta of prepared.stream) {
              push({ delta, type: "delta" });
            }

            push({ citations: prepared.citations, type: "done" });
            controller.close();
          } catch (error) {
            push({
              error:
                error instanceof Error ? error.message : "Chat dokumen gagal diproses.",
              type: "error",
            });
            controller.close();
          }
        },
      }),
      {
        headers: {
          "Cache-Control": "no-cache, no-transform",
          "Content-Type": "application/x-ndjson; charset=utf-8",
        },
        status: 200,
      },
    );
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Chat dokumen gagal diproses." },
      { status: 500 },
    );
  }
}
