import { PdfEditPreviewTool } from "@/components/pdf-edit-preview-tool";
import type { ToolField } from "@/components/server-file-tool";
import { ToolboxShell } from "@/components/toolbox-shell";

const fields: ToolField[] = [
  {
    defaultValue: "5",
    helper: "Gunakan angka kecil seperti 3-10 untuk crop ringan.",
    label: "Margin percent",
    max: 20,
    min: 1,
    name: "marginPercent",
    required: true,
    type: "number",
  },
];

export default function CropPdfPage() {
  return (
      <ToolboxShell>
      <PdfEditPreviewTool
        action="crop"
        actionLabel="Crop PDF"
        buttonLabel="Pilih PDF"
        fallbackFilename="cropped-pdf.pdf"
        fields={fields}
        previewType="crop"
        processingDescription="Sedang memangkas area halaman PDF."
        processingTitle="Cropping PDF"
        resultDescription="PDF hasil crop sudah siap dicek dan diunduh."
        route="/api/tools/pdf-edit"
        uploadDescription="Crop PDF secara cepat dengan persentase margin yang sama untuk semua halaman."
        uploadTitle="Pilih PDF untuk crop"
      />
    </ToolboxShell>
  );
}
