import { CompressTool } from "@/components/compress-tool";
import { ToolboxShell } from "@/components/toolbox-shell";

export default function CompressFilePage() {
  return (
    <ToolboxShell
      description="Reduce file size."
      eyebrow="Compress"
      spotlight={null}
      title="Compress File"
    >
      <CompressTool />
    </ToolboxShell>
  );
}
