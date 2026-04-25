import { execFile } from "node:child_process";
import {
  access,
  mkdtemp,
  mkdir,
  readdir,
  readFile,
  rm,
  writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import {
  degrees,
  PDFDocument,
  rgb,
  StandardFonts,
} from "pdf-lib";
import { PDFParse } from "pdf-parse";
import PptxGenJS from "pptxgenjs";
import sharp from "sharp";
import * as XLSX from "xlsx";
import { sanitizeFilename } from "../nisn";
import { commandExists, mergePdfBuffers } from "./document-tools";

const execFileAsync = promisify(execFile);
const sofficeCandidates = [
  "/Applications/LibreOffice.app/Contents/MacOS/soffice",
  "/Applications/LibreOffice.app/Contents/MacOS/soffice.bin",
];

type BinaryFile = {
  name: string;
  buffer: Buffer;
  pageNumber?: number;
};

type PositionedWord = {
  height: number;
  left: number;
  page: number;
  text: string;
  top: number;
  width: number;
};

type SignatureSource =
  | {
      buffer: Buffer;
      kind: "draw" | "image";
    }
  | {
      kind: "text";
      text: string;
    };

function fileStem(filename: string) {
  return sanitizeFilename(path.parse(filename).name);
}

function extname(filename: string) {
  return path.extname(filename).toLowerCase();
}

function median(values: number[]) {
  if (values.length === 0) {
    return 0;
  }

  const sorted = [...values].sort((left, right) => left - right);
  const middle = Math.floor(sorted.length / 2);

  if (sorted.length % 2 === 1) {
    return sorted[middle];
  }

  return (sorted[middle - 1] + sorted[middle]) / 2;
}

function normalizeCellText(text: string) {
  return text.replace(/\s+/g, " ").trim();
}

function coerceWorksheetCell(value: string) {
  const normalized = value.trim();

  if (
    /^-?(?:0|[1-9]\d*)(?:[.,]\d+)?$/.test(normalized) &&
    !/^0\d+/.test(normalized)
  ) {
    const numeric = Number.parseFloat(normalized.replace(",", "."));
    if (Number.isFinite(numeric)) {
      return numeric;
    }
  }

  return normalized;
}

function groupWordsIntoVisualRows(words: PositionedWord[]) {
  if (words.length === 0) {
    return [];
  }

  const rowTolerance = Math.max(4, median(words.map((word) => word.height)) * 0.72);
  const sorted = [...words].sort((left, right) => {
    if (Math.abs(left.top - right.top) > rowTolerance) {
      return left.top - right.top;
    }
    return left.left - right.left;
  });

  const rows: Array<{ centerY: number; words: PositionedWord[] }> = [];

  for (const word of sorted) {
    const centerY = word.top + word.height / 2;
    const lastRow = rows.at(-1);

    if (!lastRow || Math.abs(lastRow.centerY - centerY) > rowTolerance) {
      rows.push({ centerY, words: [word] });
      continue;
    }

    lastRow.words.push(word);
    lastRow.centerY = (lastRow.centerY * (lastRow.words.length - 1) + centerY) / lastRow.words.length;
  }

  return rows.map((row) => row.words.sort((left, right) => left.left - right.left));
}

function buildColumnAnchors(rows: PositionedWord[][]) {
  const heights = rows.flatMap((row) => row.map((word) => word.height));
  const anchorTolerance = Math.max(14, median(heights) * 0.92);
  const gapThreshold = Math.max(16, median(heights) * 1.35);
  const clusters: Array<{ count: number; sum: number }> = [];

  for (const row of rows) {
    for (let index = 0; index < row.length; index += 1) {
      const word = row[index];
      const previous = row[index - 1];
      const gap = previous ? word.left - (previous.left + previous.width) : Number.POSITIVE_INFINITY;
      const shouldStartCell = index === 0 || gap >= gapThreshold;

      if (!shouldStartCell) {
        continue;
      }

      const cluster = clusters.find(
        (candidate) => Math.abs(candidate.sum / candidate.count - word.left) <= anchorTolerance,
      );

      if (cluster) {
        cluster.sum += word.left;
        cluster.count += 1;
        continue;
      }

      clusters.push({ count: 1, sum: word.left });
    }
  }

  const minimumFrequency = Math.max(1, Math.floor(rows.length * 0.24));
  const anchors = clusters
    .filter((cluster) => cluster.count >= minimumFrequency)
    .map((cluster) => cluster.sum / cluster.count)
    .sort((left, right) => left - right);

  return anchors.length > 0 ? anchors : [0];
}

function buildTableRowsFromWords(words: PositionedWord[]) {
  const rows = groupWordsIntoVisualRows(words);
  if (rows.length === 0) {
    return [];
  }

  const anchors = buildColumnAnchors(rows);
  const hasTableShape =
    anchors.length > 1 &&
    rows.filter((row) => row.length > 1).length >= 2;

  if (!hasTableShape) {
    return [];
  }

  const boundaries = anchors.map((anchor, index) => {
    const nextAnchor = anchors[index + 1];
    return nextAnchor ? (anchor + nextAnchor) / 2 : Number.POSITIVE_INFINITY;
  });

  return rows
    .map((row) => {
      const cells = Array.from({ length: anchors.length }, () => [] as string[]);

      for (const word of row) {
        const centerX = word.left + word.width / 2;
        const cellIndex = boundaries.findIndex((boundary) => centerX < boundary);
        const resolvedIndex = cellIndex === -1 ? anchors.length - 1 : cellIndex;
        cells[resolvedIndex].push(word.text);
      }

      const normalized = cells.map((cell) => normalizeCellText(cell.join(" ")));
      while (normalized.length > 1 && normalized.at(-1) === "") {
        normalized.pop();
      }
      return normalized.map(coerceWorksheetCell);
    })
    .filter((row) => row.some((cell) => `${cell}`.trim().length > 0));
}

export function extractTableRowsFromTsv(tsv: string) {
  const normalized = tsv.trim();
  if (!normalized) {
    return [];
  }

  const [headerLine, ...lines] = normalized.split(/\r?\n/);
  const headers = headerLine.split("\t");
  const lookup = new Map(headers.map((header, index) => [header, index]));
  const pageIndex = lookup.get("page_num");
  const leftIndex = lookup.get("left");
  const topIndex = lookup.get("top");
  const widthIndex = lookup.get("width");
  const heightIndex = lookup.get("height");
  const textIndex = lookup.get("text");

  if (
    pageIndex === undefined ||
    leftIndex === undefined ||
    topIndex === undefined ||
    widthIndex === undefined ||
    heightIndex === undefined ||
    textIndex === undefined
  ) {
    return [];
  }

  const pageWords = new Map<number, PositionedWord[]>();

  for (const line of lines) {
    if (!line.trim()) {
      continue;
    }

    const parts = line.split("\t");
    if (parts.length < headers.length) {
      continue;
    }

    const word = normalizeCellText(parts.slice(textIndex).join("\t"));
    if (!word) {
      continue;
    }

    const page = Number.parseInt(parts[pageIndex] ?? "", 10);
    const left = Number.parseFloat(parts[leftIndex] ?? "");
    const top = Number.parseFloat(parts[topIndex] ?? "");
    const width = Number.parseFloat(parts[widthIndex] ?? "");
    const height = Number.parseFloat(parts[heightIndex] ?? "");

    if (![page, left, top, width, height].every((value) => Number.isFinite(value))) {
      continue;
    }

    const collection = pageWords.get(page) ?? [];
    collection.push({ height, left, page, text: word, top, width });
    pageWords.set(page, collection);
  }

  return [...pageWords.entries()]
    .sort(([left], [right]) => left - right)
    .map(([pageNumber, words]) => ({
      pageNumber,
      rows: buildTableRowsFromWords(words),
    }));
}

async function extractPdfTableRows(buffer: Buffer, filename: string) {
  if (!(await commandExists("pdftotext"))) {
    return [];
  }

  return withTempDir("pdf-to-tsv-", async (dir) => {
    const inputPath = path.join(dir, `${fileStem(filename)}.pdf`);
    const outputPath = path.join(dir, `${fileStem(filename)}.tsv`);
    await writeFile(inputPath, buffer);
    await execFileAsync("pdftotext", ["-tsv", "-nopgbrk", "-enc", "UTF-8", inputPath, outputPath]);
    const tsv = await readFile(outputPath, "utf8");
    return extractTableRowsFromTsv(tsv);
  }).catch(() => []);
}

function buildFallbackRows(page: string) {
  return page
    .split("\n")
    .map((line) => line.trimEnd())
    .filter((line) => line.length > 0)
    .map((line) => line.split(/\s{2,}/).map(coerceWorksheetCell));
}

export async function previewPdfTables(
  buffer: Buffer,
  filename: string,
  options?: {
    maxPages?: number;
    maxRows?: number;
  },
) {
  const maxPages = options?.maxPages ?? 2;
  const maxRows = options?.maxRows ?? 8;
  const pages = await extractPdfTextPages(buffer, filename);
  const tablePages = await extractPdfTableRows(buffer, filename);
  const tableLookup = new Map(tablePages.map((page) => [page.pageNumber, page.rows]));

  return pages.slice(0, maxPages).map((page, index) => {
    const extractedRows = tableLookup.get(index + 1) ?? [];
    const rows =
      extractedRows.filter((row) => row.filter((cell) => `${cell}`.trim().length > 0).length > 1).length >= 2
        ? extractedRows
        : buildFallbackRows(page);

    return {
      pageNumber: index + 1,
      rows: rows.slice(0, maxRows).map((row) => row.map((cell) => `${cell}`)),
    };
  });
}

async function withTempDir<T>(prefix: string, run: (dir: string) => Promise<T>) {
  const dir = await mkdtemp(path.join(tmpdir(), prefix));

  try {
    return await run(dir);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

async function resolveSofficePath() {
  if (await commandExists("soffice")) {
    return "soffice";
  }

  for (const candidate of sofficeCandidates) {
    try {
      await access(candidate);
      return candidate;
    } catch {
      // Try the next known macOS installation path.
    }
  }

  return null;
}

export function parsePageSelection(input: string, pageCount: number) {
  const trimmed = input.trim();

  if (!trimmed) {
    throw new Error("Masukkan nomor halaman terlebih dahulu.");
  }

  if (trimmed.toLowerCase() === "all") {
    return Array.from({ length: pageCount }, (_, index) => index);
  }

  const tokens = trimmed
    .split(",")
    .map((part) => part.trim())
    .filter(Boolean);

  if (tokens.length === 0) {
    throw new Error("Format halaman tidak terbaca.");
  }

  const selection: number[] = [];

  for (const token of tokens) {
    const singleMatch = token.match(/^\d+$/);
    if (singleMatch) {
      const page = Number.parseInt(token, 10);
      if (page < 1 || page > pageCount) {
        throw new Error(`Halaman ${page} di luar total ${pageCount} halaman.`);
      }
      selection.push(page - 1);
      continue;
    }

    const rangeMatch = token.match(/^(\d+)\s*-\s*(\d+)$/);
    if (rangeMatch) {
      const start = Number.parseInt(rangeMatch[1], 10);
      const end = Number.parseInt(rangeMatch[2], 10);

      if (start < 1 || end < 1 || start > pageCount || end > pageCount) {
        throw new Error(`Rentang ${token} di luar total ${pageCount} halaman.`);
      }

      const step = start <= end ? 1 : -1;
      for (let page = start; step > 0 ? page <= end : page >= end; page += step) {
        selection.push(page - 1);
      }
      continue;
    }

    throw new Error(`Format halaman "${token}" tidak valid.`);
  }

  return Array.from(new Set(selection));
}

async function loadPdf(buffer: Buffer) {
  return PDFDocument.load(buffer, { ignoreEncryption: true });
}

export async function convertOfficeFileToPdf(buffer: Buffer, filename: string) {
  const sofficePath = await resolveSofficePath();
  if (!sofficePath) {
    throw new Error("LibreOffice (`soffice`) belum tersedia untuk konversi ke PDF.");
  }

  return withTempDir("office-to-pdf-", async (dir) => {
    const extension = extname(filename) || ".bin";
    const inputPath = path.join(dir, `${fileStem(filename)}${extension}`);
    const outputDir = path.join(dir, "out");
    await mkdir(outputDir, { recursive: true });
    await writeFile(inputPath, buffer);

    await execFileAsync(sofficePath, [
      "--headless",
      "--convert-to",
      "pdf",
      "--outdir",
      outputDir,
      inputPath,
    ]);

    const outputPath = path.join(outputDir, `${fileStem(filename)}.pdf`);
    return readFile(outputPath);
  });
}

export async function convertImagesToPdf(files: BinaryFile[]) {
  if (files.length === 0) {
    throw new Error("Belum ada gambar yang dipilih.");
  }

  const document = await PDFDocument.create();

  for (const file of files) {
    const normalized = sharp(file.buffer).rotate();
    const metadata = await normalized.metadata();
    const pngBuffer = await normalized.png().toBuffer();
    const image = await document.embedPng(pngBuffer);
    const width = metadata.width ?? image.width;
    const height = metadata.height ?? image.height;
    const page = document.addPage([width, height]);

    page.drawImage(image, {
      x: 0,
      y: 0,
      width,
      height,
    });
  }

  return Buffer.from(await document.save());
}

export async function convertPdfToImages(
  buffer: Buffer,
  filename: string,
  format: "jpg" | "png" = "jpg",
  options?: { pageNumber?: number },
) {
  if (!(await commandExists("pdftoppm"))) {
    throw new Error("Tool `pdftoppm` belum tersedia untuk mengubah PDF ke gambar.");
  }

  return withTempDir("pdf-to-image-", async (dir) => {
    const inputPath = path.join(dir, `${fileStem(filename)}.pdf`);
    const outputPrefix = path.join(dir, "page");
    await writeFile(inputPath, buffer);

    const args =
      format === "png"
        ? ["-png", inputPath, outputPrefix]
        : ["-jpeg", "-jpegopt", "quality=88", inputPath, outputPrefix];

    const targetPage = options?.pageNumber;
    if (Number.isFinite(targetPage) && (targetPage ?? 0) > 0) {
      args.unshift("-l", `${targetPage}`, "-f", `${targetPage}`);
    }

    await execFileAsync("pdftoppm", args);

    const entries = await readdir(dir);
    const suffix = format === "png" ? ".png" : ".jpg";
    const files = entries
      .filter((entry) => entry.startsWith("page-") && entry.endsWith(suffix))
      .sort((left, right) => {
        const leftPage = Number.parseInt(left.match(/page-(\d+)/)?.[1] ?? "0", 10);
        const rightPage = Number.parseInt(right.match(/page-(\d+)/)?.[1] ?? "0", 10);
        return leftPage - rightPage;
      });

    return Promise.all(
      files.map(async (entry, index) => {
        const pageNumber = Number.parseInt(entry.match(/page-(\d+)/)?.[1] ?? `${index + 1}`, 10);
        return {
          name: `${fileStem(filename)}-page-${pageNumber}${suffix}`,
          buffer: await readFile(path.join(dir, entry)),
          pageNumber,
        };
      }),
    );
  });
}

export async function splitPdfPages(buffer: Buffer, filename: string) {
  const source = await loadPdf(buffer);
  const outputs: BinaryFile[] = [];

  for (let index = 0; index < source.getPageCount(); index += 1) {
    const document = await PDFDocument.create();
    const [page] = await document.copyPages(source, [index]);
    document.addPage(page);
    outputs.push({
      name: `${fileStem(filename)}-page-${index + 1}.pdf`,
      buffer: Buffer.from(await document.save()),
    });
  }

  return outputs;
}

export async function extractPdfPages(buffer: Buffer, filename: string, selection: string) {
  const source = await loadPdf(buffer);
  const indexes = parsePageSelection(selection, source.getPageCount());
  const document = await PDFDocument.create();
  const pages = await document.copyPages(source, indexes);
  pages.forEach((page) => document.addPage(page));

  return {
    name: `${fileStem(filename)}-extract.pdf`,
    buffer: Buffer.from(await document.save()),
  };
}

export async function removePdfPages(buffer: Buffer, filename: string, selection: string) {
  const source = await loadPdf(buffer);
  const removeIndexes = new Set(parsePageSelection(selection, source.getPageCount()));
  const keepIndexes = source
    .getPageIndices()
    .filter((index) => !removeIndexes.has(index));

  if (keepIndexes.length === 0) {
    throw new Error("Semua halaman terhapus. Sisakan minimal satu halaman.");
  }

  const document = await PDFDocument.create();
  const pages = await document.copyPages(source, keepIndexes);
  pages.forEach((page) => document.addPage(page));

  return {
    name: `${fileStem(filename)}-trimmed.pdf`,
    buffer: Buffer.from(await document.save()),
  };
}

export async function organizePdfPages(buffer: Buffer, filename: string, selection: string) {
  const source = await loadPdf(buffer);
  const order = parsePageSelection(selection, source.getPageCount());
  const document = await PDFDocument.create();
  const pages = await document.copyPages(source, order);
  pages.forEach((page) => document.addPage(page));

  return {
    name: `${fileStem(filename)}-organized.pdf`,
    buffer: Buffer.from(await document.save()),
  };
}

export async function rotatePdfPages(buffer: Buffer, filename: string, degreesValue: number) {
  const document = await loadPdf(buffer);

  document.getPages().forEach((page) => {
    const current = page.getRotation().angle;
    page.setRotation(degrees(current + degreesValue));
  });

  return {
    name: `${fileStem(filename)}-rotated.pdf`,
    buffer: Buffer.from(await document.save()),
  };
}

export async function addPdfPageNumbers(
  buffer: Buffer,
  filename: string,
  position: "top" | "bottom",
  startAt: number,
) {
  const document = await loadPdf(buffer);
  const font = await document.embedFont(StandardFonts.Helvetica);

  document.getPages().forEach((page, index) => {
    const size = page.getSize();
    const fontSize = 11;
    const label = `${startAt + index}`;
    const textWidth = font.widthOfTextAtSize(label, fontSize);
    const x = (size.width - textWidth) / 2;
    const y = position === "top" ? size.height - 24 : 16;

    page.drawText(label, {
      x,
      y,
      size: fontSize,
      font,
      color: rgb(0.25, 0.25, 0.25),
    });
  });

  return {
    name: `${fileStem(filename)}-numbered.pdf`,
    buffer: Buffer.from(await document.save()),
  };
}

type WatermarkOptions = {
  angle: number;
  color: "black" | "blue" | "gray" | "red";
  opacity: number;
  position:
    | "center"
    | "top-left"
    | "top-center"
    | "top-right"
    | "bottom-left"
    | "bottom-center"
    | "bottom-right";
  scale: number;
};

export type RedactionRect = {
  height: number;
  pageNumber: number;
  width: number;
  x: number;
  y: number;
};

function resolveWatermarkColor(color: WatermarkOptions["color"]) {
  switch (color) {
    case "black":
      return rgb(0.08, 0.08, 0.08);
    case "blue":
      return rgb(0.13, 0.3, 0.7);
    case "gray":
      return rgb(0.42, 0.44, 0.48);
    default:
      return rgb(0.75, 0.1, 0.1);
  }
}

function resolveWatermarkPosition(
  position: WatermarkOptions["position"],
  pageWidth: number,
  pageHeight: number,
  textWidth: number,
  fontSize: number,
) {
  const gutterX = Math.max(30, pageWidth * 0.06);
  const gutterY = Math.max(34, pageHeight * 0.07);

  switch (position) {
    case "top-left":
      return { x: gutterX, y: pageHeight - gutterY - fontSize };
    case "top-center":
      return { x: (pageWidth - textWidth) / 2, y: pageHeight - gutterY - fontSize };
    case "top-right":
      return { x: pageWidth - textWidth - gutterX, y: pageHeight - gutterY - fontSize };
    case "bottom-left":
      return { x: gutterX, y: gutterY };
    case "bottom-center":
      return { x: (pageWidth - textWidth) / 2, y: gutterY };
    case "bottom-right":
      return { x: pageWidth - textWidth - gutterX, y: gutterY };
    default:
      return { x: (pageWidth - textWidth) / 2, y: pageHeight / 2 };
  }
}

export async function addPdfWatermark(
  buffer: Buffer,
  filename: string,
  text: string,
  options: WatermarkOptions,
) {
  const document = await loadPdf(buffer);
  const font = await document.embedFont(StandardFonts.HelveticaBold);
  const color = resolveWatermarkColor(options.color);

  document.getPages().forEach((page) => {
    const size = page.getSize();
    const fontSize = Math.max(22, Math.min(size.width, size.height) * options.scale);
    const textWidth = font.widthOfTextAtSize(text, fontSize);
    const placement = resolveWatermarkPosition(
      options.position,
      size.width,
      size.height,
      textWidth,
      fontSize,
    );

    page.drawText(text, {
      x: placement.x,
      y: placement.y,
      size: fontSize,
      font,
      color,
      opacity: options.opacity,
      rotate: degrees(options.angle),
    });
  });

  return {
    name: `${fileStem(filename)}-watermarked.pdf`,
    buffer: Buffer.from(await document.save()),
  };
}

export async function cropPdfPages(buffer: Buffer, filename: string, marginPercent: number) {
  const document = await loadPdf(buffer);

  document.getPages().forEach((page) => {
    const size = page.getSize();
    const xMargin = size.width * (marginPercent / 100);
    const yMargin = size.height * (marginPercent / 100);
    const nextWidth = Math.max(72, size.width - xMargin * 2);
    const nextHeight = Math.max(72, size.height - yMargin * 2);

    page.setCropBox(xMargin, yMargin, nextWidth, nextHeight);
  });

  return {
    name: `${fileStem(filename)}-cropped.pdf`,
    buffer: Buffer.from(await document.save()),
  };
}

export async function redactPdfAreas(
  buffer: Buffer,
  filename: string,
  redactions: RedactionRect[],
) {
  const document = await loadPdf(buffer);

  if (redactions.length === 0) {
    throw new Error("Tambahkan minimal satu area redact.");
  }

  for (const redaction of redactions) {
    const page = document.getPage(redaction.pageNumber - 1);
    if (!page) {
      continue;
    }

    const { width, height } = page.getSize();
    const rectWidth = Math.max(10, width * redaction.width);
    const rectHeight = Math.max(10, height * redaction.height);
    const x = width * redaction.x;
    const y = height * (1 - redaction.y - redaction.height);

    page.drawRectangle({
      x,
      y,
      width: rectWidth,
      height: rectHeight,
      color: rgb(0, 0, 0),
      opacity: 1,
    });
  }

  return {
    name: `${fileStem(filename)}-redacted.pdf`,
    buffer: Buffer.from(await document.save()),
  };
}

export async function repairPdfBuffer(buffer: Buffer, filename: string) {
  if (await commandExists("qpdf")) {
    try {
      return await withTempDir("repair-pdf-", async (dir) => {
        const inputPath = path.join(dir, `${fileStem(filename)}.pdf`);
        const outputPath = path.join(dir, `${fileStem(filename)}-repaired.pdf`);
        await writeFile(inputPath, buffer);
        await execFileAsync("qpdf", ["--linearize", inputPath, outputPath]);

        return {
          name: `${fileStem(filename)}-repaired.pdf`,
          buffer: await readFile(outputPath),
        };
      });
    } catch {
      // Fallback to load/save below.
    }
  }

  const document = await loadPdf(buffer);
  return {
    name: `${fileStem(filename)}-repaired.pdf`,
    buffer: Buffer.from(await document.save()),
  };
}

export async function protectPdfBuffer(buffer: Buffer, filename: string, password: string) {
  if (!(await commandExists("qpdf"))) {
    throw new Error("Tool `qpdf` belum tersedia untuk melindungi PDF.");
  }

  return withTempDir("protect-pdf-", async (dir) => {
    const inputPath = path.join(dir, `${fileStem(filename)}.pdf`);
    const outputPath = path.join(dir, `${fileStem(filename)}-protected.pdf`);
    await writeFile(inputPath, buffer);

    await execFileAsync("qpdf", [
      "--encrypt",
      password,
      password,
      "256",
      "--",
      inputPath,
      outputPath,
    ]);

    return {
      name: `${fileStem(filename)}-protected.pdf`,
      buffer: await readFile(outputPath),
    };
  });
}

export async function unlockPdfBuffer(buffer: Buffer, filename: string, password: string) {
  if (!(await commandExists("qpdf"))) {
    throw new Error("Tool `qpdf` belum tersedia untuk membuka proteksi PDF.");
  }

  return withTempDir("unlock-pdf-", async (dir) => {
    const inputPath = path.join(dir, `${fileStem(filename)}.pdf`);
    const outputPath = path.join(dir, `${fileStem(filename)}-unlocked.pdf`);
    await writeFile(inputPath, buffer);

    await execFileAsync("qpdf", [
      `--password=${password}`,
      "--decrypt",
      inputPath,
      outputPath,
    ]);

    return {
      name: `${fileStem(filename)}-unlocked.pdf`,
      buffer: await readFile(outputPath),
    };
  });
}

export async function convertPdfToPdfa(buffer: Buffer, filename: string) {
  if (!(await commandExists("gs"))) {
    throw new Error("Ghostscript (`gs`) belum tersedia untuk konversi PDF/A.");
  }

  return withTempDir("pdf-to-pdfa-", async (dir) => {
    const inputPath = path.join(dir, `${fileStem(filename)}.pdf`);
    const outputPath = path.join(dir, `${fileStem(filename)}-pdfa.pdf`);
    await writeFile(inputPath, buffer);

    await execFileAsync("gs", [
      "-dPDFA=2",
      "-dBATCH",
      "-dNOPAUSE",
      "-dNOOUTERSAVE",
      "-sProcessColorModel=DeviceRGB",
      "-sDEVICE=pdfwrite",
      "-sPDFACompatibilityPolicy=1",
      `-sOutputFile=${outputPath}`,
      inputPath,
    ]);

    return {
      name: `${fileStem(filename)}-pdfa.pdf`,
      buffer: await readFile(outputPath),
    };
  });
}

export async function ocrPdfBuffer(buffer: Buffer, filename: string) {
  if (!(await commandExists("pdftoppm")) || !(await commandExists("tesseract"))) {
    throw new Error("OCR butuh `pdftoppm` dan `tesseract` di mesin ini.");
  }

  return withTempDir("ocr-pdf-", async (dir) => {
    const inputPath = path.join(dir, `${fileStem(filename)}.pdf`);
    const imagePrefix = path.join(dir, "page");
    await writeFile(inputPath, buffer);

    await execFileAsync("pdftoppm", ["-png", inputPath, imagePrefix]);
    const entries = await readdir(dir);
    const pageImages = entries
      .filter((entry) => entry.startsWith("page-") && entry.endsWith(".png"))
      .sort((left, right) => {
        const leftPage = Number.parseInt(left.match(/page-(\d+)/)?.[1] ?? "0", 10);
        const rightPage = Number.parseInt(right.match(/page-(\d+)/)?.[1] ?? "0", 10);
        return leftPage - rightPage;
      });

    if (pageImages.length === 0) {
      throw new Error("Halaman PDF tidak berhasil dirender untuk OCR.");
    }

    const pagePdfs: BinaryFile[] = [];
    for (let index = 0; index < pageImages.length; index += 1) {
      const imagePath = path.join(dir, pageImages[index]);
      const outputBase = path.join(dir, `ocr-page-${index + 1}`);
      await execFileAsync("tesseract", [imagePath, outputBase, "pdf"]);
      pagePdfs.push({
        name: `ocr-page-${index + 1}.pdf`,
        buffer: await readFile(`${outputBase}.pdf`),
      });
    }

    const merged = await mergePdfBuffers(pagePdfs);
    return {
      name: `${fileStem(filename)}-ocr.pdf`,
      buffer: merged,
    };
  });
}

export async function extractPdfTextPages(buffer: Buffer, filename: string) {
  if (await commandExists("pdftotext")) {
    const rawText = await withTempDir("pdf-text-pages-", async (dir) => {
      const inputPath = path.join(dir, `${fileStem(filename)}.pdf`);
      const outputPath = path.join(dir, `${fileStem(filename)}.txt`);
      await writeFile(inputPath, buffer);
      await execFileAsync("pdftotext", ["-layout", "-enc", "UTF-8", inputPath, outputPath]);
      return readFile(outputPath, "utf8");
    }).catch(() => "");

    const pages = rawText
      .split("\f")
      .map((page) => page.replace(/\r\n/g, "\n").trim())
      .filter(Boolean);

    if (pages.length > 0) {
      return pages;
    }
  }

  const parser = new PDFParse({ data: new Uint8Array(buffer) });
  const textResult = await parser.getText();
  await parser.destroy();
  return [textResult.text || ""];
}

export async function convertPdfToPowerPoint(buffer: Buffer, filename: string) {
  const pageImages = await convertPdfToImages(buffer, filename, "png");
  const presentation = new PptxGenJS();
  presentation.layout = "LAYOUT_WIDE";
  presentation.author = "LENIEKY";
  presentation.company = "LENIEKY";
  presentation.subject = "PDF to PowerPoint";
  presentation.title = fileStem(filename);

  const slideWidth = 13.333;
  const slideHeight = 7.5;

  for (const image of pageImages) {
    const slide = presentation.addSlide();
    slide.background = { color: "F5F5F5" };

    const metadata = await sharp(image.buffer).metadata();
    const width = metadata.width ?? 1;
    const height = metadata.height ?? 1;
    const ratio = Math.min(slideWidth / width, slideHeight / height);
    const targetWidth = width * ratio;
    const targetHeight = height * ratio;

    slide.addImage({
      data: `data:image/png;base64,${image.buffer.toString("base64")}`,
      h: targetHeight,
      w: targetWidth,
      x: (slideWidth - targetWidth) / 2,
      y: (slideHeight - targetHeight) / 2,
    });
  }

  const output = await presentation.write({ outputType: "nodebuffer" });
  const outputBuffer =
    Buffer.isBuffer(output)
      ? output
      : output instanceof Uint8Array
        ? Buffer.from(output)
        : output instanceof ArrayBuffer
          ? Buffer.from(new Uint8Array(output))
          : typeof output === "string"
            ? Buffer.from(output)
            : Buffer.from(new Uint8Array(await output.arrayBuffer()));
  return {
    name: `${fileStem(filename)}.pptx`,
    buffer: outputBuffer,
  };
}

export async function convertPdfToExcel(buffer: Buffer, filename: string) {
  const workbook = XLSX.utils.book_new();
  const pages = await extractPdfTextPages(buffer, filename);
  const tablePages = await extractPdfTableRows(buffer, filename);
  const tableLookup = new Map(tablePages.map((page) => [page.pageNumber, page.rows]));

  pages.forEach((page, index) => {
    const extractedRows = tableLookup.get(index + 1) ?? [];
    const rows =
      extractedRows.filter((row) => row.filter((cell) => `${cell}`.trim().length > 0).length > 1).length >= 2
        ? extractedRows
        : buildFallbackRows(page);

    const worksheet = XLSX.utils.aoa_to_sheet(
      rows.length > 0 ? rows : [["No tabular text detected on this page."]],
    );
    const columnCount = rows.reduce((largest, row) => Math.max(largest, row.length), 0);
    if (columnCount > 0) {
      worksheet["!cols"] = Array.from({ length: columnCount }, (_, columnIndex) => {
        const width = rows.reduce((largest, row) => {
          const cell = row[columnIndex];
          return Math.max(largest, `${cell ?? ""}`.length);
        }, 8);

        return {
          wch: Math.min(Math.max(width + 2, 10), 42),
        };
      });
    }
    XLSX.utils.book_append_sheet(workbook, worksheet, `Page ${index + 1}`);
  });

  const output = XLSX.write(workbook, { bookType: "xlsx", type: "buffer" });
  return {
    name: `${fileStem(filename)}.xlsx`,
    buffer: Buffer.from(output),
  };
}

export async function signPdfVisually({
  filename,
  pageNumber,
  pageSelection,
  pageScope = "current",
  pdfBuffer,
  opacity,
  placement,
  position,
  rotation,
  scale,
  signature,
  includeDate = true,
  dateLabel,
}: {
  dateLabel?: string;
  filename: string;
  includeDate?: boolean;
  opacity?: number;
  pageNumber: number;
  pageScope?: "all" | "current" | "custom";
  pageSelection?: string;
  pdfBuffer: Buffer;
  placement?: {
    x: number;
    y: number;
  };
  position: "bottom-right" | "bottom-left" | "top-right" | "top-left";
  rotation?: number;
  scale?: number;
  signature: SignatureSource;
}) {
  const document = await loadPdf(pdfBuffer);
  const pageCount = Math.max(document.getPageCount(), 1);
  const margin = 24;
  const dateText =
    includeDate
      ? dateLabel?.trim() ||
        new Intl.DateTimeFormat("id-ID", {
          day: "2-digit",
          month: "long",
          year: "numeric",
        }).format(new Date())
      : "";
  const dateFont = await document.embedFont(StandardFonts.Helvetica);
  const scaleFactor = Math.min(Math.max(scale ?? 1, 0.72), 1.9);
  const opacityValue = Math.min(Math.max(opacity ?? 1, 0.28), 1);
  const rotationValue = Math.min(Math.max(rotation ?? 0, -24), 24);

  const targetIndexes =
    pageScope === "all"
      ? Array.from({ length: pageCount }, (_, index) => index)
      : pageScope === "custom"
        ? parsePageSelection(pageSelection ?? "", pageCount)
        : [
            Math.min(
              Math.max(pageNumber - 1, 0),
              Math.max(pageCount - 1, 0),
            ),
          ];

  if (targetIndexes.length === 0) {
    throw new Error("Belum ada halaman yang dipilih untuk ditandatangani.");
  }

  let signatureFont: Awaited<ReturnType<typeof document.embedFont>> | null = null;
  let signatureText = "";
  let embeddedImage: Awaited<ReturnType<typeof document.embedPng>> | null = null;
  let imageWidth = 0;
  let imageHeight = 0;

  if (signature.kind === "text") {
    signatureFont = await document.embedFont(StandardFonts.TimesRomanItalic);
    signatureText = signature.text.trim();
  } else {
    const normalized = await sharp(signature.buffer).rotate().png().toBuffer();
    const metadata = await sharp(normalized).metadata();
    embeddedImage = await document.embedPng(normalized);
    imageWidth = metadata.width ?? embeddedImage.width;
    imageHeight = metadata.height ?? embeddedImage.height;
  }

  const dateFontSize = 10.5;
  const dateHeight = dateText ? dateFontSize * 1.4 : 0;
  for (const pageIndex of targetIndexes) {
    const page = document.getPage(pageIndex);
    const pageSize = page.getSize();
    let contentWidth = 0;
    let signatureHeight = 0;
    let drawSignature: () => Promise<void>;

    if (signature.kind === "text" && signatureFont) {
      const maxWidth = pageSize.width * Math.min(0.42 * scaleFactor, 0.62);
      let fontSize = Math.min(44, Math.max(18, pageSize.width * 0.038 * scaleFactor));

      while (fontSize > 16 && signatureFont.widthOfTextAtSize(signatureText, fontSize) > maxWidth) {
        fontSize -= 1;
      }

      contentWidth = Math.min(signatureFont.widthOfTextAtSize(signatureText, fontSize), maxWidth);
      signatureHeight = fontSize * 1.4;

      drawSignature = async () => {
        page.drawText(signatureText, {
          color: rgb(0.08, 0.08, 0.08),
          font: signatureFont,
          opacity: opacityValue,
          rotate: degrees(rotationValue),
          size: fontSize,
          x,
          y: signatureY,
        });
      };
    } else if (embeddedImage) {
      const maxWidth = pageSize.width * Math.min(0.22 * scaleFactor, 0.42);
      const maxHeight = pageSize.height * Math.min(0.12 * scaleFactor, 0.22);
      const ratio = Math.min(
        maxWidth / imageWidth,
        maxHeight / imageHeight || 1,
      );
      contentWidth = imageWidth * ratio;
      signatureHeight = imageHeight * ratio;

      drawSignature = async () => {
        page.drawImage(embeddedImage, {
          height: signatureHeight,
          opacity: opacityValue,
          rotate: degrees(rotationValue),
          width: contentWidth,
          x,
          y: signatureY,
        });
      };
    } else {
      throw new Error("Tanda tangan belum siap dipasang.");
    }

    const totalHeight = signatureHeight + (dateText ? dateHeight + 8 : 0);
    let x = margin;
    let y = margin;

    if (placement && Number.isFinite(placement.x) && Number.isFinite(placement.y)) {
      const clampedCenterX = Math.min(Math.max(placement.x, 0), 1);
      const clampedCenterY = Math.min(Math.max(placement.y, 0), 1);
      x = clampedCenterX * pageSize.width - contentWidth / 2;
      y = clampedCenterY * pageSize.height - totalHeight / 2;
      x = Math.min(Math.max(0, x), Math.max(pageSize.width - contentWidth, 0));
      y = Math.min(Math.max(0, y), Math.max(pageSize.height - totalHeight, 0));
    } else {
      if (position.endsWith("right")) {
        x = pageSize.width - contentWidth - margin;
      }

      if (position.startsWith("top")) {
        y = pageSize.height - totalHeight - margin;
      }
    }

    const signatureY = y + (dateText ? dateHeight + 8 : 0);
    await drawSignature();

    if (dateText) {
      page.drawText(dateText, {
        color: rgb(0.36, 0.38, 0.42),
        font: dateFont,
        opacity: Math.max(opacityValue - 0.08, 0.36),
        size: dateFontSize,
        x,
        y,
      });
    }
  }

  return {
    name: `${fileStem(filename)}-signed.pdf`,
    buffer: Buffer.from(await document.save()),
  };
}
