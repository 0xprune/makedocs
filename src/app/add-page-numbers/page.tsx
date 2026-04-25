import { PdfEditPreviewTool } from "@/components/pdf-edit-preview-tool";
import type { ToolField } from "@/components/server-file-tool";
import { ToolboxShell } from "@/components/toolbox-shell";

const fields: ToolField[] = [
  {
    defaultValue: "bottom",
    label: "Position",
    name: "position",
    options: [
      { label: "Bottom center", value: "bottom" },
      { label: "Top center", value: "top" },
    ],
    type: "select",
  },
  {
    defaultValue: "1",
    label: "Start at",
    min: 1,
    name: "startAt",
    required: true,
    type: "number",
  },
];

export default function AddPageNumbersPage() {
  return (
      <ToolboxShell>
      <PdfEditPreviewTool
        action="number"
        actionLabel="Add page numbers"
        buttonLabel="Pilih PDF"
        fallbackFilename="numbered-pdf.pdf"
        fields={fields}
        previewType="number"
        processingDescription="Sedang menambahkan nomor halaman ke PDF."
        processingTitle="Adding numbers"
        resultDescription="PDF dengan nomor halaman sudah siap dicek."
        route="/api/tools/pdf-edit"
        uploadDescription="Tambahkan page number di atas atau bawah tiap halaman dan cek preview-nya langsung."
        uploadTitle="Pilih PDF untuk nomor halaman"
      />
    </ToolboxShell>
  );
}
