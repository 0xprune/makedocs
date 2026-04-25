import * as XLSX from "xlsx";
import JSZip from "jszip";

export type BatchSettings = {
  namaPkbm: string;
  npsn: string;
  sejak: string;
};

export type StudentRow = {
  id: string;
  nama: string;
  jkRaw: string;
  jenisKelamin: string;
  tempatLahir: string;
  tanggalLahirIso: string;
  tanggalLahirLabel: string;
  nik: string;
  namaIbu: string;
  paket: string;
  errors: string[];
};

export type ParseWorkbookResult = {
  sheetName: string;
  rows: StudentRow[];
};

export type TemplateUpload = {
  name: string;
  contentBase64: string;
};

const REQUIRED_HEADERS = [
  "Nama",
  "JK",
  "Tempat Lahir",
  "Tanggal Lahir",
  "NIK",
  "Data Ibu",
  "paket",
] as const;

const PREFERRED_SHEET_NAME = "DATA TIDAK ADA NISN";

export const DEFAULT_TEMPLATE_TEXT = [
  "PERMOHONAN PENERBITAN NISN (Tingkat Lanjut)",
  "",
  "Nama PKBM : {{namaPkbm}}",
  "NPSN : {{npsn}}",
  "Nama Siswa : {{namaSiswa}}",
  "NISN : {{nisn}}",
  "NIK : {{nik}}",
  "Jenis Kelamin : {{jenisKelamin}}",
  "Nama Ibu Kandung : {{namaIbu}}",
  "Tempat Lahir : {{tempatLahir}}",
  "Tanggal Lahir : {{tanggalLahir}}",
  "",
  "Status : {{status}}",
  "KETERANGAN MASALAH: {{keteranganMasalah}}",
].join("\n");

export const TEMPLATE_PLACEHOLDERS = [
  { key: "namaPkbm", label: "Nama PKBM" },
  { key: "npsn", label: "NPSN" },
  { key: "namaSiswa", label: "Nama Siswa" },
  { key: "nisn", label: "NISN" },
  { key: "nik", label: "NIK" },
  { key: "jenisKelamin", label: "Jenis Kelamin" },
  { key: "namaIbu", label: "Nama Ibu Kandung" },
  { key: "tempatLahir", label: "Tempat Lahir" },
  { key: "tanggalLahir", label: "Tanggal Lahir" },
  { key: "status", label: "Status" },
  { key: "sejak", label: "Sejak" },
  { key: "paket", label: "Paket" },
  { key: "keteranganMasalah", label: "Keterangan Masalah" },
] as const;

const REQUIRED_FIELD_LABELS: Record<string, string> = {
  nama: "Nama",
  jk: "Jenis kelamin",
  tempatLahir: "Tempat lahir",
  tanggalLahir: "Tanggal lahir",
  nik: "NIK",
  namaIbu: "Data ibu",
  paket: "Paket",
};

function normalizeHeader(value: unknown) {
  return String(value ?? "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ");
}

function getHeaderMap(sheet: XLSX.WorkSheet) {
  const firstRow = XLSX.utils.sheet_to_json<(string | number | undefined)[]>(sheet, {
    header: 1,
    raw: false,
    blankrows: false,
  })[0] ?? [];

  return new Map(
    firstRow
      .map((header) => String(header ?? "").trim())
      .filter(Boolean)
      .map((header) => [normalizeHeader(header), header]),
  );
}

function hasRequiredHeaders(sheet: XLSX.WorkSheet) {
  const headers = getHeaderMap(sheet);
  return REQUIRED_HEADERS.every((header) => headers.has(normalizeHeader(header)));
}

function pickSourceSheet(workbook: XLSX.WorkBook) {
  const preferred = workbook.Sheets[PREFERRED_SHEET_NAME];
  if (preferred && hasRequiredHeaders(preferred)) {
    return { sheetName: PREFERRED_SHEET_NAME, sheet: preferred };
  }

  for (const sheetName of workbook.SheetNames) {
    const sheet = workbook.Sheets[sheetName];
    if (sheet && hasRequiredHeaders(sheet)) {
      return { sheetName, sheet };
    }
  }

  throw new Error(
    `Sheet tidak ditemukan. Pastikan Excel memiliki header: ${REQUIRED_HEADERS.join(", ")}.`,
  );
}

function cleanText(value: unknown) {
  return String(value ?? "").trim().replace(/\s+/g, " ");
}

function decodeXmlEntities(value: string) {
  return value
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, "&");
}

function escapeXml(value: string) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function escapeRegExp(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function buildUtcDate(year: number, month: number, day: number) {
  const candidate = new Date(Date.UTC(year, month - 1, day));
  const valid =
    candidate.getUTCFullYear() === year &&
    candidate.getUTCMonth() === month - 1 &&
    candidate.getUTCDate() === day;

  return valid ? candidate : null;
}

function dateToLabels(date: Date) {
  const year = date.getUTCFullYear();
  const month = `${date.getUTCMonth() + 1}`.padStart(2, "0");
  const day = `${date.getUTCDate()}`.padStart(2, "0");

  return {
    iso: `${year}-${month}-${day}`,
    label: `${day}-${month}-${year}`,
  };
}

function parseDateValue(value: unknown) {
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return dateToLabels(
      new Date(Date.UTC(value.getFullYear(), value.getMonth(), value.getDate())),
    );
  }

  if (typeof value === "number") {
    const parsed = XLSX.SSF.parse_date_code(value);
    if (parsed) {
      const date = buildUtcDate(parsed.y, parsed.m, parsed.d);
      if (date) {
        return dateToLabels(date);
      }
    }
  }

  const text = cleanText(value);
  if (!text) {
    return null;
  }

  const isoLike = text.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (isoLike) {
    const date = buildUtcDate(Number(isoLike[1]), Number(isoLike[2]), Number(isoLike[3]));
    if (date) {
      return dateToLabels(date);
    }
  }

  const localLike = text.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
  if (localLike) {
    const date = buildUtcDate(Number(localLike[3]), Number(localLike[2]), Number(localLike[1]));
    if (date) {
      return dateToLabels(date);
    }
  }

  const fallback = new Date(text);
  if (!Number.isNaN(fallback.getTime())) {
    return dateToLabels(
      new Date(Date.UTC(fallback.getUTCFullYear(), fallback.getUTCMonth(), fallback.getUTCDate())),
    );
  }

  return null;
}

function mapJenisKelamin(value: string) {
  if (value === "L") {
    return "Laki-laki";
  }

  if (value === "P") {
    return "Perempuan";
  }

  return value;
}

export function buildTemplateValues(settings: BatchSettings, row: StudentRow) {
  const namaPkbm = cleanText(settings.namaPkbm);
  const npsn = cleanText(settings.npsn);
  const sejak = cleanText(settings.sejak);

  return {
    namaPkbm,
    npsn,
    namaSiswa: row.nama,
    nisn: "-belum terbit",
    nik: row.nik,
    jenisKelamin: row.jenisKelamin,
    namaIbu: row.namaIbu,
    tempatLahir: row.tempatLahir,
    tanggalLahir: row.tanggalLahirLabel,
    status: "AKTIF",
    sejak,
    paket: row.paket,
    keteranganMasalah: `NISN belum ada/terbit sejak ${sejak} PAKET ${row.paket}`,
  };
}

function replacePlaceholders(
  template: string,
  values: Record<string, string>,
  transformValue: (value: string) => string = (value) => value,
) {
  let output = template;

  for (const [key, value] of Object.entries(values)) {
    const pattern = new RegExp(`\\{\\{\\s*${escapeRegExp(key)}\\s*\\}\\}`, "g");
    output = output.replace(pattern, transformValue(value));
  }

  return output;
}

function xmlToText(xml: string) {
  return decodeXmlEntities(
    xml
      .replace(/<w:tab\/>/g, "\t")
      .replace(/<w:br\/>/g, "\n")
      .replace(/<\/w:p>/g, "\n")
      .replace(/<\/w:tr>/g, "\n")
      .replace(/<[^>]+>/g, "")
      .replace(/\r/g, ""),
  )
    .split("\n")
    .map((line) => line.trimEnd())
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function normalizeDocxText(value: string) {
  return decodeXmlEntities(value)
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

function buildRunsFromText(text: string) {
  return text
    .split(/(\t)/)
    .filter(Boolean)
    .map((part) =>
      part === "\t"
        ? "<w:r><w:tab/></w:r>"
        : `<w:r><w:t xml:space="preserve">${escapeXml(part)}</w:t></w:r>`,
    )
    .join("");
}

function replaceParagraphContent(paragraphXml: string, text: string) {
  const openTag = paragraphXml.match(/^<w:p\b[^>]*>/)?.[0] ?? "<w:p>";
  const paragraphProps = paragraphXml.match(/<w:pPr[\s\S]*?<\/w:pPr>/)?.[0] ?? "";
  return `${openTag}${paragraphProps}${buildRunsFromText(text)}</w:p>`;
}

function replaceLineValue(text: string, value: string) {
  const colonIndex = text.indexOf(":");
  if (colonIndex === -1) {
    return text;
  }

  const prefix = text.slice(0, colonIndex + 1).replace(/\s+$/, "");
  return `${prefix} ${value}`;
}

export function renderDocxXmlTemplate(
  source: string,
  settings: BatchSettings,
  row: StudentRow,
) {
  const values = buildTemplateValues(settings, row);
  const placeholderRendered = replacePlaceholders(source, values, escapeXml);

  return placeholderRendered.replace(/<w:p\b[\s\S]*?<\/w:p>/g, (paragraphXml) => {
    const paragraphText = xmlToText(paragraphXml).replace(/\n/g, " ").trim();
    const normalized = normalizeDocxText(paragraphText);

    if (!paragraphText) {
      return paragraphXml;
    }

    if (normalized.startsWith("nama pkbm")) {
      return replaceParagraphContent(
        paragraphXml,
        replaceLineValue(paragraphText, values.namaPkbm),
      );
    }

    if (normalized.startsWith("npsn")) {
      return replaceParagraphContent(
        paragraphXml,
        replaceLineValue(paragraphText, values.npsn),
      );
    }

    if (normalized.startsWith("nama siswa")) {
      return replaceParagraphContent(
        paragraphXml,
        replaceLineValue(paragraphText, values.namaSiswa),
      );
    }

    if (normalized.startsWith("nik")) {
      return replaceParagraphContent(
        paragraphXml,
        replaceLineValue(paragraphText, values.nik),
      );
    }

    if (normalized.startsWith("jenis kelamin")) {
      return replaceParagraphContent(
        paragraphXml,
        replaceLineValue(paragraphText, values.jenisKelamin),
      );
    }

    if (normalized.startsWith("nama ibu kandung")) {
      return replaceParagraphContent(
        paragraphXml,
        replaceLineValue(paragraphText, values.namaIbu),
      );
    }

    if (normalized.startsWith("tempat lahir")) {
      return replaceParagraphContent(
        paragraphXml,
        replaceLineValue(paragraphText, values.tempatLahir),
      );
    }

    if (normalized.startsWith("tanggal lahir")) {
      return replaceParagraphContent(
        paragraphXml,
        replaceLineValue(paragraphText, values.tanggalLahir),
      );
    }

    if (normalized.startsWith("status")) {
      return replaceParagraphContent(
        paragraphXml,
        replaceLineValue(paragraphText, values.status),
      );
    }

    if (normalized.startsWith("nisn belum ada/terbit sejak")) {
      return replaceParagraphContent(paragraphXml, values.keteranganMasalah);
    }

    if (normalized.startsWith("nisn")) {
      return replaceParagraphContent(
        paragraphXml,
        replaceLineValue(paragraphText, "Belum Terbit"),
      );
    }

    if (
      normalized.startsWith(
        "sehubungan dengan belum terbitnya nomor induk siswa nasional",
      )
    ) {
      return replaceParagraphContent(
        paragraphXml,
        `Sehubungan dengan belum terbitnya Nomor Induk Siswa Nasional (NISN) bagi peserta didik di ${values.namaPkbm}, bersama ini kami mengajukan permohonan penerbitan NISN (tingkat lanjut). Data siswa yang belum mempunyai NISN sebagai berikut:`,
      );
    }

    if (
      paragraphXml.includes('<w:pStyle w:val="Heading1"') &&
      normalized.startsWith("pkbm ")
    ) {
      return replaceParagraphContent(paragraphXml, values.namaPkbm.toUpperCase());
    }

    return paragraphXml;
  });
}

export function validateBatchSettings(settings: BatchSettings) {
  const errors: string[] = [];

  if (!cleanText(settings.namaPkbm)) {
    errors.push("Nama PKBM wajib diisi.");
  }

  if (!cleanText(settings.npsn)) {
    errors.push("NPSN wajib diisi.");
  }

  if (!cleanText(settings.sejak)) {
    errors.push("Bagian 'sejak' wajib diisi.");
  }

  return errors;
}

export function parseWorkbook(workbook: XLSX.WorkBook): ParseWorkbookResult {
  const { sheetName, sheet } = pickSourceSheet(workbook);
  const records = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, {
    defval: "",
    raw: true,
  });

  const rows = records.map((record, index) => {
    const nama = cleanText(record.Nama);
    const jkRaw = cleanText(record.JK).toUpperCase();
    const tempatLahir = cleanText(record["Tempat Lahir"]);
    const nik = cleanText(record.NIK);
    const namaIbu = cleanText(record["Data Ibu"]);
    const paket = cleanText(record.paket).toUpperCase();
    const dateInfo = parseDateValue(record["Tanggal Lahir"]);
    const errors: string[] = [];

    if (!nama) {
      errors.push(`${REQUIRED_FIELD_LABELS.nama} wajib diisi.`);
    }

    if (!jkRaw) {
      errors.push(`${REQUIRED_FIELD_LABELS.jk} wajib diisi.`);
    } else if (!["L", "P"].includes(jkRaw)) {
      errors.push("Jenis kelamin harus berisi L atau P.");
    }

    if (!tempatLahir) {
      errors.push(`${REQUIRED_FIELD_LABELS.tempatLahir} wajib diisi.`);
    }

    if (!nik) {
      errors.push(`${REQUIRED_FIELD_LABELS.nik} wajib diisi.`);
    }

    if (!namaIbu) {
      errors.push(`${REQUIRED_FIELD_LABELS.namaIbu} wajib diisi.`);
    }

    if (!paket) {
      errors.push(`${REQUIRED_FIELD_LABELS.paket} wajib diisi.`);
    }

    if (!dateInfo) {
      errors.push(`${REQUIRED_FIELD_LABELS.tanggalLahir} tidak valid.`);
    }

    return {
      id: `row-${index + 2}`,
      nama,
      jkRaw,
      jenisKelamin: mapJenisKelamin(jkRaw),
      tempatLahir,
      tanggalLahirIso: dateInfo?.iso ?? "",
      tanggalLahirLabel: dateInfo?.label ?? "",
      nik,
      namaIbu,
      paket,
      errors,
    } satisfies StudentRow;
  });

  return { sheetName, rows };
}

export function buildPreviewText(settings: BatchSettings, row: StudentRow) {
  return replacePlaceholders(DEFAULT_TEMPLATE_TEXT, buildTemplateValues(settings, row));
}

export function applyTextTemplate(
  template: string,
  settings: BatchSettings,
  row: StudentRow,
) {
  return replacePlaceholders(template, buildTemplateValues(settings, row));
}

export async function renderDocxTemplatePreview(
  buffer: ArrayBuffer | Uint8Array,
  settings: BatchSettings,
  row: StudentRow,
) {
  const archive = await JSZip.loadAsync(buffer);
  const files = Object.keys(archive.files)
    .filter((name) => /^word\/(document|header\d+|footer\d+)\.xml$/.test(name))
    .sort();

  if (files.length === 0) {
    throw new Error("Template DOCX tidak memiliki isi dokumen yang bisa dibaca.");
  }

  const renderedSections = await Promise.all(
    files.map(async (name) => {
      const source = await archive.file(name)?.async("string");
      if (!source) {
        return "";
      }

      const replaced = renderDocxXmlTemplate(source, settings, row);

      return xmlToText(replaced);
    }),
  );

  return renderedSections.filter(Boolean).join("\n\n").trim();
}

export async function applyDocxTemplate(
  buffer: Uint8Array | Buffer,
  settings: BatchSettings,
  row: StudentRow,
) {
  const archive = await JSZip.loadAsync(buffer);
  const files = Object.keys(archive.files).filter(
    (name) => name.startsWith("word/") && name.endsWith(".xml"),
  );

  await Promise.all(
    files.map(async (name) => {
      const file = archive.file(name);
      if (!file) {
        return;
      }

      const source = await file.async("string");
      const replaced = renderDocxXmlTemplate(source, settings, row);

      archive.file(name, replaced);
    }),
  );

  return archive.generateAsync({ type: "nodebuffer" });
}

export function sanitizeFilename(value: string) {
  const safe = value
    .replace(/[<>:"/\\|?*\x00-\x1F]/g, "-")
    .replace(/\s+/g, " ")
    .trim();

  return safe || "dokumen-nisn";
}
