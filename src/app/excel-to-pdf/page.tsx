import { ServerFileTool } from "@/components/server-file-tool";
import { ToolboxShell } from "@/components/toolbox-shell";

export default function ExcelToPdfPage() {
  return (
    <ToolboxShell>
      <ServerFileTool
        accept=".xls,.xlsx"
        actionLabel="Excel to PDF"
        buttonLabel="Select Excel files"
        downloadLabel="Download PDF"
        emptyDescription="Pilih spreadsheet Excel yang mau diubah jadi PDF."
        emptyTitle="No spreadsheet selected"
        fallbackFilename="excel-to-pdf.zip"
        multiple
        outputLabel="PDF / ZIP"
        processingDescription="Sedang mengubah sheet Excel menjadi PDF."
        processingTitle="Converting spreadsheet"
        resultDescription="PDF dari file Excel sudah siap diunduh."
        route="/api/tools/office-to-pdf"
        selectedTextLabel="Excel files ready"
        uploadDescription="Konversi XLS atau XLSX ke PDF menggunakan engine lokal."
        uploadLabel="Excel"
        uploadTitle="Choose spreadsheet files"
      />
    </ToolboxShell>
  );
}
