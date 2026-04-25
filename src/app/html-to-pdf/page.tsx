import { ServerFileTool } from "@/components/server-file-tool";
import { ToolboxShell } from "@/components/toolbox-shell";

export default function HtmlToPdfPage() {
  return (
    <ToolboxShell>
      <ServerFileTool
        accept=".html,.htm"
        actionLabel="HTML to PDF"
        buttonLabel="Select HTML files"
        downloadLabel="Download PDF"
        emptyDescription="Pilih file HTML lalu ubah jadi PDF."
        emptyTitle="No HTML selected"
        fallbackFilename="html-to-pdf.zip"
        multiple
        outputLabel="PDF / ZIP"
        processingDescription="Sedang merender file HTML menjadi PDF."
        processingTitle="Converting HTML"
        resultDescription="PDF dari file HTML sudah siap diunduh."
        route="/api/tools/office-to-pdf"
        selectedTextLabel="HTML files ready"
        uploadDescription="Cocok untuk export halaman HTML lokal ke PDF."
        uploadLabel="HTML"
        uploadTitle="Choose HTML files"
      />
    </ToolboxShell>
  );
}
