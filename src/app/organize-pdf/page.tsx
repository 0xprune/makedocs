import { PdfPagesTool } from "@/components/pdf-pages-tool";
import { ToolboxShell } from "@/components/toolbox-shell";

export default function OrganizePdfPage() {
  return (
    <ToolboxShell>
      <PdfPagesTool
        action="organize"
        actionLabel="Organize PDF"
        processingDescription="Sedang menyusun ulang halaman PDF sesuai urutan visual yang kamu atur."
        processingTitle="Organizing PDF"
        resultDescription="Urutan halaman PDF baru sudah selesai dan siap diunduh."
      />
    </ToolboxShell>
  );
}
