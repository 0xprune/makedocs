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

export default function UnlockPdfPage() {
  return (
    <ToolboxShell>
      <ServerFileTool
        accept=".pdf"
        action="unlock"
        actionLabel="Unlock PDF"
        buttonLabel="Select PDF"
        downloadLabel="Download PDF"
        emptyDescription="Pilih PDF terkunci lalu buka dengan password."
        emptyTitle="No PDF selected"
        fallbackFilename="unlocked-pdf.pdf"
        fields={fields}
        multiple
        outputLabel="PDF / ZIP"
        processingDescription="Sedang membuka proteksi PDF dengan password yang kamu berikan."
        processingTitle="Unlocking PDF"
        resultDescription="PDF yang berhasil dibuka sudah siap diunduh."
        route="/api/tools/pdf-security"
        selectedTextLabel="PDF ready"
        uploadDescription="Gunakan password yang benar untuk menghapus proteksi PDF."
        uploadLabel="PDF"
        uploadTitle="Choose locked PDF"
      />
    </ToolboxShell>
  );
}
