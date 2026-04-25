import { PdfPagesTool } from "@/components/pdf-pages-tool";
import { ToolboxShell } from "@/components/toolbox-shell";

export default function SplitPdfPage() {
  return (
    <ToolboxShell>
      <PdfPagesTool
        action="split"
        actionLabel="Split PDF"
        processingDescription="Sedang memecah PDF menjadi file per halaman."
        processingTitle="Splitting PDF"
        resultDescription="Setiap halaman sudah dipisah dan dikumpulkan ke satu ZIP."
      />
    </ToolboxShell>
  );
}
