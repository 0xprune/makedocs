import { ServerFileTool } from "@/components/server-file-tool";
import { ToolboxShell } from "@/components/toolbox-shell";

export default function RepairPdfPage() {
  return (
    <ToolboxShell>
      <ServerFileTool
        accept=".pdf"
        action="repair"
        actionLabel="Repair PDF"
        buttonLabel="Select PDF"
        downloadLabel="Download PDF"
        emptyDescription="Pilih PDF yang mau dibersihkan dan direbuild."
        emptyTitle="No PDF selected"
        fallbackFilename="repaired-pdf.pdf"
        multiple
        outputLabel="PDF / ZIP"
        processingDescription="Sedang mencoba memperbaiki struktur PDF."
        processingTitle="Repairing PDF"
        resultDescription="PDF yang berhasil diproses sudah siap diunduh."
        route="/api/tools/pdf-advanced"
        selectedTextLabel="PDF ready"
        uploadDescription="Best effort repair untuk PDF yang bermasalah saat dibuka atau diproses."
        uploadLabel="PDF"
        uploadTitle="Choose PDF to repair"
      />
    </ToolboxShell>
  );
}
