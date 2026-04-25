import { DashboardHome } from "@/components/dashboard-home";
import { ToolboxShell } from "@/components/toolbox-shell";

export default function Home() {
  return (
    <ToolboxShell
      description="All the document tools you need, in one clean workspace."
      eyebrow="Dashboard"
      spotlight={null}
      title="Every document tool in one place"
    >
      <DashboardHome />
    </ToolboxShell>
  );
}
