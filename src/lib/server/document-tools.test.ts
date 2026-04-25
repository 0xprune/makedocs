import JSZip from "jszip";
import { describe, expect, it } from "vitest";
import { mergeDocxBuffers } from "./document-tools";

async function createMinimalDocx(label: string) {
  const archive = new JSZip();

  archive.file(
    "[Content_Types].xml",
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
</Types>`,
  );

  archive.file(
    "_rels/.rels",
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>`,
  );

  archive.file(
    "word/document.xml",
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:body>
    <w:p><w:r><w:t>${label}</w:t></w:r></w:p>
    <w:sectPr/>
  </w:body>
</w:document>`,
  );

  archive.file(
    "word/_rels/document.xml.rels",
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"></Relationships>`,
  );

  return Buffer.from(await archive.generateAsync({ type: "nodebuffer" }));
}

describe("mergeDocxBuffers", () => {
  it("membuat merged docx preserve-structure lewat altChunk", async () => {
    const merged = await mergeDocxBuffers([
      { name: "one.docx", buffer: await createMinimalDocx("ONE") },
      { name: "two.docx", buffer: await createMinimalDocx("TWO") },
      { name: "three.docx", buffer: await createMinimalDocx("THREE") },
    ]);

    const archive = await JSZip.loadAsync(merged);
    const documentXml = await archive.file("word/document.xml")?.async("string");
    const relsXml = await archive.file("word/_rels/document.xml.rels")?.async("string");
    const contentTypesXml = await archive.file("[Content_Types].xml")?.async("string");

    expect(documentXml).toContain('<w:altChunk r:id="altChunkId1"/>');
    expect(documentXml).toContain('<w:altChunk r:id="altChunkId2"/>');
    expect(documentXml).toContain('<w:br w:type="page"/>');
    expect(relsXml).toContain('Target="afchunk/chunk-1.docx"');
    expect(relsXml).toContain('Target="afchunk/chunk-2.docx"');
    expect(contentTypesXml).toContain('/word/afchunk/chunk-1.docx');
    expect(contentTypesXml).toContain('/word/afchunk/chunk-2.docx');
    expect(archive.file("word/afchunk/chunk-1.docx")).toBeTruthy();
    expect(archive.file("word/afchunk/chunk-2.docx")).toBeTruthy();
  });
});
