import { ServerFileTool } from "@/components/server-file-tool";
import { ToolboxShell } from "@/components/toolbox-shell";

export default function ScanToPdfPage() {
  return (
    <ToolboxShell>
      <ServerFileTool
        accept=".jpg,.jpeg,.png,.webp"
        actionLabel="Scan to PDF"
        buttonLabel="Select scans"
        downloadLabel="Download PDF"
        emptyDescription="Masukkan foto hasil scan untuk dijadikan PDF."
        emptyTitle="No scan selected"
        fallbackFilename="scan-to-pdf.pdf"
        multiple
        outputLabel="PDF"
        processingDescription="Sedang menyusun halaman hasil scan ke dalam PDF."
        processingTitle="Building scan PDF"
        resultDescription="PDF dari gambar scan sudah siap diunduh."
        route="/api/tools/image-to-pdf"
        selectedTextLabel="scans ready"
        uploadDescription="Cocok untuk foto dokumen dari HP yang ingin langsung dijadikan PDF."
        uploadLabel="Scan images"
        uploadTitle="Choose scan images"
      />
    </ToolboxShell>
  );
}
