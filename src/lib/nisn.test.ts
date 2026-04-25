import * as XLSX from "xlsx";
import { describe, expect, it } from "vitest";
import {
  applyTextTemplate,
  buildPreviewText,
  DEFAULT_TEMPLATE_TEXT,
  parseWorkbook,
  renderDocxXmlTemplate,
  sanitizeFilename,
  validateBatchSettings,
} from "./nisn";

function createWorkbook() {
  const workbook = XLSX.utils.book_new();
  const distractorSheet = XLSX.utils.aoa_to_sheet([
    ["No", "Nama"],
    [1, "Tidak dipakai"],
  ]);
  const mainSheet = XLSX.utils.aoa_to_sheet([
    ["No", "Nama", "Rombel Saat Ini", "JK", "Tempat Lahir", "Tanggal Lahir", "NIK", "Data Ibu", "paket"],
    [1, "MUHALIDIN", "paket C12 B", "L", "BAODESA", "1991-06-13", "5204070107910023", "SANATI", "c"],
    [2, "SRI", "paket B8 A", "P", "UTAN", "13/04/2001", "5204061304010001", "NURHAYATI", "b"],
  ]);

  XLSX.utils.book_append_sheet(workbook, distractorSheet, "Daftar Lain");
  XLSX.utils.book_append_sheet(workbook, mainSheet, "DATA TIDAK ADA NISN");
  return workbook;
}

describe("parseWorkbook", () => {
  it("memilih sheet prioritas dan memetakan data siswa", () => {
    const result = parseWorkbook(createWorkbook());

    expect(result.sheetName).toBe("DATA TIDAK ADA NISN");
    expect(result.rows).toHaveLength(2);
    expect(result.rows[0]).toMatchObject({
      nama: "MUHALIDIN",
      jenisKelamin: "Laki-laki",
      tanggalLahirLabel: "13-06-1991",
      paket: "C",
      errors: [],
    });
    expect(result.rows[1]).toMatchObject({
      jenisKelamin: "Perempuan",
      tanggalLahirLabel: "13-04-2001",
    });
  });

  it("memberikan error saat header wajib tidak lengkap", () => {
    const workbook = XLSX.utils.book_new();
    const sheet = XLSX.utils.aoa_to_sheet([
      ["Nama", "JK"],
      ["Ayu", "P"],
    ]);
    XLSX.utils.book_append_sheet(workbook, sheet, "Sheet1");

    expect(() => parseWorkbook(workbook)).toThrow(/header/i);
  });
});

describe("helpers", () => {
  it("membuat preview text sesuai template", () => {
    const row = parseWorkbook(createWorkbook()).rows[0];
    const text = buildPreviewText(
      {
        namaPkbm: "PKBM Maju",
        npsn: "12345678",
        sejak: "2024",
      },
      row,
    );

    expect(text).toContain("Nama PKBM : PKBM Maju");
    expect(text).toContain("NISN : -belum terbit");
    expect(text).toContain("KETERANGAN MASALAH: NISN belum ada/terbit sejak 2024 PAKET C");
  });

  it("mengganti placeholder pada template custom", () => {
    const row = parseWorkbook(createWorkbook()).rows[0];
    const custom = applyTextTemplate(
      "Nama: {{ namaSiswa }}\nIbu: {{namaIbu}}\nStatus: {{status}}",
      {
        namaPkbm: "PKBM Maju",
        npsn: "12345678",
        sejak: "2024",
      },
      row,
    );

    expect(custom).toContain("Nama: MUHALIDIN");
    expect(custom).toContain("Ibu: SANATI");
    expect(custom).toContain("Status: AKTIF");
    expect(DEFAULT_TEMPLATE_TEXT).toContain("{{namaSiswa}}");
  });

  it("mengganti template docx bergaya contoh surat tanpa placeholder", () => {
    const row = parseWorkbook(createWorkbook()).rows[0];
    const rendered = renderDocxXmlTemplate(
      [
        '<w:p><w:r><w:t>Nama PKBM</w:t></w:r><w:r><w:tab/></w:r><w:r><w:tab/></w:r><w:r><w:t>: PKBM Lama</w:t></w:r></w:p>',
        '<w:p><w:r><w:t>Nama Siswa</w:t></w:r><w:r><w:tab/></w:r><w:r><w:t>: ..............................</w:t></w:r></w:p>',
        '<w:p><w:r><w:t>NISN belum ada/terbit sejak .......... pada Program Paket ........</w:t></w:r></w:p>',
      ].join(""),
      {
        namaPkbm: "PKBM Maju",
        npsn: "12345678",
        sejak: "2024",
      },
      row,
    );

    expect(rendered).toContain("PKBM Maju");
    expect(rendered).toContain("MUHALIDIN");
    expect(rendered).toContain("NISN belum ada/terbit sejak 2024 PAKET C");
  });

  it("memvalidasi field batch dan membersihkan nama file", () => {
    expect(validateBatchSettings({ namaPkbm: "", npsn: "", sejak: "" })).toHaveLength(3);
    expect(sanitizeFilename('Siswa: A/B*"')).toBe("Siswa- A-B--");
  });
});
