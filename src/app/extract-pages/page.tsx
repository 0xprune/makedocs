import { PdfPagesTool } from "@/components/pdf-pages-tool";
import { ToolboxShell } from "@/components/toolbox-shell";

export default function ExtractPagesPage() {
  return (
    <ToolboxShell>
      <PdfPagesTool
        action="extract"
        actionLabel="Extract pages"
        processingDescription="Sedang menyalin halaman yang kamu pilih ke file PDF baru."
        processingTitle="Extracting pages"
        resultDescription="Halaman terpilih sudah dikumpulkan ke PDF baru dengan urutan yang kamu tentukan."
      />
    </ToolboxShell>
  );
}
