import { TextResultTool } from "@/components/text-result-tool";
import { ToolboxShell } from "@/components/toolbox-shell";

export default function AiSummarizerPage() {
  return (
    <ToolboxShell>
      <TextResultTool
        accept=".pdf,.docx,.txt,.md,.csv"
        action="summarize"
        actionLabel="AI Summarizer"
        chatQuickActions={[
          "Ringkas 5 poin",
          "Ambil tabel penting",
          "Buat action items",
          "Ubah jadi bahasa sederhana",
          "Buat draft surat balasan",
        ]}
        chatPlaceholder="Tanya apa pun soal dokumen ini, poin pentingnya, atau bagian tertentu..."
        chatRoute="/api/tools/pdf-ai/chat"
        chatSuggestions={[
          "Apa poin paling penting dari dokumen ini?",
          "Buatkan action items dari dokumen ini.",
          "Adakah angka, tanggal, atau deadline penting di dokumen ini?",
        ]}
        buttonLabel="Pilih dokumen"
        emptyDescription="Masukkan satu dokumen, lalu biarkan AI bikin versi singkatnya buat kamu."
        emptyTitle="Belum ada dokumen"
        processingDescription="AI lagi baca isi dokumen dan nyusun ringkasannya."
        processingTitle="Membuat ringkasan"
        exportVariant="summary"
        resultDescription=""
        resultPill="Ringkasan siap dibaca"
        route="/api/tools/pdf-ai"
        uploadDescription="Ubah PDF, DOCX, TXT, atau Markdown jadi versi yang lebih ringkas, lebih cepat dibaca, dan lebih gampang dipahami."
        uploadLabel="Dokumen"
        uploadTitle="Pilih dokumen untuk diringkas"
      />
    </ToolboxShell>
  );
}
