import { TextResultTool, type TextToolField } from "@/components/text-result-tool";
import { ToolboxShell } from "@/components/toolbox-shell";
import { translationTargetOptions } from "@/lib/translation-targets";

const fields: TextToolField[] = [
  {
    defaultValue: "Bahasa Indonesia",
    label: "Bahasa tujuan",
    name: "targetLanguage",
    options: [...translationTargetOptions],
    type: "select",
  },
];

export default function TranslatePdfPage() {
  return (
    <ToolboxShell>
      <TextResultTool
        accept=".pdf,.docx,.txt,.md,.csv"
        action="translate"
        actionLabel="Translate File"
        answerLanguageFieldName="targetLanguage"
        buttonLabel="Pilih dokumen"
        chatQuickActions={[
          "Rapikan terjemahan",
          "Buat versi formal",
          "Jelaskan istilah sulit",
          "Ringkas hasil terjemahan",
          "Buat catatan penting",
        ]}
        chatPlaceholder="Tanya soal hasil terjemahan, istilah penting, atau bagian yang mau dijelasin lagi..."
        chatRoute="/api/tools/pdf-ai/chat"
        chatSuggestions={[
          "Jelaskan bagian paling penting dari dokumen ini.",
          "Istilah apa saja yang paling penting di dokumen ini?",
          "Buat versi yang lebih singkat dan mudah dipahami.",
        ]}
        emptyDescription="Masukkan satu dokumen lalu terjemahkan ke bahasa yang kamu butuhkan."
        emptyTitle="Belum ada dokumen"
        fields={fields}
        processingDescription="AI lagi baca dokumen dan menerjemahkannya buat kamu."
        processingTitle="Menerjemahkan dokumen"
        exportVariant="translation"
        resultDescription=""
        resultPill="Terjemahan siap dicek"
        route="/api/tools/pdf-ai"
        uploadDescription="Terjemahkan PDF, DOCX, TXT, atau Markdown ke bahasa pilihanmu dengan hasil yang lebih enak dicek langsung."
        uploadLabel="Dokumen"
        uploadTitle="Pilih dokumen untuk diterjemahkan"
      />
    </ToolboxShell>
  );
}
