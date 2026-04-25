import { ServerFileTool, type ToolField } from "@/components/server-file-tool";
import { ToolboxShell } from "@/components/toolbox-shell";

const fields: ToolField[] = [
  {
    label: "Password",
    name: "password",
    placeholder: "Masukkan password PDF",
    required: true,
    type: "password",
  },
];

export default function ProtectPdfPage() {
  return (
    <ToolboxShell>
      <ServerFileTool
        accept=".pdf"
        action="protect"
        actionLabel="Protect PDF"
        buttonLabel="Select PDF"
        downloadLabel="Download PDF"
        emptyDescription="Pilih PDF lalu beri password."
        emptyTitle="No PDF selected"
        fallbackFilename="protected-pdf.pdf"
        fields={fields}
        multiple
        outputLabel="PDF / ZIP"
        processingDescription="Sedang menambahkan password ke PDF."
        processingTitle="Protecting PDF"
        resultDescription="PDF yang diproteksi sudah siap diunduh."
        route="/api/tools/pdf-security"
        selectedTextLabel="PDF ready"
        uploadDescription="Tambahkan password ke satu atau banyak file PDF."
        uploadLabel="PDF"
        uploadTitle="Choose PDF to protect"
      />
    </ToolboxShell>
  );
}
