import { ServerFileTool } from "@/components/server-file-tool";
import { ToolboxShell } from "@/components/toolbox-shell";

export default function PdfToPdfaPage() {
  return (
    <ToolboxShell>
      <ServerFileTool
        accept=".pdf"
        action="pdfa"
        actionLabel="PDF to PDF/A"
        buttonLabel="Select PDF"
        downloadLabel="Download PDF/A"
        emptyDescription="Pilih PDF yang ingin diubah ke format arsip PDF/A."
        emptyTitle="No PDF selected"
        fallbackFilename="pdf-to-pdfa.pdf"
        multiple
        outputLabel="PDF / ZIP"
        processingDescription="Sedang mengubah PDF ke mode arsip PDF/A."
        processingTitle="Converting to PDF/A"
        resultDescription="Output PDF/A sudah siap diunduh."
        route="/api/tools/pdf-advanced"
        selectedTextLabel="PDF ready"
        uploadDescription="Ubah PDF ke PDF/A untuk kebutuhan arsip atau dokumentasi."
        uploadLabel="PDF"
        uploadTitle="Choose PDF to archive"
      />
    </ToolboxShell>
  );
}
