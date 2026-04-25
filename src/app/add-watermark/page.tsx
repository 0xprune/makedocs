import { PdfEditPreviewTool } from "@/components/pdf-edit-preview-tool";
import type { ToolField } from "@/components/server-file-tool";
import { ToolboxShell } from "@/components/toolbox-shell";

const fields: ToolField[] = [
  {
    label: "Teks watermark",
    name: "text",
    placeholder: "CONFIDENTIAL",
    required: true,
    type: "text",
  },
  {
    defaultValue: "center",
    label: "Posisi",
    name: "position",
    options: [
      { label: "Tengah", value: "center" },
      { label: "Kiri atas", value: "top-left" },
      { label: "Tengah atas", value: "top-center" },
      { label: "Kanan atas", value: "top-right" },
      { label: "Kiri bawah", value: "bottom-left" },
      { label: "Tengah bawah", value: "bottom-center" },
      { label: "Kanan bawah", value: "bottom-right" },
    ],
    type: "select",
  },
  {
    defaultValue: "-32",
    label: "Sudut",
    name: "angle",
    options: [
      { label: "Diagonal kiri", value: "-32" },
      { label: "Diagonal kanan", value: "32" },
      { label: "Datar", value: "0" },
    ],
    type: "select",
  },
  {
    defaultValue: "standard",
    label: "Ukuran",
    name: "size",
    options: [
      { label: "Kecil", value: "small" },
      { label: "Sedang", value: "standard" },
      { label: "Besar", value: "large" },
    ],
    type: "select",
  },
  {
    defaultValue: "18",
    helper: "Semakin besar, watermark makin terlihat.",
    label: "Opacity",
    max: 80,
    min: 8,
    name: "opacity",
    step: 1,
    type: "number",
  },
  {
    defaultValue: "red",
    label: "Warna",
    name: "color",
    options: [
      { label: "Merah", value: "red" },
      { label: "Abu-abu", value: "gray" },
      { label: "Hitam", value: "black" },
      { label: "Biru", value: "blue" },
    ],
    type: "select",
  },
];

export default function AddWatermarkPage() {
  return (
      <ToolboxShell>
      <PdfEditPreviewTool
        action="watermark"
        actionLabel="Watermark PDF"
        buttonLabel="Pilih PDF"
        fallbackFilename="watermarked-pdf.pdf"
        fields={fields}
        previewType="watermark"
        processingDescription="Lagi nempelin watermark ke seluruh halaman PDF."
        processingTitle="Menambahkan watermark"
        resultDescription="PDF dengan watermark baru sudah siap dicek."
        route="/api/tools/pdf-edit"
        uploadDescription="Atur teks, posisi, sudut, ukuran, opacity, dan warna watermark sebelum hasilnya diunduh."
        uploadTitle="Pilih PDF untuk watermark"
      />
    </ToolboxShell>
  );
}
