import { PdfEditPreviewTool } from "@/components/pdf-edit-preview-tool";
import type { ToolField } from "@/components/server-file-tool";
import { ToolboxShell } from "@/components/toolbox-shell";

const fields: ToolField[] = [
  {
    defaultValue: "90",
    label: "Rotation",
    name: "degrees",
    options: [
      { label: "90°", value: "90" },
      { label: "180°", value: "180" },
      { label: "270°", value: "270" },
    ],
    type: "select",
  },
];

export default function RotatePdfPage() {
  return (
      <ToolboxShell>
      <PdfEditPreviewTool
        action="rotate"
        actionLabel="Rotate PDF"
        buttonLabel="Pilih PDF"
        fallbackFilename="rotated-pdf.pdf"
        fields={fields}
        previewType="rotate"
        processingDescription="Sedang memutar semua halaman PDF."
        processingTitle="Rotating PDF"
        resultDescription="PDF hasil rotasi sudah siap dicek dan diunduh."
        route="/api/tools/pdf-edit"
        uploadDescription="Putar seluruh halaman PDF 90, 180, atau 270 derajat lalu lihat preview-nya langsung."
        uploadTitle="Pilih PDF untuk rotate"
      />
    </ToolboxShell>
  );
}
