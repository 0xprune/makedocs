import "server-only";

import { createHash } from "node:crypto";
import mammoth from "mammoth";
import {
  AlignmentType,
  BorderStyle,
  Document,
  HeadingLevel,
  Packer,
  Paragraph,
  ShadingType,
  Table,
  TableCell,
  TableRow,
  TextRun,
  VerticalAlign,
  WidthType,
} from "docx";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import { type InlineToken, parseRichTextBlocks } from "@/lib/rich-text-format";
import { sanitizeFilename } from "../nisn";
import { convertDocxToPdf } from "./document-tools";
import { extractPdfTextPages } from "./pdf-workflows";

type TextArtifact = {
  filename: string;
  text: string;
  title: string;
};

type TextArtifactVariant = "summary" | "translation" | "compare" | "document";

export type AiCitation = {
  excerpt: string;
  label: string;
  pageNumber?: number;
  sourceFile?: "left" | "right" | "single";
};

export type AiChatResponse = {
  answer: string;
  citations: AiCitation[];
};

export type PreparedAiStream = {
  citations: AiCitation[];
  stream: AsyncGenerator<string, void, unknown>;
};

type AiChatMessage = {
  role: "assistant" | "user";
  text: string;
};

type ContextSection = {
  label: string;
  text: string;
};

type CompareAnalysis = {
  detailReport: string;
  highlightedRows: Array<{
    after: string;
    before: string;
    note: string;
    status: string;
  }>;
  identical: boolean;
  leftPages: string[];
  report: string;
  rightPages: string[];
};

type RenderLine = {
  gapBefore?: number;
  indent?: number;
  size?: number;
  text?: string;
  weight?: "bold" | "regular";
};

const BODY_FONT = "Arial";
const BODY_COLOR = "111111";
const MUTED_BORDER = "D9DEE8";
const HEADER_FILL = "F3F6FB";
const DOCUMENT_TEXT_CACHE = new Map<string, string[]>();
const COMPARE_ANALYSIS_CACHE = new Map<string, CompareAnalysis>();
const MAX_CACHE_ENTRIES = 36;

function fileStem(filename: string) {
  return sanitizeFilename(filename.replace(/\.[^.]+$/, ""));
}

function fileExtension(filename: string) {
  const match = filename.toLowerCase().match(/\.([^.]+)$/);
  return match?.[1] ?? "";
}

function hashBuffer(buffer: Buffer) {
  return createHash("sha256").update(buffer).digest("hex");
}

function rememberCacheValue<T>(cache: Map<string, T>, key: string, value: T) {
  if (cache.has(key)) {
    cache.delete(key);
  }

  cache.set(key, value);

  if (cache.size <= MAX_CACHE_ENTRIES) {
    return value;
  }

  const oldestKey = cache.keys().next().value;
  if (oldestKey) {
    cache.delete(oldestKey);
  }

  return value;
}

function tokenizeForSearch(text: string) {
  return text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .split(/\s+/)
    .filter((token) => token.length > 1);
}

function normalizeLines(text: string) {
  return text
    .split("\n")
    .map((line) => line.replace(/\s+/g, " ").trim())
    .filter(Boolean);
}

async function extractDocumentText(buffer: Buffer, filename: string) {
  const cacheKey = `${fileExtension(filename)}:${hashBuffer(buffer)}`;
  const cached = DOCUMENT_TEXT_CACHE.get(cacheKey);
  if (cached) {
    return cached;
  }

  const extension = fileExtension(filename);

  if (extension === "pdf") {
    return rememberCacheValue(
      DOCUMENT_TEXT_CACHE,
      cacheKey,
      await extractPdfTextPages(buffer, filename),
    );
  }

  if (extension === "docx") {
    const result = await mammoth.extractRawText({ buffer });
    return rememberCacheValue(DOCUMENT_TEXT_CACHE, cacheKey, [result.value.trim()]);
  }

  if (["txt", "md", "csv"].includes(extension)) {
    return rememberCacheValue(DOCUMENT_TEXT_CACHE, cacheKey, [buffer.toString("utf8").trim()]);
  }

  throw new Error("Format dokumen ini belum didukung untuk AI Summarizer atau Translate.");
}

function buildDocumentSections(pages: string[]) {
  if (pages.length > 1) {
    return pages
      .map((page, index) => ({
        label: `Page ${index + 1}`,
        text: page.trim(),
      }))
      .filter((section) => section.text.length > 0);
  }

  const documentText = pages.join("\n").trim();
  if (!documentText) {
    return [] as ContextSection[];
  }

  const paragraphs = documentText
    .split(/\n{2,}/)
    .map((paragraph) => paragraph.trim())
    .filter(Boolean);

  if (paragraphs.length <= 1) {
    return [{ label: "Document", text: documentText }];
  }

  return paragraphs.map((paragraph, index) => ({
    label: `Section ${index + 1}`,
    text: paragraph,
  }));
}

function selectRelevantSections(
  sections: ContextSection[],
  question: string,
  maxChars = 10000,
) {
  if (sections.length === 0) {
    return [] as ContextSection[];
  }

  if (sections.length === 1 && sections[0].text.length <= maxChars) {
    return sections;
  }

  const questionTokens = tokenizeForSearch(question);
  const ranked = sections
    .map((section, index) => {
      const normalized = section.text.toLowerCase();
      let score = 0;

      for (const token of questionTokens) {
        if (normalized.includes(token)) {
          score += 2;
        }
      }

      if (score === 0) {
        const overlap = tokenizeForSearch(section.text).filter((token) =>
          questionTokens.includes(token),
        ).length;
        score += overlap;
      }

      return { ...section, index, score };
    })
    .sort((left, right) => {
      if (right.score !== left.score) {
        return right.score - left.score;
      }

      return left.index - right.index;
    });

  const selected: ContextSection[] = [];
  let totalLength = 0;

  for (const section of ranked) {
    const sectionLength = section.text.length + section.label.length + 12;
    if (selected.length > 0 && totalLength + sectionLength > maxChars) {
      continue;
    }

    selected.push({ label: section.label, text: section.text });
    totalLength += sectionLength;

    if (totalLength >= maxChars) {
      break;
    }
  }

  if (selected.length === 0) {
    return [{ label: sections[0].label, text: sections[0].text.slice(0, maxChars) }];
  }

  return selected.sort((left, right) => {
    const leftIndex = sections.findIndex((section) => section.label === left.label);
    const rightIndex = sections.findIndex((section) => section.label === right.label);
    return leftIndex - rightIndex;
  });
}

function serializeSections(sections: ContextSection[]) {
  return sections.map((section) => `[${section.label}]\n${section.text}`).join("\n\n");
}

function isPageLikeLabel(label: string) {
  return /(^page\s+\d+|p\.\s*\d+)/i.test(label);
}

function parseCitationMeta(label: string) {
  const compareMatch = label.match(/^File\s+(A|B)\s*[·-]?\s*p\.\s*(\d+)/i);
  if (compareMatch) {
    return {
      pageNumber: Number.parseInt(compareMatch[2], 10),
      sourceFile: compareMatch[1].toUpperCase() === "A" ? "left" : "right",
    } as const;
  }

  const pageMatch = label.match(/^Page\s+(\d+)/i) ?? label.match(/^p\.\s*(\d+)/i);
  if (pageMatch) {
    return {
      pageNumber: Number.parseInt(pageMatch[1], 10),
      sourceFile: "single",
    } as const;
  }

  return {
    pageNumber: undefined,
    sourceFile: undefined,
  } as const;
}

function buildCitations(sections: ContextSection[], maxCitations = 4) {
  const preferred = sections.filter((section) => isPageLikeLabel(section.label));
  const source = preferred.length > 0 ? preferred : sections;
  const seen = new Set<string>();
  const citations: AiCitation[] = [];

  for (const section of source) {
    if (seen.has(section.label)) {
      continue;
    }

    seen.add(section.label);
    const meta = parseCitationMeta(section.label);
    citations.push({
      excerpt: summarizePlainText(section.text, 180),
      label: section.label,
      pageNumber: meta.pageNumber,
      sourceFile: meta.sourceFile,
    });

    if (citations.length >= maxCitations) {
      break;
    }
  }

  return citations;
}

function formatHistoryForPrompt(history: AiChatMessage[]) {
  return history
    .slice(-4)
    .map((message) => {
      const text =
        message.text.length > 1200 ? `${message.text.slice(0, 1199).trimEnd()}…` : message.text;
      return `${message.role === "assistant" ? "Assistant" : "User"}: ${text}`;
    })
    .join("\n");
}

function chunkText(text: string, maxChars = 12000) {
  const paragraphs = text
    .split(/\n{2,}/)
    .map((paragraph) => paragraph.trim())
    .filter(Boolean);

  const chunks: string[] = [];
  let current = "";

  for (const paragraph of paragraphs) {
    if ((current + "\n\n" + paragraph).length > maxChars && current) {
      chunks.push(current);
      current = paragraph;
      continue;
    }

    current = current ? `${current}\n\n${paragraph}` : paragraph;
  }

  if (current) {
    chunks.push(current);
  }

  return chunks.length > 0 ? chunks : [text];
}

async function callMiniMax({
  apiKey,
  fallbackModel,
  maxTokens = 1800,
  model,
  system,
  user,
}: {
  apiKey: string;
  fallbackModel?: string;
  maxTokens?: number;
  model: string;
  system: string;
  user: string;
}) {
  function extractTextContent(payload: unknown) {
    if (!payload || typeof payload !== "object") {
      return "";
    }

    const choice = Array.isArray((payload as { choices?: unknown[] }).choices)
      ? (payload as { choices?: Array<Record<string, unknown>> }).choices?.[0]
      : undefined;
    const message = choice?.message;

    if (message && typeof message === "object") {
      const direct = (message as { content?: unknown }).content;
      if (typeof direct === "string") {
        return direct.trim();
      }

      if (Array.isArray(direct)) {
        return direct
          .map((item) =>
            item && typeof item === "object" && "text" in item ? `${item.text ?? ""}` : "",
          )
          .join("")
          .trim();
      }
    }

    const direct = (payload as { text?: unknown }).text;
    return typeof direct === "string" ? direct.trim() : "";
  }

  async function requestWithModel(activeModel: string) {
    const response = await fetch("https://api.minimax.io/v1/text/chatcompletion_v2", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        max_tokens: maxTokens,
        messages: [
          {
            role: "system",
            name: "LENIEKY AI",
            content: system,
          },
          {
            role: "user",
            name: "user",
            content: user,
          },
        ],
        model: activeModel,
        temperature: 0.2,
      }),
    });

    if (!response.ok) {
      const body = await response.text().catch(() => "");
      const error = new Error(
        `MiniMax request gagal (${response.status}): ${body || "unknown error"}`,
      ) as Error & { body?: string; status?: number };
      error.body = body;
      error.status = response.status;
      throw error;
    }

    const payload = (await response.json()) as {
      base_resp?: { status_code?: number; status_msg?: string };
      choices?: Array<{ message?: { content?: string } }>;
      text?: string;
    };
    const statusCode = payload.base_resp?.status_code ?? 0;
    if (statusCode !== 0) {
      const error = new Error(
        payload.base_resp?.status_msg || "MiniMax mengembalikan status internal error.",
      ) as Error & { status?: number };
      error.status = 422;
      throw error;
    }

    const content = extractTextContent(payload);

    if (!content) {
      throw new Error("MiniMax tidak mengembalikan isi teks.");
    }

    return content;
  }

  try {
    return await requestWithModel(model);
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    const status =
      typeof error === "object" && error !== null && "status" in error
        ? Number((error as { status?: number }).status)
        : 0;

    if (
      fallbackModel &&
      fallbackModel !== model &&
      [400, 404, 422].includes(status) &&
      /model|highspeed|unsupported|not found|invalid/i.test(message)
    ) {
      return requestWithModel(fallbackModel);
    }

    throw error;
  }
}

async function* streamMiniMax({
  apiKey,
  fallbackModel,
  maxTokens = 1800,
  model,
  system,
  user,
}: {
  apiKey: string;
  fallbackModel?: string;
  maxTokens?: number;
  model: string;
  system: string;
  user: string;
}): AsyncGenerator<string, void, unknown> {
  const extractContent = (payload: unknown, emitted: string) => {
    if (!payload || typeof payload !== "object") {
      return "";
    }

    const choice = Array.isArray((payload as { choices?: unknown[] }).choices)
      ? (payload as { choices?: Array<Record<string, unknown>> }).choices?.[0]
      : undefined;

    const deltaContent = choice?.delta;
    if (deltaContent && typeof deltaContent === "object") {
      const direct = (deltaContent as { content?: unknown }).content;
      if (typeof direct === "string") {
        return direct;
      }
    }

    const messageContent = choice?.message;
    if (messageContent && typeof messageContent === "object") {
      const direct = (messageContent as { content?: unknown }).content;
      if (typeof direct === "string") {
        return direct.startsWith(emitted) ? direct.slice(emitted.length) : direct;
      }
    }

    const directText = (payload as { text?: unknown }).text;
    if (typeof directText === "string") {
      return directText.startsWith(emitted) ? directText.slice(emitted.length) : directText;
    }

    return "";
  };

  async function* requestWithModel(activeModel: string): AsyncGenerator<string, void, unknown> {
    const response = await fetch("https://api.minimax.io/v1/text/chatcompletion_v2", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        max_tokens: maxTokens,
        messages: [
          {
            role: "system",
            name: "LENIEKY AI",
            content: system,
          },
          {
            role: "user",
            name: "user",
            content: user,
          },
        ],
        model: activeModel,
        stream: true,
        temperature: 0.2,
      }),
    });

    if (!response.ok) {
      const body = await response.text().catch(() => "");
      const error = new Error(
        `MiniMax request gagal (${response.status}): ${body || "unknown error"}`,
      ) as Error & { body?: string; status?: number };
      error.body = body;
      error.status = response.status;
      throw error;
    }

    const contentType = response.headers.get("content-type") ?? "";

    if (contentType.includes("application/json")) {
      const payload = (await response.json()) as {
        base_resp?: { status_code?: number; status_msg?: string };
        choices?: Array<{ message?: { content?: string } }>;
        text?: string;
      };
      const statusCode = payload.base_resp?.status_code ?? 0;
      if (statusCode !== 0) {
        const error = new Error(
          payload.base_resp?.status_msg || "MiniMax mengembalikan status internal error.",
        ) as Error & { status?: number };
        error.status = 422;
        throw error;
      }

      const content =
        payload.choices?.[0]?.message?.content?.trim() || payload.text?.trim() || "";
      if (!content) {
        throw new Error("MiniMax tidak mengembalikan isi teks.");
      }

      yield content;
      return;
    }

    if (!response.body) {
      throw new Error("MiniMax tidak mengembalikan stream.");
    }

    const reader = response.body
      .pipeThrough(new TextDecoderStream())
      .getReader();
    let buffer = "";
    let emitted = "";

    const processEvent = (rawEvent: string) => {
      const data = rawEvent
        .split("\n")
        .filter((line) => line.startsWith("data:"))
        .map((line) => line.replace(/^data:\s*/, ""))
        .join("\n")
        .trim();

      if (!data || data === "[DONE]") {
        return "";
      }

      try {
        const payload = JSON.parse(data);
        return extractContent(payload, emitted);
      } catch {
        try {
          const payload = JSON.parse(rawEvent.trim());
          return extractContent(payload, emitted);
        } catch {
          return "";
        }
      }
    };

    while (true) {
      const { done, value } = await reader.read();

      if (done) {
        break;
      }

      buffer += value;
      const events = buffer.split("\n\n");
      buffer = events.pop() ?? "";

      for (const event of events) {
        const delta = processEvent(event);
        if (delta) {
          emitted += delta;
          yield delta;
        }
      }
    }

    if (buffer.trim()) {
      const delta = processEvent(buffer);
      if (delta) {
        emitted += delta;
        yield delta;
      }
    }
  }

  try {
    for await (const delta of requestWithModel(model)) {
      yield delta;
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    const status =
      typeof error === "object" && error !== null && "status" in error
        ? Number((error as { status?: number }).status)
        : 0;

    if (
      fallbackModel &&
      fallbackModel !== model &&
      [400, 404, 422].includes(status) &&
      /model|highspeed|unsupported|not found|invalid/i.test(message)
    ) {
      for await (const delta of requestWithModel(fallbackModel)) {
        yield delta;
      }
      return;
    }

    throw error;
  }
}

function resolveMiniMaxConfig() {
  const apiKey = process.env.MINIMAX_API_KEY || "";
  const standardModel = process.env.MINIMAX_MODEL || "MiniMax-M2.7";
  const fastModel = process.env.MINIMAX_FAST_MODEL?.trim() || undefined;

  if (!apiKey) {
    throw new Error("MiniMax API key belum tersedia di backend. Set MINIMAX_API_KEY di server.");
  }

  return {
    apiKey,
    fallbackModel: fastModel && fastModel !== standardModel ? standardModel : undefined,
    model: fastModel || standardModel,
  };
}

function wrapText(text: string, size: number, maxWidth: number) {
  const chunks = text.split(/\s+/).filter(Boolean);
  if (chunks.length === 0) {
    return [];
  }

  const averageWidth = size * 0.55;
  const estimatedChars = Math.max(24, Math.floor(maxWidth / averageWidth));
  const lines: string[] = [];
  let current = "";

  for (const chunk of chunks) {
    const next = current ? `${current} ${chunk}` : chunk;

    if (next.length > estimatedChars && current) {
      lines.push(current);
      current = chunk;
      continue;
    }

    current = next;
  }

  if (current) {
    lines.push(current);
  }

  return lines;
}

function summarizePlainText(text: string, maxLength = 180) {
  const clean = text.replace(/\s+/g, " ").trim();
  return clean.length > maxLength ? `${clean.slice(0, maxLength - 1).trimEnd()}…` : clean;
}

function buildRenderLines({
  showTitle,
  text,
  title,
}: {
  showTitle: boolean;
  text: string;
  title: string;
}) {
  const lines: RenderLine[] = [];

  if (showTitle) {
    lines.push(
      {
        size: 18,
        text: title,
        weight: "bold",
      },
      {
        gapBefore: 16,
      },
    );
  }

  for (const rawLine of text.replace(/\r\n/g, "\n").split("\n")) {
    const trimmed = rawLine.trim();

    if (!trimmed) {
      lines.push({ gapBefore: 10 });
      continue;
    }

    if (trimmed.startsWith("## ")) {
      lines.push({
        gapBefore: 10,
        size: 13.5,
        text: trimmed.replace(/^##\s+/, ""),
        weight: "bold",
      });
      continue;
    }

    if (trimmed.startsWith("# ")) {
      lines.push({
        gapBefore: 14,
        size: 15.5,
        text: trimmed.replace(/^#\s+/, ""),
        weight: "bold",
      });
      continue;
    }

    if (/^[-*]\s+/.test(trimmed)) {
      const bulletText = `• ${trimmed.replace(/^[-*]\s+/, "")}`;
      for (const line of wrapText(bulletText, 10.8, 420)) {
        lines.push({
          indent: 16,
          size: 10.8,
          text: line,
          weight: "regular",
        });
      }
      continue;
    }

    if (/^\d+\.\s+/.test(trimmed)) {
      for (const line of wrapText(trimmed, 10.8, 420)) {
        lines.push({
          indent: 16,
          size: 10.8,
          text: line,
          weight: "regular",
        });
      }
      continue;
    }

    for (const line of wrapText(trimmed, 10.8, 456)) {
      lines.push({
        size: 10.8,
        text: line,
        weight: "regular",
      });
    }
  }

  return lines;
}

function inlineTokensToRuns(
  tokens: InlineToken[],
  options?: {
    boldAll?: boolean;
    color?: string;
    font?: string;
    size?: number;
  },
) {
  return tokens.map((token) =>
    new TextRun({
      bold: options?.boldAll || token.kind === "strong",
      color: options?.color ?? BODY_COLOR,
      font: options?.font ?? BODY_FONT,
      size: options?.size,
      text: token.text,
    }),
  );
}

function richTableCell(tokens: InlineToken[], { isHeader = false }: { isHeader?: boolean } = {}) {
  return new TableCell({
    children: [
      new Paragraph({
        spacing: { after: 55, line: 320 },
        children: inlineTokensToRuns(tokens, {
          boldAll: isHeader,
          size: isHeader ? 22 : 21,
        }),
      }),
    ],
    margins: {
      bottom: 140,
      left: 140,
      right: 140,
      top: 140,
    },
    shading: isHeader
      ? {
          color: "auto",
          fill: HEADER_FILL,
          type: ShadingType.CLEAR,
        }
      : undefined,
    verticalAlign: VerticalAlign.CENTER,
  });
}

function buildDocxChildren({
  showTitle,
  text,
  title,
}: {
  showTitle: boolean;
  text: string;
  title: string;
}) {
  const children: Array<Paragraph | Table> = [];

  if (showTitle) {
    children.push(
      new Paragraph({
        alignment: AlignmentType.LEFT,
        heading: HeadingLevel.HEADING_1,
        spacing: { after: 220, before: 40 },
        children: [
          new TextRun({
            bold: true,
            color: BODY_COLOR,
            font: BODY_FONT,
            size: 28,
            text: title,
          }),
        ],
      }),
    );
  }

  for (const block of parseRichTextBlocks(text)) {
    if (block.kind === "heading") {
      children.push(
        new Paragraph({
          alignment: AlignmentType.LEFT,
          heading:
            block.level === 1
              ? HeadingLevel.HEADING_1
              : block.level === 2
                ? HeadingLevel.HEADING_2
                : HeadingLevel.HEADING_3,
          spacing: {
            after: block.level === 1 ? 160 : 120,
            before: block.level === 1 ? 220 : 170,
            line: 300,
          },
          children: inlineTokensToRuns(block.content, {
            boldAll: true,
            size: block.level === 1 ? 28 : block.level === 2 ? 24 : 22,
          }),
        }),
      );
      continue;
    }

    if (block.kind === "paragraph") {
      children.push(
        new Paragraph({
          alignment: AlignmentType.LEFT,
          spacing: { after: 130, line: 320 },
          children: inlineTokensToRuns(block.content, { size: 22 }),
        }),
      );
      continue;
    }

    if (block.kind === "bullet-list") {
      block.items.forEach((item) =>
        children.push(
          new Paragraph({
            bullet: { level: 0 },
            spacing: { after: 95, line: 300 },
            children: inlineTokensToRuns(item, { size: 22 }),
          }),
        ),
      );
      continue;
    }

    if (block.kind === "ordered-list") {
      block.items.forEach((item) =>
        children.push(
          new Paragraph({
            spacing: { after: 95, line: 300 },
            children: [
              new TextRun({
                bold: true,
                color: BODY_COLOR,
                font: BODY_FONT,
                size: 22,
                text: `${item.order}. `,
              }),
              ...inlineTokensToRuns(item.content, { size: 22 }),
            ],
          }),
        ),
      );
      continue;
    }

    if (block.kind === "table") {
      children.push(
        new Table({
          borders: {
            bottom: { color: MUTED_BORDER, size: 2, style: BorderStyle.SINGLE },
            insideHorizontal: { color: MUTED_BORDER, size: 2, style: BorderStyle.SINGLE },
            insideVertical: { color: MUTED_BORDER, size: 2, style: BorderStyle.SINGLE },
            left: { color: MUTED_BORDER, size: 2, style: BorderStyle.SINGLE },
            right: { color: MUTED_BORDER, size: 2, style: BorderStyle.SINGLE },
            top: { color: MUTED_BORDER, size: 2, style: BorderStyle.SINGLE },
          },
          margins: {
            bottom: 100,
            left: 60,
            right: 60,
            top: 100,
          },
          rows: [
            new TableRow({
              children: block.headers.map((cell) => richTableCell(cell, { isHeader: true })),
              tableHeader: true,
            }),
            ...block.rows.map(
              (row) =>
                new TableRow({
                  children: row.map((cell) => richTableCell(cell)),
                }),
            ),
          ],
          width: {
            size: 100,
            type: WidthType.PERCENTAGE,
          },
        }),
      );
      continue;
    }

    children.push(
      new Paragraph({
        spacing: { after: 160, before: 160 },
        border: {
          bottom: {
            color: "E5E7EB",
            size: 4,
            style: BorderStyle.SINGLE,
          },
        },
      }),
    );
  }

  return children;
}

export async function createPdfArtifact({
  text,
  title,
  filename,
}: {
  text: string;
  title: string;
  filename: string;
}) {
  return {
    filename,
    text,
    title,
  };
}

export async function renderTextArtifactPdfBuffer({
  text,
  title,
  filename,
  variant = "document",
}: {
  text: string;
  title: string;
  filename: string;
  variant?: TextArtifactVariant;
}): Promise<Buffer> {
  const showTitle = variant !== "translation";

  try {
    const docxBuffer = await Packer.toBuffer(
      new Document({
        sections: [
          {
            children: buildDocxChildren({ showTitle, text, title }),
            properties: {
              page: {
                margin: {
                  top: 960,
                  right: 960,
                  bottom: 960,
                  left: 960,
                },
              },
            },
          },
        ],
        styles: {
          default: {
            document: {
              run: {
                color: BODY_COLOR,
                font: BODY_FONT,
                size: 22,
              },
              paragraph: {
                spacing: {
                  after: 120,
                  line: 300,
                },
              },
            },
          },
        },
      }),
    );
    const pdfBuffer = await convertDocxToPdf(docxBuffer, filename.replace(/\.pdf$/i, ".docx"));
    return pdfBuffer;
  } catch {
    // Fall back to lightweight PDF rendering if office conversion is unavailable.
  }

  const document = await PDFDocument.create();
  const regularFont = await document.embedFont(StandardFonts.Helvetica);
  const boldFont = await document.embedFont(StandardFonts.HelveticaBold);
  const pageSize: [number, number] = [595.28, 841.89];
  const margin = 56;
  const lines = buildRenderLines({ showTitle, text, title });
  let page = document.addPage(pageSize);
  let y = page.getHeight() - margin;

  for (const line of lines) {
    const gapBefore = line.gapBefore ?? 0;
    const size = line.size ?? 10.8;
    const lineHeight = size * 1.58;

    if (gapBefore > 0) {
      if (y - gapBefore < margin) {
        page = document.addPage(pageSize);
        y = page.getHeight() - margin;
      }
      y -= gapBefore;
    }

    if (!line.text) {
      continue;
    }

    if (y - lineHeight < margin) {
      page = document.addPage(pageSize);
      y = page.getHeight() - margin;
    }

    page.drawText(line.text, {
      color: rgb(0.14, 0.15, 0.18),
      font: line.weight === "bold" ? boldFont : regularFont,
      size,
      x: margin + (line.indent ?? 0),
      y: y - size,
    });

    y -= lineHeight;
  }

  const pdfBytes = await document.save();
  return Buffer.from(pdfBytes);
}

export async function summarizePdfWithMiniMax({
  buffer,
  filename,
}: {
  buffer: Buffer;
  filename: string;
}): Promise<TextArtifact> {
  const { apiKey, fallbackModel, model } = resolveMiniMaxConfig();
  const pages = await extractDocumentText(buffer, filename);
  const fullText = pages.join("\n\n--- PAGE BREAK ---\n\n").trim();

  if (!fullText) {
    throw new Error("Tidak ada teks yang berhasil diekstrak dari dokumen.");
  }

  const chunks = chunkText(fullText);
  const partialSummaries = await Promise.all(
    chunks.map((chunk, index) =>
      callMiniMax({
        apiKey,
        fallbackModel,
        model,
        system:
          "You summarize PDF documents clearly and concisely in polished Markdown. Use headings, bullet lists, numbered lists, bold labels, and Markdown tables when the source content is tabular. Never use code fences.",
        user: `Ringkas bagian dokumen ke-${index + 1} berikut dalam Bahasa Indonesia dengan format Markdown yang rapi dan natural.\n\n${chunk}`,
      }),
    ),
  );

  const summary =
    partialSummaries.length === 1
      ? partialSummaries[0]
      : await callMiniMax({
          apiKey,
          fallbackModel,
          model,
          system:
            "You combine partial PDF summaries into one polished final summary in Bahasa Indonesia using clean Markdown. Preserve tables where appropriate and avoid code fences.",
          user: `Gabungkan ringkasan-ringkasan berikut menjadi satu ringkasan final yang rapi, padat, mudah dipahami, dan tetap dalam Markdown yang clean.\n\n${partialSummaries.join("\n\n---\n\n")}`,
        });

  return createPdfArtifact({
    filename: `${fileStem(filename)}-summary.pdf`,
    text: summary,
    title: `Ringkasan ${fileStem(filename)}`,
  });
}

export async function translatePdfWithMiniMax({
  buffer,
  filename,
  targetLanguage,
}: {
  buffer: Buffer;
  filename: string;
  targetLanguage: string;
}): Promise<TextArtifact> {
  const { apiKey, fallbackModel, model } = resolveMiniMaxConfig();
  const pages = await extractDocumentText(buffer, filename);
  const fullText = pages.join("\n\n--- PAGE BREAK ---\n\n").trim();

  if (!fullText) {
    throw new Error("Tidak ada teks yang berhasil diekstrak dari dokumen.");
  }

  const chunks = chunkText(fullText, 10000);
  const translated = await Promise.all(
    chunks.map((chunk) =>
      callMiniMax({
        apiKey,
        fallbackModel,
        maxTokens: 2200,
        model,
        system:
          "You translate document text faithfully and return clean Markdown. Preserve headings, tables, emphasis, and list structure whenever possible. Never use code fences.",
        user: `Terjemahkan teks dokumen berikut ke bahasa ${targetLanguage}. Pertahankan struktur, tabel, penebalan, dan format isi sebaik mungkin dalam Markdown yang rapi.\n\n${chunk}`,
      }),
    ),
  );

  return createPdfArtifact({
    filename: `${fileStem(filename)}-translated.pdf`,
    text: translated.join("\n\n"),
    title: `Terjemahan ${fileStem(filename)} ke ${targetLanguage}`,
  });
}

async function buildCompareAnalysis({
  leftBuffer,
  leftFilename,
  rightBuffer,
  rightFilename,
}: {
  leftBuffer: Buffer;
  leftFilename: string;
  rightBuffer: Buffer;
  rightFilename: string;
}): Promise<CompareAnalysis> {
  const cacheKey = `${hashBuffer(leftBuffer)}::${hashBuffer(rightBuffer)}`;
  const cached = COMPARE_ANALYSIS_CACHE.get(cacheKey);
  if (cached) {
    return cached;
  }

  const leftPages = await extractDocumentText(leftBuffer, leftFilename);
  const rightPages = await extractDocumentText(rightBuffer, rightFilename);
  const leftLines = normalizeLines(leftPages.join("\n"));
  const rightLines = normalizeLines(rightPages.join("\n"));
  const leftOnly = leftLines.filter((line) => !rightLines.includes(line));
  const rightOnly = rightLines.filter((line) => !leftLines.includes(line));
  const identical =
    leftOnly.length === 0 &&
    rightOnly.length === 0 &&
    leftPages.length === rightPages.length;

  const tokenize = (line: string) =>
    line
      .toLowerCase()
      .replace(/[^\p{L}\p{N}\s]/gu, " ")
      .split(/\s+/)
      .filter(Boolean);

  const similarity = (left: string, right: string) => {
    if (left === right) {
      return 1;
    }

    const leftTokens = tokenize(left);
    const rightTokens = tokenize(right);

    if (leftTokens.length === 0 || rightTokens.length === 0) {
      return 0;
    }

    const leftSet = new Set(leftTokens);
    const rightSet = new Set(rightTokens);
    const intersection = [...leftSet].filter((token) => rightSet.has(token)).length;
    const union = new Set([...leftSet, ...rightSet]).size;
    const overlapScore = union === 0 ? 0 : intersection / union;
    const lengthScore =
      Math.min(left.length, right.length) / Math.max(left.length, right.length);

    return overlapScore * 0.72 + lengthScore * 0.28;
  };

  const remainingRight = [...rightOnly];
  const changedPairs: Array<{ left: string; right: string; score: number }> = [];
  const leftExclusive: string[] = [];

  for (const line of leftOnly) {
    let bestIndex = -1;
    let bestScore = 0;

    for (let index = 0; index < remainingRight.length; index += 1) {
      const score = similarity(line, remainingRight[index]);
      if (score > bestScore) {
        bestScore = score;
        bestIndex = index;
      }
    }

    if (bestIndex >= 0 && bestScore >= 0.34) {
      changedPairs.push({
        left: line,
        right: remainingRight[bestIndex],
        score: bestScore,
      });
      remainingRight.splice(bestIndex, 1);
      continue;
    }

    leftExclusive.push(line);
  }

  const rightExclusive = remainingRight;
  const highlightedRows = [
    ...changedPairs.slice(0, 12).map((pair) => ({
      after: summarizePlainText(pair.right, 120),
      before: summarizePlainText(pair.left, 120),
      note: pair.score >= 0.58 ? "Updated wording" : "Likely revised content",
      status: "Changed",
    })),
    ...leftExclusive.slice(0, 6).map((line) => ({
      after: "—",
      before: summarizePlainText(line, 120),
      note: "Present only in File A",
      status: "Only in A",
    })),
    ...rightExclusive.slice(0, 6).map((line) => ({
      after: summarizePlainText(line, 120),
      before: "—",
      note: "Present only in File B",
      status: "Only in B",
    })),
  ];

  const detailReport = [
    "# Compare PDF Report",
    "",
    `File A: ${leftFilename}`,
    `File B: ${rightFilename}`,
    "",
    "## Snapshot",
    "",
    "| Metric | File A | File B |",
    "| --- | --- | --- |",
    `| Pages | ${leftPages.length} | ${rightPages.length} |`,
    `| Normalized compare | ${identical ? "Identical" : "Different"} | ${identical ? "Identical" : "Different"} |`,
    `| Changed pairs | ${changedPairs.length} | ${changedPairs.length} |`,
    `| Only in A | ${leftExclusive.length} | — |`,
    `| Only in B | — | ${rightExclusive.length} |`,
    "",
    "## Highlighted changes",
    "",
    "| Status | File A | File B | Note |",
    "| --- | --- | --- | --- |",
    ...(highlightedRows.length > 0
      ? highlightedRows.map(
          (row) => `| ${row.status} | ${row.before} | ${row.after} | ${row.note} |`,
        )
      : ["| Identical | No notable text changes | No notable text changes | Both files look identical after normalized compare |"]),
    "",
    "## Only in File A",
    ...(leftExclusive.length > 0 ? leftExclusive.slice(0, 18).map((line) => `- ${line}`) : ["- None"]),
    "",
    "## Only in File B",
    ...(rightExclusive.length > 0 ? rightExclusive.slice(0, 18).map((line) => `- ${line}`) : ["- None"]),
  ].join("\n");

  let report = detailReport;

  try {
    const { apiKey, fallbackModel, model } = resolveMiniMaxConfig();
    const executiveSummary = await callMiniMax({
      apiKey,
      fallbackModel,
      maxTokens: 1000,
      model,
      system:
        "You compare two PDF documents and write only a short executive summary in professional Bahasa Indonesia using polished Markdown. Keep it concise, useful, and do not repeat detailed tables. Never use code fences.",
      user: `Gunakan data compare berikut untuk membuat executive summary yang singkat, jelas, dan mudah dibaca. Fokus pada perubahan paling penting saja.\n\n${detailReport}`,
    });

    report = [
      "# Compare PDF Report",
      "",
      executiveSummary,
      "",
      "---",
      "",
      detailReport.replace(/^# Compare PDF Report\s*\n*/u, ""),
    ].join("\n");
  } catch {
    // Keep the deterministic compare report when AI config is unavailable.
  }

  return rememberCacheValue(COMPARE_ANALYSIS_CACHE, cacheKey, {
    detailReport,
    highlightedRows,
    identical,
    leftPages,
    report,
    rightPages,
  });
}

export async function comparePdfFiles({
  leftBuffer,
  leftFilename,
  rightBuffer,
  rightFilename,
}: {
  leftBuffer: Buffer;
  leftFilename: string;
  rightBuffer: Buffer;
  rightFilename: string;
}): Promise<TextArtifact> {
  const analysis = await buildCompareAnalysis({
    leftBuffer,
    leftFilename,
    rightBuffer,
    rightFilename,
  });

  return createPdfArtifact({
    filename: `${fileStem(leftFilename)}-vs-${fileStem(rightFilename)}.pdf`,
    text: analysis.detailReport,
    title: `Perbandingan ${fileStem(leftFilename)} vs ${fileStem(rightFilename)}`,
  });
}

export async function answerDocumentQuestionWithMiniMax({
  answerLanguage = "Bahasa Indonesia",
  buffer,
  filename,
  history = [],
  question,
}: {
  answerLanguage?: string;
  buffer: Buffer;
  filename: string;
  history?: AiChatMessage[];
  question: string;
}): Promise<AiChatResponse> {
  const { apiKey, fallbackModel, model } = resolveMiniMaxConfig();
  const pages = await extractDocumentText(buffer, filename);
  const sections = buildDocumentSections(pages);

  if (sections.length === 0) {
    throw new Error("Tidak ada teks dokumen yang bisa dipakai untuk chat.");
  }

  const relevantSections = selectRelevantSections(sections, question);
  const historyPrompt = formatHistoryForPrompt(history);
  const answer = await callMiniMax({
    apiKey,
    fallbackModel,
    maxTokens: 1400,
    model,
    system:
      "You answer questions about the user's document using only the provided context. Respond in polished Markdown, stay grounded in the document, and cite page labels like (p. 2) when page references are available. If the answer is not clearly supported by the context, say so briefly. Never use code fences.",
    user: [
      `Document: ${filename}`,
      `Answer language: ${answerLanguage}`,
      historyPrompt ? `Conversation so far:\n${historyPrompt}` : "",
      `Question:\n${question}`,
      "",
      "Relevant document context:",
      serializeSections(relevantSections),
    ]
      .filter(Boolean)
      .join("\n\n"),
  });

  return {
    answer,
    citations: buildCitations(relevantSections),
  };
}

export async function streamDocumentQuestionWithMiniMax({
  answerLanguage = "Bahasa Indonesia",
  buffer,
  filename,
  history = [],
  question,
}: {
  answerLanguage?: string;
  buffer: Buffer;
  filename: string;
  history?: AiChatMessage[];
  question: string;
}): Promise<PreparedAiStream> {
  const { apiKey, fallbackModel, model } = resolveMiniMaxConfig();
  const pages = await extractDocumentText(buffer, filename);
  const sections = buildDocumentSections(pages);

  if (sections.length === 0) {
    throw new Error("Tidak ada teks dokumen yang bisa dipakai untuk chat.");
  }

  const relevantSections = selectRelevantSections(sections, question);
  const historyPrompt = formatHistoryForPrompt(history);

  return {
    citations: buildCitations(relevantSections),
    stream: streamMiniMax({
      apiKey,
      fallbackModel,
      maxTokens: 1400,
      model,
      system:
        "You answer questions about the user's document using only the provided context. Respond in polished Markdown, stay grounded in the document, and cite page labels like (p. 2) when page references are available. If the answer is not clearly supported by the context, say so briefly. Never use code fences.",
      user: [
        `Document: ${filename}`,
        `Answer language: ${answerLanguage}`,
        historyPrompt ? `Conversation so far:\n${historyPrompt}` : "",
        `Question:\n${question}`,
        "",
        "Relevant document context:",
        serializeSections(relevantSections),
      ]
        .filter(Boolean)
        .join("\n\n"),
    }),
  };
}

export async function answerCompareQuestionWithMiniMax({
  history = [],
  leftBuffer,
  leftFilename,
  question,
  rightBuffer,
  rightFilename,
}: {
  history?: AiChatMessage[];
  leftBuffer: Buffer;
  leftFilename: string;
  question: string;
  rightBuffer: Buffer;
  rightFilename: string;
}): Promise<AiChatResponse> {
  const { apiKey, fallbackModel, model } = resolveMiniMaxConfig();
  const analysis = await buildCompareAnalysis({
    leftBuffer,
    leftFilename,
    rightBuffer,
    rightFilename,
  });
  const contextSections: ContextSection[] = [
    ...analysis.highlightedRows.map((row, index) => ({
      label: `Change ${index + 1}`,
      text: `Status: ${row.status}\nFile A: ${row.before}\nFile B: ${row.after}\nNote: ${row.note}`,
    })),
    ...analysis.leftPages.map((page, index) => ({
      label: `File A · p. ${index + 1}`,
      text: page,
    })),
    ...analysis.rightPages.map((page, index) => ({
      label: `File B · p. ${index + 1}`,
      text: page,
    })),
    {
      label: "Executive report",
      text: analysis.report,
    },
  ].filter((section) => section.text.trim().length > 0);
  const historyPrompt = formatHistoryForPrompt(history);
  const relevantSections = selectRelevantSections(contextSections, question, 11000);
  const answer = await callMiniMax({
    apiKey,
    fallbackModel,
    maxTokens: 1400,
    model,
    system:
      "You help the user understand differences between two documents. Answer in polished Markdown, focus on what changed, and refer to File A or File B explicitly. Use only the provided compare context, and if a detail is unclear say so. Never use code fences.",
    user: [
      `File A: ${leftFilename}`,
      `File B: ${rightFilename}`,
      historyPrompt ? `Conversation so far:\n${historyPrompt}` : "",
      `Question:\n${question}`,
      "",
      "Relevant compare context:",
      serializeSections(relevantSections),
    ]
      .filter(Boolean)
      .join("\n\n"),
  });

  return {
    answer,
    citations: buildCitations(relevantSections),
  };
}

export async function streamCompareQuestionWithMiniMax({
  history = [],
  leftBuffer,
  leftFilename,
  question,
  rightBuffer,
  rightFilename,
}: {
  history?: AiChatMessage[];
  leftBuffer: Buffer;
  leftFilename: string;
  question: string;
  rightBuffer: Buffer;
  rightFilename: string;
}): Promise<PreparedAiStream> {
  const { apiKey, fallbackModel, model } = resolveMiniMaxConfig();
  const analysis = await buildCompareAnalysis({
    leftBuffer,
    leftFilename,
    rightBuffer,
    rightFilename,
  });
  const contextSections: ContextSection[] = [
    ...analysis.highlightedRows.map((row, index) => ({
      label: `Change ${index + 1}`,
      text: `Status: ${row.status}\nFile A: ${row.before}\nFile B: ${row.after}\nNote: ${row.note}`,
    })),
    ...analysis.leftPages.map((page, index) => ({
      label: `File A · p. ${index + 1}`,
      text: page,
    })),
    ...analysis.rightPages.map((page, index) => ({
      label: `File B · p. ${index + 1}`,
      text: page,
    })),
    {
      label: "Executive report",
      text: analysis.report,
    },
  ].filter((section) => section.text.trim().length > 0);
  const historyPrompt = formatHistoryForPrompt(history);
  const relevantSections = selectRelevantSections(contextSections, question, 11000);

  return {
    citations: buildCitations(relevantSections),
    stream: streamMiniMax({
      apiKey,
      fallbackModel,
      maxTokens: 1400,
      model,
      system:
        "You help the user understand differences between two documents. Answer in polished Markdown, focus on what changed, and refer to File A or File B explicitly. Use only the provided compare context, and if a detail is unclear say so. Never use code fences.",
      user: [
        `File A: ${leftFilename}`,
        `File B: ${rightFilename}`,
        historyPrompt ? `Conversation so far:\n${historyPrompt}` : "",
        `Question:\n${question}`,
        "",
        "Relevant compare context:",
        serializeSections(relevantSections),
      ]
        .filter(Boolean)
        .join("\n\n"),
    }),
  };
}
