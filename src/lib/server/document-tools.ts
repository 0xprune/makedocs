import { execFile } from "node:child_process";
import { access, mkdtemp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import {
  Document,
  HeadingLevel,
  Packer,
  Paragraph,
  TextRun,
} from "docx";
import JSZip from "jszip";
import { PDFDocument } from "pdf-lib";
import { PDFParse } from "pdf-parse";
import sharp from "sharp";
import { sanitizeFilename } from "../nisn";

const execFileAsync = promisify(execFile);

const commandCache = new Map<string, boolean>();
const sofficeCandidates = [
  "/Applications/LibreOffice.app/Contents/MacOS/soffice",
  "/Applications/LibreOffice.app/Contents/MacOS/soffice.bin",
];

type TextSection = {
  title: string;
  text: string;
};

type PresetConfig = {
  imageDpi: number;
  imageQuality: number;
  pdfSetting: "/ebook" | "/screen";
};

const PRESETS: Record<"balanced" | "strong", PresetConfig> = {
  balanced: {
    imageDpi: 144,
    imageQuality: 74,
    pdfSetting: "/ebook",
  },
  strong: {
    imageDpi: 110,
    imageQuality: 42,
    pdfSetting: "/screen",
  },
};

function cleanText(text: string) {
  return text.replace(/\r\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
}

function escapeRegExp(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function sanitizePdfHtmlForDocx({
  cleanTitle,
  html,
  inputPath,
}: {
  cleanTitle: string;
  html: string;
  inputPath: string;
}) {
  return html
    .replace(/<title>[\s\S]*?<\/title>/i, `<title>${cleanTitle}</title>`)
    .replace(new RegExp(escapeRegExp(inputPath), "g"), cleanTitle)
    .replace(/\/var\/folders\/[^\s<"]+/g, cleanTitle)
    .replace(/<p[^>]*>\s*background image\s*<\/p>/gi, "")
    .replace(/<p[^>]*>\s*Un-?named\s*<\/p>/gi, "")
    .replace(/<p[^>]*>\s*\d{4}-\d{2}-\d{2}T[^<]*<\/p>/gi, "");
}

function ensureXmlDeclaration(value: string) {
  return value.startsWith("<?xml") ? value : `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>${value}`;
}

function fileStem(filename: string) {
  return sanitizeFilename(path.parse(filename).name);
}

function getPdfBaseName(filename: string) {
  return `${fileStem(filename)}.pdf`;
}

function getDocxBaseName(filename: string) {
  return `${fileStem(filename)}.docx`;
}

function getPreset(value: FormDataEntryValue | null) {
  return value === "strong" ? PRESETS.strong : PRESETS.balanced;
}

export function resolvePreset(value: FormDataEntryValue | null) {
  return getPreset(value);
}

export async function commandExists(command: string) {
  if (commandCache.has(command)) {
    return commandCache.get(command) ?? false;
  }

  try {
    await execFileAsync("which", [command]);
    commandCache.set(command, true);
    return true;
  } catch {
    commandCache.set(command, false);
    return false;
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

async function withTempDir<T>(prefix: string, run: (dir: string) => Promise<T>) {
  const dir = await mkdtemp(path.join(tmpdir(), prefix));
  try {
    return await run(dir);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

function splitParagraphs(text: string) {
  const normalized = cleanText(text);
  return normalized ? normalized.split(/\n{2,}/).map((part) => part.trim()) : [];
}

async function createDocxFromSections(sections: TextSection[]) {
  const document = new Document({
    sections: [
      {
        children: sections.flatMap((section, index) => [
          new Paragraph({
            heading: HeadingLevel.HEADING_1,
            spacing: { after: 200 },
            pageBreakBefore: index > 0,
            children: [new TextRun({ text: section.title, bold: true })],
          }),
          ...splitParagraphs(section.text).map(
            (paragraph) =>
              new Paragraph({
                spacing: { after: 180 },
                children: [new TextRun(paragraph)],
              }),
          ),
        ]),
      },
    ],
  });

  return Packer.toBuffer(document);
}

export async function convertDocxToPdf(buffer: Buffer, filename: string) {
  const sofficePath = await resolveSofficePath();

  if (sofficePath) {
    return withTempDir("docx-to-pdf-", async (dir) => {
      const inputPath = path.join(dir, `${fileStem(filename)}.docx`);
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

  throw new Error(
    "Konversi Word ke PDF yang rapi butuh LibreOffice (`soffice`). Saat ini LibreOffice belum terpasang di sistem ini.",
  );
}

export async function convertPdfToDocx(buffer: Buffer, filename: string) {
  if ((await commandExists("pdftohtml")) && (await commandExists("pandoc"))) {
    try {
      return await withTempDir("pdf-to-docx-", async (dir) => {
        const cleanTitle = fileStem(filename);
        const inputPath = path.join(dir, `${cleanTitle}.pdf`);
        const htmlPath = path.join(dir, `${cleanTitle}.html`);
        const outputPath = path.join(dir, `${cleanTitle}.docx`);
        await writeFile(inputPath, buffer);

        await execFileAsync("pdftohtml", [
          "-s",
          "-noframes",
          "-enc",
          "UTF-8",
          inputPath,
          htmlPath,
        ]);

        const html = await readFile(htmlPath, "utf8");
        await writeFile(
          htmlPath,
          sanitizePdfHtmlForDocx({
            cleanTitle,
            html,
            inputPath,
          }),
        );

        await execFileAsync("pandoc", [
          htmlPath,
          `--metadata=title:${cleanTitle}`,
          "-o",
          outputPath,
        ]);
        return readFile(outputPath);
      });
    } catch {
      // Fall through to text-based extraction.
    }
  }

  if (await commandExists("pdftotext")) {
    const extractedText = await withTempDir("pdf-to-text-", async (dir) => {
      const inputPath = path.join(dir, `${fileStem(filename)}.pdf`);
      const outputPath = path.join(dir, `${fileStem(filename)}.txt`);
      await writeFile(inputPath, buffer);

      await execFileAsync("pdftotext", ["-layout", "-enc", "UTF-8", inputPath, outputPath]);
      return readFile(outputPath, "utf8");
    }).catch(() => "");

    const text = cleanText(extractedText);
    if (text) {
      return createDocxFromSections([
        {
          title: fileStem(filename),
          text,
        },
      ]);
    }
  }

  const parser = new PDFParse({ data: new Uint8Array(buffer) });
  const textResult = await parser.getText();
  await parser.destroy();

  return createDocxFromSections([
    {
      title: fileStem(filename),
      text: textResult.text || "Tidak ada teks yang berhasil diekstrak.",
    },
  ]);
}

export async function mergePdfBuffers(
  files: Array<{ name: string; buffer: Buffer }>,
) {
  const merged = await PDFDocument.create();

  for (const file of files) {
    const source = await PDFDocument.load(file.buffer);
    const pages = await merged.copyPages(source, source.getPageIndices());
    pages.forEach((page) => merged.addPage(page));
  }

  return Buffer.from(await merged.save());
}

export async function mergeDocxBuffers(
  files: Array<{ name: string; buffer: Buffer }>,
) {
  if (files.length === 0) {
    throw new Error("Tidak ada file DOCX untuk digabung.");
  }

  if (files.length === 1) {
    return files[0].buffer;
  }

  const archive = await JSZip.loadAsync(files[0].buffer);
  const documentPath = "word/document.xml";
  const relsPath = "word/_rels/document.xml.rels";
  const contentTypesPath = "[Content_Types].xml";

  const documentXml = await archive.file(documentPath)?.async("string");
  const relsXml = await archive.file(relsPath)?.async("string");
  const contentTypesXml = await archive.file(contentTypesPath)?.async("string");

  if (!documentXml || !relsXml || !contentTypesXml) {
    throw new Error("Struktur DOCX tidak lengkap untuk proses merge.");
  }

  const existingIds = Array.from(relsXml.matchAll(/Id="([^"]+)"/g)).map((match) => match[1]);
  const nextRelationshipId = (index: number) => {
    let candidate = `altChunkId${index}`;
    let cursor = index;

    while (existingIds.includes(candidate)) {
      cursor += 1;
      candidate = `altChunkId${cursor}`;
    }

    existingIds.push(candidate);
    return candidate;
  };

  let updatedDocumentXml = documentXml;
  let updatedRelsXml = relsXml;
  let updatedContentTypesXml = contentTypesXml;

  const bodyCloseTag = "</w:body>";
  const bodyIndex = updatedDocumentXml.lastIndexOf(bodyCloseTag);
  if (bodyIndex === -1) {
    throw new Error("Body dokumen Word tidak ditemukan.");
  }

  const sectPrMatch = updatedDocumentXml.match(/<w:sectPr[\s\S]*<\/w:sectPr>\s*<\/w:body>/);
  const insertIndex = sectPrMatch
    ? updatedDocumentXml.lastIndexOf(sectPrMatch[0])
    : bodyIndex;

  const altChunkMarkup = files.slice(1).map((file, index) => {
    const relationshipId = nextRelationshipId(index + 1);
    const chunkName = `chunk-${index + 1}.docx`;
    const chunkPath = `word/afchunk/${chunkName}`;
    archive.file(chunkPath, file.buffer);

    updatedRelsXml = updatedRelsXml.replace(
      /<\/Relationships>\s*$/,
      `<Relationship Id="${relationshipId}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/aFChunk" Target="afchunk/${chunkName}"/></Relationships>`,
    );

    if (!updatedContentTypesXml.includes(`/word/afchunk/${chunkName}`)) {
      updatedContentTypesXml = updatedContentTypesXml.replace(
        /<\/Types>\s*$/,
        `<Override PartName="/word/afchunk/${chunkName}" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document"/></Types>`,
      );
    }

    return [
      '<w:p><w:r><w:br w:type="page"/></w:r></w:p>',
      `<w:altChunk r:id="${relationshipId}"/>`,
    ].join("");
  }).join("");

  updatedDocumentXml = [
    updatedDocumentXml.slice(0, insertIndex),
    altChunkMarkup,
    updatedDocumentXml.slice(insertIndex),
  ].join("");

  archive.file(documentPath, ensureXmlDeclaration(updatedDocumentXml));
  archive.file(relsPath, ensureXmlDeclaration(updatedRelsXml));
  archive.file(contentTypesPath, ensureXmlDeclaration(updatedContentTypesXml));

  return Buffer.from(await archive.generateAsync({ type: "nodebuffer" }));
}

export async function compressPdfBuffer(
  buffer: Buffer,
  filename: string,
  preset: PresetConfig,
) {
  if (!(await commandExists("gs"))) {
    return buffer;
  }

  return withTempDir("compress-pdf-", async (dir) => {
    const inputPath = path.join(dir, `${fileStem(filename)}.pdf`);
    const outputPath = path.join(dir, `${fileStem(filename)}-compressed.pdf`);
    await writeFile(inputPath, buffer);

    await execFileAsync("gs", [
      "-sDEVICE=pdfwrite",
      "-dCompatibilityLevel=1.4",
      "-dNOPAUSE",
      "-dQUIET",
      "-dBATCH",
      `-dPDFSETTINGS=${preset.pdfSetting}`,
      "-dDownsampleColorImages=true",
      "-dDownsampleGrayImages=true",
      "-dDownsampleMonoImages=true",
      "-dColorImageDownsampleType=/Bicubic",
      "-dGrayImageDownsampleType=/Bicubic",
      "-dMonoImageDownsampleType=/Subsample",
      `-dColorImageResolution=${preset.imageDpi}`,
      `-dGrayImageResolution=${preset.imageDpi}`,
      `-dMonoImageResolution=${Math.max(72, Math.round(preset.imageDpi * 0.85))}`,
      `-sOutputFile=${outputPath}`,
      inputPath,
    ]);

    return readFile(outputPath);
  });
}

export async function compressImageBuffer(
  buffer: Buffer,
  extension: string,
  preset: PresetConfig,
) {
  const ext = extension.toLowerCase();
  const image = sharp(buffer).rotate();

  if (ext === ".jpg" || ext === ".jpeg") {
    return image.jpeg({ quality: preset.imageQuality, mozjpeg: true }).toBuffer();
  }

  if (ext === ".png") {
    return image
      .png({
        quality: preset.imageQuality,
        compressionLevel: 9,
        palette: true,
        effort: 10,
      })
      .toBuffer();
  }

  if (ext === ".webp") {
    return image.webp({ quality: preset.imageQuality }).toBuffer();
  }

  return buffer;
}

export async function compressOfficeBuffer(
  buffer: Buffer,
  preset: PresetConfig,
) {
  const archive = await JSZip.loadAsync(buffer);
  const mediaPattern = /^(word|ppt|xl)\/media\/.+\.(png|jpe?g|webp)$/i;

  await Promise.all(
    Object.values(archive.files).map(async (entry) => {
      if (entry.dir || !mediaPattern.test(entry.name)) {
        return;
      }

      const fileBuffer = Buffer.from(await entry.async("nodebuffer"));
      const ext = path.extname(entry.name);

      try {
        const compressed = await compressImageBuffer(fileBuffer, ext, preset);
        archive.file(entry.name, compressed);
      } catch {
        archive.file(entry.name, fileBuffer);
      }
    }),
  );

  return Buffer.from(
    await archive.generateAsync({
      type: "nodebuffer",
      compression: "DEFLATE",
      compressionOptions: { level: 9 },
    }),
  );
}

export async function createZipArchive(
  files: Array<{ name: string; buffer: Buffer }>,
  extras?: Array<{ name: string; content: string }>,
) {
  const archive = new JSZip();
  files.forEach((file) => archive.file(file.name, file.buffer));
  extras?.forEach((extra) => archive.file(extra.name, extra.content));
  return Buffer.from(await archive.generateAsync({ type: "nodebuffer" }));
}

export function normalizeUploadFiles(files: FormDataEntryValue[]) {
  return files.filter((entry): entry is File => entry instanceof File);
}

export function uploadNameToPdf(filename: string) {
  return getPdfBaseName(filename);
}

export function uploadNameToDocx(filename: string) {
  return getDocxBaseName(filename);
}
