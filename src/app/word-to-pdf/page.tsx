import { ToolboxShell } from "@/components/toolbox-shell";
import { WordToPdfTool } from "@/components/word-to-pdf-tool";

export default function WordToPdfPage() {
  return (
    <ToolboxShell
      description="Convert DOCX to PDF."
      eyebrow="Convert"
      spotlight={null}
      title="Word to PDF"
    >
      <WordToPdfTool />
    </ToolboxShell>
  );
}
