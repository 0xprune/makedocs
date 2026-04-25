"use client";
/* eslint-disable @next/next/no-img-element */

import { useEffect, useMemo, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { downloadBlob, getErrorMessage } from "@/lib/tool-client";
import { FileUploadSurface } from "@/components/file-upload-surface";
import { RichTextPreview } from "@/components/rich-text-preview";
import { ToolFlow, type FlowPreviewItem, type ToolStage } from "@/components/tool-flow";
import {
  clearDocumentChatMemory,
  readDocumentChatMemory,
  type StoredCitation,
  type StoredChatMessage,
  writeDocumentChatMemory,
} from "@/lib/document-chat-memory";
import { recordRecentJob } from "@/lib/recent-jobs";

export type TextToolField = {
  defaultValue?: string;
  helper?: string;
  label: string;
  name: string;
  options?: Array<{ label: string; value: string }>;
  placeholder?: string;
  required?: boolean;
  type: "text" | "password" | "textarea" | "select";
};

type TextResultToolProps = {
  accept?: string;
  action?: string;
  actionLabel: string;
  answerLanguageFieldName?: string;
  buttonLabel: string;
  chatQuickActions?: string[];
  chatPlaceholder?: string;
  chatRoute?: string;
  chatSuggestions?: string[];
  emptyDescription: string;
  emptyTitle: string;
  fields?: TextToolField[];
  minimumFiles?: number;
  processingDescription: string;
  processingTitle: string;
  exportVariant?: "summary" | "translation" | "compare";
  resultDescription: string;
  resultPill?: string;
  route: string;
  uploadDescription: string;
  uploadLabel: string;
  uploadTitle: string;
};

type TextResultPayload = {
  filename: string;
  text: string;
  title: string;
};

type TextResultState = {
  exportFilename: string;
  title: string;
  text: string;
};

type ChatMessage = {
  citations?: StoredCitation[];
  id: string;
  role: "assistant" | "user";
  text: string;
};

type ActiveCitation = {
  citation: StoredCitation;
  key: string;
};

type SourcePreview = {
  imageHeight: number;
  imageUrl: string;
  imageWidth: number;
  label: string;
};

function getInitialValues(fields: TextToolField[]) {
  return fields.reduce<Record<string, string>>((all, field) => {
    all[field.name] = field.defaultValue ?? "";
    return all;
  }, {});
}

function createMessageId() {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID();
  }

  return `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function createDocumentKey({
  actionLabel,
  answerLanguage,
  files,
  pathname,
}: {
  actionLabel: string;
  answerLanguage?: string;
  files: File[];
  pathname: string;
}) {
  if (files.length === 0) {
    return "";
  }

  const fileKey = files
    .map((file) => `${file.name}:${file.size}:${file.lastModified}`)
    .join("|");

  return [pathname, actionLabel, answerLanguage ?? "", fileKey].join("::");
}

function initialAssistantMessage(text: string): ChatMessage[] {
  return [
    {
      id: createMessageId(),
      role: "assistant",
      text,
    },
  ];
}

function toStoredMessages(messages: ChatMessage[]): StoredChatMessage[] {
  return messages.map((message) => ({
    citations: message.citations,
    id: message.id,
    role: message.role,
    text: message.text,
  }));
}

function fromStoredMessages(messages: StoredChatMessage[]): ChatMessage[] {
  return messages.map((message) => ({
    citations: message.citations,
    id: message.id,
    role: message.role,
    text: message.text,
  }));
}

export function TextResultTool({
  accept,
  action,
  actionLabel,
  answerLanguageFieldName,
  buttonLabel,
  chatQuickActions = [],
  chatPlaceholder = "Ask anything about this document...",
  chatRoute,
  chatSuggestions = [],
  emptyDescription,
  emptyTitle,
  fields = [],
  minimumFiles = 1,
  processingDescription,
  processingTitle,
  exportVariant = "summary",
  resultDescription,
  resultPill,
  route,
  uploadDescription,
  uploadLabel,
  uploadTitle,
}: TextResultToolProps) {
  const pathname = usePathname();
  const [files, setFiles] = useState<File[]>([]);
  const [values, setValues] = useState<Record<string, string>>(() => getInitialValues(fields));
  const [message, setMessage] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [result, setResult] = useState<TextResultState | null>(null);
  const [isExporting, setIsExporting] = useState(false);
  const [chatInput, setChatInput] = useState("");
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [isChatting, setIsChatting] = useState(false);
  const [activeCitation, setActiveCitation] = useState<ActiveCitation | null>(null);
  const [sourcePreview, setSourcePreview] = useState<SourcePreview | null>(null);
  const [sourcePreviewError, setSourcePreviewError] = useState("");
  const [isLoadingSourcePreview, setIsLoadingSourcePreview] = useState(false);
  const chatBottomRef = useRef<HTMLDivElement | null>(null);
  const sourceFocusRef = useRef<HTMLDivElement | null>(null);
  const hasAutoScrolledRef = useRef(false);

  const items: FlowPreviewItem[] = useMemo(
    () =>
      files.map((file, index) => ({
        badge: file.name.split(".").pop()?.toUpperCase() ?? "FILE",
        detail: "Ready for AI workspace",
        id: `${file.name}-${file.size}-${index}`,
        name: file.name,
      })),
    [files],
  );

  const documentKey = useMemo(
    () =>
      createDocumentKey({
        actionLabel,
        answerLanguage: answerLanguageFieldName ? values[answerLanguageFieldName] : undefined,
        files,
        pathname,
      }),
    [actionLabel, answerLanguageFieldName, files, pathname, values],
  );

  const stage: ToolStage = isSubmitting ? "processing" : result ? "result" : "setup";

  useEffect(() => {
    if (!result || !documentKey) {
      return;
    }

    const stored = readDocumentChatMemory(documentKey);
    if (stored.length > 0) {
      setChatMessages(fromStoredMessages(stored));
      return;
    }

    setChatMessages(initialAssistantMessage(result.text));
    setChatInput("");
  }, [documentKey, result]);

  useEffect(() => {
    if (!result || !documentKey || chatMessages.length === 0) {
      return;
    }

    writeDocumentChatMemory(documentKey, toStoredMessages(chatMessages));
  }, [chatMessages, documentKey, result]);

  useEffect(() => {
    if (stage !== "result" || chatMessages.length === 0) {
      return;
    }

    const frame = window.requestAnimationFrame(() => {
      chatBottomRef.current?.scrollIntoView({
        behavior: hasAutoScrolledRef.current ? "smooth" : "auto",
        block: "end",
      });
      hasAutoScrolledRef.current = true;
    });

    return () => window.cancelAnimationFrame(frame);
  }, [chatMessages, stage]);

  function appendFiles(nextFiles: File[]) {
    setFiles(nextFiles);
    setResult(null);
    setMessage("");
    setChatMessages([]);
    setChatInput("");
    setActiveCitation(null);
    setSourcePreview(null);
    setSourcePreviewError("");
    hasAutoScrolledRef.current = false;
  }

  function resetFlow() {
    setFiles([]);
    setValues(getInitialValues(fields));
    setMessage("");
    setResult(null);
    setChatMessages([]);
    setChatInput("");
    setActiveCitation(null);
    setSourcePreview(null);
    setSourcePreviewError("");
    hasAutoScrolledRef.current = false;
  }

  function resetChat() {
    if (!documentKey || !result) {
      return;
    }

    clearDocumentChatMemory(documentKey);
    setChatMessages(initialAssistantMessage(result.text));
    setChatInput("");
    setActiveCitation(null);
    setSourcePreview(null);
    setSourcePreviewError("");
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage("");

    if (files.length < minimumFiles) {
      setMessage(
        minimumFiles > 1
          ? `Masukkan minimal ${minimumFiles} file.`
          : "Masukkan minimal satu file.",
      );
      return;
    }

    for (const field of fields) {
      if (field.required && !values[field.name]?.trim()) {
        setMessage(`${field.label} wajib diisi.`);
        return;
      }
    }

    setIsSubmitting(true);

    try {
      const formData = new FormData();
      files.forEach((file) => formData.append("files", file));
      if (action) {
        formData.append("action", action);
      }
      Object.entries(values).forEach(([key, value]) => formData.append(key, value));

      const response = await fetch(route, { method: "POST", body: formData });
      if (!response.ok) {
        throw new Error(await getErrorMessage(response));
      }

      const payload = (await response.json()) as TextResultPayload;
      setActiveCitation(null);
      setResult({
        exportFilename: payload.filename,
        text: payload.text,
        title: payload.title,
      });
      recordRecentJob({
        href: pathname,
        inputLabel:
          files.length === 1 ? files[0]?.name ?? "1 file" : `${files.length} files`,
        outputLabel: payload.filename,
        size: files.reduce((total, file) => total + file.size, 0),
        tool: actionLabel,
      });
      setMessage("Hasil sudah siap.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Proses gagal.");
    } finally {
      setIsSubmitting(false);
    }
  }

  async function askQuestion(question: string) {
    if (!question.trim() || !chatRoute || files.length === 0) {
      return;
    }

    const nextUserMessage: ChatMessage = {
      id: createMessageId(),
      role: "user",
      text: question.trim(),
    };

    const nextMessages = [...chatMessages, nextUserMessage];
    const assistantMessageId = createMessageId();
    setChatMessages(nextMessages);
    setChatInput("");
    setIsChatting(true);

    try {
      const formData = new FormData();
      files.forEach((file) => formData.append("files", file));
      formData.append("question", question.trim());
      formData.append(
        "history",
        JSON.stringify(
          nextMessages.map((chatMessage) => ({
            role: chatMessage.role,
            text: chatMessage.text,
          })),
        ),
      );

      if (answerLanguageFieldName) {
        formData.append(
          "answerLanguage",
          values[answerLanguageFieldName] ?? "Bahasa Indonesia",
        );
      }

      const response = await fetch(chatRoute, {
        method: "POST",
        body: formData,
      });

      if (!response.ok) {
        throw new Error(await getErrorMessage(response));
      }

      const contentType = response.headers.get("content-type") ?? "";

      if (contentType.includes("application/x-ndjson")) {
        setChatMessages((current) => [
          ...current,
          {
            citations: [],
            id: assistantMessageId,
            role: "assistant",
            text: "",
          },
        ]);

        const reader = response.body?.getReader();
        const decoder = new TextDecoder();
        let buffer = "";

        if (!reader) {
          throw new Error("Stream jawaban AI belum tersedia.");
        }

        while (true) {
          const { done, value } = await reader.read();

          if (done) {
            break;
          }

          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split("\n");
          buffer = lines.pop() ?? "";

          for (const line of lines) {
            const trimmed = line.trim();
            if (!trimmed) {
              continue;
            }

            const payload = JSON.parse(trimmed) as
              | { delta?: string; type: "delta" }
              | { citations?: StoredCitation[]; type: "done" }
              | { error?: string; type: "error" };

            if (payload.type === "delta") {
              setChatMessages((current) =>
                current.map((message) =>
                  message.id === assistantMessageId
                    ? {
                        ...message,
                        text: `${message.text}${payload.delta ?? ""}`,
                      }
                    : message,
                ),
              );
            }

            if (payload.type === "done") {
              setChatMessages((current) =>
                current.map((message) =>
                  message.id === assistantMessageId
                    ? {
                        ...message,
                        citations: payload.citations ?? [],
                      }
                    : message,
                ),
              );
            }

            if (payload.type === "error") {
              throw new Error(payload.error || "Chat belum berhasil diproses.");
            }
          }
        }
      } else {
        const payload = (await response.json()) as {
          answer: string;
          citations?: StoredCitation[];
        };
        setChatMessages((current) => [
          ...current,
          {
            citations: payload.citations ?? [],
            id: assistantMessageId,
            role: "assistant",
            text: payload.answer,
          },
        ]);
      }
    } catch (error) {
      setChatMessages((current) => [
        ...current.filter((message) => message.id !== assistantMessageId),
        {
          id: createMessageId(),
          role: "assistant",
          text:
            error instanceof Error
              ? `**Chat error:** ${error.message}`
              : "**Chat error:** Pertanyaan belum berhasil diproses.",
        },
      ]);
    } finally {
      setIsChatting(false);
    }
  }

  async function exportPdf() {
    if (!result) {
      return;
    }

    setIsExporting(true);

    try {
      const response = await fetch("/api/tools/text-export-pdf", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          filename: result.exportFilename,
          text: result.text,
          title: result.title,
          variant: exportVariant,
        }),
      });

      if (!response.ok) {
        throw new Error(await getErrorMessage(response));
      }

      const blob = await response.blob();
      downloadBlob(blob, result.exportFilename);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Export PDF gagal diproses.");
    } finally {
      setIsExporting(false);
    }
  }

  async function loadSourcePreview(citation: StoredCitation) {
    const sourceFile =
      citation.sourceFile === "right"
        ? files[1]
        : citation.sourceFile === "left"
          ? files[0]
          : files[0];

    if (!sourceFile || !citation.pageNumber || !sourceFile.name.toLowerCase().endsWith(".pdf")) {
      setSourcePreview(null);
      setSourcePreviewError("");
      return;
    }

    setIsLoadingSourcePreview(true);
    setSourcePreview(null);
    setSourcePreviewError("");

    try {
      const formData = new FormData();
      formData.append("files", sourceFile);
      formData.append("pageNumber", `${citation.pageNumber}`);

      const response = await fetch("/api/tools/pdf-pages-preview", {
        method: "POST",
        body: formData,
      });

      if (!response.ok) {
        throw new Error(await getErrorMessage(response));
      }

      const payload = (await response.json()) as {
        pages: Array<{
          imageBase64: string;
          imageHeight: number;
          imageWidth: number;
          pageNumber: number;
        }>;
      };
      const page = payload.pages[0];

      if (!page) {
        throw new Error("Preview sumber belum tersedia.");
      }

      setSourcePreview({
        imageHeight: page.imageHeight,
        imageUrl: `data:image/jpeg;base64,${page.imageBase64}`,
        imageWidth: page.imageWidth,
        label: `${sourceFile.name} · p. ${page.pageNumber}`,
      });
    } catch (error) {
      setSourcePreviewError(
        error instanceof Error ? error.message : "Preview sumber gagal dimuat.",
      );
    } finally {
      setIsLoadingSourcePreview(false);
    }
  }

  function handleCitationSelect(messageId: string, index: number, citation: StoredCitation) {
    const key = `${messageId}-${index}`;
    if (activeCitation?.key === key) {
      setActiveCitation(null);
      setSourcePreview(null);
      setSourcePreviewError("");
      return;
    }

    setActiveCitation({ citation, key });
    void loadSourcePreview(citation);

    window.requestAnimationFrame(() => {
      sourceFocusRef.current?.scrollIntoView({
        behavior: "smooth",
        block: "nearest",
      });
    });
  }

  const setupContent = (
    <div className="flowSetupCanvas">
      <FileUploadSurface
        accept={accept}
        buttonLabel={buttonLabel}
        description={uploadDescription}
        label={uploadLabel}
        multiple={minimumFiles > 1}
        onFilesSelected={appendFiles}
        selectedText={files.length > 0 ? `${files.length} files ready` : undefined}
        title={uploadTitle}
      />
    </div>
  );

  const sidebar = (
    <form className="flowSidebarCard" onSubmit={handleSubmit}>
      <h4>{actionLabel}</h4>
      <div className="toolForm">
        {fields.map((field) => (
          <label className="field" key={field.name}>
            <span>{field.label}</span>

            {field.type === "textarea" ? (
              <textarea
                onChange={(event) =>
                  setValues((current) => ({ ...current, [field.name]: event.target.value }))
                }
                placeholder={field.placeholder}
                rows={4}
                value={values[field.name] ?? ""}
              />
            ) : null}

            {field.type === "select" ? (
              <select
                onChange={(event) =>
                  setValues((current) => ({ ...current, [field.name]: event.target.value }))
                }
                value={values[field.name] ?? ""}
              >
                {field.options?.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            ) : null}

            {field.type !== "textarea" && field.type !== "select" ? (
              <input
                onChange={(event) =>
                  setValues((current) => ({ ...current, [field.name]: event.target.value }))
                }
                placeholder={field.placeholder}
                required={field.required}
                type={field.type}
                value={values[field.name] ?? ""}
              />
            ) : null}

            {field.helper ? <small className="fieldHint">{field.helper}</small> : null}
          </label>
        ))}
      </div>

      <button className="primaryButton flowSubmitButton" disabled={isSubmitting} type="submit">
        {isSubmitting ? "Processing..." : actionLabel}
      </button>

      {message ? <p className={`message ${result ? "success" : "error"}`}>{message}</p> : null}
    </form>
  );

  const resultContent =
    result ? (
      <div className="toolStack">
        <div className="textResultCompactBar isAi">
          <div className="textResultCompactTitle">
            <span className="flowResultBadge">AI workspace</span>
            <div>
              <h3>{actionLabel}</h3>
              {resultDescription ? <p>{resultDescription}</p> : null}
            </div>
          </div>
          <div className="actions textResultHeaderActions">
            <button className="secondaryButton aiResetButton" onClick={resetFlow} type="button">
              Start new
            </button>
            <button
              className="secondaryButton aiResetButton"
              disabled={isExporting}
              onClick={() => {
                void exportPdf();
              }}
              type="button"
            >
              {isExporting ? "Exporting..." : "Export PDF"}
            </button>
          </div>
        </div>

        <div className="textResultMicroRow">
          <span className="textResultFilePill">{resultPill ?? "Hasil siap dibaca"}</span>
          {documentKey ? <span className="textResultMemoryNote">Chat tetap nyambung untuk dokumen ini</span> : null}
        </div>

        <section className="aiChatPanel isExpanded">
          <div className="aiPanelHeader">
            <span className="panelLabel">Tanya, rapikan, atau ambil poin pentingnya</span>
            <button className="secondaryButton aiResetButton" onClick={resetChat} type="button">
              Reset chat
            </button>
          </div>

          {chatQuickActions.length > 0 || chatSuggestions.length > 0 ? (
            <div className="aiPromptRail">
              {chatQuickActions.map((question) => (
                <button
                  className="aiQuickAction"
                  disabled={isChatting}
                  key={`quick-${question}`}
                  onClick={() => askQuestion(question)}
                  type="button"
                >
                  {question}
                </button>
              ))}
              {chatQuickActions.length === 0
                ? chatSuggestions.map((question) => (
                    <button
                      className="aiSuggestion"
                      disabled={isChatting}
                      key={`suggest-${question}`}
                      onClick={() => askQuestion(question)}
                      type="button"
                    >
                      {question}
                    </button>
                  ))
                : null}
            </div>
          ) : null}

          {activeCitation ? (
            <div className="aiSourceFocus" ref={sourceFocusRef}>
              <div className="aiSourceFocusHeader">
                <div>
                  <span className="panelLabel">Source focus</span>
                  <strong>{activeCitation.citation.label}</strong>
                </div>
                <button
                  className="miniAction"
                  onClick={() => setActiveCitation(null)}
                  type="button"
                >
                  Close
                </button>
              </div>
              {isLoadingSourcePreview ? (
                <div className="aiSourcePreviewState">Loading source page...</div>
              ) : null}
              {sourcePreview ? (
                <figure className="aiSourcePreview">
                  <img
                    alt={sourcePreview.label}
                    src={sourcePreview.imageUrl}
                    style={{
                      aspectRatio: `${sourcePreview.imageWidth} / ${sourcePreview.imageHeight}`,
                    }}
                  />
                  <figcaption>{sourcePreview.label}</figcaption>
                </figure>
              ) : null}
              {sourcePreviewError ? (
                <div className="aiSourcePreviewState isError">{sourcePreviewError}</div>
              ) : null}
              <p>{activeCitation.citation.excerpt}</p>
            </div>
          ) : null}

            <div className="aiChatMessages">
              {chatMessages.map((chatMessage) => (
                <article className={`aiChatBubble is-${chatMessage.role}`} key={chatMessage.id}>
                <span className="aiChatRole">
                  {chatMessage.role === "assistant" ? actionLabel : "You"}
                </span>
                {chatMessage.role === "assistant" ? (
                  <>
                    <RichTextPreview text={chatMessage.text} />
                    {chatMessage.citations && chatMessage.citations.length > 0 ? (
                      <div className="aiCitationSection">
                        <span className="aiCitationLabel">Sources</span>
                        <div className="aiCitationGrid">
                          {chatMessage.citations.map((citation, index) => (
                            <button
                              className={`aiCitationCard ${activeCitation?.key === `${chatMessage.id}-${index}` ? "isActive" : ""}`}
                              key={`${chatMessage.id}-${index}`}
                              onClick={() => handleCitationSelect(chatMessage.id, index, citation)}
                              type="button"
                            >
                              <strong>{citation.label}</strong>
                              <p>{citation.excerpt}</p>
                            </button>
                          ))}
                        </div>
                      </div>
                    ) : null}
                  </>
                ) : (
                  <p>{chatMessage.text}</p>
                )}
              </article>
            ))}
            <div aria-hidden="true" className="aiChatBottom" ref={chatBottomRef} />
          </div>

          {chatRoute ? (
            <form
              className="aiChatComposer aiChatComposerDock"
              onSubmit={(event) => {
                event.preventDefault();
                void askQuestion(chatInput);
              }}
            >
              <textarea
                onChange={(event) => setChatInput(event.target.value)}
                placeholder={chatPlaceholder}
                rows={3}
                value={chatInput}
              />
              <button
                className="primaryButton"
                disabled={isChatting || chatInput.trim().length === 0}
                type="submit"
              >
                {isChatting ? "Thinking..." : "Ask AI"}
              </button>
            </form>
          ) : null}
        </section>
      </div>
    ) : null;

  return (
    <div className="toolStack">
      <ToolFlow
        emptyDescription={emptyDescription}
        emptyTitle={emptyTitle}
        hideSteps
        items={items}
        processingDescription={processingDescription}
        processingTitle={processingTitle}
        result={null}
        resultContent={resultContent}
        setupContent={setupContent}
        hideSidebarOnResult
        sidebar={sidebar}
        stage={stage}
      />
    </div>
  );
}
