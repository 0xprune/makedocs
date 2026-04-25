import { ServerFileTool } from "@/components/server-file-tool";
import { ToolboxShell } from "@/components/toolbox-shell";

export default function OcrPdfPage() {
  return (
    <ToolboxShell>
      <ServerFileTool
        accept=".pdf"
        action="ocr"
        actionLabel="OCR PDF"
        buttonLabel="Select PDF"
        downloadLabel="Download PDF"
        emptyDescription="Pilih PDF scan untuk dibuat lebih searchable."
        emptyTitle="No PDF selected"
        fallbackFilename="ocr-pdf.pdf"
        multiple
        outputLabel="PDF / ZIP"
        processingDescription="Sedang membaca teks dari scan PDF dengan OCR."
        processingTitle="Running OCR"
        resultDescription="PDF hasil OCR sudah siap diunduh."
        route="/api/tools/pdf-advanced"
        selectedTextLabel="PDF ready"
        uploadDescription="Buat PDF scan lebih searchable menggunakan OCR lokal."
        uploadLabel="PDF"
        uploadTitle="Choose scanned PDF"
      />
    </ToolboxShell>
  );
}
