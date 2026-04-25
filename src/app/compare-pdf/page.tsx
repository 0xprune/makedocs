import { TextResultTool } from "@/components/text-result-tool";
import { ToolboxShell } from "@/components/toolbox-shell";

export default function ComparePdfPage() {
  return (
    <ToolboxShell>
      <TextResultTool
        accept=".pdf"
        actionLabel="Compare PDF"
        buttonLabel="Pilih 2 PDF"
        chatQuickActions={[
          "Highlight perubahan utama",
          "Apa yang hilang?",
          "Apa yang baru?",
          "Buat ringkasan keputusan",
          "Buat tabel perubahan",
        ]}
        chatPlaceholder="Tanya perubahan penting, bagian yang hilang, atau beda paling menonjol dari dua file ini..."
        chatRoute="/api/tools/compare-pdf/chat"
        chatSuggestions={[
          "Perubahan paling penting apa di antara dua file ini?",
          "Bagian mana yang hanya ada di File B?",
          "Apakah ada isi yang hilang dari File A ke File B?",
        ]}
        emptyDescription="Masukkan dua PDF lalu lihat perbedaannya dengan lebih cepat dan lebih jelas."
        emptyTitle="Belum ada PDF"
        minimumFiles={2}
        processingDescription="AI lagi membandingkan dua PDF dan nyari perubahan yang paling penting."
        processingTitle="Membandingkan PDF"
        exportVariant="compare"
        resultDescription=""
        resultPill="Perbandingan siap dicek"
        route="/api/tools/compare-pdf"
        uploadDescription="Bandingkan dua PDF, lihat perubahan pentingnya, lalu lanjut tanya jawab langsung di halaman yang sama."
        uploadLabel="PDF"
        uploadTitle="Pilih dua file PDF"
      />
    </ToolboxShell>
  );
}
