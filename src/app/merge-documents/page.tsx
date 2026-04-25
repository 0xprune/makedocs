import { MergeTool } from "@/components/merge-tool";
import { ToolboxShell } from "@/components/toolbox-shell";

export default function MergeDocumentsPage() {
  return (
    <ToolboxShell
      description="Gabungkan file dalam urutan yang kamu tentukan."
      eyebrow="Merge"
      spotlight={null}
      title="Merge Documents"
    >
      <MergeTool />
    </ToolboxShell>
  );
}
