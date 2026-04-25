import { ServerFileTool } from "@/components/server-file-tool";
import { ToolboxShell } from "@/components/toolbox-shell";

export default function PowerpointToPdfPage() {
  return (
    <ToolboxShell>
      <ServerFileTool
        accept=".ppt,.pptx"
        actionLabel="PowerPoint to PDF"
        buttonLabel="Select PPT files"
        downloadLabel="Download PDF"
        emptyDescription="Pilih satu atau banyak file PowerPoint."
        emptyTitle="No PowerPoint selected"
        fallbackFilename="powerpoint-to-pdf.zip"
        multiple
        outputLabel="PDF / ZIP"
        processingDescription="Sedang mengubah slide PowerPoint menjadi PDF."
        processingTitle="Converting slides"
        resultDescription="Hasil konversi PowerPoint ke PDF sudah siap."
        route="/api/tools/office-to-pdf"
        selectedTextLabel="PowerPoint files ready"
        uploadDescription="Konversi file PPT atau PPTX langsung ke PDF."
        uploadLabel="PowerPoint"
        uploadTitle="Choose PowerPoint files"
      />
    </ToolboxShell>
  );
}
