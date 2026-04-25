import { PdfPagesTool } from "@/components/pdf-pages-tool";
import { ToolboxShell } from "@/components/toolbox-shell";

export default function RemovePagesPage() {
  return (
    <ToolboxShell>
      <PdfPagesTool
        action="remove"
        actionLabel="Remove pages"
        processingDescription="Sedang menghapus halaman yang kamu pilih dari PDF."
        processingTitle="Removing pages"
        resultDescription="PDF baru sudah siap tanpa halaman yang tadi dipilih."
      />
    </ToolboxShell>
  );
}
