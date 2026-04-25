import { ToolboxShell } from "@/components/toolbox-shell";
import { ServerFileTool, type ToolField } from "@/components/server-file-tool";

const fields: ToolField[] = [
  {
    defaultValue: "jpg",
    label: "Image format",
    name: "format",
    options: [
      { label: "JPG", value: "jpg" },
      { label: "PNG", value: "png" },
    ],
    type: "select",
  },
];

export default function PdfToJpgPage() {
  return (
    <ToolboxShell>
      <ServerFileTool
        accept=".pdf"
        actionLabel="PDF to JPG"
        buttonLabel="Select PDF"
        downloadLabel="Download images"
        emptyDescription="Ubah setiap halaman PDF menjadi gambar."
        emptyTitle="No PDF selected"
        fallbackFilename="pdf-to-jpg.zip"
        fields={fields}
        multiple
        outputLabel="JPG / PNG"
        processingDescription="Sedang merender halaman PDF menjadi gambar."
        processingTitle="Rendering images"
        resultDescription="Gambar hasil render PDF sudah siap diunduh."
        route="/api/tools/pdf-to-image"
        selectedTextLabel="PDF ready"
        uploadDescription="Konversi halaman PDF menjadi JPG atau PNG."
        uploadLabel="PDF"
        uploadTitle="Choose PDF files"
      />
    </ToolboxShell>
  );
}
