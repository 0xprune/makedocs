import { PdfToWordTool } from "@/components/pdf-to-word-tool";
import { ToolboxShell } from "@/components/toolbox-shell";

export default function PdfToWordPage() {
  return (
    <ToolboxShell
      description="Convert PDF to DOCX."
      eyebrow="Convert"
      spotlight={null}
      title="PDF to Word"
    >
      <PdfToWordTool />
    </ToolboxShell>
  );
}
