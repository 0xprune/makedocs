import { Fragment } from "react";
import { type InlineToken, parseRichTextBlocks } from "@/lib/rich-text-format";

function renderInlineTokens(tokens: InlineToken[]) {
  return tokens.map((token, index) => {
    if (token.kind === "strong") {
      return <strong key={`token-${index}`}>{token.text}</strong>;
    }

    return <Fragment key={`token-${index}`}>{token.text}</Fragment>;
  });
}

function plainText(tokens: InlineToken[]) {
  return tokens.map((token) => token.text).join("").replace(/\s+/g, " ").trim().toLowerCase();
}

function resolveCompareStatus(value: string) {
  if (value === "changed") {
    return "changed";
  }

  if (value === "only in a" || value === "removed") {
    return "removed";
  }

  if (value === "only in b" || value === "added") {
    return "added";
  }

  if (value === "identical") {
    return "same";
  }

  return null;
}

export function RichTextPreview({ text }: { text: string }) {
  const blocks = parseRichTextBlocks(text);

  return (
    <div className="textResultDocument">
      {blocks.map((block, index) => {
        if (block.kind === "heading") {
          const HeadingTag =
            block.level === 1 ? "h3" : block.level === 2 ? "h4" : "h5";

          return (
            <HeadingTag className={`richTextHeading level-${block.level}`} key={`block-${index}`}>
              {renderInlineTokens(block.content)}
            </HeadingTag>
          );
        }

        if (block.kind === "paragraph") {
          return (
            <p className="richTextParagraph" key={`block-${index}`}>
              {renderInlineTokens(block.content)}
            </p>
          );
        }

        if (block.kind === "bullet-list") {
          return (
            <ul className="richTextList" key={`block-${index}`}>
              {block.items.map((item, itemIndex) => (
                <li key={`item-${itemIndex}`}>{renderInlineTokens(item)}</li>
              ))}
            </ul>
          );
        }

        if (block.kind === "ordered-list") {
          return (
            <ol className="richTextList isOrdered" key={`block-${index}`}>
              {block.items.map((item, itemIndex) => (
                <li key={`item-${itemIndex}`} value={item.order}>
                  {renderInlineTokens(item.content)}
                </li>
              ))}
            </ol>
          );
        }

        if (block.kind === "table") {
          return (
            <div className="richTextTableWrap" key={`block-${index}`}>
              <table className="richTextTable">
                <thead>
                  <tr>
                    {block.headers.map((cell, cellIndex) => (
                      <th key={`head-${cellIndex}`}>{renderInlineTokens(cell)}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {block.rows.map((row, rowIndex) => {
                    const status = resolveCompareStatus(plainText(row[0] ?? []));

                    return (
                      <tr
                        className={status ? `richTextTableRow is-${status}` : "richTextTableRow"}
                        key={`row-${rowIndex}`}
                      >
                        {row.map((cell, cellIndex) => (
                          <td key={`cell-${rowIndex}-${cellIndex}`}>{renderInlineTokens(cell)}</td>
                        ))}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          );
        }

        return <hr className="richTextRule" key={`block-${index}`} />;
      })}
    </div>
  );
}
