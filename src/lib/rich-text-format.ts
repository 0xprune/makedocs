export type InlineToken =
  | { kind: "text"; text: string }
  | { kind: "strong"; text: string };

export type RichTextBlock =
  | { kind: "heading"; content: InlineToken[]; level: 1 | 2 | 3 }
  | { kind: "paragraph"; content: InlineToken[] }
  | { kind: "bullet-list"; items: InlineToken[][] }
  | { kind: "ordered-list"; items: Array<{ content: InlineToken[]; order: number }> }
  | { kind: "table"; headers: InlineToken[][]; rows: InlineToken[][][] }
  | { kind: "rule" };

function isBlank(line: string) {
  return line.trim().length === 0;
}

function isHeading(line: string) {
  return /^(#{1,3})\s+/.test(line.trim());
}

function isBullet(line: string) {
  return /^\s*[-*•]\s+/.test(line);
}

function isOrdered(line: string) {
  return /^\s*\d+[.)]\s+/.test(line);
}

function isRule(line: string) {
  return /^\s*([-*_])(?:\s*\1){2,}\s*$/.test(line);
}

function isTableLine(line: string) {
  const trimmed = line.trim();
  return trimmed.startsWith("|") && trimmed.endsWith("|") && trimmed.length > 2;
}

function isTableDivider(line: string) {
  const trimmed = line.trim().replace(/^\|/, "").replace(/\|$/, "");
  const cells = trimmed.split("|").map((cell) => cell.trim());
  return cells.length > 0 && cells.every((cell) => /^:?-{3,}:?$/.test(cell));
}

export function parseInlineTokens(text: string): InlineToken[] {
  const tokens: InlineToken[] = [];
  const matcher = /(\*\*[^*]+?\*\*)/g;
  const parts = text.split(matcher).filter(Boolean);

  for (const part of parts) {
    if (part.startsWith("**") && part.endsWith("**")) {
      const value = part.slice(2, -2).trim();
      if (value) {
        tokens.push({ kind: "strong", text: value });
      }
      continue;
    }

    if (part) {
      tokens.push({ kind: "text", text: part });
    }
  }

  return tokens.length > 0 ? tokens : [{ kind: "text", text }];
}

function parseTableRow(line: string) {
  return line
    .trim()
    .replace(/^\|/, "")
    .replace(/\|$/, "")
    .split("|")
    .map((cell) => parseInlineTokens(cell.trim()));
}

export function parseRichTextBlocks(text: string) {
  const lines = text.replace(/\r\n/g, "\n").split("\n");
  const blocks: RichTextBlock[] = [];
  let index = 0;

  while (index < lines.length) {
    const line = lines[index];

    if (isBlank(line)) {
      index += 1;
      continue;
    }

    if (isRule(line)) {
      blocks.push({ kind: "rule" });
      index += 1;
      continue;
    }

    if (isHeading(line)) {
      const match = line.trim().match(/^(#{1,3})\s+(.*)$/);
      if (match) {
        blocks.push({
          content: parseInlineTokens(match[2].trim()),
          kind: "heading",
          level: Math.min(match[1].length, 3) as 1 | 2 | 3,
        });
      }
      index += 1;
      continue;
    }

    if (isTableLine(line) && index + 1 < lines.length && isTableDivider(lines[index + 1])) {
      const headers = parseTableRow(line);
      index += 2;
      const rows: InlineToken[][][] = [];

      while (index < lines.length && isTableLine(lines[index])) {
        rows.push(parseTableRow(lines[index]));
        index += 1;
      }

      blocks.push({ headers, kind: "table", rows });
      continue;
    }

    if (isBullet(line)) {
      const items: InlineToken[][] = [];

      while (index < lines.length && isBullet(lines[index])) {
        items.push(parseInlineTokens(lines[index].replace(/^\s*[-*•]\s+/, "").trim()));
        index += 1;
      }

      blocks.push({ items, kind: "bullet-list" });
      continue;
    }

    if (isOrdered(line)) {
      const items: Array<{ content: InlineToken[]; order: number }> = [];

      while (index < lines.length && isOrdered(lines[index])) {
        const match = lines[index].match(/^\s*(\d+)[.)]\s+(.*)$/);
        if (match) {
          items.push({
            content: parseInlineTokens(match[2].trim()),
            order: Number(match[1]),
          });
        }
        index += 1;
      }

      blocks.push({ items, kind: "ordered-list" });
      continue;
    }

    const paragraphLines: string[] = [];

    while (
      index < lines.length &&
      !isBlank(lines[index]) &&
      !isRule(lines[index]) &&
      !isHeading(lines[index]) &&
      !(isTableLine(lines[index]) && index + 1 < lines.length && isTableDivider(lines[index + 1])) &&
      !isBullet(lines[index]) &&
      !isOrdered(lines[index])
    ) {
      paragraphLines.push(lines[index].trim());
      index += 1;
    }

    blocks.push({
      content: parseInlineTokens(paragraphLines.join(" ")),
      kind: "paragraph",
    });
  }

  return blocks;
}
