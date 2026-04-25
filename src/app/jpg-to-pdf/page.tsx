import { ServerFileTool } from "@/components/server-file-tool";
import { ToolboxShell } from "@/components/toolbox-shell";

export default function JpgToPdfPage() {
  return (
    <ToolboxShell>
      <ServerFileTool
        accept=".jpg,.jpeg,.png,.webp"
        actionLabel="JPG to PDF"
        buttonLabel="Select images"
        downloadLabel="Download PDF"
        emptyDescription="Pilih satu atau banyak gambar untuk digabung jadi PDF."
        emptyTitle="No image selected"
        fallbackFilename="images-to-pdf.pdf"
        multiple
        outputLabel="PDF"
        processingDescription="Sedang menyusun gambar menjadi halaman PDF."
        processingTitle="Creating PDF"
        resultDescription="PDF dari kumpulan gambar sudah siap diunduh."
        route="/api/tools/image-to-pdf"
        selectedTextLabel="images ready"
        uploadDescription="Gabungkan JPG, PNG, atau WebP menjadi satu file PDF."
        uploadLabel="Images"
        uploadTitle="Choose images"
      />
    </ToolboxShell>
  );
}
