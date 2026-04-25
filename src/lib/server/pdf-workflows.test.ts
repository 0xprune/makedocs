import { describe, expect, it } from "vitest";
import { extractTableRowsFromTsv, parsePageSelection } from "./pdf-workflows";

describe("parsePageSelection", () => {
  it("mendukung angka tunggal dan rentang maju", () => {
    expect(parsePageSelection("1,3-5", 8)).toEqual([0, 2, 3, 4]);
  });

  it("mendukung rentang mundur untuk organize", () => {
    expect(parsePageSelection("4-2", 6)).toEqual([3, 2, 1]);
  });

  it("menghapus duplikasi halaman", () => {
    expect(parsePageSelection("1,2,2,3", 5)).toEqual([0, 1, 2]);
  });

  it("melempar error saat halaman di luar batas", () => {
    expect(() => parsePageSelection("7", 4)).toThrow(/di luar total 4 halaman/);
  });
});

describe("extractTableRowsFromTsv", () => {
  it("mengelompokkan kata-kata PDF menjadi baris dan kolom tabel", () => {
    const result = extractTableRowsFromTsv([
      "level\tpage_num\tpar_num\tblock_num\tline_num\tword_num\tleft\ttop\twidth\theight\tconf\ttext",
      "5\t1\t1\t1\t1\t1\t72\t110\t44\t12\t100\tNama",
      "5\t1\t1\t1\t1\t2\t220\t110\t55\t12\t100\tNilai",
      "5\t1\t1\t1\t2\t1\t72\t138\t38\t12\t100\tAyu",
      "5\t1\t1\t1\t2\t2\t220\t138\t20\t12\t100\t90",
      "5\t1\t1\t1\t3\t1\t72\t166\t46\t12\t100\tBima",
      "5\t1\t1\t1\t3\t2\t220\t166\t20\t12\t100\t88",
    ].join("\n"));

    expect(result).toEqual([
      {
        pageNumber: 1,
        rows: [
          ["Nama", "Nilai"],
          ["Ayu", 90],
          ["Bima", 88],
        ],
      },
    ]);
  });
});
